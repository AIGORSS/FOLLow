-- Segurança: verificação em duas etapas aplicada no banco, administrador da plataforma só com
-- duas etapas, funções públicas enxutas, tentativas de login e alertas para a plataforma.

-- ---------------------------------------------------------------------------
-- 1. Verificação em duas etapas (TOTP do Supabase Auth)
-- ---------------------------------------------------------------------------

-- A sessão atual passou pela segunda etapa? (aal2 no token)
create or replace function public.sessao_aal2()
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' $$;
revoke execute on function public.sessao_aal2() from public, anon;
grant execute on function public.sessao_aal2() to authenticated;

-- Quem ativou a verificação em duas etapas e entrou só com a senha ainda não terminou de entrar:
-- até digitar o código, não enxerga nada da oficina.
create or replace function public.mfa_pendente()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
     and not public.sessao_aal2()
     and exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
$$;
revoke execute on function public.mfa_pendente() from public, anon;
grant execute on function public.mfa_pendente() to authenticated;

-- Administrador da plataforma: só com a segunda etapa (licenças, suporte e dados de todas as oficinas).
create or replace function public.eh_admin_plataforma()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.sessao_aal2() and exists (
    select 1
    from auth.users u
    join public.plataforma_admins a on a.email = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
  )
$$;

-- Para a tela: o administrador precisa 'ativar' a verificação, 'verificar' o código, ou nada (null).
create or replace function public.plataforma_precisa_2fa()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not exists (
      select 1 from auth.users u join public.plataforma_admins a on a.email = lower(u.email)
       where u.id = auth.uid() and u.email_confirmed_at is not null) then null
    when public.sessao_aal2() then null
    when exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified') then 'verificar'
    else 'ativar'
  end
$$;
revoke execute on function public.plataforma_precisa_2fa() from public, anon;
grant execute on function public.plataforma_precisa_2fa() to authenticated;

-- Oficina e papel do usuário: vazios enquanto a segunda etapa estiver pendente.
-- O modo suporte (administrador da plataforma vendo uma oficina) também exige a segunda etapa.
create or replace function public.oficina_atual()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.mfa_pendente() then null else coalesce(
    case when public.sessao_aal2() then public.suporte_oficina() end,
    (select p.oficina_id
       from public.perfis p
       join public.oficinas o on o.id = p.oficina_id
      where p.id = auth.uid() and p.ativo and o.acesso = 'liberada' and o.licenca_estado <> 'bloqueada')) end
$$;

create or replace function public.papel_atual()
returns public.papel_usuario
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.mfa_pendente() then null
    when public.sessao_aal2() and public.suporte_oficina() is not null then 'admin'::public.papel_usuario
    else (select p.papel
            from public.perfis p
            join public.oficinas o on o.id = p.oficina_id
           where p.id = auth.uid() and p.ativo and o.acesso = 'liberada' and o.licenca_estado <> 'bloqueada') end
$$;

-- ---------------------------------------------------------------------------
-- 2. Funções públicas: só o necessário para visitantes
-- ---------------------------------------------------------------------------

-- Auxiliares da demonstração: só para quem já está logado na demonstração.
revoke execute on function public.demo_arquivos(), public.demo_modelo_id(), public.eh_demo() from anon;

-- Pedido pela agenda online e abertura da demonstração: só pelo servidor do site, que antes
-- confere se quem pede é uma pessoa (proteção contra robôs). Ninguém chama direto pela API.
revoke execute on function public.solicitar_agendamento(text, timestamptz, text, text, text, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.solicitar_agendamento(text, timestamptz, text, text, text, text, text, text, boolean)
  to service_role;
revoke execute on function public.demo_criar() from public, anon, authenticated;
grant execute on function public.demo_criar() to service_role;

-- Funções criadas daqui em diante não ficam abertas a visitantes por padrão
-- (cada função pública concede o acesso de propósito).
alter default privileges in schema public revoke execute on functions from anon;

-- ---------------------------------------------------------------------------
-- 3. Alertas para a plataforma (erros do site, tentativas de login, segurança)
-- ---------------------------------------------------------------------------
create table public.plataforma_alertas (
  id           bigint generated always as identity primary key,
  tipo         text not null check (tipo in ('erro', 'login', 'seguranca')),
  chave        text not null check (length(chave) <= 200),
  titulo       text not null check (length(titulo) <= 200),
  detalhe      text check (length(detalhe) <= 2000),
  ocorrencias  integer not null default 1,
  primeiro_em  timestamptz not null default now(),
  ultimo_em    timestamptz not null default now(),
  avisado_em   timestamptz,
  resolvido_em timestamptz,
  resolvido_por uuid references auth.users (id) on delete set null
);
comment on table public.plataforma_alertas is 'Alertas para o administrador da plataforma: erros do site, muitas tentativas de login, eventos de segurança. Sem dados pessoais (e-mails e IPs entram só como resumo).';
create unique index plataforma_alertas_aberto on public.plataforma_alertas (tipo, chave) where resolvido_em is null;
create index plataforma_alertas_recentes on public.plataforma_alertas (ultimo_em desc);
alter table public.plataforma_alertas enable row level security;
revoke all on public.plataforma_alertas from anon, authenticated;

-- Registra (ou soma a um alerta aberto igual). Devolve true quando vale avisar por e-mail
-- (alerta novo, ou o último aviso foi há mais de 6 horas).
create or replace function public.registrar_alerta(p_tipo text, p_chave text, p_titulo text, p_detalhe text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_avisar boolean;
begin
  insert into public.plataforma_alertas (tipo, chave, titulo, detalhe)
  values (p_tipo, left(p_chave, 200), left(p_titulo, 200), left(p_detalhe, 2000))
  on conflict (tipo, chave) where resolvido_em is null do update
     set ocorrencias = public.plataforma_alertas.ocorrencias + 1,
         ultimo_em = now(),
         detalhe = excluded.detalhe;

  update public.plataforma_alertas a
     set avisado_em = now()
   where a.tipo = p_tipo and a.chave = left(p_chave, 200) and a.resolvido_em is null
     and (a.avisado_em is null or a.avisado_em < now() - interval '6 hours')
  returning true into v_avisar;
  return coalesce(v_avisar, false);
end;
$$;
revoke execute on function public.registrar_alerta(text, text, text, text) from public, anon, authenticated;
grant execute on function public.registrar_alerta(text, text, text, text) to service_role;

create or replace function public.plataforma_alertas_listar(p_resolvidos boolean default false)
returns setof public.plataforma_alertas
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  return query
    select * from public.plataforma_alertas a
     where (a.resolvido_em is null) <> p_resolvidos
     order by a.ultimo_em desc
     limit 200;
end;
$$;
revoke execute on function public.plataforma_alertas_listar(boolean) from public, anon;
grant execute on function public.plataforma_alertas_listar(boolean) to authenticated;

create or replace function public.plataforma_alerta_resolver(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  update public.plataforma_alertas
     set resolvido_em = now(), resolvido_por = auth.uid()
   where id = p_id and resolvido_em is null;
end;
$$;
revoke execute on function public.plataforma_alerta_resolver(bigint) from public, anon;
grant execute on function public.plataforma_alerta_resolver(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Tentativas de login (só resumos: e-mail e IP entram como hash)
-- ---------------------------------------------------------------------------
create table public.tentativas_login (
  id         bigint generated always as identity primary key,
  email_hash text not null check (length(email_hash) = 64),
  ip_hash    text not null check (length(ip_hash) = 64),
  criado_em  timestamptz not null default now()
);
comment on table public.tentativas_login is 'Senhas erradas recentes (e-mail e IP só como hash). Usada para pausar novas tentativas e avisar a plataforma. Guardada por 1 dia.';
create index tentativas_login_email on public.tentativas_login (email_hash, criado_em);
create index tentativas_login_criado on public.tentativas_login (criado_em);
alter table public.tentativas_login enable row level security;
revoke all on public.tentativas_login from anon, authenticated;

-- Pausa: 5 senhas erradas do mesmo e-mail e do mesmo aparelho/rede em 15 minutos.
create or replace function public.login_pausado(p_email_hash text, p_ip_hash text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) >= 5 from public.tentativas_login t
   where t.email_hash = p_email_hash and t.ip_hash = p_ip_hash and t.criado_em > now() - interval '15 minutes'
$$;
revoke execute on function public.login_pausado(text, text) from public, anon, authenticated;
grant execute on function public.login_pausado(text, text) to service_role;

-- Registra uma senha errada. Muitas no mesmo e-mail (vários lugares) ou no site todo viram alerta.
-- Devolve true quando vale avisar a plataforma por e-mail.
create or replace function public.registrar_falha_login(p_email_hash text, p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email integer;
  v_total integer;
  v_avisar boolean := false;
begin
  delete from public.tentativas_login where criado_em < now() - interval '1 day';
  insert into public.tentativas_login (email_hash, ip_hash) values (p_email_hash, p_ip_hash);

  select count(*) into v_email from public.tentativas_login
   where email_hash = p_email_hash and criado_em > now() - interval '1 hour';
  select count(*) into v_total from public.tentativas_login
   where criado_em > now() - interval '1 hour';

  if v_email >= 20 then
    v_avisar := public.registrar_alerta('login', 'conta:' || left(p_email_hash, 12),
      'Muitas senhas erradas na mesma conta',
      format('%s senhas erradas na última hora para a conta %s… (resumo do e-mail). Pode ser alguém tentando adivinhar a senha.',
             v_email, left(p_email_hash, 12)));
  end if;
  if v_total >= 200 then
    v_avisar := public.registrar_alerta('login', 'site',
      'Muitas senhas erradas no site',
      format('%s senhas erradas na última hora no site todo. Pode ser um ataque automatizado.', v_total)) or v_avisar;
  end if;
  return v_avisar;
end;
$$;
revoke execute on function public.registrar_falha_login(text, text) from public, anon, authenticated;
grant execute on function public.registrar_falha_login(text, text) to service_role;

-- Entrou com sucesso: zera as tentativas daquele e-mail naquele aparelho/rede.
create or replace function public.limpar_falhas_login(p_email_hash text, p_ip_hash text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.tentativas_login where email_hash = p_email_hash and ip_hash = p_ip_hash
$$;
revoke execute on function public.limpar_falhas_login(text, text) from public, anon, authenticated;
grant execute on function public.limpar_falhas_login(text, text) to service_role;

-- Limpeza diária (rotina de segurança): alertas resolvidos há mais de 90 dias.
create or replace function public.limpar_alertas_antigos()
returns integer
language sql
security definer
set search_path = ''
as $$
  with apagados as (
    delete from public.plataforma_alertas where resolvido_em < now() - interval '90 days' returning 1
  ) select count(*)::integer from apagados
$$;
revoke execute on function public.limpar_alertas_antigos() from public, anon, authenticated;
grant execute on function public.limpar_alertas_antigos() to service_role;
