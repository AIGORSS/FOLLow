import type { Papel } from "@/lib/tipos";

/**
 * Permissões que o administrador liga ou desliga para cada atendente (tela Equipe).
 * O administrador sempre pode tudo; o mecânico nunca vê estas áreas.
 * O banco confere as mesmas regras (função public.tem_permissao).
 */
export const PERMISSOES = [
  {
    chave: "financeiro",
    coluna: "pode_ver_financeiro",
    rotulo: "Ver financeiro",
    descricao: "Tela Financeiro (contas a pagar, caixa) e faturamento no Painel",
  },
  {
    chave: "indicadores",
    coluna: "pode_ver_indicadores",
    rotulo: "Ver indicadores",
    descricao: "Tela Indicadores (faturamento, ticket médio, prazos)",
  },
  {
    chave: "precos",
    coluna: "pode_editar_precos",
    rotulo: "Alterar preços",
    descricao: "Mudar valores de serviços, custo e preço de peças, e excluir itens do catálogo",
  },
  {
    chave: "excluir",
    coluna: "pode_excluir_lancamentos",
    rotulo: "Excluir lançamentos",
    descricao: "Apagar despesas e pagamentos recebidos (fica registrado quem excluiu)",
  },
] as const;

export type Permissao = (typeof PERMISSOES)[number]["chave"];
export type ColunaPermissao = (typeof PERMISSOES)[number]["coluna"];
export type ColunasPermissao = Partial<Record<ColunaPermissao, boolean | null>>;
export type Permissoes = Record<Permissao, boolean>;

/** Valores para quem ainda não teve as permissões ajustadas (iguais aos padrões do banco). */
export const PADRAO_ATENDENTE: Record<ColunaPermissao, boolean> = {
  pode_ver_financeiro: true,
  pode_ver_indicadores: true,
  pode_editar_precos: true,
  pode_excluir_lancamentos: false,
};

export function permissoesDe(perfil: { papel: Papel } & ColunasPermissao): Permissoes {
  const r = {} as Permissoes;
  for (const p of PERMISSOES) {
    r[p.chave] =
      perfil.papel === "admin" ? true
      : perfil.papel === "atendente" ? (perfil[p.coluna] ?? PADRAO_ATENDENTE[p.coluna])
      : false;
  }
  return r;
}

/** Telas que somem do menu e da busca rápida para quem não tem a permissão. */
export function rotasSemPermissao(p: Permissoes): string[] {
  return [...(p.financeiro ? [] : ["/financeiro"]), ...(p.indicadores ? [] : ["/relatorios"])];
}

export const PRECO_TRAVADO = "Só o administrador (ou quem tem a permissão Alterar preços) muda este valor.";
