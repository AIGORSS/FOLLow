# Sugestões de melhoria — revisão completa (dez/2026)

Revisão feita em todas as telas com os quatro perfis (dono/admin, balcão, mecânico e cliente), no computador e no celular, mais verificação automática do código e do banco.

## Como a aplicação está hoje

| Verificação | Resultado |
|---|---|
| Tipos (TypeScript), lint e testes automáticos | Sem erros |
| Build de produção | Concluído |
| Dependências com vulnerabilidade conhecida | Nenhuma |
| Erros em produção (Vercel, últimos 7 dias) | Nenhum |
| Varredura de todas as telas (computador e celular) | Nenhum erro de página, nenhuma rolagem lateral |

A base está saudável. As sugestões abaixo são de produto, segurança e desempenho, ordenadas por impacto.

## Prioridade alta

### 1. Permissões configuráveis por perfil ✅ feito
Em **Equipe**, cada atendente tem 4 permissões: *Ver financeiro*, *Ver indicadores*, *Alterar preços* e *Excluir lançamentos*. As três primeiras começam ligadas (como era antes); excluir começa desligado. O banco confere as mesmas regras (`tem_permissao`), e toda despesa ou pagamento excluído aparece para o administrador em **Financeiro → Lançamentos excluídos**, com quem excluiu e quando.

Texto original da sugestão:
Hoje o perfil **Atendente** enxerga e altera Financeiro (inclusive o botão **Excluir** em despesas), Indicadores, Equipe e Ajustes. Em muitas oficinas, o dono não quer que o balcão veja faturamento e margem nem que apague lançamentos.
- Sugestão: em Equipe, uma lista simples de permissões por pessoa (ver financeiro, excluir lançamentos, ver indicadores, mexer em ajustes e preços).
- Mínimo imediato: esconder o botão "Excluir despesa" de quem não é administrador e registrar quem excluiu.

### 2. Proteção contra senhas vazadas (Supabase)
O aviso de segurança do Supabase continua aberto. Ative em **Authentication → Providers → Email → Leaked password protection** (é só ligar a opção).

### 3. URL do site no Supabase após a troca de endereço
Em **Authentication → URL Configuration**:
- Site URL: `https://autosyn.vercel.app`
- Redirect URLs: incluir `https://autosyn.vercel.app/**`

Sem isso, links de confirmação de cadastro e de troca de senha continuam apontando para o endereço antigo (que redireciona, mas pode deslogar).

### 4. Conferir o envio de fotos e as atualizações em tempo real em produção
No ambiente de testes, as atualizações automáticas da tela (Realtime) falharam com "HTTP Authentication failed", e o envio de fotos direto do navegador precisou de contorno. Tudo indica que é limitação da rede do ambiente de testes, não do app. Mesmo assim, vale um teste rápido no site publicado: abrir o Pátio em dois aparelhos e mudar um carro de etapa, e tirar uma foto no check-list.

## Prioridade média

### 5. Desempenho do banco (avisos do Supabase) — ✅ feito
Migração `20270106000000_desempenho_banco.sql`, já aplicada em produção. As regras de acesso continuam as mesmas; o que mudou é como o banco as avalia:
- As 4 políticas (`perfis_select`, `perfis_update`, `eventos_update`, `eventos_delete`) agora usam `(select auth.uid())`, avaliado uma vez por consulta.
- Nas 8 tabelas com políticas duplicadas, a política "for all" de edição virou três (insert/update/delete) com as mesmas condições. Cada leitura passa a avaliar uma política só.
- Criados 56 índices nas chaves estrangeiras, o que acelera as junções, os filtros por oficina e as exclusões em cascata.
- Os índices de próxima revisão e de garantia ficaram: o pós-venda usa os dois, e eles só aparecem como "sem uso" porque ainda há poucos atendimentos.

O Advisor de desempenho não mostra mais nenhum aviso. Sobram apenas os informes de "índice ainda não usado", esperados para índices recém-criados.

### 6. Tempo de carregamento das telas — ✅ feito (principal)
- **Servidor no Brasil:** as funções do app rodavam em Washington (iad1), e o banco fica em São Paulo, então cada consulta cruzava o continente (~120 ms ida e volta). O `vercel.json` agora fixa a região `gru1` (São Paulo), ao lado do banco.
- **Painel sem fila de consultas:** antes eram ~7 rodadas ao banco, uma esperando a outra. Agora são 2: tudo o que não depende da lista de carros sai junto com ela, e o resto vai numa segunda rodada. Medido com a mesma oficina de demonstração, o Painel caiu de 2,45 s para 1,24 s (administrador) e de 1,99 s para 1,18 s (atendente), mesmo antes da troca de região.
- **Atendimento:** a foto do veículo agora é buscada junto com a linha do tempo e as fotos do check-list. O Financeiro já buscava tudo de uma vez.
- O login é conferido localmente (chave ES256), sem custo extra de rede.
- Fica para o item 7: guardar em cache os dados externos (FIPE, logos, fotos).

### 7. Limite de consultas externas no cartão do veículo — ✅ feito
Migração `20270107000000_cache_consultas_externas.sql`, já aplicada em produção.
- **Catálogo FIPE** (marcas, modelos e anos no cadastro do veículo): cada lista fica guardada no banco (`fipe_catalogo`) por 30 dias, compartilhada entre as oficinas. Se a FIPE recusar (limite diário), o app usa a última lista guardada. Medido: a primeira consulta levou 1,3 s (FIPE) e as seguintes 0,2 s (banco).
- **Foto do modelo (Wikipédia):** já ficava guardada por modelo. Agora, quando a Wikipédia recusa a busca, o app anota (`tentar_de_novo_em`) e só tenta de novo depois de 3 dias, em vez de tentar a cada sessão de cada usuário.

### 8. Página pública da oficina (/o) no celular — ✅ feito
- O rodapé de privacidade ganhou um espaço à direita no celular (`pr-16`), e o botão do WhatsApp não cobre mais o texto (conferido no iPhone 13 nas páginas /o aberta, /o aprovada e /a).
- Na aprovação do orçamento, a barra fixa "Aprovar" some quando o quadro de confirmação (que já tem o próprio botão) aparece na tela; assim não ficam dois botões iguais juntos.

## Prioridade baixa (acabamento)

9. ✅ **Rodapé público repetido**: resolvido. Na tela fica só o rodapé de privacidade (que já mostra a marca); o "Gerado pelo AutoSyn" aparece apenas na impressão, em /o, /c e /assinar.
10. ✅ **Imagens da página de apresentação**: refeitas com a nova identidade (azul + grafite) a partir da oficina modelo de demonstração. São 6 telas de computador (Painel, Pátio, Atendimento, Agenda, Indicadores, Financeiro), capturadas em 2× e reduzidas para 1600×1000, e 4 de celular num iPhone 13 (Minhas OS do mecânico, Orçamento e Acompanhamento do cliente, Agendar online), com 780×1328. Todas em WebP, com 44–93 KB cada.
11. ✅ **Modo escuro**: revisado. Foram medidos o contraste de todo texto e os fundos claros que sobram, em cerca de 50 telas (balcão, mecânico, detalhes do atendimento com todas as abas, orçamento, páginas do cliente, site). Corrigido:
    - os logos das marcas (VW, Renault, Hyundai) sumiam no fundo escuro e agora ficam numa plaquinha clara (`.fundo-logo`) no Pátio, no Painel, nas listas e no cartão do veículo;
    - a assinatura já registrada no check-list fica sobre fundo branco;
    - o link "Conhecer o AutoSyn" em /planos e o "Sem logo" em Ajustes ganharam contraste.
    Ficam claros de propósito: os desenhos do carro no check-list, a prévia do logo da oficina e o celular ilustrativo da apresentação.
12. ✅ **Áreas de toque no celular**: todo controle tem no mínimo 44 px. Uma regra no `globals.css` (só até 639 px de largura) aumenta para 44 px os botões, links, campos, filtros e abas que usavam 32–40 px, e deixa os botões de ícone com 44×44. Links de texto soltos usam `.alvo-toque`, que amplia a área de toque sem mudar o visual. No computador nada muda. Medido em 42 telas (balcão, mecânico, cliente, site) num iPhone 13: eram 258 controles abaixo de 44 px; agora são 0, sem rolagem para o lado.

## Ideias de produto para próximas etapas

- ✅ **Vídeos curtos dentro do app**: feito. O botão "Como usar esta tela" (no menu lateral; no celular, o ícone ▶ no topo) abre o vídeo do perfil já no trecho da tela aberta, com a lista de etapas para pular e os outros vídeos do perfil. Os vídeos ficam em `public/ajuda/` (sem som; cada etapa tem o nome na tela). Detalhes em `docs/autosyn/PIX-E-LEMBRETES.md`.
- ✅ **Pix no link do cliente**: feito. Com a chave cadastrada em Ajustes › Dados da oficina, o link de acompanhamento mostra o QR Code e o Pix copia e cola com o valor em aberto, e o botão "Já paguei" avisa a oficina (histórico + notificação). A oficina confere no extrato e registra o pagamento. Sem intermediário nem taxa; a confirmação automática exigiria um provedor (Asaas, Mercado Pago…).
- ✅ **Lembrete automático de revisão**: feito (parte gratuita). No dia escolhido, às 8h, o cliente recebe o e-mail (se tiver e-mail) e a equipe recebe a notificação com a mensagem de WhatsApp pronta para um toque; a mensagem leva o link da agenda online, quando ligada. O envio pelo WhatsApp sem ninguém tocar exige a API oficial do WhatsApp Business (Meta), que é paga por mensagem e precisa de número e modelos aprovados.
- ✅ **Painel do dono no celular**: feito. No celular, o Painel do administrador abre com o cartão "Resumo de hoje": recebido hoje (comparado com ontem), total do mês e meta, carros que entraram, orçamentos aprovados (com valor) e entregas do dia, e quantos itens pedem ação (um toque leva ao bloco "Agora"). O botão "Enviar" manda o resumo pelo WhatsApp para um sócio ou gerente, sem nome de cliente nem placa. No computador o cartão não aparece, porque o Painel já mostra tudo.
