-- Etapa 2 do plano AutoSyn: só executa o que o cliente autorizou.
--
-- * O mecânico (ou o balcão) sugere um serviço adicional; o balcão inclui a sugestão
--   no orçamento (complementar, se já houver um aprovado) ou a descarta.
-- * Decisão D-08: sem nenhum serviço aprovado, o carro é devolvido sem cobrança.
--   Nesse caso a revisão final não é exigida para "Pronto" e a OS se encerra na entrega.

-- ---------------------------------------------------------------------------
-- Sugestões de serviço adicional
-- ---------------------------------------------------------------------------
create table public.sugestoes_servico (
  id                 uuid primary key default gen_random_uuid(),
  oficina_id         uuid not null references public.oficinas (id) on delete cascade,
  atendimento_id     uuid not null references public.atendimentos (id) on delete cascade,
  tipo               public.tipo_item_orcamento not null default 'servico',
  descricao          text not null check (length(trim(descricao)) between 1 and 300),
  prioridade         public.prioridade_item not null default 'recomendado',
  justificativa      text check (justificativa is null or length(justificativa) <= 500),
  situacao           text not null default 'pendente' check (situacao in ('pendente', 'orcada', 'descartada')),
  orcamento_item_id  uuid references public.orcamento_itens (id) on delete set null,
  motivo_descarte    text check (motivo_descarte is null or length(motivo_descarte) <= 300),
  criado_por         uuid references auth.users (id) on delete set null,
  resolvido_por      uuid references auth.users (id) on delete set null,
  resolvido_em       timestamptz,
  created_at         timestamptz not null default now()
);
create index sugestoes_servico_atendimento_idx on public.sugestoes_servico (atendimento_id, created_at);
create index sugestoes_servico_pendentes_idx on public.sugestoes_servico (oficina_id) where situacao = 'pendente';

alter table public.sugestoes_servico enable row level security;
create policy sugestoes_select on public.sugestoes_servico for select to authenticated
  using (oficina_id = public.oficina_atual());
revoke all on public.sugestoes_servico from anon, authenticated;
grant select on public.sugestoes_servico to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.sugestoes_servico;
  end if;
end $$;

create or replace function public.sugerir_servico_adicional(
  p_atendimento uuid, p_descricao text, p_tipo public.tipo_item_orcamento default 'servico',
  p_prioridade public.prioridade_item default 'recomendado', p_justificativa text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.atendimentos;
  v_desc text := trim(coalesce(p_descricao, ''));
  v_just text := nullif(trim(coalesce(p_justificativa, '')), '');
  v_nome text;
  v_id uuid;
begin
  select * into a from public.atendimentos where id = p_atendimento and oficina_id = public.oficina_atual();
  if a.id is null or public.papel_atual() is null then
    raise exception 'Atendimento não encontrado';
  end if;
  if a.status in ('entregue', 'cancelado') then
    raise exception 'Este atendimento já foi encerrado';
  end if;
  if length(v_desc) = 0 or length(v_desc) > 300 then
    raise exception 'Descreva o serviço (até 300 caracteres)';
  end if;
  if length(coalesce(v_just, '')) > 500 then
    raise exception 'Motivo muito longo (máximo de 500 caracteres)';
  end if;

  insert into public.sugestoes_servico (oficina_id, atendimento_id, tipo, descricao, prioridade, justificativa, criado_por)
  values (a.oficina_id, a.id, coalesce(p_tipo, 'servico'), v_desc, coalesce(p_prioridade, 'recomendado'), v_just, auth.uid())
  returning id into v_id;

  select nome into v_nome from public.perfis where id = auth.uid();
  insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto)
  values (a.oficina_id, a.id, 'comentario',
    'Serviço adicional sugerido' || coalesce(' por ' || v_nome, '') || ': ' || v_desc
    || case coalesce(p_prioridade, 'recomendado') when 'urgente' then ' (urgente)' when 'pode_esperar' then ' (pode esperar)' else '' end
    || coalesce('. Motivo: ' || v_just, '') || '. Aguardando orçamento e autorização do cliente.');
  return v_id;
end;
$$;
revoke execute on function public.sugerir_servico_adicional(uuid, text, public.tipo_item_orcamento, public.prioridade_item, text) from public, anon;
grant execute on function public.sugerir_servico_adicional(uuid, text, public.tipo_item_orcamento, public.prioridade_item, text) to authenticated;

-- Balcão: põe a sugestão num orçamento em rascunho (cria um, complementar se preciso).
create or replace function public.incluir_sugestao_orcamento(p_sugestao uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.sugestoes_servico;
  v_status public.status_atendimento;
  v_orcamento uuid;
  v_item uuid;
begin
  select * into s from public.sugestoes_servico where id = p_sugestao and oficina_id = public.oficina_atual() for update;
  if s.id is null or public.papel_atual() not in ('admin', 'atendente') then
    raise exception 'Sugestão não encontrada';
  end if;
  if s.situacao <> 'pendente' then
    raise exception 'Esta sugestão já foi resolvida';
  end if;
  select status into v_status from public.atendimentos where id = s.atendimento_id for update;
  if v_status in ('entregue', 'cancelado') then
    raise exception 'Este atendimento já foi encerrado';
  end if;
  if exists (select 1 from public.orcamentos o where o.atendimento_id = s.atendimento_id and o.status = 'enviado') then
    raise exception 'Há um orçamento enviado aguardando o cliente. Inclua depois da resposta (ou crie uma nova versão)';
  end if;

  select o.id into v_orcamento from public.orcamentos o where o.atendimento_id = s.atendimento_id and o.status = 'rascunho';
  if v_orcamento is null then
    insert into public.orcamentos (oficina_id, atendimento_id, criado_por)
    values (s.oficina_id, s.atendimento_id, auth.uid())
    returning id into v_orcamento;
  end if;

  insert into public.orcamento_itens (oficina_id, orcamento_id, ordem, tipo, descricao, quantidade, preco_unitario, prioridade)
  values (s.oficina_id, v_orcamento,
    coalesce((select max(i.ordem) + 1 from public.orcamento_itens i where i.orcamento_id = v_orcamento), 0),
    s.tipo, s.descricao, 1, 0, s.prioridade)
  returning id into v_item;

  update public.sugestoes_servico
  set situacao = 'orcada', orcamento_item_id = v_item, resolvido_por = auth.uid(), resolvido_em = now()
  where id = s.id;
  return v_orcamento;
end;
$$;
revoke execute on function public.incluir_sugestao_orcamento(uuid) from public, anon;
grant execute on function public.incluir_sugestao_orcamento(uuid) to authenticated;

create or replace function public.descartar_sugestao(p_sugestao uuid, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.sugestoes_servico;
  v_motivo text := nullif(left(trim(coalesce(p_motivo, '')), 300), '');
begin
  select * into s from public.sugestoes_servico where id = p_sugestao and oficina_id = public.oficina_atual() for update;
  if s.id is null or public.papel_atual() not in ('admin', 'atendente') then
    raise exception 'Sugestão não encontrada';
  end if;
  if s.situacao <> 'pendente' then
    raise exception 'Esta sugestão já foi resolvida';
  end if;
  update public.sugestoes_servico
  set situacao = 'descartada', motivo_descarte = v_motivo, resolvido_por = auth.uid(), resolvido_em = now()
  where id = s.id;
  insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto)
  values (s.oficina_id, s.atendimento_id, 'comentario',
    'Sugestão de serviço adicional descartada: ' || s.descricao || coalesce('. Motivo: ' || v_motivo, ''));
end;
$$;
revoke execute on function public.descartar_sugestao(uuid, text) from public, anon;
grant execute on function public.descartar_sugestao(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- D-08: nenhum serviço aprovado → devolução sem cobrança
-- ---------------------------------------------------------------------------
create or replace function public.tem_servico_aprovado(p_atendimento uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.orcamentos o
                 where o.atendimento_id = p_atendimento and o.status in ('aprovado', 'aprovado_parcial'))
$$;
revoke execute on function public.tem_servico_aprovado(uuid) from public, anon, authenticated;

create or replace function public.exigir_revisao_final()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'pronto' and old.status is distinct from 'pronto'
     and (select o.exigir_revisao_final from public.oficinas o where o.id = new.oficina_id)
     and public.tem_servico_aprovado(new.id)
     and not exists (select 1 from public.checklists c
                     where c.atendimento_id = new.id and c.tipo = 'saida' and c.finalizado_em is not null)
     and not public.tem_excecao(new.id, 'pronto_sem_revisao') then
    raise exception 'Faça a revisão final (check-list de saída assinado) antes de marcar como pronto para retirada';
  end if;
  return new;
end;
$$;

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
    values (a.oficina_id, a.id, 'comentario', case
      when v_situacao = 'credito_autorizado' then 'OS encerrada com crédito/faturamento autorizado (saldo em aberto)'
      when v_situacao = 'sem_valor' and not public.tem_servico_aprovado(a.id) then 'OS encerrada sem execução de serviços (sem cobrança)'
      else 'OS encerrada: veículo entregue e pagamento regularizado' end);
  elsif not v_ok and a.encerrado_em is not null then
    update public.atendimentos set encerrado_em = null, encerrado_por = null where id = a.id;
    insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto)
    values (a.oficina_id, a.id, 'comentario', 'OS reaberta: há saldo em aberto');
  end if;
end;
$$;
