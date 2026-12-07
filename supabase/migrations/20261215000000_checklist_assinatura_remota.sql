-- Check-list: assinatura remota pelo celular do cliente (link no WhatsApp).
-- A assinatura remota fica em assinatura_dados (PNG em data URL), pois o cliente
-- não tem acesso ao Storage; data/hora, IP e aparelho ficam registrados.

alter table public.checklists
  add column token_assinatura  uuid unique,
  add column assinatura_dados  text check (assinatura_dados is null or (
    assinatura_dados like 'data:image/png;base64,%' and length(assinatura_dados) <= 400000)),
  add column assinatura_remota boolean not null default false,
  add column assinatura_ip     text check (assinatura_ip is null or length(assinatura_ip) <= 100),
  add column assinatura_agente text check (assinatura_agente is null or length(assinatura_agente) <= 400);

-- A assinatura pode estar no Storage (na oficina) ou inline (remota).
do $$
declare c text;
begin
  select conname into c from pg_constraint
  where conrelid = 'public.checklists'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%finalizado_em IS NULL%assinatura_path%';
  if c is not null then
    execute format('alter table public.checklists drop constraint %I', c);
  end if;
end $$;
alter table public.checklists add constraint checklists_assinatura_ok check (
  finalizado_em is null
  or (assinado_por is not null and (assinatura_path is not null or assinatura_dados is not null)));

create or replace function public.proteger_checklist_finalizado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    -- pg_trigger_depth() > 1: disparado por ON DELETE CASCADE de outra tabela.
    if old.finalizado_em is not null and pg_trigger_depth() <= 1 then
      raise exception 'Check-list assinado não pode ser excluído';
    end if;
    return old;
  end if;
  if old.finalizado_em is not null and (
       new.km is distinct from old.km
    or new.combustivel is distinct from old.combustivel
    or new.itens is distinct from old.itens
    or new.avarias is distinct from old.avarias
    or new.pertences is distinct from old.pertences
    or new.objetos is distinct from old.objetos
    or new.observacoes is distinct from old.observacoes
    or new.assinatura_path is distinct from old.assinatura_path
    or new.assinatura_dados is distinct from old.assinatura_dados
    or new.assinatura_remota is distinct from old.assinatura_remota
    or new.assinatura_ip is distinct from old.assinatura_ip
    or new.assinatura_agente is distinct from old.assinatura_agente
    or new.assinado_por is distinct from old.assinado_por
    or new.finalizado_em is distinct from old.finalizado_em
    or new.atendimento_id is distinct from old.atendimento_id
    or new.oficina_id is distinct from old.oficina_id
  ) then
    raise exception 'Check-list assinado não pode ser alterado';
  end if;
  -- Na oficina, só se assina pelo Storage; a assinatura inline vem apenas do link remoto.
  if public.eh_chamada_direta() and new.finalizado_em is not null and old.finalizado_em is null
     and (new.assinatura_dados is not null or new.assinatura_remota) then
    raise exception 'Assinatura remota só pelo link do cliente';
  end if;
  return new;
end;
$$;

-- Posições de foto obrigatórias no check-list de entrada (espelha POSICOES_FOTO no app).
create or replace function public.fotos_obrigatorias_faltando(p_checklist uuid)
returns text[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(p.rotulo order by p.ordem), '{}')
  from (values (1, 'frente', 'Frente'), (2, 'traseira', 'Traseira'), (3, 'lateral_esquerda', 'Lateral esquerda'),
               (4, 'lateral_direita', 'Lateral direita'), (5, 'painel', 'Painel (km e combustível)')) as p(ordem, id, rotulo)
  where not exists (
    select 1 from public.checklist_fotos f where f.checklist_id = p_checklist and f.referencia = 'slot:' || p.id)
$$;
revoke execute on function public.fotos_obrigatorias_faltando(uuid) from public, anon;

-- Dados do check-list em rascunho para o cliente revisar antes de assinar.
create or replace function public.checklist_para_assinar(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'oficina', jsonb_build_object('nome', o.nome, 'telefone', o.telefone, 'endereco', o.endereco),
    'atendimento', jsonb_build_object('numero', a.numero, 'relato_cliente', a.relato_cliente,
                                      'token_publico', a.token_publico),
    'cliente', jsonb_build_object('nome', cl.nome),
    'veiculo', jsonb_build_object('placa', v.placa, 'marca', v.marca, 'modelo', v.modelo,
                                  'ano', v.ano, 'cor', v.cor),
    'checklist', jsonb_build_object(
      'tipo', c.tipo, 'versao', c.updated_at, 'assinado', c.finalizado_em is not null,
      'km', c.km, 'combustivel', c.combustivel, 'itens', c.itens, 'avarias', c.avarias,
      'pertences', c.pertences, 'objetos', c.objetos, 'observacoes', c.observacoes,
      'urls', case when c.urls_expiram_em > now() then c.urls_publicas else null end)
  )
  from public.checklists c
  join public.atendimentos a on a.id = c.atendimento_id
  join public.oficinas o on o.id = c.oficina_id
  join public.clientes cl on cl.id = a.cliente_id
  join public.veiculos v on v.id = a.veiculo_id
  where c.token_assinatura = p_token
$$;
revoke execute on function public.checklist_para_assinar(uuid) from public;
grant execute on function public.checklist_para_assinar(uuid) to anon, authenticated;

create or replace function public.assinar_checklist_remoto(
  p_token uuid, p_versao timestamptz, p_nome text, p_assinatura text, p_ip text, p_agente text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.checklists;
  v_nome text := trim(coalesce(p_nome, ''));
  v_faltam text[];
begin
  select * into c from public.checklists where token_assinatura = p_token for update;
  if not found then
    raise exception 'Link de assinatura inválido';
  end if;
  if c.finalizado_em is not null then
    raise exception 'Este check-list já foi assinado';
  end if;
  if date_trunc('milliseconds', c.updated_at) is distinct from date_trunc('milliseconds', p_versao) then
    raise exception 'A oficina alterou o check-list. Atualize a página e confira de novo';
  end if;
  if length(v_nome) < 2 or length(v_nome) > 120 then
    raise exception 'Informe seu nome';
  end if;
  if p_assinatura is null or p_assinatura not like 'data:image/png;base64,%' or length(p_assinatura) > 400000 then
    raise exception 'Assinatura inválida';
  end if;
  if c.km is null then
    raise exception 'O check-list ainda não está completo (quilometragem)';
  end if;
  if c.tipo = 'entrada' then
    v_faltam := public.fotos_obrigatorias_faltando(c.id);
    if cardinality(v_faltam) > 0 then
      raise exception 'O check-list ainda não está completo (fotos: %)', array_to_string(v_faltam, ', ');
    end if;
  end if;

  update public.checklists set
    assinado_por = v_nome,
    assinatura_dados = p_assinatura,
    assinatura_remota = true,
    assinatura_ip = left(p_ip, 100),
    assinatura_agente = left(p_agente, 400),
    finalizado_em = now(),
    urls_publicas = jsonb_set(coalesce(urls_publicas, '{"fotos":[]}'::jsonb), '{assinatura}', to_jsonb(p_assinatura))
  where id = c.id;

  update public.veiculos ve set km_atual = c.km
  from public.atendimentos a
  where a.id = c.atendimento_id and ve.id = a.veiculo_id and (ve.km_atual is null or ve.km_atual < c.km);

  insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto)
  values (c.oficina_id, c.atendimento_id, 'comentario',
          format('%s assinou o check-list de %s pelo link enviado ao celular.', v_nome,
                 case when c.tipo = 'entrada' then 'entrada' else 'saída' end));
end;
$$;
revoke execute on function public.assinar_checklist_remoto(uuid, timestamptz, text, text, text, text) from public;
grant execute on function public.assinar_checklist_remoto(uuid, timestamptz, text, text, text, text) to anon, authenticated;

create or replace function public.checklist_publico(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'oficina', jsonb_build_object('nome', o.nome, 'telefone', o.telefone, 'endereco', o.endereco),
    'atendimento', jsonb_build_object('numero', a.numero, 'criado_em', a.created_at,
                                      'relato_cliente', a.relato_cliente, 'status', a.status),
    'cliente', jsonb_build_object('nome', cl.nome),
    'veiculo', jsonb_build_object('placa', v.placa, 'marca', v.marca, 'modelo', v.modelo,
                                  'ano', v.ano, 'cor', v.cor),
    'checklist', jsonb_build_object(
      'km', c.km, 'combustivel', c.combustivel, 'itens', c.itens, 'avarias', c.avarias,
      'pertences', c.pertences,
      'objetos', c.objetos, 'observacoes', c.observacoes, 'assinado_por', c.assinado_por,
      'finalizado_em', c.finalizado_em, 'assinatura_remota', c.assinatura_remota,
      'urls', case when c.urls_expiram_em > now() then c.urls_publicas
                   when c.assinatura_dados is not null then jsonb_build_object('fotos', '[]'::jsonb, 'assinatura', c.assinatura_dados)
                   else null end)
  )
  from public.atendimentos a
  join public.oficinas o on o.id = a.oficina_id
  join public.clientes cl on cl.id = a.cliente_id
  join public.veiculos v on v.id = a.veiculo_id
  join public.checklists c on c.atendimento_id = a.id and c.tipo = 'entrada'
  where a.token_publico = p_token and c.finalizado_em is not null
$$;
revoke execute on function public.checklist_publico(uuid) from public;
grant execute on function public.checklist_publico(uuid) to anon, authenticated;
