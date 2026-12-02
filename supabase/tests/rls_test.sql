-- Testes de RLS. Rode com: npm run test:db
\set ON_ERROR_STOP 1
set client_min_messages = warning;

create or replace function pg_temp.como(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), false);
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

create or replace function pg_temp.igual(obtido bigint, esperado bigint, descricao text) returns void language plpgsql as $$
begin
  if obtido is distinct from esperado then
    raise exception 'FALHOU: % (obtido %, esperado %)', descricao, obtido, esperado;
  end if;
  raise notice 'ok - %', descricao;
end $$;

insert into auth.users values
  ('00000000-0000-0000-0000-00000000000a', 'ana@oficina-a.com', now()),
  ('00000000-0000-0000-0000-00000000000b', 'bruno@oficina-b.com', now()),
  ('00000000-0000-0000-0000-00000000000c', 'mec@oficina-a.com', now()),
  ('00000000-0000-0000-0000-00000000000d', 'nao.confirmado@x.com', null);

set client_min_messages = notice;
set role authenticated;

-- Onboarding
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.criar_oficina('Oficina A', 'Ana') \gset ofa_
select pg_temp.esperar_erro($$select public.criar_oficina('Outra', 'Ana')$$, 'já pertence');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select public.criar_oficina('Oficina B', 'Bruno');
select pg_temp.como(null);
select pg_temp.esperar_erro($$select public.criar_oficina('X', 'Y')$$, 'Não autenticado');

-- Admin A convida mecânico
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.convites (oficina_id, email, nome, papel)
  select oficina_id, 'mec@oficina-a.com', 'Carlos', 'mecanico' from public.perfis where id = auth.uid();
insert into public.convites (oficina_id, email, papel)
  select oficina_id, 'nao.confirmado@x.com', 'atendente' from public.perfis where id = auth.uid();

-- Admin B não vê convites de A
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.convites), 0, 'admin B não vê convites da oficina A');

-- E-mail não confirmado não aceita
select pg_temp.como('00000000-0000-0000-0000-00000000000d');
select pg_temp.igual((select count(*) from public.convite_pendente()), 0, 'convite oculto sem e-mail confirmado');
select pg_temp.esperar_erro($$select public.aceitar_convite('X')$$, 'Confirme seu e-mail');

-- Mecânico aceita
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.igual((select count(*) from public.convite_pendente()), 1, 'mecânico vê convite pendente');
select public.aceitar_convite('');
select pg_temp.igual((select count(*) from public.perfis where papel = 'mecanico' and nome = 'Carlos'), 1, 'mecânico entrou na oficina A com nome do convite');

-- Atendente A cria cliente e veículo
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.clientes (oficina_id, nome, documento, telefone)
  values (public.oficina_atual(), 'João da Silva', '52998224725', '11999998888');
insert into public.veiculos (oficina_id, cliente_id, placa, marca, modelo)
  select public.oficina_atual(), id, 'ABC1D23', 'Fiat', 'Uno' from public.clientes;
select pg_temp.esperar_erro($$insert into public.veiculos (oficina_id, cliente_id, placa)
  select public.oficina_atual(), id, 'abc-1234' from public.clientes$$, 'check constraint');

-- Isolamento: B não vê nada de A e não consegue inserir na oficina A
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.clientes), 0, 'oficina B não vê clientes de A');
select pg_temp.igual((select count(*) from public.veiculos), 0, 'oficina B não vê veículos de A');
select pg_temp.igual((select count(*) from public.perfis), 1, 'oficina B só vê o próprio perfil');
select pg_temp.esperar_erro(format($$insert into public.clientes (oficina_id, nome) values (%L, 'Invasor')$$, :'ofa_criar_oficina'), 'row-level security');
update public.clientes set nome = 'Hackeado';
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from public.clientes where nome = 'João da Silva'), 1, 'update de B não afetou clientes de A');

-- B não consegue usar cliente de A no próprio veículo (trigger)
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
insert into public.clientes (oficina_id, nome) values (public.oficina_atual(), 'Cliente B');
reset role;
select id as cli_a from public.clientes where nome = 'João da Silva' \gset
set role authenticated;
select pg_temp.esperar_erro(format($$insert into public.veiculos (oficina_id, cliente_id, placa) values (public.oficina_atual(), %L, 'XYZ9876')$$, :'cli_a'), 'não pertence');

-- Mecânico lê mas não escreve
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.igual((select count(*) from public.veiculos), 1, 'mecânico vê veículos da oficina');
select pg_temp.esperar_erro($$insert into public.clientes (oficina_id, nome) values (public.oficina_atual(), 'X')$$, 'row-level security');
select pg_temp.esperar_erro($$update public.perfis set papel = 'admin' where id = auth.uid()$$, 'próprio papel');
select pg_temp.esperar_erro($$insert into public.convites (oficina_id, email) values (public.oficina_atual(), 'a@b.com')$$, 'row-level security');

-- Último admin protegido (não pode se rebaixar)
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.esperar_erro($$update public.perfis set papel = 'atendente' where id = auth.uid()$$, 'administrador ativo');

-- Anônimo não lê nada
reset role;
set role anon;
select pg_temp.esperar_erro($$select count(*) from public.clientes$$, 'permission denied');
reset role;

\echo 'TODOS OS TESTES DE RLS PASSARAM'
