/** Ajustes de exibição de textos digitados pela equipe (o valor salvo não muda). */

/** "5", "box 5", "BOX-5" → "Box 5" (a tela já diz "Box"; evita "Box Box 5"). */
export function rotuloBox(box: string | null | undefined): string {
  const limpo = (box ?? "").trim().replace(/^box\s*[-:·.]?\s*/i, "").trim();
  return limpo ? `Box ${limpo}` : "";
}

const MINUSCULAS = new Set(["de", "da", "do", "das", "dos", "e", "com", "para", "em", "a", "o"]);

/**
 * Textos digitados TODOS EM MAIÚSCULAS ficam pesados na tela.
 * "titulo": "VOLKSWAGEN GOL 1.0 16V" → "Volkswagen Gol 1.0 16V"
 * "frase":  "TROCA OLEO E FILTRO"    → "Troca oleo e filtro"
 * Textos que já têm minúsculas, siglas curtas e palavras com números ficam como estão.
 */
export function semCaixaAlta(texto: string | null | undefined, modo: "titulo" | "frase" = "titulo"): string {
  const s = texto ?? "";
  const letras = s.replace(/[^\p{L}]/gu, "");
  if (letras.length < 4 || letras !== letras.toLocaleUpperCase("pt-BR")) return s;
  let primeira = true;
  return s.replace(/[\p{L}\p{N}]+/gu, (palavra) => {
    const eraPrimeira = primeira;
    primeira = false;
    if (/\p{N}/u.test(palavra)) return palavra;
    const min = palavra.toLocaleLowerCase("pt-BR");
    const capital = min.charAt(0).toLocaleUpperCase("pt-BR") + min.slice(1);
    if (eraPrimeira) return capital;
    if (modo === "frase") return min;
    return MINUSCULAS.has(min) ? min : capital;
  });
}
