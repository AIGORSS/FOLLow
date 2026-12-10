# Privacidade e LGPD

Material de trabalho para revisão do advogado antes do lançamento. Descreve como o FOLLow trata os
dados dos clientes das oficinas e o que já está implementado (migração `20261225000000_privacidade.sql`).
Não substitui orientação jurídica.

## 1. Papéis

- **Oficina = controladora.** Decide coletar os dados dos clientes dela e responde a eles.
- **FOLLow = operador.** Trata os dados em nome da oficina. Os Termos de Uso que a oficina aceita
  precisam de uma cláusula de tratamento de dados: uso só para prestar o serviço, segurança, aviso de
  incidente, devolução ou exclusão ao fim do contrato.
- **Suboperadores:** Supabase (banco e arquivos, São Paulo, `sa-east-1`), Vercel (funções; por padrão
  nos EUA), Resend (e-mail, EUA). A ida aos EUA é transferência internacional (art. 33) e está citada na
  política de privacidade. Opcional: fixar a região das funções da Vercel em São Paulo (`gru1`).

## 2. Bases legais

| Uso | Base legal |
|---|---|
| Cadastro, OS, orçamento, check-list, fotos, assinatura | Execução de contrato (art. 7º, V) |
| Guardar provas do estado do carro e da aprovação | Exercício regular de direitos (art. 7º, VI) |
| Documentos fiscais | Obrigação legal (art. 7º, II) |
| Lembrete de revisão, pesquisa de satisfação | Legítimo interesse (art. 7º, IX), com opção de não receber |
| Promoções e novidades | **Consentimento** (art. 7º, I): caixa separada, desmarcada, com data |

## 3. Prazos (configuráveis em Ajustes → Privacidade)

| Dado | Padrão | Onde | Como |
|---|---|---|---|
| Fotos e vídeos do atendimento | **12 meses** após a entrega (1 a 120) | `oficinas.retencao_midia_meses` | Rotina diária `/api/rotina/privacidade` ou botão em Ajustes. "Manter fotos" no atendimento segura (reclamação/garantia) |
| Assinatura do check-list, OS, orçamento aprovado com data/hora/IP, pagamentos | **5 anos** (CDC art. 27 e prazo fiscal) | — | Não são apagados pelo sistema |
| Links do cliente (`/c`, `/o`, `/a`, `/ag`) | **90 dias** após a entrega/cancelamento ou o horário (30 a 3650) | `oficinas.validade_links_dias` | pg_cron `follow-expirar-links` troca o token. "Trocar link" no atendimento a qualquer momento |
| Cliente sem movimento | **5 anos** → anonimizado (0 desliga) | `oficinas.anonimizar_inativos_anos` | pg_cron `follow-anonimizar-inativos` |
| Registros de acesso ao sistema | mínimo 6 meses (Marco Civil, art. 15) | Supabase Auth | Retenção dos logs do plano do Supabase |

## 4. Direitos do titular (art. 18)

- **Acesso e portabilidade:** ficha do cliente → "Baixar dados do cliente" (JSON com cadastro,
  veículos, atendimentos, orçamentos, pagamentos, check-lists, retiradas, pesquisas e agendamentos;
  sem os códigos dos links).
- **Correção:** edição normal do cadastro.
- **Eliminação:** ficha do cliente → "Anonimizar cliente" (só o administrador, sem atendimento aberto).
  Apaga nome, documento, telefone, e-mail, endereço e observações; também o nome e telefone nos
  agendamentos e os comentários das pesquisas; troca os links. Os registros do serviço continuam (art. 16).
- **Revogar consentimento:** desmarcar "aceita promoções" no cadastro (fica a data da escolha).
- **Canal:** "Contato para privacidade" em Ajustes. Oficina de pequeno porte é dispensada de nomear
  encarregado (Resolução CD/ANPD 2/2022), mas precisa de um canal.

## 5. Transparência

- **Rodapé** em todas as páginas do cliente com o aviso curto e o link da política.
- **Política de privacidade** pública por oficina: `/privacidade/<id da oficina>`, gerada com nome,
  contatos e prazos da oficina.
- Link expirado mostra "Este link não está mais disponível" em vez de erro.

## 6. Incidente de segurança

Comunicar a ANPD e os titulares afetados em até **3 dias úteis** (Resolução CD/ANPD 15/2024): o que
vazou, quantos titulares, riscos, medidas tomadas. Passos: conter (trocar senhas e chaves, revogar
links com "Trocar link"), registrar o ocorrido, avisar o FOLLow (operador avisa a controladora) e
comunicar.

## 7. Orientações à equipe

- Não fotografar pessoas nem documentos pessoais deixados no carro.
- Marcar "aceita promoções" só com autorização do cliente.
- Link enviado à pessoa errada: "Trocar link" no atendimento.

## 8. Para revisar com o advogado

1. Texto do aviso curto (`src/lib/privacidade.ts`, `avisoCurto`) e da política (`src/app/privacidade/[oficina]/page.tsx`).
2. Prazos padrão (12 meses de mídia, 5 anos de registros, 90 dias de links, 5 anos para anonimizar).
3. Cláusula de operador nos Termos de Uso do FOLLow.
4. Se a assinatura do check-list precisa de texto de declaração junto (proposta no rascunho anterior).
