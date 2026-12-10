# Registro de decisões e pendências

> Frente 03 — Planejamento Integrado · lista viva (doc. mestre §15)
> Regra de governança: necessidade comercial que muda o produto entra aqui e é priorizada na frente 01. Limitação técnica que afeta preço/posicionamento entra aqui e é avaliada na frente 02.

## Decisões já tomadas (estado do código)

| ID | Decisão | Onde |
|---|---|---|
| T-01 | Uma plataforma multiempresa (Supabase + RLS por oficina), quatro experiências por papel | `supabase/migrations/20261202000000_fundacao.sql` |
| T-02 | Cliente acessa **por link seguro, sem app e sem login** (alinhado ao §6.1) | `src/app/{c,o,a,assinar,ag}` |
| T-03 | Checklist visual em **2D** (silhueta com vistas), sem 3D no MVP | `src/components/checklist/mapa-carro.tsx` |
| T-04 | Regras críticas no banco (funções `security definer`, gatilhos), não só na tela | migrações |
| T-05 | WhatsApp por link `wa.me` (1 clique), sem API paga; e-mail opcional | `src/lib/notificacoes*.ts` |
| T-06 | Pagamento apenas **registrado**, sem gateway | `pagamentos` |
| T-07 | Prioridades urgente / recomendado / pode esperar = Alta / Média / Baixa do doc. | `prioridade_item` |
| T-08 | Orçamento enviado fica travado; mudança só por nova versão | `proteger_itens_orcamento` |
| T-09 | Check-list assinado não pode ser alterado nem excluído | `proteger_checklist_finalizado` |
| T-10 | Nome do produto continua **FOLLow** até a decisão D-16 | — |
| T-11 | "Encerrada" é um marco (`encerrado_em`), não um status novo: `entregue` continua sendo "o veículo saiu". A OS se encerra sozinha quando está entregue **e** o financeiro está quitado, sem valor ou com crédito autorizado; reabre se um pagamento for excluído | `20261218000000_fechamento_os.sql` |
| T-12 | Revisão final = check-list de saída **assinado**, obrigatória para "Pronto para retirada" (desligável em Ajustes → Oficina) | idem |
| T-13 | Exceções (pronto sem revisão, entrega com tarefa pendente, crédito/faturamento do saldo) só pelo **administrador**, com motivo de 10+ caracteres, uma por tipo, gravadas em `excecoes_atendimento` e na linha do tempo. **Provisório** até a decisão D-07 | idem |

| T-14 | Serviço fora do autorizado nunca vira tarefa direto: vira **sugestão** (`sugestoes_servico`), que o balcão inclui no orçamento (rascunho ou novo complementar, preço a definir) ou descarta com motivo. Não inclui com orçamento enviado aguardando o cliente. Tarefa criada direto na OS é "interna" (sem cobrança) | `20261219000000_autorizacao_execucao.sql` |
| T-15 | D-08 (a): sem nenhum orçamento aprovado, o carro volta **sem cobrança**: a revisão final não é exigida e a entrega encerra a OS ("encerrada sem execução de serviços") | idem |
| T-16 | "Lembrar depois" é uma marca por item (`orcamento_itens.lembrar_depois`) que só existe em item **não aprovado**: o cliente marca no link `/o` (vem marcado por padrão) ou o balcão marca ao registrar a resposta por telefone | `20261220000000_diagnostico_estruturado.sql` |
| T-17 | Grupo e subgrupo são **texto** no catálogo de serviços (não tabelas): a lista padrão (Suspensão, Freios, Direção, Motor…) fica no código e a oficina pode digitar outros. A carga padrão (28 serviços) é opcional, entra **sem preço** e não altera serviços que já existem | idem |
| T-18 | Achado do diagnóstico = sugestão de serviço com grupo/subgrupo, serviço do catálogo, quantidade e foto. Justificativa obrigatória, exceto "pode esperar"; o cliente vê a justificativa e a foto. "Enviar todos para o orçamento" leva os achados pendentes ao rascunho (urgentes primeiro, com o preço do catálogo); o balcão só precifica | idem |
| T-19 | Itens "lembrar depois" geram, no pós-venda, o contato **"Lembrar serviço pendente"** de 7 a 180 dias após a entrega, um por atendimento, e somem se o cliente voltou | idem |
| T-20 | D-06 (só alerta): check-list de entrada enviado ao cliente fica "aguardando confirmação" (`enviado_assinatura_em`), com quem conferiu na oficina (`conferido_por/em`, preenchidos pelo banco). Nada é bloqueado: alerta no atendimento, no Minhas OS e no Painel (enviado há mais de 1 dia) | `20261221000000_confirmacoes_entrega.sql` |
| T-21 | D-09 (os dois): representante só retira com **autorização do cliente pelo link** (nome + documento) **e** o documento conferido no balcão, que precisa bater com o autorizado. Tabela `retiradas`, escrita só pelas funções | idem |
| T-22 | Confirmação digital do recebimento pelo link de acompanhamento (nome, data/hora, IP, aparelho), até 30 dias após a entrega. Não bloqueia o encerramento da OS | idem |
| T-23 | Avarias: novos tipos **trinca** e **observação** (observação não conta como avaria na comparação entrada × saída). A região (ex.: "Porta dianteira esquerda") é calculada pelo ponto marcado, sem gravar nada novo, e vale também para check-lists antigos | código (`regiaoAvaria`) |
| T-24 | LGPD com padrões configuráveis por oficina (Ajustes → Privacidade): fotos/vídeos 12 meses após a entrega, links do cliente 90 dias, anonimização de inativos em 5 anos; registros do serviço 5 anos. Exportar e anonimizar cliente, consentimento separado para promoções, política pública por oficina. Detalhes em [LGPD.md](../01-desenvolvimento/LGPD.md) | `20261225000000_privacidade.sql` |
| T-25 | Link expirado = token trocado (não há checagem de data nas funções públicas): vale para atendimento, orçamentos e agendamento. "Trocar link" gera outro a qualquer momento | idem |
| T-26 | Fotos vencidas saem do Storage; as linhas ficam (a tela já ignora arquivo ausente) e o atendimento ganha `midia_removida_em`. A assinatura do check-list não é apagada | idem |
| T-27 | Oficina nova nasce "em análise"; o bloqueio é no banco (`oficina_atual()`/`papel_atual()` só respondem para oficina liberada). Quem libera está em `plataforma_admins` (e-mail confirmado); o aviso do pedido vai para `PLATAFORMA_EMAIL` | pedido do dono do produto, 10/12/2026 |
| T-28 | Nome visível do produto passa a ser **AutoSyn**; o endereço e os nomes internos (repositório, projeto Vercel/Supabase) continuam `fol-low`/FOLLow por enquanto | idem |
| T-29 | **Agenda online**: o cliente pede horário em `/agendar/<link-da-oficina>`; o pedido entra como "Pedido pela internet" e **só vale quando a oficina aceita**. O mesmo WhatsApp ou a mesma placa não pede outro horário num dia em que já tem marcação ou pedido (contando também as marcações do balcão). Limites: 3 pedidos em aberto por WhatsApp e 60 por oficina. Pedido não respondido até o horário é encerrado de madrugada | Pedido do dono da oficina, 10/12/2026 |

## Pendentes de definição

| ID | Questão (doc. §15) | Alternativas | Impacto |
|---|---|---|---|
| D-01 | Só link web/PWA ou também app nativo? | (a) manter link/PWA, que é a recomendação; (b) app depois da validação | Etapa 7 |
| D-02 | Checklist 2D, 3D ou ambos? | 2D já em uso (T-03); 3D fica como estudo futuro | — |
| D-03 | Campos obrigatórios do checklist | Hoje: km, 5 fotos (frente, traseira, laterais, painel), assinatura. Avaliar itens/combustível | Etapa 4 |
| D-06 | Quem confirma o checklist sem o cliente? Bloqueia o diagnóstico? | **Decidido: (a) só alerta** (T-20) | Etapa 4 ✅ |
| D-07 | Liberar veículo com pendência técnica / quem autoriza exceção | (a) só o gestor, com justificativa — **adotada provisoriamente (T-13)**; (b) proibido | Etapa 1 |
| D-08 | Fluxo e cobrança de diagnóstico sem orçamento aprovado | **Decidido: (a) encerrar sem cobrança** (T-15). A taxa de diagnóstico pode voltar a ser discutida depois | Etapa 2 ✅ |
| D-09 | Representante autorizado para retirar | **Decidido: os dois** — autorização do cliente pelo link + documento conferido (T-21) | Etapa 4 ✅ |
| D-10 | Gateway de pagamento? | Hoje só registro (T-06) | Comercial |
| D-11 | Integração fiscal (NF-e/NFS-e)? | Parceiro emissor (ex.: API de NFS-e) ou fora do escopo do MVP | Comercial/custo |
| D-12 | Estoque com reserva de peça por OS? | Estoque já existe sem reserva | Etapa 6 |
| D-13 | Cálculo de tempos: corrido, ativo, pausas, espera | Hoje: tempo ativo por tarefa (cronômetro) | Etapa 6 |
| D-14 | Notificações e canais | Hoje: WhatsApp 1 clique + e-mail. Opções: WhatsApp Business API, SMS, push | Custo |
| D-15 | Papel "gestor" separado do "admin"? | (a) admin = gestor, como hoje; (b) gestor sem acesso a configurações | Etapa 5 |
| D-16 | Nome AutoSyn: pesquisa INPI, domínio, redes; logotipo, paleta, slogan | Renomear só após aprovação | Etapa 7 / frente 02 |

## Histórico

- **09/12/2026** — Etapa 1 implementada (revisão final obrigatória, situação financeira, exceções e encerramento). Decisões T-11 a T-13.
- **09/12/2026** — Documento Mestre AutoSyn incorporado ao repositório (`docs/autosyn/`). Diagnóstico e plano de adequação criados. Nenhum código alterado.
- **09/12/2026** — D-08 decidida (encerra sem cobrar). Etapa 2 implementada (serviço adicional sugerido, itens aguardando/recusados para o mecânico, tarefa interna). Decisões T-14 a T-16.
- **09/12/2026** — Etapa 3 implementada (catálogo por grupos com carga padrão, achados do diagnóstico com justificativa e foto, envio ao orçamento, "lembrar depois" no pós-venda). Decisões T-16 (revista) a T-19.
- **09/12/2026** — D-06 (só alerta) e D-09 (os dois) decididas. Etapa 4 implementada (check-list aguardando confirmação, representante autorizado, confirmação de recebimento, trinca/observação e região da avaria). Decisões T-20 a T-23.
- **10/12/2026** — Etapa 5 (parte LGPD) implementada com padrões configuráveis. Decisões T-24 a T-26. D-15 continua pendente.
- **10/12/2026** — Página de apresentação AutoSyn, pedido de liberação de uso das oficinas com aviso por e-mail e tela /plataforma. Guia de publicação em `01-desenvolvimento/PUBLICACAO.md`. Decisões T-27 e T-28.
- **10/12/2026** — Agenda online: link público por oficina, horários livres pelo expediente configurado em Ajustes, bloqueio de pedido repetido no mesmo dia, aceitar/recusar na Agenda e aviso no Painel. Decisão T-29.
