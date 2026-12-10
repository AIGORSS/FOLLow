# Plano de adequação por etapas

> Frente 01 — Desenvolvimento do Sistema · 09/12/2026
> Base: [Diagnóstico](DIAGNOSTICO.md). Regra: cada etapa é um PR pequeno, com migração **aditiva**, testes (Vitest + RLS + E2E) e sem quebrar o que funciona.

## Etapa 1 — Fechamento correto da OS (P0) ✅ implementada

Objetivo: cumprir o §7.8–7.10 e a regra de encerramento do §7.10.

1. **Revisão final obrigatória.** `pronto` exige um check-list de saída finalizado com resultado "aprovado". Se houver pendência, ela é registrada e o carro não avança, a menos que haja uma exceção com justificativa do gestor.
2. **Status financeiro separado** (calculado e gravado): em aberto, parcial, quitado ou crédito autorizado. Aparece no atendimento, no pátio e no financeiro.
3. **Checkout + encerramento.** Novo status `encerrado`. `entregue` continua significando "veículo saiu". A OS só passa a `encerrado` quando:
   - os serviços autorizados estão concluídos;
   - a revisão final foi aprovada;
   - a entrega foi registrada;
   - o financeiro está quitado ou há crédito autorizado.

   O encerramento é automático quando tudo isso fecha.
4. **Exceções** (tabela única): crédito/faturamento, entrega com pendência. Exigem papel admin/gestor e justificativa, e entram na linha do tempo.
5. Telas: aba Entrega vira **Entrega e checkout**, e o pátio ganha uma coluna/filtro "Entregue com saldo".

Critério de pronto: o E2E cobre pronto → entrega → pagamento parcial → saldo → quitação → encerrada.

**Como ficou:** "Encerrada" virou o marco `encerrado_em` em vez de um status novo (decisão T-11), para não mexer em pátio, avisos, garantia, estoque e indicadores, que usam `entregue`. A entrega agora também é bloqueada por tarefas abertas, salvo exceção. Os testes de banco cobrem cada regra. O E2E foi atualizado para passar pela exceção do administrador e conferir "OS encerrada".

## Etapa 2 — Só executa o que foi autorizado (P0) ✅ implementada

1. A **tarefa avulsa** deixa de aceitar o tipo serviço cobrável e passa a ser "tarefa interna". O botão "Serviço adicional" abre um orçamento complementar.
2. O mecânico vê, na OS, as seções **Autorizado** / **Aguardando aprovação** / **Recusado — não executar**.
3. O mecânico pode **sugerir serviço adicional** (descrição, prioridade, justificativa, foto). A sugestão vira item do orçamento complementar em rascunho, e a OS ganha a flag "adicional pendente de aprovação".
4. A decisão do cliente por item passa a ter três valores: aprovado, recusado ou **lembrar depois**. "Lembrar depois" alimenta o pós-venda e o histórico do veículo.

**Como ficou:** a sugestão é uma tabela própria (`sugestoes_servico`) e o balcão decide: "Incluir no orçamento" (vai para o rascunho atual ou cria um, com preço a definir) ou "Descartar" com motivo; os dois ficam na linha do tempo. O mecânico vê "Aguardando aprovação — não executar ainda" e "Recusado — não executar" na aba Serviço e no Minhas OS; o que está aprovado já são as tarefas da OS. A tarefa avulsa virou "tarefa interna (sem cobrança)". A foto da sugestão fica pelo botão Foto que já existe. D-08 decidida: sem serviço aprovado, devolve sem cobrança e sem revisão final (T-15). O item 4 ("lembrar depois") ficou para a Etapa 3, junto do diagnóstico estruturado (T-16).

## Etapa 3 — Diagnóstico técnico estruturado (P0) ✅ implementada

1. **Catálogo hierárquico**: grupos → subgrupos → serviços, configurável por oficina, com carga padrão (Suspensão: amortecedores, bieletas, buchas, bandejas, terminais, braços axiais; Freios; Elétrica; Motor; Transmissão; Ar-condicionado; Direção). Os serviços atuais ficam em "Sem grupo".
2. **Diagnóstico** por atendimento: sintoma (vem do relato), achados por item (grupo/subgrupo, peça e quantidade, mão de obra, prioridade **com justificativa**, fotos), responsável e data/hora.
3. "Enviar para orçamento": os achados viram itens do orçamento em rascunho. O consultor só precifica: marca, fornecedor, preço e desconto.
4. O cliente vê, em `/o`, o achado com a justificativa e a foto.

**Como ficou:** o catálogo de serviços ganhou grupo e subgrupo (Ajustes → Serviços agrupa a lista e tem "Adicionar serviços padrão": 28 serviços sem preço, sem mexer nos existentes). Enquanto não há orçamento aprovado, a aba Serviço mostra o bloco **Diagnóstico** (sintoma relatado) e o botão "+ Achado do diagnóstico": grupo/subgrupo, serviço do catálogo, descrição, quantidade, tipo, prioridade, justificativa (obrigatória, exceto "pode esperar") e foto pela câmera. Quem registrou e quando ficam no achado e na linha do tempo. No Orçamento, "Enviar todos para o orçamento" leva os achados ao rascunho (urgentes primeiro, preço do catálogo) e abre o editor; o próximo passo do balcão vira "Orçar os achados do diagnóstico". Cada item do orçamento tem "Por que é necessário (o cliente vê)" e a foto. No link `/o`, o cliente vê o porquê e a foto e, para o que não aprovar, escolhe "lembrar depois" (o balcão faz o mesmo na resposta por telefone). Esses itens viram o contato "Lembrar serviço pendente" no pós-venda, de 7 a 180 dias após a entrega (T-16 a T-19). Peça com marca/fornecedor por item continua no editor atual (a escolha de alternativas fica para a Etapa 7).

## Etapa 4 — Confirmações e entrega (P1) ✅ implementada

1. Check-list sem cliente: estado explícito "enviado, aguardando confirmação" e registro de quem conferiu na oficina. Se isso bloqueia ou só alerta depende da decisão D-06.
2. **Confirmação digital de recebimento** (link no WhatsApp, como a assinatura remota) e registro de **representante** (nome + documento).
3. Novos tipos de avaria: trinca e observação. **Região nomeada** automaticamente a partir do ponto no desenho (já sugerido na revisão dos check-lists).

**Como ficou:** D-06 = só alerta. Ao enviar o check-list pelo link, ele fica "aguardando confirmação do cliente" com quem conferiu e quando; o atendimento, o Minhas OS (para o mecânico fotografar avarias antes de mexer) e o Painel (enviado há mais de 1 dia) alertam, sem travar nada. D-09 = os dois: no link de acompanhamento o cliente autoriza outra pessoa (nome + documento) ou cancela; na entrega o balcão escolhe "O próprio cliente" ou "Outra pessoa" e digita o documento apresentado, que precisa bater com o autorizado. Depois da entrega, o cliente confirma o recebimento no mesmo link (nome, data/hora, IP e aparelho); a aba Entrega mostra "aguardando" e um botão para pedir a confirmação pelo WhatsApp. Avarias ganharam "Trinca" e "Observação", e cada uma mostra a região do carro calculada pelo ponto marcado (T-20 a T-23).

## Etapa 5 — Segurança e auditoria (P1)

1. **Auditoria genérica** por gatilho: pagamentos, orçamentos, cadastros, perfis e exceções (antes/depois, usuário, data).
2. ✅ **Expiração e revogação** dos links públicos, com botão "Trocar link". Falta o log de acesso aos links.
3. ✅ LGPD: aviso e política no link do cliente, exportação e anonimização do cliente, consentimento para promoções, retenção de mídia e expiração/troca dos links, com prazos configuráveis ([LGPD.md](LGPD.md)). Falta a revisão do advogado.
4. Papel **gestor** separado do admin, se a decisão D-15 confirmar.

## Etapa 6 — Inteligência operacional (P2)

Tempos por etapa (a partir de `eventos_atendimento`), espera de aprovação e de peças, permanência total, ocupação de box, orçado × aprovado, retrabalho. Depois disso: estimativa de duração e sugestão de horário na agenda (§11.1), sempre como previsão.

## Etapa 7 — Experiência do cliente e marca (P2)

Portal "meus veículos" por link seguro, alternativas de marca/preço no orçamento e, após a decisão D-16, a renomeação para AutoSyn (nome, paleta, ícone do PWA, textos e e-mails).

## Em paralelo (já combinado antes)

As melhorias de usabilidade do check-list (Tudo OK, etapas com barra de progresso, avarias rápidas, resumo antes da assinatura, ajustes no link `/c`) podem entrar entre as etapas 1 e 2. Elas não dependem das decisões pendentes.

## Próxima tarefa técnica recomendada

**Etapa 5:** segurança e auditoria (auditoria por gatilho, expiração e revogação dos links públicos, LGPD). Antes de começar, decidir D-15 (papel "gestor" separado do admin?) e confirmar com o jurídico o texto de LGPD e a retenção de mídia.
