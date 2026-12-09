# Diagnóstico — código atual × Documento Mestre AutoSyn

> Frente 01 — Desenvolvimento do Sistema · 09/12/2026
> Referência: [Documento Mestre](../DOCUMENTO_MESTRE.md). Base analisada: branch `claude/plano-app-gerenciamento-oficina-z8nviu` (commit `b466d90`), 20 migrações em `supabase/migrations/`.

## 1. Arquitetura atual

| Camada | O que existe |
|---|---|
| Front-end | Next.js 16 (App Router, Server Components, Server Actions), TypeScript, Tailwind 4, PWA com service worker (`public/sw.js`), modo escuro, responsivo de 320 px a desktop |
| Back-end | Supabase: Postgres + Auth + Storage (bucket privado) + Realtime. Regras críticas ficam **no banco**: funções `security definer`, gatilhos de proteção e RLS por oficina |
| Multiempresa | Uma base para todas as oficinas, com isolamento por `oficina_id` e `oficina_atual()` em todas as políticas RLS. Testes de RLS em `supabase/tests/` (`npm run test:db`) |
| Acesso do cliente | Sem login, por **links com token** (`/c` check-list, `/assinar` assinatura, `/o` orçamento, `/a` acompanhamento, `/ag` agendamento, `/os` e `/recibo` impressão). As respostas passam por funções do banco que registram nome, data/hora, IP e aparelho |
| Integrações | WhatsApp por link `wa.me` (1 clique, sem API paga), e-mail opcional (Resend), FIPE (grátis), consulta de placa paga (opcional), OCR no aparelho (tesseract.js) |
| Qualidade | Vitest (regras em `src/lib/*.test.ts`), testes de RLS em Postgres, E2E Playwright do fluxo completo (fora do CI), CI com lint, tipos, testes e build |
| Hospedagem | Vercel (fol-low.vercel.app) + Supabase (`gxlppouxgadlwgukkswi`) |

**Conclusão:** a arquitetura já atende ao princípio "uma plataforma, várias experiências" (doc. §6). Não há motivo técnico para reconstruir nada. As lacunas estão nas **regras de negócio** (encerramento, revisão final, serviços adicionais) e em **entidades novas** (catálogo hierárquico, diagnóstico, confirmação de entrega).

## 2. Mapa de telas e módulos

| Interface do doc. | Telas existentes |
|---|---|
| **Gestor** (hoje: papel `admin`) | Painel com "Agora", números e meta (`/`), Indicadores (`/relatorios`), Financeiro (`/financeiro`), Equipe e convites (`/equipe`), Ajustes: oficina, modelos de check-list, catálogos (`/ajustes/*`) |
| **Consultor** (hoje: papel `atendente`) | Atendimentos (`/atendimentos`, `/atendimentos/[id]` em abas), Novo atendimento, Check-list (`/atendimentos/[id]/checklist`), Orçamento (`/atendimentos/[id]/orcamento/[oid]`), Pátio Kanban (`/patio`), Agenda, Clientes, Veículos, Estoque, Pós-venda, Busca (Ctrl+K) |
| **Mecânico** | Minhas OS (`/minhas`) com cronômetro por tarefa, foto, "Preciso de peça"; status limitado a aguardando peças ↔ em execução ↔ controle de qualidade |
| **Cliente** | `/c` check-list (link e PDF), `/assinar` assinatura remota, `/o` aprovação do orçamento item a item, `/a` acompanhamento em tempo real, `/ag` confirmar agendamento, pesquisa de satisfação, recibo |

## 3. Status da OS: comparação

| Documento (§9) | Hoje (`status_atendimento`) | Observação |
|---|---|---|
| Recebido | `recebido` | ✅ |
| Em checklist de entrada | — | Hoje é derivado: check-list em rascunho. Recomendo **não** criar status (doc. pede para evitar excesso) e mostrar como substatus |
| Em diagnóstico | `em_diagnostico` | ✅ |
| Aguardando orçamento | — | Coberto por `em_diagnostico` + orçamento em rascunho |
| Aguardando aprovação | `aguardando_aprovacao` | ✅ |
| Aprovado para execução | `aguardando_pecas` / `em_execucao` | ✅ (a aprovação já leva a um dos dois) |
| Em execução | `em_execucao` | ✅ |
| Em revisão final | `controle_qualidade` | ✅ só muda o nome na tela |
| Pronto para entrega | `pronto` | ⚠️ pode ser marcado **sem** check-list de saída |
| Em checkout | — | Lacuna |
| Encerrado | `entregue` | ⚠️ hoje "entregue" = encerrado, mesmo com saldo em aberto |
| Cancelado | `cancelado` | ✅ (só o admin cancela depois de orçado) |

Flags do doc.: "aguardando peça" é status; "saldo em aberto" é calculado em `src/lib/financeiro.ts` (`saldoAtendimento`). As outras (aguardando cliente, adicional pendente, pagamento parcial, crédito autorizado, pendência técnica) não existem.

## 4. Matriz de aderência

Legenda: ✅ implementado · 🟡 parcial · ❌ pendente · Prioridade: **P0** bloqueia o MVP do doc., **P1** MVP, **P2** fase posterior

| # | Requisito (seção do doc.) | Situação atual | Lacuna | Prio. | Depende de |
|---|---|---|---|---|---|
| 1 | Cadastro de clientes e veículos (§7.1) | ✅ PF/PJ, placa com FIPE/consulta, histórico | — | — | — |
| 2 | Abertura da OS com km, relato e responsável (§7.1) | ✅ `atendimentos` numerados, `criado_por`, relato, sugestão de modelo | — | — | — |
| 3 | Checklist de entrada visual, fotos, vídeo, avarias por tipo (§7.2) | ✅ silhueta 2D, fotos guiadas com data/placa, vídeo, offline | Tipos do doc.: falta "trinca" e "observação" (hoje risco, amassado, quebrado, faltando). Região da avaria não é nomeada | P1 | — |
| 4 | Confirmação do cliente presencial/digital; ausência ≠ aceite (§7.2) | ✅ assinatura na tela ou remota (`/assinar`), com IP/aparelho; trava após assinar | Falta um registro explícito de "enviado, sem resposta" e de **quem conferiu** quando o cliente não está (guincho). Quem pode confirmar está **PENDENTE DE DEFINIÇÃO** | P1 | Decisão D-06 |
| 5 | Diagnóstico técnico registrado pelo mecânico (§7.3) | 🟡 status `em_diagnostico`; itens do check-list com Atenção/Problema viram linha de orçamento; mecânico pede peça | Não há entidade **Diagnóstico** (sintoma, causa, evidências, responsável). O mecânico só visualiza o orçamento e não pode propor itens | **P0** | 6 |
| 6 | Catálogo hierárquico grupo → subgrupo (§7.3) | ❌ `servicos_catalogo` é uma lista plana (nome, tempo, valor, explicação) | Criar grupos/subgrupos configuráveis por oficina, com carga inicial (Suspensão, Freios, Elétrica, Motor, Transmissão, Ar-condicionado, Direção) | **P0** | — |
| 7 | Prioridade com justificativa (§7.4) | 🟡 `prioridade_item` urgente/recomendado/pode esperar (equivale a Alta/Média/Baixa); `explicacao` vem do catálogo | Falta justificativa **por item**, escrita por quem definiu a prioridade | P1 | 5 |
| 8 | Cotação: peça, marca, fornecedor, qtd., preço, mão de obra, desconto (§7.5) | ✅ cotações por fornecedor, margem, desconto por item e geral | **Alternativas de marca/preço para o cliente escolher** não existem (a cotação é interna) | P2 | — |
| 9 | Aprovação digital item a item, com versão, data/hora e identificação (§7.6) | ✅ `/o/<token>`, aprovação total/parcial/recusa, versões, trava após envio, IP/navegador; resposta por telefone registrada | "Sugerido para agendamento futuro" (recusado agora, lembrar depois) não existe | P1 | — |
| 10 | Execução só do autorizado; mecânico vê autorizado × recusado × pendente (§6.2, §7.7) | 🟡 a OS gera tarefas só dos itens aprovados | **"Tarefa avulsa"** (`adicionarTarefa`) cria serviço sem orçamento nem autorização, contra o §10. Mecânico não vê itens recusados/pendentes | **P0** | — |
| 11 | Serviço adicional → orçamento complementar → autorização (§7.7) | ✅ orçamento complementar automático depois de um aprovado | Mecânico não consegue iniciar o pedido de adicional (só peça). Falta flag "adicional pendente de aprovação" na OS e no pátio | P1 | 5, 10 |
| 12 | Início/término, responsável, tempos e pausas (§7.7) | ✅ cronômetro por tarefa e mecânico, apontamentos | Motivo da interrupção não é registrado. Peças **efetivamente** usadas = peças aprovadas (sem ajuste) | P2 | — |
| 13 | Revisão final obrigatória antes de "Pronto" (§7.8, §10) | 🟡 check-list de saída existe e é comparado com a entrada; a entrega exige que ele **não esteja em rascunho** | É possível marcar **Pronto** e **entregar** sem nenhum check-list de saída. Falta resultado da revisão (aprovado/pendência) e a política de exceção | **P0** | D-07 |
| 14 | Entrega com confirmação do cliente ou representante (§7.9) | 🟡 `registrar_entrega` grava quem registrou e "retirado por" (texto livre); garantia | Confirmação **digital** do cliente no recebimento não existe; representante autorizado sem procedimento | P1 | D-09 |
| 15 | Checkout: formas, parcial, saldo, crédito autorizado (§7.10) | 🟡 pagamentos (dinheiro, PIX, débito, crédito com parcelas, boleto, outro), recibo, "A receber" no financeiro | Sem etapa de checkout; sem **status financeiro** separado; sem crédito/faturamento autorizado pelo gestor com justificativa | **P0** | 16 |
| 16 | Encerramento só com requisitos operacionais + financeiros (§7.10) | ❌ `entregue` encerra a OS mesmo com saldo; não há validação conjunta | Separar **entrega** de **encerramento** e validar: serviços tratados, revisão final, entrega, financeiro regularizado ou exceção | **P0** | 13, 14, 15 |
| 17 | Histórico e trilha de auditoria (§7.11, §10, §13) | 🟡 `eventos_atendimento` (status, comentários, fotos), respostas de orçamento com IP, check-list travado após assinar, `criado_por`/`registrado_por` | Falta auditoria genérica (quem alterou o quê em cadastros, pagamentos, preços) e log de acesso aos links | P1 | — |
| 18 | Notificações e status ao cliente (§6.1) | ✅ avisos configuráveis por status (WhatsApp 1 clique, e-mail), acompanhamento em tempo real | Canais automáticos (WhatsApp API, SMS, push) estão **PENDENTE DE DEFINIÇÃO** (D-14) | P2 | — |
| 19 | Portal do cliente: seus veículos e histórico (§6.1) | 🟡 cada link mostra **uma** OS | Não há visão "todos os meus veículos/OS". Por link seguro, sem app (como o doc. recomenda) | P2 | D-01 |
| 20 | Links seguros com expiração (§13) | 🟡 tokens UUID; URLs de mídia expiram em 30 dias; orçamento tem validade | Os tokens das páginas públicas **não expiram** nem podem ser revogados | P1 | — |
| 21 | Perfis: Cliente, Mecânico, Consultor, Gestor (§6) | 🟡 `admin`, `atendente`, `mecanico` + cliente sem login | O Gestor é o `admin`. Não há gestor sem poder de configuração nem permissões finas para exceções | P1 | D-15 |
| 22 | Indicadores (§11) | ✅ faturamento, ticket, aprovação, prazo, margem, produtividade, comissões | Faltam tempos por etapa (checklist, diagnóstico, espera de aprovação, espera de peça, permanência). A maior parte é derivável de `eventos_atendimento` | P2 | 17 |
| 23 | Agendamento inteligente (§11.1) | 🟡 agenda com confirmação/lembrete | Estimar duração pelo histórico e checar capacidade fica para depois, como o doc. pede | P2 | 22 |
| 24 | Estoque (§12 fase posterior) | ✅ já existe (movimentos, mínimo, baixa na entrega, pedido) | Reserva de peça por OS não existe (D-12) | P2 | — |
| 25 | LGPD, retenção, backup (§13) | 🟡 RLS, bucket privado, limpeza de órfãos, criptografia em trânsito (Supabase/Vercel) | Política de retenção/exclusão, termo de consentimento e exportação/eliminação de dados do titular | P1 | Jurídico |
| 26 | Marca AutoSyn (§4) | ❌ o app se chama **FOLLow** | Renomear só depois da pesquisa INPI/domínio (doc. §4.1). Paleta proposta ≠ paleta atual (slate/azul) | P2 | D-16 |

**Resumo:** dos 26 requisitos, 11 estão completos (✅), 12 parciais (🟡) e 3 pendentes (❌). As 6 lacunas P0 estão no **meio** (diagnóstico e catálogo hierárquico) e no **fim** da jornada (execução só do autorizado, revisão final, checkout, encerramento).

## 5. Fluxos que precisam de ajuste

1. **Pronto → Entregue → (fim).** Deve virar: revisão final aprovada → **Pronto** → entrega confirmada → **checkout** → **Encerrada**. A entrega pode acontecer com saldo, mas a OS só fecha com pagamento regularizado ou crédito autorizado.
2. **Tarefa avulsa.** Hoje cria serviço fora do orçamento. Deve ficar restrita a tarefas internas sem cobrança (lavar, testar), sem tipo "serviço cobrável". Ou deve virar um atalho para "novo orçamento complementar".
3. **Diagnóstico.** Hoje: check-list → orçamento direto. Deve ser: check-list → diagnóstico do mecânico (grupo/subgrupo, peças, prioridade, justificativa, evidências) → o consultor precifica.
4. **Check-list sem cliente.** Separar "enviado, aguardando confirmação" de "confirmado". Pelo fluxograma do doc., o diagnóstico só começa com o check-list confirmado. Isso é **PENDENTE DE DEFINIÇÃO**: bloquear ou só alertar (D-06).
5. **Itens recusados.** O mecânico deve ver o que foi recusado ("não executar") e o que aguarda aprovação.

## 6. Entidades e relacionamentos necessários

```
servico_grupos (oficina) 1─N servico_subgrupos 1─N servicos_catalogo   (novo: grupo/subgrupo)
atendimentos 1─N diagnosticos  (novo: sintoma, causa, responsável, evidências)
diagnosticos 1─N diagnostico_itens → vira orcamento_itens  (grupo, subgrupo, peça, qtd., prioridade, justificativa)
orcamento_itens + coluna decisão: aprovado | recusado | adiado(retornar_em)   (hoje: aprovado boolean)
atendimentos + revisao_final (resultado, responsável, data, pendências)  — ou no checklist de saída
atendimentos + situacao_financeira (em_aberto | parcial | quitado | credito_autorizado)
excecoes (tipo, justificativa, autorizado_por, data)  — crédito, entrega com pendência
atendimentos + encerrado_em/encerrado_por; status novo `encerrado` (ou `entregue` deixa de ser final)
entregas: confirmação digital do cliente (token, nome, IP, aparelho) ou representante (nome, documento)
auditoria (tabela, registro, ação, antes, depois, usuário, data)  — gatilho genérico
```

## 7. Riscos

| Risco | Impacto | Mitigação |
|---|---|---|
| Mudar o enum de status quebra pátio, painel, avisos, indicadores e E2E | Alto | Adicionar valores (sem renomear); migração aditiva; atualizar `NOMES_STATUS` e testes juntos |
| Novas travas (revisão final, encerramento) atrapalharem a rotina das oficinas piloto | Médio | Exceção com justificativa do gestor, e as travas novas ligáveis por oficina em Ajustes na primeira versão |
| `entregue` hoje é o estado final usado em financeiro, pós-venda, garantia e estoque (baixa) | Alto | Manter `entregue` com o mesmo significado (veículo saiu) e criar `encerrado` depois. Revisar cada consumidor |
| Catálogo hierárquico exige migrar os serviços cadastrados | Médio | Grupo opcional no início ("Sem grupo"), com carga dos grupos padrão |
| Tokens públicos sem expiração | Médio (LGPD) | Expiração/revogação por link, renovável pela oficina (já existe "Renovar link" para mídia) |
| Renomear FOLLow → AutoSyn antes da pesquisa de marca | Médio (jurídico) | Não renomear até a decisão D-16; deixar o nome configurável num único ponto |
| E2E fora do CI | Médio | Rodar o E2E em cada etapa do plano; avaliar CI com Supabase de teste |
| Validade jurídica de aceite por clique/assinatura na tela | Médio | O doc. §13 pede avaliação jurídica; hoje já guardamos IP, aparelho e data |
