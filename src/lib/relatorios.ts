/** Períodos do dashboard, em dias do calendário de Brasília. */
export const PERIODOS = [
  { chave: "7d", rotulo: "7 dias" },
  { chave: "30d", rotulo: "30 dias" },
  { chave: "mes", rotulo: "Este mês" },
  { chave: "mes-anterior", rotulo: "Mês passado" },
  { chave: "90d", rotulo: "90 dias" },
] as const;

export type ChavePeriodo = (typeof PERIODOS)[number]["chave"];

/** "Hoje" em Brasília no formato AAAA-MM-DD. */
export function hojeBrasilia(agora = new Date()): string {
  return new Date(agora.getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10);
}

const somarDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Início e fim (inclusive) do período escolhido. */
export function intervalo(chave: string | undefined, hoje: string): { chave: ChavePeriodo; inicio: string; fim: string } {
  const [a, m] = hoje.split("-").map(Number);
  switch (chave) {
    case "7d": return { chave, inicio: somarDias(hoje, -6), fim: hoje };
    case "90d": return { chave, inicio: somarDias(hoje, -89), fim: hoje };
    case "mes": return { chave, inicio: `${hoje.slice(0, 7)}-01`, fim: hoje };
    case "mes-anterior": {
      const primeiro = new Date(Date.UTC(m === 1 ? a - 1 : a, m === 1 ? 11 : m - 2, 1)).toISOString().slice(0, 10);
      return { chave, inicio: primeiro, fim: somarDias(`${hoje.slice(0, 7)}-01`, -1) };
    }
    default: return { chave: "30d", inicio: somarDias(hoje, -29), fim: hoje };
  }
}

/** Todos os dias do intervalo, preenchendo com 0 os dias sem valor. */
export function serieDiaria(inicio: string, fim: string, valores: { dia: string; valor: number }[]) {
  const mapa = new Map(valores.map((v) => [v.dia, Number(v.valor)]));
  const dias: { dia: string; valor: number }[] = [];
  for (let d = inicio; d <= fim; d = somarDias(d, 1)) dias.push({ dia: d, valor: mapa.get(d) ?? 0 });
  return dias;
}

/** Percentual inteiro, ou null quando não há base. */
export const pct = (parte: number, total: number) => (total > 0 ? Math.round((parte / total) * 100) : null);

/** 30.5 h → "1 dia e 6 h"; 5.2 h → "5 h". */
export function duracaoHoras(horas: number | null): string {
  if (horas === null || !Number.isFinite(horas)) return "—";
  const h = Math.round(horas);
  if (h < 24) return `${Math.max(h, horas > 0 ? 1 : 0)} h`;
  const d = Math.floor(h / 24);
  const resto = h % 24;
  return `${d} ${d === 1 ? "dia" : "dias"}${resto ? ` e ${resto} h` : ""}`;
}

export const diaCurto = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
