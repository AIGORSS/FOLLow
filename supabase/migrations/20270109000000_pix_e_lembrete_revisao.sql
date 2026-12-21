-- =============================================================================
-- 1. Pix no link do cliente: a oficina cadastra a chave; o link de acompanhamento
--    mostra o QR Code e o "copia e cola" com o valor que falta pagar.
--    O código é gerado no servidor do app (BR Code estático, sem intermediário).
-- 2. Cliente avisa "já paguei": vira registro no histórico e aviso para a oficina conferir.
-- 3. Lembrete automático de revisão: todo dia de manhã, os lembretes que chegaram
--    na data escolhida pela oficina saem por e-mail (quando há e-mail) e a equipe
--    recebe um aviso para mandar pelo WhatsApp com um toque.
-- =============================================================================

alter table public.oficinas
  add column pix_tipo   text check (pix_tipo is null or pix_tipo in ('cpf', 'cnpj', 'telefone', 'email', 'aleatoria')),
  add column pix_chave  text check (pix_chave is null or length(pix_chave) between 5 and 77),
  add column pix_nome   text check (pix_nome is null or length(trim(pix_nome)) between 1 and 60),
  add column pix_cidade text check (pix_cidade is null or length(trim(pix_cidade)) between 1 and 60),
  add column lembrete_revisao_auto boolean not null default false,
  add column lembrete_revisao_dias smallint not null default 7 check (lembrete_revisao_dias between 0 and 30),
  add constraint oficinas_pix_tipo_e_chave check ((pix_tipo is null) = (pix_chave is null));

comment on column public.oficinas.pix_chave is 'Chave Pix para o cliente pagar pelo link de acompanhamento (QR Code com o valor em aberto).';
comment on column public.oficinas.pix_nome is 'Nome do recebedor no Pix (como no banco). Vazio: usa o nome da oficina.';
comment on column public.oficinas.lembrete_revisao_auto is 'Lembrar a revisão automaticamente: e-mail ao cliente e aviso à equipe no dia escolhido.';
comment on column public.oficinas.lembrete_revisao_dias is 'Quantos dias antes da revisão prevista o lembrete automático sai.';

alter table public.atendimentos
  add column pix_informado_em    timestamptz,
  add column pix_informado_valor numeric(12,2),
  add column revisao_auto_em     timestamptz,
  add column revisao_email_em    timestamptz;

comment on column public.atendimentos.pix_informado_em is 'Quando o cliente avisou, pelo link, que pagou por Pix (a oficina confere no extrato).';
comment on column public.atendimentos.revisao_auto_em is 'Quando o lembrete automático de revisão foi processado (aviso à equipe).';
comment on column public.atendimentos.revisao_email_em is 'Quando o lembrete de revisão saiu por e-mail para o cliente.';

-- Valor em aberto do atendimento: aprovado nos orçamentos menos o que já foi pago.
create or replace function public.saldo_atendimento(p_atendimento uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select round(
    coalesce((select sum(o.total_aprovado) from public.orcamentos o
               where o.atendimento_id = p_atendimento and o.status in ('aprovado', 'aprovado_parcial')), 0)
    - coalesce((select sum(p.valor) from public.pagamentos p where p.atendimento_id = p_atendimento), 0), 2);
$$;
revoke execute on function public.saldo_atendimento(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Pix no link de acompanhamento
-- ---------------------------------------------------------------------------
create or replace function public.pix_publico(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'chave', f.pix_chave,
    'nome', coalesce(nullif(trim(f.pix_nome), ''), f.nome),
    'cidade', coalesce(nullif(trim(f.pix_cidade), ''), f.cidade, ''),
    'valor', s.saldo,
    'numero', a.numero,
    'informado_em', a.pix_informado_em,
    'informado_valor', a.pix_informado_valor)
  from public.atendimentos a
  join public.oficinas f on f.id = a.oficina_id
  cross join lateral (select public.saldo_atendimento(a.id) as saldo) s
  where a.token_publico = p_token
    and a.status <> 'cancelado'
    and f.pix_chave is not null
    and s.saldo > 0
$$;
revoke execute on function public.pix_publico(uuid) from public;
grant execute on function public.pix_publico(uuid) to anon, authenticated;

-- O cliente avisa que pagou. Não muda o financeiro: a oficina confere e registra o pagamento.
create or replace function public.pix_informar_pagamento(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  v_saldo numeric;
begin
  select at.id, at.oficina_id, at.numero, at.pix_informado_em, at.status, f.pix_chave
    into a
    from public.atendimentos at
    join public.oficinas f on f.id = at.oficina_id
   where at.token_publico = p_token
   for update of at;
  if not found or a.pix_chave is null or a.status = 'cancelado' then
    raise exception 'Link inválido' using errcode = 'P0002';
  end if;
  v_saldo := public.saldo_atendimento(a.id);
  if v_saldo <= 0 then
    return jsonb_build_object('ok', true, 'saldo', 0);
  end if;
  -- Um aviso a cada 10 minutos basta (toques repetidos não enchem o histórico).
  if a.pix_informado_em is not null and a.pix_informado_em > now() - interval '10 minutes' then
    return jsonb_build_object('ok', true, 'repetido', true);
  end if;

  update public.atendimentos set pix_informado_em = now(), pix_informado_valor = v_saldo where id = a.id;
  insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto, publico, autor_id)
  values (a.oficina_id, a.id, 'comentario',
          'Cliente informou o pagamento por Pix de R$ ' || replace(to_char(v_saldo, 'FM999G999G990D00'), ',', '.') || ' (aguardando conferência da oficina).',
          true, null);
  perform public.push_avisar(
    a.oficina_id, array['admin', 'atendente']::public.papel_usuario[], null,
    'Pix informado pelo cliente', public.push_carro(a.id) || ' · confira no extrato e registre o pagamento',
    '/atendimentos/' || a.id || '?aba=entrega', 'pix-' || a.id);
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.pix_informar_pagamento(uuid) from public;
grant execute on function public.pix_informar_pagamento(uuid) to anon, authenticated;

-- Quando a oficina registra um pagamento, o aviso de "Pix informado" sai da tela.
create or replace function public.pix_limpar_informado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.atendimentos set pix_informado_em = null, pix_informado_valor = null
   where id = new.atendimento_id and pix_informado_em is not null;
  return new;
end;
$$;
revoke execute on function public.pix_limpar_informado() from public, anon, authenticated;
create trigger pagamentos_limpa_pix_informado
  after insert on public.pagamentos
  for each row execute function public.pix_limpar_informado();

-- ---------------------------------------------------------------------------
-- Lembrete automático de revisão (chamado pelo servidor uma vez por dia)
-- Marca os lembretes do dia, avisa a equipe e devolve quem tem e-mail para o servidor enviar.
-- ---------------------------------------------------------------------------
create or replace function public.lembretes_revisao_do_dia(p_hoje date default null)
returns table (
  atendimento_id uuid, oficina_id uuid, oficina text, oficina_telefone text, agenda_link text,
  cliente text, email text, placa text, veiculo text, revisao_em date, revisao_km integer
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_hoje date := coalesce(p_hoje, (now() at time zone 'America/Sao_Paulo')::date);
  r record;
begin
  create temp table if not exists pg_temp.lembretes_do_dia (id uuid primary key) on commit drop;
  truncate pg_temp.lembretes_do_dia;

  insert into pg_temp.lembretes_do_dia (id)
  select a.id
    from public.atendimentos a
    join public.oficinas f on f.id = a.oficina_id
    join public.clientes c on c.id = a.cliente_id
   where f.lembrete_revisao_auto
     and f.acesso = 'liberada'
     and not f.demo
     and a.status = 'entregue'
     and a.revisao_lembrada_em is null
     and a.revisao_auto_em is null
     and a.proxima_revisao_em is not null
     and a.proxima_revisao_em between v_hoje - 45 and v_hoje + f.lembrete_revisao_dias
     and c.anonimizado_em is null
     -- O carro voltou depois dessa entrega? Então a revisão já foi tratada.
     and not exists (
       select 1 from public.atendimentos b
        where b.veiculo_id = a.veiculo_id and b.status <> 'cancelado' and b.created_at > a.entregue_em);

  update public.atendimentos a set revisao_auto_em = now()
    from pg_temp.lembretes_do_dia l where a.id = l.id;

  -- Um aviso por oficina para a equipe (balcão e dono).
  for r in
    select a.oficina_id, count(*) as n
      from public.atendimentos a join pg_temp.lembretes_do_dia l on l.id = a.id
     group by a.oficina_id
  loop
    perform public.push_avisar(
      r.oficina_id, array['admin', 'atendente']::public.papel_usuario[], null,
      case when r.n = 1 then '1 lembrete de revisão para hoje' else r.n || ' lembretes de revisão para hoje' end,
      'A mensagem já está pronta: toque para mandar pelo WhatsApp.',
      '/pos-venda#revisao', 'revisao-' || v_hoje);
  end loop;

  return query
  select a.id, f.id, f.nome, f.telefone,
         case when f.agenda_online then f.agenda_link end,
         c.nome, nullif(trim(c.email), ''), v.placa,
         nullif(trim(concat_ws(' ', v.marca, v.modelo)), ''),
         a.proxima_revisao_em, a.proxima_revisao_km
    from pg_temp.lembretes_do_dia l
    join public.atendimentos a on a.id = l.id
    join public.oficinas f on f.id = a.oficina_id
    join public.clientes c on c.id = a.cliente_id
    join public.veiculos v on v.id = a.veiculo_id;
end;
$$;
revoke execute on function public.lembretes_revisao_do_dia(date) from public, anon, authenticated;
grant execute on function public.lembretes_revisao_do_dia(date) to service_role;

-- O servidor registra os e-mails que saíram.
create or replace function public.registrar_emails_revisao(p_atendimentos uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.atendimentos set revisao_email_em = now()
   where id = any (coalesce(p_atendimentos, '{}')) and revisao_email_em is null;
$$;
revoke execute on function public.registrar_emails_revisao(uuid[]) from public, anon, authenticated;
grant execute on function public.registrar_emails_revisao(uuid[]) to service_role;

-- Demonstração: a oficina modelo tem uma chave Pix fictícia para o QR Code aparecer.
update public.oficinas
   set pix_tipo = 'aleatoria', pix_chave = '7d9f0c52-1b6e-4c1a-9e3f-5a2b8c4d6e10', pix_cidade = 'Sao Paulo',
       lembrete_revisao_auto = true
 where id = 'de4f0000-0000-4000-a000-000000000001' and demo_modelo;
