-- FOLLow · Fase 3 — Orçamento e aprovação
-- Catálogos (serviços, peças, fornecedores), orçamentos versionados com itens e
-- cotações, e aprovação pelo cliente via link público.

-- ---------------------------------------------------------------------------
-- Configurações da oficina
-- ---------------------------------------------------------------------------
alter table public.oficinas
  add column margem_pecas numeric(6,2) not null default 30
    check (margem_pecas >= 0 and margem_pecas <= 1000),
  add column validade_orcamento_dias smallint not null default 7
    check (validade_orcamento_dias between 1 and 90);

-- ---------------------------------------------------------------------------
-- Catálogos
-- ---------------------------------------------------------------------------
create table public.servicos_catalogo (
  id             uuid primary key default gen_random_uuid(),
  oficina_id     uuid not null references public.oficinas (id) on delete cascade,
  nome           text not null check (length(trim(nome)) > 0),
  tempo_minutos  integer check (tempo_minutos is null or tempo_minutos >= 0),
  valor          numeric(12,2) not null default 0 check (valor >= 0),
  ativo          boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (oficina_id, nome)
);

create table public.pecas (
  id              uuid primary key default gen_random_uuid(),
  oficina_id      uuid not null references public.oficinas (id) on delete cascade,
  codigo          text check (codigo is null or length(trim(codigo)) > 0),
  descricao       text not null check (length(trim(descricao)) > 0),
  marca           text,
  custo           numeric(12,2) not null default 0 check (custo >= 0),
  -- Nulo: o preço de venda é calculado com a margem padrão da oficina.
  preco_venda     numeric(12,2) check (preco_venda is null or preco_venda >= 0),
  estoque_atual   numeric(12,2) not null default 0,
  estoque_minimo  numeric(12,2) not null default 0 check (estoque_minimo >= 0),
  ativo           boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (oficina_id, codigo)
);

create table public.fornecedores (
  id                uuid primary key default gen_random_uuid(),
  oficina_id        uuid not null references public.oficinas (id) on delete cascade,
  nome              text not null check (length(trim(nome)) > 0),
  contato           text,
  telefone          text check (telefone is null or telefone ~ '^[0-9]{10,13}$'),
  email             text,
  prazo_medio_dias  smallint check (prazo_medio_dias is null or prazo_medio_dias >= 0),
  observacoes       text,
  ativo             boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (oficina_id, nome)
);

create trigger servicos_catalogo_updated_at before update on public.servicos_catalogo
  for each row execute function public.tocar_updated_at();
create trigger pecas_updated_at before update on public.pecas
  for each row execute function public.tocar_updated_at();
create trigger fornecedores_updated_at before update on public.fornecedores
  for each row execute function public.tocar_updated_at();

-- ---------------------------------------------------------------------------
-- Orçamentos
-- ---------------------------------------------------------------------------
create type public.status_orcamento as enum (
  'rascunho', 'enviado', 'aprovado', 'aprovado_parcial', 'recusado', 'substituido'
);
create type public.tipo_item_orcamento as enum ('servico', 'peca');
create type public.prioridade_item as enum ('urgente', 'recomendado', 'pode_esperar');

create table public.orcamentos (
  id               uuid primary key default gen_random_uuid(),
  oficina_id       uuid not null references public.oficinas (id) on delete cascade,
  atendimento_id   uuid not null references public.atendimentos (id) on delete cascade,
  versao           integer not null,
  -- Complementar: serviços encontrados depois de um orçamento já aprovado.
  complementar     boolean not null default false,
  status           public.status_orcamento not null default 'rascunho',
  validade         date,
  desconto         numeric(12,2) not null default 0 check (desconto >= 0),
  observacoes      text,
  total_servicos   numeric(12,2) not null default 0,
  total_pecas      numeric(12,2) not null default 0,
  total            numeric(12,2) not null default 0,
  total_aprovado   numeric(12,2),
  token_publico    uuid not null default gen_random_uuid() unique,
  enviado_em       timestamptz,
  enviado_por      uuid references auth.users (id) on delete set null,
  respondido_em    timestamptz,
  respondido_por   uuid references auth.users (id) on delete set null,
  resposta_nome    text,
  resposta_ip      text,
  resposta_agente  text,
  motivo_recusa    text,
  criado_por       uuid references auth.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (atendimento_id, versao)
);
create index orcamentos_oficina_idx on public.orcamentos (oficina_id, status);
-- No máximo um orçamento em aberto (rascunho ou aguardando resposta) por atendimento.
create unique index orcamentos_um_aberto on public.orcamentos (atendimento_id)
  where status in ('rascunho', 'enviado');

create table public.orcamento_itens (
  id              uuid primary key default gen_random_uuid(),
  oficina_id      uuid not null references public.oficinas (id) on delete cascade,
  orcamento_id    uuid not null references public.orcamentos (id) on delete cascade,
  ordem           integer not null default 0,
  tipo            public.tipo_item_orcamento not null,
  descricao       text not null check (length(trim(descricao)) > 0),
  servico_id      uuid references public.servicos_catalogo (id) on delete set null,
  peca_id         uuid references public.pecas (id) on delete set null,
  quantidade      numeric(10,2) not null default 1 check (quantidade > 0),
  custo_unitario  numeric(12,2) check (custo_unitario is null or custo_unitario >= 0),
  preco_unitario  numeric(12,2) not null default 0 check (preco_unitario >= 0),
  desconto        numeric(12,2) not null default 0 check (desconto >= 0),
  prioridade      public.prioridade_item not null default 'recomendado',
  fornecedor_id   uuid references public.fornecedores (id) on delete set null,
  prazo_dias      smallint check (prazo_dias is null or prazo_dias >= 0),
  aprovado        boolean,
  created_at      timestamptz not null default now(),
  check (desconto <= round(quantidade * preco_unitario, 2))
);
create index orcamento_itens_orcamento_idx on public.orcamento_itens (orcamento_id, ordem);

create table public.cotacoes (
  id             uuid primary key default gen_random_uuid(),
  oficina_id     uuid not null references public.oficinas (id) on delete cascade,
  item_id        uuid not null references public.orcamento_itens (id) on delete cascade,
  -- "no action": fornecedor com cotações não pode ser excluído (desative-o).
  fornecedor_id  uuid not null references public.fornecedores (id) on delete no action,
  preco          numeric(12,2) not null check (preco >= 0),
  prazo_dias     smallint check (prazo_dias is null or prazo_dias >= 0),
  escolhida      boolean not null default false,
  created_at     timestamptz not null default now()
);
create index cotacoes_item_idx on public.cotacoes (item_id);

-- Funções chamadas pelo próprio banco (security definer) podem registrar a resposta
-- do cliente; usuários comuns (authenticated/anon) não.
create or replace function public.eh_chamada_direta()
returns boolean
language sql
stable
set search_path = ''
as $$ select current_user in ('authenticated', 'anon') $$;

-- Novo orçamento: versão sequencial, validade padrão, complementar automático.
create or replace function public.preparar_orcamento()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_dias smallint;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.atendimento_id::text, 1));
  if not exists (
    select 1 from public.atendimentos a where a.id = new.atendimento_id and a.oficina_id = new.oficina_id
  ) then
    raise exception 'Atendimento não pertence a esta oficina';
  end if;
  select coalesce(max(versao), 0) + 1 into new.versao
  from public.orcamentos where atendimento_id = new.atendimento_id;
  new.complementar := exists (
    select 1 from public.orcamentos o
    where o.atendimento_id = new.atendimento_id and o.status in ('aprovado', 'aprovado_parcial')
  );
  select validade_orcamento_dias into v_dias from public.oficinas where id = new.oficina_id;
  new.validade := coalesce(new.validade, current_date + v_dias);
  new.status := 'rascunho';
  new.total_servicos := 0; new.total_pecas := 0; new.total := -new.desconto; new.total_aprovado := null;
  new.enviado_em := null; new.enviado_por := null; new.respondido_em := null; new.respondido_por := null;
  new.resposta_nome := null; new.resposta_ip := null; new.resposta_agente := null; new.motivo_recusa := null;
  return new;
end;
$$;
create trigger orcamentos_preparar before insert on public.orcamentos
  for each row execute function public.preparar_orcamento();

-- Alterações: trava após o envio, transições de situação válidas e totais.
create or replace function public.atualizar_orcamento()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_aprovados numeric(12,2);
  v_subtotal numeric(12,2);
  v_dias smallint;
begin
  if tg_op = 'DELETE' then
    if old.status <> 'rascunho' and pg_trigger_depth() <= 1 then
      raise exception 'Só é possível excluir orçamento em rascunho';
    end if;
    return old;
  end if;

  if old.status <> 'rascunho' and (
       new.desconto is distinct from old.desconto
    or new.observacoes is distinct from old.observacoes
    or new.validade is distinct from old.validade
  ) then
    raise exception 'Orçamento já enviado não pode ser alterado. Crie uma nova versão.';
  end if;
  if new.versao is distinct from old.versao
    or new.complementar is distinct from old.complementar
    or new.atendimento_id is distinct from old.atendimento_id
    or new.oficina_id is distinct from old.oficina_id
    or new.token_publico is distinct from old.token_publico
    or new.criado_por is distinct from old.criado_por then
    raise exception 'Campo do orçamento não pode ser alterado';
  end if;

  if public.eh_chamada_direta() and (
       new.respondido_em is distinct from old.respondido_em
    or new.respondido_por is distinct from old.respondido_por
    or new.resposta_nome is distinct from old.resposta_nome
    or new.resposta_ip is distinct from old.resposta_ip
    or new.resposta_agente is distinct from old.resposta_agente
    or new.motivo_recusa is distinct from old.motivo_recusa
    or new.enviado_em is distinct from old.enviado_em
    or new.enviado_por is distinct from old.enviado_por
  ) then
    raise exception 'Dados da resposta do cliente não podem ser alterados';
  end if;

  if new.status is distinct from old.status then
    if not (
         (old.status = 'rascunho' and new.status = 'enviado')
      or (old.status = 'enviado' and new.status in ('substituido', 'aprovado', 'aprovado_parcial', 'recusado'))
    ) then
      raise exception 'Mudança de situação do orçamento não permitida';
    end if;
    if new.status in ('aprovado', 'aprovado_parcial', 'recusado') and public.eh_chamada_direta() then
      raise exception 'A resposta do cliente só pode ser registrada pelo link de aprovação ou em "Registrar resposta"';
    end if;
    if new.status = 'enviado' then
      if not exists (select 1 from public.orcamento_itens i where i.orcamento_id = new.id) then
        raise exception 'Inclua pelo menos um item antes de enviar';
      end if;
      select validade_orcamento_dias into v_dias from public.oficinas where id = new.oficina_id;
      if new.validade is null or new.validade < current_date then
        new.validade := current_date + v_dias;
      end if;
      new.enviado_em := now();
      new.enviado_por := auth.uid();
    end if;
  end if;

  -- Totais sempre recalculados a partir dos itens.
  select
    coalesce(sum(round(quantidade * preco_unitario - desconto, 2)) filter (where tipo = 'servico'), 0),
    coalesce(sum(round(quantidade * preco_unitario - desconto, 2)) filter (where tipo = 'peca'), 0),
    coalesce(sum(round(quantidade * preco_unitario - desconto, 2)) filter (where aprovado), 0)
  into new.total_servicos, new.total_pecas, v_aprovados
  from public.orcamento_itens where orcamento_id = new.id;
  v_subtotal := new.total_servicos + new.total_pecas;
  new.total := v_subtotal - new.desconto;
  if new.status = 'enviado' and new.status is distinct from old.status and new.total < 0 then
    raise exception 'O desconto é maior que o valor do orçamento';
  end if;
  new.total_aprovado := case new.status
    when 'aprovado' then new.total
    when 'aprovado_parcial' then
      round(v_aprovados - new.desconto * v_aprovados / nullif(v_subtotal, 0), 2)
    when 'recusado' then 0
    else null
  end;
  return new;
end;
$$;
create trigger orcamentos_atualizar before update or delete on public.orcamentos
  for each row execute function public.atualizar_orcamento();
create trigger orcamentos_updated_at before update on public.orcamentos
  for each row execute function public.tocar_updated_at();

-- Situação do atendimento acompanha o orçamento.
create or replace function public.sincronizar_status_atendimento()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.atendimentos set status = 'em_diagnostico'
    where id = new.atendimento_id and status = 'recebido';
  elsif new.status is distinct from old.status then
    if new.status = 'enviado' then
      update public.atendimentos set status = 'aguardando_aprovacao'
      where id = new.atendimento_id and status not in ('pronto', 'entregue', 'cancelado');
    elsif new.status in ('aprovado', 'aprovado_parcial') then
      update public.atendimentos
      set status = case when exists (
            select 1 from public.orcamento_itens i
            where i.orcamento_id = new.id and i.aprovado and i.tipo = 'peca'
          ) then 'aguardando_pecas'::public.status_atendimento
          else 'em_execucao'::public.status_atendimento end
      where id = new.atendimento_id and status = 'aguardando_aprovacao';
    end if;
  end if;
  return null;
end;
$$;
create trigger orcamentos_status_atendimento after insert or update of status on public.orcamentos
  for each row execute function public.sincronizar_status_atendimento();

-- Itens e cotações só mudam enquanto o orçamento está em rascunho.
create or replace function public.proteger_itens_orcamento()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_orcamento uuid;
  v_oficina uuid;
  v_status public.status_orcamento;
begin
  if tg_op in ('DELETE', 'UPDATE') and pg_trigger_depth() > 1 then
    -- Cascata (ex.: oficina excluída) ou "set null" ao excluir peça/fornecedor do catálogo.
    return coalesce(new, old);
  end if;
  if tg_table_name = 'cotacoes' then
    select i.orcamento_id into v_orcamento from public.orcamento_itens i
    where i.id = coalesce(new.item_id, old.item_id);
  else
    v_orcamento := coalesce(new.orcamento_id, old.orcamento_id);
  end if;
  v_oficina := coalesce(new.oficina_id, old.oficina_id);
  select o.status into v_status from public.orcamentos o
  where o.id = v_orcamento and o.oficina_id = v_oficina;
  if v_status is null then
    raise exception 'Orçamento não pertence a esta oficina';
  end if;

  if v_status <> 'rascunho' then
    -- Única exceção: a resposta do cliente marca itens aprovados (via funções do banco).
    if tg_table_name = 'orcamento_itens' and tg_op = 'UPDATE' and not public.eh_chamada_direta()
       and (to_jsonb(new) - 'aprovado') = (to_jsonb(old) - 'aprovado') then
      return new;
    end if;
    raise exception 'Orçamento já enviado não pode ser alterado. Crie uma nova versão.';
  end if;

  if tg_table_name = 'orcamento_itens' and tg_op <> 'DELETE' then
    new.aprovado := null;
  end if;
  return coalesce(new, old);
end;
$$;
create trigger orcamento_itens_protege before insert or update or delete on public.orcamento_itens
  for each row execute function public.proteger_itens_orcamento();
create trigger cotacoes_protege before insert or update or delete on public.cotacoes
  for each row execute function public.proteger_itens_orcamento();

create or replace function public.tocar_orcamento_do_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.orcamentos set updated_at = now()
  where id = coalesce(new.orcamento_id, old.orcamento_id);
  return null;
end;
$$;
create trigger orcamento_itens_totais after insert or update or delete on public.orcamento_itens
  for each row execute function public.tocar_orcamento_do_item();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.servicos_catalogo enable row level security;
alter table public.pecas             enable row level security;
alter table public.fornecedores      enable row level security;
alter table public.orcamentos        enable row level security;
alter table public.orcamento_itens   enable row level security;
alter table public.cotacoes          enable row level security;

do $$
declare t text;
begin
  foreach t in array array['servicos_catalogo', 'pecas', 'fornecedores', 'orcamentos', 'orcamento_itens', 'cotacoes'] loop
    execute format(
      'create policy %1$s_select on public.%1$I for select to authenticated using (oficina_id = public.oficina_atual())', t);
    execute format(
      'create policy %1$s_editar on public.%1$I for all to authenticated
         using (oficina_id = public.oficina_atual() and public.papel_atual() in (''admin'', ''atendente''))
         with check (oficina_id = public.oficina_atual() and public.papel_atual() in (''admin'', ''atendente''))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Salvar rascunho inteiro (itens + cotações) numa transação. Roda com as
-- permissões de quem chama (RLS vale normalmente).
-- p_dados: { desconto, observacoes, validade, itens: [{ tipo, descricao, ..., cotacoes: [...] }] }
-- ---------------------------------------------------------------------------
create or replace function public.salvar_orcamento(p_id uuid, p_dados jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_oficina uuid;
  v_item jsonb;
  v_cot jsonb;
  v_item_id uuid;
  v_ordem integer := 0;
  v_total numeric;
begin
  select oficina_id into v_oficina from public.orcamentos where id = p_id and status = 'rascunho' for update;
  if v_oficina is null then
    raise exception 'Orçamento não encontrado ou já enviado';
  end if;

  delete from public.orcamento_itens where orcamento_id = p_id;
  for v_item in select * from jsonb_array_elements(coalesce(p_dados->'itens', '[]'::jsonb)) loop
    v_ordem := v_ordem + 1;
    insert into public.orcamento_itens (
      oficina_id, orcamento_id, ordem, tipo, descricao, servico_id, peca_id, quantidade,
      custo_unitario, preco_unitario, desconto, prioridade, fornecedor_id, prazo_dias
    ) values (
      v_oficina, p_id, v_ordem,
      (v_item->>'tipo')::public.tipo_item_orcamento,
      trim(v_item->>'descricao'),
      nullif(v_item->>'servico_id', '')::uuid,
      nullif(v_item->>'peca_id', '')::uuid,
      coalesce((v_item->>'quantidade')::numeric, 1),
      (v_item->>'custo_unitario')::numeric,
      coalesce((v_item->>'preco_unitario')::numeric, 0),
      coalesce((v_item->>'desconto')::numeric, 0),
      coalesce(nullif(v_item->>'prioridade', ''), 'recomendado')::public.prioridade_item,
      nullif(v_item->>'fornecedor_id', '')::uuid,
      (v_item->>'prazo_dias')::smallint
    ) returning id into v_item_id;

    for v_cot in select * from jsonb_array_elements(coalesce(v_item->'cotacoes', '[]'::jsonb)) loop
      insert into public.cotacoes (oficina_id, item_id, fornecedor_id, preco, prazo_dias, escolhida)
      values (
        v_oficina, v_item_id, (v_cot->>'fornecedor_id')::uuid, (v_cot->>'preco')::numeric,
        (v_cot->>'prazo_dias')::smallint, coalesce((v_cot->>'escolhida')::boolean, false)
      );
    end loop;
  end loop;

  update public.orcamentos set
    desconto = coalesce((p_dados->>'desconto')::numeric, 0),
    observacoes = nullif(trim(p_dados->>'observacoes'), ''),
    validade = coalesce((p_dados->>'validade')::date, validade)
  where id = p_id
  returning total into v_total;
  if v_total < 0 then
    raise exception 'O desconto é maior que o valor do orçamento';
  end if;
end;
$$;
revoke execute on function public.salvar_orcamento(uuid, jsonb) from public, anon;
grant execute on function public.salvar_orcamento(uuid, jsonb) to authenticated;

-- Nova versão de um orçamento enviado/recusado (o anterior fica no histórico).
create or replace function public.nova_versao_orcamento(p_id uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  o public.orcamentos;
  v_novo uuid;
  v_item public.orcamento_itens;
  v_item_novo uuid;
begin
  select * into o from public.orcamentos where id = p_id for update;
  if o.id is null then
    raise exception 'Orçamento não encontrado';
  end if;
  if o.status in ('aprovado', 'aprovado_parcial') then
    raise exception 'Orçamento já aprovado. Para novos serviços, crie um orçamento complementar.';
  end if;
  if o.status not in ('enviado', 'recusado') then
    raise exception 'Só é possível criar nova versão de orçamento enviado ou recusado';
  end if;
  if o.status = 'enviado' then
    update public.orcamentos set status = 'substituido' where id = p_id;
  end if;

  insert into public.orcamentos (oficina_id, atendimento_id, desconto, observacoes, criado_por)
  values (o.oficina_id, o.atendimento_id, o.desconto, o.observacoes, auth.uid())
  returning id into v_novo;

  for v_item in select * from public.orcamento_itens where orcamento_id = p_id order by ordem loop
    insert into public.orcamento_itens (
      oficina_id, orcamento_id, ordem, tipo, descricao, servico_id, peca_id, quantidade,
      custo_unitario, preco_unitario, desconto, prioridade, fornecedor_id, prazo_dias
    ) values (
      v_item.oficina_id, v_novo, v_item.ordem, v_item.tipo, v_item.descricao, v_item.servico_id,
      v_item.peca_id, v_item.quantidade, v_item.custo_unitario, v_item.preco_unitario,
      v_item.desconto, v_item.prioridade, v_item.fornecedor_id, v_item.prazo_dias
    ) returning id into v_item_novo;
    insert into public.cotacoes (oficina_id, item_id, fornecedor_id, preco, prazo_dias, escolhida)
    select oficina_id, v_item_novo, fornecedor_id, preco, prazo_dias, escolhida
    from public.cotacoes where item_id = v_item.id;
  end loop;
  return v_novo;
end;
$$;
revoke execute on function public.nova_versao_orcamento(uuid) from public, anon;
grant execute on function public.nova_versao_orcamento(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Resposta do cliente
-- ---------------------------------------------------------------------------
-- Núcleo (não exposto na API): marca itens aprovados e define a situação.
create or replace function public.registrar_resposta(
  p_orcamento uuid, p_aprovados uuid[], p_nome text, p_motivo text,
  p_ip text, p_agente text, p_usuario uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orcamentos;
  v_total_itens integer;
  v_aprovados integer;
  v_status public.status_orcamento;
begin
  select * into o from public.orcamentos where id = p_orcamento for update;
  if o.id is null then
    raise exception 'Orçamento não encontrado';
  end if;
  if o.status <> 'enviado' then
    raise exception 'Este orçamento não está aguardando resposta';
  end if;
  if o.validade < (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Este orçamento venceu em %. Peça à oficina um orçamento atualizado.', to_char(o.validade, 'DD/MM/YYYY');
  end if;
  if length(trim(coalesce(p_nome, ''))) < 2 then
    raise exception 'Informe o nome de quem está respondendo';
  end if;

  select count(*), count(*) filter (where id = any(coalesce(p_aprovados, '{}')))
  into v_total_itens, v_aprovados
  from public.orcamento_itens where orcamento_id = p_orcamento;

  update public.orcamento_itens set aprovado = (id = any(coalesce(p_aprovados, '{}')))
  where orcamento_id = p_orcamento;

  v_status := case
    when v_aprovados = 0 then 'recusado'
    when v_aprovados = v_total_itens then 'aprovado'
    else 'aprovado_parcial'
  end;

  update public.orcamentos set
    status = v_status,
    respondido_em = now(),
    respondido_por = p_usuario,
    resposta_nome = left(trim(p_nome), 120),
    resposta_ip = left(p_ip, 100),
    resposta_agente = left(p_agente, 300),
    motivo_recusa = nullif(left(trim(coalesce(p_motivo, '')), 1000), '')
  where id = p_orcamento
  returning * into o;

  return jsonb_build_object('status', o.status, 'total_aprovado', o.total_aprovado);
end;
$$;
revoke execute on function public.registrar_resposta(uuid, uuid[], text, text, text, text, uuid)
  from public, anon, authenticated;

-- Pelo link público (cliente, sem login). Guarda IP e navegador da requisição.
create or replace function public.responder_orcamento(
  p_token uuid, p_aprovados uuid[], p_nome text, p_motivo text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_headers json := nullif(current_setting('request.headers', true), '')::json;
begin
  select id into v_id from public.orcamentos where token_publico = p_token;
  if v_id is null then
    raise exception 'Orçamento não encontrado';
  end if;
  return public.registrar_resposta(
    v_id, p_aprovados, p_nome, p_motivo,
    trim(split_part(coalesce(v_headers->>'x-forwarded-for', v_headers->>'x-real-ip', ''), ',', 1)),
    v_headers->>'user-agent',
    null
  );
end;
$$;
revoke execute on function public.responder_orcamento(uuid, uuid[], text, text) from public;
grant execute on function public.responder_orcamento(uuid, uuid[], text, text) to anon, authenticated;

-- Pela equipe (cliente respondeu por telefone/presencialmente).
create or replace function public.registrar_resposta_orcamento(
  p_id uuid, p_aprovados uuid[], p_nome text, p_motivo text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.orcamentos
    where id = p_id and oficina_id = public.oficina_atual()
      and public.papel_atual() in ('admin', 'atendente')
  ) then
    raise exception 'Orçamento não encontrado';
  end if;
  return public.registrar_resposta(p_id, p_aprovados, p_nome, p_motivo, null, 'Registrado pela oficina', auth.uid());
end;
$$;
revoke execute on function public.registrar_resposta_orcamento(uuid, uuid[], text, text) from public, anon;
grant execute on function public.registrar_resposta_orcamento(uuid, uuid[], text, text) to authenticated;

-- Página pública do orçamento (sem custos nem fornecedores).
create or replace function public.orcamento_publico(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'oficina', jsonb_build_object('nome', f.nome, 'telefone', f.telefone, 'endereco', f.endereco,
                                  'cnpj', f.cnpj, 'email', f.email),
    'atendimento', jsonb_build_object('numero', a.numero, 'relato_cliente', a.relato_cliente),
    'cliente', jsonb_build_object('nome', cl.nome),
    'veiculo', jsonb_build_object('placa', v.placa, 'marca', v.marca, 'modelo', v.modelo,
                                  'ano', v.ano, 'cor', v.cor),
    'orcamento', jsonb_build_object(
      'versao', o.versao, 'complementar', o.complementar, 'status', o.status,
      'validade', o.validade,
      'vencido', o.status = 'enviado' and o.validade < (now() at time zone 'America/Sao_Paulo')::date,
      'desconto', o.desconto, 'observacoes', o.observacoes,
      'total_servicos', o.total_servicos, 'total_pecas', o.total_pecas, 'total', o.total,
      'total_aprovado', o.total_aprovado, 'enviado_em', o.enviado_em,
      'respondido_em', o.respondido_em, 'resposta_nome', o.resposta_nome,
      'motivo_recusa', o.motivo_recusa),
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'tipo', i.tipo, 'descricao', i.descricao, 'quantidade', i.quantidade,
        'preco_unitario', i.preco_unitario, 'desconto', i.desconto, 'prioridade', i.prioridade,
        'prazo_dias', i.prazo_dias, 'aprovado', i.aprovado) order by i.ordem)
      from public.orcamento_itens i where i.orcamento_id = o.id), '[]'::jsonb)
  )
  from public.orcamentos o
  join public.atendimentos a on a.id = o.atendimento_id
  join public.oficinas f on f.id = o.oficina_id
  join public.clientes cl on cl.id = a.cliente_id
  join public.veiculos v on v.id = a.veiculo_id
  where o.token_publico = p_token and o.status <> 'rascunho'
$$;
revoke execute on function public.orcamento_publico(uuid) from public;
grant execute on function public.orcamento_publico(uuid) to anon, authenticated;

revoke execute on function public.eh_chamada_direta() from public, anon;
grant execute on function public.eh_chamada_direta() to authenticated;
