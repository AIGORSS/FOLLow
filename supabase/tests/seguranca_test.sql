-- Segurança: verificação em duas etapas no banco, administrador da plataforma, alertas e tentativas de login.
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

create or replace function pg_temp.como(uid uuid, aal text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), false);
  perform set_config('request.jwt.claim.aal', coalesce(aal, ''), false);
end $$;

set client_min_messages = notice;
reset role;

-- Dados próprios: uma oficina liberada com uma dona, e um administrador da plataforma.
select gen_random_uuid() as ofc, gen_random_uuid() as dona, gen_random_uuid() as adm \gset
insert into auth.users (id, email, email_confirmed_at) values
  (:'dona', 'dona@seguranca.test', now()), (:'adm', 'adm@seguranca.test', now());
set session_replication_role = replica;
insert into public.oficinas (id, nome, acesso) values (:'ofc', 'Oficina Segura', 'liberada');
insert into public.perfis (id, oficina_id, nome, email, papel, ativo) values (:'dona', :'ofc', 'Dona', 'dona@seguranca.test', 'admin', true);
set session_replication_role = origin;
insert into public.plataforma_admins (email) values ('adm@seguranca.test');

-- Sem verificação em duas etapas: nada muda.
set role authenticated;
select pg_temp.como(:'dona', 'aal1');
select pg_temp.igual(public.oficina_atual(), :'ofc'::uuid, 'sem fator, entra só com a senha');
select pg_temp.igual(public.mfa_pendente(), false, 'sem fator, nada pendente');

-- Com fator verificado e só a senha: não enxerga a oficina até digitar o código.
reset role;
insert into auth.mfa_factors (user_id, status) values (:'dona', 'unverified');
set role authenticated;
select pg_temp.igual(public.oficina_atual(), :'ofc'::uuid, 'fator ainda não confirmado não muda nada');
reset role;
update auth.mfa_factors set status = 'verified' where user_id = :'dona';
set role authenticated;
select pg_temp.igual(public.mfa_pendente(), true, 'fator verificado + só senha = pendente');
select pg_temp.igual(public.oficina_atual(), null::uuid, 'pendente não tem oficina');
select pg_temp.igual(public.papel_atual()::text, null::text, 'pendente não tem papel');
select pg_temp.igual((select count(*) from public.oficinas)::int, 0, 'pendente não lê a oficina');
select pg_temp.como(:'dona', 'aal2');
select pg_temp.igual(public.oficina_atual(), :'ofc'::uuid, 'com o código, entra');
select pg_temp.igual(public.papel_atual()::text, 'admin', 'com o código, volta o papel');

-- Administrador da plataforma: sempre com a segunda etapa.
select pg_temp.como(:'adm', 'aal1');
select pg_temp.igual(public.eh_admin_plataforma(), false, 'admin sem a segunda etapa não é admin');
select pg_temp.igual(public.plataforma_precisa_2fa(), 'ativar', 'admin sem fator precisa ativar');
select pg_temp.esperar_erro($$select * from public.plataforma_alertas_listar()$$, 'Sem permissão');
reset role;
insert into auth.mfa_factors (user_id, status) values (:'adm', 'verified');
set role authenticated;
select pg_temp.igual(public.plataforma_precisa_2fa(), 'verificar', 'admin com fator precisa digitar o código');
select pg_temp.como(:'adm', 'aal2');
select pg_temp.igual(public.eh_admin_plataforma(), true, 'admin com a segunda etapa é admin');
select pg_temp.igual(public.plataforma_precisa_2fa(), null::text, 'nada pendente');
select pg_temp.como(:'dona', 'aal2');
select pg_temp.igual(public.plataforma_precisa_2fa(), null::text, 'quem não é admin não vê aviso');

-- Funções só do servidor.
select pg_temp.esperar_erro($$select public.registrar_alerta('erro', 'x', 'x', 'x')$$, 'permission denied');
select pg_temp.esperar_erro($$select public.registrar_falha_login(repeat('a', 64), repeat('b', 64))$$, 'permission denied');
select pg_temp.esperar_erro($$select * from public.tentativas_login$$, 'permission denied');
select pg_temp.esperar_erro($$select * from public.plataforma_alertas$$, 'permission denied');
set role anon;
select pg_temp.como(null, null);
select pg_temp.esperar_erro($$select public.eh_demo()$$, 'permission denied');
select pg_temp.esperar_erro($$select public.demo_modelo_id()$$, 'permission denied');
select pg_temp.esperar_erro($$select * from public.demo_arquivos()$$, 'permission denied');
select pg_temp.esperar_erro($$select public.mfa_pendente()$$, 'permission denied');

-- Alertas: soma ocorrências iguais e só avisa de novo depois de 6 horas.
set role service_role;
select pg_temp.igual(public.registrar_alerta('erro', 'rota:/x', 'Erro em /x', 'detalhe 1'), true, 'alerta novo avisa');
select pg_temp.igual(public.registrar_alerta('erro', 'rota:/x', 'Erro em /x', 'detalhe 2'), false, 'repetido não avisa de novo');
reset role;
select pg_temp.igual((select ocorrencias from public.plataforma_alertas where chave = 'rota:/x'), 2, 'ocorrências somadas');
update public.plataforma_alertas set avisado_em = now() - interval '7 hours' where chave = 'rota:/x';
set role service_role;
select pg_temp.igual(public.registrar_alerta('erro', 'rota:/x', 'Erro em /x', 'detalhe 3'), true, 'depois de 6 horas avisa de novo');

-- Resolver pela tela do administrador.
set role authenticated;
select pg_temp.como(:'adm', 'aal2');
select pg_temp.igual((select count(*) from public.plataforma_alertas_listar() where chave = 'rota:/x')::int, 1, 'admin vê o alerta');
select public.plataforma_alerta_resolver((select id from public.plataforma_alertas_listar() where chave = 'rota:/x'));
select pg_temp.igual((select count(*) from public.plataforma_alertas_listar() where chave = 'rota:/x')::int, 0, 'resolvido sai da lista');
select pg_temp.igual((select count(*) from public.plataforma_alertas_listar(true) where chave = 'rota:/x')::int, 1, 'aparece nos resolvidos');
set role service_role;
select pg_temp.igual(public.registrar_alerta('erro', 'rota:/x', 'Erro em /x', 'de novo'), true, 'depois de resolvido, abre outro');

-- Tentativas de login: pausa depois de 5 senhas erradas do mesmo e-mail no mesmo lugar.
select repeat('e', 64) as em, repeat('1', 64) as ip1, repeat('2', 64) as ip2 \gset
select public.registrar_falha_login(:'em', :'ip1') from generate_series(1, 4);
select pg_temp.igual(public.login_pausado(:'em', :'ip1'), false, '4 erros ainda não pausam');
select public.registrar_falha_login(:'em', :'ip1');
select pg_temp.igual(public.login_pausado(:'em', :'ip1'), true, '5 erros pausam');
select pg_temp.igual(public.login_pausado(:'em', :'ip2'), false, 'outro lugar não fica pausado');
select public.limpar_falhas_login(:'em', :'ip1');
select pg_temp.igual(public.login_pausado(:'em', :'ip1'), false, 'entrar com sucesso zera');
select public.registrar_falha_login(:'em', :'ip2') from generate_series(1, 20);
reset role;
select pg_temp.igual((select count(*) from public.plataforma_alertas where tipo = 'login')::int, 1, '20 erros na mesma conta viram alerta');

-- Limpeza.
delete from public.tentativas_login;
delete from public.plataforma_alertas;
delete from auth.mfa_factors where user_id in (:'dona', :'adm');
delete from public.plataforma_admins where email = 'adm@seguranca.test';
set session_replication_role = replica;
delete from public.perfis where id = :'dona';
delete from public.oficinas where id = :'ofc';
set session_replication_role = origin;
delete from auth.users where id in (:'dona', :'adm');
select set_config('request.jwt.claim.aal', '', false);
\echo TODOS OS TESTES DE SEGURANCA PASSARAM
