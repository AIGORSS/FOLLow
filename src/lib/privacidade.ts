/** Prazos de privacidade da oficina (LGPD) e textos mostrados ao cliente. */

export const PRAZOS_PADRAO = {
  retencao_midia_meses: 12,
  validade_links_dias: 90,
  anonimizar_inativos_anos: 5,
} as const;

export const LIMITES = {
  retencao_midia_meses: [1, 120],
  validade_links_dias: [30, 3650],
  anonimizar_inativos_anos: [0, 20],
} as const;

export type Prazos = { -readonly [K in keyof typeof PRAZOS_PADRAO]: number };

/** Lê os prazos do formulário; devolve os erros por campo. */
export function lerPrazos(valores: Record<string, string | undefined>): { prazos: Prazos; erros: Record<string, string> } {
  const prazos: Prazos = { ...PRAZOS_PADRAO };
  const erros: Record<string, string> = {};
  for (const chave of Object.keys(LIMITES) as (keyof Prazos)[]) {
    const [min, max] = LIMITES[chave];
    const texto = (valores[chave] ?? "").trim();
    const n = /^\d{1,4}$/.test(texto) ? Number(texto) : NaN;
    if (!(n >= min && n <= max)) erros[chave] = `Use um número de ${min} a ${max}`;
    else prazos[chave] = n;
  }
  return { prazos, erros };
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
export const meses = (n: number) => (n % 12 === 0 ? plural(n / 12, "ano", "anos") : plural(n, "mês", "meses"));

/** Aviso curto que aparece no rodapé das páginas do cliente. */
export function avisoCurto(oficina: string, retencaoMeses: number) {
  return `A ${oficina} usa seus dados (nome, telefone, dados e fotos do veículo) para executar e comprovar o serviço `
    + `e para avisar sobre o seu carro. As fotos e vídeos ficam guardados por ${meses(retencaoMeses)} após a entrega; `
    + "os registros do serviço, por 5 anos. Você pode pedir acesso, correção ou exclusão dos seus dados.";
}

/** Canal para o titular: o contato de privacidade ou, sem ele, o e-mail/telefone da oficina. */
export function canalPrivacidade(o: { contato?: string | null; email?: string | null; telefone?: string | null }) {
  return o.contato?.trim() || o.email?.trim() || o.telefone?.trim() || null;
}
