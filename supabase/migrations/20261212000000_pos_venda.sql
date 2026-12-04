-- Pós-venda: próxima revisão calculada na entrega, avisos de revisão e de garantia
-- vencendo, e pesquisa de satisfação respondida pelo cliente no link de acompanhamento.

alter table public.oficinas
  add column revisao_meses smallint not null default 6 check (revisao_meses between 0 and 36),
  add column revisao_km    integer  not null default 10000 check (revisao_km between 0 and 100000);

alter table public.atendimentos
  add column proxima_revisao_em  date,
  add column proxima_revisao_km  integer check (proxima_revisao_km is null or proxima_revisao_km >= 0),
  -- Quando o balcão mandou (ou dispensou) cada contato de pós-venda.
  add column revisao_lembrada_em timestamptz,
  add column garantia_avisada_em timestamptz,
  add column pesquisa_enviada_em timestamptz;
create index atendimentos_proxima_revisao_idx on public.atendimentos (oficina_id, proxima_revisao_em)
  where proxima_revisao_em is not null;
create index atendimentos_garantia_idx on public.atendimentos (oficina_id, garantia_ate)
  where garantia_ate is not null;

-- Na entrega: próxima revisão por data e por km (km do check-list + intervalo da oficina),
-- e o km do veículo é atualizado.
create or replace function public.calcular_proxima_revisao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meses smallint;
  v_km_intervalo integer;
  v_km integer;
begin
  if new.status <> 'entregue' or old.status = 'entregue' then
    return new;
  end if;
  select revisao_meses, revisao_km into v_meses, v_km_intervalo from public.oficinas where id = new.oficina_id;
  select max(c.km) into v_km from public.checklists c where c.atendimento_id = new.id;
  if v_meses > 0 then
    new.proxima_revisao_em := ((coalesce(new.entregue_em, now()) at time zone 'America/Sao_Paulo')::date + make_interval(months => v_meses))::date;
  end if;
  if v_km is not null and v_km_intervalo > 0 then
    new.proxima_revisao_km := v_km + v_km_intervalo;
  end if;
  if v_km is not null then
    update public.veiculos set km_atual = greatest(coalesce(km_atual, 0), v_km) where id = new.veiculo_id;
  end if;
  return new;
end;
$$;
create trigger atendimentos_proxima_revisao before update of status on public.atendimentos
  for each row execute function public.calcular_proxima_revisao();
revoke execute on function public.calcular_proxima_revisao() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Pesquisa de satisfação (nota de 0 a 10, como o NPS)
-- ---------------------------------------------------------------------------
create table public.pesquisas_satisfacao (
  id              uuid primary key default gen_random_uuid(),
  oficina_id      uuid not null references public.oficinas (id) on delete cascade,
  atendimento_id  uuid not null unique references public.atendimentos (id) on delete cascade,
  nota            smallint not null check (nota between 0 and 10),
  comentario      text check (comentario is null or length(comentario) <= 1000),
  created_at      timestamptz not null default now()
);
create index pesquisas_oficina_idx on public.pesquisas_satisfacao (oficina_id, created_at desc);

alter table public.pesquisas_satisfacao enable row level security;
revoke all on public.pesquisas_satisfacao from anon, authenticated;
grant select on public.pesquisas_satisfacao to authenticated;
create policy pesquisas_select on public.pesquisas_satisfacao for select to authenticated
  using (oficina_id = public.oficina_atual());

-- Situação da pesquisa para a página pública (null se o token não existe).
create or replace function public.pesquisa_publica(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'pode_responder', a.status = 'entregue' and p.id is null and a.entregue_em > now() - interval '60 days',
    'respondida', p.id is not null,
    'nota', p.nota)
  from public.atendimentos a
  left join public.pesquisas_satisfacao p on p.atendimento_id = a.id
  where a.token_publico = p_token;
$$;

create or replace function public.responder_pesquisa(p_token uuid, p_nota smallint, p_comentario text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.atendimentos;
begin
  select * into a from public.atendimentos where token_publico = p_token;
  if a.id is null then
    raise exception 'Link inválido.' using errcode = 'P0002';
  end if;
  if a.status <> 'entregue' then
    raise exception 'A avaliação fica disponível depois da entrega do veículo.';
  end if;
  if a.entregue_em <= now() - interval '60 days' then
    raise exception 'O prazo para avaliar este atendimento terminou.';
  end if;
  if p_nota is null or p_nota not between 0 and 10 then
    raise exception 'Escolha uma nota de 0 a 10.';
  end if;
  insert into public.pesquisas_satisfacao (oficina_id, atendimento_id, nota, comentario)
  values (a.oficina_id, a.id, p_nota, nullif(left(trim(coalesce(p_comentario, '')), 1000), ''))
  on conflict (atendimento_id) do nothing;
  if not found then
    raise exception 'Este atendimento já foi avaliado. Obrigado!';
  end if;
end;
$$;
revoke execute on function public.pesquisa_publica(uuid), public.responder_pesquisa(uuid, smallint, text) from public;
grant execute on function public.pesquisa_publica(uuid), public.responder_pesquisa(uuid, smallint, text) to anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pesquisas_satisfacao') then
    alter publication supabase_realtime add table public.pesquisas_satisfacao;
  end if;
end;
$$;
