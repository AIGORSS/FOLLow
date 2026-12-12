-- Check-list, leva 4:
--  * tipo do veículo (carro, moto, utilitário) e modelo de check-list por tipo;
--  * assinatura do responsável da oficina no check-list;
--  * comentário do cliente ao assinar pelo celular (vai para a linha do tempo e para o sino).

-- 1. Tipo do veículo e do modelo ------------------------------------------------------------
alter table public.veiculos
  add column if not exists tipo text
  check (tipo in ('carro', 'moto', 'utilitario'));
comment on column public.veiculos.tipo is 'carro, moto ou utilitario; nulo = não informado (tratado como carro).';

alter table public.checklist_modelos
  add column if not exists tipo_veiculo text
  check (tipo_veiculo in ('carro', 'moto', 'utilitario'));
comment on column public.checklist_modelos.tipo_veiculo is 'Para qual tipo de veículo o modelo serve; nulo = qualquer tipo.';

-- 2. Assinatura do responsável da oficina e comentário do cliente ----------------------------
alter table public.checklists
  add column if not exists assinatura_oficina_dados text
    check (assinatura_oficina_dados is null
           or (assinatura_oficina_dados like 'data:image/png;base64,%' and length(assinatura_oficina_dados) <= 400000)),
  add column if not exists assinatura_oficina_nome text
    check (assinatura_oficina_nome is null or length(assinatura_oficina_nome) between 2 and 120),
  add column if not exists comentario_cliente text
    check (comentario_cliente is null or length(comentario_cliente) <= 1000);

-- Depois de assinado, nada disso muda.
create or replace function public.proteger_checklist_leva4()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.finalizado_em is not null and (
       new.assinatura_oficina_dados is distinct from old.assinatura_oficina_dados
    or new.assinatura_oficina_nome is distinct from old.assinatura_oficina_nome
    or new.comentario_cliente is distinct from old.comentario_cliente
  ) then
    raise exception 'Check-list assinado não pode ser alterado';
  end if;
  -- O comentário só vem do cliente, pelo link de assinatura.
  if public.eh_chamada_direta() and new.comentario_cliente is distinct from old.comentario_cliente then
    raise exception 'O comentário do cliente só pode ser registrado pelo link de assinatura';
  end if;
  return new;
end;
$$;
drop trigger if exists checklists_proteger_leva4 on public.checklists;
create trigger checklists_proteger_leva4 before update on public.checklists
  for each row execute function public.proteger_checklist_leva4();

-- 3. Assinatura remota com comentário --------------------------------------------------------
drop function if exists public.assinar_checklist_remoto(uuid, timestamptz, text, text, text, text);
create or replace function public.assinar_checklist_remoto(
  p_token uuid, p_versao timestamptz, p_nome text, p_assinatura text, p_ip text, p_agente text,
  p_comentario text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.checklists;
  v_nome text := trim(coalesce(p_nome, ''));
  v_comentario text := nullif(trim(coalesce(p_comentario, '')), '');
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
  if length(v_comentario) > 1000 then
    raise exception 'O comentário pode ter até 1000 caracteres';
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
    comentario_cliente = v_comentario,
    finalizado_em = now(),
    urls_publicas = jsonb_set(coalesce(urls_publicas, '{"fotos":[]}'::jsonb), '{assinatura}', to_jsonb(p_assinatura))
  where id = c.id;

  update public.veiculos ve set km_atual = c.km
  from public.atendimentos a
  where a.id = c.atendimento_id and ve.id = a.veiculo_id and (ve.km_atual is null or ve.km_atual < c.km);

  insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto)
  values (c.oficina_id, c.atendimento_id, 'comentario',
          format('%s assinou o check-list de %s pelo link enviado ao celular.%s', v_nome,
                 case when c.tipo = 'entrada' then 'entrada' else 'saída' end,
                 case when v_comentario is not null then format(' Comentário do cliente: “%s”', v_comentario) else '' end));
end;
$$;
revoke execute on function public.assinar_checklist_remoto(uuid, timestamptz, text, text, text, text, text) from public;
grant execute on function public.assinar_checklist_remoto(uuid, timestamptz, text, text, text, text, text) to anon, authenticated;

-- 4. Páginas do cliente mostram quem assinou pela oficina -------------------------------------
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
      'assinatura_oficina', c.assinatura_oficina_dados, 'assinatura_oficina_nome', c.assinatura_oficina_nome,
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
      'iniciado_em', c.iniciado_em,
      'responsavel', (select p.nome from public.perfis p where p.id = coalesce(c.iniciado_por, c.finalizado_por)),
      'assinatura_oficina', c.assinatura_oficina_dados, 'assinatura_oficina_nome', c.assinatura_oficina_nome,
      'comentario_cliente', c.comentario_cliente,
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
