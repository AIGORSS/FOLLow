-- Testes do modo demonstração (roda depois do rls_test.sql, usando como modelo a oficina com mais atendimentos).
\set ON_ERROR_STOP 1
set client_min_messages = warning;

create or replace function pg_temp.igual(obtido bigint, esperado bigint, descricao text) returns void language plpgsql as $$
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

select o.id as modelo from public.oficinas o order by (select count(*) from public.atendimentos a where a.oficina_id = o.id) desc limit 1 \gset
update public.oficinas set demo = true, demo_modelo = true, demo_referencia = now() - interval '3 days' where id = :'modelo';

-- Um usuário novo para cada perfil da modelo
create temp table novos as
  select p.id as antigo, gen_random_uuid() as novo from public.perfis p where p.oficina_id = :'modelo';
insert into auth.users (id, email, email_confirmed_at) select novo, 'demo-' || novo || '@demo.test', now() from novos;
select gen_random_uuid() as nova \gset
select public.demo_clonar(:'modelo', :'nova', (select jsonb_object_agg(antigo, novo) from novos), now() + interval '1 day');

do $$
declare
  t text;
  v_modelo uuid := (select id from public.oficinas where demo_modelo);
  v_nova uuid := (select id from public.oficinas where demo and not demo_modelo);
  a bigint; b bigint;
begin
  foreach t in array array['perfis', 'clientes', 'veiculos', 'atendimentos', 'checklists', 'orcamentos', 'orcamento_itens',
                           'os_tarefas', 'os_apontamentos', 'eventos_atendimento', 'pagamentos', 'agendamentos', 'pecas',
                           'estoque_movimentos', 'servicos_catalogo', 'despesas'] loop
    execute format('select count(*) from public.%I where oficina_id = $1', t) into a using v_modelo;
    execute format('select count(*) from public.%I where oficina_id = $1', t) into b using v_nova;
    perform pg_temp.igual(b, a, 'cópia tem as mesmas linhas de ' || t || ' (' || a || ')');
  end loop;
end $$;

-- Toda referência da cópia aponta para linhas da própria cópia (nenhuma para a modelo)
do $$
declare
  r record;
  v_modelo uuid := (select id from public.oficinas where demo_modelo);
  v_nova uuid := (select id from public.oficinas where demo and not demo_modelo);
  n bigint;
begin
  for r in
    select c.conrelid::regclass::text as tab, a.attname as col, c.confrelid::regclass::text as ref
      from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.connamespace = 'public'::regnamespace and array_length(c.conkey, 1) = 1
       and c.confrelid::regclass::text not in ('oficinas', 'planos', 'plataforma_avisos')
       and exists (select 1 from information_schema.columns x where x.table_schema = 'public'
                     and x.table_name = c.conrelid::regclass::text and x.column_name = 'oficina_id')
  loop
    if r.ref = 'auth.users' then
      execute format('select count(*) from public.%s t where t.oficina_id = $1 and t.%I is not null
                        and not exists (select 1 from public.perfis p where p.id = t.%I and p.oficina_id = $1)', r.tab, r.col, r.col)
        into n using v_nova;
    else
      execute format('select count(*) from public.%s t where t.oficina_id = $1 and t.%I is not null
                        and not exists (select 1 from %s x where x.id = t.%I and x.oficina_id = $1)', r.tab, r.col, r.ref, r.col)
        into n using v_nova;
    end if;
    if n > 0 then
      raise exception 'FALHOU: %.% tem % referência(s) fora da cópia', r.tab, r.col, n;
    end if;
  end loop;
  raise notice 'ok - todas as referências da cópia ficam dentro da cópia';
end $$;

select pg_temp.igual((select count(*) from public.atendimentos a join public.atendimentos b on a.token_publico = b.token_publico and a.id <> b.id), 0,
  'links públicos da cópia são novos');
select pg_temp.igual((select count(*) from public.atendimentos n join public.atendimentos m on m.numero = n.numero
                        where n.oficina_id = :'nova' and m.oficina_id = :'modelo'
                          and n.created_at::date <> (m.created_at + interval '3 days')::date), 0,
  'datas da cópia trazidas para hoje (3 dias depois da referência)');
select pg_temp.igual((select count(*) from public.oficinas where id = :'nova' and demo and not notificar_email and not resumo_diario), 1,
  'cópia é demonstração e sem e-mails automáticos');

-- Ninguém pelo app liga a demonstração nem convida pessoas numa demonstração
select n.novo as adm from novos n join public.perfis p on p.id = n.antigo where p.papel = 'admin' limit 1 \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :'adm', false);
select pg_temp.igual(public.eh_demo()::int, 1, 'usuário da cópia está em demonstração');
select pg_temp.esperar_erro($$update public.oficinas set demo = false where demo$$, 'demonstração');
select pg_temp.esperar_erro($$insert into public.convites (oficina_id, email, papel) select id, 'x@y.com', 'mecanico' from public.oficinas where demo$$, 'demonstração');
reset role;
select set_config('request.jwt.claim.sub', '', false);

-- As demonstrações ficam fora do painel da plataforma
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
select pg_temp.igual((select count(*) from public.plataforma_oficinas() o where o.oficina_id in (:'nova', :'modelo')), 0,
  'demonstrações fora da lista da plataforma');
select set_config('request.jwt.claim.sub', '', false);

-- Limpeza: só a cópia vencida sai (com os usuários); a modelo fica
select pg_temp.igual(public.demo_limpar(), 0, 'nada a limpar antes de vencer');
update public.oficinas set demo_expira_em = now() - interval '1 minute' where id = :'nova';
select pg_temp.igual(public.demo_limpar(), 1, 'cópia vencida apagada');
select pg_temp.igual((select count(*) from public.atendimentos where oficina_id = :'nova'), 0, 'dados da cópia apagados');
select pg_temp.igual((select count(*) from auth.users u join novos n on n.novo = u.id), 0, 'usuários da cópia apagados');
select pg_temp.igual((select count(*) from public.oficinas where id = :'modelo'), 1, 'oficina modelo continua');

-- Fluxo do site: a rotina deixa cópias prontas e o visitante (anônimo) reserva uma
select pg_temp.igual(public.demo_preparar(2), 2, 'rotina prepara 2 cópias');
select pg_temp.igual(public.demo_preparar(2), 0, 'com 2 prontas, nada a preparar');
select pg_temp.igual((select count(*) from auth.users u join public.perfis p on p.id = u.id
                       join public.oficinas o on o.id = p.oficina_id where o.demo and not o.demo_modelo),
  2 * (select count(*) from public.perfis where oficina_id = :'modelo' and ativo), 'um usuário por perfil em cada cópia');
set role anon;
select pg_temp.esperar_erro($$select public.demo_criar()$$, 'permission denied');
set role service_role;
select public.demo_criar() as r \gset
reset role;
select (:'r'::jsonb ->> 'oficina') as reservada \gset
select pg_temp.igual((select count(*) from public.oficinas where id = :'reservada' and demo_reservada_em is not null
                        and demo_expira_em > now() + interval '23 hours'), 1, 'visitante reservou uma cópia por 24 h');
select pg_temp.igual((select count(*) from auth.users u join public.perfis p on p.id = u.id
                       where p.oficina_id = :'reservada' and u.encrypted_password = extensions.crypt(:'r'::jsonb ->> 'senha', u.encrypted_password)),
  (select count(*) from public.perfis where oficina_id = :'reservada'), 'senha devolvida entra em todas as contas da cópia');
select pg_temp.igual(jsonb_array_length(:'r'::jsonb -> 'contas'), (select count(*) from public.perfis where oficina_id = :'reservada'),
  'contas devolvidas para trocar de perfil');
select pg_temp.esperar_erro($$set role anon; select public.demo_preparar(1)$$, 'permission denied');
reset role;
update public.oficinas set demo_expira_em = now() - interval '1 minute' where demo and not demo_modelo;
select pg_temp.igual(public.demo_limpar(), 2, 'cópias vencidas apagadas');
update public.oficinas set demo = false, demo_modelo = false, demo_referencia = null where id = :'modelo';
