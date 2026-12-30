-- Cobrança pelo Asaas: aviso de pagamento renova a licença uma vez só, mesmo repetido.
\set ON_ERROR_STOP 1
set client_min_messages = warning;

create or replace function pg_temp.igual(obtido anyelement, esperado anyelement, descricao text) returns void language plpgsql as $$
begin
  if obtido is distinct from esperado then
    raise exception 'FALHOU: % (obtido %, esperado %)', descricao, obtido, esperado;
  end if;
  raise notice 'ok - %', descricao;
end $$;

set client_min_messages = notice;
reset role;

select gen_random_uuid() as ofc \gset
insert into public.oficinas (id, nome, acesso, cnpj, email) values (:'ofc', 'Oficina Asaas Teste', 'liberada', '12345678000190', 'dono@asaas.test');
update public.planos set preco_mensal = 149 where padrao;
update public.oficinas set plano_id = (select id from public.planos where padrao),
       licenca_ate = public.hoje_brasil() + 3, em_teste = true where id = :'ofc';

select pg_temp.igual((public.asaas_dados_cobranca(:'ofc')->>'valor')::numeric, 149::numeric, 'valor do ciclo vem do plano');
select pg_temp.igual(public.asaas_dados_cobranca(:'ofc')->>'documento', '12345678000190', 'documento vem do CNPJ da oficina');
select pg_temp.igual((select count(*)::int from public.asaas_cobrancas_a_gerar() where oficina_id = :'ofc'), 1, 'vencendo sem cobrança: entra na lista');

select public.asaas_salvar_cliente(:'ofc', 'cus_teste', '12345678000190');
select public.asaas_registrar_cobranca(:'ofc', 'pay_teste1', 149, 1::smallint, public.hoje_brasil() + 3,
       'https://sandbox.asaas.com/i/teste1', 'automatica');
select pg_temp.igual((select count(*)::int from public.asaas_cobrancas_a_gerar() where oficina_id = :'ofc'), 0, 'com cobrança aberta: não gera outra');
select pg_temp.igual(public.asaas_dados_cobranca(:'ofc')->'aberta'->>'link', 'https://sandbox.asaas.com/i/teste1', 'cobrança aberta aparece para o servidor');

do $$ begin
  perform public.asaas_registrar_cobranca((select id from public.oficinas where nome = 'Oficina Asaas Teste'),
          'pay_teste2', 149, 1::smallint, public.hoje_brasil(), 'https://x.test/2', 'oficina');
  raise exception 'FALHOU: aceitou duas cobranças abertas';
exception when unique_violation then raise notice 'ok - uma cobrança aberta por oficina';
end $$;

select (select licenca_ate from public.oficinas where id = :'ofc') as antes \gset
select pg_temp.igual(public.asaas_processar_evento('evt_1', 'PAYMENT_OVERDUE', 'pay_teste1', 149, 'UNDEFINED', null), 'vencida', 'vencida');
select pg_temp.igual(public.asaas_processar_evento('evt_2', 'PAYMENT_CONFIRMED', 'pay_teste1', 149, 'PIX', public.hoje_brasil()), 'pago', 'pagamento confirmado');
select pg_temp.igual(public.asaas_processar_evento('evt_2', 'PAYMENT_CONFIRMED', 'pay_teste1', 149, 'PIX', public.hoje_brasil()), 'repetido', 'aviso repetido ignorado');
select pg_temp.igual(public.asaas_processar_evento('evt_3', 'PAYMENT_RECEIVED', 'pay_teste1', 149, 'PIX', public.hoje_brasil()), 'ja_pago', 'confirmado e depois recebido: paga uma vez');
select pg_temp.igual((select licenca_ate from public.oficinas where id = :'ofc'), (:'antes'::date + interval '1 month')::date, 'validade avançou 1 mês');
select pg_temp.igual((select em_teste from public.oficinas where id = :'ofc'), false, 'saiu do teste');
select pg_temp.igual((select count(*)::int from public.licenca_pagamentos where oficina_id = :'ofc'), 1, 'um pagamento registrado');
select pg_temp.igual((select forma from public.licenca_pagamentos where oficina_id = :'ofc'), 'pix', 'forma do pagamento');
select pg_temp.igual(public.asaas_processar_evento('evt_4', 'PAYMENT_CONFIRMED', 'pay_outro', 10, 'PIX', null), 'desconhecida', 'cobrança de fora do AutoSyn');
select pg_temp.igual(public.asaas_processar_evento('evt_5', 'PAYMENT_REFUNDED', 'pay_teste1', 149, 'PIX', null), 'estornada', 'estorno marcado');
select pg_temp.igual((select count(*)::int from public.licenca_eventos where oficina_id = :'ofc' and tipo = 'nota' and detalhe like 'Asaas: pagamento estornado%'), 1, 'estorno avisa no histórico');

-- Permissões: só o servidor.
select pg_temp.igual(has_function_privilege('authenticated', 'public.asaas_processar_evento(text,text,text,numeric,text,date)', 'execute'), false, 'oficina não processa aviso');
select pg_temp.igual(has_function_privilege('anon', 'public.asaas_dados_cobranca(uuid,integer)', 'execute'), false, 'visitante não lê dados de cobrança');
select pg_temp.igual(has_function_privilege('authenticated', 'public.licenca_registrar_pagamento_interno(uuid,numeric,smallint,date,text,text,uuid)', 'execute'), false, 'oficina não registra pagamento');
select pg_temp.igual(has_table_privilege('authenticated', 'public.asaas_cobrancas', 'select'), false, 'tabela de cobranças fechada');
select pg_temp.igual(has_function_privilege('service_role', 'public.asaas_processar_evento(text,text,text,numeric,text,date)', 'execute'), true, 'servidor processa aviso');

-- O que a oficina vê: só o admin, com a cobrança aberta e o preço de cada período.
select gen_random_uuid() as adm, gen_random_uuid() as mec \gset
insert into auth.users (id, email, email_confirmed_at) values (:'adm', 'adm@asaas.test', now()), (:'mec', 'mec@asaas.test', now());
insert into public.perfis (id, oficina_id, nome, email, papel) values
  (:'adm', :'ofc', 'Dono', 'adm@asaas.test', 'admin'), (:'mec', :'ofc', 'Mecânico', 'mec@asaas.test', 'mecanico');
select public.asaas_registrar_cobranca(:'ofc', 'pay_visto', 149, 1::smallint, public.hoje_brasil() + 3, 'https://sandbox.asaas.com/i/pay_visto', 'oficina');
set role authenticated;
select set_config('request.jwt.claim.sub', :'adm', false);
select pg_temp.igual((public.meu_pagamento() -> 'aberta' ->> 'link'), 'https://sandbox.asaas.com/i/pay_visto', 'admin vê a cobrança aberta');
select pg_temp.igual((public.meu_pagamento() -> 'valores' ->> '1')::numeric, 149::numeric, 'admin vê o preço mensal');
select pg_temp.igual((public.meu_pagamento() ->> 'tem_documento')::boolean, true, 'CNPJ da oficina serve para cobrar');
select set_config('request.jwt.claim.sub', :'mec', false);
select pg_temp.igual(public.meu_pagamento(), null::jsonb, 'mecânico não vê pagamento');
select set_config('request.jwt.claim.sub', '', false);
reset role;
delete from public.perfis where id in (:'adm', :'mec');
delete from auth.users where id in (:'adm', :'mec');

delete from public.oficinas where id = :'ofc';
update public.planos set preco_mensal = 0 where padrao;
