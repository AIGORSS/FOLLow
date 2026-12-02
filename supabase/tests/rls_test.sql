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

-- ===================== Fase 2: check-list =====================
-- Oficina nova ganhou modelo padrão
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from public.checklist_modelos where padrao), 1, 'oficina A tem modelo padrão');
select pg_temp.igual((select jsonb_array_length(itens) from public.checklist_modelos where padrao), 37, 'modelo padrão com 37 itens');

-- Atendimento numerado e consistente
insert into public.atendimentos (oficina_id, cliente_id, veiculo_id, relato_cliente, criado_por)
  select public.oficina_atual(), v.cliente_id, v.id, 'Barulho no freio', auth.uid() from public.veiculos v;
insert into public.atendimentos (oficina_id, cliente_id, veiculo_id)
  select public.oficina_atual(), v.cliente_id, v.id from public.veiculos v;
select pg_temp.igual((select max(numero) from public.atendimentos), 2, 'atendimentos numerados 1, 2');

-- Check-list rascunho
insert into public.checklists (oficina_id, atendimento_id, km, combustivel, itens)
  select public.oficina_atual(), id, 45000, 50, '[{"categoria":"Externo","item":"Capô","situacao":"ok"}]'
  from public.atendimentos where numero = 1;
select pg_temp.esperar_erro($$update public.checklists set combustivel = 33$$, 'check constraint');
select pg_temp.esperar_erro($$update public.checklists set finalizado_em = now()$$, 'check constraint');

-- Foto: caminho precisa ser da oficina/checklist
reset role;
select id as ck from public.checklists \gset
select oficina_id as ofa from public.checklists \gset
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.checklist_fotos (oficina_id, checklist_id, path)
  values (:'ofa', :'ck', :'ofa' || '/' || :'ck' || '/foto1.jpg');
select pg_temp.esperar_erro(format($$insert into public.checklist_fotos (oficina_id, checklist_id, path) values (%L, %L, 'outra/coisa.jpg')$$, :'ofa', :'ck'), 'check constraint');

-- Storage: só na pasta da própria oficina
insert into storage.objects (bucket_id, name) values ('checklists', :'ofa' || '/' || :'ck' || '/foto1.jpg');
select pg_temp.esperar_erro($$insert into storage.objects (bucket_id, name) values ('checklists', '00000000-0000-0000-0000-000000000000/x/y.jpg')$$, 'row-level security');

-- Página pública: antes de assinar, nada
reset role;
select token_publico as tok from public.atendimentos where numero = 1 \gset
set role anon;
select pg_temp.igual((select count(*) from (select public.checklist_publico(:'tok') as j) s where j is not null), 0, 'check-list não assinado não aparece publicamente');
reset role;
set role authenticated;

-- Finalizar e travar
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update public.checklists set assinatura_path = :'ofa' || '/' || :'ck' || '/assinatura.png', assinado_por = 'João', finalizado_em = now();
select pg_temp.esperar_erro($$update public.checklists set km = 1$$, 'assinado não pode');
select pg_temp.esperar_erro($$delete from public.checklists$$, 'assinado não pode');
select pg_temp.esperar_erro(format($$insert into public.checklist_fotos (oficina_id, checklist_id, path) values (%L, %L, %L)$$, :'ofa', :'ck', :'ofa' || '/' || :'ck' || '/foto2.jpg'), 'assinado não pode');
update public.checklists set urls_publicas = '{"fotos":[]}', urls_expiram_em = now() + interval '1 day';
select pg_temp.igual(1, 1, 'URLs públicas podem ser renovadas após assinar');

reset role;
set role anon;
select pg_temp.igual((select count(*) from (select public.checklist_publico(:'tok') as j) s where j->'veiculo'->>'placa' = 'ABC1D23'), 1, 'anônimo vê check-list assinado pelo token');
select pg_temp.igual((select count(*) from (select public.checklist_publico(gen_random_uuid()) as j) s where j is not null), 0, 'token errado não retorna nada');
select pg_temp.esperar_erro($$select count(*) from public.atendimentos$$, 'permission denied');
reset role;
set role authenticated;

-- Isolamento: oficina B não vê nada da fase 2 de A
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.atendimentos), 0, 'oficina B não vê atendimentos de A');
select pg_temp.igual((select count(*) from public.checklists), 0, 'oficina B não vê check-lists de A');
select pg_temp.igual((select count(*) from public.checklist_fotos), 0, 'oficina B não vê fotos de A');
select pg_temp.igual((select count(*) from storage.objects where bucket_id = 'checklists'), 0, 'oficina B não vê arquivos de A');
select pg_temp.igual((select count(*) from public.checklist_modelos), 1, 'oficina B só vê o próprio modelo');
-- B não abre atendimento com veículo de A
reset role;
select id as vei_a, cliente_id as cli_a2 from public.veiculos where placa = 'ABC1D23' \gset
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.esperar_erro(format($$insert into public.atendimentos (oficina_id, cliente_id, veiculo_id) values (public.oficina_atual(), %L, %L)$$, :'cli_a2', :'vei_a'), 'não conferem');

-- Mecânico vê atendimentos mas não cria nem edita modelo
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.igual((select count(*) from public.atendimentos), 2, 'mecânico vê atendimentos');
select pg_temp.esperar_erro($$insert into public.atendimentos (oficina_id, cliente_id, veiculo_id) select public.oficina_atual(), cliente_id, id from public.veiculos$$, 'row-level security');
update public.checklist_modelos set nome = 'Hack';
reset role;
select pg_temp.igual((select count(*) from public.checklist_modelos where nome = 'Hack'), 0, 'mecânico não altera modelo');
set role authenticated;

-- Anônimo não lê nada
reset role;
set role anon;
select pg_temp.esperar_erro($$select count(*) from public.clientes$$, 'permission denied');
reset role;

-- Encerrar a oficina remove tudo em cascata, inclusive check-lists assinados
delete from public.oficinas where id = :'ofa';
select pg_temp.igual((select count(*) from public.checklists where oficina_id = :'ofa'), 0, 'exclusão da oficina remove check-lists assinados');

\echo 'TODOS OS TESTES DE RLS PASSARAM'
