-- Agenda: agendamentos de serviço, confirmação pelo cliente e lembrete no WhatsApp.
--
-- O agendamento pode ser de um cliente/veículo já cadastrado ou de alguém novo (nome,
-- telefone e placa livres). Quando o carro chega, vira um atendimento normal.

create type public.status_agendamento as enum ('agendado', 'confirmado', 'chegou', 'faltou', 'cancelado');

create table public.agendamentos (
  id                   uuid primary key default gen_random_uuid(),
  oficina_id           uuid not null references public.oficinas (id) on delete cascade,
  cliente_id           uuid references public.clientes (id) on delete set null,
  veiculo_id           uuid references public.veiculos (id) on delete set null,
  nome                 text not null check (length(trim(nome)) between 1 and 120),
  telefone             text check (telefone is null or telefone ~ '^[0-9]{10,13}$'),
  placa                text check (placa is null or placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  veiculo_descricao    text check (veiculo_descricao is null or length(veiculo_descricao) <= 120),
  servico              text not null check (length(trim(servico)) between 1 and 300),
  observacoes          text check (observacoes is null or length(observacoes) <= 1000),
  inicio               timestamptz not null,
  duracao_min          integer not null default 60 check (duracao_min between 15 and 720),
  mecanico_id          uuid references public.perfis (id) on delete set null,
  status               public.status_agendamento not null default 'agendado',
  atendimento_id       uuid references public.atendimentos (id) on delete set null,
  token_publico        uuid not null default gen_random_uuid() unique,
  confirmado_em        timestamptz,
  confirmado_pelo_cliente boolean not null default false,
  lembrete_enviado_em  timestamptz,
  criado_por           uuid references auth.users (id) on delete set null default auth.uid(),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index agendamentos_inicio_idx on public.agendamentos (oficina_id, inicio);
create index agendamentos_veiculo_idx on public.agendamentos (veiculo_id);

create trigger agendamentos_updated_at before update on public.agendamentos
  for each row execute function public.tocar_updated_at();

-- Cliente e veículo precisam ser da mesma oficina.
create or replace function public.validar_agendamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.cliente_id is not null and not exists (
    select 1 from public.clientes where id = new.cliente_id and oficina_id = new.oficina_id
  ) then
    raise exception 'Cliente não encontrado.' using errcode = '23503';
  end if;
  if new.veiculo_id is not null and not exists (
    select 1 from public.veiculos where id = new.veiculo_id and oficina_id = new.oficina_id
  ) then
    raise exception 'Veículo não encontrado.' using errcode = '23503';
  end if;
  if new.mecanico_id is not null and not exists (
    select 1 from public.perfis where id = new.mecanico_id and oficina_id = new.oficina_id
  ) then
    raise exception 'Mecânico não encontrado.' using errcode = '23503';
  end if;
  if new.atendimento_id is not null and not exists (
    select 1 from public.atendimentos where id = new.atendimento_id and oficina_id = new.oficina_id
  ) then
    raise exception 'Atendimento não encontrado.' using errcode = '23503';
  end if;
  if new.status = 'confirmado' and new.confirmado_em is null then
    new.confirmado_em := now();
  end if;
  return new;
end;
$$;
create trigger agendamentos_validar before insert or update on public.agendamentos
  for each row execute function public.validar_agendamento();

alter table public.agendamentos enable row level security;
revoke all on public.agendamentos from anon, authenticated;
grant select, insert, update, delete on public.agendamentos to authenticated;

-- Toda a equipe vê a agenda; balcão e admin marcam e alteram.
create policy agendamentos_select on public.agendamentos for select to authenticated
  using (oficina_id = public.oficina_atual());
create policy agendamentos_insert on public.agendamentos for insert to authenticated
  with check (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'));
create policy agendamentos_update on public.agendamentos for update to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'))
  with check (oficina_id = public.oficina_atual());
create policy agendamentos_delete on public.agendamentos for delete to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'));

-- ---------------------------------------------------------------------------
-- Página pública do agendamento (/ag/[token]): o cliente confirma ou cancela.
-- ---------------------------------------------------------------------------
create or replace function public.agendamento_publico(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'oficina', jsonb_build_object('nome', o.nome, 'telefone', o.telefone, 'endereco', o.endereco, 'logo', o.logo, 'cor', o.cor_marca),
    'agendamento', jsonb_build_object(
      'nome', split_part(a.nome, ' ', 1), 'servico', a.servico, 'inicio', a.inicio, 'duracao_min', a.duracao_min,
      'status', a.status, 'placa', coalesce(v.placa, a.placa),
      'veiculo', coalesce(nullif(concat_ws(' ', v.marca, v.modelo), ''), a.veiculo_descricao)
    )
  )
  from public.agendamentos a
  join public.oficinas o on o.id = a.oficina_id
  left join public.veiculos v on v.id = a.veiculo_id
  where a.token_publico = p_token
$$;

create or replace function public.responder_agendamento(p_token uuid, p_confirmar boolean)
returns public.status_agendamento
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.agendamentos%rowtype;
begin
  select * into v from public.agendamentos where token_publico = p_token for update;
  if not found then
    raise exception 'Agendamento não encontrado.' using errcode = 'P0002';
  end if;
  if v.status not in ('agendado', 'confirmado') then
    raise exception 'Este agendamento não pode mais ser alterado.' using errcode = 'P0001';
  end if;
  if v.inicio < now() - interval '2 hours' then
    raise exception 'Este horário já passou.' using errcode = 'P0001';
  end if;
  update public.agendamentos set
    status = case when p_confirmar then 'confirmado'::public.status_agendamento else 'cancelado'::public.status_agendamento end,
    confirmado_em = case when p_confirmar then now() else confirmado_em end,
    confirmado_pelo_cliente = p_confirmar or confirmado_pelo_cliente
  where id = v.id;
  return case when p_confirmar then 'confirmado'::public.status_agendamento else 'cancelado'::public.status_agendamento end;
end;
$$;

revoke execute on function public.agendamento_publico(uuid), public.responder_agendamento(uuid, boolean) from public;
grant execute on function public.agendamento_publico(uuid), public.responder_agendamento(uuid, boolean) to anon, authenticated;
revoke execute on function public.validar_agendamento() from public, anon, authenticated;

-- O painel e a agenda se atualizam sozinhos quando o cliente confirma pelo link.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'agendamentos') then
    alter publication supabase_realtime add table public.agendamentos;
  end if;
end $$;
