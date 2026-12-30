# Pagamento da assinatura pelo Asaas

A oficina paga a mensalidade do AutoSyn numa página segura do Asaas (Pix, boleto ou cartão). Quando o
pagamento cai, o Asaas avisa o AutoSyn e a licença é renovada sozinha. Nenhum dado de cartão passa pelo AutoSyn.

## Como funciona

| Onde | O quê |
|---|---|
| **Ajustes → Seu plano** (admin da oficina) | Escolhe o período (mensal, trimestral, semestral, anual, com os descontos do painel) e clica em **Pagar**. Vai para a página do Asaas. Se já houver cobrança em aberto, o botão abre essa mesma. |
| **Rotina diária** (`/api/rotina/cobrancas`, 08:23 de Brasília) | Para cada oficina com licença ou teste vencendo dentro do prazo de aviso (painel → Regras) e sem cobrança aberta, gera a cobrança. O Asaas manda o link por e-mail/SMS e lembra antes e depois do vencimento. |
| **Webhook** (`/api/asaas/webhook`) | Pagamento confirmado → registra o pagamento, avança a validade (mesma regra do registro manual, inclusive bônus de indicação) e avisa a oficina no celular. Vencida/cancelada/estornada → atualiza a cobrança. Estorno e contestação **não** tiram a validade sozinhos: aparece uma nota no histórico para você decidir. Avisos repetidos são ignorados. |
| **Painel → Oficinas → detalhe** | Lista as cobranças do Asaas e tem o botão **Gerar link de pagamento** (para mandar pelo WhatsApp). |
| **Painel → Segurança** | Mostra se o Asaas está ligado (testes ou produção) e tem o botão **Ligar aviso de pagamentos no Asaas**. |

Se o aviso falhar, aparece um alerta em /plataforma/seguranca e o Asaas tenta de novo. Depois de 15 falhas seguidas
o Asaas pausa a fila: reative em Asaas → Integrações → Webhooks.

## Variáveis na Vercel

| Variável | Valor |
|---|---|
| `ASAAS_API_KEY` | Chave da API (Asaas → Integrações → Chaves de API). Tipo **Sensitive**. |
| `ASAAS_AMBIENTE` | Vazio ou `testes` = sandbox (api-sandbox.asaas.com). `producao` = conta real (api.asaas.com). |
| `ASAAS_WEBHOOK_TOKEN` | Token que o Asaas manda em cada aviso (já criado). |
| `ASAAS_COBRAR_SOZINHO` | `sim` liga a cobrança automática diária. Sem ela, só o botão **Pagar** e o link do painel geram cobrança. |

## Ligar (testes primeiro)

1. Crie a conta de testes em https://sandbox.asaas.com e gere a chave da API.
2. Vercel → projeto → Settings → Environment Variables → `ASAAS_API_KEY` (Sensitive, Production) com a chave de **testes**.
3. Publique de novo (Deployments → ⋯ → Redeploy).
4. Painel → Segurança → **Ligar aviso de pagamentos no Asaas**.
5. Teste: numa oficina de teste com preço, Ajustes → **Pagar**; no sandbox, confirme o pagamento (Cobranças → ⋯ → Confirmar recebimento). A validade deve avançar em segundos.

## Passar para produção

1. Abra a conta real no Asaas (PJ), aprove os documentos e gere a chave de produção.
2. Troque `ASAAS_API_KEY` pela chave de produção e crie `ASAAS_AMBIENTE` = `producao`.
3. Redeploy e, de novo, Painel → Segurança → **Ligar aviso de pagamentos no Asaas** (o webhook é por conta).
4. As cobranças antigas do sandbox ficam só no histórico; o cliente da oficina é recriado na conta real no primeiro pagamento.

## Dados

- Tabelas `asaas_clientes`, `asaas_cobrancas`, `asaas_eventos` (só o servidor acessa). Avisos com mais de 90 dias são apagados.
- Uma cobrança em aberto por oficina, no máximo.
- CPF/CNPJ: vem dos dados da oficina; se faltar, a oficina informa na hora de pagar.
