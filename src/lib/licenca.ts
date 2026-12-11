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
  preco_mensal?: number | null;
  ciclo_meses?: number;
  codigo_indicacao?: string | null;
  indicacao_meses?: number;
  indicacoes?: number;
  indicacoes_pagas?: number;
  suporte?: boolean;
};

export type Fatura = { id: string; pago_em: string; valor: number; meses: number; forma: string; validade_nova: string };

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
export const CICLOS = [
  { meses: 1, rotulo: "Mensal" },
  { meses: 3, rotulo: "Trimestral" },
  { meses: 6, rotulo: "Semestral" },
  { meses: 12, rotulo: "Anual" },
] as const;

export const nomeCiclo = (meses: number) => CICLOS.find((c) => c.meses === meses)?.rotulo ?? `${meses} meses`;

/** Desconto do ciclo (trimestral/semestral/anual) em %. */
export function descontoCiclo(meses: number, d: { trimestral: number; semestral: number; anual: number }) {
  if (meses >= 12) return d.anual;
  if (meses >= 6) return d.semestral;
  if (meses >= 3) return d.trimestral;
  return 0;
}

/** Valor de N meses com o desconto do ciclo, arredondado a centavos. */
export const valorCiclo = (precoMensal: number, meses: number, d: { trimestral: number; semestral: number; anual: number }) =>
  Math.round(precoMensal * meses * (1 - descontoCiclo(meses, d) / 100) * 100) / 100;

export type Saude = {
  nota: number; ultimo_acesso: string | null; dias_sem_acesso: number | null; atendimentos_7d: number;
  usuarios_ativos_7d: number; equipe: number; dias_ativos_14d: number;
};

/** Faixa da nota de saúde: verde ≥ 70, laranja ≥ 40, vermelho abaixo. */
export function faixaSaude(nota: number | null | undefined): { rotulo: string; cor: Cor } {
  if (nota == null) return { rotulo: "—", cor: "cinza" };
  if (nota >= 70) return { rotulo: "Saudável", cor: "verde" };
  if (nota >= 40) return { rotulo: "Atenção", cor: "laranja" };
  return { rotulo: "Em risco", cor: "vermelho" };
}

export function ultimoAcessoTexto(dias: number | null | undefined): string {
  if (dias == null) return "nunca entrou";
  if (dias <= 0) return "entrou hoje";
  if (dias === 1) return "entrou ontem";
  return `sem entrar há ${dias} dias`;
}

const moedaBR = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function mensagemCobranca(o: {
  nome: string; responsavel?: string | null; estado: EstadoLicenca; ate: string | null; em_teste?: boolean;
  valor?: number | null; meses?: number | null; pix?: string | null;
}) {
  const ola = o.responsavel ? `Olá, ${o.responsavel.split(" ")[0]}!` : "Olá!";
  const quando = dataBR(o.ate);
  // Com valor (e Pix), a mensagem já vai pronta para pagar.
  if (o.valor && !(o.em_teste && (o.estado === "vencendo" || o.estado === "teste"))) {
    const periodo = !o.meses || o.meses === 1 ? "1 mês" : `${o.meses} meses`;
    const venc = o.estado === "vencendo" || o.estado === "teste" || o.estado === "ativa" ? `vence em ${quando}` : `venceu em ${quando}`;
    const pix = o.pix ? ` Pix: ${o.pix}.` : "";
    return `${ola} Aqui é da AutoSyn. A licença da ${o.nome} ${venc}. Para renovar (${periodo}) o valor é ${moedaBR(o.valor)}.${pix} Depois é só me mandar o comprovante. Obrigado!`;
  }
  if (o.em_teste && (o.estado === "vencendo" || o.estado === "teste")) {
    return `${ola} Aqui é da AutoSyn. O período de teste da ${o.nome} vai até ${quando}. Quer continuar? Posso te passar os planos.`;
  }
  if (o.estado === "vencendo") return `${ola} Aqui é da AutoSyn. A licença da ${o.nome} vence em ${quando}. Posso te enviar o Pix para renovar?`;
  if (o.estado === "carencia" || o.estado === "somente_leitura") {
    return `${ola} Aqui é da AutoSyn. A licença da ${o.nome} venceu em ${quando}. Posso te enviar o Pix para regularizar?`;
  }
  return `${ola} Aqui é da AutoSyn.`;
}
