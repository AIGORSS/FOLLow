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

### 6. Tempo de carregamento das telas
A média ficou perto de 3 s no modo de desenvolvimento (em produção é menor). As telas mais pesadas são o Painel, o Financeiro e o Atendimento. Sugestões:
- Carregar primeiro o topo e mostrar os blocos de baixo à medida que chegam (streaming por seção).
- Guardar em cache, por alguns minutos, dados que mudam pouco (catálogo, FIPE, logos).

### 7. Limite de consultas externas no cartão do veículo
A página do veículo recebeu erro 429 (limite de uso) da FIPE/Wikipédia. Sugestão: guardar o resultado no banco por veículo e só consultar de novo depois de alguns dias.

### 8. Página pública da oficina (/o) no celular
O botão flutuante do WhatsApp cobre parte do conteúdo no fim da página. Sugestão: dar um espaço extra no rodapé ou esconder o botão quando o usuário chega ao final.

## Prioridade baixa (acabamento)

9. **Rodapé público repetido**: "AutoSyn · gestão de oficina" aparece duas vezes em algumas páginas.
10. **Imagens da página de apresentação**: as capturas em `public/apresentacao/` ainda mostram o visual laranja antigo e precisam ser refeitas com a nova identidade.
11. **Modo escuro**: depois da troca de cor, vale uma conferência geral das telas no tema escuro.
12. **Áreas de toque do mecânico**: o link "Fotos e comentários" já foi aumentado; vale manter o padrão mínimo de 44 px em todos os botões do celular.

## Ideias de produto para próximas etapas

- **Vídeos curtos dentro do app**: um botão "Como usar" em cada tela, abrindo o trecho do vídeo do perfil correspondente.
- **Pagamento online no link do cliente** (Pix com QR Code), para fechar a OS sem o cliente passar no balcão.
- **Lembrete automático de revisão por WhatsApp** (hoje é em um clique; poderia ser agendado).
- **Painel do dono no celular**: um resumo do dia em formato de cartão, para olhar de fora da oficina.
