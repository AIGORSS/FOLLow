-- Estoque de peças: movimentos (entrada, saída, ajuste), baixa automática na entrega
-- e entrada automática quando a peça comprada para uma OS chega ("Recebi").
--
-- O saldo fica em pecas.estoque_atual e só muda por movimento. Movimentos não são
-- editados nem apagados: um erro se corrige com um ajuste.

create type public.tipo_movimento_estoque as enum ('entrada', 'saida', 'ajuste');

create table public.estoque_movimentos (
  id              uuid primary key default gen_random_uuid(),
  oficina_id      uuid not null references public.oficinas (id) on delete cascade,
  peca_id         uuid not null references public.pecas (id) on delete cascade,
  tipo            public.tipo_movimento_estoque not null,
  -- Variação do saldo: positiva na entrada, negativa na saída, qualquer sinal no ajuste.
  quantidade      numeric(12,2) not null check (quantidade <> 0),
  custo_unitario  numeric(12,2) check (custo_unitario is null or custo_unitario >= 0),
  fornecedor_id   uuid references public.fornecedores (id) on delete set null,
  atendimento_id  uuid references public.atendimentos (id) on delete set null,
  os_tarefa_id    uuid references public.os_tarefas (id) on delete set null,
  -- 'manual', 'compra_os' (Recebi) ou 'entrega' (baixa automática).
  origem          text not null default 'manual' check (origem in ('manual', 'compra_os', 'entrega')),
  observacao      text check (observacao is null or length(observacao) <= 300),
  saldo_apos      numeric(12,2),
  criado_por      uuid references auth.users (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  check ((tipo = 'entrada' and quantidade > 0) or (tipo = 'saida' and quantidade < 0) or tipo = 'ajuste')
);
create index estoque_movimentos_peca_idx on public.estoque_movimentos (peca_id, created_at desc);
-- Cada tarefa gera no máximo uma entrada (Recebi) e uma baixa (entrega).
create unique index estoque_movimentos_tarefa_origem on public.estoque_movimentos (os_tarefa_id, origem)
  where os_tarefa_id is not null;

-- Valida o movimento e calcula o saldo depois dele. O saldo da peça só é alterado
-- depois que o movimento é gravado (em "on conflict do nothing", o movimento repetido
-- é descartado sem mexer no saldo).
create or replace function public.validar_movimento_estoque()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.pecas where id = new.peca_id and oficina_id = new.oficina_id) then
    raise exception 'Peça não encontrada.' using errcode = '23503';
  end if;
  if new.fornecedor_id is not null and not exists (
    select 1 from public.fornecedores where id = new.fornecedor_id and oficina_id = new.oficina_id
  ) then
    raise exception 'Fornecedor não encontrado.' using errcode = '23503';
  end if;
  if new.atendimento_id is not null and not exists (
    select 1 from public.atendimentos where id = new.atendimento_id and oficina_id = new.oficina_id
  ) then
    raise exception 'Atendimento não encontrado.' using errcode = '23503';
  end if;
  new.saldo_apos := (select estoque_atual from public.pecas where id = new.peca_id) + new.quantidade;
  return new;
end;
$$;
create trigger estoque_movimentos_validar before insert on public.estoque_movimentos
  for each row execute function public.validar_movimento_estoque();

-- Aplica o movimento no saldo (e atualiza o custo da peça na entrada com custo).
create or replace function public.aplicar_movimento_estoque()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.pecas
     set estoque_atual = estoque_atual + new.quantidade,
         custo = case when new.tipo = 'entrada' and new.custo_unitario is not null and new.custo_unitario > 0
                      then new.custo_unitario else custo end
   where id = new.peca_id;
  return null;
end;
$$;
create trigger estoque_movimentos_aplicar after insert on public.estoque_movimentos
  for each row execute function public.aplicar_movimento_estoque();

alter table public.estoque_movimentos enable row level security;
revoke all on public.estoque_movimentos from anon, authenticated;
grant select, insert on public.estoque_movimentos to authenticated;
create policy estoque_movimentos_select on public.estoque_movimentos for select to authenticated
  using (oficina_id = public.oficina_atual());
create policy estoque_movimentos_insert on public.estoque_movimentos for insert to authenticated
  with check (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente') and origem = 'manual');

-- ---------------------------------------------------------------------------
-- Peça comprada para a OS chegou ("Recebi" no painel do balcão): entra no estoque.
-- Na entrega do veículo, as peças da OS ligadas ao catálogo dão baixa. Assim, a peça
-- comprada para o carro entra e sai (saldo igual), e a tirada da prateleira só sai.
-- ---------------------------------------------------------------------------
create or replace function public.registrar_peca_recebida(p_tarefa uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.os_tarefas%rowtype;
  v_peca uuid;
begin
  if public.papel_atual() not in ('admin', 'atendente') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  select * into v from public.os_tarefas where id = p_tarefa and oficina_id = public.oficina_atual();
  if not found then
    raise exception 'Tarefa não encontrada.' using errcode = 'P0002';
  end if;
  if v.tipo <> 'peca' or v.status <> 'concluida' or v.orcamento_item_id is null then
    return false;
  end if;
  select peca_id into v_peca from public.orcamento_itens where id = v.orcamento_item_id;
  if v_peca is null then
    return false;
  end if;
  insert into public.estoque_movimentos (oficina_id, peca_id, tipo, quantidade, atendimento_id, os_tarefa_id, origem, observacao)
  values (v.oficina_id, v_peca, 'entrada', v.quantidade, v.atendimento_id, v.id, 'compra_os', 'Peça recebida para a OS')
  on conflict (os_tarefa_id, origem) where os_tarefa_id is not null do nothing;
  return found;
end;
$$;
revoke execute on function public.registrar_peca_recebida(uuid) from public, anon;
grant execute on function public.registrar_peca_recebida(uuid) to authenticated;

create or replace function public.estoque_baixa_entrega()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status <> 'entregue' or old.status = 'entregue' then
    return null;
  end if;
  insert into public.estoque_movimentos (oficina_id, peca_id, tipo, quantidade, atendimento_id, os_tarefa_id, origem, observacao)
  select t.oficina_id, i.peca_id, 'saida', -t.quantidade, t.atendimento_id, t.id, 'entrega', 'Baixa na entrega do veículo'
    from public.os_tarefas t
    join public.orcamento_itens i on i.id = t.orcamento_item_id
   where t.atendimento_id = new.id and t.tipo = 'peca' and i.peca_id is not null
  on conflict (os_tarefa_id, origem) where os_tarefa_id is not null do nothing;
  return null;
end;
$$;
create trigger atendimentos_estoque_baixa after update of status on public.atendimentos
  for each row execute function public.estoque_baixa_entrega();

revoke execute on function public.validar_movimento_estoque(), public.aplicar_movimento_estoque(), public.estoque_baixa_entrega()
  from public, anon, authenticated;

-- Telas de estoque atualizam sozinhas a cada movimento.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'estoque_movimentos') then
    alter publication supabase_realtime add table public.estoque_movimentos;
  end if;
end;
$$;
