# AUTOSYN --- Documento Mestre do Projeto

## Briefing estratégico, visão do produto e requisitos iniciais para continuidade no Claude

**Versão:** 1.0\
**Data:** 09/12/2026\
**Idioma:** Português (Brasil)\
**Status:** Projeto em desenvolvimento; documento-base para alinhamento
entre estratégia empresarial, produto e tecnologia.

------------------------------------------------------------------------

# 1. Orientação para o Claude

Este documento reúne o contexto estratégico e funcional conhecido do
projeto AutoSyn. Use-o como fonte de contexto para continuar o
desenvolvimento do aplicativo/sistema.

## Instruções de trabalho

1.  Preserve a visão central do AutoSyn: uma plataforma de gestão e
    comunicação para oficinas mecânicas, centros automotivos e auto
    services.
2.  Priorize a jornada completa do veículo, desde a recepção e checklist
    de entrada até revisão final, entrega, checkout e encerramento da
    ordem de serviço.
3.  Não trate as quatro interfaces como quatro sistemas independentes.
    São experiências e permissões distintas sobre uma única plataforma e
    uma base de dados integrada.
4.  Diferencie claramente: conclusão técnica, liberação/entrega do
    veículo e regularização financeira/checkout.
5.  Não permita execução de serviços adicionais sem orçamento
    complementar e autorização do cliente.
6.  Registre histórico, responsáveis, datas, horários, versões de
    orçamento, evidências e decisões.
7.  Não invente decisões técnicas já tomadas. Quando uma informação
    estiver indefinida, sinalize como **PENDENTE DE DEFINIÇÃO** e
    proponha alternativas.
8.  Antes de alterar arquitetura ou funcionalidades já implementadas,
    inspecione o projeto existente e identifique o que já está pronto.
    Evite reconstruir ou substituir decisões sem necessidade.
9.  Construa primeiro um MVP sólido para automóveis. A solução para
    oficinas de motocicletas é uma expansão futura, não deve desviar o
    foco inicial.
10. Mantenha documentação atualizada: requisitos, decisões, fluxos,
    modelo de dados, testes e roadmap.

------------------------------------------------------------------------

# 2. Resumo executivo

**AutoSyn** é o nome de trabalho de uma plataforma de gestão e
comunicação para negócios de manutenção automotiva.

A proposta é conectar, em um único ambiente digital, quatro públicos: -
Cliente; - Mecânico/técnico; - Atendente/consultor de serviços; -
Gestor.

A principal dor que o produto pretende resolver é a comunicação
fragmentada entre oficina e cliente, frequentemente dependente de
ligações telefônicas e mensagens dispersas. O cliente pode estar
trabalhando, em reunião ou indisponível para atender. Isso atrasa
aprovações, mantém veículos parados e gera retrabalho.

A AutoSyn pretende digitalizar e organizar a jornada inteira: 1.
Recepção e cadastro do veículo; 2. Checklist de entrada com fotos,
vídeos e marcação visual de avarias; 3. Diagnóstico técnico; 4.
Composição do orçamento; 5. Envio e aprovação digital pelo cliente; 6.
Execução dos serviços autorizados; 7. Revisão e checklist final de
saída; 8. Apresentação e entrega do veículo; 9. Checkout, registro do
pagamento e encerramento da ordem de serviço; 10. Formação de histórico
e indicadores operacionais.

**Proposta de valor:** conectar oficinas e clientes por meio de uma
experiência digital que integra inspeção veicular, diagnóstico,
orçamento, aprovação e acompanhamento dos serviços, tornando os
processos mais transparentes, organizados e eficientes.

**Posicionamento sugerido:** plataforma inteligente de gestão e
comunicação automotiva.

**Frase de marca em avaliação:** "A oficina conectada ao cliente, em
cada etapa."

------------------------------------------------------------------------

# 3. Estrutura organizacional do projeto

O projeto está organizado em três frentes/pastas principais. Essa
separação deve ser preservada na documentação e no planejamento.

## 01 --- Desenvolvimento do Sistema

Abrange produto e tecnologia: - Requisitos funcionais e regras de
negócio; - Arquitetura e estrutura do sistema; - Interfaces e
experiência do usuário (UX/UI); - Fluxogramas e jornadas operacionais; -
Módulos e funcionalidades; - Integrações e notificações; - Banco de
dados e segurança/LGPD; - MVP e cronograma de desenvolvimento; - Testes,
correções e homologação; - Versões e atualizações.

## 02 --- Estratégia Empresarial e Comercial

Abrange a empresa e o mercado: - Identidade e posicionamento da marca; -
Modelo de negócio e proposta de valor; - Pesquisa de mercado e
concorrência; - Público-alvo e perfil dos clientes; - Estratégia de
preços e planos; - Planejamento financeiro e custos; - Marketing e
divulgação; - Estratégia de vendas e prospecção; - Implantação,
treinamento e suporte; - Parcerias comerciais e expansão; - Indicadores
comerciais e metas; - Expansão futura AutoSyn Motos.

## 03 --- Planejamento Integrado e Documentos Compartilhados

É a ponte entre produto/tecnologia e negócio: - Visão geral e propósito
do AutoSyn; - Planejamento estratégico integrado; - Roadmap e evolução
do produto; - Priorização de funcionalidades; - Pesquisa e feedback dos
clientes; - Validação do produto no mercado; - Decisões estratégicas e
seus impactos; - Relatórios de acompanhamento; - Metas e indicadores
integrados; - Oportunidades de melhoria e expansão.

**Regra de governança:** necessidades identificadas comercialmente que
impliquem mudanças no produto devem ser registradas na pasta 03 e então
priorizadas na pasta 01. Limitações técnicas que afetem preço,
posicionamento ou estratégia também devem ser registradas na pasta 03 e
avaliadas na pasta 02.

------------------------------------------------------------------------

# 4. Marca e posicionamento

## 4.1 Nome

Nome escolhido para continuidade do projeto: **AutoSyn**.

A grafia de trabalho é "AutoSyn". O nome combina: - **Auto:** universo
automotivo, veículos, oficinas e serviços; - **Syn:** referência a
sincronização, integração, comunicação e atualização.

O nome ainda precisa passar por pesquisa de anterioridade e avaliação
jurídica. Não afirmar que está disponível ou registrado. Verificar: -
INPI, incluindo marcas semelhantes fonética e visualmente; - Domínios; -
Redes sociais; - Possíveis conflitos em software e serviços automotivos.

## 4.2 Público-alvo inicial

Prioridade: 1. Oficinas mecânicas; 2. Centros automotivos; 3. Auto
services.

Público futuro: - Oficinas especializadas em motocicletas, por meio de
uma possível linha/produto **AutoSyn Motos**.

A expansão para motos só deve ser planejada após validação e
consolidação da solução principal para automóveis.

## 4.3 Missão proposta

Transformar a gestão e a comunicação no setor automotivo por meio de
soluções tecnológicas que conectam clientes, profissionais e empresas,
proporcionando transparência, eficiência e melhores experiências em cada
etapa do serviço.

## 4.4 Visão proposta

Ser reconhecida como uma plataforma de referência em gestão automotiva,
oferecendo soluções tecnológicas inovadoras que contribuam para a
evolução e o crescimento sustentável das empresas do setor.

## 4.5 Valores propostos

-   Inovação: buscar continuamente soluções que facilitem a gestão;
-   Transparência: promover relações claras e confiáveis;
-   Eficiência: simplificar processos e otimizar resultados;
-   Conectividade: integrar pessoas, informações e operações;
-   Comprometimento: colocar as necessidades dos clientes no centro das
    decisões;
-   Evolução contínua: melhorar produtos, serviços e experiências;
-   Segurança: valorizar proteção e confiabilidade das informações.

## 4.6 Identidade visual --- direção inicial, ainda não definitiva

Personalidade desejada: - Tecnológica; - Minimalista; - Profissional; -
Confiável; - Moderna; - Fácil de aplicar em software, celular, site e
materiais comerciais.

Paleta inicial sugerida: - Azul-marinho: `#142D43` --- confiança,
tecnologia e profissionalismo; - Verde-turquesa: `#19A88A` ---
integração, inovação e evolução; - Grafite: `#263746` --- modernidade; -
Cinza-claro: `#F1F4F7` --- clareza e organização.

Direção de símbolo: - Elemento de sincronização/conectividade; -
Referência automotiva sutil, sem depender de ilustrações clichês de
carros, pistões ou chaves; - Tipografia moderna e legível; - Símbolo
reconhecível em ícone de aplicativo.

Slogan em avaliação: **"Tudo conectado. Sua oficina em movimento."**

Outras possibilidades já consideradas: - "Tecnologia que conecta." - "A
oficina conectada ao cliente, em cada etapa." - "Conectando gestão,
pessoas e resultados."

A identidade visual precisa ser validada e formalizada em manual de
marca. Não considerar logotipo, paleta ou slogan como definitivamente
aprovados até decisão explícita.

------------------------------------------------------------------------

# 5. Problema e oportunidade

## 5.1 Problema central

A comunicação entre oficina e cliente costuma depender de telefonemas e
conversas dispersas em aplicativos de mensagens. O cliente pode estar
indisponível, o orçamento demora a ser aprovado e o veículo fica
aguardando uma decisão.

## 5.2 Problemas complementares

-   Checklists manuais, incompletos ou sem evidências organizadas;
-   Dificuldade de documentar avarias preexistentes;
-   Orçamentos técnicos e comerciais separados;
-   Falta de clareza sobre o que foi aprovado ou recusado;
-   Serviços adicionais sem um fluxo formal de autorização;
-   Falta de acompanhamento do andamento do reparo;
-   Ausência de revisão padronizada antes da entrega;
-   Fechamento financeiro e operacional pouco integrado;
-   Falta de dados confiáveis sobre tempos, produtividade e ocupação da
    oficina.

## 5.3 Resultado pretendido

-   Menos dependência de ligações para aprovações rotineiras;
-   Comunicação assíncrona e rastreável;
-   Mais transparência para o cliente;
-   Evidências da condição do veículo na entrada e na saída;
-   Orçamentos organizados por serviço e peça;
-   Autorizações registradas;
-   Melhor acompanhamento da execução;
-   Histórico completo do veículo;
-   Dados para indicadores e planejamento de capacidade.

A tecnologia não deve eliminar o contato humano. O consultor continua
podendo conversar com o cliente quando necessário.

------------------------------------------------------------------------

# 6. Conceito funcional da plataforma

A AutoSyn deve ser uma única plataforma com quatro experiências de
acesso e permissões distintas, integradas aos mesmos registros.

## 6.1 Interface Cliente

Objetivos: - Consultar seus veículos e ordens de serviço; - Visualizar
checklist de entrada e saída; - Acessar fotos, vídeos e marcações de
avarias; - Consultar diagnóstico e orçamento; - Aprovar ou recusar
serviços individualmente; - Consultar prioridades e recomendações; -
Acompanhar andamento do serviço; - Consultar valores e situação do
pagamento; - Confirmar recebimento do veículo; - Consultar histórico de
serviços.

Recomendação de experiência: permitir acesso por link seguro e
responsivo, sem obrigar instalação de aplicativo. Um aplicativo próprio
pode ser considerado posteriormente.

## 6.2 Interface Mecânico/Técnico

Objetivos: - Visualizar veículos e ordens atribuídas; - Realizar
checklist e inspeção; - Registrar diagnóstico; - Selecionar grupos e
subgrupos de serviços; - Identificar peças e quantidades; - Informar
prioridade e observações; - Anexar evidências; - Consultar quais
serviços foram autorizados; - Atualizar status e tempos de execução; -
Registrar conclusão técnica; - Realizar ou apoiar checklist final,
conforme permissão.

Regra: o mecânico deve visualizar claramente serviços autorizados,
recusados, pendentes de aprovação e adicionais ainda não autorizados.

## 6.3 Interface Atendente/Consultor

Objetivos: - Cadastrar clientes e veículos; - Abrir ordens de serviço; -
Conduzir recepção e checklist, conforme permissão; - Receber diagnóstico
técnico; - Montar cotação comercial; - Selecionar marcas, fornecedores,
quantidades e preços; - Compor mão de obra e valores; - Enviar orçamento
ao cliente; - Acompanhar aprovações e recusas; - Gerenciar
comunicação; - Preparar entrega; - Realizar checkout e registrar
pagamento, conforme permissão.

## 6.4 Interface Gestor

Objetivos: - Visualizar ordens e status; - Gerenciar usuários e
permissões; - Acompanhar produtividade; - Visualizar indicadores; -
Acompanhar tempos e capacidade; - Monitorar aprovações, pendências e
retrabalhos; - Autorizar exceções comerciais/financeiras conforme
política da oficina; - Consultar histórico e relatórios.

------------------------------------------------------------------------

# 7. Jornada operacional completa do veículo

A jornada deve começar na recepção/check-in e só terminar após revisão
final, entrega e checkout, com tratamento explícito de exceções.

## Etapa 1 --- Recepção e abertura da ordem de serviço

Dados previstos: - Cliente e contato; - Veículo: marca, modelo, versão,
ano, placa e identificação aplicável; - Quilometragem de entrada; - Data
e hora; - Motivo da visita/reclamação do cliente; - Responsável pelo
recebimento; - Ordem de serviço vinculada ao cliente e veículo.

## Etapa 2 --- Checklist de entrada

Recursos: - Representação visual do veículo, idealmente com diferentes
vistas; - Marcação de localização de avarias; - Tipos de ocorrência:
arranhão, amassado, trinca, quebra, dano ou observação; - Fotos e
vídeos; - Observações; - Quilometragem e dados de entrada; -
Identificação do responsável; - Confirmação do cliente presencial ou
digital.

Cenário: veículo entregue por guincho ou sem presença do cliente. A
oficina registra as evidências, envia o checklist por meio digital e
aguarda confirmação. A ausência de confirmação deve permanecer explícita
no registro; não pode ser convertida automaticamente em aceite.

Recomendação: preservar arquivos originais, data/hora, responsável e
histórico de alterações. Criar checklist de entrada e checklist de saída
comparáveis.

## Etapa 3 --- Diagnóstico técnico

O mecânico inspeciona o veículo e registra: - Sintoma/reclamação; -
Diagnóstico; - Grupo de serviço; - Subgrupo/componente; - Peças
necessárias; - Quantidade; - Mão de obra ou serviço; - Prioridade; -
Observações e evidências.

### Estrutura hierárquica ilustrativa de serviços

Grupo: **Suspensão** - Amortecedores; - Bieletas; - Buchas; -
Bandejas; - Terminais; - Braços axiais.

Outros grupos possíveis: - Freios; - Sistema elétrico; - Motor; -
Transmissão; - Ar-condicionado; - Direção.

O catálogo deve ser configurável por oficina. Deve permitir itens
personalizados e evolução do catálogo.

## Etapa 4 --- Priorização

Classificação proposta: - **Alta:** requer intervenção imediata ou
orientação urgente por questão de segurança/risco; - **Média:**
recomendado realizar em breve para evitar agravamento; - **Baixa:**
programável/preventivo.

A prioridade é definida por profissional responsável e deve ter
justificativa. O sistema não deve declarar automaticamente que o veículo
é seguro ou inseguro sem avaliação técnica apropriada.

## Etapa 5 --- Cotação e composição comercial

O consultor recebe o diagnóstico técnico e complementa: - Peça; -
Marca; - Fornecedor, se aplicável; - Quantidade; - Preço unitário; - Mão
de obra; - Descontos; - Condições comerciais; - Total por serviço e
total geral.

Deve ser possível apresentar alternativas de marcas/preços, quando a
oficina desejar.

## Etapa 6 --- Envio e aprovação digital

O cliente recebe notificação/link seguro e pode: - Consultar checklist e
evidências; - Consultar diagnóstico; - Consultar serviços, peças, marcas
e valores; - Aprovar ou recusar cada serviço; - Consultar prioridades; -
Registrar decisão; - Consultar recomendações de serviços futuros.

Cada decisão precisa registrar usuário/identificação, data/hora, versão
do orçamento e itens aceitos/recusados.

Exemplo ilustrativo: - Suspensão: aprovado; - Sistema elétrico:
recusado; - Ar-condicionado: não aprovado agora, sugerido para
agendamento futuro.

As aprovações devem ser individuais por serviço, mas o sistema pode
oferecer uma ação para aprovar todos, desde que os itens e valores
estejam claros.

## Etapa 7 --- Execução

O mecânico recebe apenas a lista clara dos serviços autorizados para
execução. - Atualizar status; - Registrar início e término; - Registrar
responsável; - Registrar peças efetivamente utilizadas; - Registrar
observações e evidências; - Medir tempos de execução; - Registrar
interrupções e motivos, se aplicável.

### Serviços adicionais

Se surgir necessidade de serviço não contemplado no orçamento
aprovado: 1. Registrar novo diagnóstico; 2. Preparar orçamento
complementar; 3. Enviar ao cliente; 4. Aguardar autorização; 5. Só então
liberar o serviço adicional para execução.

Serviço recusado não pode ser executado sem nova autorização.

## Etapa 8 --- Revisão final e checklist de saída

Esta etapa é obrigatória antes da liberação para entrega. - Conferir
todos os serviços autorizados e executados; - Verificar itens
reparados/substituídos; - Registrar quilometragem de saída; - Registrar
fotos/vídeos quando aplicável; - Conferir condições gerais do veículo; -
Registrar observações; - Identificar responsável pela revisão; -
Registrar data/hora e resultado.

Se houver pendência, o veículo não deve avançar automaticamente para
"Pronto para entrega". A pendência deve ser corrigida ou formalmente
tratada, com trilha de auditoria e política de exceção definida pela
oficina.

## Etapa 9 --- Preparação e entrega

O consultor prepara a entrega e apresenta: - Resumo dos serviços
realizados; - Peças substituídas e marcas; - Valores finais; - Checklist
de entrada e saída; - Evidências; - Recomendações futuras.

O cliente confere o veículo e confirma o recebimento digitalmente.
Registrar data/hora e responsável. Definir procedimento alternativo para
representante autorizado.

## Etapa 10 --- Checkout e pagamento

O checkout fecha a parte financeira e operacional. Funcionalidades: -
Conferência do valor final; - Descontos autorizados; - Formas de
pagamento configuráveis: Pix, dinheiro, cartão de crédito, cartão de
débito, transferência e outras; - Registro de pagamento integral ou
parcial; - Registro de saldo pendente; - Condição de crédito/faturamento
autorizada; - Comprovante/recibo e integração fiscal, se aplicável; -
Confirmação da entrega; - Encerramento da OS.

### Regra essencial de encerramento

A OS só recebe status "Encerrada" quando: - Serviços autorizados estão
concluídos ou formalmente tratados; - Checklist final foi validado; -
Entrega foi confirmada; - Situação financeira está regularizada ou
existe condição de crédito/faturamento formalmente autorizada pelo
gestor, conforme política da oficina.

Não confundir encerramento operacional com quitação financeira. Se
houver pagamento parcial ou crédito autorizado, registrar saldo em
aberto e manter visibilidade da pendência financeira.

## Etapa 11 --- Histórico e indicadores

Ao encerrar, todos os dados devem alimentar o histórico do veículo e da
OS: - Checklists; - Fotos e vídeos; - Diagnósticos; - Orçamentos e
versões; - Autorizações e recusas; - Serviços executados; - Peças
utilizadas; - Tempos; - Revisão final; - Entrega; - Pagamentos e
saldos; - Responsáveis e eventos.

------------------------------------------------------------------------

# 8. Fluxograma de referência

``` mermaid
flowchart TD
    A([Chegada do veículo]) --> B[Cadastro do cliente e veículo]
    B --> C[Abertura da OS]
    C --> D[Checklist de entrada: fotos, vídeos e avarias]
    D --> E{Cliente presente?}
    E -->|Sim| F[Cliente confere e confirma]
    E -->|Não| G[Enviar checklist digital]
    G --> H[Cliente analisa e responde]
    H --> I{Checklist confirmado?}
    F --> I
    I -->|Não| D
    I -->|Sim| J[Diagnóstico do mecânico]
    J --> K[Selecionar grupos, peças e serviços]
    K --> L[Classificar prioridades]
    L --> M[Consultor compõe cotação]
    M --> N[Enviar orçamento ao cliente]
    N --> O{Cliente aprovou?}
    O -->|Não| P[Registrar recusas e serviços futuros]
    P --> Q{Há serviço autorizado?}
    Q -->|Não| R[Registrar atendimento sem execução/retorno]
    Q -->|Sim| S[Preparar execução]
    O -->|Sim| S
    S --> T[Executar serviços autorizados]
    T --> U{Surgiu serviço adicional?}
    U -->|Sim| V[Registrar diagnóstico e orçamento complementar]
    V --> W[Enviar para aprovação]
    W --> X{Cliente autorizou?}
    X -->|Sim| T
    X -->|Não| Y[Registrar recusa e continuar autorizados]
    Y --> T
    U -->|Não| Z{Todos os autorizados concluídos?}
    Z -->|Não| T
    Z -->|Sim| AA[Checklist final de saída]
    AA --> AB{Checklist final aprovado?}
    AB -->|Não| AC[Registrar pendência e corrigir]
    AC --> AA
    AB -->|Sim| AD[Preparar entrega e valor final]
    AD --> AE[Apresentar veículo e serviços ao cliente]
    AE --> AF[Cliente confirma recebimento]
    AF --> AG[Checkout e registro de pagamento]
    AG --> AH{Pagamento regularizado ou condição autorizada?}
    AH -->|Não| AI[Registrar pendência e solicitar regularização]
    AI --> AG
    AH -->|Sim| AJ[Registrar entrega e encerrar OS]
    AJ --> AK[Atualizar histórico e indicadores]
    AK --> AL([OS encerrada])
    R --> AK
```

**Observação de modelagem:** o caminho "nenhum serviço aprovado" precisa
ser definido pelo negócio. Pode haver encerramento sem execução,
cobrança de diagnóstico quando previamente informada e autorizada, ou
retorno/agendamento. Não assumir cobrança automática.

------------------------------------------------------------------------

# 9. Status sugeridos da ordem de serviço

Status principais: 1. Recebido; 2. Em checklist de entrada; 3. Em
diagnóstico; 4. Aguardando orçamento; 5. Aguardando aprovação; 6.
Aprovado para execução; 7. Em execução; 8. Em revisão final; 9. Pronto
para entrega; 10. Em checkout; 11. Encerrado.

Situações complementares que podem funcionar como flags/substatus: -
Aguardando peça; - Aguardando cliente; - Serviço adicional pendente de
aprovação; - Serviço parcialmente executado; - Serviço recusado; -
Retorno agendado; - Pendência técnica; - Pagamento parcial; - Saldo em
aberto; - Crédito/faturamento autorizado.

Evitar criar status principal demais. Separar o estado da OS, o estado
de cada serviço e o estado financeiro.

------------------------------------------------------------------------

# 10. Regras de negócio e controles críticos

  -----------------------------------------------------------------------
  Regra                               Comportamento esperado
  ----------------------------------- -----------------------------------
  Confirmação do checklist            Registrar confirmação, data, hora e
                                      responsável; ausência de resposta
                                      não significa aceite

  Aprovação do orçamento              Autorizações por serviço e por
                                      versão do orçamento

  Alteração de orçamento              Nova versão e nova aprovação dos
                                      itens alterados

  Serviço adicional                   Exigir orçamento complementar e
                                      autorização antes da execução

  Serviço recusado                    Bloquear execução sem nova
                                      autorização

  Checklist final                     Obrigatório antes de "Pronto para
                                      entrega"

  Pendência técnica                   Bloquear avanço automático até
                                      resolução/tratamento formal

  Entrega                             Registrar confirmação do cliente ou
                                      representante autorizado

  Pagamento                           Registrar valor, método, data,
                                      status e comprovante quando
                                      aplicável

  Pagamento parcial                   Manter saldo em aberto e status
                                      financeiro correspondente

  Exceção financeira                  Exigir permissão e justificativa de
                                      gestor

  Encerramento                        Validar requisitos operacionais e
                                      financeiros

  Histórico                           Preservar eventos, responsáveis e
                                      versões; não sobrescrever
                                      autorizações anteriores
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 11. Indicadores e inteligência operacional

A AutoSyn deve capturar dados desde o MVP, mesmo que os dashboards
avançados sejam lançados depois.

Indicadores candidatos: - Tempo médio de checklist de entrada; - Tempo
de diagnóstico; - Tempo para composição do orçamento; - Tempo de espera
pela aprovação; - Taxa de aprovação por serviço e por orçamento; - Tempo
de execução por tipo de serviço; - Tempo por mecânico; - Tempo de espera
por peças; - Tempo total de permanência do veículo; - Taxa de
retrabalho; - Ocupação de elevadores/boxes; - Serviços por mecânico; -
Valor orçado versus aprovado; - Valores recebidos e saldos em aberto.

## 11.1 Agendamento inteligente --- evolução futura

A visão futura é estimar a duração dos serviços a partir do histórico
real da oficina e sugerir horários conforme capacidade operacional.

Exemplo ilustrativo: - Serviço: troca de amortecedores dianteiros; -
Duração estimada: 1h20; - Verificar profissional disponível; - Verificar
elevador/box disponível; - Verificar disponibilidade das peças; -
Considerar preparação, movimentação, inspeção final e pausas; - Sugerir
janela de agendamento.

Não liberar automaticamente um elevador apenas com base na duração
média. O planejamento deve considerar recursos, pausas, buffers e
incerteza. Exibir estimativa como previsão, não garantia.

------------------------------------------------------------------------

# 12. MVP --- priorização inicial

## Essencial para primeira versão

-   Cadastro de clientes e veículos;
-   Ordem de serviço;
-   Checklist de entrada com fotos e marcações;
-   Diagnóstico por grupos/subgrupos;
-   Registro de peças e mão de obra;
-   Cotação comercial;
-   Orçamento digital;
-   Aprovação/recusa individual de serviços;
-   Notificações e atualização de status;
-   Controle de serviços autorizados;
-   Registro de execução;
-   Checklist final;
-   Entrega e confirmação;
-   Checkout e registro financeiro básico;
-   Histórico da OS e do veículo;
-   Controle de acesso por perfil.

## Fase posterior

-   Painel avançado de indicadores;
-   Agendamento de retornos;
-   Gestão de estoque mais completa;
-   Integrações financeiras/fiscais;
-   Automação de comunicação avançada;
-   Agendamento por capacidade;
-   Previsões baseadas em histórico;
-   Recursos adicionais de CRM e retenção.

------------------------------------------------------------------------

# 13. Segurança, privacidade e confiabilidade

Considerar desde o desenho: - LGPD e minimização de dados; - Controle de
acesso por perfil e por oficina/empresa; - Isolamento dos dados entre
empresas clientes (multi-tenant, se SaaS); - Acesso do cliente somente
aos próprios veículos/OS; - Links de aprovação seguros, com expiração e
controle de acesso; - Registro de data/hora e identidade nas
aprovações; - Trilha de auditoria; - Armazenamento seguro de fotos e
vídeos; - Política de retenção e exclusão de dados; - Backup e
recuperação; - Criptografia em trânsito e, quando apropriado, em
repouso; - Não permitir alteração silenciosa de orçamento aprovado; -
Logs de acesso e alterações; - Plano para falhas de conexão e operação
em rede instável.

A confirmação eletrônica deve ter evidências adequadas ao risco e ao
processo. Não presumir que um simples clique atende a todos os
requisitos legais. Avaliar termos, consentimentos, avisos e documentos
com orientação jurídica.

------------------------------------------------------------------------

# 14. Roadmap estratégico

## Frente 1 --- Fundação e produto

-   Consolidar requisitos;
-   Auditar o que já está implementado;
-   Validar arquitetura;
-   Fechar fluxos e permissões;
-   Definir modelo de dados;
-   Implementar e testar o MVP.

## Frente 2 --- Validação comercial

-   Entrevistar oficinas mecânicas, centros automotivos e auto services;
-   Validar dores e disposição a pagar;
-   Testar jornada com oficinas piloto;
-   Medir tempo de aprovação, adesão e redução de retrabalho;
-   Ajustar experiência do produto.

## Frente 3 --- Lançamento e crescimento

-   Definir planos e preços;
-   Estruturar onboarding;
-   Criar materiais comerciais;
-   Implantar suporte;
-   Desenvolver processo de prospecção e retenção;
-   Acompanhar indicadores de aquisição e uso.

## Frente 4 --- Inteligência operacional

-   Dashboards;
-   Métricas históricas;
-   Estimativa de duração;
-   Planejamento de capacidade;
-   Sugestão de agendamento.

## Frente 5 --- Expansão futura: AutoSyn Motos

**Status: backlog estratégico futuro.** Iniciar somente após validação e
consolidação do produto principal para automóveis. Possíveis
atividades: - Pesquisa específica com oficinas de motocicletas; - Mapear
diferenças de cadastro e identificação de motos; - Criar checklists
específicos; - Adaptar grupos de serviços e componentes; - Adaptar fluxo
de orçamento e execução; - Validar piloto com oficinas de motos.

Não definir data de lançamento antes da validação do mercado e da
maturidade do produto principal.

------------------------------------------------------------------------

# 15. Decisões ainda pendentes

Claude deve manter uma lista viva destas questões e não presumir
respostas.

## Produto e operação

-   O cliente acessará somente por link web/PWA ou também haverá
    aplicativo nativo?
-   O checklist visual usará imagem 2D, modelo 3D ou ambos? Qual solução
    é viável para o MVP?
-   Quais campos serão obrigatórios no checklist?
-   Quem pode confirmar o checklist quando o cliente não está presente?
-   Qual será o fluxo de diagnóstico sem orçamento aprovado?
-   Como registrar cobrança de diagnóstico, se houver?
-   Como tratar veículo liberado com pendência técnica?
-   Quem pode autorizar exceção ao bloqueio de entrega?
-   Como será o processo de representante autorizado retirar o veículo?
-   O pagamento será apenas registrado ou haverá integração com
    gateway/adquirente?
-   Haverá integração fiscal/nota fiscal?
-   Como será o controle de estoque e reserva de peças?
-   Como serão calculados os tempos: tempo corrido, tempo ativo, pausas
    e espera?
-   Quais notificações serão enviadas e por quais canais?

## Comercial e empresa

-   Nome AutoSyn está sujeito à pesquisa de marca e disponibilidade;
-   Slogan definitivo;
-   Logotipo e manual de identidade;
-   Modelo SaaS e planos;
-   Precificação;
-   Custos de infraestrutura e suporte;
-   Política de implantação e treinamento;
-   Estratégia de aquisição de clientes;
-   Metas e indicadores comerciais.

------------------------------------------------------------------------

# 16. Instruções para a próxima sessão de trabalho

Ao receber este documento:

1.  Leia e resuma o estado do projeto;
2.  Inspecione o repositório/código atual antes de propor alterações;
3.  Faça um diagnóstico do que já existe versus os requisitos deste
    documento;
4.  Monte uma matriz com: requisito, situação atual, lacuna, prioridade
    e dependências;
5.  Identifique riscos de arquitetura e de fluxo;
6.  Não implemente tudo de uma vez sem plano;
7.  Proponha um plano incremental, começando pelas lacunas críticas do
    MVP;
8.  Atualize a documentação do projeto e registre decisões;
9.  Preserve o que já está funcionando;
10. Apresente dúvidas bloqueadoras de forma objetiva, sem perguntar
    novamente o que já está definido neste documento.

## Resultado esperado da primeira análise do Claude

-   Resumo da arquitetura atual;
-   Mapa das telas e módulos existentes;
-   Matriz de aderência aos requisitos;
-   Fluxos que precisam ser ajustados;
-   Entidades e relacionamentos de dados necessários;
-   Lista de riscos;
-   Plano de implementação por etapas;
-   Próxima tarefa técnica recomendada.

------------------------------------------------------------------------

# 17. Princípio central do AutoSyn

**A ordem de serviço começa na entrada do veículo e só termina depois da
revisão final, da entrega e do checkout, com todas as autorizações,
evidências, eventos e informações financeiras devidamente registrados.**

A AutoSyn não é apenas um cadastro de veículos ou um emissor de
orçamentos. É uma plataforma integrada para organizar a jornada do
veículo, melhorar a comunicação entre oficina e cliente e transformar
dados operacionais em inteligência para o negócio.

**Fim do documento mestre.**
