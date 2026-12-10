-- Agenda online (parte 2 de 2).
--
-- O cliente abre o link da oficina (/agendar/<link>), escolhe o tipo de atendimento, o dia e um
-- horário livre e deixa nome, WhatsApp e placa. O pedido entra na agenda como "solicitado" e só
-- vale depois que a oficina aceita.
--
-- Regras garantidas pelo banco (e não só pela tela):
--   * só aparecem e só são aceitos horários dentro do expediente configurado, com vaga livre,
--     respeitando a antecedência mínima e o prazo máximo;
--   * o mesmo WhatsApp ou a mesma placa não pede outro horário num dia em que já tem
--     marcação ou pedido em aberto na oficina;
--   * limite de pedidos em aberto por WhatsApp e por oficina (contra abuso do link público);
--   * pedidos simultâneos da mesma oficina são processados um de cada vez (trava por oficina),
--     para duas pessoas não ficarem com a última vaga.

-- ---------------------------------------------------------------------------
-- Ajustes da oficina
-- ---------------------------------------------------------------------------
alter table public.oficinas
  add column agenda_online             boolean  not null default false,
  add column agenda_link               text     unique
    check (agenda_link is null or agenda_link ~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$'),
  add column agenda_dias               smallint[] not null default '{1,2,3,4,5}'
    check (agenda_dias <@ '{0,1,2,3,4,5,6}'::smallint[] and cardinality(agenda_dias) between 1 and 7),
  add column agenda_abre               time     not null default '08:00',
  add column agenda_fecha              time     not null default '17:00',
  add column agenda_sabado_fecha       time,
  add column agenda_pausa_inicio       time,
  add column agenda_pausa_fim          time,
  add column agenda_intervalo_min      smallint not null default 60 check (agenda_intervalo_min between 15 and 240),
  add column agenda_vagas              smallint not null default 1 check (agenda_vagas between 1 and 20),
  add column agenda_antecedencia_horas smallint not null default 2 check (agenda_antecedencia_horas between 0 and 168),
  add column agenda_janela_dias        smallint not null default 30 check (agenda_janela_dias between 1 and 90),
  add column agenda_tipos              text[]   not null default '{"Avaliação / orçamento","Revisão","Vistoria"}'
    check (cardinality(agenda_tipos) between 1 and 8),
  add column agenda_aviso              text     check (agenda_aviso is null or length(agenda_aviso) <= 300);

alter table public.oficinas
  add constraint oficinas_agenda_expediente check (agenda_abre < agenda_fecha and (agenda_sabado_fecha is null or agenda_abre < agenda_sabado_fecha)),
  add constraint oficinas_agenda_pausa check (
    (agenda_pausa_inicio is null) = (agenda_pausa_fim is null)
    and (agenda_pausa_inicio is null or agenda_pausa_inicio < agenda_pausa_fim)
  ),
  add constraint oficinas_agenda_link_obrigatorio check (not agenda_online or agenda_link is not null);

-- Cada tipo: texto de 1 a 60 caracteres (array_to_string não serve num check com elementos vazios).
create or replace function public.tipos_agenda_validos(p_tipos text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(length(trim(t)) between 1 and 60), false) from unnest(p_tipos) t
$$;
alter table public.oficinas add constraint oficinas_agenda_tipos check (public.tipos_agenda_validos(agenda_tipos));

comment on column public.oficinas.agenda_online is 'Aceita pedidos de horário pelo link público /agendar/<agenda_link>.';
comment on column public.oficinas.agenda_dias is 'Dias da semana atendidos (0 = domingo … 6 = sábado).';
comment on column public.oficinas.agenda_vagas is 'Quantos carros podem ser marcados no mesmo horário.';

-- ---------------------------------------------------------------------------
-- Agendamentos: de onde veio o pedido, aceite do aviso de privacidade e motivo da recusa
-- ---------------------------------------------------------------------------
alter table public.agendamentos
  add column origem          text not null default 'equipe' check (origem in ('equipe', 'online')),
  add column consentimento_em timestamptz,
  add column motivo_recusa   text check (motivo_recusa is null or length(motivo_recusa) <= 300);

create index agendamentos_pedidos_idx on public.agendamentos (oficina_id, inicio) where status = 'solicitado';

-- ---------------------------------------------------------------------------
-- Horários de um dia com o número de vagas livres (uso interno)
-- ---------------------------------------------------------------------------
create or replace function public.vagas_agenda(p_oficina uuid, p_dia date)
returns table (inicio timestamptz, livres integer)
language sql
stable
security definer
set search_path = ''
as $$
  with o as (
    select * from public.oficinas where id = p_oficina
  ),
  horarios as (
    select (t at time zone 'America/Sao_Paulo') as inicio, o.agenda_intervalo_min as passo, o.agenda_vagas as vagas
      from o,
           generate_series(
             p_dia + o.agenda_abre,
             p_dia + case when extract(isodow from p_dia) = 6 and o.agenda_sabado_fecha is not null
                          then o.agenda_sabado_fecha else o.agenda_fecha end
                   - make_interval(mins => o.agenda_intervalo_min),
             make_interval(mins => o.agenda_intervalo_min)
           ) t
     where extract(dow from p_dia)::smallint = any (o.agenda_dias)
       -- fora da pausa do almoço
       and (o.agenda_pausa_inicio is null
            or not (t::time < o.agenda_pausa_fim and (t + make_interval(mins => o.agenda_intervalo_min))::time > o.agenda_pausa_inicio))
       -- com a antecedência mínima
       and (t at time zone 'America/Sao_Paulo') >= now() + make_interval(hours => o.agenda_antecedencia_horas)
  )
  select h.inicio,
         (h.vagas - (
           select count(*)
             from public.agendamentos a
            where a.oficina_id = p_oficina
              and a.status not in ('cancelado', 'faltou')
              and a.inicio < h.inicio + make_interval(mins => h.passo)
              and a.inicio + make_interval(mins => a.duracao_min) > h.inicio
         ))::integer
    from horarios h
   order by h.inicio
$$;
revoke execute on function public.vagas_agenda(uuid, date) from public, anon, authenticated;

-- Oficina com agenda online ligada e uso liberado pela plataforma.
create or replace function public.oficina_da_agenda(p_link text)
returns public.oficinas
language sql
stable
security definer
set search_path = ''
as $$
  select o.* from public.oficinas o
   where o.agenda_link = lower(trim(p_link)) and o.agenda_online and o.acesso = 'liberada'
$$;
revoke execute on function public.oficina_da_agenda(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Página pública: dados da oficina, tipos de atendimento e dias com vaga
-- ---------------------------------------------------------------------------
create or replace function public.agenda_publica(p_link text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  o public.oficinas;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_dias jsonb := '[]'::jsonb;
  v_dia date;
  v_livres integer;
begin
  o := public.oficina_da_agenda(p_link);
  if o.id is null then
    return null;
  end if;
  for v_dia in select generate_series(v_hoje, v_hoje + o.agenda_janela_dias, interval '1 day')::date loop
    if extract(dow from v_dia)::smallint = any (o.agenda_dias) then
      select count(*) into v_livres from public.vagas_agenda(o.id, v_dia) where livres > 0;
      v_dias := v_dias || jsonb_build_object('dia', v_dia, 'livres', v_livres);
    end if;
  end loop;
  return jsonb_build_object(
    'oficina', jsonb_build_object('id', o.id, 'nome', o.nome, 'logo', o.logo, 'cor', o.cor_marca, 'telefone', o.telefone,
                                  'endereco', o.endereco, 'retencao_midia_meses', o.retencao_midia_meses),
    'tipos', to_jsonb(o.agenda_tipos),
    'aviso', o.agenda_aviso,
    'duracao_min', o.agenda_intervalo_min,
    'dias', v_dias
  );
end;
$$;

create or replace function public.horarios_livres_agenda(p_link text, p_dia date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  o public.oficinas;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  o := public.oficina_da_agenda(p_link);
  if o.id is null or p_dia is null or p_dia < v_hoje or p_dia > v_hoje + o.agenda_janela_dias then
    return '[]'::jsonb;
  end if;
  return coalesce((select jsonb_agg(v.inicio order by v.inicio) from public.vagas_agenda(o.id, p_dia) v where v.livres > 0), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Pedido do cliente. Devolve {estado: ok | ocupado | repetido | muitos, token?}.
-- Dados inválidos geram erro (a tela já valida antes).
-- ---------------------------------------------------------------------------
create or replace function public.solicitar_agendamento(
  p_link        text,
  p_inicio      timestamptz,
  p_tipo        text,
  p_nome        text,
  p_telefone    text,
  p_placa       text,
  p_veiculo     text default null,
  p_observacoes text default null,
  p_aceite      boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  o public.oficinas;
  v_tel   text := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g');
  v_placa text := upper(regexp_replace(coalesce(p_placa, ''), '[^A-Za-z0-9]', '', 'g'));
  v_nome  text := trim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
  v_tipo  text := trim(coalesce(p_tipo, ''));
  v_dia   date;
  v_hoje  date := (now() at time zone 'America/Sao_Paulo')::date;
  v_token uuid;
begin
  o := public.oficina_da_agenda(p_link);
  if o.id is null then
    raise exception 'Esta oficina não está recebendo pedidos pela internet.' using errcode = 'P0002';
  end if;
  if not coalesce(p_aceite, false) then
    raise exception 'É preciso concordar com o aviso de privacidade.' using errcode = 'P0001';
  end if;
  if length(v_nome) not between 2 and 120 then
    raise exception 'Informe o seu nome.' using errcode = 'P0001';
  end if;
  if v_tel !~ '^[0-9]{10,13}$' then
    raise exception 'Informe o WhatsApp com DDD.' using errcode = 'P0001';
  end if;
  if v_placa !~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$' then
    raise exception 'Placa inválida.' using errcode = 'P0001';
  end if;
  if not (v_tipo = any (o.agenda_tipos)) then
    raise exception 'Escolha o tipo de atendimento.' using errcode = 'P0001';
  end if;
  if p_veiculo is not null and length(p_veiculo) > 120 or p_observacoes is not null and length(p_observacoes) > 500 then
    raise exception 'Texto muito longo.' using errcode = 'P0001';
  end if;
  if p_inicio is null then
    raise exception 'Escolha o horário.' using errcode = 'P0001';
  end if;
  v_dia := (p_inicio at time zone 'America/Sao_Paulo')::date;

  -- Um pedido por vez nesta oficina: as verificações abaixo e a gravação não se cruzam.
  perform pg_advisory_xact_lock(hashtextextended('agenda:' || o.id::text, 0));

  if (select count(*) from public.agendamentos
       where oficina_id = o.id and status = 'solicitado' and telefone = v_tel and inicio >= now()) >= 3
     or (select count(*) from public.agendamentos
          where oficina_id = o.id and status = 'solicitado' and inicio >= now()) >= 60 then
    return jsonb_build_object('estado', 'muitos');
  end if;

  -- Mesmo cliente (WhatsApp) ou mesmo carro (placa) já com horário ou pedido neste dia.
  if exists (
    select 1
      from public.agendamentos a
      left join public.veiculos v on v.id = a.veiculo_id
      left join public.clientes c on c.id = a.cliente_id
     where a.oficina_id = o.id
       and a.status not in ('cancelado', 'faltou')
       and (a.inicio at time zone 'America/Sao_Paulo')::date = v_dia
       and (a.telefone = v_tel or c.telefone = v_tel or a.placa = v_placa or v.placa = v_placa)
  ) then
    return jsonb_build_object('estado', 'repetido', 'dia', v_dia);
  end if;

  if v_dia > v_hoje + o.agenda_janela_dias
     or not exists (select 1 from public.vagas_agenda(o.id, v_dia) v where v.inicio = p_inicio and v.livres > 0) then
    return jsonb_build_object('estado', 'ocupado');
  end if;

  insert into public.agendamentos (
    oficina_id, nome, telefone, placa, veiculo_descricao, servico, observacoes, inicio, duracao_min,
    status, origem, consentimento_em, criado_por
  ) values (
    o.id, v_nome, v_tel, v_placa, nullif(trim(coalesce(p_veiculo, '')), ''), v_tipo,
    nullif(trim(coalesce(p_observacoes, '')), ''), p_inicio, o.agenda_intervalo_min,
    'solicitado', 'online', now(), null
  )
  returning token_publico into v_token;

  return jsonb_build_object('estado', 'ok', 'token', v_token);
end;
$$;

revoke execute on function public.agenda_publica(text), public.horarios_livres_agenda(text, date),
  public.solicitar_agendamento(text, timestamptz, text, text, text, text, text, text, boolean) from public;
grant execute on function public.agenda_publica(text), public.horarios_livres_agenda(text, date),
  public.solicitar_agendamento(text, timestamptz, text, text, text, text, text, text, boolean) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Link do agendamento (/ag/<token>): mostra se foi pedido pela internet e o motivo da recusa;
-- enquanto é pedido, o cliente só pode desistir (quem confirma é a oficina).
-- ---------------------------------------------------------------------------
create or replace function public.agendamento_publico(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'oficina', jsonb_build_object('nome', o.nome, 'telefone', o.telefone, 'endereco', o.endereco, 'logo', o.logo, 'cor', o.cor_marca,
                                  'agenda', case when o.agenda_online and o.acesso = 'liberada' then o.agenda_link end),
    'agendamento', jsonb_build_object(
      'nome', split_part(a.nome, ' ', 1), 'servico', a.servico, 'inicio', a.inicio, 'duracao_min', a.duracao_min,
      'status', a.status, 'placa', coalesce(v.placa, a.placa),
      'veiculo', coalesce(nullif(concat_ws(' ', v.marca, v.modelo), ''), a.veiculo_descricao),
      'origem', a.origem, 'motivo', a.motivo_recusa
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
  if v.status not in ('solicitado', 'agendado', 'confirmado') then
    raise exception 'Este agendamento não pode mais ser alterado.' using errcode = 'P0001';
  end if;
  if v.status = 'solicitado' and p_confirmar then
    raise exception 'Aguarde: a oficina ainda vai confirmar o seu pedido.' using errcode = 'P0001';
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

-- ---------------------------------------------------------------------------
-- De madrugada: além das faltas, pedidos que a oficina não respondeu antes do horário são
-- encerrados, para não ficarem ocupando vaga nem a lista de pedidos.
-- ---------------------------------------------------------------------------
create or replace function public.marcar_faltas_agenda(p_oficina uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje timestamptz := (date_trunc('day', now() at time zone 'America/Sao_Paulo')) at time zone 'America/Sao_Paulo';
  v_total integer;
  v_pedidos integer;
begin
  update public.agendamentos
     set status = 'faltou'
   where status in ('agendado', 'confirmado')
     and atendimento_id is null
     and inicio < v_hoje
     and (p_oficina is null or oficina_id = p_oficina);
  get diagnostics v_total = row_count;

  update public.agendamentos
     set status = 'cancelado', motivo_recusa = coalesce(motivo_recusa, 'O pedido não foi respondido a tempo.')
   where status = 'solicitado'
     and inicio < now()
     and (p_oficina is null or oficina_id = p_oficina);
  get diagnostics v_pedidos = row_count;
  return v_total + v_pedidos;
end;
$$;
revoke execute on function public.marcar_faltas_agenda(uuid) from public, anon, authenticated;
