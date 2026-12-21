-- Modo demonstração do site: cada visitante que clica em "Experimentar" ganha uma cópia
-- só dele da oficina modelo (dados fictícios), com as datas trazidas para hoje. A cópia
-- é apagada sozinha 24 h depois. Nada sai para fora: sem e-mail, sem consulta paga de placa,
-- sem convites.
--
-- Como a cópia precisa desligar os gatilhos (o que só a rotina do banco pode fazer), o pg_cron
-- deixa sempre algumas cópias prontas, renovadas a cada minuto; o visitante só reserva uma.

alter table public.oficinas
  add column demo            boolean not null default false,
  add column demo_modelo     boolean not null default false,
  add column demo_expira_em  timestamptz,
  add column demo_referencia timestamptz,
  add column demo_reservada_em timestamptz;

comment on column public.oficinas.demo is 'Oficina de demonstração (cópia de visitante ou a própria oficina modelo). Fica fora dos números da plataforma.';
comment on column public.oficinas.demo_modelo is 'A oficina modelo, de onde as demonstrações são copiadas (só uma).';
comment on column public.oficinas.demo_expira_em is 'Quando a cópia de demonstração é apagada.';
comment on column public.oficinas.demo_reservada_em is 'Quando um visitante pegou esta cópia (vazio = cópia pronta esperando visitante).';
comment on column public.oficinas.demo_referencia is 'Só na oficina modelo: o momento que os dados dela representam como "agora". As cópias deslocam as datas por (agora - referência).';

create unique index oficinas_um_demo_modelo on public.oficinas (demo_modelo) where demo_modelo;
create index oficinas_demo_expira_idx on public.oficinas (demo_expira_em) where demo;

-- Ninguém pelo app liga/desliga a demonstração; numa demonstração não há e-mail automático.
create or replace function public.oficinas_protege_demo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Pelo app (papéis anon/authenticated) não; pelas funções do banco (security definer), sim.
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' and (new.demo or new.demo_modelo or new.demo_expira_em is not null or new.demo_referencia is not null
                           or new.demo_reservada_em is not null) then
      raise exception 'Campos de demonstração não podem ser definidos';
    end if;
    if tg_op = 'UPDATE' and (new.demo, new.demo_modelo, new.demo_expira_em, new.demo_referencia, new.demo_reservada_em)
         is distinct from (old.demo, old.demo_modelo, old.demo_expira_em, old.demo_referencia, old.demo_reservada_em) then
      raise exception 'Campos de demonstração não podem ser alterados';
    end if;
  end if;
  if new.demo then
    new.notificar_email := false;
    new.resumo_diario := false;
  end if;
  return new;
end;
$$;

create trigger oficinas_protege_demo
  before insert or update on public.oficinas
  for each row execute function public.oficinas_protege_demo();

-- O usuário logado está numa cópia de demonstração?
create or replace function public.eh_demo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfis p join public.oficinas o on o.id = p.oficina_id
     where p.id = auth.uid() and o.demo and not o.demo_modelo
  );
$$;
revoke all on function public.eh_demo() from public;
grant execute on function public.eh_demo() to authenticated;

create or replace function public.demo_modelo_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.oficinas where demo_modelo limit 1;
$$;
revoke all on function public.demo_modelo_id() from public;
grant execute on function public.demo_modelo_id() to authenticated;

-- Quem está numa demonstração pode ler as fotos da oficina modelo (para copiá-las).
create policy demo_storage_modelo on storage.objects
  for select to authenticated
  using (
    bucket_id = 'checklists'
    and (storage.foldername(name))[1] = public.demo_modelo_id()::text
    and public.eh_demo()
  );

-- Arquivos da oficina modelo e o caminho de cada um na cópia do visitante (montado na cópia,
-- porque o caminho leva os ids do check-list, que mudam). O site copia os arquivos no Storage.
create table public.demo_arquivos_copia (
  oficina_id uuid not null references public.oficinas (id) on delete cascade,
  origem text not null,
  destino text not null,
  primary key (oficina_id, origem)
);
alter table public.demo_arquivos_copia enable row level security;
revoke all on public.demo_arquivos_copia from anon, authenticated;

create or replace function public.demo_arquivos()
returns table (origem text, destino text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.origem, a.destino
    from public.demo_arquivos_copia a
   where a.oficina_id = public.oficina_atual()
     and public.eh_demo();
$$;
revoke all on function public.demo_arquivos() from public;
grant execute on function public.demo_arquivos() to authenticated;

-- Troca, dentro de um texto, cada id da modelo pelo id novo da cópia (tabela temporária demo_mapa).
create or replace function public.demo_trocar_ids(p text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v text := p;
  r record;
begin
  if p is null or p !~ '[0-9a-f]{8}-' then
    return p;
  end if;
  for r in
    select distinct m.antigo::text antigo, m.novo::text novo
      from regexp_matches(p, '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', 'g') x
      join pg_temp.demo_mapa m on m.antigo = (x[1])::uuid
  loop
    v := replace(v, r.antigo, r.novo);
  end loop;
  return v;
end;
$$;
revoke all on function public.demo_trocar_ids(text) from public, anon, authenticated;

-- Copia as linhas de uma tabela da oficina modelo para a cópia, trocando os ids pelos novos
-- (tabela temporária demo_mapa), gerando tokens novos e deslocando as datas.
create or replace function public.demo_copiar_tabela(
  p_tabela text, p_modelo uuid, p_nova uuid, p_desloc interval, p_dias integer, p_filtro text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_cols text := '';
  v_exprs text := '';
  v_expr text;
begin
  for r in
    select c.column_name, c.data_type,
           exists (select 1 from pg_constraint k
                    join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
                   where k.contype = 'f' and k.conrelid = ('public.' || quote_ident(p_tabela))::regclass
                     and a.attname = c.column_name and k.confrelid = 'auth.users'::regclass) as usuario
      from information_schema.columns c
     where c.table_schema = 'public' and c.table_name = p_tabela
     order by c.ordinal_position
  loop
    v_expr := case
      when r.column_name = 'oficina_id' then '$2'
      when r.column_name in ('token_publico', 'token_assinatura')
        then format('case when t.%1$I is null then null else gen_random_uuid() end', r.column_name)
      -- usuário de fora da modelo (ex.: alguém da plataforma) não vai para a cópia
      when r.usuario and r.column_name <> 'id'
        then format('(select m.novo from pg_temp.demo_mapa m where m.antigo = t.%1$I)', r.column_name)
      when r.data_type = 'uuid'
        then format('coalesce((select m.novo from pg_temp.demo_mapa m where m.antigo = t.%1$I), t.%1$I)', r.column_name)
      when r.data_type like 'timestamp%' then format('t.%I + $3', r.column_name)
      when r.data_type = 'date' then format('t.%I + $4', r.column_name)
      when r.data_type = 'text' then format('public.demo_trocar_ids(t.%I)', r.column_name)
      when r.data_type = 'jsonb' then format('public.demo_trocar_ids(t.%I::text)::jsonb', r.column_name)
      else format('t.%I', r.column_name)
    end;
    v_cols := v_cols || case when v_cols = '' then '' else ', ' end || quote_ident(r.column_name);
    v_exprs := v_exprs || case when v_exprs = '' then '' else ', ' end || v_expr;
  end loop;

  execute format('insert into public.%I (%s) select %s from public.%I t where t.oficina_id = $1 %s',
                 p_tabela, v_cols, v_exprs, p_tabela, p_filtro)
    using p_modelo, p_nova, p_desloc, p_dias;
end;
$$;
revoke all on function public.demo_copiar_tabela(text, uuid, uuid, interval, integer, text) from public, anon, authenticated;

-- Copia a oficina modelo inteira. p_perfis: {"id do perfil na modelo": "id do usuário novo"}.
-- Os gatilhos ficam desligados durante a cópia (os dados já vêm prontos da modelo).
create or replace function public.demo_clonar(p_modelo uuid, p_nova uuid, p_perfis jsonb, p_expira timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ref timestamptz;
  v_desloc interval;
  v_dias integer;
  v_tab text;
  v_tabelas text[] := array[
    'clientes', 'veiculos', 'fornecedores', 'pecas', 'servicos_catalogo', 'checklist_modelos', 'fiscal_oficinas',
    'atendimentos', 'checklists', 'checklist_fotos', 'orcamentos', 'orcamento_itens', 'cotacoes', 'os_tarefas',
    'os_apontamentos', 'estoque_movimentos', 'eventos_atendimento', 'excecoes_atendimento', 'pagamentos', 'retiradas',
    'pesquisas_satisfacao', 'sugestoes_servico', 'agendamentos', 'despesas', 'notificacoes'];
begin
  select coalesce(demo_referencia, now()) into v_ref from public.oficinas where id = p_modelo and demo_modelo;
  if not found then
    raise exception 'Oficina modelo não encontrada';
  end if;
  v_desloc := now() - v_ref;
  v_dias := (now() at time zone 'America/Sao_Paulo')::date - (v_ref at time zone 'America/Sao_Paulo')::date;

  create temp table if not exists demo_mapa (antigo uuid primary key, novo uuid not null) on commit drop;
  truncate pg_temp.demo_mapa;
  insert into pg_temp.demo_mapa values (p_modelo, p_nova);
  insert into pg_temp.demo_mapa select (e.key)::uuid, (e.value #>> '{}')::uuid from jsonb_each(p_perfis) e;
  foreach v_tab in array v_tabelas loop
    if exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = v_tab and column_name = 'id') then
      execute format('insert into pg_temp.demo_mapa select id, gen_random_uuid() from public.%I where oficina_id = $1', v_tab)
        using p_modelo;
    end if;
  end loop;

  set local session_replication_role = replica;

  insert into public.oficinas
  select (jsonb_populate_record(null::public.oficinas, to_jsonb(o) || jsonb_build_object(
            'id', p_nova, 'demo', true, 'demo_modelo', false, 'demo_expira_em', p_expira, 'demo_referencia', null,
            'agenda_link', 'demo-' || left(replace(p_nova::text, '-', ''), 12),
            'codigo_indicacao', null, 'indicada_por', null, 'indicacao_creditada_em', null,
            'email', null, 'notificar_email', false, 'resumo_diario', false,
            'licenca_ate', (now() at time zone 'America/Sao_Paulo')::date + 30, 'em_teste', false,
            'bloqueada', false, 'bloqueio_motivo', null, 'licenca_estado', 'ativa',
            'created_at', o.created_at + v_desloc, 'updated_at', now()))).*
    from public.oficinas o
   where o.id = p_modelo;

  perform public.demo_copiar_tabela('perfis', p_modelo, p_nova, v_desloc, v_dias,
    'and exists (select 1 from pg_temp.demo_mapa m where m.antigo = t.id)');
  foreach v_tab in array v_tabelas loop
    perform public.demo_copiar_tabela(
      v_tab, p_modelo, p_nova,
      -- horários marcados ficam no mesmo horário do dia, só mudam de data
      case when v_tab = 'agendamentos' then make_interval(days => v_dias) else v_desloc end,
      v_dias,
      case when v_tab = 'notificacoes' then 'and t.canal <> ''email''' else '' end);
  end loop;

  insert into public.demo_arquivos_copia (oficina_id, origem, destino)
  select p_nova, o.name, public.demo_trocar_ids(o.name)
    from storage.objects o
   where o.bucket_id = 'checklists' and o.name like p_modelo::text || '/%';

  set local session_replication_role = origin;
end;
$$;
revoke all on function public.demo_clonar(uuid, uuid, jsonb, timestamptz) from public, anon, authenticated;

-- Rotina do banco (pg_cron, a cada minuto): apaga as vencidas e deixa p_quantas cópias prontas.
-- Cada cópia ganha um usuário fictício para cada perfil da modelo; a senha é trocada quando
-- um visitante reserva a cópia. Cópia pronta que ninguém pegou em 2 h é refeita (datas frescas).
create or replace function public.demo_preparar(p_quantas integer default 3)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_modelo uuid;
  v_nova uuid;
  v_codigo text;
  v_hash text;
  v_perfis jsonb;
  v_usuario uuid;
  v_email text;
  v_i integer;
  v_feitas integer := 0;
  r record;
begin
  perform public.demo_limpar();
  select id into v_modelo from public.oficinas where demo_modelo;
  if v_modelo is null then
    return 0;
  end if;
  perform pg_advisory_xact_lock(hashtext('follow-demo-preparar'));

  while v_feitas < p_quantas
    and (select count(*) from public.oficinas
          where demo and not demo_modelo and demo_reservada_em is null and demo_expira_em > now() + interval '2 minutes') < p_quantas
  loop
    v_nova := gen_random_uuid();
    v_codigo := left(replace(v_nova::text, '-', ''), 12);
    v_hash := extensions.crypt(encode(extensions.gen_random_bytes(24), 'hex'), extensions.gen_salt('bf'));
    v_perfis := '{}';
    v_i := 0;
    for r in
      select p.id, p.nome from public.perfis p
       where p.oficina_id = v_modelo and p.ativo
       order by p.papel, p.nome
    loop
      v_i := v_i + 1;
      v_usuario := gen_random_uuid();
      v_email := format('demo-%s-%s@demo.autosyn.test', v_codigo, v_i);
      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current,
        phone_change, phone_change_token, reauthentication_token, is_sso_user, is_anonymous
      ) values (
        '00000000-0000-0000-0000-000000000000', v_usuario, 'authenticated', 'authenticated', v_email, v_hash, now(),
        '{"provider":"email","providers":["email"],"demo":true}'::jsonb, jsonb_build_object('nome', r.nome), now(), now(),
        '', '', '', '', '', '', '', '', false, false
      );
      insert into auth.identities (id, user_id, provider, provider_id, identity_data, created_at, updated_at, last_sign_in_at)
      values (gen_random_uuid(), v_usuario, 'email', v_usuario::text,
              jsonb_build_object('sub', v_usuario::text, 'email', v_email, 'email_verified', true), now(), now(), now());
      v_perfis := v_perfis || jsonb_build_object(r.id::text, v_usuario);
    end loop;

    perform public.demo_clonar(v_modelo, v_nova, v_perfis, now() + interval '2 hours');

    set local session_replication_role = replica;
    update public.perfis p set email = u.email
      from auth.users u
     where u.id = p.id and p.oficina_id = v_nova;
    set local session_replication_role = origin;
    v_feitas := v_feitas + 1;
  end loop;
  return v_feitas;
end;
$$;
revoke all on function public.demo_preparar(integer) from public, anon, authenticated;

-- Chamada pelo site: reserva uma cópia pronta para o visitante (24 h), troca a senha dos
-- usuários dela e devolve os e-mails e a senha para o site entrar.
create or replace function public.demo_criar()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nova uuid;
  v_senha text;
  v_contas jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('follow-demo-criar'));
  if (select count(*) from public.oficinas where demo and demo_reservada_em > now() - interval '1 hour') >= 60
     or (select count(*) from public.oficinas where demo and demo_reservada_em is not null and demo_expira_em > now()) >= 300 then
    raise exception 'Muitas demonstrações abertas agora. Tente de novo em alguns minutos.';
  end if;

  select id into v_nova
    from public.oficinas
   where demo and not demo_modelo and demo_reservada_em is null and demo_expira_em > now() + interval '1 minute'
   order by demo_expira_em desc
   limit 1
   for update skip locked;
  if v_nova is null then
    raise exception 'Estamos preparando uma oficina de demonstração para você. Tente de novo em um minuto.';
  end if;

  update public.oficinas
     set demo_reservada_em = now(), demo_expira_em = now() + interval '24 hours'
   where id = v_nova;

  v_senha := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
  update auth.users
     set encrypted_password = extensions.crypt(v_senha, extensions.gen_salt('bf')), updated_at = now()
   where id in (select p.id from public.perfis p where p.oficina_id = v_nova);

  select jsonb_agg(jsonb_build_object('email', p.email, 'papel', p.papel, 'nome', p.nome) order by p.papel, p.nome)
    into v_contas
    from public.perfis p
   where p.oficina_id = v_nova;

  return jsonb_build_object('oficina', v_nova, 'senha', v_senha, 'contas', v_contas);
end;
$$;
revoke all on function public.demo_criar() from public;
grant execute on function public.demo_criar() to anon, authenticated;

-- Apaga as demonstrações vencidas (oficina, dados e usuários). Os arquivos do Storage saem
-- na limpeza diária de arquivos de oficinas que não existem mais.
create or replace function public.demo_limpar()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_oficinas uuid[];
  v_usuarios uuid[];
begin
  select array_agg(id) into v_oficinas
    from public.oficinas
   where demo and not demo_modelo and demo_expira_em < now();
  if v_oficinas is null then
    return 0;
  end if;
  select coalesce(array_agg(p.id), '{}') into v_usuarios from public.perfis p where p.oficina_id = any (v_oficinas);
  delete from public.oficinas where id = any (v_oficinas);
  delete from auth.users where id = any (v_usuarios);
  return array_length(v_oficinas, 1);
end;
$$;
revoke all on function public.demo_limpar() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('follow-demonstracoes', '* * * * *', 'select public.demo_preparar()');
  end if;
end;
$$;

-- As demonstrações ficam fora das listas e números do painel da plataforma.
do $$
declare
  r record;
begin
  for r in
    select p.oid from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.proname in ('plataforma_oficinas', 'plataforma_resumo', 'plataforma_cobrancas',
                         'plataforma_financeiro', 'plataforma_funil', 'plataforma_planos')
  loop
    execute replace(pg_get_functiondef(r.oid), 'from public.oficinas o', 'from (select * from public.oficinas where not demo) o');
  end loop;
end;
$$;

-- Numa demonstração não se convida gente de verdade (o convite manda e-mail).
create or replace function public.convites_bloqueia_demo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.oficinas where id = new.oficina_id and demo) then
    raise exception 'Na demonstração não dá para convidar pessoas. Crie sua conta para montar a equipe.';
  end if;
  return new;
end;
$$;
create trigger convites_bloqueia_demo
  before insert on public.convites
  for each row execute function public.convites_bloqueia_demo();
