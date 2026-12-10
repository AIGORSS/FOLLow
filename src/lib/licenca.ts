/** Licenças das oficinas: nomes, cores e textos usados no painel da plataforma e no app. */

export type EstadoLicenca = "teste" | "ativa" | "vencendo" | "carencia" | "somente_leitura" | "bloqueada";
export type Modulo = "financeiro" | "estoque" | "agenda_online" | "pos_venda" | "indicadores";
export type Cor = "cinza" | "laranja" | "verde" | "vermelho";

export const MODULOS: { valor: Modulo; rotulo: string; descricao: string }[] = [
  { valor: "financeiro", rotulo: "Financeiro", descricao: "Contas a pagar, fluxo de caixa e comissões" },
  { valor: "estoque", rotulo: "Estoque", descricao: "Saldo de peças, mínimo e pedido ao fornecedor" },
  { valor: "agenda_online", rotulo: "Agenda online", descricao: "Link para o cliente pedir horário" },
  { valor: "pos_venda", rotulo: "Pós-venda", descricao: "Revisões, pesquisa de satisfação e garantias" },
  { valor: "indicadores", rotulo: "Indicadores", descricao: "Relatórios e metas" },
];
export const TODOS_MODULOS = MODULOS.map((m) => m.valor);
export const NOME_MODULO = Object.fromEntries(MODULOS.map((m) => [m.valor, m.rotulo])) as Record<Modulo, string>;

/** Página do app que pertence a cada módulo (para esconder do menu e bloquear a tela). */
export const ROTA_MODULO: Record<string, Modulo> = {
  "/financeiro": "financeiro",
  "/estoque": "estoque",
  "/pos-venda": "pos_venda",
  "/relatorios": "indicadores",
};

export const ESTADOS: Record<EstadoLicenca, { rotulo: string; cor: Cor }> = {
  teste: { rotulo: "Em teste", cor: "laranja" },
  ativa: { rotulo: "Em dia", cor: "verde" },
  vencendo: { rotulo: "Vencendo", cor: "laranja" },
  carencia: { rotulo: "Vencida (carência)", cor: "vermelho" },
  somente_leitura: { rotulo: "Só consulta", cor: "vermelho" },
  bloqueada: { rotulo: "Bloqueada", cor: "vermelho" },
};

export const FORMAS_PAGAMENTO = [
  { valor: "pix", rotulo: "Pix" },
  { valor: "boleto", rotulo: "Boleto" },
  { valor: "cartao", rotulo: "Cartão" },
  { valor: "transferencia", rotulo: "Transferência" },
  { valor: "dinheiro", rotulo: "Dinheiro" },
  { valor: "outro", rotulo: "Outro" },
] as const;

export const dataBR = (iso: string | null | undefined) =>
  iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "—";

/** "vence hoje", "vence em 3 dias", "venceu há 2 dias", "sem vencimento". */
export function prazoTexto(dias: number | null | undefined): string {
  if (dias == null) return "sem vencimento";
  if (dias === 0) return "vence hoje";
  if (dias === 1) return "vence amanhã";
  if (dias > 1) return `vence em ${dias} dias`;
  if (dias === -1) return "venceu ontem";
  return `venceu há ${-dias} dias`;
}

/** Limite: "3 de 5", "3 · sem limite". */
export const usoTexto = (uso: number, limite: number | null | undefined, unidade = "") =>
  limite == null ? `${uso}${unidade} · sem limite` : `${uso}${unidade} de ${limite}${unidade}`;

export const usoPct = (uso: number, limite: number | null | undefined) =>
  limite == null || limite <= 0 ? 0 : Math.min(100, Math.round((uso / limite) * 100));

export type MinhaLicenca = {
  estado: EstadoLicenca;
  ate: string | null;
  dias: number | null;
  em_teste: boolean;
  carencia_ate: string | null;
  plano: string | null;
  modulos: Modulo[];
  max_usuarios: number | null;
  max_atendimentos_mes: number | null;
  max_armazenamento_mb: number | null;
  usuarios: number;
  atendimentos_mes: number;
  armazenamento_mb: number;
  contato_whatsapp: string | null;
};

/** Faixa de aviso no topo do app da oficina. Nula quando está tudo em dia. */
export function avisoLicenca(l: Pick<MinhaLicenca, "estado" | "ate" | "dias" | "em_teste" | "carencia_ate"> | null) {
  if (!l) return null;
  switch (l.estado) {
    case "vencendo":
      return {
        grave: false,
        texto: l.em_teste
          ? `Seu período de teste ${prazoTexto(l.dias)} (${dataBR(l.ate)}). Fale com a AutoSyn para continuar usando.`
          : `Sua licença ${prazoTexto(l.dias)} (${dataBR(l.ate)}). Renove para não parar.`,
      };
    case "carencia":
      return {
        grave: true,
        texto: `Sua licença venceu em ${dataBR(l.ate)}. Renove até ${dataBR(l.carencia_ate)} para não ficar só para consulta.`,
      };
    case "somente_leitura":
      return {
        grave: true,
        texto: "Licença vencida: o AutoSyn está só para consulta. Renove para voltar a criar e editar.",
      };
    default:
      return null;
  }
}

/** Mensagem pronta para cobrar a oficina pelo WhatsApp. */
export function mensagemCobranca(o: { nome: string; responsavel?: string | null; estado: EstadoLicenca; ate: string | null; em_teste?: boolean }) {
  const ola = o.responsavel ? `Olá, ${o.responsavel.split(" ")[0]}!` : "Olá!";
  const quando = dataBR(o.ate);
  if (o.em_teste && (o.estado === "vencendo" || o.estado === "teste")) {
    return `${ola} Aqui é da AutoSyn. O período de teste da ${o.nome} vai até ${quando}. Quer continuar? Posso te passar os planos.`;
  }
  if (o.estado === "vencendo") return `${ola} Aqui é da AutoSyn. A licença da ${o.nome} vence em ${quando}. Posso te enviar o Pix para renovar?`;
  if (o.estado === "carencia" || o.estado === "somente_leitura") {
    return `${ola} Aqui é da AutoSyn. A licença da ${o.nome} venceu em ${quando}. Posso te enviar o Pix para regularizar?`;
  }
  return `${ola} Aqui é da AutoSyn.`;
}
