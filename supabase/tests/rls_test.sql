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
select pg_temp.como('00000000-0000-0000-0000-00000000000d');
select pg_temp.esperar_erro($$select public.criar_oficina('Sem confirmar', 'Z')$$, 'Confirme seu e-mail');
select pg_temp.como(null);

-- Liberação de uso: oficina nova fica em análise até a plataforma liberar
reset role;
insert into auth.users values
  ('00000000-0000-0000-0000-0000000000f1', 'dono@plataforma.com', now()),
  ('00000000-0000-0000-0000-0000000000f2', 'naoconfirmado@plataforma.com', null);
insert into public.plataforma_admins (email) values ('dono@plataforma.com'), ('naoconfirmado@plataforma.com');
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from public.situacao_acesso() where acesso = 'em_analise'), 1, 'oficina nova nasce em análise');
select pg_temp.igual((select count(*) from public.oficinas), 0, 'oficina em análise não enxerga os próprios dados');
select pg_temp.igual((select count(*) from (select public.oficina_atual() o) x where o is null), 1, 'oficina_atual vazia em análise');
select pg_temp.esperar_erro($$insert into public.clientes (oficina_id, nome) select oficina_id, 'X' from public.situacao_acesso()$$, 'row-level security');
select pg_temp.esperar_erro($$select * from public.solicitacoes_acesso()$$, 'Sem permissão');
select pg_temp.esperar_erro(format($$select * from public.decidir_acesso(%L, true)$$, :'ofa_criar_oficina'), 'Sem permissão');
select pg_temp.como('00000000-0000-0000-0000-0000000000f2');
select pg_temp.esperar_erro($$select * from public.solicitacoes_acesso()$$, 'Sem permissão');
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select pg_temp.igual((select count(*) from public.solicitacoes_acesso() where acesso = 'em_analise' and responsavel_email = 'ana@oficina-a.com'), 1, 'dono da plataforma vê o pedido com o responsável');
select pg_temp.igual((select count(*) from public.decidir_acesso(:'ofa_criar_oficina', false, 'Dados incompletos') where responsavel_email = 'ana@oficina-a.com'), 1, 'recusar devolve o responsável para avisar');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from public.situacao_acesso() where acesso = 'recusada' and motivo = 'Dados incompletos'), 1, 'responsável vê a recusa e o motivo');
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select pg_temp.igual((select count(*) from public.decidir_acesso(:'ofa_criar_oficina', true)), 1, 'dono da plataforma libera a oficina A');
select pg_temp.igual((select count(*) from public.decidir_acesso(o.oficina_id, true)), 1, 'dono da plataforma libera a oficina B')
  from public.solicitacoes_acesso() o where o.oficina_nome = 'Oficina B';
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from public.oficinas), 1, 'oficina liberada volta a enxergar os dados');
select pg_temp.esperar_erro(format($$update public.oficinas set acesso = 'em_analise' where id = %L$$, :'ofa_criar_oficina'), 'definidas pela plataforma');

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
select pg_temp.igual((select jsonb_array_length(itens) from public.checklist_modelos where padrao), 38, 'modelo padrão com 38 itens');
select pg_temp.igual((select count(*) from public.checklist_modelos m, jsonb_array_elements(m.itens) i where m.padrao and i ? 'medida'), 7, 'modelo padrão mede pneus, calibragem e bateria');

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
-- Foto vinculada (posição/avaria/item/pertence) e pertences
insert into public.checklist_fotos (oficina_id, checklist_id, path, referencia)
  values (:'ofa', :'ck', :'ofa' || '/' || :'ck' || '/frente.jpg', 'slot:frente');
select pg_temp.esperar_erro(format($$insert into public.checklist_fotos (oficina_id, checklist_id, path, referencia) values (%L, %L, %L, 'qualquer:coisa')$$, :'ofa', :'ck', :'ofa' || '/' || :'ck' || '/x.jpg'), 'check constraint');
-- Vídeo da volta no carro: um por check-list
insert into public.checklist_fotos (oficina_id, checklist_id, path, referencia)
  values (:'ofa', :'ck', :'ofa' || '/' || :'ck' || '/volta.mp4', 'video:volta');
select pg_temp.esperar_erro(format($$insert into public.checklist_fotos (oficina_id, checklist_id, path, referencia) values (%L, %L, %L, 'video:volta')$$, :'ofa', :'ck', :'ofa' || '/' || :'ck' || '/volta2.mp4'), 'duplicate key');
delete from public.checklist_fotos where referencia = 'video:volta';
\echo 'ok - vídeo vinculado ao check-list (no máximo um)'
update public.checklists set pertences = '[{"id":"p1","descricao":"Cadeirinha"}]';
select pg_temp.esperar_erro($$update public.checklists set pertences = '{"id":"p1"}'$$, 'check constraint');
-- Início do preenchimento: marcado na primeira alteração e depois fixo
select pg_temp.igual((select count(*) from public.checklists where iniciado_por = auth.uid() and iniciado_em <= now() and iniciado_em >= created_at), 1, 'primeira alteração marca quem começou e quando');
update public.checklists set observacoes = 'x', iniciado_em = now() - interval '10 days', iniciado_por = null;
select pg_temp.igual((select count(*) from public.checklists where iniciado_por = auth.uid() and iniciado_em >= created_at), 1, 'início não muda depois de marcado');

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
select pg_temp.esperar_erro($$update public.checklists set pertences = '[]'$$, 'assinado não pode');
select pg_temp.esperar_erro($$delete from public.checklists$$, 'assinado não pode');
select pg_temp.esperar_erro(format($$insert into public.checklist_fotos (oficina_id, checklist_id, path) values (%L, %L, %L)$$, :'ofa', :'ck', :'ofa' || '/' || :'ck' || '/foto2.jpg'), 'assinado não pode');
update public.checklists set urls_publicas = '{"fotos":[]}', urls_expiram_em = now() + interval '1 day';
select pg_temp.igual(1, 1, 'URLs públicas podem ser renovadas após assinar');

reset role;
set role anon;
select pg_temp.igual((select count(*) from (select public.checklist_publico(:'tok') as j) s where j->'veiculo'->>'placa' = 'ABC1D23'), 1, 'anônimo vê check-list assinado pelo token');
select pg_temp.igual((select count(*) from (select public.checklist_publico(:'tok') as j) s where j->'checklist'->'pertences'->0->>'descricao' = 'Cadeirinha'), 1, 'página pública mostra pertences');
select pg_temp.igual((select count(*) from (select public.checklist_publico(:'tok') as j) s where j->'checklist'->>'responsavel' = 'Ana' and j->'checklist'->>'iniciado_em' is not null), 1, 'página pública mostra quem fez a recepção');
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

-- ===================== Fase 3: orçamentos =====================
reset role;
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.servicos_catalogo (oficina_id, nome, valor) values (public.oficina_atual(), 'Troca de pastilhas', 150);
insert into public.pecas (oficina_id, codigo, descricao, custo) values (public.oficina_atual(), 'PST-01', 'Pastilha dianteira', 100);
insert into public.fornecedores (oficina_id, nome, telefone) values
  (public.oficina_atual(), 'Auto Peças Centro', '1133334444'), (public.oficina_atual(), 'Distribuidora Sul', null);
select pg_temp.esperar_erro($$insert into public.fornecedores (oficina_id, nome, telefone) values (public.oficina_atual(), 'X', '123')$$, 'check constraint');

select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.igual((select count(*) from public.pecas), 1, 'mecânico vê catálogo de peças');
select pg_temp.esperar_erro($$insert into public.pecas (oficina_id, descricao) values (public.oficina_atual(), 'X')$$, 'row-level security');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.servicos_catalogo) + (select count(*) from public.fornecedores), 0, 'oficina B não vê catálogos de A');

-- Novo orçamento
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.orcamentos (oficina_id, atendimento_id, criado_por)
  select public.oficina_atual(), id, auth.uid() from public.atendimentos where numero = 1
  returning id as orc \gset
select pg_temp.igual((select versao from public.orcamentos where id = :'orc'), 1, 'orçamento versão 1');
select pg_temp.igual((select count(*) from public.orcamentos where id = :'orc' and validade = current_date + 7), 1, 'validade padrão de 7 dias');
select pg_temp.igual((select count(*) from public.atendimentos where numero = 1 and status = 'em_diagnostico'), 1, 'atendimento passa a "em diagnóstico"');
select pg_temp.esperar_erro(format($$insert into public.orcamentos (oficina_id, atendimento_id) select oficina_id, atendimento_id from public.orcamentos where id = %L$$, :'orc'), 'duplicate key');
select pg_temp.esperar_erro(format($$update public.orcamentos set status = 'enviado' where id = %L$$, :'orc'), 'pelo menos um item');

select public.salvar_orcamento(:'orc', jsonb_build_object(
  'desconto', 10, 'observacoes', 'Garantia de 90 dias',
  'itens', jsonb_build_array(
    jsonb_build_object('tipo', 'servico', 'descricao', 'Troca de pastilhas', 'quantidade', 1, 'preco_unitario', 150, 'prioridade', 'urgente'),
    jsonb_build_object('tipo', 'peca', 'descricao', 'Pastilha dianteira', 'quantidade', 2, 'custo_unitario', 100,
      'preco_unitario', 130, 'desconto', 20, 'prioridade', 'urgente',
      'cotacoes', jsonb_build_array(
        jsonb_build_object('fornecedor_id', (select id from public.fornecedores where nome = 'Auto Peças Centro'), 'preco', 100, 'prazo_dias', 1, 'escolhida', true),
        jsonb_build_object('fornecedor_id', (select id from public.fornecedores where nome = 'Distribuidora Sul'), 'preco', 95, 'prazo_dias', 5))),
    jsonb_build_object('tipo', 'servico', 'descricao', 'Alinhamento', 'quantidade', 1, 'preco_unitario', 80, 'prioridade', 'pode_esperar'))));
select pg_temp.igual((select (total * 100)::bigint from public.orcamentos where id = :'orc'), 46000, 'total = 150 + 80 + (2×130 − 20) − 10 = 460');
select pg_temp.igual((select (total_pecas * 100)::bigint from public.orcamentos where id = :'orc'), 24000, 'total de peças com desconto do item');
select pg_temp.igual((select count(*) from public.cotacoes), 2, 'cotações de dois fornecedores salvas');
select pg_temp.esperar_erro(format($$select public.salvar_orcamento(%L, '{"desconto": 1000, "itens": [{"tipo":"servico","descricao":"X","preco_unitario":10}]}')$$, :'orc'), 'desconto é maior');
select pg_temp.esperar_erro(format($$select public.salvar_orcamento(%L, '{"itens": [{"tipo":"servico","descricao":"X","preco_unitario":10,"desconto":20}]}')$$, :'orc'), 'check constraint');
select pg_temp.igual((select count(*) from public.orcamento_itens where orcamento_id = :'orc'), 3, 'salvamento inválido não altera o rascunho');

select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar_erro(format($$select public.salvar_orcamento(%L, '{"itens": []}')$$, :'orc'), 'não encontrado');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.orcamentos) + (select count(*) from public.orcamento_itens) + (select count(*) from public.cotacoes), 0, 'oficina B não vê orçamentos de A');
select pg_temp.esperar_erro(format($$select public.salvar_orcamento(%L, '{"itens": []}')$$, :'orc'), 'não encontrado');

-- Enviar e travar
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update public.orcamentos set status = 'enviado' where id = :'orc';
select pg_temp.igual((select count(*) from public.orcamentos where id = :'orc' and enviado_em is not null and enviado_por = auth.uid()), 1, 'envio registra data e usuário');
select pg_temp.igual((select count(*) from public.atendimentos where numero = 1 and status = 'aguardando_aprovacao'), 1, 'atendimento aguardando aprovação');
select pg_temp.esperar_erro(format($$update public.orcamentos set desconto = 0 where id = %L$$, :'orc'), 'já enviado');
select pg_temp.esperar_erro(format($$select public.salvar_orcamento(%L, '{"itens": []}')$$, :'orc'), 'já enviado');
select pg_temp.esperar_erro($$update public.orcamento_itens set preco_unitario = 1$$, 'já enviado');
select pg_temp.esperar_erro($$update public.orcamento_itens set aprovado = true$$, 'já enviado');
select pg_temp.esperar_erro($$delete from public.cotacoes$$, 'já enviado');
select pg_temp.esperar_erro(format($$update public.orcamentos set status = 'aprovado' where id = %L$$, :'orc'), 'link de aprovação');
select pg_temp.esperar_erro(format($$update public.orcamentos set resposta_nome = 'Eu' where id = %L$$, :'orc'), 'não podem ser alterados');
select pg_temp.esperar_erro(format($$delete from public.orcamentos where id = %L$$, :'orc'), 'rascunho');
select pg_temp.esperar_erro(format($$select public.responder_orcamento(token_publico, null, 'X') from public.orcamentos where id = %L$$, :'orc'), 'Informe o nome');

-- Cliente responde pelo link (anônimo)
reset role;
select token_publico as otok from public.orcamentos where id = :'orc' \gset
set role anon;
select pg_temp.igual((select (public.orcamento_publico(:'otok')->'orcamento'->>'total')::numeric * 100)::bigint, 46000, 'anônimo vê orçamento enviado pelo token');
select pg_temp.igual((select count(*) from jsonb_array_elements(public.orcamento_publico(:'otok')->'itens') e where e ? 'custo_unitario'), 0, 'página pública não expõe custos');
select pg_temp.igual((select count(*) from jsonb_array_elements(public.orcamento_publico(:'otok')->'itens') e where not e ? 'explicacao'), 0, 'página pública traz a explicação do serviço (quando houver)');
select pg_temp.igual((select count(*) from (select public.orcamento_publico(gen_random_uuid()) j) s where j is not null), 0, 'token errado não retorna orçamento');
select pg_temp.esperar_erro($$select count(*) from public.orcamentos$$, 'permission denied');
select pg_temp.esperar_erro(format($$select public.registrar_resposta(%L, null, 'X', null, null, null, null)$$, :'orc'), 'permission denied');
select pg_temp.esperar_erro(format($$select public.salvar_orcamento(%L, '{}')$$, :'orc'), 'permission denied');
select public.responder_orcamento(:'otok',
  array(select (e->>'id')::uuid from jsonb_array_elements(public.orcamento_publico(:'otok')->'itens') e where e->>'prioridade' = 'urgente'),
  'João da Silva');
select pg_temp.igual((select count(*) from (select public.orcamento_publico(:'otok') j) s where j->'orcamento'->>'status' = 'aprovado_parcial'), 1, 'aprovação parcial registrada');
select pg_temp.esperar_erro(format($$select public.responder_orcamento(%L, null, 'João')$$, :'otok'), 'não está aguardando');
reset role;
select pg_temp.igual((select (total_aprovado * 100)::bigint from public.orcamentos where id = :'orc'), 38170, 'total aprovado = 390 − desconto proporcional (8,30)');
select pg_temp.igual((select count(*) from public.orcamento_itens where orcamento_id = :'orc' and aprovado), 2, 'itens urgentes aprovados');
select pg_temp.igual((select count(*) from public.orcamento_itens where orcamento_id = :'orc' and aprovado = false), 1, 'item não marcado fica recusado');
select pg_temp.igual((select count(*) from public.atendimentos where numero = 1 and status = 'aguardando_pecas'), 1, 'aprovação com peça: atendimento aguardando peças');
set role authenticated;

-- Aprovado não ganha nova versão; complementar sim
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.esperar_erro(format($$select public.nova_versao_orcamento(%L)$$, :'orc'), 'complementar');
insert into public.orcamentos (oficina_id, atendimento_id)
  select public.oficina_atual(), id from public.atendimentos where numero = 1
  returning id as comp \gset
select pg_temp.igual((select count(*) from public.orcamentos where id = :'comp' and complementar and versao = 2), 1, 'orçamento complementar versão 2');
select public.salvar_orcamento(:'comp', '{"itens": [{"tipo":"servico","descricao":"Trocar amortecedor","preco_unitario":300}]}');
update public.orcamentos set status = 'enviado' where id = :'comp';

-- Resposta registrada pela equipe (por telefone)
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar_erro(format($$select public.registrar_resposta_orcamento(%L, null, 'João')$$, :'comp'), 'não encontrado');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.esperar_erro(format($$select public.registrar_resposta_orcamento(%L, null, 'João')$$, :'comp'), 'não encontrado');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.registrar_resposta_orcamento(:'comp', '{}', 'João (por telefone)', 'Vai fazer depois');
select pg_temp.igual((select count(*) from public.orcamentos where id = :'comp' and status = 'recusado' and total_aprovado = 0 and respondido_por = auth.uid()), 1, 'recusa registrada pela equipe');

-- Nova versão a partir do recusado; e de um enviado (que vira "substituído")
select public.nova_versao_orcamento(:'comp') as v3 \gset
select pg_temp.igual((select count(*) from public.orcamentos where id = :'v3' and versao = 3 and status = 'rascunho' and complementar), 1, 'nova versão 3 em rascunho');
select pg_temp.igual((select count(*) from public.orcamento_itens where orcamento_id = :'v3'), 1, 'itens copiados para a nova versão');
select pg_temp.igual((select count(*) from public.orcamentos where id = :'comp' and status = 'recusado'), 1, 'versão recusada continua no histórico');
update public.orcamentos set status = 'enviado' where id = :'v3';
select public.nova_versao_orcamento(:'v3') as v4 \gset
select pg_temp.igual((select count(*) from public.orcamentos where id = :'v3' and status = 'substituido'), 1, 'versão enviada vira "substituída"');
select pg_temp.esperar_erro(format($$update public.orcamentos set status = 'enviado' where id = %L$$, :'v3'), 'não permitida');
delete from public.orcamentos where id = :'v4';
select pg_temp.igual((select count(*) from public.orcamentos where id = :'v4'), 0, 'rascunho pode ser excluído');

-- Orçamento vencido não pode ser aprovado
insert into public.orcamentos (oficina_id, atendimento_id)
  select public.oficina_atual(), id from public.atendimentos where numero = 1
  returning id as v5, token_publico as v5tok \gset
select public.salvar_orcamento(:'v5', '{"itens": [{"tipo":"servico","descricao":"Revisão","preco_unitario":100}]}');
update public.orcamentos set status = 'enviado' where id = :'v5';
reset role;
alter table public.orcamentos disable trigger orcamentos_atualizar;
update public.orcamentos set validade = current_date - 2 where id = :'v5';
alter table public.orcamentos enable trigger orcamentos_atualizar;
set role anon;
select pg_temp.igual((select count(*) from (select public.orcamento_publico(:'v5tok') j) s where (j->'orcamento'->>'vencido')::boolean), 1, 'página pública indica orçamento vencido');
select pg_temp.esperar_erro(format($$select public.responder_orcamento(%L, null, 'João')$$, :'v5tok'), 'venceu');
reset role;

-- Excluir peça do catálogo não quebra orçamento enviado
alter table public.orcamento_itens disable trigger orcamento_itens_protege;
update public.orcamento_itens i set peca_id = p.id from public.pecas p where i.orcamento_id = :'orc' and i.tipo = 'peca';
alter table public.orcamento_itens enable trigger orcamento_itens_protege;
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
delete from public.pecas;
select pg_temp.esperar_erro($$delete from public.fornecedores where nome = 'Distribuidora Sul'$$, 'foreign key');
select pg_temp.igual((select count(*) from public.orcamento_itens where orcamento_id = :'orc' and tipo = 'peca' and peca_id is null), 1, 'peça excluída do catálogo some da referência, item fica');
reset role;

-- ===================== Fase 4: ordem de serviço =====================
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select id as at1, token_publico as at1tok from public.atendimentos where numero = 1 \gset
select pg_temp.igual((select count(*) from public.os_tarefas where atendimento_id = :'at1'), 2, 'aprovação gerou as tarefas dos itens aprovados');
select pg_temp.igual((select count(*) from public.os_tarefas where atendimento_id = :'at1' and tipo = 'peca' and status = 'pendente'), 1, 'peça aprovada vira tarefa pendente');
select pg_temp.igual((select count(*) from public.os_tarefas where descricao = 'Alinhamento'), 0, 'item recusado não vira tarefa');
select pg_temp.igual((select (count(*) >= 4)::int from public.eventos_atendimento where atendimento_id = :'at1' and tipo = 'status'), 1, 'mudanças de status registradas na linha do tempo');
select id as t_servico from public.os_tarefas where atendimento_id = :'at1' and tipo = 'servico' \gset
select id as t_peca from public.os_tarefas where atendimento_id = :'at1' and tipo = 'peca' \gset

-- Status pelo Kanban, com comentário
select public.mudar_status_atendimento(:'at1', 'aguardando_pecas', 'Peça encomendada');
select pg_temp.igual((select count(*) from public.eventos_atendimento where atendimento_id = :'at1' and status = 'aguardando_pecas' and texto = 'Peça encomendada' and autor_id = auth.uid()), 1, 'comentário da mudança de status no histórico');
select pg_temp.esperar_erro(format($$select public.mudar_status_atendimento(%L, 'entregue')$$, :'at1'), 'Registrar entrega');
select pg_temp.esperar_erro(format($$update public.atendimentos set status = 'entregue' where id = %L$$, :'at1'), 'Registrar entrega');
select pg_temp.esperar_erro(format($$update public.atendimentos set garantia_ate = current_date where id = %L$$, :'at1'), 'entrega não podem');
insert into public.os_tarefas (oficina_id, atendimento_id, descricao) values (public.oficina_atual(), :'at1', 'Lavagem') returning id as t_extra \gset
select pg_temp.igual((select posicao from public.os_tarefas where id = :'t_extra'), 3, 'tarefa avulsa entra no fim da lista');
select pg_temp.esperar_erro(format($$update public.os_tarefas set segundos_trabalhados = 999 where id = %L$$, :'t_extra'), 'não pode ser alterado');

-- Mecânico: cronômetro
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar_erro(format($$insert into public.os_tarefas (oficina_id, atendimento_id, descricao) values (public.oficina_atual(), %L, 'X')$$, :'at1'), 'row-level security');
select pg_temp.esperar_erro(format($$select public.iniciar_tarefa(%L)$$, :'t_peca'), 'Peças não têm cronômetro');
select public.iniciar_tarefa(:'t_servico');
select pg_temp.igual((select count(*) from public.os_tarefas where id = :'t_servico' and status = 'em_andamento' and mecanico_id = auth.uid() and iniciada_em is not null), 1, 'mecânico inicia a tarefa e fica responsável');
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at1' and status = 'em_execucao' and mecanico_id = auth.uid()), 1, 'atendimento passa a "em execução" com o mecânico');
select pg_temp.esperar_erro($$insert into public.os_apontamentos (oficina_id, tarefa_id, mecanico_id) select oficina_id, id, auth.uid() from public.os_tarefas limit 1$$, 'permission denied');
reset role;
update public.os_apontamentos set inicio = now() - interval '1 hour' where fim is null;
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select public.iniciar_tarefa(:'t_extra');
select pg_temp.igual((select count(*) from public.os_tarefas where id = :'t_servico' and status = 'pausada' and segundos_trabalhados between 3590 and 3700), 1, 'iniciar outra tarefa pausa a anterior e soma o tempo');
select pg_temp.igual((select count(*) from public.os_apontamentos where fim is null), 1, 'só um cronômetro aberto por pessoa');
select pg_temp.esperar_erro(format($$select public.mudar_status_atendimento(%L, 'pronto')$$, :'at1'), 'Mecânicos só movem');
select public.mudar_status_atendimento(:'at1', 'controle_qualidade');
select public.mudar_status_atendimento(:'at1', 'em_execucao');
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at1' and status = 'em_execucao'), 1, 'mecânico move entre execução e qualidade');

-- Estoque: a peça do orçamento passa a ser uma peça do catálogo com controle de estoque
reset role;
insert into public.pecas (oficina_id, descricao, custo) select oficina_id, 'Filtro com estoque', 10 from public.atendimentos where id = :'at1' returning id as p_est \gset
alter table public.orcamento_itens disable trigger orcamento_itens_protege;
update public.orcamento_itens set peca_id = :'p_est' where id = (select orcamento_item_id from public.os_tarefas where id = :'t_peca');
alter table public.orcamento_itens enable trigger orcamento_itens_protege;
set role authenticated;
-- Concluir tudo leva ao controle de qualidade; reabrir volta para execução
select public.concluir_tarefa(:'t_peca');
select pg_temp.igual((select count(*) from public.estoque_movimentos where peca_id = :'p_est'), 0, 'mecânico concluir a peça não mexe no estoque');
select pg_temp.esperar_erro(format($$select public.registrar_peca_recebida(%L)$$, :'t_peca'), 'Sem permissão');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.registrar_peca_recebida(:'t_peca');
select public.registrar_peca_recebida(:'t_peca');
select pg_temp.igual((select count(*) from public.estoque_movimentos m join public.os_tarefas t on t.id = m.os_tarefa_id
  where m.peca_id = :'p_est' and m.tipo = 'entrada' and m.origem = 'compra_os' and m.quantidade = t.quantidade and m.saldo_apos = t.quantidade), 1, '"Recebi" do balcão põe a peça no estoque (uma vez só)');
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select public.concluir_tarefa(:'t_servico');
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at1' and status = 'em_execucao'), 1, 'com tarefa pendente continua em execução');
select public.concluir_tarefa(:'t_extra');
select pg_temp.igual((select count(*) from public.os_apontamentos where fim is null), 0, 'concluir fecha o cronômetro');
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at1' and status = 'controle_qualidade'), 1, 'todas concluídas: controle de qualidade');
select public.reabrir_tarefa(:'t_servico');
select pg_temp.igual((select count(*) from public.os_tarefas where id = :'t_servico' and status = 'pausada' and concluida_em is null), 1, 'tarefa reaberta fica pausada');
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at1' and status = 'em_execucao'), 1, 'reabrir tarefa volta para execução');
select public.concluir_tarefa(:'t_servico');

-- Linha do tempo: comentários e fotos
insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto) values (public.oficina_atual(), :'at1', 'comentario', 'Disco também gasto') returning id as ev_privado \gset
select pg_temp.esperar_erro(format($$insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, status) values (public.oficina_atual(), %L, 'status', 'pronto')$$, :'at1'), 'automaticamente');
select pg_temp.esperar_erro(format($$insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, foto_path) values (public.oficina_atual(), %L, 'foto', 'x/y.jpg')$$, :'at1'), 'check constraint');
insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, foto_path, texto)
  values (public.oficina_atual(), :'at1', 'foto', public.oficina_atual() || '/servico/' || :'at1' || '/f1.jpg', 'Pastilhas novas') returning id as ev_foto \gset
insert into storage.objects (bucket_id, name) values ('checklists', public.oficina_atual() || '/servico/' || :'at1' || '/f1.jpg');
select pg_temp.esperar_erro($$insert into storage.objects (bucket_id, name) values ('checklists', public.oficina_atual() || '/outra/f.jpg')$$, 'row-level security');
select pg_temp.esperar_erro(format($$update public.eventos_atendimento set texto = 'editado' where id = %L$$, :'ev_privado'), 'visibilidade');
update public.eventos_atendimento set publico = true where id = :'ev_foto';
select pg_temp.igual((select count(*) from public.eventos_atendimento where id = :'ev_foto' and publico), 1, 'autor torna a foto visível ao cliente');
select pg_temp.esperar_erro($$delete from public.eventos_atendimento where tipo = 'status'$$, 'não pode ser excluído');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.eventos_atendimento) + (select count(*) from public.os_tarefas) + (select count(*) from public.os_apontamentos), 0, 'oficina B não vê a OS de A');
select pg_temp.esperar_erro(format($$select public.iniciar_tarefa(%L)$$, :'t_extra'), 'não encontrada');
select pg_temp.esperar_erro(format($$select public.mudar_status_atendimento(%L, 'pronto')$$, :'at1'), 'não encontrado');

-- Acompanhamento público
reset role;
set role anon;
select pg_temp.igual((select count(*) from (select public.acompanhamento_publico(:'at1tok') j) s where j->'atendimento'->>'status' = 'controle_qualidade'), 1, 'cliente vê o status pelo link');
select pg_temp.igual((select count(*) from jsonb_array_elements(public.acompanhamento_publico(:'at1tok')->'eventos') e where e->>'texto' = 'Disco também gasto'), 0, 'comentário interno não aparece ao cliente');
select pg_temp.igual((select count(*) from jsonb_array_elements(public.acompanhamento_publico(:'at1tok')->'eventos') e where e->>'tipo' = 'foto'), 1, 'foto visível aparece ao cliente');
select pg_temp.igual((select count(*) from storage.objects), 1, 'anônimo só acessa a foto marcada como visível');
select pg_temp.igual((select count(*) from (select public.acompanhamento_publico(gen_random_uuid()) j) s where j is not null), 0, 'token errado não mostra acompanhamento');
select pg_temp.esperar_erro(format($$select public.iniciar_tarefa(%L)$$, :'t_extra'), 'permission denied');
select pg_temp.esperar_erro($$select count(*) from public.os_tarefas$$, 'permission denied');
reset role;
set role authenticated;

-- Pagamentos e entrega
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar_erro(format($$insert into public.pagamentos (oficina_id, atendimento_id, forma, valor) values (public.oficina_atual(), %L, 'pix', 10)$$, :'at1'), 'row-level security');
select pg_temp.esperar_erro(format($$select public.registrar_entrega(%L)$$, :'at1'), 'não encontrado');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.pagamentos (oficina_id, atendimento_id, forma, valor) values (public.oficina_atual(), :'at1', 'pix', 200);
insert into public.pagamentos (oficina_id, atendimento_id, forma, valor, parcelas) values (public.oficina_atual(), :'at1', 'credito', 181.70, 3);
select pg_temp.esperar_erro(format($$insert into public.pagamentos (oficina_id, atendimento_id, forma, valor, parcelas) values (public.oficina_atual(), %L, 'debito', 10, 2)$$, :'at1'), 'check constraint');
select pg_temp.igual((select (sum(valor) * 100)::bigint from public.pagamentos where atendimento_id = :'at1' and registrado_por = auth.uid()), 38170, 'pagamentos registrados');
select pg_temp.esperar_erro(format($$select public.registrar_entrega(%L)$$, :'at1'), 'pronto para retirada');
-- Revisão final obrigatória: sem check-list de saída assinado, só com exceção do administrador
select pg_temp.esperar_erro(format($$select public.mudar_status_atendimento(%L, 'pronto')$$, :'at1'), 'revisão final');
select pg_temp.esperar_erro(format($$insert into public.excecoes_atendimento (oficina_id, atendimento_id, tipo, justificativa) values (public.oficina_atual(), %L, 'pronto_sem_revisao', 'Justificativa direta')$$, :'at1'), 'permission denied');
select pg_temp.esperar_erro(format($$select public.registrar_excecao(%L, 'pronto_sem_revisao', 'curta')$$, :'at1'), 'justificativa');
select pg_temp.esperar_erro(format($$select public.registrar_excecao(%L, 'credito_autorizado', 'Cliente fatura no fim do mês')$$, :'at1'), 'Não há saldo');
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar_erro(format($$select public.registrar_excecao(%L, 'pronto_sem_revisao', 'Mecânico tentando liberar')$$, :'at1'), 'Só o administrador');
select pg_temp.igual((select count(*) from (select public.situacao_financeira(:'at1') s) x where s is not null), 0, 'mecânico não vê a situação financeira');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.registrar_excecao(:'at1', 'pronto_sem_revisao', 'Revisão feita no papel, cliente com pressa');
select pg_temp.esperar_erro(format($$select public.registrar_excecao(%L, 'pronto_sem_revisao', 'Revisão feita no papel, de novo')$$, :'at1'), 'já foi autorizada');
select pg_temp.igual((select count(*) from public.eventos_atendimento where atendimento_id = :'at1' and texto like 'Exceção autorizada%pronto sem revisão final. Motivo: Revisão feita no papel%'), 1, 'exceção entra na linha do tempo');
select public.mudar_status_atendimento(:'at1', 'pronto');
select pg_temp.igual((select count(*) from (select public.situacao_financeira(:'at1') s) x where s = 'quitado'), 1, 'pagamentos cobrem o aprovado: quitado');
insert into public.checklists (oficina_id, atendimento_id, tipo) values (public.oficina_atual(), :'at1', 'saida');
select pg_temp.esperar_erro(format($$select public.registrar_entrega(%L)$$, :'at1'), 'check-list de saída');
delete from public.checklists where atendimento_id = :'at1' and tipo = 'saida';
select public.registrar_entrega(:'at1', 'Maria');
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at1' and encerrado_em is not null and encerrado_por = auth.uid()), 1, 'entregue e quitado: OS encerrada');
select pg_temp.igual((select count(*) from public.eventos_atendimento where atendimento_id = :'at1' and texto like 'OS encerrada%'), 1, 'encerramento na linha do tempo');
select pg_temp.esperar_erro(format($$update public.atendimentos set encerrado_em = null where id = %L$$, :'at1'), 'automaticamente');
select pg_temp.igual((select count(*) from public.estoque_movimentos where peca_id = :'p_est' and tipo = 'saida' and origem = 'entrega' and saldo_apos = 0), 1, 'entrega dá baixa da peça no estoque');
select pg_temp.igual((select estoque_atual from public.pecas where id = :'p_est')::int, 0, 'saldo volta a zero (comprada e usada)');
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at1' and status = 'entregue' and entregue_por = auth.uid()
  and garantia_ate = (now() at time zone 'America/Sao_Paulo')::date + 90), 1, 'entrega registrada com garantia de 90 dias');
select pg_temp.igual((select count(*) from public.eventos_atendimento where atendimento_id = :'at1' and status = 'entregue' and texto = 'Retirado pelo cliente (Maria)'), 1, 'entrega na linha do tempo');
select pg_temp.esperar_erro(format($$select public.mudar_status_atendimento(%L, 'pronto')$$, :'at1'), 'já entregue');
select pg_temp.esperar_erro(format($$update public.atendimentos set status = 'pronto' where id = %L$$, :'at1'), 'já entregue');
select pg_temp.esperar_erro(format($$select public.reabrir_tarefa(%L)$$, :'t_extra'), 'encerrado');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.pagamentos), 0, 'oficina B não vê pagamentos de A');

-- Cancelamento pelo administrador
reset role;
select id as at2 from public.atendimentos where numero = 2 \gset
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.mudar_status_atendimento(:'at2', 'cancelado', 'Cliente desistiu');
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at2' and status = 'cancelado'), 1, 'admin cancela atendimento');
reset role;

-- ===================== Fase 5: notificações =====================
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from public.notificacoes where atendimento_id = :'at1' and situacao = 'pendente'), 1, 'só o último aviso fica pendente');
select pg_temp.igual((select count(*) from public.notificacoes where atendimento_id = :'at1' and situacao = 'pendente' and canal = 'whatsapp' and status = 'entregue'), 1, 'aviso de WhatsApp da entrega pendente');
select pg_temp.igual((select (count(*) >= 3)::int from public.notificacoes where atendimento_id = :'at1' and situacao = 'descartada'), 1, 'avisos desatualizados descartados');
select pg_temp.igual((select count(*) from public.notificacoes where atendimento_id = :'at1' and canal = 'email'), 0, 'sem e-mail quando a oficina não ativou');
select pg_temp.igual((select count(*) from public.notificacoes where atendimento_id = :'at2'), 0, 'cancelamento não avisa por padrão');
select pg_temp.esperar_erro($$insert into public.notificacoes (oficina_id, atendimento_id, canal, status) select oficina_id, id, 'whatsapp', 'pronto' from public.atendimentos limit 1$$, 'permission denied');
select pg_temp.esperar_erro($$update public.oficinas set notificar_status = '{recebido}'$$, 'check constraint');
update public.oficinas set notificar_email = true, notificar_status = '{em_execucao,pronto}';
update public.clientes set email = 'joao@exemplo.com';
insert into public.atendimentos (oficina_id, cliente_id, veiculo_id)
  select public.oficina_atual(), v.cliente_id, v.id from public.veiculos v returning id as at3 \gset
select public.mudar_status_atendimento(:'at3', 'em_execucao');
select pg_temp.igual((select count(*) from public.notificacoes where atendimento_id = :'at3' and situacao = 'pendente'), 2, 'aviso por WhatsApp e e-mail');
select id as n_wa from public.notificacoes where atendimento_id = :'at3' and canal = 'whatsapp' and situacao = 'pendente' \gset

-- Mecânico processa e-mails, mas não envia WhatsApp
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar_erro(format($$select public.atualizar_notificacao(%L, 'enviada')$$, :'n_wa'), 'balcão');
select id as n_em from public.reservar_emails(5) \gset
select pg_temp.igual((select count(*) from public.reservar_emails(5)), 0, 'e-mail reservado não é entregue duas vezes');
select public.atualizar_notificacao(:'n_em', 'enviada');
select pg_temp.igual((select count(*) from public.notificacoes where id = :'n_em' and situacao = 'enviada' and enviada_por = auth.uid()), 1, 'e-mail marcado como enviado');
select pg_temp.esperar_erro(format($$select public.atualizar_notificacao(%L, 'falhou')$$, :'n_em'), 'já foi');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.notificacoes), 0, 'oficina B não vê avisos de A');
select pg_temp.igual((select count(*) from public.reservar_emails(5)), 0, 'oficina B não reserva e-mails de A');
select pg_temp.esperar_erro(format($$select public.atualizar_notificacao(%L, 'enviada')$$, :'n_wa'), 'não encontrado');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.atualizar_notificacao(:'n_wa', 'enviada');
select pg_temp.igual((select count(*) from public.notificacoes where id = :'n_wa' and situacao = 'enviada'), 1, 'balcão marca WhatsApp como enviado');

-- E-mail que falha 3 vezes é desistido
select public.registrar_excecao(:'at3', 'pronto_sem_revisao', 'Teste de avisos por e-mail');
select public.mudar_status_atendimento(:'at3', 'pronto');
reset role;
update public.notificacoes set tentativas = 3, reservada_em = now() - interval '10 minutes' where atendimento_id = :'at3' and canal = 'email' and situacao = 'pendente';
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from public.reservar_emails(5)), 0, 'e-mail esgotado não é reenviado');
select pg_temp.igual((select count(*) from public.notificacoes where atendimento_id = :'at3' and canal = 'email' and situacao = 'falhou'), 1, 'e-mail marcado como falho após 3 tentativas');
reset role;
set role anon;
select pg_temp.esperar_erro($$select public.reservar_emails(5)$$, 'permission denied');
reset role;

-- ===================== Fase 5: indicadores =====================
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.indicadores(current_date - 2, current_date + 2) as ind \gset
select pg_temp.igual((((:'ind')::jsonb->>'faturamento')::numeric * 100)::bigint, 38170, 'faturamento soma os pagamentos do período');
select pg_temp.igual(((:'ind')::jsonb->>'recebimentos')::int, 2, 'quantidade de recebimentos');
select pg_temp.igual(((:'ind')::jsonb->>'entregues')::int, 1, 'veículos entregues no período');
select pg_temp.igual(((:'ind')::jsonb->>'abertos')::int, 3, 'atendimentos abertos no período');
select pg_temp.igual(jsonb_array_length((:'ind')::jsonb->'por_forma'), 2, 'recebimentos agrupados por forma');
select pg_temp.igual((select count(*) from jsonb_array_elements((:'ind')::jsonb->'mecanicos') m where m->>'nome' = 'Carlos' and (m->>'tarefas')::int >= 2 and (m->>'horas')::numeric >= 1), 1, 'produtividade do mecânico (horas e tarefas)');
select pg_temp.igual((select count(*) from jsonb_array_elements((:'ind')::jsonb->'top_servicos') s where s->>'descricao' = 'Alinhamento'), 0, 'serviço recusado fora do ranking');
select pg_temp.igual((((:'ind')::jsonb->>'ticket_medio')::numeric > 0)::int, 1, 'ticket médio calculado');
select pg_temp.igual((select count(*) from jsonb_array_elements((:'ind')::jsonb->'mecanicos') m where not (m ? 'entregues' and m ? 'voltaram')), 0, 'indicadores trazem retornos por mecânico');
select pg_temp.igual(((public.indicadores(current_date - 400, current_date - 300))->>'faturamento')::numeric::bigint, 0, 'período sem movimento zera os valores');
select pg_temp.esperar_erro($$select public.indicadores(current_date, current_date - 1)$$, 'Período inválido');
select pg_temp.esperar_erro($$select public.indicadores(current_date - 500, current_date)$$, 'Período inválido');
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar_erro($$select public.indicadores(current_date - 2, current_date + 2)$$, 'não tem permissão');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual(((public.indicadores(current_date - 2, current_date + 2))->>'faturamento')::numeric::bigint, 0, 'oficina B não vê o faturamento de A');
reset role;
set role anon;
select pg_temp.esperar_erro($$select public.indicadores(current_date - 2, current_date + 2)$$, 'permission denied');
reset role;

-- ===================== Consulta de placa =====================
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.consultas_placa (oficina_id, placa, encontrado, dados)
  values (public.oficina_atual(), 'ABC1D23', true, '{"brand":"FIAT"}');
select pg_temp.igual((select count(*) from public.consultas_placa where consultado_por = auth.uid()), 1, 'balcão guarda a consulta de placa');
select pg_temp.esperar_erro($$insert into public.consultas_placa (oficina_id, placa, encontrado) values (public.oficina_atual(), 'ABC1D23', false)$$, 'duplicate key');
select pg_temp.esperar_erro($$insert into public.consultas_placa (oficina_id, placa, encontrado) values (public.oficina_atual(), 'abc-123', false)$$, 'check constraint');
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar_erro($$insert into public.consultas_placa (oficina_id, placa, encontrado) values (public.oficina_atual(), 'XYZ9876', false)$$, 'row-level security');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.consultas_placa), 0, 'oficina B não vê consultas de A');
reset role;
set role anon;
select pg_temp.esperar_erro($$select * from public.consultas_placa$$, 'permission denied');
reset role;

-- ===================== Interface: pedido de peça e identidade =====================
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select id as at_aberto, token_publico as tok_id from public.atendimentos where status not in ('entregue', 'cancelado') order by numero limit 1 \gset
select public.solicitar_peca(:'at_aberto', 'Pastilha dianteira', 2) as t_pedida \gset
select pg_temp.igual((select count(*) from public.os_tarefas where id = :'t_pedida' and tipo = 'peca' and status = 'pendente' and quantidade = 2), 1, 'mecânico pede peça e vira tarefa pendente');
select pg_temp.igual((select count(*) from public.eventos_atendimento where atendimento_id = :'at_aberto' and texto = 'Pedido de peça: Pastilha dianteira (× 2)' and not publico), 1, 'pedido de peça fica na linha do tempo (interno)');
select pg_temp.esperar_erro(format($$select public.solicitar_peca(%L, '  ')$$, :'at_aberto'), 'Descreva a peça');
select pg_temp.esperar_erro(format($$select public.solicitar_peca(%L, 'Filtro', 0)$$, :'at_aberto'), 'Quantidade inválida');
select pg_temp.esperar_erro(format($$select public.solicitar_peca(%L, 'Filtro')$$, :'at1'), 'encerrado');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.esperar_erro(format($$select public.solicitar_peca(%L, 'Filtro')$$, :'at_aberto'), 'não encontrado');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update public.oficinas set cor_marca = '#1d4ed8', logo = 'data:image/png;base64,iVBORw0KGgo=' where id = public.oficina_atual();
select pg_temp.esperar_erro($$update public.oficinas set cor_marca = 'azul' where id = public.oficina_atual()$$, 'check constraint');
select pg_temp.esperar_erro($$update public.oficinas set logo = 'javascript:alert(1)' where id = public.oficina_atual()$$, 'check constraint');
reset role;
set role anon;
select pg_temp.igual((select count(*) from (select public.identidade_publica(:'tok_id') j) s where j->>'cor' = '#1d4ed8' and j->>'logo' like 'data:image/png%'), 1, 'link do atendimento recebe logo e cor da oficina');
select pg_temp.igual((select count(*) from (select public.identidade_publica(:'otok') j) s where j->>'cor' = '#1d4ed8'), 1, 'link do orçamento recebe a cor da oficina');
select pg_temp.igual((select count(*) from (select public.identidade_publica(gen_random_uuid()) j) s where j is not null), 0, 'token errado não mostra a oficina');
select pg_temp.esperar_erro(format($$select public.solicitar_peca(%L, 'Filtro')$$, :'at_aberto'), 'permission denied');
reset role;

-- ===================== Agenda =====================
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.agendamentos (oficina_id, cliente_id, veiculo_id, nome, telefone, servico, inicio)
values (public.oficina_atual(), :'cli_a2', :'vei_a', 'João da Silva', '11988887777', 'Revisão 10 mil km', now() + interval '1 day')
returning id as ag1, token_publico as agtok \gset
insert into public.agendamentos (oficina_id, nome, placa, servico, inicio)
values (public.oficina_atual(), 'Cliente Novo', 'XYZ9A88', 'Barulho na suspensão', now() + interval '2 days');
select pg_temp.igual((select count(*) from public.agendamentos), 2, 'balcão marca agendamentos (cadastrado e novo)');
select pg_temp.esperar_erro($$insert into public.agendamentos (oficina_id, nome, servico, inicio, telefone) values (public.oficina_atual(), 'X', 'Y', now(), '12')$$, 'check constraint');
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.igual((select count(*) from public.agendamentos), 2, 'mecânico vê a agenda');
select pg_temp.esperar_erro($$insert into public.agendamentos (oficina_id, nome, servico, inicio) values (public.oficina_atual(), 'X', 'Y', now())$$, 'row-level security');
update public.agendamentos set status = 'cancelado';
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from public.agendamentos where status = 'agendado'), 2, 'mecânico não altera a agenda');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.agendamentos), 0, 'oficina B não vê a agenda de A');
select pg_temp.esperar_erro(format($$insert into public.agendamentos (oficina_id, cliente_id, nome, servico, inicio) values (public.oficina_atual(), %L, 'X', 'Y', now())$$, :'cli_a2'), 'Cliente não encontrado');
reset role;
set role anon;
select pg_temp.igual((select count(*) from (select public.agendamento_publico(:'agtok') j) s where j->'agendamento'->>'servico' = 'Revisão 10 mil km' and j->'agendamento'->>'nome' = 'João'), 1, 'cliente vê o agendamento pelo link (só o primeiro nome)');
select pg_temp.igual((select count(*) from (select public.agendamento_publico(gen_random_uuid()) j) s where j is not null), 0, 'token errado não mostra agendamento');
select pg_temp.igual((select count(*) from (select public.responder_agendamento(:'agtok', true) r) s where r = 'confirmado'), 1, 'cliente confirma pelo link');
select pg_temp.esperar_erro($$select * from public.agendamentos$$, 'permission denied');
reset role;
select pg_temp.igual((select count(*) from public.agendamentos where id = :'ag1' and confirmado_pelo_cliente and confirmado_em is not null), 1, 'confirmação registrada');
update public.agendamentos set status = 'chegou' where id = :'ag1';
set role anon;
select pg_temp.esperar_erro(format($$select public.responder_agendamento(%L, false)$$, :'agtok'), 'não pode mais ser alterado');
reset role;

-- ===================== Agenda online =====================
select ((now() at time zone 'America/Sao_Paulo')::date + 5) as d5, ((now() at time zone 'America/Sao_Paulo')::date + 6) as d6,
       ((now() at time zone 'America/Sao_Paulo')::date + 7) as d7, ((now() at time zone 'America/Sao_Paulo')::date + 8) as d8 \gset
select ((:'d5'::date + time '10:00') at time zone 'America/Sao_Paulo') as h10, ((:'d5'::date + time '11:00') at time zone 'America/Sao_Paulo') as h11,
       ((:'d5'::date + time '12:00') at time zone 'America/Sao_Paulo') as h12, ((:'d5'::date + time '10:30') at time zone 'America/Sao_Paulo') as h1030 \gset
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.esperar_erro($$update public.oficinas set agenda_online = true where id = public.oficina_atual()$$, 'oficinas_agenda_link_obrigatorio');
select pg_temp.esperar_erro($$update public.oficinas set agenda_link = 'Com Espaço' where id = public.oficina_atual()$$, 'check constraint');
select pg_temp.esperar_erro($$update public.oficinas set agenda_abre = '18:00', agenda_fecha = '08:00' where id = public.oficina_atual()$$, 'oficinas_agenda_expediente');
select pg_temp.esperar_erro($$update public.oficinas set agenda_tipos = '{"",Revisão}' where id = public.oficina_atual()$$, 'oficinas_agenda_tipos');
select pg_temp.esperar_erro($$update public.oficinas set agenda_dias = '{1,9}' where id = public.oficina_atual()$$, 'check constraint');
update public.oficinas set agenda_online = true, agenda_link = 'oficina-a', agenda_dias = '{0,1,2,3,4,5,6}',
  agenda_abre = '08:00', agenda_fecha = '18:00', agenda_pausa_inicio = '12:00', agenda_pausa_fim = '13:00',
  agenda_intervalo_min = 60, agenda_vagas = 1, agenda_antecedencia_horas = 0, agenda_janela_dias = 30
 where id = public.oficina_atual();
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
update public.oficinas set agenda_online = false where id = public.oficina_atual();
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.esperar_erro($$update public.oficinas set agenda_link = 'oficina-a' where id = public.oficina_atual()$$, 'duplicate key');
reset role;
select pg_temp.igual((select count(*) from public.oficinas where agenda_link = 'oficina-a' and agenda_online), 1, 'admin liga a agenda online (mecânico não desliga)');

set role anon;
select pg_temp.igual((select count(*) from (select public.agenda_publica('oficina-a') j) s where jsonb_array_length(j->'tipos') = 3 and jsonb_array_length(j->'dias') = 31 and j->'oficina'->>'nome' is not null), 1, 'página pública mostra tipos e os dias do prazo');
select pg_temp.igual((select count(*) from (select public.agenda_publica('OFICINA-A ') j) s where j is not null), 1, 'link aceita maiúsculas e espaços');
select pg_temp.igual((select count(*) from (select public.agenda_publica('nao-existe') j) s where j is not null), 0, 'link inexistente não mostra nada');
select pg_temp.igual((select jsonb_array_length(public.horarios_livres_agenda('oficina-a', :'d5'))), 9, 'expediente 8h-18h de hora em hora, sem o almoço: 9 horários');
select pg_temp.igual((select jsonb_array_length(public.horarios_livres_agenda('oficina-a', (now() at time zone 'America/Sao_Paulo')::date + 40))), 0, 'além do prazo não há horários');
select pg_temp.igual((select jsonb_array_length(public.horarios_livres_agenda('oficina-a', (now() at time zone 'America/Sao_Paulo')::date - 1))), 0, 'dia passado não tem horários');
select pg_temp.esperar_erro($$select * from public.vagas_agenda(gen_random_uuid(), current_date)$$, 'permission denied');
select pg_temp.esperar_erro($$select * from public.agendamentos$$, 'permission denied');

select pg_temp.esperar_erro($$select public.solicitar_agendamento('oficina-a', now(), 'Revisão', 'X', '11955554444', 'XYZ1A23', null, null, true)$$, 'permission denied');
-- O pedido só passa pelo servidor do site (que antes confere se é uma pessoa).
set role service_role;
select public.solicitar_agendamento('oficina-a', :'h10', 'Revisão', '  Maria   Souza ', '(11) 97777-6666', 'abc-1d23', 'Gol 2015', 'Barulho ao frear', true) ->> 'token' as tok_online \gset
select pg_temp.igual((select count(*) from (select public.agendamento_publico(:'tok_online') j) s where j->'agendamento'->>'status' = 'solicitado' and j->'agendamento'->>'origem' = 'online' and j->'oficina'->>'agenda' = 'oficina-a'), 1, 'pedido feito aparece no link como solicitado');
select pg_temp.igual((select jsonb_array_length(public.horarios_livres_agenda('oficina-a', :'d5'))), 8, 'horário pedido sai da lista');
select pg_temp.igual((select count(*) from (select public.solicitar_agendamento('oficina-a', :'h11', 'Revisão', 'Maria', '11977776666', 'XYZ1A23', null, null, true) r) s where r->>'estado' = 'repetido'), 1, 'mesmo WhatsApp no mesmo dia é recusado');
select pg_temp.igual((select count(*) from (select public.solicitar_agendamento('oficina-a', :'h11', 'Revisão', 'Outra Pessoa', '11955554444', 'ABC1D23', null, null, true) r) s where r->>'estado' = 'repetido'), 1, 'mesma placa no mesmo dia é recusada');
select pg_temp.igual((select count(*) from (select public.solicitar_agendamento('oficina-a', :'h10', 'Revisão', 'Outra Pessoa', '11955554444', 'XYZ1A23', null, null, true) r) s where r->>'estado' = 'ocupado'), 1, 'horário sem vaga é recusado');
select pg_temp.igual((select count(*) from (select public.solicitar_agendamento('oficina-a', :'h12', 'Revisão', 'Outra Pessoa', '11955554444', 'XYZ1A23', null, null, true) r) s where r->>'estado' = 'ocupado'), 1, 'horário do almoço é recusado');
select pg_temp.igual((select count(*) from (select public.solicitar_agendamento('oficina-a', :'h1030', 'Revisão', 'Outra Pessoa', '11955554444', 'XYZ1A23', null, null, true) r) s where r->>'estado' = 'ocupado'), 1, 'horário fora da grade é recusado');
select pg_temp.esperar_erro(format($$select public.solicitar_agendamento('oficina-a', %L, 'Revisão', 'Outra', '11955554444', 'XYZ1A23', null, null, false)$$, :'h11'), 'aviso de privacidade');
select pg_temp.esperar_erro(format($$select public.solicitar_agendamento('oficina-a', %L, 'Troca de motor', 'Outra', '11955554444', 'XYZ1A23', null, null, true)$$, :'h11'), 'tipo de atendimento');
select pg_temp.esperar_erro(format($$select public.solicitar_agendamento('oficina-a', %L, 'Revisão', 'Outra', '1234', 'XYZ1A23', null, null, true)$$, :'h11'), 'WhatsApp com DDD');
select pg_temp.esperar_erro(format($$select public.solicitar_agendamento('oficina-a', %L, 'Revisão', 'Outra', '11955554444', '123', null, null, true)$$, :'h11'), 'Placa inválida');
select pg_temp.esperar_erro(format($$select public.solicitar_agendamento('nao-existe', %L, 'Revisão', 'Outra', '11955554444', 'XYZ1A23', null, null, true)$$, :'h11'), 'não está recebendo');
select pg_temp.esperar_erro(format($$select public.responder_agendamento(%L, true)$$, :'tok_online'), 'ainda vai confirmar');
-- Limite de pedidos em aberto do mesmo WhatsApp (3)
select pg_temp.igual((select count(*) from (select public.solicitar_agendamento('oficina-a', ((:'d6'::date + time '09:00') at time zone 'America/Sao_Paulo'), 'Revisão', 'Maria', '11977776666', 'ABC1D23', null, null, true) r) s where r->>'estado' = 'ok'), 1, 'mesmo cliente pode pedir em outro dia');
select pg_temp.igual((select count(*) from (select public.solicitar_agendamento('oficina-a', ((:'d7'::date + time '09:00') at time zone 'America/Sao_Paulo'), 'Revisão', 'Maria', '11977776666', 'ABC1D23', null, null, true) r) s where r->>'estado' = 'ok'), 1, 'terceiro pedido em aberto ainda passa');
select pg_temp.igual((select count(*) from (select public.solicitar_agendamento('oficina-a', ((:'d8'::date + time '09:00') at time zone 'America/Sao_Paulo'), 'Revisão', 'Maria', '11977776666', 'ABC1D23', null, null, true) r) s where r->>'estado' = 'muitos'), 1, 'quarto pedido em aberto do mesmo WhatsApp é barrado');
reset role;
select pg_temp.igual((select count(*) from public.agendamentos where token_publico = :'tok_online' and nome = 'Maria Souza' and telefone = '11977776666' and placa = 'ABC1D23' and consentimento_em is not null and duracao_min = 60 and criado_por is null), 1, 'pedido gravado com dados normalizados e aceite');

-- Marcação da equipe no mesmo dia também bloqueia o pedido online do mesmo cliente
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.agendamentos (oficina_id, nome, telefone, servico, inicio)
values (public.oficina_atual(), 'Carlos', '11944443333', 'Alinhamento', ((:'d6'::date + time '15:00') at time zone 'America/Sao_Paulo'));
select pg_temp.igual((select count(*) from public.agendamentos where token_publico = :'tok_online' and status = 'solicitado' and origem = 'online'), 1, 'balcão vê o pedido online');
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
update public.agendamentos set status = 'confirmado' where token_publico = :'tok_online';
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.agendamentos where token_publico = :'tok_online'), 0, 'outra oficina não vê o pedido');
reset role;
select pg_temp.igual((select count(*) from public.agendamentos where token_publico = :'tok_online' and status = 'solicitado'), 1, 'mecânico não aceita pedido');
set role anon;
set role service_role;
select pg_temp.igual((select count(*) from (select public.solicitar_agendamento('oficina-a', ((:'d6'::date + time '10:00') at time zone 'America/Sao_Paulo'), 'Revisão', 'Carlos', '11944443333', 'QWE1R23', null, null, true) r) s where r->>'estado' = 'repetido'), 1, 'cliente marcado pelo balcão não pede outro horário no mesmo dia');
set role anon;
select pg_temp.igual((select jsonb_array_length(public.horarios_livres_agenda('oficina-a', :'d6'))), 7, 'marcação do balcão ocupa a vaga');
reset role;

set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update public.agendamentos set status = 'confirmado', confirmado_pelo_cliente = true where token_publico = :'tok_online';
reset role;
set role anon;
select pg_temp.igual((select count(*) from (select public.agendamento_publico(:'tok_online') j) s where j->'agendamento'->>'status' = 'confirmado'), 1, 'oficina aceita o pedido');
select pg_temp.igual((select count(*) from (select public.responder_agendamento(:'tok_online', false) r) s where r = 'cancelado'), 1, 'cliente desiste pelo link');
select pg_temp.igual((select jsonb_array_length(public.horarios_livres_agenda('oficina-a', :'d5'))), 9, 'desistência libera o horário');
reset role;

-- Agenda desligada ou oficina sem liberação: link some
update public.oficinas set acesso = 'em_analise' where agenda_link = 'oficina-a';
set role anon;
select pg_temp.igual((select count(*) from (select public.agenda_publica('oficina-a') j) s where j is not null), 0, 'oficina sem liberação não recebe pedidos');
reset role;
update public.oficinas set acesso = 'liberada' where agenda_link = 'oficina-a';

-- Pedido não respondido até o horário é encerrado de madrugada
insert into public.agendamentos (oficina_id, nome, servico, inicio, status, origem)
values (:'ofa', 'Pedido Esquecido', 'Revisão', now() - interval '1 day', 'solicitado', 'online');
select public.marcar_faltas_agenda(:'ofa') \gset
select pg_temp.igual((select count(*) from public.agendamentos where nome = 'Pedido Esquecido' and status = 'cancelado' and motivo_recusa is not null), 1, 'pedido sem resposta é encerrado');
update public.oficinas set agenda_online = false where id = :'ofa';

-- ===================== Estoque =====================
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.pecas (oficina_id, descricao, custo, estoque_minimo) values (public.oficina_atual(), 'Óleo 5W30', 30, 4) returning id as p_oleo \gset
insert into public.estoque_movimentos (oficina_id, peca_id, tipo, quantidade, custo_unitario) values (public.oficina_atual(), :'p_oleo', 'entrada', 10, 35);
insert into public.estoque_movimentos (oficina_id, peca_id, tipo, quantidade) values (public.oficina_atual(), :'p_oleo', 'saida', -3);
insert into public.estoque_movimentos (oficina_id, peca_id, tipo, quantidade, observacao) values (public.oficina_atual(), :'p_oleo', 'ajuste', -1, 'Contagem');
select pg_temp.igual((select (estoque_atual * 100)::int from public.pecas where id = :'p_oleo'), 600, 'entrada, saída e ajuste atualizam o saldo');
select pg_temp.igual((select (custo * 100)::int from public.pecas where id = :'p_oleo'), 3500, 'entrada com custo atualiza o custo da peça');
select pg_temp.esperar_erro(format($$insert into public.estoque_movimentos (oficina_id, peca_id, tipo, quantidade) values (public.oficina_atual(), %L, 'entrada', -2)$$, :'p_oleo'), 'check constraint');
select pg_temp.esperar_erro(format($$insert into public.estoque_movimentos (oficina_id, peca_id, tipo, quantidade, origem) values (public.oficina_atual(), %L, 'entrada', 2, 'entrega')$$, :'p_oleo'), 'row-level security');
select pg_temp.esperar_erro(format($$update public.estoque_movimentos set quantidade = 99 where peca_id = %L$$, :'p_oleo'), 'permission denied');
select pg_temp.esperar_erro(format($$delete from public.estoque_movimentos where peca_id = %L$$, :'p_oleo'), 'permission denied');
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.igual((select count(*) from public.estoque_movimentos where peca_id = :'p_oleo'), 3, 'mecânico consulta o estoque');
select pg_temp.esperar_erro(format($$insert into public.estoque_movimentos (oficina_id, peca_id, tipo, quantidade) values (public.oficina_atual(), %L, 'saida', -1)$$, :'p_oleo'), 'row-level security');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.estoque_movimentos), 0, 'oficina B não vê o estoque de A');
select pg_temp.esperar_erro(format($$insert into public.estoque_movimentos (oficina_id, peca_id, tipo, quantidade) values (public.oficina_atual(), %L, 'entrada', 1)$$, :'p_oleo'), 'Peça não encontrada');
reset role;

-- ===================== Pós-venda =====================
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at1'
  and proxima_revisao_em = ((entregue_em at time zone 'America/Sao_Paulo')::date + interval '6 months')::date
  and proxima_revisao_km = 55000), 1, 'entrega calcula a próxima revisão (6 meses / km do check-list + 10 mil)');
select pg_temp.igual((select count(*) from public.veiculos v join public.atendimentos a on a.veiculo_id = v.id where a.id = :'at1' and v.km_atual = 45000), 1, 'entrega atualiza o km do veículo');
set role anon;
select pg_temp.igual((select count(*) from (select public.pesquisa_publica(:'at1tok') j) s where (j->>'pode_responder')::boolean), 1, 'cliente pode avaliar depois da entrega');
select pg_temp.esperar_erro(format($$select public.responder_pesquisa(%L, 11::smallint)$$, :'at1tok'), 'nota de 0 a 10');
select public.responder_pesquisa(:'at1tok', 9::smallint, '  Ótimo atendimento  ');
select pg_temp.esperar_erro(format($$select public.responder_pesquisa(%L, 3::smallint)$$, :'at1tok'), 'já foi avaliado');
select pg_temp.igual((select count(*) from (select public.pesquisa_publica(:'at1tok') j) s where (j->>'respondida')::boolean and not (j->>'pode_responder')::boolean), 1, 'avaliação respondida uma vez só');
select pg_temp.esperar_erro($$select count(*) from public.pesquisas_satisfacao$$, 'permission denied');
reset role;
select token_publico as at2tok from public.atendimentos where id = :'at2' \gset
set role anon;
select pg_temp.esperar_erro(format($$select public.responder_pesquisa(%L, 5::smallint)$$, :'at2tok'), 'depois da entrega');
select pg_temp.esperar_erro(format($$select public.responder_pesquisa(%L, 5::smallint)$$, gen_random_uuid()), 'Link inválido');
reset role;
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from public.pesquisas_satisfacao where atendimento_id = :'at1' and nota = 9 and comentario = 'Ótimo atendimento'), 1, 'oficina vê a avaliação');
select pg_temp.esperar_erro(format($$insert into public.pesquisas_satisfacao (oficina_id, atendimento_id, nota) values (public.oficina_atual(), %L, 10)$$, :'at2'), 'permission denied');
update public.atendimentos set revisao_lembrada_em = now(), garantia_avisada_em = now(), pesquisa_enviada_em = now() where id = :'at1';
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at1' and revisao_lembrada_em is not null), 1, 'balcão registra os contatos de pós-venda');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.pesquisas_satisfacao), 0, 'oficina B não vê avaliações de A');
reset role;

-- ===================== Financeiro =====================
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update public.perfis set comissao_pct = 10 where id = '00000000-0000-0000-0000-00000000000c';
select pg_temp.igual((select count(*) from public.comissoes(current_date - 1, current_date + 1)
  where mecanico_id = '00000000-0000-0000-0000-00000000000c' and servicos >= 1 and base > 0 and valor = round(base * 0.10, 2)), 1, 'comissão de 10% sobre a mão de obra entregue');
select pg_temp.esperar_erro($$select * from public.comissoes(current_date, current_date - 1)$$, 'Período inválido');
insert into public.despesas (descricao, categoria, valor, vencimento) values ('Aluguel', 'aluguel', 2500, current_date) returning id as desp \gset
select pg_temp.esperar_erro($$insert into public.despesas (descricao, valor, vencimento) values ('X', 0, current_date)$$, 'check constraint');
select pg_temp.esperar_erro(format($$update public.despesas set forma = 'pix' where id = %L$$, :'desp'), 'check constraint');
update public.despesas set pago_em = current_date, forma = 'pix' where id = :'desp';
select pg_temp.igual((select count(*) from public.despesas where id = :'desp' and pago_em = current_date), 1, 'balcão registra e paga uma despesa');
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.igual((select count(*) from public.despesas), 0, 'mecânico não vê as despesas');
select pg_temp.esperar_erro($$update public.perfis set comissao_pct = 50 where id = auth.uid()$$, 'Só o administrador');
select pg_temp.igual((select count(*) from public.comissoes(current_date - 1, current_date + 1)), 1, 'mecânico vê só a própria comissão');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.despesas), 0, 'oficina B não vê despesas de A');
select pg_temp.igual((select count(*) from public.comissoes(current_date - 1, current_date + 1) where base > 0), 0, 'oficina B não vê comissões de A');
select pg_temp.esperar_erro(format($$insert into public.despesas (oficina_id, descricao, valor, vencimento) values (%L, 'X', 1, current_date)$$, :'ofa'), 'row-level security');
reset role;

-- ===================== Permissões por perfil =====================
reset role;
update public.perfis set papel = 'atendente' where id = '00000000-0000-0000-0000-00000000000c';
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.igual((select count(*) from public.despesas), 1, 'atendente vê despesas por padrão');
select pg_temp.igual((select count(*) from (select public.tem_permissao('excluir') p) x where not p), 1, 'excluir lançamentos começa desligado');
select pg_temp.esperar_erro(format($$delete from public.despesas where id = %L$$, :'desp'), 'não tem permissão para excluir lançamentos');
select pg_temp.esperar_erro($$update public.perfis set pode_excluir_lancamentos = true where id = auth.uid()$$, 'Só o administrador pode alterar permissões');
update public.pecas set estoque_minimo = 5 where id = :'p_oleo';
update public.pecas set custo = 31 where id = :'p_oleo';
select pg_temp.igual((select count(*) from public.pecas where id = :'p_oleo' and custo = 31 and estoque_minimo = 5), 1, 'atendente muda preço por padrão');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.atendimentos (oficina_id, cliente_id, veiculo_id)
  select public.oficina_atual(), v.cliente_id, v.id from public.veiculos v limit 1 returning id as atp \gset
insert into public.pagamentos (oficina_id, atendimento_id, forma, valor) values (public.oficina_atual(), :'atp', 'pix', 50) returning id as pgp \gset
update public.perfis set pode_ver_financeiro = false, pode_ver_indicadores = false, pode_editar_precos = false
  where id = '00000000-0000-0000-0000-00000000000c';
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.igual((select count(*) from public.despesas), 0, 'sem permissão de financeiro não vê despesas');
select pg_temp.esperar_erro($$insert into public.despesas (descricao, valor, vencimento) values ('X', 1, current_date)$$, 'row-level security');
select pg_temp.esperar_erro($$select public.indicadores(current_date - 2, current_date + 2)$$, 'não tem permissão');
select pg_temp.esperar_erro(format($$update public.pecas set custo = 1 where id = %L$$, :'p_oleo'), 'alterar preços');
select pg_temp.esperar_erro(format($$update public.pecas set preco_venda = 99 where id = %L$$, :'p_oleo'), 'alterar preços');
select pg_temp.esperar_erro(format($$delete from public.pecas where id = %L$$, :'p_oleo'), 'excluir itens do catálogo');
update public.pecas set estoque_minimo = 6 where id = :'p_oleo';
select pg_temp.igual((select count(*) from public.pecas where id = :'p_oleo' and estoque_minimo = 6 and custo = 31), 1, 'sem permissão de preço ainda edita o resto da peça');
select pg_temp.esperar_erro(format($$update public.servicos_catalogo set valor = 1 where oficina_id = %L$$, :'ofa'), 'alterar preços');
select pg_temp.esperar_erro(format($$delete from public.pagamentos where id = %L$$, :'pgp'), 'não tem permissão para excluir lançamentos');
select pg_temp.igual((select count(*) from public.lancamentos_excluidos), 0, 'atendente não vê o registro de exclusões');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update public.perfis set pode_excluir_lancamentos = true where id = '00000000-0000-0000-0000-00000000000c';
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
delete from public.pagamentos where id = :'pgp';
select pg_temp.igual((select count(*) from public.pagamentos where id = :'pgp'), 0, 'com permissão, atendente exclui pagamento');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
delete from public.despesas where id = :'desp';
select pg_temp.igual((select count(*) from public.lancamentos_excluidos where tipo = 'pagamento' and valor = 50 and atendimento_id = :'atp'
  and excluido_por = '00000000-0000-0000-0000-00000000000c' and descricao like 'Pagamento da OS #% (pix)'), 1, 'exclusão do pagamento fica registrada com quem excluiu');
select pg_temp.igual((select count(*) from public.lancamentos_excluidos where tipo = 'despesa' and descricao = 'Aluguel' and valor = 2500
  and excluido_por = '00000000-0000-0000-0000-00000000000a'), 1, 'exclusão da despesa fica registrada');
select pg_temp.esperar_erro($$delete from public.lancamentos_excluidos$$, 'permission denied');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.lancamentos_excluidos), 0, 'oficina B não vê exclusões de A');
reset role;
update public.perfis set papel = 'mecanico', pode_ver_financeiro = true, pode_ver_indicadores = true, pode_editar_precos = true, pode_excluir_lancamentos = false
  where id = '00000000-0000-0000-0000-00000000000c';
delete from public.atendimentos where id = :'atp';

-- ===================== Check-list: assinatura remota =====================
reset role;
insert into public.checklists (oficina_id, atendimento_id, tipo, km, itens)
  select oficina_id, id, 'entrada', 98000, '[]' from public.atendimentos where id = :'at3'
  on conflict (atendimento_id, tipo) do update set km = 98000
  returning id as ckr \gset
insert into public.checklists (oficina_id, atendimento_id, tipo, km, itens)
  select oficina_id, id, 'saida', 98010, '[]' from public.atendimentos where id = :'at3' returning id as ckr_s \gset
update public.checklists set token_assinatura = gen_random_uuid() where id = :'ckr' returning token_assinatura as ttok, updated_at as tver \gset
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.esperar_erro(format($$update public.checklists set assinado_por = 'X', assinatura_dados = 'data:image/png;base64,AAA', finalizado_em = now() where id = %L$$, :'ckr_s'), 'só pelo link');
reset role;
set role anon;
select pg_temp.igual((select count(*) from (select public.checklist_para_assinar(:'ttok') j) s where j->'checklist'->>'tipo' = 'entrada'), 1, 'cliente vê o rascunho pelo link de assinatura');
select pg_temp.igual((select count(*) from (select public.checklist_para_assinar(gen_random_uuid()) j) s where j is not null), 0, 'link de assinatura errado não mostra nada');
select pg_temp.esperar_erro(format($$select public.assinar_checklist_remoto(%L, %L, 'Paulo', 'data:image/png;base64,AAA', '1.2.3.4', 'Teste')$$, :'ttok', :'tver'), 'fotos');
reset role;
insert into public.checklist_fotos (oficina_id, checklist_id, path, referencia)
  select c.oficina_id, c.id, c.oficina_id || '/' || c.id || '/' || s || '.jpg', 'slot:' || s
  from public.checklists c, unnest(array['frente','traseira','lateral_esquerda','lateral_direita','painel']) s where c.id = :'ckr';
select updated_at as tver from public.checklists where id = :'ckr' \gset
set role anon;
select pg_temp.esperar_erro(format($$select public.assinar_checklist_remoto(%L, %L, 'Paulo', 'data:image/png;base64,AAA', '1.2.3.4', 'Teste')$$, :'ttok', (:'tver')::timestamptz - interval '1 second'), 'alterou o check-list');
select pg_temp.esperar_erro(format($$select public.assinar_checklist_remoto(%L, %L, 'Paulo', 'javascript:alert(1)', '1.2.3.4', 'Teste')$$, :'ttok', :'tver'), 'Assinatura inválida');
select pg_temp.esperar_erro(format($$select public.assinar_checklist_remoto(%L, %L, 'Paulo', 'data:image/png;base64,AAA', '1.2.3.4', 'Teste', repeat('x', 1001))$$, :'ttok', :'tver'), '1000 caracteres');
select public.assinar_checklist_remoto(:'ttok', :'tver', 'Paulo Remoto', 'data:image/png;base64,AAA', '1.2.3.4', 'Teste', '  Arranhão no retrovisor já existia  ');
select pg_temp.esperar_erro(format($$select public.assinar_checklist_remoto(%L, %L, 'Paulo', 'data:image/png;base64,AAA', '1.2.3.4', 'Teste')$$, :'ttok', :'tver'), 'já foi assinado');
reset role;
select pg_temp.igual((select count(*) from public.checklists where id = :'ckr' and finalizado_em is not null and assinatura_remota and assinatura_ip = '1.2.3.4' and assinado_por = 'Paulo Remoto'), 1, 'assinatura remota finaliza e registra IP/aparelho');
select pg_temp.igual((select count(*) from public.veiculos v join public.atendimentos a on a.veiculo_id = v.id where a.id = :'at3' and v.km_atual >= 98000), 1, 'assinatura remota atualiza o km do veículo');
select pg_temp.igual((select count(*) from public.eventos_atendimento where atendimento_id = :'at3' and texto like 'Paulo Remoto assinou%'), 1, 'assinatura remota aparece na linha do tempo');
select pg_temp.esperar_erro(format($$update public.checklists set assinatura_dados = null where id = %L$$, :'ckr'), 'assinado não pode');
select pg_temp.igual((select count(*) from public.checklists where id = :'ckr' and comentario_cliente = 'Arranhão no retrovisor já existia'), 1, 'comentário do cliente fica no check-list');
select pg_temp.igual((select count(*) from public.eventos_atendimento where atendimento_id = :'at3' and texto like '%Comentário do cliente: “Arranhão no retrovisor já existia”'), 1, 'comentário do cliente vai para a linha do tempo');
select pg_temp.esperar_erro(format($$update public.checklists set comentario_cliente = null where id = %L$$, :'ckr'), 'assinado não pode');
select pg_temp.igual((select count(*) from (select public.checklist_publico(a.token_publico) j from public.atendimentos a where a.id = :'at3') s where j->'checklist'->>'comentario_cliente' like 'Arranhão%'), 1, 'página pública mostra o comentário do cliente');
-- Assinatura do responsável da oficina: só antes de finalizar, e comentário só pelo link
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update public.checklists set assinatura_oficina_dados = 'data:image/png;base64,BBB', assinatura_oficina_nome = 'Ana' where id = :'ckr_s';
select pg_temp.igual((select count(*) from public.checklists where id = :'ckr_s' and assinatura_oficina_nome = 'Ana'), 1, 'oficina assina o check-list');
select pg_temp.esperar_erro(format($$update public.checklists set assinatura_oficina_dados = 'javascript:x' where id = %L$$, :'ckr_s'), 'check');
select pg_temp.esperar_erro(format($$update public.checklists set comentario_cliente = 'falso' where id = %L$$, :'ckr_s'), 'só pode ser registrado pelo link');
select pg_temp.esperar_erro(format($$update public.checklists set assinatura_oficina_nome = 'Outro' where id = %L$$, :'ckr'), 'assinado não pode');
reset role;
-- Tipo do veículo e do modelo
select pg_temp.esperar_erro(format($$update public.veiculos set tipo = 'aviao' where oficina_id = %L$$, :'ofa'), 'check');
select pg_temp.esperar_erro(format($$update public.checklist_modelos set tipo_veiculo = 'barco' where oficina_id = %L$$, :'ofa'), 'check');
delete from public.checklists where id = :'ckr_s';

-- Dados fiscais: admin grava; equipe só lê; outra oficina não vê
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.fiscal_oficinas (oficina_id, razao_social, regime_tributario, uf, codigo_ibge, cep, nfse_nbs, nfse_item_lc116, nfe_cfop_interno, nfe_cst_csosn)
  values (public.oficina_atual(), 'Oficina A Ltda', 'simples_nacional', 'SP', '3550308', '01001000', '120013100', '14.01', '5405', '500');
select pg_temp.igual((select count(*) from public.fiscal_oficinas where razao_social = 'Oficina A Ltda' and ambiente = 'homologacao' and nfe_proximo_numero = 1), 1, 'admin grava dados fiscais (homologação por padrão)');
select pg_temp.esperar_erro($$update public.fiscal_oficinas set codigo_ibge = '3304557' where oficina_id = public.oficina_atual()$$, 'fiscal_ibge_uf');
select pg_temp.esperar_erro($$update public.fiscal_oficinas set nfe_cfop_interno = '6102' where oficina_id = public.oficina_atual()$$, 'check');
select pg_temp.esperar_erro($$update public.fiscal_oficinas set nfse_aliquota_iss = 6 where oficina_id = public.oficina_atual()$$, 'check');
select pg_temp.esperar_erro($$update public.fiscal_oficinas set regime_tributario = 'outro' where oficina_id = public.oficina_atual()$$, 'check');
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.igual((select count(*) from public.fiscal_oficinas), 1, 'equipe lê os dados fiscais');
update public.fiscal_oficinas set razao_social = 'Hack' where oficina_id = public.oficina_atual();
select pg_temp.igual((select count(*) from public.fiscal_oficinas where razao_social = 'Hack'), 0, 'mecânico não altera dados fiscais');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.fiscal_oficinas), 0, 'outra oficina não vê dados fiscais');
select pg_temp.esperar_erro(format($$insert into public.fiscal_oficinas (oficina_id) values (%L)$$, :'ofa'), 'row-level security');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update public.pecas set ncm = '87083090', origem = 0, unidade = 'UN', cest = '0107500' where id = :'p_oleo';
select pg_temp.igual((select count(*) from public.pecas where ncm = '87083090' and origem = 0), 1, 'peça recebe NCM e origem');
select pg_temp.esperar_erro(format($$update public.pecas set ncm = '8708' where id = %L$$, :'p_oleo'), 'check');
select pg_temp.esperar_erro(format($$update public.pecas set origem = 9 where id = %L$$, :'p_oleo'), 'check');
-- Cliente PJ: dados para nota fiscal
insert into public.clientes (oficina_id, tipo_pessoa, nome, documento, nome_fantasia, indicador_ie, inscricao_estadual, inscricao_municipal, email_nota, cep, logradouro, numero, bairro, municipio, uf, codigo_ibge)
  values (public.oficina_atual(), 'PJ', 'Transportes Teste Ltda', '11222333000181', 'Transteste', 'contribuinte', '110042490114', '12345', 'fin@transteste.com', '01001000', 'Praça da Sé', '100', 'Sé', 'São Paulo', 'SP', '3550308')
  returning id as cli_pj \gset
select pg_temp.igual((select count(*) from public.clientes where id = :'cli_pj' and indicador_ie = 'contribuinte' and codigo_ibge = '3550308'), 1, 'cliente PJ grava dados fiscais e endereço estruturado');
select pg_temp.esperar_erro(format($$update public.clientes set codigo_ibge = '3304557' where id = %L$$, :'cli_pj'), 'clientes_ibge_uf');
select pg_temp.esperar_erro(format($$update public.clientes set inscricao_estadual = null where id = %L$$, :'cli_pj'), 'clientes_ie_contribuinte');
select pg_temp.esperar_erro(format($$update public.clientes set inscricao_estadual = 'ISENTO' where id = %L$$, :'cli_pj'), 'clientes_ie_contribuinte');
select pg_temp.esperar_erro(format($$update public.clientes set indicador_ie = 'talvez' where id = %L$$, :'cli_pj'), 'check');
select pg_temp.esperar_erro(format($$update public.clientes set inscricao_estadual = '12.345' where id = %L$$, :'cli_pj'), 'check');
select pg_temp.esperar_erro(format($$update public.clientes set email_nota = 'sem-arroba' where id = %L$$, :'cli_pj'), 'check');
update public.clientes set indicador_ie = 'isento', inscricao_estadual = 'ISENTO' where id = :'cli_pj';
select pg_temp.igual((select count(*) from public.clientes where id = :'cli_pj' and indicador_ie = 'isento'), 1, 'cliente isento de IE aceita ISENTO');
delete from public.clientes where id = :'cli_pj';
select pg_temp.esperar_erro(format($$update public.pecas set gtin = '123' where id = %L$$, :'p_oleo'), 'check');
select pg_temp.esperar_erro(format($$update public.pecas set unidade = 'un' where id = %L$$, :'p_oleo'), 'check');
reset role;

-- Interface E: meta do mês e explicação do serviço
select pg_temp.esperar_erro(format($$update public.oficinas set meta_faturamento_mensal = -1 where id = %L$$, :'ofa'), 'check');
update public.oficinas set meta_faturamento_mensal = 50000 where id = :'ofa';
insert into public.servicos_catalogo (oficina_id, nome, valor, explicacao) values (:'ofa', 'Serviço explicado', 10, 'Troca do fluido que protege o motor.');
select pg_temp.esperar_erro(format($$update public.servicos_catalogo set explicacao = repeat('x', 501) where oficina_id = %L$$, :'ofa'), 'check');

-- Etapa 1 AutoSyn: saldo em aberto, crédito autorizado, reabertura e entrega com pendência
reset role;
update public.perfis set papel = 'atendente' where id = '00000000-0000-0000-0000-00000000000c';
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select id as pg1 from public.pagamentos where atendimento_id = :'at1' and forma = 'pix' \gset
select pg_temp.esperar_erro(format($$delete from public.pagamentos where id = %L$$, :'pg1'), 'Só o administrador');
select pg_temp.esperar_erro(format($$select public.registrar_excecao(%L, 'credito_autorizado', 'Atendente tentando liberar')$$, :'at1'), 'Só o administrador');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
delete from public.pagamentos where id = :'pg1';
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at1' and encerrado_em is null), 1, 'pagamento excluído reabre a OS');
select pg_temp.igual((select count(*) from (select public.situacao_financeira(:'at1') s) x where s = 'parcial'), 1, 'pago em parte: parcial');
select pg_temp.igual((select count(*) from public.eventos_atendimento where atendimento_id = :'at1' and texto = 'OS reaberta: há saldo em aberto'), 1, 'reabertura na linha do tempo');
select public.registrar_excecao(:'at1', 'credito_autorizado', 'Cliente frotista, fatura no dia 10');
select pg_temp.igual((select count(*) from public.excecoes_atendimento where atendimento_id = :'at1' and tipo = 'credito_autorizado' and valor = 200 and autorizado_por = auth.uid()), 1, 'crédito guarda o saldo autorizado');
select pg_temp.igual((select count(*) from (select public.situacao_financeira(:'at1') s) x where s = 'credito_autorizado'), 1, 'saldo com crédito autorizado');
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at1' and encerrado_em is not null), 1, 'crédito autorizado encerra a OS entregue');
insert into public.pagamentos (oficina_id, atendimento_id, forma, valor) values (public.oficina_atual(), :'at1', 'pix', 200);
select pg_temp.igual((select count(*) from (select public.situacao_financeira(:'at1') s) x where s = 'quitado'), 1, 'pagamento depois do crédito quita');
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at1' and encerrado_em is not null), 1, 'OS continua encerrada');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.excecoes_atendimento), 0, 'oficina B não vê exceções de A');
select pg_temp.igual((select count(*) from (select public.situacao_financeira(:'at1') s) x where s is not null), 0, 'oficina B não vê a situação financeira de A');
select pg_temp.esperar_erro(format($$select public.registrar_excecao(%L, 'credito_autorizado', 'Oficina B tentando')$$, :'at1'), 'não encontrado');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.os_tarefas (oficina_id, atendimento_id, descricao) values (public.oficina_atual(), :'at3', 'Alinhamento');
select pg_temp.esperar_erro(format($$select public.registrar_entrega(%L)$$, :'at3'), 'não concluída');
select public.registrar_excecao(:'at3', 'entrega_com_pendencia', 'Cliente volta amanhã para o alinhamento');
select public.registrar_entrega(:'at3');
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at3' and status = 'entregue' and encerrado_em is not null), 1, 'sem valor a cobrar: entregue já encerra');
reset role;
update public.perfis set papel = 'mecanico' where id = '00000000-0000-0000-0000-00000000000c';

-- Etapa 2 AutoSyn: sugestão de serviço adicional e devolução sem serviço aprovado (D-08)
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.atendimentos (oficina_id, cliente_id, veiculo_id)
  select public.oficina_atual(), v.cliente_id, v.id from public.veiculos v limit 1 returning id as at4 \gset
select public.mudar_status_atendimento(:'at4', 'pronto');
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at4' and status = 'pronto'), 1, 'sem serviço aprovado, pronto não exige revisão final');
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select public.sugerir_servico_adicional(:'at4', 'Trocar bieleta', 'servico', 'urgente', 'Folga na dianteira') as sg1 \gset
select pg_temp.igual((select count(*) from public.sugestoes_servico where atendimento_id = :'at4' and situacao = 'pendente' and criado_por = auth.uid()), 1, 'mecânico sugere serviço adicional');
select pg_temp.igual((select count(*) from public.eventos_atendimento where atendimento_id = :'at4' and texto like 'Achado do diagnóstico por % Trocar bieleta (urgente). Motivo: Folga na dianteira%'), 1, 'sem aprovação, a sugestão é achado do diagnóstico na linha do tempo');
select pg_temp.esperar_erro(format($$insert into public.sugestoes_servico (oficina_id, atendimento_id, descricao) values (public.oficina_atual(), %L, 'X')$$, :'at4'), 'permission denied');
select pg_temp.esperar_erro(format($$select public.incluir_sugestao_orcamento(%L)$$, :'sg1'), 'não encontrada');
select pg_temp.esperar_erro(format($$select public.descartar_sugestao(%L)$$, :'sg1'), 'não encontrada');
select pg_temp.esperar_erro(format($$select public.sugerir_servico_adicional(%L, '   ')$$, :'at4'), 'Descreva');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.sugestoes_servico), 0, 'oficina B não vê sugestões de A');
select pg_temp.esperar_erro(format($$select public.sugerir_servico_adicional(%L, 'Invasão')$$, :'at4'), 'não encontrado');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.esperar_erro(format($$select public.sugerir_servico_adicional(%L, 'Lavar motor')$$, :'at4'), 'Explique por que');
select public.sugerir_servico_adicional(:'at4', 'Lavar motor', p_prioridade => 'pode_esperar') as sg2 \gset
select public.incluir_sugestao_orcamento(:'sg1') as orc4 \gset
select pg_temp.igual((select count(*) from public.orcamento_itens where orcamento_id = :'orc4' and descricao = 'Trocar bieleta' and prioridade = 'urgente' and preco_unitario = 0), 1, 'sugestão vira item do orçamento em rascunho');
select pg_temp.igual((select count(*) from public.sugestoes_servico where id = :'sg1' and situacao = 'orcada' and orcamento_item_id is not null), 1, 'sugestão marcada como orçada');
select pg_temp.esperar_erro(format($$select public.incluir_sugestao_orcamento(%L)$$, :'sg1'), 'já foi resolvida');
select public.descartar_sugestao(:'sg2', 'Cliente não quer');
select pg_temp.igual((select count(*) from public.sugestoes_servico where id = :'sg2' and situacao = 'descartada' and motivo_descarte = 'Cliente não quer'), 1, 'balcão descarta a sugestão com motivo');
select public.registrar_entrega(:'at4');
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at4' and encerrado_em is not null), 1, 'devolvido sem serviço aprovado: encerrado');
select pg_temp.igual((select count(*) from public.eventos_atendimento where atendimento_id = :'at4' and texto = 'OS encerrada sem execução de serviços (sem cobrança)'), 1, 'encerramento sem cobrança na linha do tempo');
select pg_temp.esperar_erro(format($$select public.sugerir_servico_adicional(%L, 'Depois da entrega')$$, :'at4'), 'encerrado');
reset role;

-- Etapa 3 AutoSyn: diagnóstico estruturado, justificativa/foto no orçamento e "lembrar depois"
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.atendimentos (oficina_id, cliente_id, veiculo_id)
  select public.oficina_atual(), v.cliente_id, v.id from public.veiculos v limit 1 returning id as at5 \gset
insert into public.servicos_catalogo (oficina_id, nome, valor, grupo, subgrupo)
  values (public.oficina_atual(), 'Troca de bieleta (par)', 180, 'Suspensão', 'Bieletas') returning id as svb \gset
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar_erro(format($$select public.sugerir_servico_adicional(%L, 'X', p_justificativa => 'teste', p_foto => 'outra/servico/x/y.jpg')$$, :'at5'), 'Foto inválida');
select public.sugerir_servico_adicional(:'at5', '', p_prioridade => 'urgente', p_justificativa => 'Bieleta com folga, barulho em lombada',
  p_servico => :'svb', p_quantidade => 2, p_foto => (select public.oficina_atual()::text) || '/servico/' || :'at5' || '/a.jpg') as ac1 \gset
select pg_temp.igual((select count(*) from public.sugestoes_servico where id = :'ac1' and descricao = 'Troca de bieleta (par)' and grupo = 'Suspensão' and subgrupo = 'Bieletas' and quantidade = 2 and origem = 'diagnostico'), 1, 'achado herda nome, grupo e subgrupo do catálogo');
select pg_temp.igual((select count(*) from public.eventos_atendimento where atendimento_id = :'at5' and texto like 'Achado do diagnóstico por % Suspensão › Bieletas · Troca de bieleta (par) (urgente)%'), 1, 'achado com grupo na linha do tempo');
select public.sugerir_servico_adicional(:'at5', 'Alinhamento', p_prioridade => 'recomendado', p_justificativa => 'Pneu gastando por dentro', p_grupo => 'Suspensão') as ac2 \gset
select pg_temp.esperar_erro(format($$select public.incluir_sugestoes_pendentes(%L)$$, :'at5'), 'não encontrado');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.esperar_erro(format($$select public.incluir_sugestoes_pendentes(%L)$$, :'at5'), 'não encontrado');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.incluir_sugestoes_pendentes(:'at5') as orc5 \gset
select pg_temp.igual((select count(*) from public.orcamento_itens where orcamento_id = :'orc5'), 2, 'enviar para orçamento leva todos os achados');
select pg_temp.igual((select count(*) from public.orcamento_itens where orcamento_id = :'orc5' and servico_id = :'svb' and preco_unitario = 180 and quantidade = 2 and justificativa like 'Bieleta%' and foto_path like '%/a.jpg' and ordem = 0), 1, 'item usa preço do catálogo, quantidade, justificativa e foto (urgente primeiro)');
select pg_temp.esperar_erro(format($$select public.incluir_sugestoes_pendentes(%L)$$, :'at5'), 'Nenhum achado');
-- salvar mantém justificativa e foto; foto de outro atendimento é recusada
select public.salvar_orcamento(:'orc5', jsonb_build_object('itens', (select jsonb_agg(jsonb_build_object('tipo', tipo, 'descricao', descricao, 'quantidade', quantidade, 'preco_unitario', preco_unitario, 'prioridade', prioridade, 'servico_id', servico_id, 'justificativa', justificativa, 'foto_path', foto_path) order by ordem) from public.orcamento_itens where orcamento_id = :'orc5')));
select pg_temp.igual((select count(*) from public.orcamento_itens where orcamento_id = :'orc5' and justificativa is not null), 2, 'salvar o rascunho mantém as justificativas');
select pg_temp.esperar_erro(format($$select public.salvar_orcamento(%L, '{"itens":[{"tipo":"servico","descricao":"X","foto_path":"x/servico/y/z.jpg"}]}')$$, :'orc5'), 'Foto inválida');
update public.orcamentos set status = 'enviado' where id = :'orc5';
select token_publico as tok5 from public.orcamentos where id = :'orc5' \gset
select foto_path as foto5 from public.orcamento_itens where orcamento_id = :'orc5' and foto_path is not null \gset
select array(select id from public.orcamento_itens where orcamento_id = :'orc5' and prioridade = 'urgente')::text as apr5,
       array(select id from public.orcamento_itens where orcamento_id = :'orc5')::text as lem5 \gset
reset role;
set role anon;
select pg_temp.igual((select count(*) from jsonb_array_elements(public.orcamento_publico(:'tok5')->'itens') e where e->>'justificativa' is not null and e ? 'foto_path' and e ? 'lembrar_depois'), 2, 'cliente vê a justificativa e a foto');
select pg_temp.igual(public.foto_servico_publica(:'foto5')::int, 1, 'foto do item enviado fica visível para o cliente');
select public.responder_orcamento(:'tok5', :'apr5'::uuid[], 'Maria', null, :'lem5'::uuid[]);
reset role;
select pg_temp.igual((select count(*) from public.orcamento_itens where orcamento_id = :'orc5' and lembrar_depois and aprovado = false and descricao = 'Alinhamento'), 1, 'item não aprovado com "lembrar depois"');
select pg_temp.igual((select count(*) from public.orcamento_itens where orcamento_id = :'orc5' and lembrar_depois and aprovado), 0, 'item aprovado nunca fica como "lembrar depois"');
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.esperar_erro(format($$update public.orcamento_itens set lembrar_depois = false where orcamento_id = %L$$, :'orc5'), 'já enviado');
update public.atendimentos set pendencias_lembradas_em = now() where id = :'at5';
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at5' and pendencias_lembradas_em is not null), 1, 'balcão marca as pendências como lembradas');
reset role;

-- Etapa 4 AutoSyn: conferência do check-list, representante autorizado e confirmação de recebimento
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.atendimentos (oficina_id, cliente_id, veiculo_id)
  select public.oficina_atual(), v.cliente_id, v.id from public.veiculos v limit 1 returning id as at6, token_publico as tok6 \gset
insert into public.checklists (oficina_id, atendimento_id, tipo, conferido_por, enviado_assinatura_em)
  values (public.oficina_atual(), :'at6', 'entrada', '00000000-0000-0000-0000-00000000000c', now()) returning id as ck6 \gset
select pg_temp.igual((select count(*) from public.checklists where id = :'ck6' and conferido_por is null and enviado_assinatura_em is null), 1, 'conferência não é escolhida pelo app');
update public.checklists set token_assinatura = gen_random_uuid(), enviado_assinatura_em = '2000-01-01' where id = :'ck6';
select pg_temp.igual((select count(*) from public.checklists where id = :'ck6' and conferido_por = auth.uid() and enviado_assinatura_em > now() - interval '1 minute'), 1, 'envio ao cliente registra quem conferiu e quando');
update public.checklists set conferido_por = '00000000-0000-0000-0000-00000000000c', conferido_em = '2000-01-01' where id = :'ck6';
select pg_temp.igual((select count(*) from public.checklists where id = :'ck6' and conferido_por = auth.uid() and conferido_em > '2001-01-01'), 1, 'quem conferiu não pode ser trocado');
select public.mudar_status_atendimento(:'at6', 'pronto');
select pg_temp.esperar_erro(format($$insert into public.retiradas (atendimento_id, oficina_id) values (%L, public.oficina_atual())$$, :'at6'), 'permission denied');
select pg_temp.esperar_erro(format($$select public.registrar_entrega(%L, 'João', 'representante', '123.456.789-00')$$, :'at6'), 'ainda não autorizou');
reset role;
set role anon;
select pg_temp.esperar_erro(format($$select public.autorizar_retirada(%L, 'João da Silva', '1')$$, :'tok6'), 'documento');
select pg_temp.esperar_erro(format($$select public.autorizar_retirada(%L, 'João da Silva', '123')$$, gen_random_uuid()), 'Link inválido');
select public.autorizar_retirada(:'tok6', 'João da Silva', '123.456.789-00', '1.2.3.4', 'teste');
select pg_temp.igual((select count(*) from (select public.acompanhamento_publico(:'tok6') j) s where j->'retirada'->>'autorizado_nome' = 'João da Silva' and j->'retirada'->>'autorizado_documento' = '•••900'), 1, 'cliente vê a autorização com o documento mascarado');
select pg_temp.esperar_erro(format($$select public.confirmar_recebimento(%L, 'Maria')$$, :'tok6'), 'ainda não foi entregue');
select pg_temp.esperar_erro($$select count(*) from public.retiradas$$, 'permission denied');
reset role;
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.retiradas where atendimento_id = :'at6'), 0, 'outra oficina não vê a retirada');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from public.eventos_atendimento where atendimento_id = :'at6' and texto like 'O cliente autorizou, pelo link, João da Silva (documento •••900)%'), 1, 'autorização na linha do tempo');
select pg_temp.esperar_erro(format($$select public.registrar_entrega(%L, 'João da Silva', 'representante', '999.999.999-99')$$, :'at6'), 'não confere');
select pg_temp.esperar_erro(format($$select public.registrar_entrega(%L, 'João da Silva', 'representante')$$, :'at6'), 'documento');
select public.registrar_entrega(:'at6', 'João da Silva', 'representante', '12345678900');
select pg_temp.igual((select count(*) from public.retiradas where atendimento_id = :'at6' and retirado_tipo = 'representante' and retirado_documento = '12345678900' and registrado_por = auth.uid()), 1, 'entrega registra o representante');
select pg_temp.igual((select count(*) from public.eventos_atendimento where atendimento_id = :'at6' and texto like '%Retirado por João da Silva (documento •••900), autorizado pelo cliente%'), 1, 'representante na linha do tempo');
reset role;
set role anon;
select pg_temp.esperar_erro(format($$select public.autorizar_retirada(%L, 'Outra Pessoa', '999')$$, :'tok6'), 'já foi entregue');
select pg_temp.igual((select (public.acompanhamento_publico(:'tok6')->>'pode_confirmar')::boolean::int), 1, 'cliente pode confirmar o recebimento');
select public.confirmar_recebimento(:'tok6', 'Maria Cliente', '1.2.3.4', 'teste');
select pg_temp.esperar_erro(format($$select public.confirmar_recebimento(%L, 'Maria Cliente')$$, :'tok6'), 'já foi confirmado');
select pg_temp.igual((select (public.acompanhamento_publico(:'tok6')->>'pode_confirmar')::boolean::int), 0, 'confirmado uma vez só');
reset role;
select pg_temp.igual((select count(*) from public.retiradas where atendimento_id = :'at6' and confirmado_nome = 'Maria Cliente' and confirmado_ip = '1.2.3.4'), 1, 'confirmação grava nome, IP e aparelho');
select pg_temp.igual((select count(*) from public.eventos_atendimento where atendimento_id = :'at6' and texto = 'Maria Cliente confirmou o recebimento do veículo pelo link.'), 1, 'confirmação na linha do tempo');

-- Cartão do veículo: motorização/combustível e foto do modelo (Wikimedia), compartilhada entre oficinas
reset role;
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.esperar_erro($$update public.veiculos set motorizacao = repeat('x', 41) where oficina_id = public.oficina_atual()$$, 'check');
select public.salvar_foto_modelo('honda civic', 'Honda', 'Civic', 'https://upload.wikimedia.org/a.jpg', 'https://commons.wikimedia.org/wiki/File:A.jpg', 'Fulano', 'CC BY-SA 4.0', 'Honda Civic');
select pg_temp.esperar_erro($$select public.salvar_foto_modelo('honda fit', 'Honda', 'Fit', 'https://exemplo.com/a.jpg', 'https://commons.wikimedia.org/wiki/File:A.jpg')$$, 'check');
select pg_temp.esperar_erro($$select public.salvar_foto_modelo('honda fit', 'Honda', 'Fit', 'https://upload.wikimedia.org/a.jpg')$$, 'Foto inválida');
select public.salvar_foto_modelo('honda civic', 'Honda', 'Civic', 'https://upload.wikimedia.org/b.jpg', 'https://commons.wikimedia.org/wiki/File:B.jpg');
select pg_temp.igual((select count(*) from public.modelos_veiculo where chave = 'honda civic' and imagem_url like '%/a.jpg'), 1, 'foto do modelo não é trocada sem pedir');
select public.salvar_foto_modelo('honda civic', 'Honda', 'Civic', 'https://upload.wikimedia.org/b.jpg', 'https://commons.wikimedia.org/wiki/File:B.jpg', null, null, null, true);
select pg_temp.igual((select count(*) from public.modelos_veiculo where chave = 'honda civic' and imagem_url like '%/b.jpg'), 1, 'administrador troca a foto do modelo');
select pg_temp.esperar_erro($$insert into public.modelos_veiculo (chave, marca, modelo) values ('fiat uno', 'Fiat', 'Uno')$$, 'permission denied');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from public.modelos_veiculo where chave = 'honda civic'), 1, 'foto do modelo vale para todas as oficinas');
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar_erro($$select public.salvar_foto_modelo('fiat uno', 'Fiat', 'Uno')$$, 'Sem permissão');
reset role;
set role anon;
select pg_temp.esperar_erro($$select count(*) from public.modelos_veiculo$$, 'permission denied');
select pg_temp.esperar_erro($$select public.salvar_foto_modelo('fiat uno', 'Fiat', 'Uno')$$, 'permission denied');
reset role;

-- Limite de consultas externas: Wikipédia recusou → espera 3 dias; FIPE guardada no banco.
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.adiar_foto_modelo('vw gol', 'VW', 'Gol');
select pg_temp.igual((select count(*) from public.modelos_veiculo where chave = 'vw gol' and imagem_url is null
  and tentar_de_novo_em > now() + interval '2 days'), 1, 'falha da Wikipédia anota nova tentativa em 3 dias');
select public.adiar_foto_modelo('honda civic', 'Honda', 'Civic');
select pg_temp.igual((select count(*) from public.modelos_veiculo where chave = 'honda civic' and tentar_de_novo_em is null), 1, 'adiar não mexe em modelo que já tem foto');
select public.salvar_foto_modelo('vw gol', 'VW', 'Gol', 'https://upload.wikimedia.org/g.jpg', 'https://commons.wikimedia.org/wiki/File:G.jpg');
select pg_temp.igual((select count(*) from public.modelos_veiculo where chave = 'vw gol' and imagem_url like '%/g.jpg' and tentar_de_novo_em is null), 1, 'foto achada depois limpa o adiamento');
select public.guardar_fipe('', '[{"code":"21","name":"Fiat","extra":"x"}]');
select pg_temp.igual((select count(*) from public.fipe_catalogo where caminho = '' and itens = '[{"code":"21","name":"Fiat"}]'::jsonb), 1, 'catálogo FIPE guardado só com código e nome');
select public.guardar_fipe('', '[{"code":"21","name":"Fiat"},{"code":"59","name":"VW"}]');
select pg_temp.igual((select jsonb_array_length(itens) from public.fipe_catalogo where caminho = ''), 2, 'catálogo FIPE atualizado');
select pg_temp.esperar_erro($$select public.guardar_fipe('21/../x', '[]')$$, 'check');
select pg_temp.esperar_erro($$select public.guardar_fipe('21', '[{"code":1,"name":"x"}]')$$, 'Lista inválida');
select pg_temp.esperar_erro($$insert into public.fipe_catalogo (caminho, itens) values ('9', '[]')$$, 'permission denied');
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar_erro($$select public.adiar_foto_modelo('fiat uno', 'Fiat', 'Uno')$$, 'Sem permissão');
select pg_temp.igual((select count(*) from public.fipe_catalogo where caminho = ''), 1, 'catálogo FIPE visível para toda a equipe');
reset role;
set role anon;
select pg_temp.esperar_erro($$select count(*) from public.fipe_catalogo$$, 'permission denied');
select pg_temp.esperar_erro($$select public.guardar_fipe('', '[]')$$, 'permission denied');
reset role;

-- ===================== Automações =====================
-- Ajustes do dono: resumo diário e alerta de desconto.
select pg_temp.igual((select count(*) from public.oficinas where id = :'ofa' and resumo_diario and alerta_desconto_pct = 15), 1, 'oficina começa com resumo diário ligado e alerta de desconto em 15%');
select pg_temp.esperar_erro(format($$update public.oficinas set alerta_desconto_pct = 101 where id = %L$$, :'ofa'), 'check constraint');
-- Faltas: só horários de dias anteriores, sem atendimento, ainda agendados/confirmados.
insert into public.agendamentos (oficina_id, nome, servico, inicio, status) values
  (:'ofa', 'Faltou Ontem', 'Revisão', now() - interval '2 days', 'agendado'),
  (:'ofa', 'Confirmou e Faltou', 'Revisão', now() - interval '3 days', 'confirmado'),
  (:'ofa', 'Cancelado Antes', 'Revisão', now() - interval '3 days', 'cancelado'),
  (:'ofa', 'Hoje Cedo', 'Revisão', (date_trunc('day', now() at time zone 'America/Sao_Paulo')) at time zone 'America/Sao_Paulo', 'agendado'),
  (:'ofa', 'Amanhã', 'Revisão', now() + interval '1 day', 'agendado');
insert into public.agendamentos (oficina_id, nome, servico, inicio, status, atendimento_id)
values (:'ofa', 'Chegou Ontem', 'Revisão', now() - interval '1 day', 'agendado', :'at_aberto');
insert into public.agendamentos (oficina_id, nome, servico, inicio, status)
values ((select oficina_id from public.perfis where id = '00000000-0000-0000-0000-00000000000b'), 'Outra Oficina', 'Revisão', now() - interval '2 days', 'agendado');
select pg_temp.igual(public.marcar_faltas_agenda(:'ofa'), 2, 'marca falta só nos horários vencidos da oficina pedida');
select pg_temp.igual((select count(*) from public.agendamentos where oficina_id = :'ofa' and status = 'faltou'), 2, 'agendado e confirmado de dias anteriores viram falta');
select pg_temp.igual((select count(*) from public.agendamentos where nome in ('Hoje Cedo', 'Amanhã', 'Chegou Ontem') and status = 'agendado'), 3, 'hoje, futuro e quem chegou não viram falta');
select pg_temp.igual((select count(*) from public.agendamentos where nome = 'Cancelado Antes' and status = 'cancelado'), 1, 'cancelado continua cancelado');
select pg_temp.igual((select count(*) from public.agendamentos where nome = 'Outra Oficina' and status = 'agendado'), 1, 'outra oficina não é tocada quando a oficina é informada');
select pg_temp.igual(public.marcar_faltas_agenda(), 1, 'sem oficina, marca as faltas de todas');
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.esperar_erro($$select public.marcar_faltas_agenda()$$, 'permission denied');
reset role;

-- ===================== Privacidade (LGPD) =====================
select pg_temp.igual((select count(*) from public.oficinas where id = :'ofa' and retencao_midia_meses = 12 and validade_links_dias = 90 and anonimizar_inativos_anos = 5), 1, 'prazos de privacidade começam nos padrões sugeridos');
select pg_temp.esperar_erro(format($$update public.oficinas set validade_links_dias = 10 where id = %L$$, :'ofa'), 'check constraint');
select cliente_id as cli_at1 from public.atendimentos where id = :'at1' \gset
select token_publico as tok_at1 from public.atendimentos where id = :'at1' \gset
select token_publico as otok_at1 from public.orcamentos where atendimento_id = :'at1' order by versao limit 1 \gset

-- Consentimento para promoções guarda a data
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update public.clientes set aceita_marketing = true where id = :'cli_at1';
select pg_temp.igual((select count(*) from public.clientes where id = :'cli_at1' and aceita_marketing and marketing_em is not null), 1, 'consentimento para promoções registra a data');
update public.clientes set anonimizado_em = now() where id = :'cli_at1';
select pg_temp.igual((select count(*) from public.clientes where id = :'cli_at1' and anonimizado_em is null), 1, 'anonimização não é marcada por update direto');

-- Trocar o link: só balcão/admin da própria oficina; atendimento e orçamentos ganham token novo
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar_erro(format($$select public.revogar_links(%L)$$, :'at1'), 'Sem permissão');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.esperar_erro(format($$select public.revogar_links(%L)$$, :'at1'), 'Sem permissão');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.revogar_links(:'at1') as tok_novo \gset
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at1' and token_publico = :'tok_novo' and token_publico <> :'tok_at1'), 1, 'trocar o link gera token novo do atendimento');
select pg_temp.igual((select count(*) from public.orcamentos where token_publico = :'otok_at1'), 0, 'trocar o link também troca o dos orçamentos');
reset role;
set role anon;
select pg_temp.igual((select count(*) from public.identidade_publica(:'tok_at1') i where i is not null), 0, 'link antigo deixa de abrir');
select pg_temp.igual((select count(*) from public.identidade_publica(:'tok_novo') i where i->>'id' = :'ofa'), 1, 'link novo abre e traz o id da oficina');
select pg_temp.igual((select count(*) from public.politica_privacidade(:'ofa') p where p->>'nome' = 'Oficina A' and (p->>'retencao_midia_meses')::int = 12), 1, 'política de privacidade é pública');
reset role;
select pg_temp.esperar_erro($$update public.orcamentos set token_publico = gen_random_uuid()$$, 'não pode ser alterado');

-- Links expiram depois da validade (entrega há 100 dias; horário há 200 dias)
set session_replication_role = replica;
update public.atendimentos set entregue_em = now() - interval '100 days' where id = :'at1';
set session_replication_role = default;
insert into public.agendamentos (oficina_id, nome, servico, inicio, status) values (:'ofa', 'Horário Antigo', 'Revisão', now() - interval '200 days', 'faltou');
select public.expirar_links(:'ofa') as expirados \gset
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at1' and link_expirado_em is not null and token_publico <> :'tok_novo'), 1, 'link de atendimento entregue há mais de 90 dias expira');
select pg_temp.igual((select count(*) from public.agendamentos where nome = 'Horário Antigo' and link_expirado_em is not null), 1, 'link de horário antigo expira');
select pg_temp.igual((select count(*) from public.agendamentos where nome = 'Faltou Ontem' and link_expirado_em is null), 1, 'horário recente continua com link');
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at_aberto' and link_expirado_em is null), 1, 'atendimento aberto não expira');
select pg_temp.igual(public.expirar_links(:'ofa'), 0, 'expirar de novo não troca nada');

-- Fotos e vídeos depois do prazo (12 meses)
set session_replication_role = replica;
update public.atendimentos set entregue_em = now() - interval '400 days' where id in (:'at1', :'at3');
set session_replication_role = default;
select id as ck_at1 from public.checklists where atendimento_id = :'at1' limit 1 \gset
insert into storage.objects (bucket_id, name) values
  ('checklists', :'ofa' || '/servico/' || :'at1' || '/lgpd-1.jpg'),
  ('checklists', :'ofa' || '/' || :'ck_at1' || '/lgpd-2.jpg');
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from public.midias_vencidas(:'ofa') n where n like '%/lgpd-_.jpg'), 2, 'admin lista fotos vencidas da própria oficina');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.esperar_erro(format($$select public.midias_vencidas(%L)$$, :'ofa'), 'Sem permissão');
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar_erro(format($$select public.midias_vencidas(%L)$$, :'ofa'), 'Sem permissão');
reset role;
set role anon;
select pg_temp.esperar_erro(format($$select public.midias_vencidas(%L)$$, :'ofa'), 'permission denied');
reset role;
select pg_temp.como(null);
update public.atendimentos set reter_midia = true where id = :'at1';
select pg_temp.igual((select count(*) from public.midias_vencidas(:'ofa') n where n like '%/lgpd-_.jpg'), 0, '"manter fotos" segura as fotos do atendimento');
update public.atendimentos set reter_midia = false where id = :'at1';
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.marcar_midia_removida(:'ofa') as marcados \gset
reset role;
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at1' and midia_removida_em is null), 1, 'atendimento com arquivos ainda não é marcado');
select pg_temp.igual((select count(*) from public.atendimentos where id = :'at3' and midia_removida_em is not null), 1, 'atendimento sem arquivos é marcado como fotos removidas');
delete from storage.objects where name like '%/lgpd-_.jpg';
select pg_temp.igual((select count(*) from public.atendimentos_midia_vencida(:'ofa') v where v.atendimento_id = :'at3'), 0, 'atendimento marcado sai da lista');

-- Anonimizar cliente: só o administrador, sem atendimento aberto; registros do serviço ficam
insert into public.clientes (oficina_id, nome, telefone, email, observacoes, aceita_marketing, logradouro, numero, bairro, municipio, uf, codigo_ibge, email_nota)
  values (:'ofa', 'Titular LGPD', '11987654321', 'titular@x.com', 'gosta de café', true, 'Rua A', '10', 'Centro', 'São Paulo', 'SP', '3550308', 'nota@x.com') returning id as cli_lgpd \gset
insert into public.agendamentos (oficina_id, cliente_id, nome, telefone, servico, inicio) values (:'ofa', :'cli_lgpd', 'Titular LGPD', '11987654321', 'Revisão', now() + interval '3 days');
select cliente_id as cli_aberto from public.atendimentos where id = :'at_aberto' \gset
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar_erro(format($$select public.anonimizar_cliente(%L)$$, :'cli_lgpd'), 'Só o administrador');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.esperar_erro(format($$select public.anonimizar_cliente(%L)$$, :'cli_lgpd'), 'Só o administrador');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.esperar_erro(format($$select public.anonimizar_cliente(%L)$$, :'cli_aberto'), 'em aberto');
select public.anonimizar_cliente(:'cli_lgpd');
select pg_temp.igual((select count(*) from public.clientes where id = :'cli_lgpd' and nome = 'Cliente anonimizado' and telefone is null and email is null and observacoes is null and not aceita_marketing and anonimizado_em is not null), 1, 'cliente anonimizado perde nome, contato e observações');
select pg_temp.igual((select count(*) from public.clientes where id = :'cli_lgpd' and logradouro is null and numero is null and bairro is null and municipio is null and uf is null and codigo_ibge is null and email_nota is null), 1, 'anonimização apaga o endereço estruturado e o e-mail da nota');
select pg_temp.igual((select count(*) from public.agendamentos where cliente_id = :'cli_lgpd' and nome = 'Cliente anonimizado' and telefone is null), 1, 'agendamentos do cliente também são anonimizados');
select pg_temp.esperar_erro(format($$select public.anonimizar_cliente(%L)$$, :'cli_lgpd'), 'já anonimizado');
select pg_temp.esperar_erro(format($$update public.clientes set nome = 'Volta' where id = %L$$, :'cli_lgpd'), 'anonimizado não pode');
select pg_temp.esperar_erro($$select public.anonimizar_clientes_inativos()$$, 'permission denied');
select pg_temp.esperar_erro($$select public.expirar_links()$$, 'permission denied');
reset role;

-- Inativos há mais de 5 anos são anonimizados; recentes e com atendimento recente, não
insert into public.clientes (oficina_id, nome, telefone, created_at) values
  (:'ofa', 'Sumido Há Anos', '11911112222', now() - interval '6 years'),
  (:'ofa', 'Cliente Novo', '11933334444', now());
select pg_temp.igual(public.anonimizar_clientes_inativos(:'ofa'), 1, 'só o cliente sem movimento há 5 anos é anonimizado');
select pg_temp.igual((select count(*) from public.clientes where nome = 'Cliente Novo' and anonimizado_em is null), 1, 'cliente recente continua');
update public.oficinas set anonimizar_inativos_anos = 0 where id = :'ofa';
insert into public.clientes (oficina_id, nome, created_at) values (:'ofa', 'Outro Sumido', now() - interval '9 years');
select pg_temp.igual(public.anonimizar_clientes_inativos(:'ofa'), 0, '0 anos desliga a anonimização automática');


-- ===================== Notificações push =====================
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.registrar_push('https://push.exemplo/a1', 'BPa1chavepublicadoaparelho0001', 'segredo-a1', 'Chrome');
select pg_temp.igual((select count(*) from (select public.push_ativo('https://push.exemplo/a1') x) s where x), 1, 'aparelho do admin fica inscrito');
select pg_temp.esperar_erro($$select * from public.push_inscricoes$$, 'permission denied');
select pg_temp.esperar_erro($$select * from public.push_fila$$, 'permission denied');
select pg_temp.esperar_erro($$select * from public.reservar_push(10)$$, 'permission denied');
select pg_temp.esperar_erro($$select public.push_avisar(null, null, null, 'x', 'y', '/', null)$$, 'permission denied');
select pg_temp.esperar_erro($$select public.registrar_push('http://inseguro/x', 'BPa1chavepublicadoaparelho0001', 'segredo-a1')$$, 'check constraint');
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.igual((select count(*) from (select public.push_ativo('https://push.exemplo/a1') x) s where x), 0, 'outra pessoa não vê a inscrição do admin');
select public.remover_push('https://push.exemplo/a1');
select public.registrar_push('https://push.exemplo/c1', 'BPc1chavepublicadoaparelho0001', 'segredo-c1', 'Safari');
reset role;
select pg_temp.igual((select count(*) from public.push_inscricoes where endpoint = 'https://push.exemplo/a1'), 1, 'mecânico não remove o aparelho de outra pessoa');
set role anon;
select pg_temp.esperar_erro($$select public.registrar_push('https://push.exemplo/x', 'BPa1chavepublicadoaparelho0001', 'segredo-x')$$, 'permission denied');
reset role;

-- Carro passa para o mecânico → aviso para ele; quem fez a ação não recebe
select id as at_push from public.atendimentos where oficina_id = :'ofa' and status not in ('entregue', 'cancelado') order by numero limit 1 \gset
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
update public.atendimentos set mecanico_id = '00000000-0000-0000-0000-00000000000c' where id = :'at_push';
reset role;
select pg_temp.igual((select count(*) from public.push_fila where usuario_id = '00000000-0000-0000-0000-00000000000c' and titulo = 'Novo carro para você' and url = '/minhas'), 1, 'mecânico recebe aviso de carro novo');
select pg_temp.igual((select count(*) from public.push_fila where usuario_id = '00000000-0000-0000-0000-00000000000a'), 0, 'quem fez a ação não recebe o próprio aviso');

-- Comentário do mecânico → balcão e dono; da equipe → o mecânico
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto) values (:'ofa', :'at_push', 'comentario', 'Preciso da pastilha');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto) values (:'ofa', :'at_push', 'comentario', 'Já pedi');
reset role;
select pg_temp.igual((select count(*) from public.push_fila where usuario_id = '00000000-0000-0000-0000-00000000000a' and corpo = 'Preciso da pastilha' and url like '/atendimentos/%'), 1, 'comentário do mecânico avisa o dono');
select pg_temp.igual((select count(*) from public.push_fila where usuario_id = '00000000-0000-0000-0000-00000000000c' and corpo = 'Já pedi'), 1, 'comentário do dono avisa o mecânico');
select pg_temp.igual((select count(*) from public.push_fila where usuario_id = '00000000-0000-0000-0000-00000000000b'), 0, 'outra oficina não recebe nada');

-- Pedido de horário pela internet → balcão e dono
update public.oficinas set agenda_online = true where id = :'ofa';
select pg_temp.como(null);
set role anon;
select (public.horarios_livres_agenda('oficina-a', :'d8')->>0)::timestamptz as h_push \gset
set role service_role;
select pg_temp.igual((select count(*) from (select public.solicitar_agendamento('oficina-a', :'h_push', 'Revisão', 'Paula Push', '11922223333', 'PSH1A23', null, null, true) r) s where r->>'estado' = 'ok'), 1, 'pedido online aceito');
reset role;
select pg_temp.igual((select count(*) from public.push_fila where usuario_id = '00000000-0000-0000-0000-00000000000a' and titulo = 'Pedido de horário pela internet' and corpo like 'Paula Push · %'), 1, 'pedido online avisa o dono');
select pg_temp.igual((select count(*) from public.push_fila where usuario_id = '00000000-0000-0000-0000-00000000000c' and titulo like 'Pedido de horário%'), 0, 'mecânico não recebe pedido de horário');
update public.oficinas set agenda_online = false where id = :'ofa';

-- Oficina nova pede acesso → administrador da plataforma
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.registrar_push('https://push.exemplo/f1', 'BPf1chavepublicadoaparelho0001', 'segredo-f1');
reset role;
insert into auth.users values ('00000000-0000-0000-0000-0000000000e1', 'nova@oficina-push.com', now());
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000e1');
select public.criar_oficina('Oficina Push', 'Nova', null, 'Campinas') as of_push \gset
reset role;
select pg_temp.igual((select count(*) from public.push_fila where usuario_id = '00000000-0000-0000-0000-0000000000f1' and titulo = 'Nova oficina pediu acesso' and corpo = 'Oficina Push · Campinas' and url = '/plataforma'), 1, 'administrador da plataforma é avisado do pedido de acesso');

-- Entrega: só o servidor reserva; não repete o que já saiu; aparelho morto é apagado
set role service_role;
select pg_temp.igual((select count(*) from public.reservar_push(50) where jsonb_array_length(inscricoes) >= 1), (select count(*) from public.push_fila where enviado_em is null), 'servidor reserva os avisos com os aparelhos');
select pg_temp.igual((select count(*) from public.reservar_push(50)), 0, 'aviso reservado não é entregue duas vezes');
select public.concluir_push((select array_agg(id) from public.push_fila), '{https://push.exemplo/c1}', '{https://push.exemplo/a1}');
reset role;
select pg_temp.igual((select count(*) from public.push_fila where enviado_em is null), 0, 'avisos entregues saem da fila');
select pg_temp.igual((select count(*) from public.push_inscricoes where endpoint = 'https://push.exemplo/c1'), 0, 'aparelho que não existe mais é apagado');
select pg_temp.igual((select count(*) from public.push_inscricoes where endpoint = 'https://push.exemplo/a1' and usado_em is not null), 1, 'aparelho que recebeu fica com a data de uso');
delete from public.oficinas where id = :'of_push';

-- ===================== Licenças (painel da plataforma) =====================
reset role;
select id as pl_completo from public.planos where nome = 'Completo' \gset
select pg_temp.igual((select count(*) from public.oficinas where id = :'ofa' and em_teste and licenca_estado = 'teste' and plano_id = :'pl_completo'
                       and licenca_ate = public.hoje_brasil() + 14), 1, 'liberar começa 14 dias de teste no plano padrão');
select pg_temp.igual((select count(*) from public.licenca_eventos where oficina_id = :'ofa' and tipo = 'liberada'), 1, 'liberação fica no histórico');
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.esperar_erro(format($$update public.oficinas set licenca_ate = '2099-01-01' where id = %L$$, :'ofa'), 'definidas pela plataforma');
select pg_temp.esperar_erro(format($$update public.oficinas set bloqueada = true where id = %L$$, :'ofa'), 'definidas pela plataforma');
select pg_temp.esperar_erro($$select public.plataforma_resumo()$$, 'Sem permissão');
select pg_temp.esperar_erro(format($$select public.plataforma_registrar_pagamento(%L, 100, 12::smallint, null, 'pix')$$, :'ofa'), 'Sem permissão');
select pg_temp.esperar_erro($$select * from public.planos$$, 'permission denied');
select pg_temp.esperar_erro($$select * from public.licenca_pagamentos$$, 'permission denied');
select pg_temp.esperar_erro($$select public.atualizar_licencas()$$, 'permission denied');
select pg_temp.igual((select count(*) from (select public.minha_licenca() l) x where l->>'estado' = 'teste' and l->>'plano' = 'Completo' and (l->>'dias')::int = 14), 1, 'oficina vê a própria licença');
reset role;
set role anon;
select pg_temp.esperar_erro($$select public.plataforma_oficinas()$$, 'permission denied');
reset role;

-- Dono da plataforma: visão geral e lista
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select pg_temp.igual((select (public.plataforma_resumo()->>'liberadas')::int >= 2)::int, 1, 'resumo conta oficinas liberadas');
select pg_temp.igual((select count(*) from public.plataforma_oficinas() where oficina_id = :'ofa' and usuarios = 2 and plano = 'Completo'), 1, 'lista mostra plano e uso da oficina');

-- Vencendo → aviso ao dono da oficina
select public.plataforma_salvar_licenca(:'ofa', :'pl_completo', public.hoje_brasil() + 3, false);
reset role;
select pg_temp.igual((select count(*) from public.oficinas where id = :'ofa' and licenca_estado = 'vencendo'), 1, 'faltando 3 dias fica "vencendo"');
select pg_temp.igual((select count(*) from public.push_fila where usuario_id = '00000000-0000-0000-0000-00000000000a' and titulo = 'Sua licença do AutoSyn vence em breve'), 1, 'dono da oficina é avisado do vencimento');

-- Venceu (pela rotina de hora em hora): carência (ainda grava) → plataforma avisada
select pg_temp.como(null);
update public.oficinas set licenca_ate = public.hoje_brasil() - 2 where id = :'ofa';
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.clientes (oficina_id, nome) values (:'ofa', 'Cliente na carência');
reset role;
select pg_temp.igual((select count(*) from public.oficinas where id = :'ofa' and licenca_estado = 'carencia'), 1, 'vencida há 2 dias fica em carência');
select pg_temp.igual((select count(*) from public.push_fila where usuario_id = '00000000-0000-0000-0000-0000000000f1' and titulo = 'Licença venceu: Oficina A'), 1, 'plataforma é avisada da licença vencida');

-- Passou a carência: só consulta
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_salvar_licenca(:'ofa', :'pl_completo', public.hoje_brasil() - 10, false);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from public.clientes where nome = 'Cliente na carência'), 1, 'só consulta: continua lendo');
select pg_temp.esperar_erro(format($$insert into public.clientes (oficina_id, nome) values (%L, 'X')$$, :'ofa'), 'só para consulta');
select pg_temp.esperar_erro($$update public.clientes set nome = 'Y' where nome = 'Cliente na carência'$$, 'só para consulta');
select pg_temp.esperar_erro($$delete from public.clientes where nome = 'Cliente na carência'$$, 'só para consulta');
select pg_temp.igual((select count(*) from (select public.pode_enviar_arquivo(:'ofa') p) x where not p), 1, 'só consulta: não envia fotos');
reset role;
select pg_temp.como(null);
update public.clientes set observacoes = 'rotina' where nome = 'Cliente na carência';
select pg_temp.igual((select count(*) from public.clientes where observacoes = 'rotina'), 1, 'rotinas do sistema continuam gravando');

-- Pagamento: validade avança a partir de hoje e volta a gravar
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_registrar_pagamento(:'ofa', 149.90, 1::smallint, null, 'pix', 'Dezembro') as nova_validade \gset
reset role;
select pg_temp.igual((select count(*) from public.oficinas where id = :'ofa' and licenca_ate = (public.hoje_brasil() - 1 + interval '1 month')::date
                       and licenca_estado = 'ativa' and not em_teste), 1, 'pagamento renova um mês a partir de hoje');
select pg_temp.igual((select count(*) from public.licenca_pagamentos where oficina_id = :'ofa' and valor = 149.90 and validade_antes = public.hoje_brasil() - 10), 1, 'pagamento registrado');
select pg_temp.igual((select count(*) from public.push_fila where usuario_id = '00000000-0000-0000-0000-00000000000a' and titulo = 'Licença do AutoSyn em dia ✓'), 1, 'dono da oficina é avisado da renovação');
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.clientes (oficina_id, nome) values (:'ofa', 'Cliente depois de pagar');
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_registrar_pagamento(:'ofa', 149.90, 2::smallint, null, 'pix');
reset role;
select pg_temp.igual((select count(*) from public.oficinas where id = :'ofa' and licenca_ate = (:'nova_validade'::date + interval '2 months')::date), 1, 'pagamento antecipado soma ao vencimento atual');

-- Pagamento lançado por engano: excluir volta a validade
select id as pag_engano from public.licenca_pagamentos where oficina_id = :'ofa' and meses = 2 \gset
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_excluir_pagamento(:'pag_engano');
reset role;
select pg_temp.igual((select count(*) from public.oficinas where id = :'ofa' and licenca_ate = :'nova_validade'), 1, 'excluir pagamento volta a validade');

-- Bloqueio manual: some tudo para a equipe; ao desbloquear, volta
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_bloquear(:'ofa', true, 'Uso indevido');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from (select public.oficina_atual() o) x where o is null), 1, 'bloqueada: oficina_atual vazia');
select pg_temp.igual((select count(*) from public.clientes), 0, 'bloqueada: não vê dados');
select pg_temp.igual((select count(*) from public.situacao_acesso() where licenca_estado = 'bloqueada' and bloqueio_motivo = 'Uso indevido'), 1, 'bloqueada: vê o motivo');
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_bloquear(:'ofa', false);
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from public.clientes where nome = 'Cliente depois de pagar'), 1, 'desbloqueada: volta a ver os dados');

-- Regra "bloquear depois da carência" vale para todas ao salvar
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_salvar_licenca(:'ofa', :'pl_completo', public.hoje_brasil() - 10, false);
select public.plataforma_salvar_config(14::smallint, 5::smallint, 'bloqueio', 7::smallint, '(81) 99999-0000');
reset role;
select pg_temp.igual((select count(*) from public.oficinas where id = :'ofa' and licenca_estado = 'bloqueada'), 1, 'depois da carência pode bloquear de vez');
select pg_temp.igual((select count(*) from public.plataforma_config where contato_whatsapp = '81999990000'), 1, 'WhatsApp de contato guardado só com números');
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_salvar_config(14::smallint, 5::smallint, 'somente_leitura', 7::smallint, null);
select public.plataforma_salvar_licenca(:'ofa', :'pl_completo', null, false);
reset role;
select pg_temp.igual((select count(*) from public.oficinas where id = :'ofa' and licenca_estado = 'ativa' and licenca_ate is null), 1, 'sem vencimento fica ativa');
select pg_temp.igual(((select count(*) from public.licenca_eventos where oficina_id = :'ofa' and tipo in ('pagamento', 'bloqueio', 'desbloqueio', 'validade')) >= 6)::int, 1, 'histórico registra pagamentos, bloqueios e validade');

-- Planos: limites e módulos
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_salvar_plano(null, 'Mínimo', null, 49, 1::smallint, 1, 1, '{}', true, false) as pl_min \gset
select pg_temp.esperar_erro(format($$select public.plataforma_salvar_plano(%L, 'Completo', null, 0, null, null, null, '{}', true, false)$$, :'pl_completo'), 'Mantenha um plano como padrão');
select pg_temp.esperar_erro($$select public.plataforma_salvar_plano(null, 'Errado', null, 0, null, null, null, '{voar}', true, false)$$, 'check constraint');
select public.plataforma_salvar_licenca(:'ofa', :'pl_min', null, false);
select pg_temp.igual((select count(*) from public.plataforma_planos() where nome = 'Mínimo' and oficinas = 1), 1, 'plano mostra quantas oficinas usam');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.esperar_erro(format($$insert into public.convites (oficina_id, email, papel) values (%L, 'novo@oficina-a.com', 'mecanico')$$, :'ofa'), 'permite até 1 usuários');
select pg_temp.esperar_erro(format($$insert into public.atendimentos (oficina_id, cliente_id, veiculo_id) select %L, cliente_id, id from public.veiculos limit 1$$, :'ofa'), 'atendimentos por mês');
select pg_temp.esperar_erro(format($$insert into public.despesas (oficina_id, descricao, valor, vencimento) values (%L, 'Aluguel', 100, current_date)$$, :'ofa'), 'Financeiro');
select pg_temp.esperar_erro(format($$update public.oficinas set agenda_online = true where id = %L$$, :'ofa'), 'Agenda online');
select pg_temp.igual((select count(*) from (select public.minha_licenca() l) x where jsonb_array_length(l->'modulos') = 0 and (l->>'max_usuarios')::int = 1), 1, 'oficina vê limites e módulos do plano');
reset role;
insert into storage.objects (bucket_id, name, metadata) values ('checklists', :'ofa' || '/grande.jpg', '{"size": 2097152}');
select pg_temp.igual((select count(*) from (select public.pode_enviar_arquivo(:'ofa') p) x where not p), 1, 'espaço do plano cheio: não envia fotos');
delete from storage.objects where name = :'ofa' || '/grande.jpg';
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_salvar_licenca(:'ofa', :'pl_completo', null, false);
reset role;


-- ===================== Gestão da plataforma =====================
reset role;
select id as ofb from public.oficinas where nome = 'Oficina B' \gset
select pg_temp.igual((select count(*) from public.oficinas where codigo_indicacao ~ '^[A-Z0-9]{6}$'), (select count(*) from public.oficinas), 'toda oficina tem código de indicação');
select codigo_indicacao as cod_a from public.oficinas where id = :'ofa' \gset
update public.planos set preco_mensal = 100 where id = :'pl_completo';
set role authenticated;

-- Permissões: oficina não usa o painel
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.esperar_erro($$select public.plataforma_financeiro()$$, 'Sem permissão');
select pg_temp.esperar_erro($$select public.plataforma_cobrancas()$$, 'Sem permissão');
select pg_temp.esperar_erro(format($$select public.plataforma_iniciar_suporte(%L)$$, :'ofb'), 'Sem permissão');
select pg_temp.esperar_erro(format($$select public.plataforma_exportar_oficina(%L)$$, :'ofb'), 'Sem permissão');
select pg_temp.esperar_erro($$select public.plataforma_adicionar_admin('x@y.com')$$, 'Sem permissão');
select pg_temp.esperar_erro(format($$update public.oficinas set preco_especial = 1 where id = %L$$, :'ofa'), 'definidas pela plataforma');
select pg_temp.esperar_erro($$select * from public.cupons$$, 'permission denied');

-- Preço especial, desconto e ciclo
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_salvar_preco(:'ofa', 80, 25, public.hoje_brasil() + 30, 'Parceiro', 12::smallint);
select pg_temp.igual((select count(*) from public.plataforma_oficinas() where oficina_id = :'ofa' and preco_mensal = 60 and ciclo_meses = 12 and valor_ciclo = 648), 1, 'preço especial com desconto e ciclo anual (10%)');
select public.plataforma_salvar_preco(:'ofa', null, 0, null, null, 1::smallint);
select pg_temp.igual((select count(*) from public.plataforma_oficinas() where oficina_id = :'ofa' and preco_mensal = 100), 1, 'sem preço especial volta ao preço do plano');

-- Cupom
select public.plataforma_salvar_cupom(null, 'bem vindo', 'Boas-vindas', 50, 2::smallint, null, 1, true);
select public.plataforma_aplicar_cupom(:'ofa', 'BEMVINDO');
select pg_temp.igual((select count(*) from public.plataforma_oficinas() where oficina_id = :'ofa' and preco_mensal = 50), 1, 'cupom dá 50% de desconto');
select pg_temp.esperar_erro(format($$select public.plataforma_aplicar_cupom(%L, 'BEMVINDO')$$, :'ofb'), 'esgotado');
select pg_temp.igual((select count(*) from public.plataforma_cupons() where codigo = 'BEMVINDO' and usos = 1), 1, 'cupom conta os usos');

-- Cobrança
select public.plataforma_salvar_licenca(:'ofa', :'pl_completo', public.hoje_brasil() + 2, false);
select pg_temp.igual((select count(*) from public.plataforma_cobrancas() where oficina_id = :'ofa' and cobrado_em is null), 1, 'vencendo entra na lista de cobrança');
select public.plataforma_marcar_cobrado(:'ofa');
select pg_temp.igual((select count(*) from public.plataforma_cobrancas() where oficina_id = :'ofa' and cobrado_em is not null), 1, 'cobrança fica marcada');
select pg_temp.igual(((public.plataforma_resumo()->>'cobrar')::int = 0)::int, 1, 'cobrada há pouco não conta como "a cobrar"');

-- Financeiro e recibo
select public.plataforma_registrar_pagamento(:'ofa', 50, 1::smallint, null, 'pix');
select id as pag_a from public.plataforma_pagamentos(null, null) where oficina_id = :'ofa' order by registrado_em desc limit 1 \gset
select pg_temp.igual(((public.plataforma_financeiro()->>'mrr')::numeric >= 50)::int, 1, 'financeiro soma a receita mensal');
select pg_temp.igual(jsonb_array_length(public.plataforma_financeiro()->'meses'), 12, 'financeiro traz 12 meses');
select pg_temp.igual((select count(*) from public.plataforma_cobrancas() where oficina_id = :'ofa'), 0, 'pagamento tira a oficina da lista de cobrança');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from (select public.recibo_assinatura(:'pag_a') r) x where (r->>'valor')::numeric = 50), 1, 'dono da oficina vê o recibo da assinatura');
select pg_temp.igual((select count(*) from public.minhas_faturas()), 2, 'dono da oficina vê as faturas');
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.igual((select count(*) from (select public.recibo_assinatura(:'pag_a') r) x where r is null), 1, 'mecânico não vê o recibo');
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.igual((select count(*) from (select public.recibo_assinatura(:'pag_a') r) x where r is null), 1, 'outra oficina não vê o recibo');

-- Uso: acesso registrado e saúde
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select public.registrar_acesso();
select public.registrar_acesso();
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select pg_temp.igual((select count(*) from public.plataforma_oficinas() where oficina_id = :'ofa' and (saude->>'nota')::int >= 40 and (saude->>'usuarios_ativos_7d')::int = 1), 1, 'saúde usa o acesso de hoje');
select pg_temp.igual(jsonb_array_length(public.plataforma_oficina(:'ofa')->'semanas'), 12, 'detalhe traz 12 semanas de uso');
select pg_temp.igual(((select (e->>'total')::int from jsonb_array_elements(public.plataforma_funil(365)->'etapas') e where e->>'chave' = 'pagante') >= 1)::int, 1, 'funil conta pagantes');

-- Modo suporte: vê como a oficina, não grava
select public.plataforma_iniciar_suporte(:'ofa', 'Dúvida no orçamento');
select pg_temp.igual((select count(*) from (select public.oficina_atual() o) x where o = :'ofa'), 1, 'suporte: oficina_atual é a oficina');
select pg_temp.igual((select count(*) from public.clientes where nome = 'Cliente depois de pagar'), 1, 'suporte: lê os dados da oficina');
select pg_temp.esperar_erro($$update public.clientes set nome = 'Z' where nome = 'Cliente depois de pagar'$$, 'Modo suporte');
select pg_temp.esperar_erro(format($$insert into public.clientes (oficina_id, nome) values (%L, 'X')$$, :'ofa'), 'Modo suporte');
select pg_temp.igual((select count(*) from (select public.pode_enviar_arquivo(:'ofa') p) x where not p), 1, 'suporte: não envia fotos');
select public.plataforma_marcar_cobrado(:'ofa');
select pg_temp.igual((select count(*) from (select public.minha_licenca() l) x where (l->>'suporte')::boolean), 1, 'suporte: vê a licença da oficina');
select public.encerrar_suporte();
select pg_temp.igual((select count(*) from (select public.suporte_atual() s) x where s is null), 1, 'sair do suporte');
reset role;
select pg_temp.igual((select count(*) from public.licenca_eventos where oficina_id = :'ofa' and tipo = 'suporte'), 1, 'entrada no suporte fica no histórico');
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');

-- Avisos para as oficinas
select public.plataforma_salvar_aviso(null, 'Novidade', 'Agenda online chegou', 'novidade', null, false, '/ajustes/agenda', null, null, true, true) as aviso1 \gset
select public.plataforma_salvar_aviso(null, 'Só Mínimo', 'texto', 'importante', :'pl_min', false, null, null, null, true, false);
select pg_temp.esperar_erro($$select public.plataforma_salvar_aviso(null, 'X', 'Y', 'novidade', null, false, 'javascript:alert(1)', null, null, true, false)$$, 'check constraint');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.igual((select count(*) from public.avisos_para_mim()), 1, 'oficina vê só os avisos do seu plano');
select public.marcar_aviso_lido(:'aviso1');
select pg_temp.igual((select count(*) from public.avisos_para_mim()), 0, 'aviso lido some');
reset role;
select pg_temp.igual((select count(*) from public.push_fila where titulo = 'Novidade' and usuario_id = '00000000-0000-0000-0000-00000000000a'), 1, 'aviso pode ir para o celular');
set role authenticated;

-- Administradores e auditoria
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_adicionar_admin('Socio@Plataforma.com ');
select pg_temp.igual((select count(*) from public.plataforma_admins_lista() where email = 'socio@plataforma.com' and not conta_criada), 1, 'novo administrador entra pela tela');
select pg_temp.esperar_erro($$select public.plataforma_remover_admin('dono@plataforma.com')$$, 'a si mesmo');
select public.plataforma_remover_admin('socio@plataforma.com');
select pg_temp.igual((select count(*) from public.plataforma_auditoria_lista() where acao = 'administrador'), 2, 'auditoria registra administradores');
select pg_temp.igual((select count(*) from public.plataforma_auditoria_lista() where acao = 'cupom'), 1, 'auditoria registra cupons');
select pg_temp.igual(((select count(*) from public.plataforma_auditoria_lista() where acao = 'pagamento' and autor_email = 'dono@plataforma.com') >= 1)::int, 1, 'auditoria inclui o histórico das oficinas');

-- Planos públicos
reset role;
set role anon;
select pg_temp.igual(((select count(*) from public.planos_publicos()) >= 3)::int, 1, 'página de planos é pública');
reset role;
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_plano_vitrine(:'pl_min', false, false, 9::smallint);
select pg_temp.igual((select count(*) from public.planos_publicos() where nome = 'Mínimo'), 0, 'plano escondido não aparece na página');

-- Indicação: conta nova com o código de A; primeiro pagamento dá 1 mês a A
reset role;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c3', 'indicada@oficina-c.com', now(), jsonb_build_object('indicacao', lower(:'cod_a')));
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000c3');
select public.criar_oficina('Oficina C', 'Carla') as ofc \gset
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select * from public.decidir_acesso(:'ofc', true);
select pg_temp.igual((select count(*) from (select public.plataforma_oficina(:'ofa') d) x where jsonb_array_length(d->'indicou') = 1), 1, 'quem indicou vê a indicada');
reset role;
select licenca_ate as ate_a from public.oficinas where id = :'ofa' \gset
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_registrar_pagamento(:'ofc', 100, 1::smallint, null, 'pix');
reset role;
select pg_temp.igual((select count(*) from public.oficinas where id = :'ofa' and licenca_ate = (:'ate_a'::date + interval '1 month')::date), 1, 'indicação dá 1 mês grátis a quem indicou');
select pg_temp.igual((select count(*) from public.oficinas where id = :'ofc' and indicacao_creditada_em is not null), 1, 'indicação creditada uma vez');
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_registrar_pagamento(:'ofc', 100, 1::smallint, null, 'pix');
reset role;
select pg_temp.igual((select count(*) from public.oficinas where id = :'ofa' and licenca_ate = (:'ate_a'::date + interval '1 month')::date), 1, 'segundo pagamento não credita de novo');

-- Exportar e encerrar (mesmo vencida)
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select pg_temp.igual((select count(*) from (select public.plataforma_exportar_oficina(:'ofc') d) x where d ? 'perfis' and d ? 'clientes' and d->'oficina'->>'nome' = 'Oficina C'), 1, 'exporta todos os dados da oficina');
select public.plataforma_salvar_licenca(:'ofc', :'pl_completo', public.hoje_brasil() - 30, false);
select pg_temp.esperar_erro(format($$select * from public.plataforma_encerrar_oficina(%L, 'Outra')$$, :'ofc'), 'Digite o nome');
select pg_temp.igual((select count(*) from public.plataforma_encerrar_oficina(:'ofc', 'oficina c')), 1, 'encerrar devolve as contas da equipe');
reset role;
select pg_temp.igual((select count(*) from public.oficinas where id = :'ofc'), 0, 'oficina encerrada é apagada');
select pg_temp.igual((select count(*) from public.oficinas where id = :'ofa' and indicada_por is null), 1, 'quem indicou continua');
select pg_temp.igual((select count(*) from public.plataforma_auditoria where acao = 'encerramento'), 1, 'encerramento fica na auditoria');
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
select public.plataforma_salvar_licenca(:'ofa', :'pl_completo', null, false);
reset role;

-- Encerrar a oficina remove tudo em cascata, inclusive check-lists assinados
delete from public.oficinas where id = :'ofa';
select pg_temp.igual((select count(*) from public.checklists where oficina_id = :'ofa'), 0, 'exclusão da oficina remove check-lists assinados');
select pg_temp.igual((select count(*) from public.orcamentos where oficina_id = :'ofa'), 0, 'exclusão da oficina remove orçamentos aprovados');
select pg_temp.igual((select count(*) from public.os_tarefas where oficina_id = :'ofa') + (select count(*) from public.eventos_atendimento where oficina_id = :'ofa') + (select count(*) from public.pagamentos where oficina_id = :'ofa'), 0, 'exclusão da oficina remove a OS, a linha do tempo e os pagamentos');

\echo 'TODOS OS TESTES DE RLS PASSARAM'
