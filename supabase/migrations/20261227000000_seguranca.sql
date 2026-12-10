-- AutoSyn · Ajustes de segurança (revisão de 10/12/2026)

-- 1) Função de gatilho com search_path fixo (aviso do Supabase: "Function Search Path Mutable").
alter function public.proteger_acesso_oficina() set search_path = '';

-- 2) Pedido de acesso só com e-mail confirmado (evita pedidos em nome de e-mails de outras pessoas).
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
  v_confirmado timestamptz;
  v_oficina uuid;
begin
  if v_uid is null then
    raise exception 'Não autenticado';
  end if;
  if exists (select 1 from public.perfis where id = v_uid) then
    raise exception 'Usuário já pertence a uma oficina';
  end if;

  select email, email_confirmed_at into v_email, v_confirmado from auth.users where id = v_uid;
  if v_confirmado is null then
    raise exception 'Confirme seu e-mail antes de pedir o acesso';
  end if;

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

-- 3) plataforma_admins: só o servidor lê. A política explícita deixa isso claro (e cala o aviso
--    "RLS Enabled No Policy" sem abrir acesso nenhum).
create policy plataforma_admins_ninguem on public.plataforma_admins
  as restrictive for all to anon, authenticated using (false) with check (false);
