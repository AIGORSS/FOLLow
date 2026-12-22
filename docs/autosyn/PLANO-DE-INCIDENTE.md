# Plano de resposta a incidentes de segurança

Rascunho operacional para a AutoSyn. **Revisar com um advogado** antes de vender, principalmente os prazos e textos de comunicação (LGPD, Resolução CD/ANPD nº 15/2024).

## O que é um incidente

Qualquer evento que possa expor, alterar, apagar ou deixar indisponíveis dados de oficinas ou dos clientes delas. Exemplos:

- conta de usuário invadida (senha vazada, celular perdido sem bloqueio);
- acesso indevido às contas de Vercel, Supabase, GitHub ou domínio;
- chave secreta exposta (repositório, print, mensagem);
- erro que mostre dados de uma oficina para outra;
- perda de dados (exclusão acidental, falha sem backup).

## Papéis

- **Responsável pelo incidente:** o dono da plataforma (administrador principal). Decide e comunica.
- **Encarregado de dados (DPO):** nomear e publicar o contato na política de privacidade. Pode ser a mesma pessoa no começo.
- **Apoio técnico:** quem mantém o código e a infraestrutura.

## Passo a passo

### 1. Conter (primeiras horas)

- [ ] Conta invadida: em **/seguranca → Sair de todos os aparelhos** (ou no Supabase: Authentication → Users → Sign out user). Troque a senha e ative a 2FA.
- [ ] Oficina comprometida: bloqueie em **Plataforma → Oficinas → Bloquear**.
- [ ] Chave exposta: gere uma nova e troque na Vercel, depois publique de novo.
  - Supabase: Settings → API Keys (secret key). Troque `SUPABASE_SECRET_KEY`.
  - `CRON_SECRET`, `RESEND_API_KEY` e VAPID: gere novas e atualize.
- [ ] Conta de Vercel, Supabase, GitHub ou domínio: troque a senha, revise sessões e tokens e confirme a 2FA.
- [ ] Erro de código vazando dados: volte para a versão anterior na Vercel (Deployments → Promote) e corrija.
- [ ] Guarde as evidências: logs da Vercel, Plataforma → Segurança, Plataforma → Equipe (auditoria), Supabase → Logs.

### 2. Avaliar (até 24 horas)

- Quais dados? (cadastro de clientes, telefones, placas, fotos, valores, documentos)
- De quantas oficinas e quantas pessoas?
- Por quanto tempo ficou exposto?
- Há **risco ou dano relevante** aos titulares? (dados sensíveis, financeiros, muitas pessoas, possibilidade de golpe)

Registre tudo no modelo abaixo.

### 3. Comunicar (se houver risco relevante)

- **ANPD:** em até **3 dias úteis** a partir de quando soube, pelo formulário de comunicação de incidente no site da ANPD.
- **Oficinas afetadas** (são as controladoras dos dados dos clientes delas): no mesmo prazo, por e-mail e **Plataforma → Avisos**, com:
  - o que aconteceu e quando;
  - quais dados;
  - o que já foi feito;
  - o que a oficina deve fazer (por exemplo, avisar os clientes ou trocar senhas);
  - contato do encarregado.
- Titulares (clientes finais): em regra a oficina comunica. Ajude com um texto pronto.

### 4. Corrigir e aprender (até 2 semanas)

- [ ] Corrigir a causa (código, configuração, processo).
- [ ] Adicionar teste automático que pegaria o problema.
- [ ] Atualizar este plano e o [SEGURANCA.md](./SEGURANCA.md).

## Modelo de registro

Guarde mesmo os incidentes sem comunicação obrigatória (a ANPD pode pedir o histórico).

```
Data/hora em que soube:
Como soube:
Descrição:
Dados envolvidos:
Oficinas/pessoas afetadas (estimativa):
Período de exposição:
Medidas de contenção (com horários):
Houve risco relevante? Por quê:
Comunicado à ANPD em: / protocolo:
Oficinas comunicadas em:
Causa raiz:
Correções feitas:
```

## Contatos úteis

- Suporte Vercel: vercel.com/help
- Suporte Supabase: supabase.com/dashboard/support
- ANPD: www.gov.br/anpd
