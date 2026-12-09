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
| T-16 | "Lembrar depois" (decisão do cliente por item) fica para a Etapa 3/pós-venda: hoje o item recusado já aparece no histórico do orçamento | — |

## Pendentes de definição

| ID | Questão (doc. §15) | Alternativas | Impacto |
|---|---|---|---|
| D-01 | Só link web/PWA ou também app nativo? | (a) manter link/PWA, que é a recomendação; (b) app depois da validação | Etapa 7 |
| D-02 | Checklist 2D, 3D ou ambos? | 2D já em uso (T-03); 3D fica como estudo futuro | — |
| D-03 | Campos obrigatórios do checklist | Hoje: km, 5 fotos (frente, traseira, laterais, painel), assinatura. Avaliar itens/combustível | Etapa 4 |
| D-06 | Quem confirma o checklist sem o cliente? Bloqueia o diagnóstico? | (a) só alerta; (b) bloqueia até o cliente confirmar; (c) consultor confirma com justificativa | Etapa 4 |
| D-07 | Liberar veículo com pendência técnica / quem autoriza exceção | (a) só o gestor, com justificativa — **adotada provisoriamente (T-13)**; (b) proibido | Etapa 1 |
| D-08 | Fluxo e cobrança de diagnóstico sem orçamento aprovado | **Decidido: (a) encerrar sem cobrança** (T-15). A taxa de diagnóstico pode voltar a ser discutida depois | Etapa 2 ✅ |
| D-09 | Representante autorizado para retirar | (a) nome + documento; (b) autorização digital do cliente pelo link | Etapa 4 |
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
