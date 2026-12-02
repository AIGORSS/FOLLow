-- FOLLow · Fase 1 — Fundação
-- Oficinas, perfis de usuário, convites, clientes e veículos.
-- Isolamento entre oficinas via Row Level Security (RLS).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
create type public.papel_usuario as enum ('admin', 'atendente', 'mecanico');
create type public.tipo_pessoa as enum ('PF', 'PJ');

-- ---------------------------------------------------------------------------
-- Utilitário: updated_at automático
-- ---------------------------------------------------------------------------
create or replace function public.tocar_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
create table public.oficinas (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null check (length(trim(nome)) > 0),
  cnpj        text check (cnpj ~ '^[0-9]{14}$'),
  telefone    text,
  email       text,
  endereco    text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.perfis (
  id          uuid primary key references auth.users (id) on delete cascade,
  oficina_id  uuid not null references public.oficinas (id) on delete cascade,
  nome        text not null check (length(trim(nome)) > 0),
  email       text,
  papel       public.papel_usuario not null default 'atendente',
  ativo       boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index perfis_oficina_idx on public.perfis (oficina_id);

create table public.convites (
  id          uuid primary key default gen_random_uuid(),
  oficina_id  uuid not null references public.oficinas (id) on delete cascade,
  email       text not null check (email = lower(trim(email)) and email like '%@%'),
  nome        text,
  papel       public.papel_usuario not null default 'atendente',
  criado_por  uuid references auth.users (id) on delete set null,
  aceito_em   timestamptz,
  expira_em   timestamptz not null default now() + interval '7 days',
  created_at  timestamptz not null default now()
);
create unique index convites_pendente_unico
  on public.convites (oficina_id, email) where aceito_em is null;

create table public.clientes (
  id           uuid primary key default gen_random_uuid(),
  oficina_id   uuid not null references public.oficinas (id) on delete cascade,
  tipo_pessoa  public.tipo_pessoa not null default 'PF',
  nome         text not null check (length(trim(nome)) > 0),
  documento    text check (
                 documento is null
                 or (tipo_pessoa = 'PF' and documento ~ '^[0-9]{11}$')
                 or (tipo_pessoa = 'PJ' and documento ~ '^[0-9]{14}$')
               ),
  telefone     text check (telefone is null or telefone ~ '^[0-9]{10,13}$'),
  email        text,
  cep          text check (cep is null or cep ~ '^[0-9]{8}$'),
  endereco     text,
  observacoes  text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (oficina_id, documento)
);
create index clientes_oficina_nome_idx on public.clientes (oficina_id, lower(nome));

create table public.veiculos (
  id           uuid primary key default gen_random_uuid(),
  oficina_id   uuid not null references public.oficinas (id) on delete cascade,
  cliente_id   uuid not null references public.clientes (id) on delete restrict,
  -- Placa sem hífen, maiúscula. Aceita padrão antigo (ABC1234) e Mercosul (ABC1D23).
  placa        text not null check (placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  marca        text,
  modelo       text,
  ano          smallint check (ano is null or ano between 1900 and 2100),
  cor          text,
  chassi       text check (chassi is null or chassi ~ '^[A-HJ-NPR-Z0-9]{17}$'),
  km_atual     integer check (km_atual is null or km_atual >= 0),
  observacoes  text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (oficina_id, placa)
);
create index veiculos_cliente_idx on public.veiculos (cliente_id);

-- O cliente de um veículo precisa ser da mesma oficina.
create or replace function public.validar_veiculo_cliente()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.clientes c
    where c.id = new.cliente_id and c.oficina_id = new.oficina_id
  ) then
    raise exception 'Cliente não pertence a esta oficina';
  end if;
  return new;
end;
$$;

create trigger veiculos_valida_cliente
  before insert or update of cliente_id, oficina_id on public.veiculos
  for each row execute function public.validar_veiculo_cliente();

create trigger oficinas_updated_at before update on public.oficinas
  for each row execute function public.tocar_updated_at();
create trigger perfis_updated_at before update on public.perfis
  for each row execute function public.tocar_updated_at();
create trigger clientes_updated_at before update on public.clientes
  for each row execute function public.tocar_updated_at();
create trigger veiculos_updated_at before update on public.veiculos
  for each row execute function public.tocar_updated_at();

-- ---------------------------------------------------------------------------
-- Funções de contexto (usadas pelas políticas RLS)
-- security definer para não recursar na RLS de perfis.
-- ---------------------------------------------------------------------------
create or replace function public.oficina_atual()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.oficina_id from public.perfis p
  where p.id = auth.uid() and p.ativo
$$;

create or replace function public.papel_atual()
returns public.papel_usuario
language sql
stable
security definer
set search_path = ''
as $$
  select p.papel from public.perfis p
  where p.id = auth.uid() and p.ativo
$$;

-- ---------------------------------------------------------------------------
-- Onboarding: criar oficina / aceitar convite
-- ---------------------------------------------------------------------------
create or replace function public.criar_oficina(p_nome_oficina text, p_nome_usuario text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_oficina uuid;
begin
  if v_uid is null then
    raise exception 'Não autenticado';
  end if;
  if exists (select 1 from public.perfis where id = v_uid) then
    raise exception 'Usuário já pertence a uma oficina';
  end if;

  select email into v_email from auth.users where id = v_uid;

  insert into public.oficinas (nome) values (trim(p_nome_oficina))
  returning id into v_oficina;

  insert into public.perfis (id, oficina_id, nome, email, papel)
  values (v_uid, v_oficina, trim(p_nome_usuario), v_email, 'admin');

  return v_oficina;
end;
$$;

-- Convite pendente para o e-mail (confirmado) do usuário logado.
create or replace function public.convite_pendente()
returns table (convite_id uuid, oficina_nome text, papel public.papel_usuario, nome text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, o.nome, c.papel, c.nome
  from public.convites c
  join public.oficinas o on o.id = c.oficina_id
  join auth.users u on u.id = auth.uid()
  where c.email = lower(u.email)
    and u.email_confirmed_at is not null
    and c.aceito_em is null
    and c.expira_em > now()
  order by c.created_at desc
  limit 1
$$;

create or replace function public.aceitar_convite(p_nome_usuario text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_confirmado timestamptz;
  v_convite public.convites%rowtype;
begin
  if v_uid is null then
    raise exception 'Não autenticado';
  end if;
  if exists (select 1 from public.perfis where id = v_uid) then
    raise exception 'Usuário já pertence a uma oficina';
  end if;

  select lower(email), email_confirmed_at into v_email, v_confirmado
  from auth.users where id = v_uid;

  if v_confirmado is null then
    raise exception 'Confirme seu e-mail antes de aceitar o convite';
  end if;

  select * into v_convite from public.convites
  where email = v_email and aceito_em is null and expira_em > now()
  order by created_at desc
  limit 1
  for update;

  if not found then
    raise exception 'Nenhum convite pendente para este e-mail';
  end if;

  insert into public.perfis (id, oficina_id, nome, email, papel)
  values (v_uid, v_convite.oficina_id,
          coalesce(nullif(trim(p_nome_usuario), ''), v_convite.nome, v_email),
          v_email, v_convite.papel);

  update public.convites set aceito_em = now() where id = v_convite.id;

  return v_convite.oficina_id;
end;
$$;

-- Impede que o último administrador ativo seja rebaixado ou desativado.
create or replace function public.proteger_ultimo_admin()
returns trigger
language plpgsql
as $$
begin
  if old.papel = 'admin' and old.ativo
     and (new.papel <> 'admin' or not new.ativo)
     and not exists (
       select 1 from public.perfis
       where oficina_id = old.oficina_id and papel = 'admin' and ativo and id <> old.id
     ) then
    raise exception 'A oficina precisa de pelo menos um administrador ativo';
  end if;
  return new;
end;
$$;

create trigger perfis_protege_admin before update on public.perfis
  for each row execute function public.proteger_ultimo_admin();

-- Usuário não pode trocar de oficina nem alterar o próprio papel/status.
create or replace function public.proteger_campos_perfil()
returns trigger
language plpgsql
as $$
begin
  if new.oficina_id <> old.oficina_id or new.id <> old.id then
    raise exception 'Não é permitido mover o usuário de oficina';
  end if;
  if old.id = auth.uid() and (new.papel <> old.papel or new.ativo <> old.ativo) then
    raise exception 'Você não pode alterar seu próprio papel ou status';
  end if;
  return new;
end;
$$;

create trigger perfis_protege_campos before update on public.perfis
  for each row execute function public.proteger_campos_perfil();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.oficinas enable row level security;
alter table public.perfis   enable row level security;
alter table public.convites enable row level security;
alter table public.clientes enable row level security;
alter table public.veiculos enable row level security;

-- Oficinas: membros leem; admin edita.
create policy oficinas_select on public.oficinas for select to authenticated
  using (id = public.oficina_atual());
create policy oficinas_update on public.oficinas for update to authenticated
  using (id = public.oficina_atual() and public.papel_atual() = 'admin')
  with check (id = public.oficina_atual());

-- Perfis: membros veem a equipe; admin edita qualquer um; usuário edita o próprio.
create policy perfis_select on public.perfis for select to authenticated
  using (oficina_id = public.oficina_atual() or id = auth.uid());
create policy perfis_update on public.perfis for update to authenticated
  using (oficina_id = public.oficina_atual()
         and (public.papel_atual() = 'admin' or id = auth.uid()))
  with check (oficina_id = public.oficina_atual());

-- Convites: apenas admin.
create policy convites_admin on public.convites for all to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() = 'admin')
  with check (oficina_id = public.oficina_atual() and public.papel_atual() = 'admin');

-- Clientes e veículos: todos da oficina leem; admin/atendente escrevem.
create policy clientes_select on public.clientes for select to authenticated
  using (oficina_id = public.oficina_atual());
create policy clientes_insert on public.clientes for insert to authenticated
  with check (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'));
create policy clientes_update on public.clientes for update to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'))
  with check (oficina_id = public.oficina_atual());
create policy clientes_delete on public.clientes for delete to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'));

create policy veiculos_select on public.veiculos for select to authenticated
  using (oficina_id = public.oficina_atual());
create policy veiculos_insert on public.veiculos for insert to authenticated
  with check (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'));
create policy veiculos_update on public.veiculos for update to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'))
  with check (oficina_id = public.oficina_atual());
create policy veiculos_delete on public.veiculos for delete to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'));

-- ---------------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------------
revoke all on public.oficinas, public.perfis, public.convites, public.clientes, public.veiculos from anon;
grant select, update on public.oficinas to authenticated;
grant select, update on public.perfis to authenticated;
grant select, insert, update, delete on public.convites, public.clientes, public.veiculos to authenticated;

revoke execute on function public.oficina_atual(), public.papel_atual(),
  public.criar_oficina(text, text), public.convite_pendente(), public.aceitar_convite(text)
  from public, anon;
grant execute on function public.oficina_atual(), public.papel_atual(),
  public.criar_oficina(text, text), public.convite_pendente(), public.aceitar_convite(text)
  to authenticated;
