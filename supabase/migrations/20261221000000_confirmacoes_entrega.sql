-- Etapa 4 do plano AutoSyn: confirmações e entrega.
--
-- * D-06 (só alerta): o check-list de entrada enviado ao cliente fica "aguardando
--   confirmação"; registra quem conferiu na oficina e quando foi enviado. O app só
--   alerta enquanto o cliente não assina; nada é bloqueado.
-- * D-09 (os dois): para um representante retirar o veículo, o cliente autoriza pelo
--   link (nome + documento) e o balcão confere o documento na entrega.
-- * Confirmação digital do recebimento pelo link do cliente (nome, data/hora, IP, aparelho).

-- ---------------------------------------------------------------------------
-- Check-list: quem conferiu e quando foi enviado ao cliente
-- ---------------------------------------------------------------------------
alter table public.checklists
  add column conferido_por          uuid references auth.users (id) on delete set null,
  add column conferido_em           timestamptz,
  add column enviado_assinatura_em  timestamptz;

-- Os três campos só mudam por estes eventos (nunca com valor escolhido pelo app):
-- * envio para assinatura (o app manda enviado_assinatura_em; vira now());
-- * assinatura na oficina (finalizado_em preenchido numa chamada direta).
create or replace function public.registrar_conferencia_checklist()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.enviado_assinatura_em := null;
    if public.eh_chamada_direta() and new.finalizado_em is not null then
      new.conferido_por := auth.uid();
      new.conferido_em := now();
    else
      new.conferido_por := null;
      new.conferido_em := null;
    end if;
    return new;
  end if;
  if old.finalizado_em is not null then
    new.conferido_por := old.conferido_por;
    new.conferido_em := old.conferido_em;
    new.enviado_assinatura_em := old.enviado_assinatura_em;
    return new;
  end if;
  if public.eh_chamada_direta() and new.enviado_assinatura_em is distinct from old.enviado_assinatura_em
     and new.enviado_assinatura_em is not null and new.token_assinatura is not null and new.finalizado_em is null then
    new.enviado_assinatura_em := now();
    new.conferido_por := auth.uid();
    new.conferido_em := now();
    return new;
  end if;
  new.enviado_assinatura_em := old.enviado_assinatura_em;
  if public.eh_chamada_direta() and new.finalizado_em is not null then
    new.conferido_por := auth.uid();
    new.conferido_em := now();
  else
    new.conferido_por := old.conferido_por;
    new.conferido_em := old.conferido_em;
  end if;
  return new;
end;
$$;
create trigger checklists_conferencia
  before insert or update on public.checklists
  for each row execute function public.registrar_conferencia_checklist();
revoke execute on function public.registrar_conferencia_checklist() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Retirada do veículo (uma linha por atendimento, escrita só pelas funções)
-- ---------------------------------------------------------------------------
create table public.retiradas (
  atendimento_id        uuid primary key references public.atendimentos (id) on delete cascade,
  oficina_id            uuid not null references public.oficinas (id) on delete cascade,
  -- Autorização do cliente pelo link para um representante retirar
  autorizado_nome       text check (autorizado_nome is null or length(autorizado_nome) between 3 and 120),
  autorizado_documento  text check (autorizado_documento is null or autorizado_documento ~ '^[0-9A-Z]{3,20}$'),
  autorizado_em         timestamptz,
  autorizado_ip         text check (autorizado_ip is null or length(autorizado_ip) <= 100),
  autorizado_agente     text check (autorizado_agente is null or length(autorizado_agente) <= 400),
  -- Quem retirou (registrado na entrega)
  retirado_tipo         text check (retirado_tipo is null or retirado_tipo in ('cliente', 'representante')),
  retirado_nome         text check (retirado_nome is null or length(retirado_nome) between 1 and 120),
  retirado_documento    text check (retirado_documento is null or retirado_documento ~ '^[0-9A-Z]{3,20}$'),
  retirado_em           timestamptz,
  registrado_por        uuid references auth.users (id) on delete set null,
  -- Confirmação digital do recebimento pelo cliente
  confirmado_em         timestamptz,
  confirmado_nome       text check (confirmado_nome is null or length(confirmado_nome) between 2 and 120),
  confirmado_ip         text check (confirmado_ip is null or length(confirmado_ip) <= 100),
  confirmado_agente     text check (confirmado_agente is null or length(confirmado_agente) <= 400),
  updated_at            timestamptz not null default now()
);
create index retiradas_oficina_idx on public.retiradas (oficina_id);

alter table public.retiradas enable row level security;
create policy retiradas_select on public.retiradas for select to authenticated
  using (oficina_id = public.oficina_atual());
revoke all on public.retiradas from anon, authenticated;
grant select on public.retiradas to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.retiradas;
  end if;
end $$;

-- Documento só com letras e números, em maiúsculas (CPF, RG, CNH...).
create or replace function public.normalizar_documento(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(upper(regexp_replace(coalesce(p, ''), '[^0-9A-Za-z]', '', 'g')), '')
$$;

create or replace function public.mascarar_documento(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p is null then null else '•••' || right(p, 3) end
$$;

-- ---------------------------------------------------------------------------
-- Cliente autoriza (ou cancela) um representante pelo link de acompanhamento
-- ---------------------------------------------------------------------------
create or replace function public.autorizar_retirada(
  p_token uuid, p_nome text, p_documento text, p_ip text default null, p_agente text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.atendimentos;
  v_nome text := trim(coalesce(p_nome, ''));
  v_doc text := public.normalizar_documento(p_documento);
  v_tinha boolean;
begin
  select * into a from public.atendimentos where token_publico = p_token for update;
  if a.id is null then
    raise exception 'Link inválido';
  end if;
  if a.status = 'entregue' then
    raise exception 'O veículo já foi entregue';
  end if;
  if a.status = 'cancelado' then
    raise exception 'Atendimento cancelado';
  end if;

  select r.autorizado_nome is not null into v_tinha from public.retiradas r where r.atendimento_id = a.id;

  -- Nome vazio: cancela a autorização.
  if v_nome = '' then
    if coalesce(v_tinha, false) then
      update public.retiradas set autorizado_nome = null, autorizado_documento = null, autorizado_em = null,
        autorizado_ip = null, autorizado_agente = null, updated_at = now()
      where atendimento_id = a.id;
      insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto)
      values (a.oficina_id, a.id, 'comentario', 'O cliente cancelou, pelo link, a autorização para outra pessoa retirar o veículo.');
    end if;
    return;
  end if;

  if length(v_nome) < 3 or length(v_nome) > 120 then
    raise exception 'Informe o nome completo de quem vai retirar';
  end if;
  if v_doc is null or length(v_doc) < 3 or length(v_doc) > 20 then
    raise exception 'Informe o documento de quem vai retirar (CPF, RG ou CNH)';
  end if;

  insert into public.retiradas (atendimento_id, oficina_id, autorizado_nome, autorizado_documento, autorizado_em,
                                autorizado_ip, autorizado_agente)
  values (a.id, a.oficina_id, v_nome, v_doc, now(), left(p_ip, 100), left(p_agente, 400))
  on conflict (atendimento_id) do update set
    autorizado_nome = excluded.autorizado_nome, autorizado_documento = excluded.autorizado_documento,
    autorizado_em = excluded.autorizado_em, autorizado_ip = excluded.autorizado_ip,
    autorizado_agente = excluded.autorizado_agente, updated_at = now();

  insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto)
  values (a.oficina_id, a.id, 'comentario',
          format('O cliente autorizou, pelo link, %s (documento %s) a retirar o veículo.', v_nome, public.mascarar_documento(v_doc)));
end;
$$;
revoke execute on function public.autorizar_retirada(uuid, text, text, text, text) from public;
grant execute on function public.autorizar_retirada(uuid, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Entrega: quem retirou (cliente ou representante autorizado)
-- ---------------------------------------------------------------------------
drop function public.registrar_entrega(uuid, text);
create function public.registrar_entrega(
  p_id uuid, p_retirado_por text default null, p_tipo text default 'cliente', p_documento text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.atendimentos;
  r public.retiradas;
  v_garantia smallint;
  v_abertas integer;
  v_nome text := left(trim(coalesce(p_retirado_por, '')), 120);
  v_doc text := public.normalizar_documento(p_documento);
  v_tipo text := coalesce(p_tipo, 'cliente');
  v_comentario text;
begin
  select * into a from public.atendimentos where id = p_id and oficina_id = public.oficina_atual() for update;
  if a.id is null or public.papel_atual() not in ('admin', 'atendente') then
    raise exception 'Atendimento não encontrado';
  end if;
  if a.status <> 'pronto' then
    raise exception 'Só é possível entregar um veículo marcado como pronto para retirada';
  end if;
  if v_tipo not in ('cliente', 'representante') then
    raise exception 'Informe quem está retirando o veículo';
  end if;
  if exists (select 1 from public.checklists c where c.atendimento_id = a.id and c.tipo = 'saida' and c.finalizado_em is null) then
    raise exception 'Finalize (ou exclua) o check-list de saída antes de entregar';
  end if;
  select count(*) into v_abertas from public.os_tarefas t where t.atendimento_id = a.id and t.status <> 'concluida';
  if v_abertas > 0 and not public.tem_excecao(a.id, 'entrega_com_pendencia') then
    raise exception 'Há % tarefa(s) não concluída(s). Conclua ou exclua, ou peça ao administrador para liberar a entrega com pendência', v_abertas;
  end if;
  if v_doc is not null and (length(v_doc) < 3 or length(v_doc) > 20) then
    raise exception 'Documento inválido';
  end if;

  select * into r from public.retiradas where atendimento_id = a.id;
  if v_tipo = 'representante' then
    if length(v_nome) < 3 then
      raise exception 'Informe o nome de quem está retirando';
    end if;
    if v_doc is null then
      raise exception 'Confira e informe o documento de quem está retirando';
    end if;
    if r.autorizado_documento is null then
      raise exception 'O cliente ainda não autorizou outra pessoa a retirar. Envie o link de acompanhamento para ele informar nome e documento';
    end if;
    if r.autorizado_documento <> v_doc then
      raise exception 'O documento não confere com o autorizado pelo cliente (%)', public.mascarar_documento(r.autorizado_documento);
    end if;
    v_comentario := format('Retirado por %s (documento %s), autorizado pelo cliente pelo link', v_nome, public.mascarar_documento(v_doc));
  else
    if v_nome = '' then
      select cl.nome into v_nome from public.clientes cl where cl.id = a.cliente_id;
    end if;
    v_comentario := 'Retirado pelo cliente' || case when v_nome <> '' then ' (' || v_nome || ')' else '' end;
  end if;

  select garantia_dias into v_garantia from public.oficinas where id = a.oficina_id;

  perform public.encerrar_apontamentos(t.id, null) from public.os_tarefas t where t.atendimento_id = a.id;
  perform set_config('follow.comentario_status', v_comentario, true);
  update public.atendimentos set
    status = 'entregue',
    entregue_em = now(),
    entregue_por = auth.uid(),
    garantia_ate = case when v_garantia > 0 then (now() at time zone 'America/Sao_Paulo')::date + v_garantia end
  where id = a.id;
  perform set_config('follow.comentario_status', '', true);

  insert into public.retiradas (atendimento_id, oficina_id, retirado_tipo, retirado_nome, retirado_documento, retirado_em, registrado_por)
  values (a.id, a.oficina_id, v_tipo, nullif(v_nome, ''), v_doc, now(), auth.uid())
  on conflict (atendimento_id) do update set
    retirado_tipo = excluded.retirado_tipo, retirado_nome = excluded.retirado_nome,
    retirado_documento = excluded.retirado_documento, retirado_em = excluded.retirado_em,
    registrado_por = excluded.registrado_por, updated_at = now();
end;
$$;
revoke execute on function public.registrar_entrega(uuid, text, text, text) from public, anon;
grant execute on function public.registrar_entrega(uuid, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Cliente confirma o recebimento pelo link (até 30 dias depois da entrega)
-- ---------------------------------------------------------------------------
create or replace function public.confirmar_recebimento(
  p_token uuid, p_nome text, p_ip text default null, p_agente text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.atendimentos;
  v_nome text := trim(coalesce(p_nome, ''));
begin
  select * into a from public.atendimentos where token_publico = p_token for update;
  if a.id is null then
    raise exception 'Link inválido';
  end if;
  if a.status <> 'entregue' then
    raise exception 'O veículo ainda não foi entregue';
  end if;
  if exists (select 1 from public.retiradas r where r.atendimento_id = a.id and r.confirmado_em is not null) then
    raise exception 'O recebimento já foi confirmado';
  end if;
  if a.entregue_em < now() - interval '30 days' then
    raise exception 'O prazo para confirmar o recebimento terminou';
  end if;
  if length(v_nome) < 2 or length(v_nome) > 120 then
    raise exception 'Informe seu nome';
  end if;

  insert into public.retiradas (atendimento_id, oficina_id, confirmado_em, confirmado_nome, confirmado_ip, confirmado_agente)
  values (a.id, a.oficina_id, now(), v_nome, left(p_ip, 100), left(p_agente, 400))
  on conflict (atendimento_id) do update set
    confirmado_em = excluded.confirmado_em, confirmado_nome = excluded.confirmado_nome,
    confirmado_ip = excluded.confirmado_ip, confirmado_agente = excluded.confirmado_agente, updated_at = now();

  insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto)
  values (a.oficina_id, a.id, 'comentario', format('%s confirmou o recebimento do veículo pelo link.', v_nome));
end;
$$;
revoke execute on function public.confirmar_recebimento(uuid, text, text, text) from public;
grant execute on function public.confirmar_recebimento(uuid, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Página de acompanhamento: retirada e confirmação
-- ---------------------------------------------------------------------------
create or replace function public.acompanhamento_publico(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'oficina', jsonb_build_object('nome', f.nome, 'telefone', f.telefone, 'endereco', f.endereco),
    'atendimento', jsonb_build_object(
      'numero', a.numero, 'status', a.status, 'criado_em', a.created_at,
      'previsao_entrega', a.previsao_entrega, 'entregue_em', a.entregue_em,
      'garantia_ate', a.garantia_ate, 'relato_cliente', a.relato_cliente),
    'cliente', jsonb_build_object('nome', cl.nome),
    'veiculo', jsonb_build_object('placa', v.placa, 'marca', v.marca, 'modelo', v.modelo, 'cor', v.cor),
    'checklist_entrada', exists (
      select 1 from public.checklists c where c.atendimento_id = a.id and c.tipo = 'entrada' and c.finalizado_em is not null),
    'orcamento_pendente', (
      select o.token_publico from public.orcamentos o
      where o.atendimento_id = a.id and o.status = 'enviado' order by o.versao desc limit 1),
    'tarefas', coalesce((
      select jsonb_agg(jsonb_build_object('descricao', t.descricao, 'tipo', t.tipo, 'status', t.status) order by t.posicao)
      from public.os_tarefas t where t.atendimento_id = a.id), '[]'::jsonb),
    'retirada', (
      select jsonb_build_object(
        'autorizado_nome', r.autorizado_nome, 'autorizado_documento', public.mascarar_documento(r.autorizado_documento),
        'autorizado_em', r.autorizado_em, 'retirado_tipo', r.retirado_tipo, 'retirado_nome', r.retirado_nome,
        'retirado_em', r.retirado_em, 'confirmado_em', r.confirmado_em, 'confirmado_nome', r.confirmado_nome)
      from public.retiradas r where r.atendimento_id = a.id),
    'pode_confirmar', a.status = 'entregue' and a.entregue_em >= now() - interval '30 days'
      and not exists (select 1 from public.retiradas r where r.atendimento_id = a.id and r.confirmado_em is not null),
    'eventos', coalesce((
      select jsonb_agg(jsonb_build_object('tipo', e.tipo, 'status', e.status, 'texto', e.texto,
                                          'foto_path', e.foto_path, 'criado_em', e.created_at)
                       order by e.created_at desc)
      from (select * from public.eventos_atendimento e
            where e.atendimento_id = a.id and e.publico
            order by e.created_at desc limit 100) e), '[]'::jsonb)
  )
  from public.atendimentos a
  join public.oficinas f on f.id = a.oficina_id
  join public.clientes cl on cl.id = a.cliente_id
  join public.veiculos v on v.id = a.veiculo_id
  where a.token_publico = p_token
$$;
revoke execute on function public.acompanhamento_publico(uuid) from public;
grant execute on function public.acompanhamento_publico(uuid) to anon, authenticated;
