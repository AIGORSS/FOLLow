/** Utilidades de cor para a identidade da oficina nas páginas do cliente. */

const PADRAO = "#ea580c";

function rgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
}

/** Luminância relativa (WCAG). */
export function luminancia(hex: string): number {
  const c = rgb(hex);
  if (!c) return 0;
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste entre duas cores (1 a 21). */
export function contraste(a: string, b: string): number {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Escurece a cor (fator 0–1) — usada no "hover" dos botões. */
export function escurecer(hex: string, fator: number): string {
  const c = rgb(hex);
  if (!c) return hex;
  return `#${c.map((v) => Math.round(v * (1 - fator)).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Cor da oficina pronta para uso: se for clara demais para texto branco,
 * os botões continuam na cor padrão e só a faixa do topo usa a cor (com texto escuro).
 */
export function identidadeCor(cor: string | null | undefined) {
  const base = cor && rgb(cor) ? cor.toLowerCase() : PADRAO;
  const textoNaCor = contraste(base, "#ffffff") >= 3 ? "#ffffff" : "#0f172a";
  const botao = textoNaCor === "#ffffff" ? base : PADRAO;
  return { faixa: base, textoNaFaixa: textoNaCor, botao, botaoEscuro: escurecer(botao, 0.15) };
}
