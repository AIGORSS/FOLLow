/** Meta de faturamento do mês: quanto já entrou, quanto falta e o ritmo necessário por dia. */
export function progressoMeta(recebido: number, meta: number, hoje: string) {
  const [ano, mes, dia] = hoje.split("-").map(Number);
  const diasNoMes = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const diasRestantes = diasNoMes - dia + 1; // contando hoje
  const falta = Math.max(0, Math.round((meta - recebido) * 100) / 100);
  const pct = meta > 0 ? Math.round((recebido / meta) * 100) : 0;
  // Esperado até hoje se o faturamento fosse distribuído por igual no mês.
  const esperado = (meta * dia) / diasNoMes;
  return {
    pct,
    /** Onde a barra deveria estar hoje para fechar o mês na meta (0–100). */
    ritmoPct: Math.round((dia / diasNoMes) * 100),
    falta,
    diasRestantes,
    porDia: falta > 0 ? Math.ceil((falta / diasRestantes) * 100) / 100 : 0,
    noRitmo: recebido >= esperado,
    batida: recebido >= meta,
  };
}

export const inicioDoMes = (hoje: string) => `${hoje.slice(0, 8)}01`;
