-- Etapa 3 do plano AutoSyn: diagnóstico técnico estruturado.
--
-- * Catálogo de serviços com grupo e subgrupo (Suspensão → Bieletas → "Troca de bieleta").
-- * Achado do diagnóstico = sugestão (Etapa 2) com grupo/subgrupo, serviço do catálogo,
--   quantidade, justificativa (obrigatória, exceto "pode esperar") e foto.
-- * Itens do orçamento levam a justificativa e a foto até o cliente (/o).
-- * O cliente pode pedir "lembrar depois" para o que não aprovou; vira contato de pós-venda.

-- ---------------------------------------------------------------------------
-- Catálogo por grupo
-- ---------------------------------------------------------------------------
alter table public.servicos_catalogo
  add column grupo text check (grupo is null or length(trim(grupo)) between 1 and 60),
  add column subgrupo text check (subgrupo is null or length(trim(subgrupo)) between 1 and 60);
create index servicos_catalogo_grupo_idx on public.servicos_catalogo (oficina_id, grupo, subgrupo);

-- ---------------------------------------------------------------------------
-- Achados (sugestões) mais completos
-- ---------------------------------------------------------------------------
alter table public.sugestoes_servico
  add column grupo text check (grupo is null or length(trim(grupo)) between 1 and 60),
  add column subgrupo text check (subgrupo is null or length(trim(subgrupo)) between 1 and 60),
  add column servico_id uuid references public.servicos_catalogo (id) on delete set null,
  add column quantidade numeric(10,2) not null default 1 check (quantidade > 0 and quantidade <= 9999),
  add column foto_path text,
  -- Diagnóstico (antes de qualquer aprovação) ou serviço adicional (durante a execução).
  add column origem text not null default 'adicional' check (origem in ('diagnostico', 'adicional'));

-- ---------------------------------------------------------------------------
-- Itens do orçamento: justificativa, foto e "lembrar depois"
-- ---------------------------------------------------------------------------
alter table public.orcamento_itens
  add column justificativa text check (justificativa is null or length(justificativa) <= 500),
  add column foto_path text,
  add column lembrar_depois boolean not null default false;

alter table public.atendimentos
  add column pendencias_lembradas_em timestamptz;

-- Caminho de foto do serviço desta oficina: <oficina>/servico/<atendimento>/<arquivo>
create or replace function public.foto_servico_valida(p_path text, p_oficina uuid, p_atendimento uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_path is null
      or (p_path like p_oficina::text || '/servico/' || p_atendimento::text || '/%'
          and p_path !~ '\.\.' and length(p_path) <= 300)
$$;
revoke execute on function public.foto_servico_valida(text, uuid, uuid) from public, anon;
grant execute on function public.foto_servico_valida(text, uuid, uuid) to authenticated;

-- A foto de um item de orçamento já enviado também pode ser vista pelo cliente (/o).
create or replace function public.foto_servico_publica(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.eventos_atendimento e where e.foto_path = p_path and e.publico)
      or exists (select 1 from public.orcamento_itens i
                 join public.orcamentos o on o.id = i.orcamento_id
                 where i.foto_path = p_path and o.status <> 'rascunho')
$$;

-- Itens só mudam em rascunho; a resposta do cliente marca aprovado e "lembrar depois".
create or replace function public.proteger_itens_orcamento()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_orcamento uuid;
  v_oficina uuid;
  v_status public.status_orcamento;
  v_atendimento uuid;
begin
  if tg_op in ('DELETE', 'UPDATE') and pg_trigger_depth() > 1 then
    return coalesce(new, old);
  end if;
  if tg_table_name = 'cotacoes' then
    select i.orcamento_id into v_orcamento from public.orcamento_itens i
    where i.id = coalesce(new.item_id, old.item_id);
  else
    v_orcamento := coalesce(new.orcamento_id, old.orcamento_id);
  end if;
  v_oficina := coalesce(new.oficina_id, old.oficina_id);
  select o.status, o.atendimento_id into v_status, v_atendimento from public.orcamentos o
  where o.id = v_orcamento and o.oficina_id = v_oficina;
  if v_status is null then
    raise exception 'Orçamento não pertence a esta oficina';
  end if;

  if v_status <> 'rascunho' then
    if tg_table_name = 'orcamento_itens' and tg_op = 'UPDATE' and not public.eh_chamada_direta()
       and (to_jsonb(new) - 'aprovado' - 'lembrar_depois') = (to_jsonb(old) - 'aprovado' - 'lembrar_depois') then
      return new;
    end if;
    raise exception 'Orçamento já enviado não pode ser alterado. Crie uma nova versão.';
  end if;

  if tg_table_name = 'orcamento_itens' and tg_op <> 'DELETE' then
    new.aprovado := null;
    new.lembrar_depois := false;
    if not public.foto_servico_valida(new.foto_path, v_oficina, v_atendimento) then
      raise exception 'Foto inválida para este atendimento';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

-- Salvar rascunho inteiro: agora com justificativa e foto de cada item.
create or replace function public.salvar_orcamento(p_id uuid, p_dados jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_oficina uuid;
  v_item jsonb;
  v_cot jsonb;
  v_item_id uuid;
  v_ordem integer := 0;
  v_total numeric;
begin
  select oficina_id into v_oficina from public.orcamentos where id = p_id and status = 'rascunho' for update;
  if v_oficina is null then
    raise exception 'Orçamento não encontrado ou já enviado';
  end if;

  delete from public.orcamento_itens where orcamento_id = p_id;
  for v_item in select * from jsonb_array_elements(coalesce(p_dados->'itens', '[]'::jsonb)) loop
    v_ordem := v_ordem + 1;
    insert into public.orcamento_itens (
      oficina_id, orcamento_id, ordem, tipo, descricao, servico_id, peca_id, quantidade,
      custo_unitario, preco_unitario, desconto, prioridade, fornecedor_id, prazo_dias,
      justificativa, foto_path
    ) values (
      v_oficina, p_id, v_ordem,
      (v_item->>'tipo')::public.tipo_item_orcamento,
      trim(v_item->>'descricao'),
      nullif(v_item->>'servico_id', '')::uuid,
      nullif(v_item->>'peca_id', '')::uuid,
      coalesce((v_item->>'quantidade')::numeric, 1),
      (v_item->>'custo_unitario')::numeric,
      coalesce((v_item->>'preco_unitario')::numeric, 0),
      coalesce((v_item->>'desconto')::numeric, 0),
      coalesce(nullif(v_item->>'prioridade', ''), 'recomendado')::public.prioridade_item,
      nullif(v_item->>'fornecedor_id', '')::uuid,
      (v_item->>'prazo_dias')::smallint,
      nullif(left(trim(coalesce(v_item->>'justificativa', '')), 500), ''),
      nullif(v_item->>'foto_path', '')
    ) returning id into v_item_id;

    for v_cot in select * from jsonb_array_elements(coalesce(v_item->'cotacoes', '[]'::jsonb)) loop
      insert into public.cotacoes (oficina_id, item_id, fornecedor_id, preco, prazo_dias, escolhida)
      values (
        v_oficina, v_item_id, (v_cot->>'fornecedor_id')::uuid, (v_cot->>'preco')::numeric,
        (v_cot->>'prazo_dias')::smallint, coalesce((v_cot->>'escolhida')::boolean, false)
      );
    end loop;
  end loop;

  update public.orcamentos set
    desconto = coalesce((p_dados->>'desconto')::numeric, 0),
    observacoes = nullif(trim(p_dados->>'observacoes'), ''),
    validade = coalesce((p_dados->>'validade')::date, validade)
  where id = p_id
  returning total into v_total;
  if v_total < 0 then
    raise exception 'O desconto é maior que o valor do orçamento';
  end if;
end;
$$;

create or replace function public.nova_versao_orcamento(p_id uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  o public.orcamentos;
  v_novo uuid;
  v_item public.orcamento_itens;
  v_item_novo uuid;
begin
  select * into o from public.orcamentos where id = p_id for update;
  if o.id is null then
    raise exception 'Orçamento não encontrado';
  end if;
  if o.status in ('aprovado', 'aprovado_parcial') then
    raise exception 'Orçamento já aprovado. Para novos serviços, crie um orçamento complementar.';
  end if;
  if o.status not in ('enviado', 'recusado') then
    raise exception 'Só é possível criar nova versão de orçamento enviado ou recusado';
  end if;
  if o.status = 'enviado' then
    update public.orcamentos set status = 'substituido' where id = p_id;
  end if;

  insert into public.orcamentos (oficina_id, atendimento_id, desconto, observacoes, criado_por)
  values (o.oficina_id, o.atendimento_id, o.desconto, o.observacoes, auth.uid())
  returning id into v_novo;

  for v_item in select * from public.orcamento_itens where orcamento_id = p_id order by ordem loop
    insert into public.orcamento_itens (
      oficina_id, orcamento_id, ordem, tipo, descricao, servico_id, peca_id, quantidade,
      custo_unitario, preco_unitario, desconto, prioridade, fornecedor_id, prazo_dias,
      justificativa, foto_path
    ) values (
      v_item.oficina_id, v_novo, v_item.ordem, v_item.tipo, v_item.descricao, v_item.servico_id,
      v_item.peca_id, v_item.quantidade, v_item.custo_unitario, v_item.preco_unitario,
      v_item.desconto, v_item.prioridade, v_item.fornecedor_id, v_item.prazo_dias,
      v_item.justificativa, v_item.foto_path
    ) returning id into v_item_novo;
    insert into public.cotacoes (oficina_id, item_id, fornecedor_id, preco, prazo_dias, escolhida)
    select oficina_id, v_item_novo, fornecedor_id, preco, prazo_dias, escolhida
    from public.cotacoes where item_id = v_item.id;
  end loop;
  return v_novo;
end;
$$;

-- ---------------------------------------------------------------------------
-- Registrar achado / serviço adicional (substitui a versão da Etapa 2)
-- ---------------------------------------------------------------------------
drop function public.sugerir_servico_adicional(uuid, text, public.tipo_item_orcamento, public.prioridade_item, text);

create or replace function public.sugerir_servico_adicional(
  p_atendimento uuid, p_descricao text, p_tipo public.tipo_item_orcamento default 'servico',
  p_prioridade public.prioridade_item default 'recomendado', p_justificativa text default null,
  p_grupo text default null, p_subgrupo text default null, p_servico uuid default null,
  p_quantidade numeric default 1, p_foto text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.atendimentos;
  s public.servicos_catalogo;
  v_desc text := trim(coalesce(p_descricao, ''));
  v_just text := nullif(trim(coalesce(p_justificativa, '')), '');
  v_grupo text := nullif(trim(coalesce(p_grupo, '')), '');
  v_subgrupo text := nullif(trim(coalesce(p_subgrupo, '')), '');
  v_prioridade public.prioridade_item := coalesce(p_prioridade, 'recomendado');
  v_foto text := nullif(trim(coalesce(p_foto, '')), '');
  v_origem text;
  v_nome text;
  v_id uuid;
begin
  select * into a from public.atendimentos where id = p_atendimento and oficina_id = public.oficina_atual();
  if a.id is null or public.papel_atual() is null then
    raise exception 'Atendimento não encontrado';
  end if;
  if a.status in ('entregue', 'cancelado') then
    raise exception 'Este atendimento já foi encerrado';
  end if;
  if p_servico is not null then
    select * into s from public.servicos_catalogo where id = p_servico and oficina_id = a.oficina_id;
    if s.id is null then
      raise exception 'Serviço do catálogo não encontrado';
    end if;
    if length(v_desc) = 0 then v_desc := s.nome; end if;
    v_grupo := coalesce(v_grupo, s.grupo);
    v_subgrupo := coalesce(v_subgrupo, s.subgrupo);
  end if;
  if length(v_desc) = 0 or length(v_desc) > 300 then
    raise exception 'Descreva o serviço (até 300 caracteres)';
  end if;
  if v_prioridade <> 'pode_esperar' and length(coalesce(v_just, '')) < 3 then
    raise exception 'Explique por que precisa (o cliente vê essa justificativa)';
  end if;
  if length(coalesce(v_just, '')) > 500 then
    raise exception 'Motivo muito longo (máximo de 500 caracteres)';
  end if;
  if coalesce(p_quantidade, 1) <= 0 or coalesce(p_quantidade, 1) > 9999 then
    raise exception 'Quantidade inválida';
  end if;
  if not public.foto_servico_valida(v_foto, a.oficina_id, a.id) then
    raise exception 'Foto inválida para este atendimento';
  end if;
  v_origem := case when public.tem_servico_aprovado(a.id) then 'adicional' else 'diagnostico' end;

  insert into public.sugestoes_servico (
    oficina_id, atendimento_id, tipo, descricao, prioridade, justificativa, criado_por,
    grupo, subgrupo, servico_id, quantidade, foto_path, origem
  ) values (
    a.oficina_id, a.id, coalesce(p_tipo, 'servico'), v_desc, v_prioridade, v_just, auth.uid(),
    left(v_grupo, 60), left(v_subgrupo, 60), p_servico, coalesce(p_quantidade, 1), v_foto, v_origem
  ) returning id into v_id;

  select nome into v_nome from public.perfis where id = auth.uid();
  insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto)
  values (a.oficina_id, a.id, 'comentario',
    case v_origem when 'diagnostico' then 'Achado do diagnóstico' else 'Serviço adicional sugerido' end
    || coalesce(' por ' || v_nome, '') || ': '
    || coalesce(v_grupo || coalesce(' › ' || v_subgrupo, '') || ' · ', '') || v_desc
    || case v_prioridade when 'urgente' then ' (urgente)' when 'pode_esperar' then ' (pode esperar)' else '' end
    || coalesce('. Motivo: ' || v_just, '') || '. Aguardando orçamento e autorização do cliente.');
  return v_id;
end;
$$;
revoke execute on function public.sugerir_servico_adicional(uuid, text, public.tipo_item_orcamento, public.prioridade_item, text, text, text, uuid, numeric, text) from public, anon;
grant execute on function public.sugerir_servico_adicional(uuid, text, public.tipo_item_orcamento, public.prioridade_item, text, text, text, uuid, numeric, text) to authenticated;

-- Núcleo: põe uma sugestão no orçamento em rascunho (preço do catálogo, se houver).
create or replace function public.incluir_sugestao_no_rascunho(p_sugestao uuid, p_orcamento uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.sugestoes_servico;
  v_preco numeric := 0;
  v_item uuid;
begin
  select * into s from public.sugestoes_servico where id = p_sugestao for update;
  if s.servico_id is not null then
    select coalesce(c.valor, 0) into v_preco from public.servicos_catalogo c where c.id = s.servico_id;
  end if;
  insert into public.orcamento_itens (
    oficina_id, orcamento_id, ordem, tipo, descricao, servico_id, quantidade, preco_unitario, prioridade,
    justificativa, foto_path
  ) values (
    s.oficina_id, p_orcamento,
    coalesce((select max(i.ordem) + 1 from public.orcamento_itens i where i.orcamento_id = p_orcamento), 0),
    s.tipo, s.descricao, s.servico_id, s.quantidade, coalesce(v_preco, 0), s.prioridade,
    s.justificativa, s.foto_path
  ) returning id into v_item;
  update public.sugestoes_servico
  set situacao = 'orcada', orcamento_item_id = v_item, resolvido_por = auth.uid(), resolvido_em = now()
  where id = s.id;
end;
$$;
revoke execute on function public.incluir_sugestao_no_rascunho(uuid, uuid) from public, anon, authenticated;

-- Rascunho do atendimento (cria um, complementar se já houver aprovado). Erro se houver enviado.
create or replace function public.rascunho_para_sugestoes(p_atendimento uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.atendimentos;
  v_orcamento uuid;
begin
  select * into a from public.atendimentos where id = p_atendimento for update;
  if a.status in ('entregue', 'cancelado') then
    raise exception 'Este atendimento já foi encerrado';
  end if;
  if exists (select 1 from public.orcamentos o where o.atendimento_id = a.id and o.status = 'enviado') then
    raise exception 'Há um orçamento enviado aguardando o cliente. Inclua depois da resposta (ou crie uma nova versão)';
  end if;
  select o.id into v_orcamento from public.orcamentos o where o.atendimento_id = a.id and o.status = 'rascunho';
  if v_orcamento is null then
    insert into public.orcamentos (oficina_id, atendimento_id, criado_por)
    values (a.oficina_id, a.id, auth.uid())
    returning id into v_orcamento;
  end if;
  return v_orcamento;
end;
$$;
revoke execute on function public.rascunho_para_sugestoes(uuid) from public, anon, authenticated;

create or replace function public.incluir_sugestao_orcamento(p_sugestao uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.sugestoes_servico;
  v_orcamento uuid;
begin
  select * into s from public.sugestoes_servico where id = p_sugestao and oficina_id = public.oficina_atual() for update;
  if s.id is null or public.papel_atual() not in ('admin', 'atendente') then
    raise exception 'Sugestão não encontrada';
  end if;
  if s.situacao <> 'pendente' then
    raise exception 'Esta sugestão já foi resolvida';
  end if;
  v_orcamento := public.rascunho_para_sugestoes(s.atendimento_id);
  perform public.incluir_sugestao_no_rascunho(s.id, v_orcamento);
  return v_orcamento;
end;
$$;

-- "Enviar para orçamento": todos os achados pendentes de uma vez.
create or replace function public.incluir_sugestoes_pendentes(p_atendimento uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_orcamento uuid;
  v_id uuid;
begin
  if public.papel_atual() not in ('admin', 'atendente')
     or not exists (select 1 from public.atendimentos where id = p_atendimento and oficina_id = public.oficina_atual()) then
    raise exception 'Atendimento não encontrado';
  end if;
  if not exists (select 1 from public.sugestoes_servico where atendimento_id = p_atendimento and situacao = 'pendente') then
    raise exception 'Nenhum achado pendente';
  end if;
  v_orcamento := public.rascunho_para_sugestoes(p_atendimento);
  for v_id in select id from public.sugestoes_servico
              where atendimento_id = p_atendimento and situacao = 'pendente'
              order by case prioridade when 'urgente' then 0 when 'recomendado' then 1 else 2 end, grupo nulls last, created_at loop
    perform public.incluir_sugestao_no_rascunho(v_id, v_orcamento);
  end loop;
  return v_orcamento;
end;
$$;
revoke execute on function public.incluir_sugestoes_pendentes(uuid) from public, anon;
grant execute on function public.incluir_sugestoes_pendentes(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Resposta do cliente com "lembrar depois"
-- ---------------------------------------------------------------------------
drop function public.responder_orcamento(uuid, uuid[], text, text);
drop function public.registrar_resposta_orcamento(uuid, uuid[], text, text);
drop function public.registrar_resposta(uuid, uuid[], text, text, text, text, uuid);

create or replace function public.registrar_resposta(
  p_orcamento uuid, p_aprovados uuid[], p_nome text, p_motivo text,
  p_ip text, p_agente text, p_usuario uuid, p_lembrar uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orcamentos;
  v_total_itens integer;
  v_aprovados integer;
  v_status public.status_orcamento;
begin
  select * into o from public.orcamentos where id = p_orcamento for update;
  if o.id is null then
    raise exception 'Orçamento não encontrado';
  end if;
  if o.status <> 'enviado' then
    raise exception 'Este orçamento não está aguardando resposta';
  end if;
  if o.validade < (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Este orçamento venceu em %. Peça à oficina um orçamento atualizado.', to_char(o.validade, 'DD/MM/YYYY');
  end if;
  if length(trim(coalesce(p_nome, ''))) < 2 then
    raise exception 'Informe o nome de quem está respondendo';
  end if;

  select count(*), count(*) filter (where id = any(coalesce(p_aprovados, '{}')))
  into v_total_itens, v_aprovados
  from public.orcamento_itens where orcamento_id = p_orcamento;

  update public.orcamento_itens set
    aprovado = (id = any(coalesce(p_aprovados, '{}'))),
    lembrar_depois = not (id = any(coalesce(p_aprovados, '{}'))) and id = any(coalesce(p_lembrar, '{}'))
  where orcamento_id = p_orcamento;

  v_status := case
    when v_aprovados = 0 then 'recusado'
    when v_aprovados = v_total_itens then 'aprovado'
    else 'aprovado_parcial'
  end;

  update public.orcamentos set
    status = v_status,
    respondido_em = now(),
    respondido_por = p_usuario,
    resposta_nome = left(trim(p_nome), 120),
    resposta_ip = left(p_ip, 100),
    resposta_agente = left(p_agente, 300),
    motivo_recusa = nullif(left(trim(coalesce(p_motivo, '')), 1000), '')
  where id = p_orcamento
  returning * into o;

  return jsonb_build_object('status', o.status, 'total_aprovado', o.total_aprovado);
end;
$$;
revoke execute on function public.registrar_resposta(uuid, uuid[], text, text, text, text, uuid, uuid[])
  from public, anon, authenticated;

create or replace function public.responder_orcamento(
  p_token uuid, p_aprovados uuid[], p_nome text, p_motivo text default null, p_lembrar uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_headers json := nullif(current_setting('request.headers', true), '')::json;
begin
  select id into v_id from public.orcamentos where token_publico = p_token;
  if v_id is null then
    raise exception 'Orçamento não encontrado';
  end if;
  return public.registrar_resposta(
    v_id, p_aprovados, p_nome, p_motivo,
    trim(split_part(coalesce(v_headers->>'x-forwarded-for', v_headers->>'x-real-ip', ''), ',', 1)),
    v_headers->>'user-agent',
    null,
    p_lembrar
  );
end;
$$;
revoke execute on function public.responder_orcamento(uuid, uuid[], text, text, uuid[]) from public;
grant execute on function public.responder_orcamento(uuid, uuid[], text, text, uuid[]) to anon, authenticated;

create or replace function public.registrar_resposta_orcamento(
  p_id uuid, p_aprovados uuid[], p_nome text, p_motivo text default null, p_lembrar uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.orcamentos
    where id = p_id and oficina_id = public.oficina_atual()
      and public.papel_atual() in ('admin', 'atendente')
  ) then
    raise exception 'Orçamento não encontrado';
  end if;
  return public.registrar_resposta(p_id, p_aprovados, p_nome, p_motivo, null, 'Registrado pela oficina', auth.uid(), p_lembrar);
end;
$$;
revoke execute on function public.registrar_resposta_orcamento(uuid, uuid[], text, text, uuid[]) from public, anon;
grant execute on function public.registrar_resposta_orcamento(uuid, uuid[], text, text, uuid[]) to authenticated;

-- Página pública do orçamento: agora com a justificativa, a foto e "lembrar depois".
create or replace function public.orcamento_publico(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'oficina', jsonb_build_object('nome', f.nome, 'telefone', f.telefone, 'endereco', f.endereco,
                                  'cnpj', f.cnpj, 'email', f.email),
    'atendimento', jsonb_build_object('numero', a.numero, 'relato_cliente', a.relato_cliente),
    'cliente', jsonb_build_object('nome', cl.nome),
    'veiculo', jsonb_build_object('placa', v.placa, 'marca', v.marca, 'modelo', v.modelo,
                                  'ano', v.ano, 'cor', v.cor),
    'orcamento', jsonb_build_object(
      'versao', o.versao, 'complementar', o.complementar, 'status', o.status,
      'validade', o.validade,
      'vencido', o.status = 'enviado' and o.validade < (now() at time zone 'America/Sao_Paulo')::date,
      'desconto', o.desconto, 'observacoes', o.observacoes,
      'total_servicos', o.total_servicos, 'total_pecas', o.total_pecas, 'total', o.total,
      'total_aprovado', o.total_aprovado, 'enviado_em', o.enviado_em,
      'respondido_em', o.respondido_em, 'resposta_nome', o.resposta_nome,
      'motivo_recusa', o.motivo_recusa),
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'tipo', i.tipo, 'descricao', i.descricao, 'quantidade', i.quantidade,
        'preco_unitario', i.preco_unitario, 'desconto', i.desconto, 'prioridade', i.prioridade,
        'prazo_dias', i.prazo_dias, 'aprovado', i.aprovado,
        'explicacao', (select s.explicacao from public.servicos_catalogo s where s.id = i.servico_id),
        'justificativa', i.justificativa, 'foto_path', i.foto_path,
        'lembrar_depois', i.lembrar_depois) order by i.ordem)
      from public.orcamento_itens i where i.orcamento_id = o.id), '[]'::jsonb)
  )
  from public.orcamentos o
  join public.atendimentos a on a.id = o.atendimento_id
  join public.oficinas f on f.id = o.oficina_id
  join public.clientes cl on cl.id = a.cliente_id
  join public.veiculos v on v.id = a.veiculo_id
  where o.token_publico = p_token and o.status <> 'rascunho'
$$;
revoke execute on function public.orcamento_publico(uuid) from public;
grant execute on function public.orcamento_publico(uuid) to anon, authenticated;
