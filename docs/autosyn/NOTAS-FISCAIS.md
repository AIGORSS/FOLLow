# Notas fiscais no AutoSyn

## Modelo escolhido: duas notas separadas por atendimento

| Nota | O que entra | Imposto | Quem recebe |
|---|---|---|---|
| **NFS-e** (nota de serviço) | Mão de obra | ISS | Prefeitura (padrão nacional desde 2026) |
| **NF-e** (nota de peças) | Peças e mercadorias | ICMS | Sefaz do estado |

A nota conjugada (serviço + peças numa só) depende de convênio entre a Sefaz e a
prefeitura, que quase nenhum município tem. Por isso o AutoSyn emite as duas separadas.

A emissão vai usar um provedor de API fiscal (Focus NFe, NFE.io, PlugNotas, Nuvem Fiscal etc.).
O **certificado digital A1 fica no provedor**, nunca no AutoSyn.

## Etapa 1: dados fiscais (pronta)

### Oficina: `Ajustes > Dados fiscais` (só administrador)
Tabela `fiscal_oficinas` (1 linha por oficina; a equipe lê, só o admin grava):

- Empresa: razão social, inscrição estadual, inscrição municipal, regime tributário, CNAE.
  O CNPJ continua em *Dados da oficina*.
- Endereço fiscal separado em campos, com **código IBGE** do município. O botão *Buscar CEP*
  preenche tudo pelo ViaCEP. O banco confere se o código IBGE é da UF escolhida.
- Padrões da NFS-e: item da LC 116 (14.01), código de tributação nacional (14.01.01),
  NBS (1.2001.31.00), alíquota do ISS (0 a 5%), ISS retido.
- Padrões da NF-e: CFOP dentro/fora do estado (5102/5405, 6102/6404), CST ou CSOSN
  (CSOSN no Simples/MEI, CST nos demais; o app confere), série e próximo número.
- Ambiente: homologação (teste, padrão) ou produção.

A tela mostra se cada nota está pronta e o que falta, e quantas peças ativas estão sem NCM ou origem.

### Peças: seção *Dados fiscais* no cadastro
Colunas novas em `pecas`: `ncm` (8 dígitos), `cest` (7), `origem` (0 a 8), `cfop` e
`cst_csosn` (em branco usam o padrão da oficina), `unidade` (em branco: UN) e `gtin`
(dígito verificador conferido; em branco sai como SEM GTIN).

A lista de peças tem o filtro `?fiscal=pendente`. A etiqueta *Sem dados fiscais* só aparece
depois que a oficina começa a preencher os dados fiscais, para não poluir a lista de quem
não emite nota.

Regras e pendências: `src/lib/fiscal.ts` (testes em `src/lib/fiscal.test.ts`).

## Próximas etapas

1. Cliente como tomador/destinatário: endereço estruturado e IE do cliente PJ.
2. Escolher o provedor e cadastrar a oficina nele (certificado A1 enviado direto ao provedor).
3. Emissão no atendimento: botões *Emitir nota de serviço* e *Emitir nota de peças*,
   tabela de notas com situação, PDF/XML, cancelamento e carta de correção.
4. Campos da reforma tributária (IBS/CBS) conforme o provedor passar a exigir.
