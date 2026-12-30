-- AutoSyn · Cobrança da assinatura pelo Asaas
-- A oficina paga a mensalidade numa página do Asaas (Pix, boleto ou cartão). O Asaas avisa o AutoSyn
-- pelo webhook (/api/asaas/webhook) e a licença avança sozinha, pelo mesmo caminho do pagamento
-- registrado à mão no painel. Perto do vencimento, a rotina diária gera a cobrança e o Asaas manda
-- o link por e-mail/SMS. Só a chave do servidor (service_role) chama as funções asaas_*.

-- ---------------------------------------------------------------------------
-- Tabelas (só o servidor lê e grava)
-- ---------------------------------------------------------------------------
create table public.asaas_clientes (
  oficina_id uuid primary key references public.oficinas (id) on delete cascade,
  cliente_id text not null unique check (length(cliente_id) between 1 and 60),
  documento  text not null check (documento ~ '^([0-9]{11}|[0-9]{14})$'),
  created_at timestamptz not null default now()
);

create table public.asaas_cobrancas (
  id            uuid primary key default gen_random_uuid(),
  oficina_id    uuid not null references public.oficinas (id) on delete cascade,
  asaas_id      text not null unique check (length(asaas_id) between 1 and 60),
  valor         numeric(10, 2) not null check (valor > 0),
  meses         smallint not null check (meses between 1 and 36),
  vencimento    date not null,
  status        text not null default 'pendente'
    check (status in ('pendente', 'vencida', 'pago', 'cancelada', 'estornada')),
  link          text not null check (link ~ '^https://'),
  forma         text,
  pago_em       date,
  origem        text not null default 'oficina' check (origem in ('oficina', 'automatica', 'plataforma')),
  criada_por    uuid references auth.users (id) on delete set null,
  pagamento_id  uuid references public.licenca_pagamentos (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
-- No máximo uma cobrança em aberto por oficina (evita cobrar duas vezes o mesmo mês).
create unique index asaas_cobrancas_uma_aberta on public.asaas_cobrancas (oficina_id) where status in ('pendente', 'vencida');
create index asaas_cobrancas_oficina_idx on public.asaas_cobrancas (oficina_id, created_at desc);
create trigger asaas_cobrancas_updated_at before update on public.asaas_cobrancas
  for each row execute function public.tocar_updated_at();

-- Avisos recebidos do Asaas: o Asaas pode mandar o mesmo aviso mais de uma vez.
create table public.asaas_eventos (
  id          text primary key check (length(id) between 1 and 100),
  evento      text not null,
  asaas_id    text,
  resultado   text,
  recebido_em timestamptz not null default now()
);
create index asaas_eventos_recebido_idx on public.asaas_eventos (recebido_em);

alter table public.asaas_clientes enable row level security;
alter table public.asaas_cobrancas enable row level security;
alter table public.asaas_eventos enable row level security;
revoke all on public.asaas_clientes, public.asaas_cobrancas, public.asaas_eventos from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Pagamento da licença: um caminho só, para o painel e para o Asaas
-- ---------------------------------------------------------------------------
create or replace function public.licenca_registrar_pagamento_interno(
  p_oficina uuid, p_valor numeric, p_meses smallint, p_pago_em date, p_forma text, p_observacao text, p_autor uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.oficinas;
  c public.plataforma_config;
  v_base date;
  v_nova date;
  v_id uuid;
  v_ind public.oficinas;
  v_ind_nova date;
begin
  perform set_config('autosyn.plataforma', 'on', true);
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
          nullif(trim(coalesce(p_observacao, '')), ''), o.licenca_ate, v_nova, p_autor)
  returning id into v_id;
  update public.oficinas set licenca_ate = v_nova, em_teste = false, cobrado_em = null where id = p_oficina;
  insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor)
  values (p_oficina, 'pagamento',
          'Pagamento de R$ ' || to_char(p_valor, 'FM999G999G990D00') || ' (' || p_meses || case when p_meses = 1 then ' mês' else ' meses' end
            || ') · válida até ' || to_char(v_nova, 'DD/MM/YYYY')
            || case when p_observacao is not null then ' · ' || left(p_observacao, 200) else '' end, p_autor);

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
              || coalesce(' · válida até ' || to_char(v_ind_nova, 'DD/MM/YYYY'), ''), p_autor);
      perform public.push_avisar(v_ind.id, '{admin}', null, 'Você ganhou ' || c.indicacao_meses
              || case when c.indicacao_meses = 1 then ' mês' else ' meses' end || ' grátis no AutoSyn 🎉',
              'A oficina ' || o.nome || ' que você indicou virou cliente. Obrigado!', '/ajustes#plano', 'indicacao-' || o.id);
    end if;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.licenca_registrar_pagamento_interno(uuid, numeric, smallint, date, text, text, uuid)
  from public, anon, authenticated;

-- O registro à mão no painel continua igual por fora (mesmos parâmetros e retorno).
create or replace function public.plataforma_registrar_pagamento(
  p_oficina uuid, p_valor numeric, p_meses smallint, p_pago_em date, p_forma text, p_observacao text default null
)
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.exigir_admin_plataforma();
  v_id := public.licenca_registrar_pagamento_interno(p_oficina, p_valor, p_meses, p_pago_em, p_forma, p_observacao, auth.uid());
  return (select validade_nova from public.licenca_pagamentos where id = v_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Funções do servidor (Asaas)
-- ---------------------------------------------------------------------------

-- O que o servidor precisa para cobrar a oficina: contato, documento, valor do ciclo e a cobrança aberta.
create or replace function public.asaas_dados_cobranca(p_oficina uuid, p_meses integer default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'oficina_id', o.id,
    'nome', o.nome,
    'email', coalesce(nullif(trim(o.email), ''),
                      (select p.email from public.perfis p where p.oficina_id = o.id and p.ativo and p.papel = 'admin'
                        and p.email is not null order by p.created_at limit 1)),
    'telefone', regexp_replace(coalesce(o.responsavel_telefone, o.telefone, ''), '[^0-9]', '', 'g'),
    'documento', coalesce(ac.documento, o.cnpj),
    'cliente_id', ac.cliente_id,
    'meses', coalesce(p_meses, o.ciclo_meses, 1),
    'valor', public.valor_ciclo(o.id, coalesce(p_meses, o.ciclo_meses, 1)),
    'licenca_ate', o.licenca_ate,
    'acesso', o.acesso,
    'aberta', (select jsonb_build_object('asaas_id', c.asaas_id, 'valor', c.valor, 'meses', c.meses,
                                         'vencimento', c.vencimento, 'status', c.status, 'link', c.link)
                 from public.asaas_cobrancas c where c.oficina_id = o.id and c.status in ('pendente', 'vencida'))
  )
  from public.oficinas o
  left join public.asaas_clientes ac on ac.oficina_id = o.id
  where o.id = p_oficina
$$;

create or replace function public.asaas_salvar_cliente(p_oficina uuid, p_cliente text, p_documento text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.asaas_clientes (oficina_id, cliente_id, documento)
  values (p_oficina, p_cliente, p_documento)
  on conflict (oficina_id) do update set cliente_id = excluded.cliente_id, documento = excluded.documento
$$;

create or replace function public.asaas_registrar_cobranca(
  p_oficina uuid, p_asaas_id text, p_valor numeric, p_meses smallint, p_vencimento date, p_link text,
  p_origem text, p_autor uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('autosyn.plataforma', 'on', true);
  insert into public.asaas_cobrancas (oficina_id, asaas_id, valor, meses, vencimento, link, origem, criada_por)
  values (p_oficina, p_asaas_id, p_valor, p_meses, p_vencimento, p_link, p_origem, p_autor);
  insert into public.licenca_eventos (oficina_id, tipo, detalhe, autor)
  values (p_oficina, 'cobranca',
          'Cobrança Asaas de R$ ' || to_char(p_valor, 'FM999G999G990D00') || ' (' || p_meses
            || case when p_meses = 1 then ' mês' else ' meses' end || ') · vence ' || to_char(p_vencimento, 'DD/MM/YYYY')
            || case p_origem when 'automatica' then ' · gerada sozinha' when 'oficina' then ' · pedida pela oficina' else '' end,
          p_autor);
end;
$$;

-- Aviso do Asaas. Devolve o que foi feito ('pago', 'repetido', 'desconhecida', ...). Nunca paga duas vezes.
create or replace function public.asaas_processar_evento(
  p_evento_id text, p_evento text, p_asaas_id text, p_valor numeric, p_forma text, p_pago_em date
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.asaas_cobrancas;
  v_resultado text;
  v_pag uuid;
  v_forma text;
begin
  perform set_config('autosyn.plataforma', 'on', true);
  insert into public.asaas_eventos (id, evento, asaas_id) values (p_evento_id, p_evento, p_asaas_id)
  on conflict (id) do nothing;
  if not found then
    return 'repetido';
  end if;

  select * into c from public.asaas_cobrancas where asaas_id = p_asaas_id for update;
  if not found then
    v_resultado := 'desconhecida';
  elsif p_evento in ('PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED') then
    if c.status = 'pago' then
      v_resultado := 'ja_pago';
    else
      v_forma := case p_forma when 'PIX' then 'pix' when 'BOLETO' then 'boleto'
                              when 'CREDIT_CARD' then 'cartao' when 'DEBIT_CARD' then 'cartao' else 'outro' end;
      v_pag := public.licenca_registrar_pagamento_interno(
        c.oficina_id, c.valor, c.meses, coalesce(p_pago_em, public.hoje_brasil()), v_forma, 'Asaas ' || c.asaas_id, null);
      update public.asaas_cobrancas
         set status = 'pago', forma = v_forma, pago_em = coalesce(p_pago_em, public.hoje_brasil()), pagamento_id = v_pag
       where id = c.id;
      perform public.push_avisar(c.oficina_id, '{admin}', null, 'Pagamento recebido ✅',
              'Obrigado! Sua assinatura do AutoSyn foi renovada.', '/ajustes#plano', 'asaas-pago-' || c.asaas_id);
      v_resultado := 'pago';
    end if;
  elsif p_evento = 'PAYMENT_OVERDUE' then
    update public.asaas_cobrancas set status = 'vencida' where id = c.id and status = 'pendente';
    v_resultado := 'vencida';
  elsif p_evento in ('PAYMENT_DELETED', 'PAYMENT_BANK_SLIP_CANCELLED') then
    update public.asaas_cobrancas set status = 'cancelada' where id = c.id and status in ('pendente', 'vencida');
    v_resultado := 'cancelada';
  elsif p_evento = 'PAYMENT_RESTORED' then
    update public.asaas_cobrancas set status = 'pendente' where id = c.id and status = 'cancelada'
      and not exists (select 1 from public.asaas_cobrancas x where x.oficina_id = c.oficina_id and x.status in ('pendente', 'vencida'));
    v_resultado := 'restaurada';
  elsif p_evento in ('PAYMENT_REFUNDED', 'PAYMENT_CHARGEBACK_REQUESTED', 'PAYMENT_CHARGEBACK_DISPUTE') then
    -- A validade não volta sozinha: o dono da plataforma decide no painel.
    update public.asaas_cobrancas set status = 'estornada' where id = c.id;
    insert into public.licenca_eventos (oficina_id, tipo, detalhe)
    values (c.oficina_id, 'nota', 'Asaas: ' || case when p_evento = 'PAYMENT_REFUNDED' then 'pagamento estornado'
                                                     else 'contestação no cartão' end
            || ' (' || c.asaas_id || '). Confira a validade da licença.');
    v_resultado := 'estornada';
  else
    v_resultado := 'ignorado';
  end if;

  update public.asaas_eventos set resultado = v_resultado where id = p_evento_id;
  return v_resultado;
end;
$$;

-- Oficinas que precisam de cobrança agora: vence (ou acaba o teste) dentro do prazo de aviso,
-- têm preço e não têm cobrança em aberto.
create or replace function public.asaas_cobrancas_a_gerar()
returns table (oficina_id uuid, meses integer, vencimento date)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, coalesce(o.ciclo_meses, 1)::integer,
         greatest(o.licenca_ate, public.hoje_brasil() + 3)
  from public.oficinas o
  cross join public.plataforma_config cfg
  where o.acesso = 'liberada' and not o.bloqueada and coalesce(o.demo, false) = false
    and o.licenca_ate is not null
    and o.licenca_ate - public.hoje_brasil() between 0 and cfg.avisar_dias
    and public.valor_ciclo(o.id, coalesce(o.ciclo_meses, 1)) > 0
    and not exists (select 1 from public.asaas_cobrancas c where c.oficina_id = o.id and c.status in ('pendente', 'vencida'))
  order by o.licenca_ate
  limit 50
$$;

-- Limpa avisos com mais de 90 dias.
create or replace function public.asaas_limpar_eventos()
returns integer
language sql
security definer
set search_path = ''
as $$
  with x as (delete from public.asaas_eventos where recebido_em < now() - interval '90 days' returning 1)
  select count(*)::integer from x
$$;

-- Pagamento visto pela oficina (só quem administra): cobrança em aberto, preço de cada período
-- e se já há CPF/CNPJ para cobrar.
create or replace function public.meu_pagamento()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'ciclo', o.ciclo_meses,
    'tem_documento', coalesce(ac.documento, o.cnpj) is not null,
    'valores', jsonb_build_object('1', public.valor_ciclo(o.id, 1), '3', public.valor_ciclo(o.id, 3),
                                  '6', public.valor_ciclo(o.id, 6), '12', public.valor_ciclo(o.id, 12)),
    'aberta', (select jsonb_build_object('valor', c.valor, 'meses', c.meses, 'vencimento', c.vencimento, 'status', c.status, 'link', c.link)
                 from public.asaas_cobrancas c where c.oficina_id = o.id and c.status in ('pendente', 'vencida'))
  )
  from public.oficinas o
  left join public.asaas_clientes ac on ac.oficina_id = o.id
  where o.id = public.oficina_atual() and public.papel_atual() = 'admin' and public.suporte_oficina() is null
$$;

revoke execute on function public.asaas_dados_cobranca(uuid, integer), public.asaas_salvar_cliente(uuid, text, text),
  public.asaas_registrar_cobranca(uuid, text, numeric, smallint, date, text, text, uuid),
  public.asaas_processar_evento(text, text, text, numeric, text, date), public.asaas_cobrancas_a_gerar(),
  public.asaas_limpar_eventos(), public.meu_pagamento()
  from public, anon, authenticated;
grant execute on function public.asaas_dados_cobranca(uuid, integer), public.asaas_salvar_cliente(uuid, text, text),
  public.asaas_registrar_cobranca(uuid, text, numeric, smallint, date, text, text, uuid),
  public.asaas_processar_evento(text, text, text, numeric, text, date), public.asaas_cobrancas_a_gerar(),
  public.asaas_limpar_eventos(), public.licenca_registrar_pagamento_interno(uuid, numeric, smallint, date, text, text, uuid)
  to service_role;
grant execute on function public.meu_pagamento() to authenticated;

-- Painel: cobranças Asaas de uma oficina.
create or replace function public.plataforma_asaas_cobrancas(p_oficina uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin_plataforma();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'asaas_id', c.asaas_id, 'valor', c.valor, 'meses', c.meses, 'vencimento', c.vencimento, 'status', c.status,
      'forma', c.forma, 'pago_em', c.pago_em, 'origem', c.origem, 'link', c.link, 'criada_em', c.created_at)
      order by c.created_at desc)
    from (select * from public.asaas_cobrancas where oficina_id = p_oficina order by created_at desc limit 24) c), '[]'::jsonb);
end;
$$;
revoke execute on function public.plataforma_asaas_cobrancas(uuid) from public, anon;
grant execute on function public.plataforma_asaas_cobrancas(uuid) to authenticated;
