-- AutoSyn · Gestão da plataforma (painel do dono)
-- Preço especial e cupons, ciclos de cobrança, lembrete de cobrança, relatório financeiro, recibo da
-- assinatura, saúde das oficinas (uso), funil do teste, modo suporte (só consulta), avisos para as
-- oficinas, auditoria, administradores pela tela, exportar/encerrar oficina, planos públicos e indicação.

-- ---------------------------------------------------------------------------
-- Marca de "chamada da plataforma": as funções do painel ligam esta marca na transação para que as
-- travas do modo suporte não barrem o que o próprio painel grava.
-- ---------------------------------------------------------------------------
create or replace function public.exigir_admin_plataforma()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.eh_admin_plataforma() then
    raise exception 'Sem permissão';
  end if;
  perform set_config('autosyn.plataforma', 'on', true);
end;
$$;
revoke execute on function public.exigir_admin_plataforma() from public, anon, authenticated;

create or replace function public.eh_chamada_plataforma()
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce(current_setting('autosyn.plataforma', true), '') = 'on' $$;

-- ---------------------------------------------------------------------------
-- Regras gerais novas
-- ---------------------------------------------------------------------------
alter table public.plataforma_config
  add column desconto_trimestral_pct numeric(5, 2) not null default 0 check (desconto_trimestral_pct between 0 and 90),
  add column desconto_semestral_pct  numeric(5, 2) not null default 5 check (desconto_semestral_pct between 0 and 90),
  add column desconto_anual_pct      numeric(5, 2) not null default 10 check (desconto_anual_pct between 0 and 90),
  add column chave_pix               text check (chave_pix is null or length(chave_pix) <= 140),
  add column emissor_nome            text check (emissor_nome is null or length(emissor_nome) <= 120),
  add column emissor_documento       text check (emissor_documento is null or length(emissor_documento) <= 30),
  add column indicacao_meses         smallint not null default 1 check (indicacao_meses between 0 and 12);

-- ---------------------------------------------------------------------------
-- Preço da oficina: especial, desconto temporário, ciclo, indicação
-- ---------------------------------------------------------------------------
alter table public.oficinas
  add column preco_especial         numeric(10, 2) check (preco_especial is null or preco_especial >= 0),
  add column desconto_pct           numeric(5, 2) check (desconto_pct is null or desconto_pct between 0 and 100),
  add column desconto_ate           date,
  add column desconto_motivo        text check (desconto_motivo is null or length(desconto_motivo) <= 200),
  add column ciclo_meses            smallint not null default 1 check (ciclo_meses in (1, 3, 6, 12)),
  add column cobrado_em             timestamptz,
  add column codigo_indicacao       text unique check (codigo_indicacao is null or codigo_indicacao ~ '^[A-Z0-9]{6,12}$'),
  add column indicada_por           uuid references public.oficinas (id) on delete set null,
  add column indicacao_creditada_em timestamptz;

-- Os campos comerciais também só mudam pela plataforma.
create or replace function public.proteger_acesso_oficina()
returns trigger
language plpgsql
set search_path = ''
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
    or new.preco_especial is distinct from old.preco_especial
    or new.desconto_pct is distinct from old.desconto_pct
    or new.desconto_ate is distinct from old.desconto_ate
    or new.desconto_motivo is distinct from old.desconto_motivo
    or new.ciclo_meses is distinct from old.ciclo_meses
    or new.cobrado_em is distinct from old.cobrado_em
    or new.codigo_indicacao is distinct from old.codigo_indicacao
    or new.indicada_por is distinct from old.indicada_por
    or new.indicacao_creditada_em is distinct from old.indicacao_creditada_em
  ) then
    raise exception 'A liberação e a licença da oficina são definidas pela plataforma';
  end if;
  return new;
end;
$$;

-- Código de indicação para cada oficina (6 letras/números, sem ambíguos).
create or replace function public.gerar_codigo_indicacao()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v text;
  alfabeto constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  loop
    v := '';
    for i in 1..6 loop
      v := v || substr(alfabeto, 1 + floor(random() * length(alfabeto))::int, 1);
    end loop;
    exit when not exists (select 1 from public.oficinas where codigo_indicacao = v);
  end loop;
  return v;
end;
$$;

-- Na criação: código próprio e, se a conta veio de um link de indicação, quem indicou.
create or replace function public.oficina_indicacao_inicial()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_codigo text;
begin
  if new.codigo_indicacao is null then
    new.codigo_indicacao := public.gerar_codigo_indicacao();
  end if;
  if new.indicada_por is null and auth.uid() is not null then
    select upper(trim(u.raw_user_meta_data ->> 'indicacao')) into v_codigo from auth.users u where u.id = auth.uid();
    if v_codigo is not null and v_codigo <> '' then
      select o.id into new.indicada_por from public.oficinas o where o.codigo_indicacao = v_codigo;
    end if;
  end if;
  return new;
end;
$$;
create trigger oficinas_indicacao before insert on public.oficinas
  for each row execute function public.oficina_indicacao_inicial();
revoke execute on function public.oficina_indicacao_inicial(), public.gerar_codigo_indicacao() from public, anon, authenticated;

update public.oficinas set codigo_indicacao = public.gerar_codigo_indicacao() where codigo_indicacao is null;

-- Preço mensal que a oficina paga hoje (preço especial ou do plano, menos o desconto em vigor).
create or replace function public.preco_oficina(p_oficina uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select round(
           coalesce(o.preco_especial, pl.preco_mensal, 0)
           * case when o.desconto_pct is not null and (o.desconto_ate is null or o.desconto_ate >= public.hoje_brasil())
                  then 1 - o.desconto_pct / 100 else 1 end, 2)
  from public.oficinas o left join public.planos pl on pl.id = o.plano_id
  where o.id = p_oficina
$$;

-- Valor de um pagamento de N meses (com o desconto do ciclo trimestral/semestral/anual).
create or replace function public.valor_ciclo(p_oficina uuid, p_meses integer)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select round(public.preco_oficina(p_oficina) * p_meses
               * (1 - case when p_meses >= 12 then c.desconto_anual_pct
                           when p_meses >= 6 then c.desconto_semestral_pct
                           when p_meses >= 3 then c.desconto_trimestral_pct
                           else 0 end / 100), 2)
  from public.plataforma_config c
$$;
revoke execute on function public.preco_oficina(uuid), public.valor_ciclo(uuid, integer) from public, anon, authenticated;

-- Eventos novos no histórico da licença.
alter table public.licenca_eventos drop constraint licenca_eventos_tipo_check;
alter table public.licenca_eventos add constraint licenca_eventos_tipo_check
  check (tipo in ('liberada', 'plano', 'validade', 'pagamento', 'bloqueio', 'desbloqueio', 'nota', 'estado',
                  'preco', 'cobranca', 'indicacao', 'suporte', 'exportacao'));

-- ---------------------------------------------------------------------------
-- Cupons
-- ---------------------------------------------------------------------------
create table public.cupons (
  id           uuid primary key default gen_random_uuid(),
  codigo       text not null unique check (codigo ~ '^[A-Z0-9_-]{3,30}$'),
  descricao    text check (descricao is null or length(descricao) <= 200),
  desconto_pct numeric(5, 2) not null check (desconto_pct > 0 and desconto_pct <= 100),
  meses        smallint not null default 3 check (meses between 1 and 36),
  valido_ate   date,
  max_usos     integer check (max_usos is null or max_usos > 0),
  usos         integer not null default 0,
  ativo        boolean not null default true,
  created_at   timestamptz not null default now()
);
alter table public.cupons enable row level security;
revoke all on public.cupons from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Uso: um registro por pessoa por dia (saúde da oficina e funil)
-- ---------------------------------------------------------------------------
create table public.acessos_diarios (
  usuario_id uuid not null references auth.users (id) on delete cascade,
  dia        date not null,
  oficina_id uuid not null references public.oficinas (id) on delete cascade,
  ultimo_em  timestamptz not null default now(),
  primary key (usuario_id, dia)
);
create index acessos_diarios_oficina_idx on public.acessos_diarios (oficina_id, dia desc);
alter table public.acessos_diarios enable row level security;
revoke all on public.acessos_diarios from public, anon, authenticated;

create or replace function public.registrar_acesso()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_oficina uuid;
begin
  select p.oficina_id into v_oficina from public.perfis p where p.id = auth.uid() and p.ativo;
  if v_oficina is null then
    return;
  end if;
  insert into public.acessos_diarios (usuario_id, dia, oficina_id)
  values (auth.uid(), public.hoje_brasil(), v_oficina)
  on conflict (usuario_id, dia) do update set ultimo_em = now()
    where public.acessos_diarios.ultimo_em < now() - interval '10 minutes';
end;
$$;
revoke execute on function public.registrar_acesso() from public, anon;
grant execute on function public.registrar_acesso() to authenticated;

-- Nota de 0 a 100: último acesso, atendimentos recentes, pessoas usando e constância.
create or replace function public.saude_oficina(p_oficina uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hoje date := public.hoje_brasil();
  v_ultimo timestamptz;
  v_atend integer;
  v_ativos integer;
  v_equipe integer;
  v_dias integer;
  v_nota integer := 0;
  v_dias_sem integer;
begin
  select max(ultimo_em) into v_ultimo from public.acessos_diarios where oficina_id = p_oficina;
  select count(*) into v_atend from public.atendimentos where oficina_id = p_oficina and created_at >= now() - interval '7 days';
  select count(distinct usuario_id) into v_ativos from public.acessos_diarios where oficina_id = p_oficina and dia > v_hoje - 7;
  select count(*) into v_equipe from public.perfis where oficina_id = p_oficina and ativo;
  select count(distinct dia) into v_dias from public.acessos_diarios where oficina_id = p_oficina and dia > v_hoje - 14;
  v_dias_sem := case when v_ultimo is null then null else v_hoje - (v_ultimo at time zone 'America/Sao_Paulo')::date end;

  v_nota := v_nota + case when v_dias_sem is null then 0 when v_dias_sem <= 1 then 40 when v_dias_sem <= 3 then 30
                          when v_dias_sem <= 7 then 15 else 0 end;
  v_nota := v_nota + case when v_atend >= 10 then 30 when v_atend >= 3 then 20 when v_atend >= 1 then 10 else 0 end;
  v_nota := v_nota + case when v_equipe > 0 then round(20.0 * least(v_ativos, v_equipe) / v_equipe)::int else 0 end;
  v_nota := v_nota + case when v_dias >= 8 then 10 when v_dias >= 3 then 5 else 0 end;

  return jsonb_build_object('nota', v_nota, 'ultimo_acesso', v_ultimo, 'dias_sem_acesso', v_dias_sem,
                            'atendimentos_7d', v_atend, 'usuarios_ativos_7d', v_ativos, 'equipe', v_equipe,
                            'dias_ativos_14d', v_dias);
end;
$$;
revoke execute on function public.saude_oficina(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Modo suporte: o dono da plataforma vê o app como a oficina, só para consulta
-- ---------------------------------------------------------------------------
create table public.suporte_sessoes (
  id           uuid primary key default gen_random_uuid(),
  admin_id     uuid not null references auth.users (id) on delete cascade,
  oficina_id   uuid not null references public.oficinas (id) on delete cascade,
  motivo       text check (motivo is null or length(motivo) <= 300),
  inicio       timestamptz not null default now(),
  expira_em    timestamptz not null,
  encerrada_em timestamptz
);
create index suporte_sessoes_admin_idx on public.suporte_sessoes (admin_id) where encerrada_em is null;
alter table public.suporte_sessoes enable row level security;
revoke all on public.suporte_sessoes from public, anon, authenticated;

create or replace function public.suporte_oficina()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.oficina_id from public.suporte_sessoes s
  where s.admin_id = auth.uid() and s.encerrada_em is null and s.expira_em > now()
  order by s.inicio desc limit 1
$$;
revoke execute on function public.suporte_oficina() from public, anon;
grant execute on function public.suporte_oficina() to authenticated;

create or replace function public.oficina_atual()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.suporte_oficina(),
    (select p.oficina_id
       from public.perfis p
       join public.oficinas o on o.id = p.oficina_id
      where p.id = auth.uid() and p.ativo and o.acesso = 'liberada' and o.licenca_estado <> 'bloqueada'))
$$;

create or replace function public.papel_atual()
returns public.papel_usuario
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.suporte_oficina() is not null then 'admin'::public.papel_usuario else
    (select p.papel
       from public.perfis p
       join public.oficinas o on o.id = p.oficina_id
      where p.id = auth.uid() and p.ativo and o.acesso = 'liberada' and o.licenca_estado <> 'bloqueada') end
$$;

-- Em modo suporte nada é gravado (exceto pelas funções do próprio painel).
create or replace function public.bloquear_escrita_suporte()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.eh_chamada_plataforma() and public.suporte_oficina() is not null then
    raise exception 'Modo suporte: só consulta. Saia do modo suporte para usar o app normalmente.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke execute on function public.bloquear_escrita_suporte() from public, anon, authenticated;

-- Quem já gravou com o app da oficina aberta em suporte (uploads) também é barrado.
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
  if public.suporte_oficina() is not null then
    return false;
  end if;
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

create or replace function public.suporte_atual()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('oficina_id', o.id, 'oficina_nome', o.nome, 'expira_em', s.expira_em, 'inicio', s.inicio)
  from public.suporte_sessoes s join public.oficinas o on o.id = s.oficina_id
  where s.admin_id = auth.uid() and s.encerrada_em is null and s.expira_em > now()
  order by s.inicio desc limit 1
$$;
revoke execute on function public.suporte_atual() from public, anon;
grant execute on function public.suporte_atual() to authenticated;

create or replace function public.plataforma_iniciar_suporte(p_oficina uuid, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text;
begin
  perform public.exigir_admin_plataforma();
  select nome into v_nome from public.oficinas where id = p_oficina and acesso = 'liberada';
  if v_nome is null then
    raise exception 'Só dá para entrar em oficinas liberadas';
  end if;
  update public.suporte_sessoes set encerrada_em = now() where admin_id = auth.uid() and encerrada_em is null;
  insert into public.suporte_sessoes (admin_id, oficina_id, motivo, expira_em)
  values (auth.uid(), p_oficina, nullif(trim(coalesce(p_motivo, '')), ''), now() + interval '2 hours');
  insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor)
  values (p_oficina, 'suporte', 'Entrou em modo suporte (só consulta)'
          || coalesce(': ' || nullif(trim(coalesce(p_motivo, '')), ''), ''), auth.uid());
end;
$$;

-- Sair do suporte não exige ser admin (a sessão é da própria pessoa).
create or replace function public.encerrar_suporte()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('autosyn.plataforma', 'on', true);
  update public.suporte_sessoes set encerrada_em = now() where admin_id = auth.uid() and encerrada_em is null;
end;
$$;
revoke execute on function public.plataforma_iniciar_suporte(uuid, text), public.encerrar_suporte() from public, anon;
grant execute on function public.plataforma_iniciar_suporte(uuid, text), public.encerrar_suporte() to authenticated;

-- A licença vista pela oficina (ou pelo suporte).
create or replace function public.minha_licenca()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with alvo as (
    select coalesce(
      public.suporte_oficina(),
      (select p.oficina_id from public.perfis p join public.oficinas o on o.id = p.oficina_id
        where p.id = auth.uid() and p.ativo and o.acesso = 'liberada')) as id
  )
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
    'contato_whatsapp', c.contato_whatsapp,
    'preco_mensal', public.preco_oficina(o.id),
    'ciclo_meses', o.ciclo_meses,
    'codigo_indicacao', o.codigo_indicacao,
    'indicacao_meses', c.indicacao_meses,
    'indicacoes', (select count(*) from public.oficinas x where x.indicada_por = o.id),
    'indicacoes_pagas', (select count(*) from public.oficinas x where x.indicada_por = o.id and x.indicacao_creditada_em is not null),
    'suporte', public.suporte_oficina() is not null
  )
  from alvo
  join public.oficinas o on o.id = alvo.id
  left join public.planos pl on pl.id = o.plano_id
  cross join public.plataforma_config c
$$;

-- ---------------------------------------------------------------------------
-- Avisos da plataforma para as oficinas
-- ---------------------------------------------------------------------------
create table public.plataforma_avisos (
  id         uuid primary key default gen_random_uuid(),
  titulo     text not null check (length(trim(titulo)) between 1 and 120),
  texto      text not null check (length(trim(texto)) between 1 and 1000),
  tipo       text not null default 'novidade' check (tipo in ('novidade', 'manutencao', 'importante')),
  plano_id   uuid references public.planos (id) on delete cascade,
  so_admins  boolean not null default false,
  link       text check (link is null or (length(link) <= 300 and link ~ '^(https://|/)')),
  inicio     timestamptz not null default now(),
  fim        timestamptz,
  ativo      boolean not null default true,
  criado_por uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.plataforma_avisos enable row level security;
revoke all on public.plataforma_avisos from public, anon, authenticated;

create table public.avisos_lidos (
  aviso_id   uuid not null references public.plataforma_avisos (id) on delete cascade,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  lido_em    timestamptz not null default now(),
  primary key (aviso_id, usuario_id)
);
alter table public.avisos_lidos enable row level security;
revoke all on public.avisos_lidos from public, anon, authenticated;

create or replace function public.avisos_para_mim()
returns table (id uuid, titulo text, texto text, tipo text, link text, inicio timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.titulo, a.texto, a.tipo, a.link, a.inicio
  from public.plataforma_avisos a
  join public.oficinas o on o.id = public.oficina_atual()
  where a.ativo and a.inicio <= now() and (a.fim is null or a.fim > now())
    and (a.plano_id is null or a.plano_id = o.plano_id)
    and (not a.so_admins or public.papel_atual() = 'admin')
    and not exists (select 1 from public.avisos_lidos l where l.aviso_id = a.id and l.usuario_id = auth.uid())
  order by a.inicio desc
  limit 3
$$;

create or replace function public.marcar_aviso_lido(p_aviso uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.avisos_lidos (aviso_id, usuario_id)
  select p_aviso, auth.uid() where auth.uid() is not null
  on conflict do nothing
$$;
revoke execute on function public.avisos_para_mim(), public.marcar_aviso_lido(uuid) from public, anon;
grant execute on function public.avisos_para_mim(), public.marcar_aviso_lido(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Auditoria do painel (o que não é de uma oficina específica; o resto já está em licenca_eventos)
-- ---------------------------------------------------------------------------
create table public.plataforma_auditoria (
  id         uuid primary key default gen_random_uuid(),
  autor      uuid references auth.users (id) on delete set null,
  autor_email text,
  acao       text not null check (length(acao) between 1 and 60),
  detalhe    text not null check (length(detalhe) between 1 and 1000),
  oficina_id uuid,
  created_at timestamptz not null default now()
);
create index plataforma_auditoria_data_idx on public.plataforma_auditoria (created_at desc);
alter table public.plataforma_auditoria enable row level security;
revoke all on public.plataforma_auditoria from public, anon, authenticated;

create or replace function public.auditar(p_acao text, p_detalhe text, p_oficina uuid default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.plataforma_auditoria (autor, autor_email, acao, detalhe, oficina_id)
  values (auth.uid(), (select lower(email) from auth.users where id = auth.uid()), p_acao, left(p_detalhe, 1000), p_oficina)
$$;
revoke execute on function public.auditar(text, text, uuid) from public, anon, authenticated;

-- Gatilho genérico: registra mudanças nas tabelas de configuração do painel.
create or replace function public.auditar_tabela()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text;
  v_acao text;
begin
  if auth.uid() is null then
    return null;
  end if;
  v_nome := coalesce(
    (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'nome',
    (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'codigo',
    (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'titulo',
    (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'email',
    '');
  v_acao := case tg_table_name
    when 'planos' then 'plano' when 'cupons' then 'cupom' when 'plataforma_avisos' then 'aviso'
    when 'plataforma_admins' then 'administrador' when 'plataforma_config' then 'regras' else tg_table_name end;
  perform public.auditar(
    v_acao,
    case tg_op when 'INSERT' then 'Criou ' when 'UPDATE' then 'Alterou ' else 'Removeu ' end
      || case v_acao when 'regras' then 'as regras e avisos' else v_acao || coalesce(' ' || nullif(v_nome, ''), '') end);
  return null;
end;
$$;
revoke execute on function public.auditar_tabela() from public, anon, authenticated;
create trigger planos_auditoria after insert or update or delete on public.planos
  for each row execute function public.auditar_tabela();
create trigger cupons_auditoria after insert or delete on public.cupons
  for each row execute function public.auditar_tabela();
create trigger cupons_auditoria_alterar after update on public.cupons
  for each row when (old.usos is not distinct from new.usos) execute function public.auditar_tabela();
create trigger avisos_auditoria after insert or update or delete on public.plataforma_avisos
  for each row execute function public.auditar_tabela();
create trigger admins_auditoria after insert or delete on public.plataforma_admins
  for each row execute function public.auditar_tabela();
create trigger config_auditoria after update on public.plataforma_config
  for each row execute function public.auditar_tabela();

-- Tudo junto (painel + histórico das oficinas), mais recente primeiro.
create or replace function public.plataforma_auditoria_lista(p_limite integer default 200)
returns table (em timestamptz, autor_email text, acao text, detalhe text, oficina_id uuid, oficina_nome text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  return query
    select x.em, x.autor_email, x.acao, x.detalhe, x.oficina_id, o.nome
    from (
      select a.created_at as em, a.autor_email, a.acao, a.detalhe, a.oficina_id from public.plataforma_auditoria a
      union all
      select e.created_at, lower(u.email), e.tipo, e.detalhe, e.oficina_id
      from public.licenca_eventos e join auth.users u on u.id = e.autor
      where e.autor is not null
    ) x
    left join public.oficinas o on o.id = x.oficina_id
    order by x.em desc
    limit least(greatest(coalesce(p_limite, 200), 1), 1000);
end;
$$;

-- O painel (encerrar oficina, pagamento) passa pela trava de "só consulta" da licença.
create or replace function public.exigir_licenca_gravacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_oficina uuid;
begin
  if auth.uid() is null or public.eh_chamada_plataforma() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  v_oficina := ((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'oficina_id')::uuid;
  if exists (select 1 from public.oficinas where id = v_oficina and licenca_estado in ('somente_leitura', 'bloqueada')) then
    raise exception 'Licença vencida: o AutoSyn está só para consulta. Renove para voltar a criar e editar.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- ---------------------------------------------------------------------------
-- Escrita bloqueada no modo suporte (todas as tabelas, menos as de uso/sessão/notificação)
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  for t in
    select table_name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE'
      and table_name not in ('suporte_sessoes', 'plataforma_auditoria', 'acessos_diarios', 'avisos_lidos',
                             'push_inscricoes', 'push_fila', 'modelos_veiculo')
  loop
    execute format(
      'create trigger a_suporte_leitura before insert or update or delete on public.%I
         for each row execute function public.bloquear_escrita_suporte()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Painel: listas e detalhe com preço, saúde e uso
-- ---------------------------------------------------------------------------
drop function public.plataforma_oficinas();
create or replace function public.plataforma_oficinas()
returns table (
  oficina_id uuid, nome text, cidade text, telefone text, acesso text, criada_em timestamptz,
  responsavel_nome text, responsavel_email text,
  plano_id uuid, plano text, preco_mensal numeric, licenca_ate date, dias integer, em_teste boolean,
  licenca_estado text, bloqueada boolean,
  usuarios bigint, max_usuarios smallint, atendimentos_mes bigint, max_atendimentos_mes integer,
  ultimo_uso timestamptz, ciclo_meses smallint, valor_ciclo numeric, cobrado_em timestamptz,
  saude jsonb, pagante boolean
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
           pl.id, pl.nome, public.preco_oficina(o.id), o.licenca_ate, o.licenca_ate - public.hoje_brasil(), o.em_teste,
           o.licenca_estado, o.bloqueada,
           (select count(*) from public.perfis x where x.oficina_id = o.id and x.ativo), pl.max_usuarios,
           (select count(*) from public.atendimentos a where a.oficina_id = o.id and a.created_at >= v_inicio), pl.max_atendimentos_mes,
           greatest((select max(a.updated_at) from public.atendimentos a where a.oficina_id = o.id),
                    (select max(d.ultimo_em) from public.acessos_diarios d where d.oficina_id = o.id)),
           o.ciclo_meses, public.valor_ciclo(o.id, o.ciclo_meses), o.cobrado_em,
           case when o.acesso = 'liberada' then public.saude_oficina(o.id) end,
           exists (select 1 from public.licenca_pagamentos g where g.oficina_id = o.id and g.valor > 0)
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
      'receita_mensal', coalesce(sum(public.preco_oficina(o.id)) filter (
         where o.acesso = 'liberada' and not o.em_teste and o.licenca_estado in ('ativa', 'vencendo', 'carencia')), 0),
      'recebido_mes', (select coalesce(sum(valor), 0) from public.licenca_pagamentos where pago_em >= v_inicio),
      'recebido_mes_anterior', (select coalesce(sum(valor), 0) from public.licenca_pagamentos
                                 where pago_em >= (v_inicio - interval '1 month')::date and pago_em < v_inicio),
      'cobrar', count(*) filter (where o.acesso = 'liberada' and not o.bloqueada and o.licenca_ate is not null
                                   and o.licenca_ate - public.hoje_brasil() <= c.avisar_dias
                                   and (o.cobrado_em is null or o.cobrado_em < now() - interval '3 days')),
      'avisar_dias', c.avisar_dias,
      'dias_carencia', c.dias_carencia,
      'apos_carencia', c.apos_carencia
    )
    from public.oficinas o
  );
end;
$$;

-- Detalhe: inclui preço, indicação, saúde e as últimas 12 semanas de uso.
create or replace function public.plataforma_oficina(p_oficina uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hoje date := public.hoje_brasil();
begin
  perform public.exigir_admin_plataforma();
  return (
    select jsonb_build_object(
      'id', o.id, 'nome', o.nome, 'cidade', o.cidade, 'telefone', o.responsavel_telefone, 'cnpj', o.cnpj,
      'email', o.email, 'acesso', o.acesso, 'criada_em', o.created_at, 'mensagem', o.mensagem_solicitacao,
      'plano_id', o.plano_id, 'plano', pl.nome, 'preco_plano', pl.preco_mensal, 'modulos', pl.modulos,
      'preco_mensal', public.preco_oficina(o.id), 'preco_especial', o.preco_especial,
      'desconto_pct', o.desconto_pct, 'desconto_ate', o.desconto_ate, 'desconto_motivo', o.desconto_motivo,
      'ciclo_meses', o.ciclo_meses, 'valor_ciclo', public.valor_ciclo(o.id, o.ciclo_meses), 'cobrado_em', o.cobrado_em,
      'codigo_indicacao', o.codigo_indicacao,
      'indicada_por', (select jsonb_build_object('id', x.id, 'nome', x.nome) from public.oficinas x where x.id = o.indicada_por),
      'indicacao_creditada_em', o.indicacao_creditada_em,
      'indicou', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome, 'creditada', x.indicacao_creditada_em is not null))
                             from public.oficinas x where x.indicada_por = o.id), '[]'),
      'licenca_ate', o.licenca_ate, 'dias', o.licenca_ate - v_hoje, 'em_teste', o.em_teste,
      'licenca_estado', o.licenca_estado, 'bloqueada', o.bloqueada, 'bloqueio_motivo', o.bloqueio_motivo,
      'usuarios', (select count(*) from public.perfis x where x.oficina_id = o.id and x.ativo),
      'max_usuarios', pl.max_usuarios,
      'atendimentos_mes', (select count(*) from public.atendimentos a where a.oficina_id = o.id
                            and a.created_at >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
      'max_atendimentos_mes', pl.max_atendimentos_mes,
      'atendimentos_total', (select count(*) from public.atendimentos a where a.oficina_id = o.id),
      'armazenamento_mb', public.armazenamento_usado_mb(o.id),
      'max_armazenamento_mb', pl.max_armazenamento_mb,
      'ultimo_uso', greatest((select max(a.updated_at) from public.atendimentos a where a.oficina_id = o.id),
                             (select max(d.ultimo_em) from public.acessos_diarios d where d.oficina_id = o.id)),
      'saude', case when o.acesso = 'liberada' then public.saude_oficina(o.id) end,
      'semanas', (
        select jsonb_agg(jsonb_build_object(
                 'inicio', s.ini,
                 'atendimentos', (select count(*) from public.atendimentos a where a.oficina_id = o.id
                                    and (a.created_at at time zone 'America/Sao_Paulo')::date >= s.ini
                                    and (a.created_at at time zone 'America/Sao_Paulo')::date < s.ini + 7),
                 'dias_ativos', (select count(distinct d.dia) from public.acessos_diarios d where d.oficina_id = o.id
                                   and d.dia >= s.ini and d.dia < s.ini + 7)) order by s.ini)
        from (select (date_trunc('week', v_hoje)::date - 7 * g) as ini from generate_series(0, 11) g) s),
      'equipe', coalesce((select jsonb_agg(jsonb_build_object('nome', p.nome, 'email', p.email, 'papel', p.papel, 'ativo', p.ativo,
                                                              'ultimo_acesso', (select max(d.ultimo_em) from public.acessos_diarios d where d.usuario_id = p.id))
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

-- ---------------------------------------------------------------------------
-- Preço especial, desconto, ciclo e cupons
-- ---------------------------------------------------------------------------
create or replace function public.plataforma_salvar_preco(
  p_oficina uuid, p_preco_especial numeric, p_desconto_pct numeric, p_desconto_ate date, p_motivo text, p_ciclo smallint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  update public.oficinas
     set preco_especial = p_preco_especial,
         desconto_pct = nullif(p_desconto_pct, 0),
         desconto_ate = case when nullif(p_desconto_pct, 0) is null then null else p_desconto_ate end,
         desconto_motivo = case when nullif(p_desconto_pct, 0) is null and p_preco_especial is null then null
                                else nullif(trim(coalesce(p_motivo, '')), '') end,
         ciclo_meses = coalesce(p_ciclo, 1)
   where id = p_oficina;
  if not found then
    raise exception 'Oficina não encontrada';
  end if;
  insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor)
  values (p_oficina, 'preco',
          'Preço: ' || coalesce('especial R$ ' || to_char(p_preco_especial, 'FM999G990D00'), 'do plano')
            || coalesce(' · desconto ' || to_char(nullif(p_desconto_pct, 0), 'FM990D##') || '%'
                        || coalesce(' até ' || to_char(p_desconto_ate, 'DD/MM/YYYY'), ''), '')
            || ' · cobrança a cada ' || coalesce(p_ciclo, 1) || case when coalesce(p_ciclo, 1) = 1 then ' mês' else ' meses' end,
          auth.uid());
end;
$$;

create or replace function public.plataforma_cupons()
returns setof public.cupons
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  return query select * from public.cupons order by ativo desc, created_at desc;
end;
$$;

create or replace function public.plataforma_salvar_cupom(
  p_id uuid, p_codigo text, p_descricao text, p_desconto_pct numeric, p_meses smallint,
  p_valido_ate date, p_max_usos integer, p_ativo boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_codigo text := upper(regexp_replace(coalesce(p_codigo, ''), '\s', '', 'g'));
begin
  perform public.exigir_admin_plataforma();
  if p_id is null then
    insert into public.cupons (codigo, descricao, desconto_pct, meses, valido_ate, max_usos, ativo)
    values (v_codigo, nullif(trim(coalesce(p_descricao, '')), ''), p_desconto_pct, coalesce(p_meses, 3), p_valido_ate, p_max_usos, coalesce(p_ativo, true))
    returning id into v_id;
  else
    update public.cupons
       set codigo = v_codigo, descricao = nullif(trim(coalesce(p_descricao, '')), ''), desconto_pct = p_desconto_pct,
           meses = coalesce(p_meses, 3), valido_ate = p_valido_ate, max_usos = p_max_usos, ativo = coalesce(p_ativo, true)
     where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Cupom não encontrado';
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.plataforma_aplicar_cupom(p_oficina uuid, p_codigo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.cupons;
begin
  perform public.exigir_admin_plataforma();
  select * into c from public.cupons where codigo = upper(trim(coalesce(p_codigo, ''))) for update;
  if not found or not c.ativo then
    raise exception 'Cupom não encontrado ou desativado';
  end if;
  if c.valido_ate is not null and c.valido_ate < public.hoje_brasil() then
    raise exception 'Cupom vencido';
  end if;
  if c.max_usos is not null and c.usos >= c.max_usos then
    raise exception 'Cupom esgotado';
  end if;
  update public.oficinas
     set desconto_pct = c.desconto_pct,
         desconto_ate = (public.hoje_brasil() + make_interval(months => c.meses))::date,
         desconto_motivo = 'Cupom ' || c.codigo
   where id = p_oficina;
  if not found then
    raise exception 'Oficina não encontrada';
  end if;
  update public.cupons set usos = usos + 1 where id = c.id;
  insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor)
  values (p_oficina, 'preco', 'Cupom ' || c.codigo || ': ' || to_char(c.desconto_pct, 'FM990D##') || '% por ' || c.meses
          || case when c.meses = 1 then ' mês' else ' meses' end, auth.uid());
end;
$$;

-- ---------------------------------------------------------------------------
-- Cobrança: lista do que cobrar e marcação de "cobrado"
-- ---------------------------------------------------------------------------
create or replace function public.plataforma_cobrancas()
returns table (
  oficina_id uuid, nome text, responsavel_nome text, telefone text, licenca_estado text, licenca_ate date,
  dias integer, em_teste boolean, plano text, preco_mensal numeric, ciclo_meses smallint, valor_ciclo numeric,
  cobrado_em timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.plataforma_config;
begin
  perform public.exigir_admin_plataforma();
  select * into c from public.plataforma_config;
  return query
    select o.id, o.nome, r.nome, o.responsavel_telefone, o.licenca_estado, o.licenca_ate,
           o.licenca_ate - public.hoje_brasil(), o.em_teste, pl.nome, public.preco_oficina(o.id),
           o.ciclo_meses, public.valor_ciclo(o.id, o.ciclo_meses), o.cobrado_em
    from public.oficinas o
    left join public.planos pl on pl.id = o.plano_id
    left join lateral (
      select p.nome from public.perfis p where p.oficina_id = o.id and p.papel = 'admin' order by p.created_at limit 1
    ) r on true
    where o.acesso = 'liberada' and not o.bloqueada and o.licenca_ate is not null
      and o.licenca_ate - public.hoje_brasil() <= c.avisar_dias
    order by o.licenca_ate, o.nome;
end;
$$;

create or replace function public.plataforma_marcar_cobrado(p_oficina uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  update public.oficinas set cobrado_em = now() where id = p_oficina;
  if not found then
    raise exception 'Oficina não encontrada';
  end if;
  insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor)
  values (p_oficina, 'cobranca', 'Cobrança enviada pelo WhatsApp', auth.uid());
end;
$$;

-- Pagamento: valor sugerido pelo ciclo; o primeiro pagamento de uma oficina indicada dá bônus a quem indicou.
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
  c public.plataforma_config;
  v_base date;
  v_nova date;
  v_ind public.oficinas;
  v_ind_nova date;
begin
  perform public.exigir_admin_plataforma();
  select * into o from public.oficinas where id = p_oficina for update;
  if not found then
    raise exception 'Oficina não encontrada';
  end if;
  if p_meses is null or p_meses < 1 then
    raise exception 'Informe quantos meses o pagamento cobre';
  end if;
  select * into c from public.plataforma_config;
  v_base := greatest(coalesce(o.licenca_ate, public.hoje_brasil() - 1), public.hoje_brasil() - 1);
  v_nova := (v_base + make_interval(months => p_meses))::date;
  insert into public.licenca_pagamentos (oficina_id, valor, meses, pago_em, forma, observacao, validade_antes, validade_nova, registrado_por)
  values (p_oficina, p_valor, p_meses, coalesce(p_pago_em, public.hoje_brasil()), coalesce(p_forma, 'pix'),
          nullif(trim(coalesce(p_observacao, '')), ''), o.licenca_ate, v_nova, auth.uid());
  update public.oficinas set licenca_ate = v_nova, em_teste = false, cobrado_em = null where id = p_oficina;
  insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor)
  values (p_oficina, 'pagamento',
          'Pagamento de R$ ' || to_char(p_valor, 'FM999G999G990D00') || ' (' || p_meses || case when p_meses = 1 then ' mês' else ' meses' end
            || ') · válida até ' || to_char(v_nova, 'DD/MM/YYYY'), auth.uid());

  -- Indicação: primeiro pagamento com valor da indicada → meses grátis para quem indicou.
  if o.indicada_por is not null and o.indicacao_creditada_em is null and coalesce(p_valor, 0) > 0 and c.indicacao_meses > 0 then
    select * into v_ind from public.oficinas where id = o.indicada_por for update;
    if found and v_ind.acesso = 'liberada' then
      v_ind_nova := case when v_ind.licenca_ate is null then null
                         else (greatest(v_ind.licenca_ate, public.hoje_brasil() - 1) + make_interval(months => c.indicacao_meses))::date end;
      update public.oficinas set licenca_ate = v_ind_nova where id = v_ind.id;
      update public.oficinas set indicacao_creditada_em = now() where id = p_oficina;
      insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor)
      values (v_ind.id, 'indicacao', 'Indicação de ' || o.nome || ': +' || c.indicacao_meses
              || case when c.indicacao_meses = 1 then ' mês' else ' meses' end || ' grátis'
              || coalesce(' · válida até ' || to_char(v_ind_nova, 'DD/MM/YYYY'), ''), auth.uid());
      perform public.push_avisar(v_ind.id, '{admin}', null, 'Você ganhou ' || c.indicacao_meses
              || case when c.indicacao_meses = 1 then ' mês' else ' meses' end || ' grátis no AutoSyn 🎉',
              'A oficina ' || o.nome || ' que você indicou virou cliente. Obrigado!', '/ajustes#plano', 'indicacao-' || o.id);
    end if;
  end if;
  return v_nova;
end;
$$;

-- ---------------------------------------------------------------------------
-- Relatório financeiro
-- ---------------------------------------------------------------------------
create or replace function public.plataforma_financeiro()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hoje date := public.hoje_brasil();
  v_mes date := date_trunc('month', public.hoje_brasil())::date;
begin
  perform public.exigir_admin_plataforma();
  return jsonb_build_object(
    'mrr', (select coalesce(sum(public.preco_oficina(o.id)), 0) from public.oficinas o
             where o.acesso = 'liberada' and not o.em_teste and o.licenca_estado in ('ativa', 'vencendo', 'carencia')),
    'pagantes', (select count(*) from public.oficinas o
                  where o.acesso = 'liberada' and not o.em_teste and o.licenca_estado in ('ativa', 'vencendo', 'carencia')),
    'em_teste', (select count(*) from public.oficinas o where o.acesso = 'liberada' and o.em_teste),
    'inadimplentes', (select count(*) from public.oficinas o
                       where o.acesso = 'liberada' and not o.em_teste and o.licenca_estado in ('carencia', 'somente_leitura', 'bloqueada')),
    'inadimplencia_valor', (select coalesce(sum(public.preco_oficina(o.id)), 0) from public.oficinas o
                             where o.acesso = 'liberada' and not o.em_teste and o.licenca_estado in ('carencia', 'somente_leitura', 'bloqueada')),
    'previsao_30', (select coalesce(sum(public.valor_ciclo(o.id, o.ciclo_meses)), 0) from public.oficinas o
                     where o.acesso = 'liberada' and not o.bloqueada and o.licenca_ate between v_hoje and v_hoje + 30),
    'previsao_30_qtd', (select count(*) from public.oficinas o
                         where o.acesso = 'liberada' and not o.bloqueada and o.licenca_ate between v_hoje and v_hoje + 30),
    'novos_pagantes_mes', (select count(*) from (
                             select oficina_id from public.licenca_pagamentos where valor > 0
                             group by oficina_id having min(pago_em) >= v_mes) x),
    'cancelamentos_mes', (select count(distinct e.oficina_id) from public.licenca_eventos e
                           where e.tipo = 'estado' and e.detalhe in ('Situação: somente_leitura', 'Situação: bloqueada')
                             and e.created_at >= v_mes),
    'meses', (
      select jsonb_agg(jsonb_build_object(
               'mes', m.ini,
               'valor', (select coalesce(sum(g.valor), 0) from public.licenca_pagamentos g
                          where g.pago_em >= m.ini and g.pago_em < (m.ini + interval '1 month')::date),
               'pagamentos', (select count(*) from public.licenca_pagamentos g
                               where g.pago_em >= m.ini and g.pago_em < (m.ini + interval '1 month')::date)) order by m.ini)
      from (select (v_mes - make_interval(months => g))::date as ini from generate_series(0, 11) g) m),
    'formas', coalesce((
      select jsonb_object_agg(forma, total) from (
        select forma, sum(valor) as total from public.licenca_pagamentos
        where pago_em >= (v_mes - interval '11 months')::date group by forma) f), '{}'::jsonb)
  );
end;
$$;

create or replace function public.plataforma_pagamentos(p_inicio date, p_fim date)
returns table (pago_em date, oficina text, valor numeric, meses smallint, forma text, observacao text,
               validade_antes date, validade_nova date, registrado_em timestamptz, id uuid, oficina_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  return query
    select g.pago_em, o.nome, g.valor, g.meses, g.forma, g.observacao, g.validade_antes, g.validade_nova, g.created_at, g.id, o.id
    from public.licenca_pagamentos g join public.oficinas o on o.id = g.oficina_id
    where g.pago_em between coalesce(p_inicio, '2000-01-01') and coalesce(p_fim, '2999-12-31')
    order by g.pago_em desc, g.created_at desc
    limit 5000;
end;
$$;

-- ---------------------------------------------------------------------------
-- Recibo da assinatura (o dono da plataforma ou o administrador da própria oficina)
-- ---------------------------------------------------------------------------
create or replace function public.recibo_assinatura(p_pagamento uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', g.id, 'numero', upper(left(replace(g.id::text, '-', ''), 8)),
    'valor', g.valor, 'meses', g.meses, 'pago_em', g.pago_em, 'forma', g.forma, 'observacao', g.observacao,
    'validade_antes', g.validade_antes, 'validade_nova', g.validade_nova,
    'oficina', jsonb_build_object('nome', o.nome, 'cnpj', o.cnpj, 'cidade', o.cidade),
    'emissor', jsonb_build_object('nome', coalesce(c.emissor_nome, 'AutoSyn'), 'documento', c.emissor_documento,
                                  'whatsapp', c.contato_whatsapp)
  )
  from public.licenca_pagamentos g
  join public.oficinas o on o.id = g.oficina_id
  cross join public.plataforma_config c
  where g.id = p_pagamento
    and (public.eh_admin_plataforma()
         or (g.oficina_id = public.oficina_atual() and public.papel_atual() = 'admin'))
$$;

create or replace function public.minhas_faturas()
returns table (id uuid, pago_em date, valor numeric, meses smallint, forma text, validade_nova date)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.pago_em, g.valor, g.meses, g.forma, g.validade_nova
  from public.licenca_pagamentos g
  where g.oficina_id = public.oficina_atual() and public.papel_atual() = 'admin'
  order by g.pago_em desc, g.created_at desc
  limit 24
$$;
revoke execute on function public.recibo_assinatura(uuid), public.minhas_faturas() from public, anon;
grant execute on function public.recibo_assinatura(uuid), public.minhas_faturas() to authenticated;

-- ---------------------------------------------------------------------------
-- Funil do teste grátis
-- ---------------------------------------------------------------------------
create or replace function public.plataforma_funil(p_dias integer default 90)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_desde timestamptz := now() - make_interval(days => least(greatest(coalesce(p_dias, 90), 7), 730));
begin
  perform public.exigir_admin_plataforma();
  return (
    with base as (
      select o.id, o.nome, o.em_teste, o.licenca_ate, o.licenca_estado,
             coalesce(o.acesso_decidido_em, o.created_at) as liberada_em,
             exists (select 1 from public.acessos_diarios d join public.perfis p on p.id = d.usuario_id
                      where d.oficina_id = o.id and p.papel = 'admin') as entrou,
             exists (select 1 from public.atendimentos a where a.oficina_id = o.id) as atendimento,
             exists (select 1 from public.orcamentos x where x.oficina_id = o.id and x.enviado_em is not null) as orcamento,
             exists (select 1 from public.atendimentos a where a.oficina_id = o.id and a.status = 'entregue') as entrega,
             exists (select 1 from public.licenca_pagamentos g where g.oficina_id = o.id and g.valor > 0) as pagante
      from public.oficinas o
      where o.acesso = 'liberada' and coalesce(o.acesso_decidido_em, o.created_at) >= v_desde
    )
    select jsonb_build_object(
      'dias', least(greatest(coalesce(p_dias, 90), 7), 730),
      'etapas', jsonb_build_array(
        jsonb_build_object('chave', 'liberada', 'rotulo', 'Liberadas', 'total', count(*)),
        jsonb_build_object('chave', 'entrou', 'rotulo', 'Entraram no app', 'total', count(*) filter (where entrou or atendimento)),
        jsonb_build_object('chave', 'atendimento', 'rotulo', 'Abriram 1º atendimento', 'total', count(*) filter (where atendimento)),
        jsonb_build_object('chave', 'orcamento', 'rotulo', 'Enviaram 1º orçamento', 'total', count(*) filter (where orcamento)),
        jsonb_build_object('chave', 'entrega', 'rotulo', 'Entregaram 1º carro', 'total', count(*) filter (where entrega)),
        jsonb_build_object('chave', 'pagante', 'rotulo', 'Viraram pagantes', 'total', count(*) filter (where pagante))),
      'oficinas', coalesce(jsonb_agg(jsonb_build_object(
          'id', id, 'nome', nome, 'em_teste', em_teste, 'licenca_ate', licenca_ate, 'estado', licenca_estado,
          'liberada_em', liberada_em,
          'etapa', case when pagante then 'pagante' when entrega then 'entrega' when orcamento then 'orcamento'
                        when atendimento then 'atendimento' when entrou then 'entrou' else 'liberada' end)
        order by liberada_em desc), '[]'))
    from base
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Avisos (painel)
-- ---------------------------------------------------------------------------
create or replace function public.plataforma_avisos_lista()
returns table (id uuid, titulo text, texto text, tipo text, plano_id uuid, plano text, so_admins boolean, link text,
               inicio timestamptz, fim timestamptz, ativo boolean, lidos bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  return query
    select a.id, a.titulo, a.texto, a.tipo, a.plano_id, pl.nome, a.so_admins, a.link, a.inicio, a.fim, a.ativo,
           (select count(*) from public.avisos_lidos l where l.aviso_id = a.id)
    from public.plataforma_avisos a left join public.planos pl on pl.id = a.plano_id
    order by a.ativo desc, a.inicio desc
    limit 200;
end;
$$;

create or replace function public.plataforma_salvar_aviso(
  p_id uuid, p_titulo text, p_texto text, p_tipo text, p_plano uuid, p_so_admins boolean, p_link text,
  p_inicio timestamptz, p_fim timestamptz, p_ativo boolean, p_push boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_of uuid;
begin
  perform public.exigir_admin_plataforma();
  if p_fim is not null and p_fim <= coalesce(p_inicio, now()) then
    raise exception 'O fim precisa ser depois do início';
  end if;
  if p_id is null then
    insert into public.plataforma_avisos (titulo, texto, tipo, plano_id, so_admins, link, inicio, fim, ativo, criado_por)
    values (trim(p_titulo), trim(p_texto), coalesce(p_tipo, 'novidade'), p_plano, coalesce(p_so_admins, false),
            nullif(trim(coalesce(p_link, '')), ''), coalesce(p_inicio, now()), p_fim, coalesce(p_ativo, true), auth.uid())
    returning id into v_id;
  else
    update public.plataforma_avisos
       set titulo = trim(p_titulo), texto = trim(p_texto), tipo = coalesce(p_tipo, 'novidade'), plano_id = p_plano,
           so_admins = coalesce(p_so_admins, false), link = nullif(trim(coalesce(p_link, '')), ''),
           inicio = coalesce(p_inicio, inicio), fim = p_fim, ativo = coalesce(p_ativo, true)
     where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Aviso não encontrado';
    end if;
  end if;
  -- Aviso no celular (opcional) para os administradores das oficinas que vão ver o aviso.
  if coalesce(p_push, false) and coalesce(p_ativo, true) and coalesce(p_inicio, now()) <= now() then
    for v_of in
      select o.id from public.oficinas o
      where o.acesso = 'liberada' and o.licenca_estado <> 'bloqueada' and (p_plano is null or o.plano_id = p_plano)
    loop
      perform public.push_avisar(v_of, case when coalesce(p_so_admins, false) then '{admin}'::public.papel_usuario[]
                                            else '{admin,atendente,mecanico}'::public.papel_usuario[] end,
                                 null, trim(p_titulo), left(trim(p_texto), 160), coalesce(nullif(trim(coalesce(p_link, '')), ''), '/'),
                                 'aviso-' || v_id);
    end loop;
  end if;
  return v_id;
end;
$$;

create or replace function public.plataforma_excluir_aviso(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  delete from public.plataforma_avisos where id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Administradores da plataforma
-- ---------------------------------------------------------------------------
create or replace function public.plataforma_admins_lista()
returns table (email text, desde timestamptz, conta_criada boolean, confirmado boolean, ultimo_login timestamptz, sou_eu boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  return query
    select a.email, a.created_at, u.id is not null, u.email_confirmed_at is not null, u.last_sign_in_at, u.id = auth.uid()
    from public.plataforma_admins a left join auth.users u on lower(u.email) = a.email
    order by a.created_at;
end;
$$;

create or replace function public.plataforma_adicionar_admin(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  perform public.exigir_admin_plataforma();
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'E-mail inválido';
  end if;
  insert into public.plataforma_admins (email) values (v_email) on conflict do nothing;
end;
$$;

create or replace function public.plataforma_remover_admin(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  perform public.exigir_admin_plataforma();
  if v_email = (select lower(email) from auth.users where id = auth.uid()) then
    raise exception 'Você não pode remover a si mesmo';
  end if;
  if (select count(*) from public.plataforma_admins) <= 1 then
    raise exception 'Mantenha pelo menos um administrador';
  end if;
  delete from public.plataforma_admins where email = v_email;
  if not found then
    raise exception 'Administrador não encontrado';
  end if;
  update public.suporte_sessoes s set encerrada_em = now()
    from auth.users u where u.id = s.admin_id and lower(u.email) = v_email and s.encerrada_em is null;
end;
$$;

-- ---------------------------------------------------------------------------
-- LGPD: exportar todos os dados de uma oficina e encerrar (apagar) a oficina
-- ---------------------------------------------------------------------------
create or replace function public.plataforma_exportar_oficina(p_oficina uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text;
  v_dados jsonb;
  v_res jsonb;
  v_nome text;
begin
  perform public.exigir_admin_plataforma();
  select nome into v_nome from public.oficinas where id = p_oficina;
  if v_nome is null then
    raise exception 'Oficina não encontrada';
  end if;
  v_res := jsonb_build_object(
    'exportado_em', now(),
    'oficina', (select to_jsonb(o) from public.oficinas o where o.id = p_oficina));
  for t in
    select c.table_name from information_schema.columns c
    join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name
    where c.table_schema = 'public' and c.column_name = 'oficina_id' and tb.table_type = 'BASE TABLE'
      and c.table_name not in ('acessos_diarios', 'suporte_sessoes', 'plataforma_auditoria')
    order by c.table_name
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x where x.oficina_id = $1', t)
      into v_dados using p_oficina;
    v_res := v_res || jsonb_build_object(t, v_dados);
  end loop;
  insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor)
  values (p_oficina, 'exportacao', 'Dados exportados pela plataforma', auth.uid());
  return v_res;
end;
$$;

-- Apaga a oficina e tudo dela. Os arquivos do storage são apagados antes pelo servidor.
-- Devolve as contas da equipe para o servidor apagar o login delas.
create or replace function public.plataforma_encerrar_oficina(p_oficina uuid, p_confirmacao text)
returns table (usuario_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text;
  v_usuarios uuid[];
begin
  perform public.exigir_admin_plataforma();
  select nome into v_nome from public.oficinas where id = p_oficina for update;
  if v_nome is null then
    raise exception 'Oficina não encontrada';
  end if;
  if lower(trim(coalesce(p_confirmacao, ''))) <> lower(trim(v_nome)) then
    raise exception 'Digite o nome da oficina exatamente como aparece para confirmar';
  end if;
  select coalesce(array_agg(p.id), '{}') into v_usuarios
    from public.perfis p
   where p.oficina_id = p_oficina
     and not exists (select 1 from auth.users u join public.plataforma_admins a on a.email = lower(u.email) where u.id = p.id);
  perform public.auditar('encerramento', 'Encerrou a oficina ' || v_nome || ' e apagou todos os dados', p_oficina);
  delete from public.oficinas where id = p_oficina;
  return query select unnest(v_usuarios);
end;
$$;

-- ---------------------------------------------------------------------------
-- Planos públicos (página de preços) e regras
-- ---------------------------------------------------------------------------
alter table public.planos
  add column publico boolean not null default true,
  add column destaque boolean not null default false,
  add column ordem smallint not null default 0;

create or replace function public.planos_publicos()
returns table (id uuid, nome text, descricao text, preco_mensal numeric, max_usuarios smallint,
               max_atendimentos_mes integer, max_armazenamento_mb integer, modulos text[], destaque boolean,
               dias_teste smallint, desconto_anual_pct numeric, desconto_semestral_pct numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select pl.id, pl.nome, pl.descricao, pl.preco_mensal, pl.max_usuarios, pl.max_atendimentos_mes,
         pl.max_armazenamento_mb, pl.modulos, pl.destaque, c.dias_teste, c.desconto_anual_pct, c.desconto_semestral_pct
  from public.planos pl cross join public.plataforma_config c
  where pl.ativo and pl.publico
  order by pl.ordem, pl.preco_mensal, pl.nome
$$;
grant execute on function public.planos_publicos() to anon, authenticated;

drop function public.plataforma_planos();
create or replace function public.plataforma_planos()
returns table (id uuid, nome text, descricao text, preco_mensal numeric, max_usuarios smallint,
               max_atendimentos_mes integer, max_armazenamento_mb integer, modulos text[], ativo boolean,
               padrao boolean, oficinas bigint, publico boolean, destaque boolean, ordem smallint)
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
           (select count(*) from public.oficinas o where o.plano_id = pl.id and o.acesso = 'liberada'),
           pl.publico, pl.destaque, pl.ordem
    from public.planos pl
    order by pl.ativo desc, pl.ordem, pl.preco_mensal, pl.nome;
end;
$$;

create or replace function public.plataforma_plano_vitrine(p_id uuid, p_publico boolean, p_destaque boolean, p_ordem smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  if coalesce(p_destaque, false) then
    update public.planos set destaque = false where destaque and id <> p_id;
  end if;
  update public.planos set publico = coalesce(p_publico, true), destaque = coalesce(p_destaque, false), ordem = coalesce(p_ordem, 0)
   where id = p_id;
  if not found then
    raise exception 'Plano não encontrado';
  end if;
end;
$$;

create or replace function public.plataforma_salvar_cobranca_config(
  p_trimestral numeric, p_semestral numeric, p_anual numeric, p_chave_pix text, p_emissor_nome text,
  p_emissor_documento text, p_indicacao_meses smallint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  update public.plataforma_config
     set desconto_trimestral_pct = coalesce(p_trimestral, 0), desconto_semestral_pct = coalesce(p_semestral, 0),
         desconto_anual_pct = coalesce(p_anual, 0), chave_pix = nullif(trim(coalesce(p_chave_pix, '')), ''),
         emissor_nome = nullif(trim(coalesce(p_emissor_nome, '')), ''),
         emissor_documento = nullif(trim(coalesce(p_emissor_documento, '')), ''),
         indicacao_meses = coalesce(p_indicacao_meses, 1), updated_at = now();
end;
$$;

-- Limpeza do histórico de uso (mantém 1 ano) junto da rotina de hora em hora.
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
  delete from public.acessos_diarios where dia < public.hoje_brasil() - 400;
  update public.suporte_sessoes set encerrada_em = expira_em where encerrada_em is null and expira_em < now();
  return n;
end;
$$;
revoke execute on function public.atualizar_licencas() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Permissões das funções do painel
-- ---------------------------------------------------------------------------
revoke execute on function
  public.plataforma_oficinas(), public.plataforma_resumo(), public.plataforma_oficina(uuid),
  public.plataforma_salvar_preco(uuid, numeric, numeric, date, text, smallint), public.plataforma_cupons(),
  public.plataforma_salvar_cupom(uuid, text, text, numeric, smallint, date, integer, boolean),
  public.plataforma_aplicar_cupom(uuid, text), public.plataforma_cobrancas(), public.plataforma_marcar_cobrado(uuid),
  public.plataforma_registrar_pagamento(uuid, numeric, smallint, date, text, text), public.plataforma_financeiro(),
  public.plataforma_pagamentos(date, date), public.plataforma_funil(integer), public.plataforma_avisos_lista(),
  public.plataforma_salvar_aviso(uuid, text, text, text, uuid, boolean, text, timestamptz, timestamptz, boolean, boolean),
  public.plataforma_excluir_aviso(uuid), public.plataforma_admins_lista(), public.plataforma_adicionar_admin(text),
  public.plataforma_remover_admin(text), public.plataforma_exportar_oficina(uuid),
  public.plataforma_encerrar_oficina(uuid, text), public.plataforma_planos(),
  public.plataforma_plano_vitrine(uuid, boolean, boolean, smallint),
  public.plataforma_salvar_cobranca_config(numeric, numeric, numeric, text, text, text, smallint),
  public.plataforma_auditoria_lista(integer)
  from public, anon;
grant execute on function
  public.plataforma_oficinas(), public.plataforma_resumo(), public.plataforma_oficina(uuid),
  public.plataforma_salvar_preco(uuid, numeric, numeric, date, text, smallint), public.plataforma_cupons(),
  public.plataforma_salvar_cupom(uuid, text, text, numeric, smallint, date, integer, boolean),
  public.plataforma_aplicar_cupom(uuid, text), public.plataforma_cobrancas(), public.plataforma_marcar_cobrado(uuid),
  public.plataforma_registrar_pagamento(uuid, numeric, smallint, date, text, text), public.plataforma_financeiro(),
  public.plataforma_pagamentos(date, date), public.plataforma_funil(integer), public.plataforma_avisos_lista(),
  public.plataforma_salvar_aviso(uuid, text, text, text, uuid, boolean, text, timestamptz, timestamptz, boolean, boolean),
  public.plataforma_excluir_aviso(uuid), public.plataforma_admins_lista(), public.plataforma_adicionar_admin(text),
  public.plataforma_remover_admin(text), public.plataforma_exportar_oficina(uuid),
  public.plataforma_encerrar_oficina(uuid, text), public.plataforma_planos(),
  public.plataforma_plano_vitrine(uuid, boolean, boolean, smallint),
  public.plataforma_salvar_cobranca_config(numeric, numeric, numeric, text, text, text, smallint),
  public.plataforma_auditoria_lista(integer)
  to authenticated;
revoke execute on function public.eh_chamada_plataforma() from public, anon;
grant execute on function public.eh_chamada_plataforma() to authenticated;
