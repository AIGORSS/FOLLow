-- Financeiro: contas a pagar (despesas), comissão dos mecânicos e fluxo de caixa.
-- O "a receber" vem dos atendimentos com saldo; as entradas, da tabela pagamentos.

create type public.categoria_despesa as enum (
  'pecas', 'aluguel', 'salarios', 'comissoes', 'impostos', 'contas', 'ferramentas', 'outros'
);

create table public.despesas (
  id             uuid primary key default gen_random_uuid(),
  oficina_id     uuid not null default public.oficina_atual() references public.oficinas (id) on delete cascade,
  descricao      text not null check (length(trim(descricao)) between 1 and 200),
  categoria      public.categoria_despesa not null default 'outros',
  valor          numeric(12,2) not null check (valor > 0),
  vencimento     date not null,
  pago_em        date,
  forma          public.forma_pagamento,
  fornecedor_id  uuid references public.fornecedores (id) on delete set null,
  observacao     text check (observacao is null or length(observacao) <= 300),
  criado_por     uuid references auth.users (id) on delete set null default auth.uid(),
  created_at     timestamptz not null default now(),
  check (pago_em is not null or forma is null)
);
create index despesas_oficina_venc_idx on public.despesas (oficina_id, vencimento);
create index despesas_oficina_pago_idx on public.despesas (oficina_id, pago_em) where pago_em is not null;

create or replace function public.validar_despesa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.fornecedor_id is not null
     and not exists (select 1 from public.fornecedores f where f.id = new.fornecedor_id and f.oficina_id = new.oficina_id) then
    raise exception 'Fornecedor não pertence a esta oficina';
  end if;
  if tg_op = 'UPDATE' and new.oficina_id <> old.oficina_id then
    raise exception 'Não é permitido mover a despesa de oficina';
  end if;
  return new;
end;
$$;
create trigger despesas_valida before insert or update on public.despesas
  for each row execute function public.validar_despesa();

alter table public.despesas enable row level security;
revoke all on public.despesas from anon, authenticated;
grant select, insert, update, delete on public.despesas to authenticated;
create policy despesas_editor on public.despesas for all to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'))
  with check (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'));

-- ---------------------------------------------------------------------------
-- Comissão: % sobre a mão de obra (itens de serviço aprovados) das OS entregues
-- ---------------------------------------------------------------------------
alter table public.perfis
  add column comissao_pct numeric(5,2) not null default 0 check (comissao_pct between 0 and 100);

-- Só o administrador define comissões (o usuário pode editar o próprio perfil, mas não isso).
create or replace function public.proteger_comissao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.comissao_pct is distinct from old.comissao_pct
     and public.eh_chamada_direta() and public.papel_atual() is distinct from 'admin' then
    raise exception 'Só o administrador pode alterar a comissão';
  end if;
  return new;
end;
$$;
create trigger perfis_protege_comissao before update of comissao_pct on public.perfis
  for each row execute function public.proteger_comissao();

-- Comissões do período (entregas em dias de Brasília, inclusive). O administrador vê
-- todos; os demais, apenas a própria linha.
create or replace function public.comissoes(p_inicio date, p_fim date)
returns table (
  mecanico_id uuid, nome text, comissao_pct numeric, servicos bigint, base numeric, valor numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_oficina uuid := public.oficina_atual();
  v_admin boolean := public.papel_atual() = 'admin';
begin
  if v_oficina is null then
    raise exception 'Sem oficina' using errcode = '42501';
  end if;
  if p_inicio is null or p_fim is null or p_fim < p_inicio or p_fim - p_inicio > 366 then
    raise exception 'Período inválido (máximo de 1 ano).' using errcode = '22023';
  end if;
  return query
  with itens as (
    select coalesce(t.mecanico_id, t.concluida_por) as mec,
           round(i.quantidade * i.preco_unitario - i.desconto, 2) as valor_item
      from public.os_tarefas t
      join public.orcamento_itens i on i.id = t.orcamento_item_id
      join public.atendimentos a on a.id = t.atendimento_id
     where t.oficina_id = v_oficina
       and t.tipo = 'servico' and t.status = 'concluida'
       and i.aprovado is not false -- tarefa ligada ao item só existe se ele foi aprovado
       and a.status = 'entregue'
       and a.entregue_em >= p_inicio::timestamp at time zone 'America/Sao_Paulo'
       and a.entregue_em < (p_fim + 1)::timestamp at time zone 'America/Sao_Paulo'
  )
  select p.id, p.nome, p.comissao_pct, count(it.mec), coalesce(sum(it.valor_item), 0)::numeric,
         round(coalesce(sum(it.valor_item), 0) * p.comissao_pct / 100, 2)
    from public.perfis p
    left join itens it on it.mec = p.id
   where p.oficina_id = v_oficina
     and (v_admin or p.id = auth.uid())
     and (p.papel = 'mecanico' or it.mec is not null)
   group by p.id, p.nome, p.comissao_pct
   order by p.nome;
end;
$$;
revoke execute on function public.comissoes(date, date), public.proteger_comissao(), public.validar_despesa() from public, anon;
grant execute on function public.comissoes(date, date) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'despesas') then
    alter publication supabase_realtime add table public.despesas;
  end if;
end;
$$;
