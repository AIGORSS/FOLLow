# Check-list: melhorias de design e de funcionalidade

Revisão feita em 12/12/2026 na tela real (celular 390 px e computador 1366 px), com um check-list de entrada
em branco do modelo padrão (37 itens) e com um check-list já finalizado.

## O que já funciona bem

- Salva sozinho e funciona sem internet (rascunho e fotos guardados no aparelho e enviados depois).
- Fotos guiadas por posição, com data, hora e placa gravadas na imagem.
- Leitura do km pela foto do painel, ditado por voz, vídeo da volta no carro.
- Item com problema vira item do orçamento com 1 toque.
- Avarias no desenho do carro, pertences com foto, comparação entrada × saída, assinatura no balcão ou pelo celular do cliente.

O check-list é completo. O que pesa hoje é **o tamanho e o ritmo da tela**, não a falta de recurso.

## Problemas encontrados

| # | Onde | O que acontece |
|---|------|----------------|
| 1 | Tela inteira | No celular a página tem **~7.300 px de altura** (quase 9 telas). São 37 linhas iguais de 4 botões; é fácil pular um item e difícil saber onde parou. |
| 2 | Barra de progresso | É só texto ("0/37 itens · 0 avarias · 0 fotos"). Não mostra o que falta nem leva até lá. |
| 3 | Botões dos itens | Os 4 botões ficam cinza e iguais até serem tocados; sem cor nem ícone, a leitura é lenta. Todos os itens têm "Ausente", inclusive onde não faz sentido (ex.: "Painel e luzes de alerta", "Nível de óleo"). |
| 4 | "Restantes OK" | Quebra em duas linhas em "Acessórios e documentos". Não existe um "tudo OK no que falta" para o check-list inteiro. |
| 5 | Barra inferior do app | A barra de navegação e o botão "+ Novo" ficam por cima do check-list. Ocupam espaço e um toque errado tira a pessoa da tela no meio do trabalho. |
| 6 | Avisos do final | "37 itens não verificados" e "Faltam fotos" só aparecem no fim da página e em azul (cor de link), não em cor de alerta. |
| 7 | Desenho de avarias | Só a vista de cima. Amassado em porta ou para-choque fica difícil de marcar com precisão; não há vista das laterais, frente e traseira. |
| 8 | Fotos obrigatórias | Quadros tracejados vazios. Não mostram como enquadrar (silhueta do ângulo). |
| 9 | Km | O km digitado não é comparado com o da última visita. Um km menor que o anterior passa sem aviso. |
| 10 | Assinatura | Área pequena no celular; "Limpar assinatura" é só texto. |
| 11 | Computador | Uma coluna só, com o campo de km ocupando a largura toda; sobra espaço e falta resumo à vista. |
| 12 | Depois de finalizado | O atendimento diz "o check-list completo está na aba Histórico": o resumo (problemas, avarias, fotos) não aparece onde a pessoa está. |

## Sugestões de design (prioridade)

### Alta

1. **Modo foco**: esconder a barra inferior e o "+ Novo" dentro do check-list. No lugar, um rodapé fixo com progresso visual
   e o botão principal do momento ("Próximo pendente" e, quando tudo estiver feito, "Assinar e finalizar"). (#5, #2)
2. **Seções que se fecham sozinhas**: cada grupo (Entrada, Fotos, Externo, Interno, Pneus, Motor, Acessórios, Avarias,
   Pertences, Assinatura) vira um bloco recolhível com contador e ✓ quando completo. Ao terminar um grupo ele recolhe e o
   próximo abre. Uma faixa de atalhos no topo leva direto a cada grupo. Reduz a rolagem em mais de 70%. (#1)
3. **Botões de situação legíveis**: ícone e cor suave já no estado parado (✓ OK verde, ! Atenção âmbar, ✕ Problema
   vermelho, – Ausente cinza), botão preenchido quando escolhido, com o relevo 3D dos outros botões. Linha do item ganha
   uma borda colorida à esquerda conforme a situação, para a lista ser lida de relance. (#3)
4. **Avisos no lugar certo**: pendências em âmbar no rodapé fixo ("Faltam 5 fotos e 12 itens"), cada uma tocável para ir
   até ela. (#6)

### Média

5. **Opções por item**: no modelo, escolher as respostas de cada item. Acessórios e documentos usam "Presente / Ausente";
   fluidos e luzes usam "OK / Atenção / Problema", sem "Ausente". Menos botões, menos erro. (#3)
6. **"Tudo OK no que falta"** no rodapé, com confirmação mostrando quantos itens serão marcados; e "Restantes OK" vira um
   ícone que não quebra linha. (#4)
7. **Desenho do carro em 5 vistas** (cima, frente, traseira, esquerda, direita) em abas, com zoom por pinça. A avaria
   guarda a vista e a posição. (#7)
8. **Silhueta nas fotos obrigatórias**: contorno do carro no ângulo pedido dentro do quadro, e a câmera abre já com a
   silhueta sobreposta. (#8)
9. **Assinatura em tela cheia**: botão "Assinar" abre a área deitada ocupando a tela, com "Limpar" e "Pronto" como botões de
   verdade. (#10)

### Baixa

10. **Duas colunas no computador**: itens à esquerda; à direita, fixos, o resumo, as fotos obrigatórias e a assinatura. (#11)
11. **Resumo no atendimento**: depois de finalizado, mostrar no próprio atendimento um cartão com itens em atenção/problema,
    avarias e miniaturas das fotos, com "Ver completo". (#12)

## Sugestões de funcionalidade

### Alta

1. **Aviso de km**: comparar com o último km do veículo. Km menor que o anterior pede confirmação; salto muito grande
   (ex.: +20.000 km desde a última visita) pede uma segunda olhada. (#9)
2. **Medições já no modelo padrão**: o sistema já aceita medidas com mínimo e alerta (ex.: "Tensão com motor ligado
   [V min 13,5]"), mas o modelo padrão quase não usa. Incluir sulco dos pneus (mm, mín. 1,6, atenção abaixo de 3),
   calibragem (psi) e bateria (V). A situação é marcada sozinha pela medida e já vira sugestão de orçamento.
3. **Quem fez e quanto tempo levou**: registrar quem preencheu, início e fim. Aparece no PDF, na linha do tempo e permite
   medir o tempo médio de recepção.

### Média

4. **Modelos por tipo de veículo e serviço**: escolher o modelo automaticamente pelo tipo (carro, moto, utilitário) ou pelo
   motivo da visita (revisão, funilaria, elétrica), em vez de sempre o padrão.
5. **Assinatura do responsável pela oficina** junto com a do cliente, para o documento valer para os dois lados.
6. **Cliente pode comentar ao assinar pelo celular**: campo "algo a acrescentar?" antes de aceitar; o comentário vai para o
   check-list e avisa o balcão no sino.
7. **Repetir da última visita**: além das avarias antigas (já sugeridas), oferecer copiar pertences frequentes
   (ex.: "cadeirinha infantil") e itens que estavam em atenção, para conferir se continuam.

### Baixa

8. **Leitura automática da placa** pela foto da frente, conferindo com a placa do atendimento.
9. **Indicadores do check-list** em Relatórios: tempo médio de preenchimento, % com todas as fotos obrigatórias, avarias
   mais comuns e itens que mais viram orçamento.
10. **Lembrete de saída**: carro marcado como pronto sem check-list de saída iniciado gera aviso no painel.

## Situação

**Leva 1 implementada (12/12/2026):** modo foco (sem a barra inferior do app), rodapé fixo com pendências tocáveis e
botão "Próximo", barra de progresso com atalhos para cada seção, categorias que recolhem sozinhas ao serem concluídas
(com OK ou Ausente) e abrem a próxima, botões de situação com ícone e cor e borda colorida na linha, avisos em âmbar e
aviso de km (menor que o último registro ou salto acima de 20.000 km, com confirmação ao finalizar).

**Leva 2 implementada (12/12/2026):** modelo padrão das oficinas novas mede sulco dos 5 pneus (mm, mín. 1,6, atenção
abaixo de 3), calibragem (psi) e bateria (V, mín. 12, atenção abaixo de 12,4); a medida marca a situação sozinha. Oficinas
que já existiam mantêm o modelo e veem o botão "Incluir medições" em Ajustes › Modelos (o administrador confere e salva).
O check-list registra quem começou e quando (na primeira alteração, inclusive sem internet). Aparece no documento ("Check-list
feito por … · preenchido em 12 min"), na página pública e em Indicadores ("Tempo de recepção" e "Do check-list ao orçamento").

**Leva 3 implementada (12/12/2026):** respostas por item (acessórios e documentos com Presente/Ausente; fluidos, luzes e
medições sem "Ausente"; o modelo pode escolher com {presença}, {sem ausente} ou {todas}); "Tudo OK no que falta" no rodapé,
com confirmação e sem marcar medições que precisam de valor; desenho do carro em 5 vistas (cima, frente, traseira, esquerda,
direita), com a região certa em cada vista e o documento mostrando só as vistas com avaria; silhueta do ângulo nas fotos
obrigatórias; assinatura em tela cheia com Cancelar, Limpar e Pronto (tenta deitar a tela onde o aparelho permite).
Ficaram de fora: zoom por pinça no desenho (o zoom do navegador continua funcionando) e silhueta sobreposta na câmera
(a câmera do celular é aberta pelo sistema e não aceita sobreposição).

**Leva 4 implementada (12/12/2026):** no computador (tela larga), o check-list fica em duas colunas: os itens à esquerda e,
à direita, um resumo fixo com o progresso, contagem de OK/Atenção/Problema/Faltam, seções, pendências, "Tudo OK no que
falta" e o botão para o próximo passo. Depois de assinado, a tela principal do atendimento mostra um cartão-resumo com o que
pede atenção, as avarias com a região, até 6 fotos (avarias primeiro), o comentário do cliente e "Ver check-list completo".
O veículo ganhou o tipo (carro, moto, utilitário) e o modelo de check-list pode ser só para um tipo: no novo atendimento, o
modelo é escolhido pelo tipo e pelo relato (uma moto recebe o modelo de moto em vez do padrão), com um modelo pronto "Moto".
Modelos existentes continuam valendo para qualquer tipo. O responsável da oficina pode assinar junto com o cliente
(opcional; aparece no documento, na página do cliente e na página de assinatura pelo celular). Ao assinar pelo celular, o
cliente pode deixar um comentário: ele fica no check-list, na linha do tempo e no sino ("Check-list assinado com comentário").

## Ordem sugerida de implementação

1. Modo foco + rodapé com progresso e pendências tocáveis (design 1 e 4).
2. Seções recolhíveis com navegação (design 2).
3. Botões de situação com ícone/cor (design 3) e aviso de km (funcionalidade 1).
4. Medições no modelo padrão e registro de quem fez/tempo (funcionalidades 2 e 3).
5. Demais itens conforme a prioridade acima.

Os passos 1 a 3 mudam só a tela (sem alterar banco) e resolvem os problemas que mais atrasam a recepção.
