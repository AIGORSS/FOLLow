-- Privacidade e LGPD (Etapa 5).
--
-- A oficina é a controladora dos dados dos clientes; o FOLLow é o operador. Esta migração
-- dá à oficina os prazos de guarda configuráveis e as ferramentas que a lei pede:
--
-- 1. Ajustes: canal de contato de privacidade e prazos (fotos/vídeos, validade dos links
--    do cliente, anonimização de clientes inativos), com os padrões sugeridos.
-- 2. Clientes: consentimento separado para promoções (com data) e anonimização
--    (pedido do titular ou inatividade). Os registros do serviço continuam: a lei permite
--    guardá-los (art. 16) como prova e por obrigação fiscal.
-- 3. Links do cliente (/c, /o, /a, /ag) expiram N dias depois da entrega/cancelamento ou
--    do horário marcado: o token é trocado, e o link antigo deixa de abrir. A oficina
--    também pode "trocar o link" a qualquer momento (link enviado à pessoa errada).
-- 4. Fotos e vídeos do atendimento são removidos do Storage depois do prazo de guarda,
--    salvo quando a oficina marca "manter fotos" (reclamação ou garantia em aberto).
--    A assinatura do check-list fica (é prova do serviço).
-- 5. Política de privacidade pública por oficina e identidade dos links com o id da oficina.

-- ---------------------------------------------------------------------------
-- Colunas
-- ---------------------------------------------------------------------------
alter table public.oficinas
  add column privacidade_contato       text check (privacidade_contato is null or length(privacidade_contato) <= 200),
  add column retencao_midia_meses      smallint not null default 12 check (retencao_midia_meses between 1 and 120),
  add column validade_links_dias       smallint not null default 90 check (validade_links_dias between 30 and 3650),
  add column anonimizar_inativos_anos  smallint not null default 5 check (anonimizar_inativos_anos between 0 and 20);

comment on column public.oficinas.privacidade_contato is 'Canal para o titular exercer seus direitos (e-mail ou WhatsApp). Vazio: usa o telefone/e-mail da oficina.';
comment on column public.oficinas.retencao_midia_meses is 'Meses, depois da entrega, que as fotos e vídeos do atendimento ficam guardados.';
comment on column public.oficinas.validade_links_dias is 'Dias, depois da entrega ou do horário marcado, em que os links do cliente continuam abrindo.';
comment on column public.oficinas.anonimizar_inativos_anos is 'Clientes sem atendimento há este número de anos são anonimizados. 0 desliga.';

alter table public.clientes
  add column aceita_marketing  boolean not null default false,
  add column marketing_em      timestamptz,
  add column anonimizado_em    timestamptz;

comment on column public.clientes.aceita_marketing is 'Consentimento (LGPD art. 7º, I) para promoções e novidades. Separado dos avisos do serviço.';
comment on column public.clientes.marketing_em is 'Quando o cliente deu ou retirou o consentimento para promoções.';

alter table public.atendimentos
  add column reter_midia        boolean not null default false,
  add column midia_removida_em  timestamptz,
  add column link_expirado_em   timestamptz;

comment on column public.atendimentos.reter_midia is 'Manter as fotos além do prazo (reclamação ou garantia em aberto).';

alter table public.agendamentos
  add column link_expirado_em timestamptz;

-- Data do consentimento sempre que ele muda; cliente anonimizado não volta a ter dados.
create or replace function public.registrar_consentimento()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.marketing_em := case when new.aceita_marketing then now() end;
    new.anonimizado_em := null;
    return new;
  end if;
  if new.aceita_marketing is distinct from old.aceita_marketing then
    new.marketing_em := now();
  else
    new.marketing_em := old.marketing_em;
  end if;
  if old.anonimizado_em is not null and coalesce(current_setting('follow.anonimizar', true), '') <> 'on' then
    raise exception 'Cliente anonimizado não pode ser alterado';
  end if;
  if coalesce(current_setting('follow.anonimizar', true), '') <> 'on' then
    new.anonimizado_em := old.anonimizado_em;
  end if;
  return new;
end;
$$;
create trigger clientes_consentimento before insert or update on public.clientes
  for each row execute function public.registrar_consentimento();

-- ---------------------------------------------------------------------------
-- Trocar os links do cliente de um atendimento (e dos orçamentos dele)
-- ---------------------------------------------------------------------------
create or replace function public.atualizar_orcamento()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_aprovados numeric(12,2);
  v_subtotal numeric(12,2);
  v_dias smallint;
begin
  if tg_op = 'DELETE' then
    if old.status <> 'rascunho' and pg_trigger_depth() <= 1 then
      raise exception 'Só é possível excluir orçamento em rascunho';
    end if;
    return old;
  end if;

  if old.status <> 'rascunho' and (
       new.desconto is distinct from old.desconto
    or new.observacoes is distinct from old.observacoes
    or new.validade is distinct from old.validade
  ) then
    raise exception 'Orçamento já enviado não pode ser alterado. Crie uma nova versão.';
  end if;
  if new.versao is distinct from old.versao
    or new.complementar is distinct from old.complementar
    or new.atendimento_id is distinct from old.atendimento_id
    or new.oficina_id is distinct from old.oficina_id
    or (new.token_publico is distinct from old.token_publico
        and coalesce(current_setting('follow.trocar_link', true), '') <> 'on')
    or new.criado_por is distinct from old.criado_por then
    raise exception 'Campo do orçamento não pode ser alterado';
  end if;

  if public.eh_chamada_direta() and (
       new.respondido_em is distinct from old.respondido_em
    or new.respondido_por is distinct from old.respondido_por
    or new.resposta_nome is distinct from old.resposta_nome
    or new.resposta_ip is distinct from old.resposta_ip
    or new.resposta_agente is distinct from old.resposta_agente
    or new.motivo_recusa is distinct from old.motivo_recusa
    or new.enviado_em is distinct from old.enviado_em
    or new.enviado_por is distinct from old.enviado_por
  ) then
    raise exception 'Dados da resposta do cliente não podem ser alterados';
  end if;

  if new.status is distinct from old.status then
    if not (
         (old.status = 'rascunho' and new.status = 'enviado')
      or (old.status = 'enviado' and new.status in ('substituido', 'aprovado', 'aprovado_parcial', 'recusado'))
    ) then
      raise exception 'Mudança de situação do orçamento não permitida';
    end if;
    if new.status in ('aprovado', 'aprovado_parcial', 'recusado') and public.eh_chamada_direta() then
      raise exception 'A resposta do cliente só pode ser registrada pelo link de aprovação ou em "Registrar resposta"';
    end if;
    if new.status = 'enviado' then
      if not exists (select 1 from public.orcamento_itens i where i.orcamento_id = new.id) then
        raise exception 'Inclua pelo menos um item antes de enviar';
      end if;
      select validade_orcamento_dias into v_dias from public.oficinas where id = new.oficina_id;
      if new.validade is null or new.validade < current_date then
        new.validade := current_date + v_dias;
      end if;
      new.enviado_em := now();
      new.enviado_por := auth.uid();
    end if;
  end if;

  -- Totais sempre recalculados a partir dos itens.
  select
    coalesce(sum(round(quantidade * preco_unitario - desconto, 2)) filter (where tipo = 'servico'), 0),
    coalesce(sum(round(quantidade * preco_unitario - desconto, 2)) filter (where tipo = 'peca'), 0),
    coalesce(sum(round(quantidade * preco_unitario - desconto, 2)) filter (where aprovado), 0)
  into new.total_servicos, new.total_pecas, v_aprovados
  from public.orcamento_itens where orcamento_id = new.id;
  v_subtotal := new.total_servicos + new.total_pecas;
  new.total := v_subtotal - new.desconto;
  if new.status = 'enviado' and new.status is distinct from old.status and new.total < 0 then
    raise exception 'O desconto é maior que o valor do orçamento';
  end if;
  new.total_aprovado := case new.status
    when 'aprovado' then new.total
    when 'aprovado_parcial' then
      round(v_aprovados - new.desconto * v_aprovados / nullif(v_subtotal, 0), 2)
    when 'recusado' then 0
    else null
  end;
  return new;
end;
$$;

create or replace function public.trocar_links_atendimento(p_atendimento uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token uuid := gen_random_uuid();
begin
  update public.atendimentos set token_publico = v_token where id = p_atendimento;
  perform set_config('follow.trocar_link', 'on', true);
  update public.orcamentos set token_publico = gen_random_uuid() where atendimento_id = p_atendimento;
  perform set_config('follow.trocar_link', '', true);
  return v_token;
end;
$$;
revoke execute on function public.trocar_links_atendimento(uuid) from public, anon, authenticated;

-- Pelo app: o balcão troca o link (enviado à pessoa errada, ou para reabrir um link expirado).
create or replace function public.revogar_links(p_atendimento uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.papel_atual() not in ('admin', 'atendente') or not exists (
    select 1 from public.atendimentos a where a.id = p_atendimento and a.oficina_id = public.oficina_atual()
  ) then
    raise exception 'Sem permissão para trocar o link deste atendimento';
  end if;
  update public.atendimentos set link_expirado_em = null where id = p_atendimento;
  return public.trocar_links_atendimento(p_atendimento);
end;
$$;
revoke execute on function public.revogar_links(uuid) from public, anon;
grant execute on function public.revogar_links(uuid) to authenticated;

-- Agendador: links de atendimentos encerrados e de horários passados há mais que a validade.
create or replace function public.expirar_links(p_oficina uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_total integer := 0;
  v_ag integer;
begin
  for r in
    select a.id
      from public.atendimentos a
      join public.oficinas o on o.id = a.oficina_id
     where a.status in ('entregue', 'cancelado')
       and a.link_expirado_em is null
       and coalesce(a.entregue_em, a.updated_at) < now() - make_interval(days => o.validade_links_dias)
       and (p_oficina is null or a.oficina_id = p_oficina)
  loop
    perform public.trocar_links_atendimento(r.id);
    update public.atendimentos set link_expirado_em = now() where id = r.id;
    v_total := v_total + 1;
  end loop;

  update public.agendamentos g
     set token_publico = gen_random_uuid(), link_expirado_em = now()
    from public.oficinas o
   where o.id = g.oficina_id
     and g.link_expirado_em is null
     and g.inicio < now() - make_interval(days => o.validade_links_dias)
     and (p_oficina is null or g.oficina_id = p_oficina);
  get diagnostics v_ag = row_count;
  return v_total + v_ag;
end;
$$;
revoke execute on function public.expirar_links(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Anonimização de clientes
-- ---------------------------------------------------------------------------
create or replace function public.anonimizar_cliente_interno(p_cliente uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('follow.anonimizar', 'on', true);
  update public.clientes
     set nome = 'Cliente anonimizado', documento = null, telefone = null, email = null,
         cep = null, endereco = null, observacoes = null, aceita_marketing = false,
         anonimizado_em = now()
   where id = p_cliente;
  perform set_config('follow.anonimizar', '', true);
  update public.agendamentos set nome = 'Cliente anonimizado', telefone = null where cliente_id = p_cliente;
  update public.pesquisas_satisfacao p set comentario = null
    from public.atendimentos a where a.id = p.atendimento_id and a.cliente_id = p_cliente;
  -- Os links deixam de abrir (mostravam nome e telefone).
  perform public.trocar_links_atendimento(a.id) from public.atendimentos a where a.cliente_id = p_cliente;
end;
$$;
revoke execute on function public.anonimizar_cliente_interno(uuid) from public, anon, authenticated;

-- Pelo app (pedido do titular): só o administrador, e sem atendimento em aberto.
create or replace function public.anonimizar_cliente(p_cliente uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.clientes;
begin
  select * into c from public.clientes where id = p_cliente and oficina_id = public.oficina_atual();
  if c.id is null or public.papel_atual() <> 'admin' then
    raise exception 'Só o administrador pode anonimizar clientes';
  end if;
  if c.anonimizado_em is not null then
    raise exception 'Cliente já anonimizado';
  end if;
  if exists (select 1 from public.atendimentos a where a.cliente_id = p_cliente and a.status not in ('entregue', 'cancelado')) then
    raise exception 'O cliente tem atendimento em aberto: entregue ou cancele antes de anonimizar';
  end if;
  perform public.anonimizar_cliente_interno(p_cliente);
end;
$$;
revoke execute on function public.anonimizar_cliente(uuid) from public, anon;
grant execute on function public.anonimizar_cliente(uuid) to authenticated;

-- Agendador: clientes sem movimento há anonimizar_inativos_anos (0 = desligado).
create or replace function public.anonimizar_clientes_inativos(p_oficina uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_total integer := 0;
begin
  for r in
    select c.id
      from public.clientes c
      join public.oficinas o on o.id = c.oficina_id
     where o.anonimizar_inativos_anos > 0
       and c.anonimizado_em is null
       and (p_oficina is null or c.oficina_id = p_oficina)
       and c.created_at < now() - make_interval(years => o.anonimizar_inativos_anos)
       and not exists (
         select 1 from public.atendimentos a
          where a.cliente_id = c.id
            and (a.status not in ('entregue', 'cancelado')
                 or greatest(a.created_at, coalesce(a.entregue_em, a.created_at)) >= now() - make_interval(years => o.anonimizar_inativos_anos))
       )
       and not exists (
         select 1 from public.agendamentos g
          where g.cliente_id = c.id and g.inicio >= now() - make_interval(years => o.anonimizar_inativos_anos)
       )
  loop
    perform public.anonimizar_cliente_interno(r.id);
    v_total := v_total + 1;
  end loop;
  return v_total;
end;
$$;
revoke execute on function public.anonimizar_clientes_inativos(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Fotos e vídeos depois do prazo de guarda
-- ---------------------------------------------------------------------------
-- Quem pode: o administrador para a própria oficina (botão em Ajustes) ou o servidor
-- (service role, rotina diária). Os arquivos são removidos pela API do Storage; depois
-- `marcar_midia_removida` registra a data nos atendimentos que ficaram sem arquivos.
create or replace function public.pode_gerir_privacidade(p_oficina uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case when auth.uid() is null then true
              else public.papel_atual() = 'admin' and p_oficina is not distinct from public.oficina_atual() end
$$;
revoke execute on function public.pode_gerir_privacidade(uuid) from public, anon;

create or replace function public.atendimentos_midia_vencida(p_oficina uuid default null)
returns table (atendimento_id uuid, oficina_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.oficina_id
    from public.atendimentos a
    join public.oficinas o on o.id = a.oficina_id
   where a.status in ('entregue', 'cancelado')
     and not a.reter_midia
     and a.midia_removida_em is null
     and coalesce(a.entregue_em, a.updated_at) < now() - make_interval(months => o.retencao_midia_meses)
     and (p_oficina is null or a.oficina_id = p_oficina)
$$;
revoke execute on function public.atendimentos_midia_vencida(uuid) from public, anon, authenticated;

create or replace function public.midias_vencidas(p_oficina uuid default null, p_limite integer default 500)
returns setof text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.pode_gerir_privacidade(p_oficina) then
    raise exception 'Sem permissão';
  end if;
  return query
    select s.name
      from public.atendimentos_midia_vencida(p_oficina) v
      join storage.objects s
        on s.bucket_id = 'checklists'
       and (s.name like v.oficina_id::text || '/servico/' || v.atendimento_id::text || '/%'
            or (split_part(s.name, '/', 1) = v.oficina_id::text
                and split_part(s.name, '/', 2) in (select c.id::text from public.checklists c where c.atendimento_id = v.atendimento_id)))
     where not exists (select 1 from public.checklists c where c.atendimento_id = v.atendimento_id and c.assinatura_path = s.name)
     order by s.name
     limit least(greatest(coalesce(p_limite, 500), 1), 1000);
end;
$$;
revoke execute on function public.midias_vencidas(uuid, integer) from public, anon;
grant execute on function public.midias_vencidas(uuid, integer) to authenticated, service_role;

create or replace function public.marcar_midia_removida(p_oficina uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  if not public.pode_gerir_privacidade(p_oficina) then
    raise exception 'Sem permissão';
  end if;
  update public.atendimentos a
     set midia_removida_em = now()
    from public.atendimentos_midia_vencida(p_oficina) v
   where a.id = v.atendimento_id
     and not exists (
       select 1 from storage.objects s
        where s.bucket_id = 'checklists'
          and (s.name like v.oficina_id::text || '/servico/' || v.atendimento_id::text || '/%'
               or (split_part(s.name, '/', 1) = v.oficina_id::text
                   and split_part(s.name, '/', 2) in (select c.id::text from public.checklists c where c.atendimento_id = v.atendimento_id)))
          and not exists (select 1 from public.checklists c where c.atendimento_id = v.atendimento_id and c.assinatura_path = s.name)
     );
  get diagnostics v_total = row_count;
  return v_total;
end;
$$;
revoke execute on function public.marcar_midia_removida(uuid) from public, anon;
grant execute on function public.marcar_midia_removida(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Política de privacidade pública e identidade dos links
-- ---------------------------------------------------------------------------
create or replace function public.politica_privacidade(p_oficina uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'nome', o.nome, 'logo', o.logo, 'cor', o.cor_marca, 'telefone', o.telefone, 'email', o.email,
    'endereco', o.endereco, 'contato', o.privacidade_contato,
    'retencao_midia_meses', o.retencao_midia_meses, 'validade_links_dias', o.validade_links_dias,
    'anonimizar_inativos_anos', o.anonimizar_inativos_anos)
  from public.oficinas o
  where o.id = p_oficina
$$;
revoke execute on function public.politica_privacidade(uuid) from public;
grant execute on function public.politica_privacidade(uuid) to anon, authenticated;

create or replace function public.identidade_publica(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', o.id, 'nome', o.nome, 'logo', o.logo, 'cor', o.cor_marca, 'telefone', o.telefone,
                            'retencao_midia_meses', o.retencao_midia_meses)
  from public.oficinas o
  where o.id = coalesce(
    (select a.oficina_id from public.atendimentos a where a.token_publico = p_token),
    (select r.oficina_id from public.orcamentos r where r.token_publico = p_token),
    (select g.oficina_id from public.agendamentos g where g.token_publico = p_token),
    (select c.oficina_id from public.checklists c where c.token_assinatura = p_token)
  )
$$;
revoke execute on function public.identidade_publica(uuid) from public;
grant execute on function public.identidade_publica(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Agendador do banco (só no Supabase; no Postgres dos testes não há pg_cron)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    -- 3h23 e 3h33 de Brasília.
    perform cron.schedule('follow-expirar-links', '23 6 * * *', 'select public.expirar_links()');
    perform cron.schedule('follow-anonimizar-inativos', '33 6 * * *', 'select public.anonimizar_clientes_inativos()');
  end if;
end $$;
