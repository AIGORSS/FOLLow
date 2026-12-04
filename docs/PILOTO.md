# Guia do piloto — FOLLow em uma oficina real

Objetivo: usar o FOLLow no dia a dia de **uma oficina** por **4 semanas**. Ao final, decidir se ele está pronto para outras oficinas e o que precisa mudar antes disso.

---

## 1. Antes de começar (produção)

Faça tudo isto **antes** do primeiro carro real.

### Domínio e links públicos
- [ ] Ligar um domínio próprio ao projeto na Vercel (ex.: `app.suaoficina.com.br`).
- [ ] Definir `NEXT_PUBLIC_SITE_URL` com esse domínio no ambiente **Production** da Vercel. Os links do check-list, do orçamento, do acompanhamento e dos avisos usam esse endereço.
- [ ] Confirmar que o domínio de produção **não** tem Vercel Authentication (Settings → Deployment Protection). Os clientes abrem `/c/`, `/o/` e `/a/` sem login. As prévias podem continuar protegidas.
- [ ] Abrir um desses links numa aba anônima, pelo celular e pelo 4G, e confirmar que funciona.

### Supabase
- [ ] **Authentication → URL Configuration**:
  - *Site URL* = o domínio de produção.
  - *Redirect URLs* inclui `https://SEU-DOMINIO/auth/confirm`.
- [ ] **Authentication → Providers → Email**:
  - **Confirm email** ligado.
  - Ligar a **proteção contra senhas vazadas** (*Leaked password protection*), que o painel de segurança aponta como desligada.
- [ ] **Authentication → Emails**: trocar o servidor de e-mail padrão por um SMTP próprio. Pode ser o mesmo Resend do item abaixo. O padrão do Supabase tem limite baixo de envios por hora.
- [ ] Conferir **Advisors → Security**. Os avisos sobre funções `SECURITY DEFINER` são intencionais (respostas públicas e cronômetro).
- [ ] **Backups**: confirmar o plano. O plano gratuito não tem recuperação pontual (PITR), então, para o piloto, exporte o banco 1×/semana (`supabase db dump`) ou use um plano pago com backups diários.
- [ ] Verificar o uso do Storage (fotos) depois da primeira semana.

### E-mail automático (opcional)
- [ ] Criar uma conta no [Resend](https://resend.com) e verificar o domínio (registros DNS SPF/DKIM).
- [ ] Na Vercel (Production), definir:
  - `RESEND_API_KEY`, marcada como *Sensitive*;
  - `EMAIL_REMETENTE`, ex.: `Oficina Exemplo <avisos@suaoficina.com.br>`.
- [ ] Fazer um novo deploy e, no app, ligar **Ajustes → Oficina → Avisos ao cliente → Enviar também por e-mail**.
- [ ] Testar com o seu próprio e-mail num cliente de teste.

Sem o Resend, os avisos continuam funcionando pelo WhatsApp com 1 clique.

### Ensaio geral
- [ ] Rodar `npx playwright test` contra um projeto Supabase de **testes** (veja o README).
- [ ] Fazer um atendimento fictício completo em produção, do check-list à entrega, e depois cancelá-lo.

---

## 2. Implantação na oficina (semana 0)

| Passo | Quem | Tempo |
|---|---|---|
| Criar a conta do dono e a oficina; preencher dados, logo, telefone, garantia e margem padrão | Dono + implantação | 30 min |
| Revisar o modelo de check-list (itens que a oficina realmente confere) | Dono | 20 min |
| Cadastrar os 20 serviços e as 30 peças mais comuns e os fornecedores habituais | Atendente | 1–2 h |
| Convidar a equipe: atendente(s) e mecânicos | Dono | 10 min |
| Escolher quais status geram aviso ao cliente | Dono | 5 min |
| Instalar o app na tela inicial dos celulares (Compartilhar → Adicionar à tela de início) | Todos | 5 min |

Não é preciso importar clientes antigos: eles são cadastrados na primeira visita, pela placa.

---

## 3. Treinamento (1 h por papel, na própria oficina, com um carro real)

**Atendente / balcão**
- [ ] Abrir atendimento: buscar pela placa, cadastrar cliente e veículo.
- [ ] Fazer o check-list de entrada com fotos e avarias e pegar a assinatura do cliente.
- [ ] Enviar o link do check-list pelo WhatsApp.
- [ ] Montar o orçamento, cotar peças com fornecedores e enviar o link de aprovação.
- [ ] Registrar uma resposta por telefone.
- [ ] Atribuir mecânico, box e previsão. Usar o pátio.
- [ ] Enviar os avisos do painel ("Avisar clientes").
- [ ] Fazer o check-list de saída, registrar pagamento e entrega, e imprimir a OS.

**Mecânico (no celular)**
- [ ] Encontrar o carro em **Minhas OS**.
- [ ] Iniciar, pausar e concluir tarefas (o cronômetro conta o tempo).
- [ ] Marcar uma peça como recebida.
- [ ] Postar foto e comentário: interno ou "Mostrar para o cliente".

**Dono**
- [ ] Ler os **Indicadores** e o que cada número significa.
- [ ] Gerenciar equipe e permissões.

Deixe impresso um "cola" de 1 página por papel com esses passos.

---

## 4. Acompanhamento diário (semanas 1–4)

**Todo dia (10 min, no fim do expediente)**
- Quantos carros entraram e quantos tiveram check-list assinado.
- Algum orçamento ficou parado em "enviado" há mais de 1 dia?
- Avisos pendentes esquecidos no painel?
- Anotar travas e reclamações da equipe, com as palavras dela.

**Toda semana (30 min com o dono)**
- Revisar os indicadores da semana.
- Priorizar no máximo 3 ajustes para a semana seguinte.
- Publicar as correções em produção. As prévias da Vercel servem para validar antes.

### Metas do piloto

| Indicador | Meta ao fim de 4 semanas | Onde ver |
|---|---|---|
| Carros com check-list de entrada assinado | ≥ 90% | Atendimentos |
| Orçamentos aprovados pelo link (sem telefone) | ≥ 50% | Orçamentos do atendimento |
| Avisos ao cliente enviados (não descartados) | ≥ 80% | Histórico de avisos |
| Mecânicos usando o cronômetro | 100% dos mecânicos, ≥ 1 tarefa/dia | Indicadores → Produtividade |
| Entregas no prazo | medir a linha de base | Indicadores |
| Tempo do balcão para abrir um atendimento | < 5 min | Observação |
| Reclamações de clientes sobre "não fui avisado" | queda em relação a antes | Conversa com o dono |

### Critérios para encerrar o piloto
- **Seguir para outras oficinas** se as metas de check-list, aviso e cronômetro forem atingidas e não houver perda de dados.
- **Estender por 2 semanas** se a equipe ainda usa papel em paralelo.
- **Parar e corrigir** se houver erro que impede atender um carro (registrar e resolver em até 24 h).

---

## 5. Suporte durante o piloto

- Um contato de WhatsApp para a equipe relatar problemas, com print da tela.
- Erros do servidor: Vercel → projeto → **Logs** e **Observability**.
- Banco e autenticação: Supabase → **Logs**.
- Mudanças no banco: sempre por nova migração em `supabase/migrations/`, testada com `npm run test:db` antes de aplicar.
