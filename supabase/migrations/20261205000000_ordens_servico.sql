-- Fase 4 — Ordem de serviço e acompanhamento
-- Tarefas geradas do orçamento aprovado, cronômetro por mecânico, linha do tempo
-- com fotos, Kanban em tempo real, pagamentos, entrega e página pública de acompanhamento.

-- ---------------------------------------------------------------------------
-- Novos campos
-- ---------------------------------------------------------------------------
alter table public.oficinas
  add column garantia_dias smallint not null default 90 check (garantia_dias between 0 and 3650);

alter table public.atendimentos
  add column mecanico_id      uuid references public.perfis (id) on delete set null,
  add column box              text check (box is null or length(box) <= 40),
  add column previsao_entrega timestamptz,
  add column entregue_em      timestamptz,
  add column entregue_por     uuid references auth.users (id) on delete set null,
  add column garantia_ate     date;
create index atendimentos_mecanico_idx on public.atendimentos (mecanico_id) where mecanico_id is not null;

-- Responsável precisa ser da mesma oficina.
create or replace function public.validar_mecanico()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.mecanico_id is not null and not exists (
    select 1 from public.perfis p where p.id = new.mecanico_id and p.oficina_id = new.oficina_id
  ) then
    raise exception 'Responsável não pertence a esta oficina';
  end if;
  return new;
end;
$$;
create trigger atendimentos_valida_mecanico
  before insert or update of mecanico_id on public.atendimentos
  for each row execute function public.validar_mecanico();

-- Entrega só pela função registrar_entrega; depois de entregue, o status não muda.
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
  end if;
  return new;
end;
$$;
create trigger atendimentos_protege_entrega before update on public.atendimentos
  for each row execute function public.proteger_entrega();

-- ---------------------------------------------------------------------------
-- Linha do tempo
-- ---------------------------------------------------------------------------
create type public.tipo_evento as enum ('status', 'comentario', 'foto');

create table public.eventos_atendimento (
  id              uuid primary key default gen_random_uuid(),
  oficina_id      uuid not null references public.oficinas (id) on delete cascade,
  atendimento_id  uuid not null references public.atendimentos (id) on delete cascade,
  tipo            public.tipo_evento not null,
  texto           text check (texto is null or length(texto) <= 2000),
  status          public.status_atendimento,
  foto_path       text unique,
  publico         boolean not null default false,
  autor_id        uuid references auth.users (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  check (tipo <> 'status' or status is not null),
  check (tipo <> 'foto' or foto_path is not null),
  check (tipo <> 'comentario' or length(trim(coalesce(texto, ''))) > 0),
  -- Caminho no Storage: <oficina_id>/servico/<atendimento_id>/<arquivo>
  check (foto_path is null or foto_path like oficina_id::text || '/servico/' || atendimento_id::text || '/%')
);
create index eventos_atendimento_idx on public.eventos_atendimento (atendimento_id, created_at desc);

create or replace function public.validar_evento()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if pg_trigger_depth() > 1 and tg_op <> 'INSERT' then
    return coalesce(new, old);
  end if;
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.atendimentos a where a.id = new.atendimento_id and a.oficina_id = new.oficina_id) then
      raise exception 'Atendimento não pertence a esta oficina';
    end if;
    if public.eh_chamada_direta() then
      if new.tipo = 'status' then
        raise exception 'Mudanças de status são registradas automaticamente';
      end if;
      new.autor_id := auth.uid();
      new.created_at := now();
    end if;
    return new;
  end if;
  if not public.eh_chamada_direta() then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if old.tipo = 'status' then
      raise exception 'O histórico de status não pode ser excluído';
    end if;
    return old;
  end if;
  if (new.tipo, new.texto, new.status, new.foto_path, new.atendimento_id, new.oficina_id, new.autor_id, new.created_at)
     is distinct from
     (old.tipo, old.texto, old.status, old.foto_path, old.atendimento_id, old.oficina_id, old.autor_id, old.created_at) then
    raise exception 'Só a visibilidade para o cliente pode ser alterada';
  end if;
  return new;
end;
$$;
create trigger eventos_valida before insert or update or delete on public.eventos_atendimento
  for each row execute function public.validar_evento();

-- Toda mudança de status entra na linha do tempo (visível ao cliente).
-- O comentário opcional vem de mudar_status_atendimento / registrar_entrega.
create or replace function public.registrar_evento_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, status, texto, publico, autor_id)
    values (new.oficina_id, new.id, 'status', new.status,
            nullif(current_setting('follow.comentario_status', true), ''), true, auth.uid());
  end if;
  return null;
end;
$$;
create trigger atendimentos_evento_status after insert or update of status on public.atendimentos
  for each row execute function public.registrar_evento_status();

insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, status, publico, autor_id, created_at)
select a.oficina_id, a.id, 'status', 'recebido', true, a.criado_por, a.created_at from public.atendimentos a;
insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, status, publico, created_at)
select a.oficina_id, a.id, 'status', a.status, true, a.updated_at from public.atendimentos a where a.status <> 'recebido';

-- ---------------------------------------------------------------------------
-- Tarefas da OS e apontamentos de tempo
-- ---------------------------------------------------------------------------
create type public.status_tarefa as enum ('pendente', 'em_andamento', 'pausada', 'concluida');

create table public.os_tarefas (
  id                   uuid primary key default gen_random_uuid(),
  oficina_id           uuid not null references public.oficinas (id) on delete cascade,
  atendimento_id       uuid not null references public.atendimentos (id) on delete cascade,
  orcamento_item_id    uuid unique references public.orcamento_itens (id) on delete set null,
  tipo                 public.tipo_item_orcamento not null default 'servico',
  descricao            text not null check (length(trim(descricao)) between 1 and 300),
  quantidade           numeric(10,2) not null default 1 check (quantidade > 0),
  status               public.status_tarefa not null default 'pendente',
  mecanico_id          uuid references public.perfis (id) on delete set null,
  posicao              integer not null default 0,
  tempo_estimado_min   integer check (tempo_estimado_min is null or tempo_estimado_min >= 0),
  segundos_trabalhados integer not null default 0 check (segundos_trabalhados >= 0),
  iniciada_em          timestamptz,
  concluida_em         timestamptz,
  concluida_por        uuid references auth.users (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (tipo = 'servico' or status in ('pendente', 'concluida')),
  check ((status = 'concluida') = (concluida_em is not null))
);
create index os_tarefas_atendimento_idx on public.os_tarefas (atendimento_id, posicao);
create index os_tarefas_mecanico_idx on public.os_tarefas (mecanico_id) where mecanico_id is not null;
create trigger os_tarefas_updated_at before update on public.os_tarefas
  for each row execute function public.tocar_updated_at();
create trigger os_tarefas_valida_mecanico before insert or update of mecanico_id on public.os_tarefas
  for each row execute function public.validar_mecanico();

create or replace function public.validar_tarefa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.atendimentos a where a.id = new.atendimento_id and a.oficina_id = new.oficina_id) then
    raise exception 'Atendimento não pertence a esta oficina';
  end if;
  if tg_op = 'INSERT' then
    new.segundos_trabalhados := case when public.eh_chamada_direta() then 0 else new.segundos_trabalhados end;
    if new.posicao = 0 then
      select coalesce(max(posicao), 0) + 1 into new.posicao from public.os_tarefas where atendimento_id = new.atendimento_id;
    end if;
  elsif public.eh_chamada_direta() and pg_trigger_depth() = 1 then
    if new.segundos_trabalhados is distinct from old.segundos_trabalhados
       or new.atendimento_id is distinct from old.atendimento_id
       or new.orcamento_item_id is distinct from old.orcamento_item_id then
      raise exception 'Este campo da tarefa não pode ser alterado';
    end if;
  end if;
  return new;
end;
$$;
create trigger os_tarefas_valida before insert or update on public.os_tarefas
  for each row execute function public.validar_tarefa();

create table public.os_apontamentos (
  id           uuid primary key default gen_random_uuid(),
  oficina_id   uuid not null references public.oficinas (id) on delete cascade,
  tarefa_id    uuid not null references public.os_tarefas (id) on delete cascade,
  mecanico_id  uuid not null references public.perfis (id) on delete cascade,
  inicio       timestamptz not null default now(),
  fim          timestamptz,
  check (fim is null or fim >= inicio)
);
-- Cada pessoa trabalha em uma tarefa por vez.
create unique index os_apontamentos_um_aberto on public.os_apontamentos (mecanico_id) where fim is null;
create index os_apontamentos_tarefa_idx on public.os_apontamentos (tarefa_id);

-- Gera as tarefas da OS a partir dos itens aprovados de um orçamento.
create or replace function public.gerar_tarefas_orcamento(p_orcamento uuid)
returns void
language sql
set search_path = ''
as $$
  insert into public.os_tarefas (oficina_id, atendimento_id, orcamento_item_id, tipo, descricao, quantidade, posicao, tempo_estimado_min)
  select i.oficina_id, o.atendimento_id, i.id, i.tipo, i.descricao, i.quantidade,
         coalesce((select max(t.posicao) from public.os_tarefas t where t.atendimento_id = o.atendimento_id), 0)
           + row_number() over (order by i.tipo, i.ordem),
         case when i.tipo = 'servico' then round(s.tempo_minutos * i.quantidade)::integer end
  from public.orcamento_itens i
  join public.orcamentos o on o.id = i.orcamento_id
  left join public.servicos_catalogo s on s.id = i.servico_id
  where i.orcamento_id = p_orcamento and i.aprovado
  on conflict (orcamento_item_id) do nothing
$$;
revoke execute on function public.gerar_tarefas_orcamento(uuid) from public, anon, authenticated;

create or replace function public.gerar_os_aprovacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('aprovado', 'aprovado_parcial') and old.status is distinct from new.status then
    perform public.gerar_tarefas_orcamento(new.id);
  end if;
  return null;
end;
$$;
-- Dispara antes de orcamentos_status_atendimento (ordem alfabética).
create trigger orcamentos_gerar_os after update of status on public.orcamentos
  for each row execute function public.gerar_os_aprovacao();

do $$
declare r record;
begin
  for r in select id from public.orcamentos where status in ('aprovado', 'aprovado_parcial') order by created_at loop
    perform public.gerar_tarefas_orcamento(r.id);
  end loop;
end $$;

-- Andamento automático do atendimento conforme as tarefas.
create or replace function public.avancar_por_tarefas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.status_atendimento;
begin
  select status into v_status from public.atendimentos where id = new.atendimento_id;
  if new.status = 'concluida' then
    -- Todas as peças chegaram: libera a execução.
    if v_status = 'aguardando_pecas' and not exists (
      select 1 from public.os_tarefas where atendimento_id = new.atendimento_id and tipo = 'peca' and status <> 'concluida'
    ) then
      update public.atendimentos set status = 'em_execucao' where id = new.atendimento_id;
      v_status := 'em_execucao';
    end if;
    -- Tudo concluído: vai para o controle de qualidade.
    if v_status = 'em_execucao' and not exists (
      select 1 from public.os_tarefas where atendimento_id = new.atendimento_id and status <> 'concluida'
    ) then
      update public.atendimentos set status = 'controle_qualidade' where id = new.atendimento_id;
    end if;
  elsif new.status = 'em_andamento' then
    update public.atendimentos set status = 'em_execucao'
    where id = new.atendimento_id and status in ('aguardando_pecas', 'controle_qualidade', 'pronto');
  elsif old.status = 'concluida' then
    -- Tarefa reaberta.
    update public.atendimentos set status = 'em_execucao'
    where id = new.atendimento_id and status in ('controle_qualidade', 'pronto');
  end if;
  return null;
end;
$$;
create trigger os_tarefas_avancar after update of status on public.os_tarefas
  for each row when (old.status is distinct from new.status)
  execute function public.avancar_por_tarefas();

-- Fecha apontamentos abertos (de uma tarefa e/ou de uma pessoa) e soma o tempo.
create or replace function public.encerrar_apontamentos(p_tarefa uuid, p_mecanico uuid)
returns void
language sql
set search_path = ''
as $$
  with fechados as (
    update public.os_apontamentos set fim = now()
    where fim is null
      and (p_tarefa is null or tarefa_id = p_tarefa)
      and (p_mecanico is null or mecanico_id = p_mecanico)
    returning id, tarefa_id, extract(epoch from (fim - inicio))::integer as seg
  ), soma as (
    select tarefa_id, sum(seg)::integer as seg from fechados group by tarefa_id
  )
  update public.os_tarefas t set
    segundos_trabalhados = t.segundos_trabalhados + soma.seg,
    status = case
      when t.status = 'em_andamento' and not exists (
        select 1 from public.os_apontamentos x
        where x.tarefa_id = t.id and x.fim is null and x.id not in (select id from fechados)
      ) then 'pausada'::public.status_tarefa
      else t.status end
  from soma where t.id = soma.tarefa_id
$$;
revoke execute on function public.encerrar_apontamentos(uuid, uuid) from public, anon, authenticated;

-- Busca a tarefa da oficina do usuário, travando-a; erro se o atendimento estiver encerrado.
create or replace function public.tarefa_para_acao(p_tarefa uuid)
returns public.os_tarefas
language plpgsql
set search_path = ''
as $$
declare
  t public.os_tarefas;
  v_status public.status_atendimento;
begin
  select * into t from public.os_tarefas where id = p_tarefa and oficina_id = public.oficina_atual() for update;
  if t.id is null then
    raise exception 'Tarefa não encontrada';
  end if;
  select status into v_status from public.atendimentos where id = t.atendimento_id;
  if v_status in ('entregue', 'cancelado') then
    raise exception 'Este atendimento já foi encerrado';
  end if;
  return t;
end;
$$;
revoke execute on function public.tarefa_para_acao(uuid) from public, anon, authenticated;

create or replace function public.iniciar_tarefa(p_tarefa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.os_tarefas := public.tarefa_para_acao(p_tarefa);
begin
  if t.tipo = 'peca' then
    raise exception 'Peças não têm cronômetro: marque como recebida';
  end if;
  if t.status = 'concluida' then
    raise exception 'Tarefa já concluída. Reabra para continuar.';
  end if;
  -- Pausa o que a pessoa estiver fazendo em outra tarefa.
  perform public.encerrar_apontamentos(null, auth.uid());
  insert into public.os_apontamentos (oficina_id, tarefa_id, mecanico_id)
  values (t.oficina_id, t.id, auth.uid());
  update public.os_tarefas set
    status = 'em_andamento',
    iniciada_em = coalesce(iniciada_em, now()),
    mecanico_id = coalesce(mecanico_id, auth.uid())
  where id = t.id;
  update public.atendimentos set mecanico_id = auth.uid()
  where id = t.atendimento_id and mecanico_id is null;
end;
$$;

create or replace function public.pausar_tarefa(p_tarefa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.os_tarefas := public.tarefa_para_acao(p_tarefa);
begin
  perform public.encerrar_apontamentos(t.id, null);
end;
$$;

create or replace function public.concluir_tarefa(p_tarefa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.os_tarefas := public.tarefa_para_acao(p_tarefa);
begin
  if t.status = 'concluida' then
    return;
  end if;
  perform public.encerrar_apontamentos(t.id, null);
  update public.os_tarefas set status = 'concluida', concluida_em = now(), concluida_por = auth.uid()
  where id = t.id;
end;
$$;

create or replace function public.reabrir_tarefa(p_tarefa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.os_tarefas := public.tarefa_para_acao(p_tarefa);
begin
  if t.status <> 'concluida' then
    return;
  end if;
  update public.os_tarefas set
    status = case when segundos_trabalhados > 0 then 'pausada'::public.status_tarefa else 'pendente'::public.status_tarefa end,
    concluida_em = null, concluida_por = null
  where id = t.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Mudança de status (Kanban). Mecânico só move entre peças, execução e qualidade.
-- ---------------------------------------------------------------------------
create or replace function public.mudar_status_atendimento(
  p_id uuid, p_status public.status_atendimento, p_comentario text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.atendimentos;
  v_papel public.papel_usuario := public.papel_atual();
  v_oficina_mecanico public.status_atendimento[] := array['aguardando_pecas', 'em_execucao', 'controle_qualidade']::public.status_atendimento[];
begin
  select * into a from public.atendimentos where id = p_id and oficina_id = public.oficina_atual() for update;
  if a.id is null or v_papel is null then
    raise exception 'Atendimento não encontrado';
  end if;
  if a.status = p_status then
    return;
  end if;
  if p_status = 'entregue' then
    raise exception 'Use "Registrar entrega" para entregar o veículo';
  end if;
  if a.status = 'entregue' then
    raise exception 'Veículo já entregue: o status não pode mais mudar';
  end if;
  if v_papel = 'mecanico' and not (a.status = any(v_oficina_mecanico) and p_status = any(v_oficina_mecanico)) then
    raise exception 'Mecânicos só movem entre aguardando peças, em execução e controle de qualidade';
  end if;
  if p_status = 'cancelado' and v_papel <> 'admin' and a.status <> 'recebido' and a.status <> 'em_diagnostico' then
    raise exception 'Só o administrador cancela um atendimento já orçado';
  end if;

  if p_status in ('entregue', 'cancelado') then
    perform public.encerrar_apontamentos(t.id, null) from public.os_tarefas t where t.atendimento_id = a.id;
  end if;
  perform set_config('follow.comentario_status', left(trim(coalesce(p_comentario, '')), 500), true);
  update public.atendimentos set status = p_status where id = a.id;
  perform set_config('follow.comentario_status', '', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Pagamentos e entrega
-- ---------------------------------------------------------------------------
create type public.forma_pagamento as enum ('dinheiro', 'pix', 'debito', 'credito', 'boleto', 'outro');

create table public.pagamentos (
  id              uuid primary key default gen_random_uuid(),
  oficina_id      uuid not null references public.oficinas (id) on delete cascade,
  atendimento_id  uuid not null references public.atendimentos (id) on delete cascade,
  forma           public.forma_pagamento not null,
  valor           numeric(12,2) not null check (valor > 0),
  parcelas        smallint not null default 1 check (parcelas between 1 and 24),
  observacao      text check (observacao is null or length(observacao) <= 300),
  recebido_em     timestamptz not null default now(),
  registrado_por  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  check (forma = 'credito' or parcelas = 1)
);
create index pagamentos_atendimento_idx on public.pagamentos (atendimento_id);

create or replace function public.validar_pagamento()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.atendimentos a where a.id = new.atendimento_id and a.oficina_id = new.oficina_id) then
    raise exception 'Atendimento não pertence a esta oficina';
  end if;
  if public.eh_chamada_direta() then
    new.registrado_por := auth.uid();
  end if;
  return new;
end;
$$;
create trigger pagamentos_valida before insert on public.pagamentos
  for each row execute function public.validar_pagamento();

create or replace function public.registrar_entrega(p_id uuid, p_retirado_por text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.atendimentos;
  v_garantia smallint;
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
-- RLS
-- ---------------------------------------------------------------------------
alter table public.eventos_atendimento enable row level security;
alter table public.os_tarefas          enable row level security;
alter table public.os_apontamentos     enable row level security;
alter table public.pagamentos          enable row level security;

create policy eventos_select on public.eventos_atendimento for select to authenticated
  using (oficina_id = public.oficina_atual());
create policy eventos_insert on public.eventos_atendimento for insert to authenticated
  with check (oficina_id = public.oficina_atual());
create policy eventos_update on public.eventos_atendimento for update to authenticated
  using (oficina_id = public.oficina_atual() and (public.papel_atual() in ('admin', 'atendente') or autor_id = auth.uid()))
  with check (oficina_id = public.oficina_atual());
create policy eventos_delete on public.eventos_atendimento for delete to authenticated
  using (oficina_id = public.oficina_atual() and (public.papel_atual() in ('admin', 'atendente') or autor_id = auth.uid()));

create policy tarefas_select on public.os_tarefas for select to authenticated
  using (oficina_id = public.oficina_atual());
create policy tarefas_editor on public.os_tarefas for all to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'))
  with check (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'));

create policy apontamentos_select on public.os_apontamentos for select to authenticated
  using (oficina_id = public.oficina_atual());

create policy pagamentos_editor on public.pagamentos for all to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'))
  with check (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'));

revoke all on public.eventos_atendimento, public.os_tarefas, public.os_apontamentos, public.pagamentos from anon;
grant select, insert, update, delete on public.eventos_atendimento, public.os_tarefas to authenticated;
grant select on public.os_apontamentos to authenticated;
grant select, insert, delete on public.pagamentos to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: fotos do serviço em <oficina>/servico/<atendimento>/ (qualquer papel envia)
-- ---------------------------------------------------------------------------
create or replace function public.foto_servico_publica(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.eventos_atendimento e where e.foto_path = p_path and e.publico)
$$;

create policy servico_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'checklists'
              and (storage.foldername(name))[1] = public.oficina_atual()::text
              and (storage.foldername(name))[2] = 'servico');
create policy servico_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'checklists'
         and (storage.foldername(name))[1] = public.oficina_atual()::text
         and (storage.foldername(name))[2] = 'servico'
         and owner_id = auth.uid()::text);
-- O cliente (sem login) só lê fotos marcadas como visíveis na linha do tempo.
create policy servico_storage_publico on storage.objects for select to anon
  using (bucket_id = 'checklists'
         and (storage.foldername(name))[2] = 'servico'
         and public.foto_servico_publica(name));

-- ---------------------------------------------------------------------------
-- Página pública de acompanhamento (token do atendimento, sem login)
-- ---------------------------------------------------------------------------
create or replace function public.acompanhamento_publico(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'oficina', jsonb_build_object('nome', f.nome, 'telefone', f.telefone, 'endereco', f.endereco),
    'atendimento', jsonb_build_object(
      'numero', a.numero, 'status', a.status, 'criado_em', a.created_at,
      'previsao_entrega', a.previsao_entrega, 'entregue_em', a.entregue_em,
      'garantia_ate', a.garantia_ate, 'relato_cliente', a.relato_cliente),
    'cliente', jsonb_build_object('nome', cl.nome),
    'veiculo', jsonb_build_object('placa', v.placa, 'marca', v.marca, 'modelo', v.modelo, 'cor', v.cor),
    'checklist_entrada', exists (
      select 1 from public.checklists c where c.atendimento_id = a.id and c.tipo = 'entrada' and c.finalizado_em is not null),
    'orcamento_pendente', (
      select o.token_publico from public.orcamentos o
      where o.atendimento_id = a.id and o.status = 'enviado' order by o.versao desc limit 1),
    'tarefas', coalesce((
      select jsonb_agg(jsonb_build_object('descricao', t.descricao, 'tipo', t.tipo, 'status', t.status) order by t.posicao)
      from public.os_tarefas t where t.atendimento_id = a.id), '[]'::jsonb),
    'eventos', coalesce((
      select jsonb_agg(jsonb_build_object('tipo', e.tipo, 'status', e.status, 'texto', e.texto,
                                          'foto_path', e.foto_path, 'criado_em', e.created_at)
                       order by e.created_at desc)
      from (select * from public.eventos_atendimento e
            where e.atendimento_id = a.id and e.publico
            order by e.created_at desc limit 100) e), '[]'::jsonb)
  )
  from public.atendimentos a
  join public.oficinas f on f.id = a.oficina_id
  join public.clientes cl on cl.id = a.cliente_id
  join public.veiculos v on v.id = a.veiculo_id
  where a.token_publico = p_token
$$;

-- ---------------------------------------------------------------------------
-- Permissões das funções
-- ---------------------------------------------------------------------------
revoke execute on function
  public.iniciar_tarefa(uuid), public.pausar_tarefa(uuid), public.concluir_tarefa(uuid), public.reabrir_tarefa(uuid),
  public.mudar_status_atendimento(uuid, public.status_atendimento, text), public.registrar_entrega(uuid, text)
  from public, anon;
grant execute on function
  public.iniciar_tarefa(uuid), public.pausar_tarefa(uuid), public.concluir_tarefa(uuid), public.reabrir_tarefa(uuid),
  public.mudar_status_atendimento(uuid, public.status_atendimento, text), public.registrar_entrega(uuid, text)
  to authenticated;
revoke execute on function public.acompanhamento_publico(uuid) from public;
grant execute on function public.acompanhamento_publico(uuid) to anon, authenticated;
revoke execute on function public.foto_servico_publica(text) from public;
grant execute on function public.foto_servico_publica(text) to anon, authenticated;
revoke execute on function public.registrar_evento_status(), public.gerar_os_aprovacao(), public.avancar_por_tarefas()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tempo real (Kanban e "minhas OS")
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.atendimentos, public.os_tarefas;
  end if;
end $$;
