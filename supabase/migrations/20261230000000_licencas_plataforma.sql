-- AutoSyn · Licenças das oficinas (painel do dono da plataforma)
-- Cada oficina liberada tem um plano (limites e módulos) e uma validade. A cobrança, por enquanto,
-- é manual: o dono da plataforma registra o pagamento e a validade avança. Perto do vencimento a
-- oficina é avisada; depois de vencer há uma carência e, passada a carência, a oficina fica só para
-- consulta (ou bloqueada, conforme a configuração). O dono da plataforma também pode bloquear na mão.
-- O estado da licença é guardado em oficinas.licenca_estado: recalculado a cada mudança e de hora em
-- hora pelo pg_cron, para que as políticas não precisem fazer contas de data a cada linha.

-- ---------------------------------------------------------------------------
-- Planos
-- ---------------------------------------------------------------------------
create table public.planos (
  id                   uuid primary key default gen_random_uuid(),
  nome                 text not null unique check (length(trim(nome)) between 1 and 60),
  descricao            text check (descricao is null or length(descricao) <= 300),
  preco_mensal         numeric(10, 2) not null default 0 check (preco_mensal >= 0),
  max_usuarios         smallint check (max_usuarios is null or max_usuarios > 0),
  max_atendimentos_mes integer check (max_atendimentos_mes is null or max_atendimentos_mes > 0),
  max_armazenamento_mb integer check (max_armazenamento_mb is null or max_armazenamento_mb > 0),
  modulos              text[] not null default '{}'
    check (modulos <@ array['financeiro', 'estoque', 'agenda_online', 'pos_venda', 'indicadores']),
  ativo                boolean not null default true,
  padrao               boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create unique index planos_um_padrao on public.planos (padrao) where padrao;
create trigger planos_updated_at before update on public.planos
  for each row execute function public.tocar_updated_at();
alter table public.planos enable row level security;
revoke all on public.planos from public, anon, authenticated;

-- Exemplos para começar (preço em branco: o dono da plataforma define).
insert into public.planos (nome, descricao, max_usuarios, max_atendimentos_mes, max_armazenamento_mb, modulos, padrao) values
  ('Básico', 'Oficina pequena: atendimento, check-list, orçamento, OS e agenda.', 3, 150, 2048, '{}', false),
  ('Profissional', 'Tudo do Básico + financeiro, estoque, agenda online, pós-venda e indicadores.', 8, null, 10240,
   '{financeiro,estoque,agenda_online,pos_venda,indicadores}', false),
  ('Completo', 'Sem limites.', null, null, null, '{financeiro,estoque,agenda_online,pos_venda,indicadores}', true);

-- ---------------------------------------------------------------------------
-- Regras gerais (uma linha só)
-- ---------------------------------------------------------------------------
create table public.plataforma_config (
  id               boolean primary key default true check (id),
  dias_teste       smallint not null default 14 check (dias_teste between 0 and 365),
  dias_carencia    smallint not null default 5 check (dias_carencia between 0 and 60),
  apos_carencia    text not null default 'somente_leitura' check (apos_carencia in ('somente_leitura', 'bloqueio')),
  avisar_dias      smallint not null default 7 check (avisar_dias between 1 and 60),
  contato_whatsapp text check (contato_whatsapp is null or contato_whatsapp ~ '^[0-9]{10,13}$'),
  updated_at       timestamptz not null default now()
);
insert into public.plataforma_config default values;
alter table public.plataforma_config enable row level security;
revoke all on public.plataforma_config from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Licença da oficina
-- ---------------------------------------------------------------------------
alter table public.oficinas
  add column plano_id          uuid references public.planos (id) on delete restrict,
  add column licenca_ate       date,          -- último dia válido; vazio = sem vencimento
  add column em_teste          boolean not null default false,
  add column bloqueada         boolean not null default false,
  add column bloqueio_motivo   text check (bloqueio_motivo is null or length(bloqueio_motivo) <= 500),
  add column licenca_estado    text not null default 'ativa'
    check (licenca_estado in ('teste', 'ativa', 'vencendo', 'carencia', 'somente_leitura', 'bloqueada')),
  add column licenca_estado_em timestamptz;

-- As oficinas que já usam o sistema ficam no plano padrão, sem vencimento (o dono ajusta no painel).
update public.oficinas set plano_id = (select id from public.planos where padrao) where acesso = 'liberada';

-- Pagamentos recebidos (manual por enquanto).
create table public.licenca_pagamentos (
  id             uuid primary key default gen_random_uuid(),
  oficina_id     uuid not null references public.oficinas (id) on delete cascade,
  valor          numeric(10, 2) not null check (valor >= 0),
  meses          smallint not null check (meses between 1 and 36),
  pago_em        date not null,
  forma          text not null default 'pix' check (forma in ('pix', 'boleto', 'cartao', 'dinheiro', 'transferencia', 'outro')),
  observacao     text check (observacao is null or length(observacao) <= 300),
  validade_antes date,
  validade_nova  date not null,
  registrado_por uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index licenca_pagamentos_oficina_idx on public.licenca_pagamentos (oficina_id, pago_em desc);
alter table public.licenca_pagamentos enable row level security;
revoke all on public.licenca_pagamentos from public, anon, authenticated;

-- Histórico (mudanças de plano, validade, bloqueio, notas internas, avisos de estado).
create table public.licenca_eventos (
  id         uuid primary key default gen_random_uuid(),
  oficina_id uuid not null references public.oficinas (id) on delete cascade,
  tipo       text not null check (tipo in ('liberada', 'plano', 'validade', 'pagamento', 'bloqueio', 'desbloqueio', 'nota', 'estado')),
  detalhe    text not null check (length(detalhe) between 1 and 1000),
  autor      uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index licenca_eventos_oficina_idx on public.licenca_eventos (oficina_id, created_at desc);
alter table public.licenca_eventos enable row level security;
revoke all on public.licenca_eventos from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Cálculo do estado
-- ---------------------------------------------------------------------------
create or replace function public.hoje_brasil()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

create or replace function public.licenca_calcular(p_bloqueada boolean, p_ate date, p_teste boolean)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.plataforma_config;
  d integer;
begin
  if p_bloqueada then
    return 'bloqueada';
  end if;
  if p_ate is null then
    return 'ativa';
  end if;
  select * into c from public.plataforma_config;
  d := p_ate - public.hoje_brasil();
  if d >= 0 then
    if d < c.avisar_dias then
      return 'vencendo';
    end if;
    return case when p_teste then 'teste' else 'ativa' end;
  end if;
  if -d <= c.dias_carencia then
    return 'carencia';
  end if;
  return case when c.apos_carencia = 'bloqueio' then 'bloqueada' else 'somente_leitura' end;
end;
$$;

create or replace function public.licenca_atualizar_estado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.licenca_estado := public.licenca_calcular(new.bloqueada, new.licenca_ate, new.em_teste);
  if tg_op = 'INSERT' or new.licenca_estado is distinct from old.licenca_estado then
    new.licenca_estado_em := now();
  end if;
  return new;
end;
$$;
create trigger oficinas_licenca_estado before insert or update on public.oficinas
  for each row execute function public.licenca_atualizar_estado();

-- Mudou o estado: avisa o dono da oficina (e a plataforma quando venceu) e registra no histórico.
create or replace function public.licenca_avisar_mudanca()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ate text := to_char(new.licenca_ate, 'DD/MM/YYYY');
  v_titulo text;
  v_corpo text;
  v_admins uuid[];
begin
  if new.licenca_estado is not distinct from old.licenca_estado or new.acesso <> 'liberada' then
    return null;
  end if;
  v_titulo := case new.licenca_estado
    when 'vencendo' then case when new.em_teste then 'Seu teste do AutoSyn está acabando' else 'Sua licença do AutoSyn vence em breve' end
    when 'carencia' then 'Sua licença do AutoSyn venceu'
    when 'somente_leitura' then 'AutoSyn só para consulta'
    when 'bloqueada' then 'Acesso ao AutoSyn suspenso'
    else 'Licença do AutoSyn em dia ✓' end;
  v_corpo := case new.licenca_estado
    when 'vencendo' then 'Válida até ' || v_ate || '. Renove para não parar.'
    when 'carencia' then 'Venceu em ' || v_ate || '. Renove nos próximos dias para não ficar só para consulta.'
    when 'somente_leitura' then 'A licença venceu. Dá para consultar, mas não para criar ou editar até renovar.'
    when 'bloqueada' then coalesce(new.bloqueio_motivo, 'Fale com a AutoSyn para regularizar.')
    else case when new.licenca_ate is null then 'Tudo certo.' else 'Válida até ' || v_ate || '.' end end;
  -- Só avisa a oficina quando piora ou quando volta ao normal depois de um problema.
  if new.licenca_estado in ('vencendo', 'carencia', 'somente_leitura', 'bloqueada')
     or old.licenca_estado in ('carencia', 'somente_leitura', 'bloqueada') then
    perform public.push_avisar(new.id, '{admin}', null, v_titulo, v_corpo, '/', 'licenca-' || new.id);
  end if;
  if new.licenca_estado in ('carencia', 'somente_leitura') and not new.bloqueada then
    select array_agg(u.id) into v_admins
      from auth.users u join public.plataforma_admins a on a.email = lower(u.email)
     where u.email_confirmed_at is not null;
    perform public.push_avisar(null, null, v_admins,
      case new.licenca_estado when 'carencia' then 'Licença venceu: ' else 'Ficou só para consulta: ' end || new.nome,
      'Validade: ' || coalesce(v_ate, '—'), '/plataforma/oficinas/' || new.id, 'licenca-plat-' || new.id);
  end if;
  insert into public.licenca_eventos (oficina_id, tipo, detalhe)
  values (new.id, 'estado', 'Situação: ' || new.licenca_estado);
  return null;
end;
$$;
create trigger oficinas_licenca_aviso after update on public.oficinas
  for each row execute function public.licenca_avisar_mudanca();

-- Recalcula todas (pg_cron de hora em hora e quando as regras mudam).
create or replace function public.atualizar_licencas()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.oficinas o set licenca_estado = public.licenca_calcular(o.bloqueada, o.licenca_ate, o.em_teste)
   where o.licenca_estado is distinct from public.licenca_calcular(o.bloqueada, o.licenca_ate, o.em_teste);
  get diagnostics n = row_count;
  return n;
end;
$$;
-- licenca_calcular fica liberada: o gatilho da própria oficina usa (só lê as regras gerais).
revoke execute on function public.atualizar_licencas(), public.licenca_avisar_mudanca() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('autosyn-licencas', '3 * * * *', 'select public.atualizar_licencas()');
  end if;
end;
$$;

-- Os campos da licença só mudam pela plataforma.
create or replace function public.proteger_acesso_oficina()
returns trigger
language plpgsql
as $$
begin
  if public.eh_chamada_direta() and (
       new.acesso is distinct from old.acesso
    or new.acesso_decidido_em is distinct from old.acesso_decidido_em
    or new.acesso_motivo is distinct from old.acesso_motivo
    or new.plano_id is distinct from old.plano_id
    or new.licenca_ate is distinct from old.licenca_ate
    or new.em_teste is distinct from old.em_teste
    or new.bloqueada is distinct from old.bloqueada
    or new.bloqueio_motivo is distinct from old.bloqueio_motivo
  ) then
    raise exception 'A liberação e a licença da oficina são definidas pela plataforma';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Bloqueio: oficina bloqueada some para a equipe (como em análise).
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
  where p.id = auth.uid() and p.ativo and o.acesso = 'liberada' and o.licenca_estado <> 'bloqueada'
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
  where p.id = auth.uid() and p.ativo and o.acesso = 'liberada' and o.licenca_estado <> 'bloqueada'
$$;

-- Só para consulta: a equipe não grava nada. Clientes pelos links (sem login) e as rotinas
-- automáticas continuam funcionando.
create or replace function public.exigir_licenca_gravacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_oficina uuid;
begin
  if auth.uid() is null then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  v_oficina := ((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'oficina_id')::uuid;
  if exists (select 1 from public.oficinas where id = v_oficina and licenca_estado in ('somente_leitura', 'bloqueada')) then
    raise exception 'Licença vencida: o AutoSyn está só para consulta. Renove para voltar a criar e editar.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

do $$
declare
  t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name
    where c.table_schema = 'public' and c.column_name = 'oficina_id' and tb.table_type = 'BASE TABLE'
      and c.table_name not in ('licenca_pagamentos', 'licenca_eventos')
  loop
    execute format(
      'create trigger a_licenca_gravacao before insert or update or delete on public.%I
         for each row execute function public.exigir_licenca_gravacao()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Limites do plano
-- ---------------------------------------------------------------------------
create or replace function public.plano_da_oficina(p_oficina uuid)
returns public.planos
language sql
stable
security definer
set search_path = ''
as $$
  select pl.* from public.oficinas o join public.planos pl on pl.id = o.plano_id where o.id = p_oficina
$$;

create or replace function public.modulo_liberado(p_oficina uuid, p_modulo text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p_modulo = any (pl.modulos)
                     from public.oficinas o join public.planos pl on pl.id = o.plano_id
                    where o.id = p_oficina), true)
$$;

-- Espaço usado em fotos e vídeos (MB).
create or replace function public.armazenamento_usado_mb(p_oficina uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select round(coalesce(sum((o.metadata ->> 'size')::bigint), 0) / 1048576.0, 1)
  from storage.objects o
  where o.bucket_id = 'checklists' and o.name like p_oficina::text || '/%'
$$;

create or replace function public.limite_usuarios()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  pl public.planos;
  v_total integer;
begin
  if tg_table_name = 'perfis' then
    if not new.ativo or (tg_op = 'UPDATE' and old.ativo) then
      return new;
    end if;
  end if;
  pl := public.plano_da_oficina(new.oficina_id);
  if pl.max_usuarios is null then
    return new;
  end if;
  select count(*) into v_total from public.perfis
   where oficina_id = new.oficina_id and ativo and id <> coalesce(case when tg_table_name = 'perfis' then new.id end, '00000000-0000-0000-0000-000000000000');
  if tg_table_name = 'convites' then
    v_total := v_total + (select count(*) from public.convites
                           where oficina_id = new.oficina_id and aceito_em is null and expira_em > now());
  end if;
  if v_total >= pl.max_usuarios then
    raise exception 'O plano % permite até % usuários ativos. Desative alguém ou fale com a AutoSyn para mudar de plano.',
      pl.nome, pl.max_usuarios;
  end if;
  return new;
end;
$$;
create trigger perfis_limite_usuarios before insert or update of ativo on public.perfis
  for each row execute function public.limite_usuarios();
-- No convite, conta também os convites ainda pendentes.
create trigger convites_limite_usuarios before insert on public.convites
  for each row execute function public.limite_usuarios();

create or replace function public.limite_atendimentos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  pl public.planos;
  v_inicio timestamptz := date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
begin
  pl := public.plano_da_oficina(new.oficina_id);
  if pl.max_atendimentos_mes is null then
    return new;
  end if;
  if (select count(*) from public.atendimentos where oficina_id = new.oficina_id and created_at >= v_inicio) >= pl.max_atendimentos_mes then
    raise exception 'O plano % permite até % atendimentos por mês. Fale com a AutoSyn para mudar de plano.',
      pl.nome, pl.max_atendimentos_mes;
  end if;
  return new;
end;
$$;
create trigger atendimentos_limite_mes before insert on public.atendimentos
  for each row execute function public.limite_atendimentos();

-- Módulos: financeiro (contas a pagar) e agenda online.
create or replace function public.exigir_modulo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_modulo text := tg_argv[0];
  v_oficina uuid := ((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'oficina_id')::uuid;
begin
  if tg_table_name = 'oficinas' then
    if not new.agenda_online or (tg_op = 'UPDATE' and old.agenda_online) then
      return new;
    end if;
    v_oficina := new.id;
  elsif tg_table_name = 'agendamentos' and (to_jsonb(new) ->> 'origem') is distinct from 'online' then
    return new;
  elsif tg_table_name <> 'agendamentos' and auth.uid() is null then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if not public.modulo_liberado(v_oficina, v_modulo) then
    raise exception 'O módulo % não faz parte do plano desta oficina. Fale com a AutoSyn para liberar.',
      case v_modulo when 'financeiro' then 'Financeiro' when 'agenda_online' then 'Agenda online' else v_modulo end;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
create trigger despesas_modulo before insert or update on public.despesas
  for each row execute function public.exigir_modulo('financeiro');
create trigger agendamentos_modulo before insert on public.agendamentos
  for each row execute function public.exigir_modulo('agenda_online');
create trigger oficinas_modulo_agenda before insert or update of agenda_online on public.oficinas
  for each row execute function public.exigir_modulo('agenda_online');

revoke execute on function public.limite_usuarios(), public.limite_atendimentos(), public.exigir_modulo(),
  public.exigir_licenca_gravacao(), public.plano_da_oficina(uuid), public.armazenamento_usado_mb(uuid)
  from public, anon, authenticated;
revoke execute on function public.modulo_liberado(uuid, text) from public, anon;
grant execute on function public.modulo_liberado(uuid, text) to authenticated;

-- Fotos e vídeos: não envia em oficina só para consulta nem acima do espaço do plano.
create or replace function public.pode_enviar_arquivo(p_pasta text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_oficina uuid;
  pl public.planos;
begin
  begin
    v_oficina := p_pasta::uuid;
  exception when others then
    return false;
  end;
  if exists (select 1 from public.oficinas where id = v_oficina and licenca_estado in ('somente_leitura', 'bloqueada')) then
    return false;
  end if;
  pl := public.plano_da_oficina(v_oficina);
  return pl.max_armazenamento_mb is null or public.armazenamento_usado_mb(v_oficina) < pl.max_armazenamento_mb;
end;
$$;
revoke execute on function public.pode_enviar_arquivo(text) from public, anon;
grant execute on function public.pode_enviar_arquivo(text) to authenticated;

drop policy checklists_storage_insert on storage.objects;
create policy checklists_storage_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'checklists'
    and (storage.foldername(name))[1] = public.oficina_atual()::text
    and public.papel_atual() in ('admin', 'atendente')
    and public.pode_enviar_arquivo((storage.foldername(name))[1])
  );
drop policy servico_storage_insert on storage.objects;
create policy servico_storage_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'checklists'
    and (storage.foldername(name))[1] = public.oficina_atual()::text
    and (storage.foldername(name))[2] = 'servico'
    and public.pode_enviar_arquivo((storage.foldername(name))[1])
  );

-- ---------------------------------------------------------------------------
-- O que a oficina vê da própria licença (faixa de aviso, menu, ajustes)
-- ---------------------------------------------------------------------------
create or replace function public.minha_licenca()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'estado', o.licenca_estado,
    'ate', o.licenca_ate,
    'dias', o.licenca_ate - public.hoje_brasil(),
    'em_teste', o.em_teste,
    'carencia_ate', o.licenca_ate + c.dias_carencia,
    'plano', pl.nome,
    'modulos', coalesce(to_jsonb(pl.modulos), '["financeiro","estoque","agenda_online","pos_venda","indicadores"]'::jsonb),
    'max_usuarios', pl.max_usuarios,
    'max_atendimentos_mes', pl.max_atendimentos_mes,
    'max_armazenamento_mb', pl.max_armazenamento_mb,
    'usuarios', (select count(*) from public.perfis x where x.oficina_id = o.id and x.ativo),
    'atendimentos_mes', (select count(*) from public.atendimentos a where a.oficina_id = o.id
                           and a.created_at >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
    'armazenamento_mb', public.armazenamento_usado_mb(o.id),
    'contato_whatsapp', c.contato_whatsapp
  )
  from public.perfis p
  join public.oficinas o on o.id = p.oficina_id
  left join public.planos pl on pl.id = o.plano_id
  cross join public.plataforma_config c
  where p.id = auth.uid() and p.ativo and o.acesso = 'liberada'
$$;
revoke execute on function public.minha_licenca() from public, anon;
grant execute on function public.minha_licenca() to authenticated;

-- Situação para a tela de boas-vindas (agora também bloqueio).
drop function public.situacao_acesso();
create or replace function public.situacao_acesso()
returns table (oficina_id uuid, oficina_nome text, acesso text, motivo text, solicitado_em timestamptz,
               licenca_estado text, bloqueio_motivo text, contato_whatsapp text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.nome, o.acesso, o.acesso_motivo, o.created_at, o.licenca_estado, o.bloqueio_motivo,
         (select contato_whatsapp from public.plataforma_config)
  from public.perfis p
  join public.oficinas o on o.id = p.oficina_id
  where p.id = auth.uid()
$$;
revoke execute on function public.situacao_acesso() from public, anon;
grant execute on function public.situacao_acesso() to authenticated;

-- ---------------------------------------------------------------------------
-- Painel do dono da plataforma
-- ---------------------------------------------------------------------------
create or replace function public.exigir_admin_plataforma()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.eh_admin_plataforma() then
    raise exception 'Sem permissão';
  end if;
end;
$$;

-- Liberar já começa o teste grátis no plano padrão.
create or replace function public.decidir_acesso(p_oficina uuid, p_liberar boolean, p_motivo text default null)
returns table (oficina_nome text, responsavel_nome text, responsavel_email text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.plataforma_config;
begin
  perform public.exigir_admin_plataforma();
  select * into c from public.plataforma_config;
  update public.oficinas o
     set acesso = case when p_liberar then 'liberada' else 'recusada' end,
         acesso_decidido_em = now(),
         acesso_motivo = nullif(trim(coalesce(p_motivo, '')), ''),
         plano_id = case when p_liberar then coalesce(o.plano_id, (select id from public.planos where padrao)) else o.plano_id end,
         licenca_ate = case when p_liberar and o.acesso <> 'liberada' then public.hoje_brasil() + c.dias_teste else o.licenca_ate end,
         em_teste = case when p_liberar and o.acesso <> 'liberada' then c.dias_teste > 0 else o.em_teste end
   where id = p_oficina;
  if not found then
    raise exception 'Oficina não encontrada';
  end if;
  if p_liberar then
    insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor)
    values (p_oficina, 'liberada', 'Acesso liberado' || case when c.dias_teste > 0 then ' com ' || c.dias_teste || ' dias de teste' else '' end, auth.uid());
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

-- Visão geral.
create or replace function public.plataforma_resumo()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.plataforma_config;
  v_inicio date := date_trunc('month', public.hoje_brasil())::date;
begin
  perform public.exigir_admin_plataforma();
  select * into c from public.plataforma_config;
  return (
    select jsonb_build_object(
      'pedidos', count(*) filter (where o.acesso = 'em_analise'),
      'liberadas', count(*) filter (where o.acesso = 'liberada'),
      'em_teste', count(*) filter (where o.acesso = 'liberada' and o.em_teste and o.licenca_estado in ('teste', 'vencendo')),
      'em_dia', count(*) filter (where o.acesso = 'liberada' and o.licenca_estado in ('ativa', 'teste')),
      'vencendo', count(*) filter (where o.acesso = 'liberada' and o.licenca_estado = 'vencendo'),
      'carencia', count(*) filter (where o.acesso = 'liberada' and o.licenca_estado = 'carencia'),
      'somente_leitura', count(*) filter (where o.acesso = 'liberada' and o.licenca_estado = 'somente_leitura'),
      'bloqueadas', count(*) filter (where o.acesso = 'liberada' and o.licenca_estado = 'bloqueada'),
      'receita_mensal', coalesce(sum(pl.preco_mensal) filter (
         where o.acesso = 'liberada' and not o.em_teste and o.licenca_estado in ('ativa', 'vencendo', 'carencia')), 0),
      'recebido_mes', (select coalesce(sum(valor), 0) from public.licenca_pagamentos where pago_em >= v_inicio),
      'recebido_mes_anterior', (select coalesce(sum(valor), 0) from public.licenca_pagamentos
                                 where pago_em >= (v_inicio - interval '1 month')::date and pago_em < v_inicio),
      'avisar_dias', c.avisar_dias,
      'dias_carencia', c.dias_carencia,
      'apos_carencia', c.apos_carencia
    )
    from public.oficinas o left join public.planos pl on pl.id = o.plano_id
  );
end;
$$;

-- Lista de oficinas com uso.
create or replace function public.plataforma_oficinas()
returns table (
  oficina_id uuid, nome text, cidade text, telefone text, acesso text, criada_em timestamptz,
  responsavel_nome text, responsavel_email text,
  plano_id uuid, plano text, preco_mensal numeric, licenca_ate date, dias integer, em_teste boolean,
  licenca_estado text, bloqueada boolean,
  usuarios bigint, max_usuarios smallint, atendimentos_mes bigint, max_atendimentos_mes integer,
  ultimo_uso timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_inicio timestamptz := date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
begin
  perform public.exigir_admin_plataforma();
  return query
    select o.id, o.nome, o.cidade, o.responsavel_telefone, o.acesso, o.created_at,
           r.nome, r.email,
           pl.id, pl.nome, pl.preco_mensal, o.licenca_ate, o.licenca_ate - public.hoje_brasil(), o.em_teste,
           o.licenca_estado, o.bloqueada,
           (select count(*) from public.perfis x where x.oficina_id = o.id and x.ativo), pl.max_usuarios,
           (select count(*) from public.atendimentos a where a.oficina_id = o.id and a.created_at >= v_inicio), pl.max_atendimentos_mes,
           (select max(a.updated_at) from public.atendimentos a where a.oficina_id = o.id)
    from public.oficinas o
    left join public.planos pl on pl.id = o.plano_id
    left join lateral (
      select p.nome, p.email from public.perfis p
      where p.oficina_id = o.id and p.papel = 'admin'
      order by p.created_at limit 1
    ) r on true
    order by (o.acesso = 'em_analise') desc, o.licenca_ate nulls last, o.nome
    limit 1000;
end;
$$;

-- Detalhe de uma oficina: dados, uso, pagamentos e histórico.
create or replace function public.plataforma_oficina(p_oficina uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  return (
    select jsonb_build_object(
      'id', o.id, 'nome', o.nome, 'cidade', o.cidade, 'telefone', o.responsavel_telefone, 'cnpj', o.cnpj,
      'email', o.email, 'acesso', o.acesso, 'criada_em', o.created_at, 'mensagem', o.mensagem_solicitacao,
      'plano_id', o.plano_id, 'plano', pl.nome, 'preco_mensal', pl.preco_mensal, 'modulos', pl.modulos,
      'licenca_ate', o.licenca_ate, 'dias', o.licenca_ate - public.hoje_brasil(), 'em_teste', o.em_teste,
      'licenca_estado', o.licenca_estado, 'bloqueada', o.bloqueada, 'bloqueio_motivo', o.bloqueio_motivo,
      'usuarios', (select count(*) from public.perfis x where x.oficina_id = o.id and x.ativo),
      'max_usuarios', pl.max_usuarios,
      'atendimentos_mes', (select count(*) from public.atendimentos a where a.oficina_id = o.id
                            and a.created_at >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
      'max_atendimentos_mes', pl.max_atendimentos_mes,
      'atendimentos_total', (select count(*) from public.atendimentos a where a.oficina_id = o.id),
      'armazenamento_mb', public.armazenamento_usado_mb(o.id),
      'max_armazenamento_mb', pl.max_armazenamento_mb,
      'ultimo_uso', (select max(a.updated_at) from public.atendimentos a where a.oficina_id = o.id),
      'equipe', coalesce((select jsonb_agg(jsonb_build_object('nome', p.nome, 'email', p.email, 'papel', p.papel, 'ativo', p.ativo)
                                           order by p.ativo desc, p.created_at)
                            from public.perfis p where p.oficina_id = o.id), '[]'),
      'pagamentos', coalesce((select jsonb_agg(to_jsonb(g) order by g.pago_em desc, g.created_at desc)
                                from public.licenca_pagamentos g where g.oficina_id = o.id), '[]'),
      'eventos', coalesce((select jsonb_agg(jsonb_build_object('tipo', e.tipo, 'detalhe', e.detalhe, 'em', e.created_at)
                                            order by e.created_at desc)
                             from (select * from public.licenca_eventos where oficina_id = o.id
                                   order by created_at desc limit 50) e), '[]')
    )
    from public.oficinas o left join public.planos pl on pl.id = o.plano_id
    where o.id = p_oficina
  );
end;
$$;

-- Plano, validade e teste.
create or replace function public.plataforma_salvar_licenca(p_oficina uuid, p_plano uuid, p_ate date, p_em_teste boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.oficinas;
  v_plano text;
begin
  perform public.exigir_admin_plataforma();
  select * into o from public.oficinas where id = p_oficina for update;
  if not found then
    raise exception 'Oficina não encontrada';
  end if;
  if p_plano is null or not exists (select 1 from public.planos where id = p_plano) then
    raise exception 'Escolha um plano';
  end if;
  update public.oficinas set plano_id = p_plano, licenca_ate = p_ate, em_teste = coalesce(p_em_teste, false)
   where id = p_oficina;
  if o.plano_id is distinct from p_plano then
    select nome into v_plano from public.planos where id = p_plano;
    insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor) values (p_oficina, 'plano', 'Plano: ' || v_plano, auth.uid());
  end if;
  if o.licenca_ate is distinct from p_ate or o.em_teste is distinct from coalesce(p_em_teste, false) then
    insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor)
    values (p_oficina, 'validade',
            'Validade: ' || coalesce(to_char(p_ate, 'DD/MM/YYYY'), 'sem vencimento')
              || case when coalesce(p_em_teste, false) then ' (teste)' else '' end, auth.uid());
  end if;
end;
$$;

-- Pagamento recebido: a validade avança a partir do vencimento (ou de hoje, se já venceu).
create or replace function public.plataforma_registrar_pagamento(
  p_oficina uuid, p_valor numeric, p_meses smallint, p_pago_em date, p_forma text, p_observacao text default null
)
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.oficinas;
  v_base date;
  v_nova date;
begin
  perform public.exigir_admin_plataforma();
  select * into o from public.oficinas where id = p_oficina for update;
  if not found then
    raise exception 'Oficina não encontrada';
  end if;
  if p_meses is null or p_meses < 1 then
    raise exception 'Informe quantos meses o pagamento cobre';
  end if;
  v_base := greatest(coalesce(o.licenca_ate, public.hoje_brasil() - 1), public.hoje_brasil() - 1);
  v_nova := (v_base + make_interval(months => p_meses))::date;
  insert into public.licenca_pagamentos (oficina_id, valor, meses, pago_em, forma, observacao, validade_antes, validade_nova, registrado_por)
  values (p_oficina, p_valor, p_meses, coalesce(p_pago_em, public.hoje_brasil()), coalesce(p_forma, 'pix'),
          nullif(trim(coalesce(p_observacao, '')), ''), o.licenca_ate, v_nova, auth.uid());
  update public.oficinas set licenca_ate = v_nova, em_teste = false where id = p_oficina;
  insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor)
  values (p_oficina, 'pagamento',
          'Pagamento de R$ ' || to_char(p_valor, 'FM999G999G990D00') || ' (' || p_meses || case when p_meses = 1 then ' mês' else ' meses' end
            || ') · válida até ' || to_char(v_nova, 'DD/MM/YYYY'), auth.uid());
  return v_nova;
end;
$$;

-- Desfaz um pagamento lançado por engano (a validade volta para a anterior se ainda for a dele).
create or replace function public.plataforma_excluir_pagamento(p_pagamento uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.licenca_pagamentos;
begin
  perform public.exigir_admin_plataforma();
  delete from public.licenca_pagamentos where id = p_pagamento returning * into g;
  if not found then
    raise exception 'Pagamento não encontrado';
  end if;
  update public.oficinas set licenca_ate = g.validade_antes where id = g.oficina_id and licenca_ate = g.validade_nova;
  insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor)
  values (g.oficina_id, 'pagamento', 'Pagamento de R$ ' || to_char(g.valor, 'FM999G999G990D00') || ' excluído', auth.uid());
end;
$$;

create or replace function public.plataforma_bloquear(p_oficina uuid, p_bloquear boolean, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  update public.oficinas
     set bloqueada = p_bloquear,
         bloqueio_motivo = case when p_bloquear then nullif(trim(coalesce(p_motivo, '')), '') else null end
   where id = p_oficina;
  if not found then
    raise exception 'Oficina não encontrada';
  end if;
  insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor)
  values (p_oficina, case when p_bloquear then 'bloqueio' else 'desbloqueio' end,
          case when p_bloquear then 'Bloqueada' || coalesce(': ' || nullif(trim(coalesce(p_motivo, '')), ''), '') else 'Desbloqueada' end,
          auth.uid());
end;
$$;

create or replace function public.plataforma_nota(p_oficina uuid, p_texto text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  if length(trim(coalesce(p_texto, ''))) = 0 then
    raise exception 'Escreva a anotação';
  end if;
  insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor) values (p_oficina, 'nota', left(trim(p_texto), 1000), auth.uid());
end;
$$;

create or replace function public.plataforma_planos()
returns table (id uuid, nome text, descricao text, preco_mensal numeric, max_usuarios smallint,
               max_atendimentos_mes integer, max_armazenamento_mb integer, modulos text[], ativo boolean,
               padrao boolean, oficinas bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  return query
    select pl.id, pl.nome, pl.descricao, pl.preco_mensal, pl.max_usuarios, pl.max_atendimentos_mes,
           pl.max_armazenamento_mb, pl.modulos, pl.ativo, pl.padrao,
           (select count(*) from public.oficinas o where o.plano_id = pl.id and o.acesso = 'liberada')
    from public.planos pl
    order by pl.ativo desc, pl.preco_mensal, pl.nome;
end;
$$;

create or replace function public.plataforma_salvar_plano(
  p_id uuid, p_nome text, p_descricao text, p_preco numeric, p_max_usuarios smallint,
  p_max_atendimentos integer, p_max_armazenamento_mb integer, p_modulos text[], p_ativo boolean, p_padrao boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.exigir_admin_plataforma();
  if p_padrao then
    update public.planos set padrao = false where padrao and id is distinct from p_id;
  end if;
  if p_id is null then
    insert into public.planos (nome, descricao, preco_mensal, max_usuarios, max_atendimentos_mes, max_armazenamento_mb, modulos, ativo, padrao)
    values (trim(p_nome), nullif(trim(coalesce(p_descricao, '')), ''), coalesce(p_preco, 0), p_max_usuarios, p_max_atendimentos,
            p_max_armazenamento_mb, coalesce(p_modulos, '{}'), coalesce(p_ativo, true), coalesce(p_padrao, false))
    returning id into v_id;
  else
    update public.planos
       set nome = trim(p_nome), descricao = nullif(trim(coalesce(p_descricao, '')), ''), preco_mensal = coalesce(p_preco, 0),
           max_usuarios = p_max_usuarios, max_atendimentos_mes = p_max_atendimentos, max_armazenamento_mb = p_max_armazenamento_mb,
           modulos = coalesce(p_modulos, '{}'), ativo = coalesce(p_ativo, true), padrao = coalesce(p_padrao, false)
     where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Plano não encontrado';
    end if;
  end if;
  if not exists (select 1 from public.planos where padrao) then
    raise exception 'Mantenha um plano como padrão (é o que a oficina nova recebe)';
  end if;
  if exists (select 1 from public.planos where padrao and not ativo) then
    raise exception 'O plano padrão precisa estar ativo';
  end if;
  return v_id;
end;
$$;

create or replace function public.plataforma_ler_config()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  return (select to_jsonb(c) - 'id' from public.plataforma_config c);
end;
$$;

create or replace function public.plataforma_salvar_config(
  p_dias_teste smallint, p_dias_carencia smallint, p_apos_carencia text, p_avisar_dias smallint, p_contato_whatsapp text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  update public.plataforma_config
     set dias_teste = p_dias_teste, dias_carencia = p_dias_carencia, apos_carencia = p_apos_carencia,
         avisar_dias = p_avisar_dias,
         contato_whatsapp = nullif(regexp_replace(coalesce(p_contato_whatsapp, ''), '\D', '', 'g'), ''),
         updated_at = now();
  perform public.atualizar_licencas();
end;
$$;

revoke execute on function public.exigir_admin_plataforma(), public.plataforma_resumo(), public.plataforma_oficinas(),
  public.plataforma_oficina(uuid), public.plataforma_salvar_licenca(uuid, uuid, date, boolean),
  public.plataforma_registrar_pagamento(uuid, numeric, smallint, date, text, text),
  public.plataforma_excluir_pagamento(uuid), public.plataforma_bloquear(uuid, boolean, text),
  public.plataforma_nota(uuid, text), public.plataforma_planos(),
  public.plataforma_salvar_plano(uuid, text, text, numeric, smallint, integer, integer, text[], boolean, boolean),
  public.plataforma_ler_config(), public.plataforma_salvar_config(smallint, smallint, text, smallint, text)
  from public, anon;
grant execute on function public.plataforma_resumo(), public.plataforma_oficinas(),
  public.plataforma_oficina(uuid), public.plataforma_salvar_licenca(uuid, uuid, date, boolean),
  public.plataforma_registrar_pagamento(uuid, numeric, smallint, date, text, text),
  public.plataforma_excluir_pagamento(uuid), public.plataforma_bloquear(uuid, boolean, text),
  public.plataforma_nota(uuid, text), public.plataforma_planos(),
  public.plataforma_salvar_plano(uuid, text, text, numeric, smallint, integer, integer, text[], boolean, boolean),
  public.plataforma_ler_config(), public.plataforma_salvar_config(smallint, smallint, text, smallint, text)
  to authenticated;
revoke execute on function public.exigir_admin_plataforma() from authenticated;
