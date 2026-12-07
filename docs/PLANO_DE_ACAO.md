# Plano de Ação — FOLLow: App/Web de Gerenciamento de Oficina

> Versão 1.0 · dezembro/2026
> Objetivo: um sistema web responsivo (usável no computador do balcão e no celular/tablet do pátio) para controlar todo o ciclo do veículo na oficina: **check-list de entrada → orçamento/cotação → aprovação → ordem de serviço → acompanhamento → entrega**.

---

## 1. Visão geral do fluxo

```
 Cliente chega
      │
      ▼
 [1] CHECK-LIST DE ENTRADA ──► fotos, avarias, km, combustível, itens no veículo, assinatura do cliente
      │
      ▼
 [2] DIAGNÓSTICO / COTAÇÃO ──► peças + mão de obra, cotação com fornecedores, margem
      │
      ▼
 [3] APROVAÇÃO DO CLIENTE ───► link público / WhatsApp, aprovação total ou por item
      │
      ▼
 [4] ORDEM DE SERVIÇO (OS) ──► mecânico responsável, tarefas, peças baixadas do estoque
      │
      ▼
 [5] ACOMPANHAMENTO ─────────► status em tempo real (cliente vê pelo link), fotos do serviço
      │
      ▼
 [6] FINALIZAÇÃO / ENTREGA ──► check-list de saída, pagamento, garantia, histórico do veículo
```

O conceito central é que **tudo pertence a um "Atendimento"** (ou OS) ligado a um **Cliente** e a um **Veículo**. Cada etapa acima é um estado desse atendimento.

---

## 2. Perfis de usuário

| Perfil | O que faz |
|---|---|
| **Administrador / Dono** | Configura a oficina, usuários, preços, relatórios financeiros |
| **Atendente / Consultor técnico** | Recebe o carro, faz check-list, monta orçamento, fala com o cliente |
| **Mecânico** | Vê as OS atribuídas, atualiza status das tarefas, anexa fotos, solicita peças |
| **Cliente (acesso externo, sem login)** | Recebe link para ver check-list, aprovar orçamento e acompanhar o serviço |

---

## 3. Módulos e funcionalidades

### 3.1 Cadastros base
- Clientes (PF/PJ: nome, CPF/CNPJ, telefone/WhatsApp, e-mail, endereço)
- Veículos (placa, marca, modelo, ano, cor, chassi, km) — busca rápida por placa
- Catálogo de serviços (descrição, tempo padrão, valor de mão de obra)
- Catálogo de peças (código, descrição, custo, preço de venda, estoque mínimo)
- Fornecedores (contato, prazo médio de entrega)
- Usuários e permissões

### 3.2 Check-list de entrada
- Modelos de check-list configuráveis (ex.: "Padrão", "Revisão", "Funilaria")
- Itens por categoria: externo, interno, motor, pneus, documentos/acessórios
- Cada item: OK / Avariado / Ausente + observação
- **Mapa do carro** (silhueta clicável) para marcar riscos e amassados
- Fotos pela câmera do celular, com compressão automática
- Nível de combustível, quilometragem, objetos deixados no veículo
- Reclamação do cliente ("o que o cliente relatou")
- **Assinatura digital do cliente** na tela + geração de PDF
- Envio do check-list ao cliente por WhatsApp/e-mail

### 3.3 Cotação de serviços (orçamento)
- Montar orçamento a partir do diagnóstico: itens de **mão de obra** + **peças**
- Cotação de peças com vários fornecedores (registrar preço/prazo de cada um e escolher o melhor)
- Margem de lucro automática sobre o custo da peça
- Descontos por item ou no total
- Itens classificados por prioridade: **Urgente / Recomendado / Pode esperar**
- Validade do orçamento
- **Link de aprovação para o cliente**: aprova tudo, aprova parcialmente ou recusa (registro de data/hora/IP)
- Versões do orçamento (revisões ficam no histórico)

### 3.4 Ordens de serviço (OS)
- Geração automática da OS a partir do orçamento aprovado
- Numeração sequencial
- Atribuição de mecânico(s) e box/elevador
- Lista de tarefas com status individual
- Baixa de peças do estoque ao serem aplicadas
- Serviços adicionais encontrados durante o reparo → geram **orçamento complementar** que volta para aprovação
- Registro de tempo (início/fim) por tarefa
- Impressão/PDF da OS
- Check-list de saída e termo de garantia

### 3.5 Acompanhamento do serviço
- **Quadro Kanban** da oficina: Aguardando diagnóstico → Aguardando aprovação → Aguardando peças → Em execução → Controle de qualidade → Pronto para retirada → Entregue
- Arrastar e soltar entre colunas (com regras de permissão)
- Linha do tempo de cada veículo (quem fez o quê e quando)
- Fotos e comentários do mecânico durante o serviço
- **Página pública de acompanhamento** para o cliente (link único, sem login)
- Notificações automáticas ao cliente nas mudanças de status (WhatsApp/e-mail)
- Alertas internos: OS atrasada, orçamento sem resposta há X horas, peça não chegou

### 3.6 Financeiro (essencial)
- Registro de pagamento na entrega (dinheiro, PIX, cartão, parcelado)
- Contas a receber
- Relatório de faturamento por período, por serviço, por mecânico

### 3.7 Dashboard e relatórios
- Carros no pátio agora, por status
- Orçamentos enviados × aprovados (taxa de conversão)
- Ticket médio, faturamento do mês
- Tempo médio de permanência do veículo
- Produtividade por mecânico

---

## 4. Arquitetura técnica recomendada

**Recomendação: aplicação web responsiva instalável (PWA)** em vez de apps nativos no início. Um único código serve computador, tablet e celular, acessa câmera e pode ser "instalado" na tela inicial. App nativo (React Native/Expo) fica para uma fase posterior, se necessário.

| Camada | Tecnologia sugerida | Motivo |
|---|---|---|
| Front-end | **Next.js (React) + TypeScript + Tailwind + shadcn/ui** | Produtividade, componentes prontos, PWA |
| Back-end | **Supabase** (PostgreSQL + Auth + Storage + Realtime) ou API própria em Node (NestJS) + PostgreSQL | Supabase acelera o MVP: autenticação, upload de fotos e atualização em tempo real do Kanban já prontos |
| Banco de dados | PostgreSQL | Relacional, adequado a OS/orçamentos/estoque |
| Armazenamento | Supabase Storage / S3 | Fotos do check-list e PDFs |
| PDFs | React-PDF ou Puppeteer | Check-list, orçamento, OS |
| Notificações | API oficial do WhatsApp (via provedor: Z-API, Twilio, Meta Cloud API) + e-mail (Resend) | Canal principal do cliente no Brasil |
| Hospedagem | Vercel (front) + Supabase (back) | Custo baixo no início, escala sob demanda |
| Multi-oficina | Coluna `oficina_id` em todas as tabelas + Row Level Security | Permite vender como SaaS no futuro |

### 4.1 Modelo de dados (entidades principais)

```
oficinas ─┬─ usuarios (perfil: admin | atendente | mecanico)
          ├─ clientes ── veiculos
          ├─ servicos_catalogo
          ├─ pecas ── movimentacoes_estoque
          ├─ fornecedores
          └─ atendimentos (status, cliente_id, veiculo_id, km, token_publico)
                ├─ checklists (tipo: entrada | saida, assinatura, pdf_url)
                │     └─ checklist_itens (item, situacao, observacao)
                │     └─ fotos / marcacoes_avaria (x, y, descricao)
                ├─ orcamentos (versao, validade, status, total)
                │     └─ orcamento_itens (tipo: peca | servico, qtd, custo, preco, prioridade, aprovado)
                │     └─ cotacoes_fornecedor (peca, fornecedor, preco, prazo)
                ├─ ordens_servico (numero, mecanico_id, previsao_entrega)
                │     └─ os_tarefas (status, inicio, fim)
                ├─ eventos_timeline (tipo, descricao, usuario_id, data)
                └─ pagamentos (forma, valor, data)
```

---

## 5. Fases e cronograma

Estimativa para **1–2 desenvolvedores**. Sprints de 2 semanas.

### Fase 0 — Descoberta e design (2 semanas)
- [ ] Entrevistar 2–3 oficinas (dono, atendente, mecânico) e mapear o processo atual
- [ ] Levantar o check-list em papel que usam hoje
- [ ] Definir escopo final do MVP e prioridades
- [ ] Protótipo navegável das telas principais (Figma): check-list no celular, orçamento, Kanban, página do cliente
- [ ] Validar o protótipo com as oficinas
- **Entregável:** protótipo validado + backlog priorizado

### Fase 1 — Fundação (Sprint 1 · 2 semanas) ✅
- [x] Repositório, CI (lint, testes) — *ambientes de homologação/produção pendentes (dependem do projeto Supabase/Vercel)*
- [x] Projeto Next.js + Supabase, autenticação e perfis de usuário
- [x] Modelo de dados inicial + migrações + Row Level Security
- [x] Layout base responsivo, navegação, design system
- [x] Cadastros: clientes, veículos (busca por placa), usuários

### Fase 2 — Check-list de entrada (Sprint 2 · 2 semanas)
- [x] Modelos de check-list configuráveis
- [x] Tela de check-list otimizada para celular (botões grandes, uso com uma mão)
- [x] Captura e compressão de fotos, upload
- [x] Mapa de avarias na silhueta do carro
- [x] Assinatura digital + PDF + envio ao cliente

### Fase 3 — Orçamento e aprovação (Sprints 3–4 · 4 semanas)
- [x] Catálogos de serviços, peças e fornecedores
- [x] Montagem do orçamento (peças + mão de obra, margem, desconto, prioridade)
- [x] Cotação com múltiplos fornecedores
- [x] PDF do orçamento
- [x] Página pública de aprovação (total/parcial/recusa)
- [x] Versionamento e orçamento complementar

### Fase 4 — Ordem de serviço e acompanhamento (Sprints 5–6 · 4 semanas)
- [x] Geração de OS a partir do orçamento aprovado
- [x] Atribuição de mecânico, tarefas, registro de tempo
- [x] Visão do mecânico no celular ("minhas OS")
- [x] Kanban em tempo real
- [x] Linha do tempo + fotos do serviço
- [x] Página pública de acompanhamento para o cliente
- [x] Check-list de saída, entrega e registro de pagamento

### Fase 5 — Notificações, dashboard e piloto (Sprint 7 · 2 semanas)
- [x] Notificações WhatsApp/e-mail nas mudanças de status
- [x] Dashboard com indicadores principais
- [x] Testes ponta a ponta dos fluxos críticos
- [ ] **Piloto em 1 oficina real**, com treinamento e acompanhamento diário (roteiro em [PILOTO.md](PILOTO.md))
- **Entregável: MVP em produção** (~16 semanas / 4 meses)

### Fase 6 — Pós-MVP (evolução contínua)
- [ ] Controle de estoque completo (entrada por NF, inventário, estoque mínimo)
- [ ] Emissão de NFS-e / NF-e (integração com provedor: Focus NFe, eNotas, PlugNotas)
- [ ] Agenda de serviços e agendamento online pelo cliente
- [ ] Lembretes de revisão (por km/data) para trazer o cliente de volta
- [ ] Consulta de placa para preencher dados do veículo automaticamente
- [ ] Pagamento online (link PIX/cartão)
- [ ] Modo offline para o check-list (pátio sem sinal)
- [ ] App nativo, se a PWA não atender
- [ ] Multi-oficina / planos de assinatura (SaaS)

---

## 6. Escopo do MVP (o que entra e o que fica fora)

| Entra no MVP | Fica para depois |
|---|---|
| Cadastro de clientes e veículos | Nota fiscal |
| Check-list de entrada com fotos e assinatura | Estoque completo com entrada de NF |
| Orçamento com peças/mão de obra e aprovação online | Agendamento online |
| Cotação simples com fornecedores | Pagamento online |
| OS com mecânico, tarefas e status | Modo offline |
| Kanban + página de acompanhamento do cliente | App nativo |
| Notificação por WhatsApp/e-mail | Comissões de mecânicos |
| Registro de pagamento e dashboard básico | Integrações contábeis |

---

## 7. Requisitos não funcionais

- **Usabilidade no pátio:** telas do mecânico e do check-list pensadas para celular, com pouca digitação
- **Desempenho:** telas carregando em < 2 s em 4G; fotos comprimidas antes do upload
- **Segurança:** HTTPS, senhas com hash, RLS por oficina, links públicos com token aleatório e expiração
- **LGPD:** consentimento para envio de mensagens, política de privacidade, possibilidade de exclusão/exportação de dados do cliente
- **Auditoria:** registro de quem alterou orçamento, status e valores
- **Backup:** diário automático do banco e das fotos
- **Validade jurídica:** check-list e aprovação com data/hora, IP e assinatura, guardados como PDF imutável

---

## 8. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Equipe da oficina não adota o sistema (volta para o papel) | Envolver usuários desde o protótipo; check-list rápido (< 5 min); treinamento no piloto |
| Internet ruim no pátio | Compressão de imagens; fila de upload; modo offline no pós-MVP |
| Custo da API do WhatsApp | Começar com link "clique para enviar" (wa.me) e migrar para API oficial depois |
| Escopo crescer demais | Backlog priorizado; tudo fora da tabela do MVP vai para a Fase 6 |
| Complexidade fiscal (NF) | Usar provedor terceiro de emissão em vez de integrar direto com a prefeitura/SEFAZ |

---

## 9. Métricas de sucesso do piloto

- 100% dos veículos que entram passam pelo check-list no sistema
- Tempo médio do check-list ≤ 5 minutos
- ≥ 70% dos orçamentos aprovados pelo link (sem ligação telefônica)
- Redução de ligações de clientes perguntando "meu carro está pronto?"
- Satisfação da equipe (pesquisa rápida após 30 dias)

---

## 10. Estimativa de custos de infraestrutura (fase inicial)

| Item | Custo mensal aproximado |
|---|---|
| Vercel (Hobby → Pro) | US$ 0 – 20 |
| Supabase (Free → Pro) | US$ 0 – 25 |
| Domínio | ~R$ 40/ano |
| WhatsApp (provedor) | R$ 0 (links wa.me) a ~R$ 100–200 (API) |
| E-mail transacional | US$ 0 (plano gratuito) |

---

## 11. Próximos passos imediatos

1. **Decidir as questões em aberto** (abaixo)
2. Agendar as entrevistas com oficinas e coletar o check-list em papel atual
3. Montar o protótipo das 4 telas principais
4. Criar o projeto (Next.js + Supabase) e o modelo de dados da Fase 1

### Questões em aberto
- O sistema é para **uma oficina específica** ou será vendido para **várias oficinas** (SaaS)?
- Tipo de oficina: mecânica geral, funilaria/pintura, elétrica, motos, caminhões? (muda o check-list)
- Precisa emitir nota fiscal já no MVP?
- Quantos usuários simultâneos e quantos carros/mês, em média?
- Existe algum sistema atual cujos dados precisam ser migrados?
- Prazo e orçamento disponíveis para o desenvolvimento?

### Para tratar depois
- **Leitura com IA (Vercel AI Gateway):** hoje a leitura de placa e de km roda no próprio
  celular (gratuita, boa para placa, limitada em painéis com reflexo ou mostradores
  digitais). Uma IA na nuvem pelo Vercel AI Gateway leria com mais precisão o painel inteiro
  (km, combustível, luzes de alerta), com custo por uso (estimativa inicial: menos de
  R$ 0,05 por foto). Decidir se vale ativar, com limite de gasto mensal.
