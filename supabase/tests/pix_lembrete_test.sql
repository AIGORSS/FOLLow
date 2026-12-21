-- Pix no link do cliente e lembrete automático de revisão (roda depois do rls_test.sql, usando os dados dele).
\set ON_ERROR_STOP 1
set client_min_messages = warning;

create or replace function pg_temp.igual(obtido anyelement, esperado anyelement, descricao text) returns void language plpgsql as $$
begin
  if obtido is distinct from esperado then
    raise exception 'FALHOU: % (obtido %, esperado %)', descricao, obtido, esperado;
  end if;
  raise notice 'ok - %', descricao;
end $$;

create or replace function pg_temp.esperar_erro(sql text, trecho text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'FALHOU: esperava erro (%) em: %', trecho, sql;
exception when others then
  if sqlerrm like 'FALHOU:%' then raise; end if;
  if position(trecho in sqlerrm) = 0 then
    raise exception 'FALHOU: erro inesperado "%" em: %', sqlerrm, sql;
  end if;
end $$;

set client_min_messages = notice;
reset role;

-- Dados próprios (o rls_test.sql não deixa linhas): oficina, cliente, carro,
-- um atendimento em execução com orçamento aprovado de R$ 150 e um entregue (para a revisão).
select gen_random_uuid() as ofc, gen_random_uuid() as cli, gen_random_uuid() as veic,
       gen_random_uuid() as atd, gen_random_uuid() as token, gen_random_uuid() as entregue \gset
set session_replication_role = replica;
insert into public.oficinas (id, nome, acesso, cidade) values (:'ofc', 'Oficina Pix Teste', 'liberada', 'Curitiba');
insert into public.clientes (id, oficina_id, nome, email) values (:'cli', :'ofc', 'Maria Teste', 'maria@cliente.test');
insert into public.veiculos (id, oficina_id, cliente_id, placa) values (:'veic', :'ofc', :'cli', 'TST1A23');
insert into public.atendimentos (id, oficina_id, cliente_id, veiculo_id, numero, status, token_publico, created_at)
values (:'atd', :'ofc', :'cli', :'veic', 1, 'em_execucao', :'token', now() - interval '1 day');
insert into public.orcamentos (oficina_id, atendimento_id, versao, status, total_aprovado)
values (:'ofc', :'atd', 1, 'aprovado', 150);
insert into public.atendimentos (id, oficina_id, cliente_id, veiculo_id, numero, status, created_at, entregue_em)
values (:'entregue', :'ofc', :'cli', :'veic', 2, 'entregue', now() - interval '200 days', now() - interval '190 days');
-- O atendimento em execução é de outro carro do mesmo cliente (o "carro voltou" é testado no fim).
insert into public.veiculos (id, oficina_id, cliente_id, placa) values (gen_random_uuid(), :'ofc', :'cli', 'TST2B34');
update public.atendimentos set veiculo_id = (select id from public.veiculos where placa = 'TST2B34' and oficina_id = :'ofc')
 where id = :'atd';
set session_replication_role = origin;
select 150::numeric as saldo \gset
select pg_temp.igual(public.saldo_atendimento(:'atd'), 150::numeric, 'saldo = aprovado − pago');

-- Sem chave cadastrada, o link não mostra Pix.
update public.oficinas set pix_tipo = null, pix_chave = null where id = :'ofc';
set role anon;
select pg_temp.igual((select public.pix_publico(:'token')) is null, true, 'sem chave Pix, o link não mostra o QR');
reset role;

update public.oficinas set pix_tipo = 'email', pix_chave = 'pix@oficina.test', pix_cidade = 'Curitiba' where id = :'ofc';
select pg_temp.esperar_erro($$update public.oficinas set pix_tipo = null where pix_chave is not null$$, 'oficinas_pix_tipo_e_chave');

set role anon;
select pg_temp.igual((public.pix_publico(:'token') ->> 'chave'), 'pix@oficina.test', 'link mostra a chave da oficina');
select pg_temp.igual((public.pix_publico(:'token') ->> 'valor')::numeric, :'saldo'::numeric, 'valor do Pix é o saldo em aberto');
select pg_temp.igual((public.pix_publico(:'token') ->> 'cidade'), 'Curitiba', 'cidade do recebedor');
select pg_temp.igual((select public.pix_publico(gen_random_uuid())) is null, true, 'token desconhecido não mostra nada');

-- Cliente avisa que pagou: registro no histórico (visível no link) e só um aviso a cada 10 minutos.
select public.pix_informar_pagamento(:'token');
select public.pix_informar_pagamento(:'token') ->> 'repetido' as repetido \gset
select pg_temp.igual(:'repetido'::text, 'true'::text, 'segundo toque seguido não repete o aviso');
select pg_temp.esperar_erro(format('select public.pix_informar_pagamento(%L)', gen_random_uuid()), 'Link inválido');
reset role;

select pg_temp.igual((select count(*) from public.eventos_atendimento
                       where atendimento_id = :'atd' and texto like 'Cliente informou o pagamento por Pix%'), 1::bigint,
                     'histórico registra o Pix informado uma vez');
select pg_temp.igual((select pix_informado_valor from public.atendimentos where id = :'atd'), :'saldo'::numeric, 'guarda o valor informado');

-- Anônimo não lê nem mexe direto nas colunas novas.
set role anon;
select pg_temp.esperar_erro(format('update public.atendimentos set pix_informado_em = null where id = %L', :'atd'), 'permission denied');
reset role;

-- A oficina registra o pagamento: o aviso some e o link deixa de mostrar o Pix.
insert into public.pagamentos (oficina_id, atendimento_id, forma, valor) values (:'ofc', :'atd', 'pix', :'saldo');
select pg_temp.igual((select pix_informado_em from public.atendimentos where id = :'atd') is null, true, 'pagamento registrado limpa o aviso');
set role anon;
select pg_temp.igual((select public.pix_publico(:'token')) is null, true, 'quitado: o link não mostra mais o Pix');
reset role;

-- ---------------------------------------------------------------------------
-- Lembrete automático de revisão
-- ---------------------------------------------------------------------------
select :'ofc' as ofc2 \gset

update public.atendimentos
   set proxima_revisao_em = (now() at time zone 'America/Sao_Paulo')::date + 5, revisao_lembrada_em = null,
       revisao_auto_em = null, revisao_email_em = null
 where id = :'entregue';
update public.oficinas set lembrete_revisao_auto = false, lembrete_revisao_dias = 7, acesso = 'liberada' where id = :'ofc2';

select pg_temp.esperar_erro('set role authenticated; select public.lembretes_revisao_do_dia()', 'permission denied');
reset role;

select pg_temp.igual((select count(*) from public.lembretes_revisao_do_dia() l where l.atendimento_id = :'entregue'), 0::bigint,
                     'oficina sem lembrete automático: nada sai');

update public.oficinas set lembrete_revisao_auto = true, lembrete_revisao_dias = 3 where id = :'ofc2';
select pg_temp.igual((select count(*) from public.lembretes_revisao_do_dia() l where l.atendimento_id = :'entregue'), 0::bigint,
                     'revisão daqui a 5 dias com aviso 3 dias antes: ainda não');

update public.oficinas set lembrete_revisao_dias = 7 where id = :'ofc2';
create temp table saiu as select * from public.lembretes_revisao_do_dia();
select pg_temp.igual((select count(*) from saiu where atendimento_id = :'entregue'), 1::bigint, 'revisão dentro do prazo: lembrete sai');
select pg_temp.igual((select revisao_auto_em is not null from public.atendimentos where id = :'entregue'), true, 'marca o lembrete como processado');
select pg_temp.igual((select count(*) from public.lembretes_revisao_do_dia() l where l.atendimento_id = :'entregue'), 0::bigint,
                     'no dia seguinte não repete');

select public.registrar_emails_revisao(array[:'entregue']::uuid[]);
select pg_temp.igual((select revisao_email_em is not null from public.atendimentos where id = :'entregue'), true, 'registra o e-mail enviado');

-- Carro voltou depois da entrega: não lembra.
update public.atendimentos set revisao_auto_em = null where id = :'entregue';
set session_replication_role = replica;
insert into public.atendimentos (oficina_id, cliente_id, veiculo_id, numero, status)
values (:'ofc', :'cli', :'veic', 3, 'recebido');
set session_replication_role = origin;
select pg_temp.igual((select count(*) from public.lembretes_revisao_do_dia() l where l.atendimento_id = :'entregue'), 0::bigint,
                     'carro que voltou à oficina não recebe lembrete');

-- Limpa os dados do teste (o demo_test.sql escolhe a oficina com mais atendimentos).
set session_replication_role = replica;
delete from public.eventos_atendimento where oficina_id = :'ofc';
delete from public.pagamentos where oficina_id = :'ofc';
delete from public.orcamentos where oficina_id = :'ofc';
delete from public.atendimentos where oficina_id = :'ofc';
delete from public.veiculos where oficina_id = :'ofc';
delete from public.clientes where oficina_id = :'ofc';
delete from public.oficinas where id = :'ofc';
set session_replication_role = origin;
