# FOLLow

Sistema web (PWA) de gerenciamento de oficina mecânica: check-list de entrada, cotação de serviços, ordens de serviço e acompanhamento do veículo.

- [Plano de ação](docs/PLANO_DE_ACAO.md)
- [AutoSyn: documento mestre, diagnóstico e plano de adequação](docs/autosyn/README.md)

## Status

**Fase 1 — Fundação** ✅ login e cadastro, criação de oficina, convites de equipe com papéis (administrador, atendente, mecânico), clientes, veículos com busca por placa e isolamento de dados por oficina (Row Level Security).

**Fase 2 — Check-list de entrada** ✅ atendimentos numerados por oficina, check-list no celular (itens OK/avaria/ausente, km, combustível), mapa de avarias na silhueta do carro, fotos comprimidas no aparelho, assinatura do cliente na tela, salvamento automático, link público para o cliente (WhatsApp) com opção de imprimir/salvar em PDF, modelos de check-list configuráveis e dados da oficina.

**Fase 3 — Orçamento e aprovação** ✅ catálogos de serviços, peças e fornecedores, orçamento com mão de obra e peças (margem automática, desconto, prioridade urgente/recomendado/pode esperar), cotação com vários fornecedores e pedido pelo WhatsApp, salvamento automático, link de aprovação para o cliente com aprovação total, parcial ou recusa (registra nome, data/hora e IP), resposta por telefone, versões e orçamento complementar, impressão/PDF.

**Fase 4 — Ordem de serviço e acompanhamento** ✅ OS gerada automaticamente na aprovação (uma tarefa por serviço e por peça a receber), mecânico responsável, box e previsão de entrega, cronômetro por tarefa, tela "Minhas OS" para o mecânico no celular, pátio em Kanban com arrastar e soltar e atualização em tempo real, linha do tempo com comentários e fotos do serviço, página de acompanhamento para o cliente (`/a/<token>`), check-list de saída, pagamentos (dinheiro, PIX, cartão com parcelas, boleto), registro de entrega com garantia e OS para impressão.

**Fase 5 — Notificações, indicadores e testes** ✅ avisos ao cliente nas mudanças de status (WhatsApp com 1 clique e e-mail automático opcional), status que geram aviso configuráveis em Ajustes, painel de indicadores (faturamento, ticket médio, aprovação de orçamentos, entregas no prazo, margem em peças, serviços mais vendidos, produtividade da equipe) e teste ponta a ponta do fluxo completo com Playwright.

Próximo: **piloto em uma oficina real** — veja o [guia do piloto](docs/PILOTO.md).

## Tecnologia

Next.js 16 (App Router, Server Actions) · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage) · Zod · Vitest · Playwright

## Como rodar

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Aplique as migrações de `supabase/migrations/` em ordem
   (SQL Editor do Supabase, ou `supabase db push` com a CLI). Elas criam também o
   bucket privado `checklists` no Storage.
3. Em **Authentication → URL Configuration**, defina o *Site URL* (ex.: `http://localhost:3000`)
   e adicione `http://localhost:3000/auth/confirm` às *Redirect URLs*.
4. Mantenha **Confirm email** ligado (Authentication → Providers → Email). Os convites
   de equipe dependem do e-mail confirmado.
5. Configure o ambiente e rode:

```bash
cp .env.example .env.local   # preencha URL e publishable key do projeto
npm install
npm run dev
```

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm test` | Testes unitários (validações de CPF, CNPJ, placa, formulários) |
| `npx playwright test` | Teste ponta a ponta do fluxo completo (veja abaixo) |
| `npm run test:db` | Sobe um Postgres temporário, aplica as migrações e testa as regras de acesso (RLS). Requer PostgreSQL instalado e usuário não-root |
| `npm run storage:limpar` | Lista os arquivos órfãos do Storage (de oficinas excluídas); com `-- --aplicar`, remove. Requer `SUPABASE_SECRET_KEY` |

## Estrutura

```
src/
  app/
    (auth)/        entrar, cadastro, ações de login
    (app)/         área logada: painel, atendimentos (check-list), clientes, veículos, ajustes, equipe
    c/[token]/     página pública do check-list para o cliente (sem login)
    bem-vindo/     criar oficina ou aceitar convite
    auth/confirm/  retorno do link de confirmação de e-mail
  components/      componentes de interface
  lib/             Supabase, sessão, validações, esquemas
  proxy.ts         renova a sessão e protege as rotas
supabase/
  migrations/      esquema do banco + RLS
  tests/           testes de RLS em Postgres puro
```

## Permissões

| Ação | Admin | Atendente | Mecânico |
|---|:-:|:-:|:-:|
| Ver clientes e veículos | ✅ | ✅ | ✅ |
| Cadastrar/editar clientes e veículos | ✅ | ✅ | — |
| Abrir atendimento e fazer check-list | ✅ | ✅ | — (só visualiza) |
| Montar, enviar e registrar resposta de orçamentos | ✅ | ✅ | — (só visualiza) |
| Iniciar, pausar e concluir tarefas da OS | ✅ | ✅ | ✅ |
| Mudar status (aguardando peças ↔ em execução ↔ controle de qualidade) | ✅ | ✅ | ✅ |
| Mudar para qualquer status, atribuir responsável, tarefas avulsas | ✅ | ✅ | — |
| Comentários e fotos do serviço | ✅ | ✅ | ✅ |
| Enviar ou descartar avisos ao cliente pelo WhatsApp | ✅ | ✅ | — |
| Ver indicadores | ✅ | ✅ | — |
| Pagamentos, check-list de saída e entrega | ✅ | ✅ | — |
| Cancelar atendimento com orçamento | ✅ | — | — |
| Editar catálogos (serviços, peças, fornecedores) | ✅ | ✅ | — |
| Editar modelos de check-list e dados da oficina | ✅ | — | — |
| Convidar e gerenciar equipe | ✅ | — | — |

## Check-list de entrada

- **Fotos guiadas:** frente, traseira, laterais e painel são obrigatórias para finalizar o
  check-list de entrada (interior e porta-malas são opcionais). Toda foto recebe data, hora
  e placa gravadas na imagem.
- **Itens:** OK, Atenção, Problema ou Ausente. Em Atenção/Problema dá para fotografar e
  **adicionar ao orçamento** (entra no rascunho com preço zero, para a oficina precificar).
- **Avarias:** marcadas no desenho do carro (risco, amassado, quebrado, peça faltando), cada
  uma com as próprias fotos.
- **Pertences:** lista com foto do que ficou no carro; no check-list de saída vira uma
  conferência de devolução.
- **Ditado por voz** (pt-BR) nas observações, quando o navegador permite (Chrome/Android, Safari).
- **Assinatura pelo celular do cliente:** quando o cliente não está na oficina, o botão
  *Assinar pelo celular do cliente* gera um link (`/assinar/<token>`) para enviar pelo WhatsApp.
  O cliente confere tudo e assina no próprio celular; ficam registrados nome, data/hora, IP e
  aparelho. Se a oficina alterar o check-list depois que o cliente abriu o link, a assinatura é
  recusada e ele precisa conferir de novo.
- **Entrada × saída:** no check-list de saída, cada item mostra como estava na entrada e um
  resumo compara km rodado, combustível, itens que melhoraram ou pioraram, avarias novas e
  pertences não devolvidos. O resumo também aparece no atendimento depois das duas assinaturas.
- **Medições:** um item de modelo pode ter medida com limites, por exemplo
  `Pastilha dianteira [mm min 3 atenção 5]`. Ao digitar o valor, a situação é marcada sozinha
  (abaixo do mínimo = Problema; abaixo do limite de atenção = Atenção).
- **Modelos prontos** (freios, pneus, revisão, elétrica, funilaria) em Ajustes → Modelos, e
  **sugestão do modelo** pelo relato do cliente ao abrir o atendimento.
- **Histórico do veículo:** a ficha do veículo mostra a evolução das medições e os problemas
  de cada visita; no check-list de entrada dá para copiar as avarias da última visita como
  *pré-existentes*.
- **Funciona sem internet:** no pátio sem sinal dá para continuar preenchendo. O rascunho e as
  fotos/vídeo ficam guardados no aparelho (IndexedDB) e são enviados sozinhos quando a conexão
  volta. Um check-list já aberto uma vez no aparelho reabre mesmo sem sinal (service worker em
  `public/sw.js`, ativo só no build de produção). Finalizar e gerar o link de assinatura exigem
  internet. Ao sair da conta, as páginas guardadas são apagadas.
- **Vídeo da volta no carro** (opcional, até 1 minuto): gravado pela câmera do celular com
  qualidade reduzida (~10 MB por minuto, limite de 30 MB), aparece no link do cliente.
- **Leitura de placa e km pela foto**, feita no próprio aparelho (tesseract.js, sem custo e sem
  enviar a imagem para fora). Mostra os valores encontrados para a pessoa confirmar. Os arquivos
  do OCR (~15 MB) são copiados de `node_modules` para `public/ocr` em `npm run dev`/`build`
  (`scripts/copiar-ocr.mjs`) e só são baixados pelo celular quando alguém toca em "Ler".
- Depois de **assinado**, o check-list não pode mais ser alterado nem excluído (garantido no banco).
- Fotos e assinatura ficam em um bucket **privado**. O link enviado ao cliente (`/c/<token>`)
  mostra as imagens por meio de URLs assinadas válidas por 30 dias; depois disso, use
  **Renovar link** na tela do atendimento.
- Para o link público funcionar para clientes, o site precisa estar acessível sem login
  (domínio de produção; as prévias da Vercel ficam protegidas pela Vercel Authentication).
  Opcionalmente defina `NEXT_PUBLIC_SITE_URL` com o domínio final.

## Orçamento e aprovação

- Cada atendimento pode ter várias **versões** de orçamento. Só uma pode estar aberta (rascunho ou enviada) por vez.
- Depois de **enviado**, o orçamento fica travado no banco. Para mudar, use **Nova versão**: a anterior vira "substituída".
- Se já houver um orçamento aprovado, o próximo é marcado como **complementar** (serviço extra descoberto durante o reparo).
- Nas peças, escolher uma **cotação** preenche custo, fornecedor, prazo e o preço com a margem padrão (Ajustes → Oficina).
  O custo e a margem nunca aparecem para o cliente.
- O cliente abre `/o/<token>`, desmarca o que não quer fazer e aprova; o total aprovado desconta o desconto de forma proporcional.
  A resposta só pode ser gravada pelas funções do banco, que registram nome, data/hora, IP e navegador.
- A aprovação muda o status do atendimento: **aguardando peças** se houver peça aprovada, senão **em execução**.

## Ordem de serviço, pátio e entrega

- Ao aprovar o orçamento, cada serviço vira uma **tarefa** e cada peça vira um item **a receber**.
  O status anda sozinho: peças recebidas → **em execução**; todas as tarefas concluídas → **controle de qualidade**;
  reabrir uma tarefa volta para **em execução**.
- O cronômetro é por mecânico: cada um só tem uma tarefa rodando por vez; iniciar outra pausa a anterior.
  O tempo trabalhado só é gravado pelas funções do banco.
- **Pátio** (`/patio`): quadro com uma coluna por status. Arraste o cartão ou use "Mover ⋯" no próprio cartão.
  No computador, o modo **Compacto** mostra as 7 etapas lado a lado sem rolar (a escolha fica salva no aparelho).
  Atualiza sozinho via Supabase Realtime quando alguém muda um carro ou uma tarefa.
- **Linha do tempo**: mudanças de status são registradas automaticamente. Comentários e fotos são
  **internos** por padrão; marque "Mostrar para o cliente" para aparecerem na página de acompanhamento.
- **Acompanhamento** (`/a/<token>`): o cliente vê a etapa atual, a previsão, os serviços aprovados
  e o histórico público, sem login. A página se atualiza a cada minuto.
- **Só executa o que foi autorizado**: a aba Serviço e o Minhas OS mostram o que está aguardando o cliente e o que ele
  recusou ("não executar"). Quem encontra outro problema usa **+ Serviço adicional** (descrição, prioridade, motivo); o
  balcão inclui a sugestão no orçamento (complementar, se já houver aprovado) ou a descarta com motivo. Tarefa criada
  direto na OS é **interna** (sem cobrança).
- **Diagnóstico estruturado**: enquanto não há orçamento aprovado, a aba Serviço tem **+ Achado do diagnóstico**
  (grupo/subgrupo, serviço do catálogo, quantidade, prioridade, **por que precisa** e foto pela câmera). No Orçamento,
  **Enviar todos para o orçamento** leva os achados ao rascunho (urgentes primeiro, preço do catálogo): o balcão só
  precifica. O cliente vê o porquê e a foto no link e, para o que não aprovar, pode pedir para **lembrar depois**; o
  pós-venda mostra "Lembrar serviço pendente" de 7 a 180 dias após a entrega. Em Ajustes → Serviços, os serviços ficam
  por grupo e há uma carga padrão opcional (28 serviços, sem preço).
- **Confirmações e retirada**: o check-list enviado ao cliente fica "aguardando confirmação" (só alerta, não trava o
  serviço). No link de acompanhamento o cliente **autoriza outra pessoa** a retirar (nome + documento); na entrega o
  balcão confere o documento, que precisa bater com o autorizado. Depois da entrega, o cliente **confirma o recebimento**
  pelo mesmo link. Avarias têm os tipos trinca e observação, e a região do carro aparece sozinha pelo ponto marcado.
- **Cartão do veículo**: logo da marca, ano, modelo, motorização, combustível, cor, placa e foto. A foto é a "Frente" do
  check-list de entrada; sem ela, uma foto ilustrativa do modelo vinda da Wikipédia/Wikimedia Commons (só imagens
  livres, com autor e licença, buscada pelo navegador e guardada uma vez para todas as oficinas); sem nenhuma, um
  desenho na cor do carro. No cadastro, marca → modelo → versão: as marcas (com logo) e os modelos mais comuns da
  frota brasileira aparecem na hora, sem internet (`src/lib/frota-brasil.ts`, lista inicial a refinar); a tabela FIPE
  completa entra como complemento: a Motorização lista os motores do modelo (ex.: Onix 1.0, 1.0 Turbo, 1.4) e
  filtra as versões; ao escolher a versão, preenche motorização, combustível e anos. A busca aceita a
  descrição do carro ("civic 2018", "honda 2.0", "compass preto"). Os logos são marcas dos fabricantes, usados só para
  identificar o veículo.
- **Revisão final**: para ir a "Pronto para retirada" é preciso o check-list de saída assinado (pode ser desligado em
  Ajustes → Oficina). Se nenhum serviço foi aprovado, o carro é devolvido sem cobrança e sem revisão. Sem ele, só o administrador libera, com motivo registrado na linha do tempo.
- **Entrega**: só a partir de "Pronto para retirada", sem check-list de saída em rascunho e sem tarefa aberta (ou com
  liberação do administrador). Grava quem retirou e calcula a garantia (padrão 90 dias, em Ajustes → Oficina).
  Depois de entregue, o status fica travado.
- **Situação financeira e encerramento**: cada atendimento mostra Em aberto, Pago em parte, Quitado, Sem valor ou
  Crédito autorizado. A OS fica **encerrada** sozinha quando o carro foi entregue e o pagamento está regularizado
  (quitado, sem valor, ou crédito/faturamento autorizado pelo administrador). Entregue com saldo aparece como
  "Saldo em aberto" até ser quitado. Pagamento de carro já entregue só o administrador exclui (e a OS reabre se faltar dinheiro).

## Painel

- A ordem segue a urgência: primeiro **Agora**, ao lado da agenda do dia e dos avisos para clientes;
  depois os números; por último meta e recebimentos.
- **Agora** (administrador e atendente): contas vencendo, estoque abaixo do mínimo, lembretes de horário e
  pós-venda no topo; depois carros atrasados, orçamentos enviados há mais de 1 dia sem resposta, carros prontos
  há mais de 1 dia, peças a receber e carros em serviço sem mecânico. Cada item tem atalhos: chamar o cliente no
  WhatsApp com a mensagem pronta, marcar a peça como recebida ou abrir o atendimento.
- Os números (no pátio, aguardando aprovação, em serviço, prontos, atrasados) abrem, ali mesmo,
  a lista dos carros daquele grupo. "Pátio por etapa" (recolhido; toque para mostrar) faz o mesmo para cada etapa.
- **Recebido nos últimos 7 dias**: total da semana e valor de cada dia ao tocar na coluna.
- **Meta do mês** (administrador): quanto já entrou no mês contra a meta de Ajustes → Oficina, quanto falta,
  o valor necessário por dia e se está no ritmo.
- **Configuração da oficina** (administrador, oficina nova): barra de progresso e atalhos só para o que falta
  (dados da oficina, logo, catálogo de serviços, equipe, modelo de check-list, meta e primeiro atendimento).
  Some quando tudo estiver feito (ou em "Esconder").
- Tudo se atualiza sozinho (Supabase Realtime) quando alguém da equipe muda um carro, orçamento, aviso ou pagamento.

## Cadastro de veículo pela placa

- **Sugestões da tabela FIPE (grátis, sempre ligado)**: ao digitar a marca, o campo Modelo passa a sugerir os
  modelos daquela marca, e o campo Ano os anos do modelo escolhido. Os campos continuam livres. O catálogo vem da
  API pública da FIPE (fipe.parallelum.com.br) pela rota `/api/fipe`, com cache de 1 dia no servidor.
- **Botão "Buscar dados" (pago, opcional)**: preenche marca, modelo, ano e cor pela placa usando o serviço
  [Consulta de Placa](https://consultadeplaca.net) (cobrado por consulta). O botão só aparece quando
  `CONSULTA_PLACA_API_KEY` está configurada no servidor.
  - Cada placa consultada fica guardada para a oficina (tabela `consultas_placa`): buscar a mesma placa de novo
    não gera cobrança. Placa não encontrada é tentada de novo só depois de 30 dias.
  - Limite de consultas pagas por oficina por dia: `CONSULTA_PLACA_LIMITE_DIA` (padrão 50).
  - Se a placa tiver registro de roubo ou furto, aparece um alerta.
  - Só administrador e atendente podem buscar.

## Avisos ao cliente

- Cada mudança de status marcada em **Ajustes → Oficina → Avisos ao cliente** gera um aviso
  (padrão: serviço iniciado, pronto para retirada e entrega). O aviso nasce no banco, por gatilho,
  e uma nova mudança de status descarta o aviso anterior que ainda não foi enviado.
- **WhatsApp**: os avisos pendentes aparecem no painel ("Avisar clientes", uma linha por carro com o botão "Enviar"; "Ver mensagem" e "Não avisar" ficam no ⋯) e na tela do atendimento. A etapa do atendimento muda pelo botão "Mudar etapa" no cabeçalho.
  **Enviar pelo WhatsApp** abre a conversa com a mensagem pronta (etapa, veículo, link de acompanhamento)
  e marca o aviso como enviado. **Não avisar** descarta.
- **E-mail** (opcional): defina `RESEND_API_KEY` e `EMAIL_REMETENTE` (domínio verificado no
  [Resend](https://resend.com)) e ligue a opção em Ajustes. O envio acontece em segundo plano logo depois
  da mudança de status (e também quando alguém abre o app), sem atrasar a tela. Cada aviso é reservado
  antes do envio para não duplicar; depois de 3 tentativas sem sucesso ele fica como "falhou" no histórico.
- O histórico de avisos de cada atendimento aparece logo abaixo do status.
- **Notificações no celular e no computador** (Web Push): cada pessoa ativa no sino do app ("Avisos neste
  aparelho"). Funciona no navegador e no **app instalado** (Android, Windows, Mac); no **iPhone só no app
  instalado** pela opção "Adicionar à Tela de Início" (iOS 16.4+). Avisos: cliente aprovou/recusou o orçamento,
  pedido de horário pela internet, cliente confirmou/cancelou o horário, carro novo ou liberado para o mecânico,
  recados na OS (mecânico ↔ balcão), oficina nova pediu acesso (plataforma) e acesso liberado (dono).
  Gatilhos no banco põem cada aviso na fila `push_fila` só para quem tem aparelho inscrito (quem fez a ação não
  recebe); o servidor entrega em segundo plano com `web-push`. Precisa de `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`
  (geradas no navegador em /plataforma) e `SUPABASE_SECRET_KEY`. As tabelas não são acessíveis pela API pública:
  só funções do próprio usuário (`registrar_push`, `remover_push`) e o servidor com a chave secreta.
- **Licenças e planos** (painel do dono da plataforma em `/plataforma`): planos com limites de usuários,
  atendimentos/mês, espaço e módulos; validade por oficina, pagamentos manuais, teste grátis, aviso de
  vencimento, carência, modo só consulta e bloqueio. O banco garante as regras (gatilho `a_licenca_gravacao`
  em todas as tabelas da oficina, limites e módulos por gatilho, `oficina_atual()` vazia quando bloqueada);
  o app esconde do menu os módulos fora do plano e mostra a faixa de vencimento. Detalhes em
  `docs/autosyn/01-desenvolvimento/PUBLICACAO.md` (seção 5.1).
- **Gestão da plataforma**: preço especial, desconto e cupons, ciclos trimestral/semestral/anual, lista de
  cobrança com Pix, relatório financeiro (MRR, inadimplência, previsão, CSV), recibo da assinatura, saúde e
  funil de uso (`acessos_diarios`), **modo suporte** só consulta (`suporte_sessoes` + gatilho `a_suporte_leitura`
  em todas as tabelas; `oficina_atual()` aponta para a oficina em suporte), avisos para as oficinas, auditoria
  (`plataforma_auditoria`), administradores pela tela, exportar/encerrar oficina (LGPD), página pública
  `/planos` e indicação com mês grátis.

## Indicadores

`/relatorios` (administrador e atendente) mostra, para 7 dias, 30 dias, este mês, o mês passado ou 90 dias:
faturamento (pelos recebimentos), ticket médio e tempo médio na oficina dos veículos entregues,
aprovação de orçamentos (quantidade e valor), entregas no prazo, margem em peças, recebimentos por dia,
serviços mais vendidos, formas de pagamento e horas apontadas por pessoa. Os dias seguem o horário de Brasília.
Na produtividade, **Voltaram em 30 dias** conta os carros entregues por cada pessoa que abriram novo atendimento
em até 30 dias — um sinal para conferir possíveis retrabalhos.

## Agenda

- **Agenda** (`/agenda`): a semana em faixa de dias com a quantidade de carros por dia, e a lista do dia escolhido. Mecânicos veem a agenda; balcão e administração marcam e alteram.
- **Novo agendamento:** a placa puxa cliente e veículo já cadastrados. Para cliente novo, bastam nome, telefone e descrição do carro; o cadastro completo é feito quando o carro chega.
- **Confirmação e lembrete pelo WhatsApp:** cada horário tem um link (`/ag/…`) em que o cliente confirma ou desmarca. "Pedir confirmação" envia esse link; na véspera, o botão vira "Lembrar no WhatsApp". O Painel mostra quantos clientes falta lembrar.
- **Chegou → abrir atendimento:** abre o novo atendimento já com placa, cliente e serviço preenchidos e liga o agendamento ao atendimento.
- O cartão é destacado quando dois carros do mesmo mecânico ficam com horários sobrepostos. Também dá para marcar falta, cancelar ou remarcar.

## Estoque

- **Estoque** (`/estoque`): saldo de cada peça ativa do catálogo, valor em estoque pelo custo e filtro "Abaixo do mínimo" (o mínimo é definido no cadastro da peça). Mecânicos consultam; balcão e administração lançam.
- **Movimentos** (`/estoque/<peça>`): entrada (com custo, que atualiza o custo da peça, e fornecedor), saída fora de OS e contagem — informa-se o que há na prateleira e o sistema calcula a diferença. Movimentos não se editam nem se apagam: o histórico mostra cada um com o saldo depois dele.
- **Automático na OS:** "Recebi" no Painel dá entrada da peça comprada para a OS; na entrega do veículo, as peças da OS ligadas ao catálogo dão baixa. Peça comprada para o carro entra e sai; peça tirada da prateleira só sai.
- **Pedido ao fornecedor** (`/estoque/pedido`): lista o que está abaixo do mínimo com a quantidade sugerida (até o dobro do mínimo), e monta a mensagem para o WhatsApp do fornecedor.
- O Painel avisa quantas peças estão abaixo do mínimo.

## Pós-venda

- **Pós-venda** (`/pos-venda`): a lista de quem chamar no WhatsApp, com a mensagem pronta. Cada contato sai da lista quando é enviado ou dispensado.
  - **Pedir avaliação:** carros entregues nos últimos 30 dias. O cliente dá uma nota de 0 a 10 (e um comentário) no próprio link de acompanhamento (`/a/…#avaliacao`), uma vez só e até 60 dias depois da entrega.
  - **Lembrar revisão:** a próxima revisão é calculada na entrega, por data (meses) e por km (km do check-list + intervalo), conforme Ajustes → Oficina. O lembrete aparece 15 dias antes, e some se o carro voltar à oficina.
  - **Garantia vencendo:** garantias que acabam nos próximos 7 dias, para perguntar se está tudo certo.
- **Avaliações:** NPS, nota média e comentários dos últimos 90 dias.
- O Painel resume quantos contatos de pós-venda há para fazer.

## Financeiro

- **Financeiro** (`/financeiro`, admin e atendente), por período (7/30/90 dias, este mês, mês passado):
  - **Caixa:** entradas (pagamentos recebidos nas OS), saídas (despesas pagas) e resultado. O fluxo dia a dia mostra o saldo acumulado, as entradas por forma de pagamento e as saídas por categoria.
  - **Contas a pagar:** despesas da oficina (aluguel, fornecedor, salário, imposto…), com vencimento e, para contas fixas, repetição mensal. Vencidas aparecem em vermelho; **Pagar** registra a data e a forma.
  - **A receber:** atendimentos com orçamento aprovado ainda não quitado, inclusive carros já entregues.
  - **Comissões** (só admin): % de cada mecânico (definido em **Equipe**) sobre a mão de obra aprovada dos serviços que ele fez, nos carros entregues no período. O mecânico não consegue alterar a própria comissão.
- **Recibo** (`/recibo/<atendimento>`): para imprimir ou salvar em PDF, com o valor por extenso. Há um link **Recibo** em cada pagamento da aba Entrega.
- O Painel avisa as contas vencidas ou que vencem hoje.

## Interface

- **Celular primeiro:** menu inferior por perfil. O balcão vê Painel, Pátio, **+ Novo**, Atendimentos e Mais; o mecânico vê Minhas OS, Pátio e Buscar. Em "Mais" ficam o usuário, a oficina, os demais atalhos e o botão Sair.
- **Busca rápida (Ctrl+K, ⌘K ou `/`)** de qualquer tela, ou pela lupa do topo no celular: placa (mesmo parcial), cliente, telefone ou nº do atendimento, já com a ação mais provável (abrir a OS em andamento, ver o cliente, abrir atendimento para placa nova), além de atalhos por perfil ("Novo atendimento", "Marcar horário", "Estoque"…). `/buscar` continua com a busca completa.
- **Sino de avisos** (últimos 7 dias): respostas de orçamento, pedidos de peça, anotações e comentários da equipe, check-lists assinados pelo link e horários confirmados pelo cliente. O mecânico recebe o que é dos carros dele (comentários e carro liberado para o serviço). O que a própria pessoa fez não vira aviso.
- **Etapa com cor e ícone** iguais em todas as telas (listas, pátio, Minhas OS, atendimento), legível também para quem não distingue cores. No **Pátio**, cada cartão mostra há quanto tempo está na etapa e destaca o carro **parado** além do limite (ex.: recebido há mais de 2 h, aguardando aprovação há mais de 1 dia).
- **Atendimento em abas** (Resumo, Orçamento, Serviço, Entrega, Histórico), com o cartão **Próximo passo** indicando o que fazer agora. Ícones de WhatsApp e ligação aparecem nas listas e no cabeçalho.
- **Novo atendimento pela placa:** se o carro já existir, cliente e veículo são puxados automaticamente; se for novo, o cadastro do cliente e do veículo é feito na mesma tela.
- **Mecânico:** entra direto em Minhas OS, com botões grandes, cronômetro ao vivo da tarefa em andamento, **📷 Foto** (abre a câmera), **🔩 Peça** e **📝 Anotar** (frases prontas ou ditado pelo teclado; só a equipe vê). O pedido vira uma peça a receber no painel do balcão e um comentário interno; anotações e pedidos chegam no sino do balcão.
- **Indicadores** comparados com o período anterior (↑/↓), com atalho para a lista.
- **"O que é isso?"** no orçamento do cliente: a explicação em linguagem simples cadastrada no catálogo de serviços (Ajustes → Serviços).
- **Páginas do cliente** com o logo e a cor da oficina (Ajustes → Oficina → Identidade), resumo do orçamento ("fazer agora" / "pode esperar"), botão de aprovar fixo no rodapé, etapas visuais do serviço e o botão **Falar com a oficina** no WhatsApp.
- **Aparência** (menu do usuário): automático (segue o aparelho), claro ou escuro, e **texto maior**. Fica guardado no aparelho e a página já abre no tema certo; avisos rápidos de confirmação, telas de carregamento e **instalação como app** (PWA: no celular, use "Adicionar à tela inicial").

## Testes ponta a ponta

O teste em `e2e/` percorre o fluxo inteiro no navegador: cadastro de cliente e veículo, check-list com foto e
assinatura, orçamento aprovado pelo link público, OS no celular do mecânico, pátio, avisos, entrega,
pagamento e indicadores. Ele cria uma oficina e duas contas descartáveis (`e2e.*@follow.test`) e apaga tudo no fim.

1. Adicione ao `.env.local` a chave de serviço do projeto (Supabase → Project Settings → API keys → *secret*):
   `SUPABASE_SERVICE_ROLE_KEY=...` — **nunca** a coloque em variáveis `NEXT_PUBLIC_` nem na Vercel.
   Use um projeto de testes, não o de produção.
2. Rode `npx playwright test`. O teste sobe o `npm run dev` sozinho, se ele não estiver rodando.

Variáveis opcionais: `E2E_BASE_URL` (testar outro endereço, ex.: uma prévia), `E2E_MANTER_DADOS=1`
(não apagar os dados no fim, para inspecionar) e `E2E_SEM_PREPARO=1` (não criar nem apagar nada; usa contas já existentes).

## Encerrar uma oficina (arquivos no Storage)

Excluir a linha em `public.oficinas` apaga em cascata todos os dados da oficina, mas **não** os arquivos
do bucket `checklists` (fotos e assinaturas em `<oficina_id>/<checklist_id>/…`, fotos do serviço em
`<oficina_id>/servico/<atendimento_id>/…`). O Supabase proíbe `delete from storage.objects` e, sem a
oficina, as políticas do bucket não deixam mais ninguém apagar esses arquivos com a chave pública.

Como fica:

- O app não tem tela para excluir oficina. Para encerrar uma, exclua a linha em `oficinas`
  (Table Editor ou SQL). Os arquivos viram **órfãos**: a primeira pasta não é o id de nenhuma oficina.
- **Limpeza diária**: o agendamento `limpeza-storage` da Vercel (`vercel.json`, 06:17 UTC) chama
  `GET /api/limpeza/storage`, que lista os órfãos pela função `storage_arquivos_orfaos()` (só `service_role`
  pode executar) e os remove pela API do Storage, em lotes de 1000. A rota exige
  `Authorization: Bearer $CRON_SECRET`; `?simular=1` só lista.
- **Na hora**: `npm run storage:limpar` mostra o que seria removido, e `npm run storage:limpar -- --aplicar` remove.
  Ou chame a rota com o segredo:
  `curl -H "Authorization: Bearer $CRON_SECRET" https://SEU-SITE/api/limpeza/storage`.

Configure na Vercel (Settings → Environment Variables, Production) `SUPABASE_SECRET_KEY` (chave **secreta**
do Supabase, nunca com prefixo `NEXT_PUBLIC_`) e `CRON_SECRET` (texto aleatório de 16+ caracteres).
Sem elas a rota responde 401/500 e nada é apagado. Na Vercel, o histórico das execuções fica em **Schedules**.

Os arquivos são apagados **depois** da linha da oficina, de propósito: se a exclusão da oficina falhar,
nenhuma foto de uma oficina ativa se perde. Se a remoção dos arquivos falhar, a próxima execução tenta de novo.
O teste de banco (`npm run test:db`, arquivo `supabase/tests/storage_test.sql`) confere que, ao excluir uma oficina, as fotos do check-list e do
serviço passam a ser listadas como órfãs e as de outras oficinas não. Os testes unitários
(`src/lib/limpeza-storage.test.ts`) cobrem a remoção em lotes, a simulação e as falhas.

## Como funciona o convite de equipe

1. O administrador convida um e-mail em **Equipe**, escolhendo o perfil.
2. A pessoa cria a conta em `/cadastro` com esse e-mail, deixando o nome da oficina em branco, e confirma o e-mail.
3. Ao entrar, ela vê o convite e aceita.

O envio automático do convite por e-mail fica para uma fase seguinte.
