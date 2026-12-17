-- Desempenho do banco (recomendações do "Performance Advisor" do Supabase).
-- Nada aqui muda quem pode ver ou alterar o quê: as regras são as mesmas,
-- só escritas de um jeito que o Postgres avalia mais rápido.

-- ---------------------------------------------------------------------------
-- 1) auth.uid() dentro de (select ...): avaliado uma vez por consulta, não
--    uma vez por linha.
alter policy perfis_select on public.perfis
  using (oficina_id = public.oficina_atual() or id = (select auth.uid()));
alter policy perfis_update on public.perfis
  using (oficina_id = public.oficina_atual()
         and (public.papel_atual() = 'admin' or id = (select auth.uid())))
  with check (oficina_id = public.oficina_atual());

alter policy eventos_update on public.eventos_atendimento
  using (oficina_id = public.oficina_atual()
         and (public.papel_atual() in ('admin', 'atendente') or autor_id = (select auth.uid())))
  with check (oficina_id = public.oficina_atual());
alter policy eventos_delete on public.eventos_atendimento
  using (oficina_id = public.oficina_atual()
         and (public.papel_atual() in ('admin', 'atendente') or autor_id = (select auth.uid())));

-- ---------------------------------------------------------------------------
-- 2) Uma única política de leitura por tabela. As políticas "for all" de
--    edição também valiam para SELECT, e o Postgres avaliava as duas em
--    toda leitura. Viram políticas separadas de insert/update/delete com as
--    mesmas condições.
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('checklist_modelos', 'modelos_admin',            'modelos',           $c$oficina_id = public.oficina_atual() and public.papel_atual() = 'admin'$c$),
      ('os_tarefas',        'tarefas_editor',           'tarefas',           $c$oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente')$c$),
      ('servicos_catalogo', 'servicos_catalogo_editar', 'servicos_catalogo', $c$oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente')$c$),
      ('pecas',             'pecas_editar',             'pecas',             $c$oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente')$c$),
      ('fornecedores',      'fornecedores_editar',      'fornecedores',      $c$oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente')$c$),
      ('orcamentos',        'orcamentos_editar',        'orcamentos',        $c$oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente')$c$),
      ('orcamento_itens',   'orcamento_itens_editar',   'orcamento_itens',   $c$oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente')$c$),
      ('cotacoes',          'cotacoes_editar',          'cotacoes',          $c$oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente')$c$)
    ) as v(tabela, antiga, prefixo, cond)
  loop
    execute format('drop policy if exists %I on public.%I', r.antiga, r.tabela);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)',
                   r.prefixo || '_insert', r.tabela, r.cond);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)',
                   r.prefixo || '_update', r.tabela, r.cond, r.cond);
    execute format('create policy %I on public.%I for delete to authenticated using (%s)',
                   r.prefixo || '_delete', r.tabela, r.cond);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 3) Índices nas chaves estrangeiras. Aceleram as junções (cliente do
--    atendimento, peça do item...), os filtros por oficina e as exclusões
--    em cascata (ex.: apagar uma oficina ou um usuário).
create index if not exists agendamentos_atendimento_idx      on public.agendamentos (atendimento_id);
create index if not exists agendamentos_cliente_idx          on public.agendamentos (cliente_id);
create index if not exists agendamentos_criado_por_idx       on public.agendamentos (criado_por);
create index if not exists agendamentos_mecanico_idx         on public.agendamentos (mecanico_id);
create index if not exists atendimentos_cliente_idx          on public.atendimentos (cliente_id);
create index if not exists atendimentos_criado_por_idx       on public.atendimentos (criado_por);
create index if not exists atendimentos_encerrado_por_idx    on public.atendimentos (encerrado_por);
create index if not exists atendimentos_entregue_por_idx     on public.atendimentos (entregue_por);
create index if not exists avisos_lidos_usuario_idx          on public.avisos_lidos (usuario_id);
create index if not exists checklist_fotos_oficina_idx       on public.checklist_fotos (oficina_id);
create index if not exists checklists_conferido_por_idx      on public.checklists (conferido_por);
create index if not exists checklists_finalizado_por_idx     on public.checklists (finalizado_por);
create index if not exists checklists_iniciado_por_idx       on public.checklists (iniciado_por);
create index if not exists checklists_oficina_idx            on public.checklists (oficina_id);
create index if not exists consultas_placa_consultado_por_idx on public.consultas_placa (consultado_por);
create index if not exists convites_criado_por_idx           on public.convites (criado_por);
create index if not exists cotacoes_fornecedor_idx           on public.cotacoes (fornecedor_id);
create index if not exists cotacoes_oficina_idx              on public.cotacoes (oficina_id);
create index if not exists despesas_criado_por_idx           on public.despesas (criado_por);
create index if not exists despesas_fornecedor_idx           on public.despesas (fornecedor_id);
create index if not exists estoque_movimentos_atendimento_idx on public.estoque_movimentos (atendimento_id);
create index if not exists estoque_movimentos_criado_por_idx on public.estoque_movimentos (criado_por);
create index if not exists estoque_movimentos_fornecedor_idx on public.estoque_movimentos (fornecedor_id);
create index if not exists estoque_movimentos_oficina_idx    on public.estoque_movimentos (oficina_id);
create index if not exists eventos_atendimento_autor_idx     on public.eventos_atendimento (autor_id);
create index if not exists eventos_atendimento_oficina_idx   on public.eventos_atendimento (oficina_id);
create index if not exists excecoes_atendimento_autorizado_por_idx on public.excecoes_atendimento (autorizado_por);
create index if not exists lancamentos_excluidos_excluido_por_idx  on public.lancamentos_excluidos (excluido_por);
create index if not exists licenca_eventos_autor_idx         on public.licenca_eventos (autor);
create index if not exists licenca_pagamentos_registrado_por_idx on public.licenca_pagamentos (registrado_por);
create index if not exists modelos_veiculo_buscado_por_idx   on public.modelos_veiculo (buscado_por);
create index if not exists notificacoes_enviada_por_idx      on public.notificacoes (enviada_por);
create index if not exists oficinas_indicada_por_idx         on public.oficinas (indicada_por);
create index if not exists oficinas_plano_idx                on public.oficinas (plano_id);
create index if not exists orcamento_itens_fornecedor_idx    on public.orcamento_itens (fornecedor_id);
create index if not exists orcamento_itens_oficina_idx       on public.orcamento_itens (oficina_id);
create index if not exists orcamento_itens_peca_idx          on public.orcamento_itens (peca_id);
create index if not exists orcamento_itens_servico_idx       on public.orcamento_itens (servico_id);
create index if not exists orcamentos_criado_por_idx         on public.orcamentos (criado_por);
create index if not exists orcamentos_enviado_por_idx        on public.orcamentos (enviado_por);
create index if not exists orcamentos_respondido_por_idx     on public.orcamentos (respondido_por);
create index if not exists os_apontamentos_oficina_idx       on public.os_apontamentos (oficina_id);
create index if not exists os_tarefas_concluida_por_idx      on public.os_tarefas (concluida_por);
create index if not exists os_tarefas_oficina_idx            on public.os_tarefas (oficina_id);
create index if not exists pagamentos_oficina_idx            on public.pagamentos (oficina_id);
create index if not exists pagamentos_registrado_por_idx     on public.pagamentos (registrado_por);
create index if not exists plataforma_auditoria_autor_idx    on public.plataforma_auditoria (autor);
create index if not exists plataforma_avisos_criado_por_idx  on public.plataforma_avisos (criado_por);
create index if not exists plataforma_avisos_plano_idx       on public.plataforma_avisos (plano_id);
create index if not exists push_fila_usuario_idx             on public.push_fila (usuario_id);
create index if not exists retiradas_registrado_por_idx      on public.retiradas (registrado_por);
create index if not exists sugestoes_servico_criado_por_idx  on public.sugestoes_servico (criado_por);
create index if not exists sugestoes_servico_orcamento_item_idx on public.sugestoes_servico (orcamento_item_id);
create index if not exists sugestoes_servico_resolvido_por_idx  on public.sugestoes_servico (resolvido_por);
create index if not exists sugestoes_servico_servico_idx     on public.sugestoes_servico (servico_id);
create index if not exists suporte_sessoes_oficina_idx       on public.suporte_sessoes (oficina_id);

-- Os índices de próxima revisão e de garantia (pós-venda) aparecem como
-- "não usados" só porque as oficinas ainda têm poucos atendimentos; ficam.
