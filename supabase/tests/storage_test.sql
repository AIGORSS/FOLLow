-- Testes da limpeza do Storage. Roda depois de rls_test.sql (npm run test:db),
-- quando a oficina A já foi excluída e os arquivos dela ficaram órfãos.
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


set client_min_messages = notice;

-- Só o service_role lista os arquivos órfãos
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.esperar_erro($$select public.storage_arquivos_orfaos()$$, 'permission denied');
set role anon;
select pg_temp.esperar_erro($$select public.storage_arquivos_orfaos()$$, 'permission denied');
reset role;

-- Os arquivos da oficina A (excluída no fim de rls_test.sql) viraram órfãos
set role service_role;
select pg_temp.igual((select count(*) from public.storage_arquivos_orfaos() n where n like '%/foto1.jpg'), 1, 'foto do check-list da oficina excluída é órfã');
select pg_temp.igual((select count(*) from public.storage_arquivos_orfaos() n where n like '%/servico/%/f1.jpg'), 1, 'foto do serviço da oficina excluída é órfã');
select count(*) as antes from public.storage_arquivos_orfaos() \gset
reset role;

-- Arquivos de oficina existente não são órfãos; pastas desconhecidas e arquivos soltos são
insert into storage.buckets (id, name, public) values ('outro-bucket', 'outro-bucket', false);
select id as ofb from public.oficinas limit 1 \gset
insert into storage.objects (bucket_id, name) values
  ('checklists', :'ofb' || '/ck/foto.jpg'),
  ('checklists', '11111111-1111-1111-1111-111111111111/antiga/foto.jpg'),
  ('checklists', 'solto.jpg'),
  ('outro-bucket', '22222222-2222-2222-2222-222222222222/x.jpg');
set role service_role;
select pg_temp.igual((select count(*) from public.storage_arquivos_orfaos() n where n like :'ofb' || '/%'), 0, 'arquivos de oficina existente não são órfãos');
select pg_temp.igual((select count(*) from public.storage_arquivos_orfaos()), :antes + 2, 'pasta sem oficina e arquivo solto na raiz são órfãos; outro bucket é ignorado');
select pg_temp.igual((select count(*) from public.storage_arquivos_orfaos(1)), 1, 'respeita o limite do lote');
reset role;

\echo 'TODOS OS TESTES DE STORAGE PASSARAM'
