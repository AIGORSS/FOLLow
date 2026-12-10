-- AutoSyn · Liberação de uso das oficinas
-- Toda oficina nova nasce "em análise": o responsável pede o acesso no primeiro login, o dono da
-- plataforma recebe um e-mail e libera (ou recusa) na tela /plataforma. Enquanto não for liberada,
-- a equipe não enxerga nem grava nada: oficina_atual() e papel_atual() só respondem para oficina
-- liberada, e todas as políticas RLS passam por elas.

alter table public.oficinas
  add column acesso text not null default 'em_analise'
    check (acesso in ('em_analise', 'liberada', 'recusada')),
  add column acesso_decidido_em timestamptz,
  add column acesso_motivo text check (acesso_motivo is null or length(acesso_motivo) <= 500),
  add column responsavel_telefone text
    check (responsavel_telefone is null or responsavel_telefone ~ '^[0-9]{10,13}$'),
  add column cidade text check (cidade is null or length(trim(cidade)) between 1 and 120),
  add column mensagem_solicitacao text
    check (mensagem_solicitacao is null or length(mensagem_solicitacao) <= 500);

-- As oficinas que já usam o sistema continuam liberadas.
update public.oficinas set acesso = 'liberada', acesso_decidido_em = now();

-- ---------------------------------------------------------------------------
-- Quem administra a plataforma (por e-mail confirmado). Sem acesso direto pelo app.
-- ---------------------------------------------------------------------------
create table public.plataforma_admins (
  email      text primary key check (email = lower(trim(email)) and email like '%@%'),
  created_at timestamptz not null default now()
);
alter table public.plataforma_admins enable row level security;
revoke all on public.plataforma_admins from public, anon, authenticated;

create or replace function public.eh_admin_plataforma()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join public.plataforma_admins a on a.email = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
  )
$$;

-- ---------------------------------------------------------------------------
-- Contexto das políticas: só oficina liberada.
-- ---------------------------------------------------------------------------
create or replace function public.oficina_atual()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.oficina_id
  from public.perfis p
  join public.oficinas o on o.id = p.oficina_id
  where p.id = auth.uid() and p.ativo and o.acesso = 'liberada'
$$;

create or replace function public.papel_atual()
returns public.papel_usuario
language sql
stable
security definer
set search_path = ''
as $$
  select p.papel
  from public.perfis p
  join public.oficinas o on o.id = p.oficina_id
  where p.id = auth.uid() and p.ativo and o.acesso = 'liberada'
$$;

-- A situação do acesso só muda pela decisão da plataforma (ou pelo servidor).
create or replace function public.proteger_acesso_oficina()
returns trigger
language plpgsql
as $$
begin
  if public.eh_chamada_direta() and (
       new.acesso is distinct from old.acesso
    or new.acesso_decidido_em is distinct from old.acesso_decidido_em
    or new.acesso_motivo is distinct from old.acesso_motivo
  ) then
    raise exception 'A liberação da oficina é feita pela plataforma';
  end if;
  return new;
end;
$$;

create trigger oficinas_protege_acesso before update on public.oficinas
  for each row execute function public.proteger_acesso_oficina();

-- ---------------------------------------------------------------------------
-- Pedido de acesso: criar a oficina já com os dados de contato do responsável.
-- ---------------------------------------------------------------------------
drop function public.criar_oficina(text, text);

create or replace function public.criar_oficina(
  p_nome_oficina text,
  p_nome_usuario text,
  p_telefone text default null,
  p_cidade text default null,
  p_mensagem text default null
)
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

  insert into public.oficinas (nome, telefone, responsavel_telefone, cidade, mensagem_solicitacao)
  values (
    trim(p_nome_oficina),
    nullif(regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'), ''),
    nullif(regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'), ''),
    nullif(trim(coalesce(p_cidade, '')), ''),
    nullif(trim(coalesce(p_mensagem, '')), '')
  )
  returning id into v_oficina;

  insert into public.perfis (id, oficina_id, nome, email, papel)
  values (v_uid, v_oficina, trim(p_nome_usuario), v_email, 'admin');

  return v_oficina;
end;
$$;

-- Situação da oficina do usuário logado (também quando ainda não foi liberada).
create or replace function public.situacao_acesso()
returns table (oficina_id uuid, oficina_nome text, acesso text, motivo text, solicitado_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.nome, o.acesso, o.acesso_motivo, o.created_at
  from public.perfis p
  join public.oficinas o on o.id = p.oficina_id
  where p.id = auth.uid()
$$;

-- Lista para o dono da plataforma: pedidos em análise primeiro.
create or replace function public.solicitacoes_acesso()
returns table (
  oficina_id uuid, oficina_nome text, cidade text, telefone text, mensagem text,
  responsavel_nome text, responsavel_email text, acesso text, motivo text,
  solicitado_em timestamptz, decidido_em timestamptz, usuarios bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.eh_admin_plataforma() then
    raise exception 'Sem permissão';
  end if;
  return query
    select o.id, o.nome, o.cidade, o.responsavel_telefone, o.mensagem_solicitacao,
           r.nome, r.email, o.acesso, o.acesso_motivo, o.created_at, o.acesso_decidido_em,
           (select count(*) from public.perfis x where x.oficina_id = o.id)
    from public.oficinas o
    left join lateral (
      select p.nome, p.email from public.perfis p
      where p.oficina_id = o.id and p.papel = 'admin'
      order by p.created_at
      limit 1
    ) r on true
    order by (o.acesso = 'em_analise') desc, o.created_at desc
    limit 200;
end;
$$;

-- Liberar ou recusar. Devolve os dados para avisar o responsável por e-mail.
create or replace function public.decidir_acesso(p_oficina uuid, p_liberar boolean, p_motivo text default null)
returns table (oficina_nome text, responsavel_nome text, responsavel_email text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.eh_admin_plataforma() then
    raise exception 'Sem permissão';
  end if;
  update public.oficinas
     set acesso = case when p_liberar then 'liberada' else 'recusada' end,
         acesso_decidido_em = now(),
         acesso_motivo = nullif(trim(coalesce(p_motivo, '')), '')
   where id = p_oficina;
  if not found then
    raise exception 'Oficina não encontrada';
  end if;
  return query
    select o.nome, r.nome, r.email
    from public.oficinas o
    left join lateral (
      select p.nome, p.email from public.perfis p
      where p.oficina_id = o.id and p.papel = 'admin'
      order by p.created_at
      limit 1
    ) r on true
    where o.id = p_oficina;
end;
$$;

revoke execute on function public.eh_admin_plataforma(),
  public.criar_oficina(text, text, text, text, text), public.situacao_acesso(),
  public.solicitacoes_acesso(), public.decidir_acesso(uuid, boolean, text)
  from public, anon;
grant execute on function public.eh_admin_plataforma(),
  public.criar_oficina(text, text, text, text, text), public.situacao_acesso(),
  public.solicitacoes_acesso(), public.decidir_acesso(uuid, boolean, text)
  to authenticated;
