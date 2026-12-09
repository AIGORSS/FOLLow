-- Etapa 1 do plano AutoSyn (docs/autosyn/01-desenvolvimento/PLANO_DE_ADEQUACAO.md):
-- revisão final obrigatória, situação financeira, exceções autorizadas e encerramento da OS.
--
-- "Entregue" continua significando que o veículo saiu da oficina. A OS fica **encerrada**
-- (encerrado_em) quando, além de entregue, o financeiro está quitado ou há crédito autorizado.

-- ---------------------------------------------------------------------------
-- Colunas novas
-- ---------------------------------------------------------------------------
alter table public.oficinas
  add column exigir_revisao_final boolean not null default true;

alter table public.atendimentos
  add column encerrado_em  timestamptz,
  add column encerrado_por uuid references auth.users (id) on delete set null;

-- Entregas antigas já quitadas (ou sem valor) contam como encerradas.
update public.atendimentos a set encerrado_em = a.entregue_em
where a.status = 'entregue' and a.encerrado_em is null
  and coalesce((select sum(o.total_aprovado) from public.orcamentos o
                where o.atendimento_id = a.id and o.status in ('aprovado', 'aprovado_parcial')), 0)
      <= coalesce((select sum(p.valor) from public.pagamentos p where p.atendimento_id = a.id), 0);

-- ---------------------------------------------------------------------------
-- Exceções autorizadas pelo administrador (gestor), com justificativa
-- ---------------------------------------------------------------------------
create type public.tipo_excecao as enum ('pronto_sem_revisao', 'entrega_com_pendencia', 'credito_autorizado');

create table public.excecoes_atendimento (
  id              uuid primary key default gen_random_uuid(),
  oficina_id      uuid not null references public.oficinas (id) on delete cascade,
  atendimento_id  uuid not null references public.atendimentos (id) on delete cascade,
  tipo            public.tipo_excecao not null,
  justificativa   text not null check (length(trim(justificativa)) between 10 and 500),
  -- Crédito: saldo em aberto no momento da autorização.
  valor           numeric(12,2) check (valor is null or valor >= 0),
  autorizado_por  uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  unique (atendimento_id, tipo)
);
create index excecoes_atendimento_oficina_idx on public.excecoes_atendimento (oficina_id, created_at desc);

alter table public.excecoes_atendimento enable row level security;
create policy excecoes_select on public.excecoes_atendimento for select to authenticated
  using (oficina_id = public.oficina_atual());
revoke all on public.excecoes_atendimento from anon, authenticated;
grant select on public.excecoes_atendimento to authenticated;

create or replace function public.tem_excecao(p_atendimento uuid, p_tipo public.tipo_excecao)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.excecoes_atendimento e where e.atendimento_id = p_atendimento and e.tipo = p_tipo)
$$;
revoke execute on function public.tem_excecao(uuid, public.tipo_excecao) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Situação financeira: sem_valor | em_aberto | parcial | quitado | credito_autorizado
-- ---------------------------------------------------------------------------
create or replace function public.calcular_situacao_financeira(p_atendimento uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  with t as (
    select
      coalesce((select sum(o.total_aprovado) from public.orcamentos o
                where o.atendimento_id = p_atendimento and o.status in ('aprovado', 'aprovado_parcial')), 0) as aprovado,
      coalesce((select sum(p.valor) from public.pagamentos p where p.atendimento_id = p_atendimento), 0) as pago
  )
  select case
    when t.aprovado = 0 and t.pago = 0 then 'sem_valor'
    when round(t.aprovado - t.pago, 2) <= 0 then 'quitado'
    when public.tem_excecao(p_atendimento, 'credito_autorizado') then 'credito_autorizado'
    when t.pago > 0 then 'parcial'
    else 'em_aberto'
  end
  from t
$$;
revoke execute on function public.calcular_situacao_financeira(uuid) from public, anon, authenticated;

-- Versão para a aplicação: só atendimentos da própria oficina, e não para o mecânico.
create or replace function public.situacao_financeira(p_atendimento uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select public.calcular_situacao_financeira(a.id)
  from public.atendimentos a
  where a.id = p_atendimento and a.oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente')
$$;
revoke execute on function public.situacao_financeira(uuid) from public, anon;
grant execute on function public.situacao_financeira(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Encerramento automático: entregue + financeiro regularizado
-- ---------------------------------------------------------------------------
create or replace function public.atualizar_encerramento(p_atendimento uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.atendimentos;
  v_situacao text;
  v_ok boolean;
begin
  select * into a from public.atendimentos where id = p_atendimento for update;
  if a.id is null then
    return;
  end if;
  v_situacao := public.calcular_situacao_financeira(a.id);
  v_ok := a.status = 'entregue' and v_situacao in ('quitado', 'sem_valor', 'credito_autorizado');

  if v_ok and a.encerrado_em is null then
    update public.atendimentos set encerrado_em = now(), encerrado_por = auth.uid() where id = a.id;
    insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto)
    values (a.oficina_id, a.id, 'comentario', case v_situacao
      when 'credito_autorizado' then 'OS encerrada com crédito/faturamento autorizado (saldo em aberto)'
      else 'OS encerrada: veículo entregue e pagamento regularizado' end);
  elsif not v_ok and a.encerrado_em is not null then
    update public.atendimentos set encerrado_em = null, encerrado_por = null where id = a.id;
    insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto)
    values (a.oficina_id, a.id, 'comentario', 'OS reaberta: há saldo em aberto');
  end if;
end;
$$;
revoke execute on function public.atualizar_encerramento(uuid) from public, anon, authenticated;

create or replace function public.encerramento_por_pagamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.atualizar_encerramento(coalesce(new.atendimento_id, old.atendimento_id));
  return null;
end;
$$;
revoke execute on function public.encerramento_por_pagamento() from public, anon, authenticated;
create trigger pagamentos_encerramento after insert or delete on public.pagamentos
  for each row execute function public.encerramento_por_pagamento();

create or replace function public.encerramento_por_entrega()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.atualizar_encerramento(new.id);
  return null;
end;
$$;
revoke execute on function public.encerramento_por_entrega() from public, anon, authenticated;
create trigger atendimentos_encerramento after update of status on public.atendimentos
  for each row when (new.status = 'entregue' and old.status is distinct from 'entregue')
  execute function public.encerramento_por_entrega();

-- Pagamento de veículo já entregue só o administrador exclui (o recibo já pode ter saído).
create or replace function public.proteger_pagamento_entregue()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.eh_chamada_direta() and public.papel_atual() is distinct from 'admin'
     and exists (select 1 from public.atendimentos a where a.id = old.atendimento_id and a.status = 'entregue') then
    raise exception 'Só o administrador exclui pagamento de um veículo já entregue';
  end if;
  return old;
end;
$$;
create trigger pagamentos_protege_entregue before delete on public.pagamentos
  for each row execute function public.proteger_pagamento_entregue();

-- ---------------------------------------------------------------------------
-- Revisão final obrigatória para "Pronto para retirada"
-- ---------------------------------------------------------------------------
create or replace function public.exigir_revisao_final()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'pronto' and old.status is distinct from 'pronto'
     and (select o.exigir_revisao_final from public.oficinas o where o.id = new.oficina_id)
     and not exists (select 1 from public.checklists c
                     where c.atendimento_id = new.id and c.tipo = 'saida' and c.finalizado_em is not null)
     and not public.tem_excecao(new.id, 'pronto_sem_revisao') then
    raise exception 'Faça a revisão final (check-list de saída assinado) antes de marcar como pronto para retirada';
  end if;
  return new;
end;
$$;
revoke execute on function public.exigir_revisao_final() from public, anon, authenticated;
create trigger atendimentos_revisao_final before update of status on public.atendimentos
  for each row execute function public.exigir_revisao_final();

-- Dados de encerramento só mudam pelas funções do banco.
create or replace function public.proteger_entrega()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.eh_chamada_direta() then
    if old.status = 'entregue' and new.status is distinct from old.status then
      raise exception 'Veículo já entregue: o status não pode mais mudar';
    end if;
    if new.status = 'entregue' and old.status <> 'entregue' then
      raise exception 'Use "Registrar entrega" para entregar o veículo';
    end if;
    if new.entregue_em is distinct from old.entregue_em
       or new.entregue_por is distinct from old.entregue_por
       or new.garantia_ate is distinct from old.garantia_ate then
      raise exception 'Os dados da entrega não podem ser alterados';
    end if;
    if new.encerrado_em is distinct from old.encerrado_em
       or new.encerrado_por is distinct from old.encerrado_por then
      raise exception 'O encerramento da OS é registrado automaticamente';
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Entrega: tarefas abertas bloqueiam (salvo exceção autorizada)
-- ---------------------------------------------------------------------------
create or replace function public.registrar_entrega(p_id uuid, p_retirado_por text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.atendimentos;
  v_garantia smallint;
  v_abertas integer;
begin
  select * into a from public.atendimentos where id = p_id and oficina_id = public.oficina_atual() for update;
  if a.id is null or public.papel_atual() not in ('admin', 'atendente') then
    raise exception 'Atendimento não encontrado';
  end if;
  if a.status <> 'pronto' then
    raise exception 'Só é possível entregar um veículo marcado como pronto para retirada';
  end if;
  if exists (select 1 from public.checklists c where c.atendimento_id = a.id and c.tipo = 'saida' and c.finalizado_em is null) then
    raise exception 'Finalize (ou exclua) o check-list de saída antes de entregar';
  end if;
  select count(*) into v_abertas from public.os_tarefas t where t.atendimento_id = a.id and t.status <> 'concluida';
  if v_abertas > 0 and not public.tem_excecao(a.id, 'entrega_com_pendencia') then
    raise exception 'Há % tarefa(s) não concluída(s). Conclua ou exclua, ou peça ao administrador para liberar a entrega com pendência', v_abertas;
  end if;
  select garantia_dias into v_garantia from public.oficinas where id = a.oficina_id;

  perform public.encerrar_apontamentos(t.id, null) from public.os_tarefas t where t.atendimento_id = a.id;
  perform set_config('follow.comentario_status',
    case when length(trim(coalesce(p_retirado_por, ''))) > 0 then 'Retirado por ' || left(trim(p_retirado_por), 120) else '' end, true);
  update public.atendimentos set
    status = 'entregue',
    entregue_em = now(),
    entregue_por = auth.uid(),
    garantia_ate = case when v_garantia > 0 then (now() at time zone 'America/Sao_Paulo')::date + v_garantia end
  where id = a.id;
  perform set_config('follow.comentario_status', '', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Registrar exceção (só administrador)
-- ---------------------------------------------------------------------------
create or replace function public.registrar_excecao(p_atendimento uuid, p_tipo public.tipo_excecao, p_justificativa text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.atendimentos;
  v_just text := trim(coalesce(p_justificativa, ''));
  v_saldo numeric(12,2);
  v_nome text;
begin
  select * into a from public.atendimentos where id = p_atendimento and oficina_id = public.oficina_atual() for update;
  if a.id is null or public.papel_atual() is null then
    raise exception 'Atendimento não encontrado';
  end if;
  if public.papel_atual() <> 'admin' then
    raise exception 'Só o administrador autoriza exceções';
  end if;
  if length(v_just) < 10 then
    raise exception 'Escreva uma justificativa (mínimo de 10 caracteres)';
  end if;
  if a.status = 'cancelado' then
    raise exception 'Atendimento cancelado';
  end if;
  if public.tem_excecao(a.id, p_tipo) then
    raise exception 'Esta exceção já foi autorizada';
  end if;

  if p_tipo = 'pronto_sem_revisao' and a.status in ('pronto', 'entregue') then
    raise exception 'O veículo já passou da revisão final';
  elsif p_tipo = 'entrega_com_pendencia' and a.status = 'entregue' then
    raise exception 'O veículo já foi entregue';
  elsif p_tipo = 'credito_autorizado' then
    select round(
      coalesce((select sum(o.total_aprovado) from public.orcamentos o
                where o.atendimento_id = a.id and o.status in ('aprovado', 'aprovado_parcial')), 0)
      - coalesce((select sum(p.valor) from public.pagamentos p where p.atendimento_id = a.id), 0), 2)
    into v_saldo;
    if v_saldo <= 0 then
      raise exception 'Não há saldo em aberto';
    end if;
  end if;

  insert into public.excecoes_atendimento (oficina_id, atendimento_id, tipo, justificativa, valor, autorizado_por)
  values (a.oficina_id, a.id, p_tipo, left(v_just, 500), v_saldo, auth.uid());

  select nome into v_nome from public.perfis where id = auth.uid();
  insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto)
  values (a.oficina_id, a.id, 'comentario',
    'Exceção autorizada' || coalesce(' por ' || v_nome, '') || ': ' || case p_tipo
      when 'pronto_sem_revisao' then 'pronto sem revisão final'
      when 'entrega_com_pendencia' then 'entrega com tarefa pendente'
      else 'crédito/faturamento do saldo' end || '. Motivo: ' || left(v_just, 500));

  if p_tipo = 'credito_autorizado' then
    perform public.atualizar_encerramento(a.id);
  end if;
end;
$$;
revoke execute on function public.registrar_excecao(uuid, public.tipo_excecao, text) from public, anon;
grant execute on function public.registrar_excecao(uuid, public.tipo_excecao, text) to authenticated;
