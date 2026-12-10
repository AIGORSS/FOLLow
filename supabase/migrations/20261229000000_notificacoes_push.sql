-- AutoSyn · Notificações no celular e no computador (Web Push)
-- Cada aparelho que ativa os avisos vira uma "inscrição" do usuário. Quando algo importante acontece
-- (cliente respondeu o orçamento, pedido de horário pela internet, carro liberado para o mecânico...),
-- um gatilho põe o aviso na fila de cada pessoa que deve recebê-lo. O servidor do app (com a chave
-- secreta) lê a fila e entrega aos aparelhos. Funciona no navegador e no app instalado na tela inicial
-- (no iPhone, só no app instalado).

-- ---------------------------------------------------------------------------
-- Aparelhos inscritos
-- ---------------------------------------------------------------------------
create table public.push_inscricoes (
  id          uuid primary key default gen_random_uuid(),
  usuario_id  uuid not null references auth.users (id) on delete cascade,
  endpoint    text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh      text not null check (length(p256dh) between 20 and 200),
  auth        text not null check (length(auth) between 8 and 100),
  agente      text check (agente is null or length(agente) <= 300),
  created_at  timestamptz not null default now(),
  usado_em    timestamptz
);
create index push_inscricoes_usuario_idx on public.push_inscricoes (usuario_id);
alter table public.push_inscricoes enable row level security;
-- Só pelas funções abaixo (o app) e pelo servidor (chave secreta).
revoke all on public.push_inscricoes from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Fila de avisos a entregar
-- ---------------------------------------------------------------------------
create table public.push_fila (
  id            uuid primary key default gen_random_uuid(),
  usuario_id    uuid not null references auth.users (id) on delete cascade,
  titulo        text not null check (length(titulo) between 1 and 120),
  corpo         text not null default '' check (length(corpo) <= 300),
  url           text not null default '/' check (url ~ '^/' and length(url) <= 300),
  tag           text check (tag is null or length(tag) <= 100),
  created_at    timestamptz not null default now(),
  enviado_em    timestamptz,
  reservado_ate timestamptz,
  tentativas    smallint not null default 0
);
create index push_fila_pendentes_idx on public.push_fila (created_at) where enviado_em is null;
alter table public.push_fila enable row level security;
revoke all on public.push_fila from public, anon, authenticated;

grant select, insert, update, delete on public.push_inscricoes, public.push_fila to service_role;

-- ---------------------------------------------------------------------------
-- O aparelho do usuário logado: ativar, desativar, conferir
-- ---------------------------------------------------------------------------
create or replace function public.registrar_push(p_endpoint text, p_p256dh text, p_auth text, p_agente text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Não autenticado';
  end if;
  if (select count(*) from public.push_inscricoes where usuario_id = v_uid and endpoint <> p_endpoint) >= 10 then
    -- Limite de aparelhos por pessoa: sai o mais antigo.
    delete from public.push_inscricoes
     where id = (select id from public.push_inscricoes where usuario_id = v_uid order by coalesce(usado_em, created_at) limit 1);
  end if;
  -- O mesmo aparelho pode trocar de usuário (sair e entrar com outra conta): fica com o último.
  insert into public.push_inscricoes (usuario_id, endpoint, p256dh, auth, agente)
  values (v_uid, p_endpoint, p_p256dh, p_auth, left(nullif(trim(coalesce(p_agente, '')), ''), 300))
  on conflict (endpoint) do update
    set usuario_id = excluded.usuario_id, p256dh = excluded.p256dh, auth = excluded.auth,
        agente = excluded.agente, created_at = now();
end;
$$;

create or replace function public.remover_push(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_inscricoes where endpoint = p_endpoint and usuario_id = auth.uid();
$$;

create or replace function public.push_ativo(p_endpoint text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.push_inscricoes where endpoint = p_endpoint and usuario_id = auth.uid());
$$;

revoke execute on function public.registrar_push(text, text, text, text), public.remover_push(text), public.push_ativo(text) from public, anon;
grant execute on function public.registrar_push(text, text, text, text), public.remover_push(text), public.push_ativo(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Pôr na fila: quem recebe é a equipe da oficina com os papéis indicados e/ou as pessoas indicadas.
-- Quem fez a ação não recebe aviso dela; só entra na fila quem tem algum aparelho inscrito.
-- ---------------------------------------------------------------------------
create or replace function public.push_avisar(
  p_oficina uuid, p_papeis public.papel_usuario[], p_usuarios uuid[],
  p_titulo text, p_corpo text, p_url text, p_tag text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.push_fila (usuario_id, titulo, corpo, url, tag)
  select d.uid, left(p_titulo, 120), left(coalesce(p_corpo, ''), 300), coalesce(p_url, '/'), left(p_tag, 100)
  from (
    select p.id as uid from public.perfis p
     where p_oficina is not null and p.oficina_id = p_oficina and p.ativo and p.papel = any (coalesce(p_papeis, '{}'))
    union
    select u from unnest(coalesce(p_usuarios, '{}')) u where u is not null
  ) d
  where d.uid is distinct from auth.uid()
    and exists (select 1 from public.push_inscricoes i where i.usuario_id = d.uid);
$$;
revoke execute on function public.push_avisar(uuid, public.papel_usuario[], uuid[], text, text, text, text) from public, anon, authenticated;

-- Texto curto do carro: "ABC1D23 · nº 12".
create or replace function public.push_carro(p_atendimento uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(v.placa, 'Carro') || ' · nº ' || a.numero
  from public.atendimentos a left join public.veiculos v on v.id = a.veiculo_id
  where a.id = p_atendimento;
$$;
revoke execute on function public.push_carro(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Gatilhos dos eventos
-- ---------------------------------------------------------------------------

-- Cliente respondeu o orçamento → balcão e dono.
create or replace function public.push_orcamento_respondido()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'enviado' and new.status in ('aprovado', 'aprovado_parcial', 'recusado') then
    perform public.push_avisar(
      new.oficina_id, '{admin,atendente}', null,
      case new.status when 'aprovado' then 'Orçamento aprovado ✓'
                      when 'aprovado_parcial' then 'Orçamento aprovado em parte'
                      else 'Orçamento recusado' end,
      public.push_carro(new.atendimento_id) || coalesce(' · ' || new.resposta_nome, ''),
      '/atendimentos/' || new.atendimento_id, 'orcamento-' || new.id);
  end if;
  return null;
end;
$$;
create trigger orcamentos_push after update of status on public.orcamentos
  for each row execute function public.push_orcamento_respondido();

-- Pedido de horário pela internet; cliente confirmou ou cancelou pelo link → balcão e dono.
create or replace function public.push_agendamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quando text := to_char(new.inicio at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI');
begin
  if tg_op = 'INSERT' then
    if new.origem = 'online' and new.status = 'solicitado' then
      perform public.push_avisar(new.oficina_id, '{admin,atendente}', null,
        'Pedido de horário pela internet', new.nome || ' · ' || v_quando || ' · ' || new.servico, '/agenda', 'agenda-' || new.id);
    end if;
  elsif new.status is distinct from old.status and auth.uid() is null and new.inicio > now() then
    -- Sem usuário logado = resposta do cliente pelo link (a rotina que cancela pedidos vencidos
    -- também roda sem usuário, mas só mexe em horários que já passaram).
    if new.status = 'confirmado' then
      perform public.push_avisar(new.oficina_id, '{admin,atendente}', null,
        'Cliente confirmou o horário', new.nome || ' · ' || v_quando, '/agenda', 'agenda-' || new.id);
    elsif new.status = 'cancelado' then
      perform public.push_avisar(new.oficina_id, '{admin,atendente}', null,
        'Cliente cancelou o horário', new.nome || ' · ' || v_quando, '/agenda', 'agenda-' || new.id);
    end if;
  end if;
  return null;
end;
$$;
create trigger agendamentos_push after insert or update of status on public.agendamentos
  for each row execute function public.push_agendamento();

-- Carro passou para um mecânico, ou foi liberado para o serviço → o mecânico.
create or replace function public.push_atendimento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.mecanico_id is null then
    return null;
  end if;
  if tg_op = 'INSERT' or new.mecanico_id is distinct from old.mecanico_id then
    perform public.push_avisar(null, null, array[new.mecanico_id],
      'Novo carro para você', public.push_carro(new.id), '/minhas', 'carro-' || new.id);
  elsif new.status = 'em_execucao' and old.status is distinct from 'em_execucao' then
    perform public.push_avisar(null, null, array[new.mecanico_id],
      'Carro liberado para o serviço', public.push_carro(new.id), '/minhas', 'carro-' || new.id);
  end if;
  return null;
end;
$$;
create trigger atendimentos_push after insert or update of mecanico_id, status on public.atendimentos
  for each row execute function public.push_atendimento();

-- Comentário na OS: do mecânico → balcão e dono; da equipe → o mecânico do carro.
create or replace function public.push_comentario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mecanico uuid;
  v_autor text;
  v_papel public.papel_usuario;
begin
  if new.tipo <> 'comentario' then
    return null;
  end if;
  select mecanico_id into v_mecanico from public.atendimentos where id = new.atendimento_id;
  select nome, papel into v_autor, v_papel from public.perfis where id = new.autor_id;
  if v_papel = 'mecanico' then
    perform public.push_avisar(new.oficina_id, '{admin,atendente}', null,
      coalesce(v_autor, 'Mecânico') || ' · ' || public.push_carro(new.atendimento_id), left(new.texto, 300),
      '/atendimentos/' || new.atendimento_id, 'comentario-' || new.atendimento_id);
  elsif v_mecanico is not null and v_mecanico is distinct from new.autor_id then
    perform public.push_avisar(null, null, array[v_mecanico],
      coalesce(v_autor, 'Balcão') || ' · ' || public.push_carro(new.atendimento_id), left(new.texto, 300),
      '/minhas', 'comentario-' || new.atendimento_id);
  end if;
  return null;
end;
$$;
create trigger eventos_atendimento_push after insert on public.eventos_atendimento
  for each row execute function public.push_comentario();

-- Oficina nova pediu acesso → quem administra a plataforma. Acesso liberado → o dono da oficina.
create or replace function public.push_oficina()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.acesso = 'em_analise' then
      perform public.push_avisar(null, null,
        array(select u.id from auth.users u join public.plataforma_admins a on a.email = lower(u.email)
               where u.email_confirmed_at is not null),
        'Nova oficina pediu acesso', new.nome || coalesce(' · ' || new.cidade, ''), '/plataforma', 'acesso-' || new.id);
    end if;
  elsif new.acesso = 'liberada' and old.acesso is distinct from 'liberada' then
    perform public.push_avisar(new.id, '{admin}', null,
      'Acesso liberado ✓', 'A ' || new.nome || ' já pode usar o AutoSyn.', '/', 'acesso-' || new.id);
  end if;
  return null;
end;
$$;
create trigger oficinas_push after insert or update of acesso on public.oficinas
  for each row execute function public.push_oficina();

revoke execute on function public.push_orcamento_respondido(), public.push_agendamento(), public.push_atendimento(),
  public.push_comentario(), public.push_oficina() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Entrega (só o servidor, com a chave secreta)
-- ---------------------------------------------------------------------------
-- Reserva até p_limite avisos pendentes por 2 minutos (duas entregas ao mesmo tempo não repetem o aviso)
-- e devolve cada um com os aparelhos do destinatário. Avisos com mais de 1 dia ou 5 tentativas são descartados.
create or replace function public.reservar_push(p_limite int default 50)
returns table (id uuid, titulo text, corpo text, url text, tag text, created_at timestamptz, inscricoes jsonb)
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.push_fila f
   where (f.enviado_em is not null and f.enviado_em < now() - interval '2 days')
      or (f.enviado_em is null and (f.created_at < now() - interval '1 day' or f.tentativas >= 5));
  return query
  with alvo as (
    select f.id from public.push_fila f
     where f.enviado_em is null and (f.reservado_ate is null or f.reservado_ate < now())
     order by f.created_at
     limit greatest(1, least(coalesce(p_limite, 50), 200))
     for update skip locked
  ), reservado as (
    update public.push_fila f set reservado_ate = now() + interval '2 minutes', tentativas = f.tentativas + 1
      from alvo where f.id = alvo.id
    returning f.*
  )
  select r.id, r.titulo, r.corpo, r.url, r.tag, r.created_at,
         coalesce((select jsonb_agg(jsonb_build_object('endpoint', i.endpoint, 'p256dh', i.p256dh, 'auth', i.auth))
                     from public.push_inscricoes i where i.usuario_id = r.usuario_id), '[]'::jsonb)
    from reservado r;
end;
$$;

-- Marca como entregues e apaga os aparelhos que não existem mais (o serviço de push respondeu 404/410).
create or replace function public.concluir_push(p_enviados uuid[], p_endpoints_mortos text[] default '{}', p_endpoints_ok text[] default '{}')
returns void
language sql
security definer
set search_path = ''
as $$
  update public.push_fila set enviado_em = now(), reservado_ate = null where id = any (coalesce(p_enviados, '{}'));
  delete from public.push_inscricoes where endpoint = any (coalesce(p_endpoints_mortos, '{}'));
  update public.push_inscricoes set usado_em = now() where endpoint = any (coalesce(p_endpoints_ok, '{}'));
$$;

revoke execute on function public.reservar_push(int), public.concluir_push(uuid[], text[], text[]) from public, anon, authenticated;
grant execute on function public.reservar_push(int), public.concluir_push(uuid[], text[], text[]) to service_role;
