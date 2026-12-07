/**
 * Interpretação do texto lido de uma foto (OCR no próprio aparelho): placa e quilometragem.
 * O OCR erra letras parecidas com números (O/0, I/1, B/8…); aqui corrigimos pela posição
 * em que cada caractere aparece na placa e escolhemos os candidatos mais prováveis.
 * Nada é preenchido sozinho: a tela mostra os candidatos para a pessoa confirmar.
 */

const PARA_LETRA: Record<string, string> = { "0": "O", "1": "I", "2": "Z", "4": "A", "5": "S", "6": "G", "7": "T", "8": "B" };
const PARA_NUMERO: Record<string, string> = {
  O: "0", D: "0", Q: "0", U: "0", I: "1", L: "1", J: "1", Z: "2", A: "4", S: "5", G: "6", T: "7", B: "8",
};
const ehLetra = (c: string) => c >= "A" && c <= "Z";
const ehNumero = (c: string) => c >= "0" && c <= "9";

/** Tenta encaixar 7 caracteres no formato de placa (ABC1234 ou ABC1D23). */
function encaixarPlaca(trecho: string): { placa: string; correcoes: number } | null {
  let correcoes = 0;
  const saida: string[] = [];
  for (let k = 0; k < 7; k++) {
    const c = trecho[k];
    if (k <= 2) {
      // Letras
      if (ehLetra(c)) saida.push(c);
      else if (PARA_LETRA[c]) { saida.push(PARA_LETRA[c]); correcoes++; }
      else return null;
    } else if (k === 4) {
      // Número (antiga) ou letra de A a J (Mercosul)
      if (ehNumero(c) || (c >= "A" && c <= "J")) saida.push(c);
      else if (PARA_NUMERO[c]) { saida.push(PARA_NUMERO[c]); correcoes++; }
      else return null;
    } else {
      // Números
      if (ehNumero(c)) saida.push(c);
      else if (PARA_NUMERO[c]) { saida.push(PARA_NUMERO[c]); correcoes++; }
      else return null;
    }
  }
  return { placa: saida.join(""), correcoes };
}

/** Candidatos de placa no texto lido, do mais provável ao menos provável (no máximo 3). */
export function extrairPlacas(texto: string): string[] {
  const achados = new Map<string, number>();
  for (const linha of texto.toUpperCase().split(/\n+/)) {
    // Junta os pedaços da linha ("ABC 1D23", "ABC-1234") e percorre de 7 em 7.
    const corrido = linha.replace(/[^A-Z0-9]/g, "");
    for (let i = 0; i + 7 <= corrido.length; i++) {
      const r = encaixarPlaca(corrido.slice(i, i + 7));
      if (!r || r.correcoes > 2) continue;
      // Penaliza trechos colados em outras letras/números (provável pedaço de outra palavra).
      const pontos = r.correcoes + (i > 0 ? 0.5 : 0) + (i + 7 < corrido.length ? 0.5 : 0);
      const atual = achados.get(r.placa);
      if (atual === undefined || pontos < atual) achados.set(r.placa, pontos);
    }
  }
  return [...achados.entries()].sort((a, b) => a[1] - b[1]).slice(0, 3).map(([p]) => p);
}

/**
 * Candidatos de quilometragem no texto lido do painel (no máximo 3).
 * Ignora horas (10:45), temperatura e hodômetro parcial com decimal (123.4).
 * Com o km anterior do veículo, prefere o valor igual ou um pouco acima dele.
 */
export function extrairKm(texto: string, kmAnterior: number | null = null): number[] {
  const t = texto.toUpperCase().replace(/[OQ]/g, "0").replace(/[IL|]/g, "1");
  const candidatos: { valor: number; pontos: number }[] = [];
  const re = /\d{1,3}(?:[.\s]\d{3})+(?![\d,.]\d)|\d{3,7}/g;
  for (const m of t.matchAll(re)) {
    const inicio = m.index ?? 0;
    const fim = inicio + m[0].length;
    const antes = t.slice(Math.max(0, inicio - 2), inicio);
    const depois = t.slice(fim, fim + 4);
    if (/:\s*$/.test(antes) || /^\s*:/.test(depois)) continue; // relógio
    if (/^[.,]\d/.test(depois)) continue; // decimal (hodômetro parcial, consumo)
    if (/^\s*°|^\s*º|^\s*C\b/.test(depois)) continue; // temperatura
    const valor = Number(m[0].replace(/\D/g, ""));
    if (!Number.isFinite(valor) || valor < 10 || valor > 1_999_999) continue;
    let pontos = String(valor).length; // mais dígitos = mais provável ser o hodômetro total
    if (/^\s*KM/.test(depois) || /KM\s*$/.test(t.slice(Math.max(0, inicio - 4), inicio))) pontos += 3;
    if (kmAnterior != null) {
      if (valor >= kmAnterior && valor - kmAnterior <= 100_000) pontos += 6 - Math.min(5, (valor - kmAnterior) / 20_000);
      else if (valor < kmAnterior) pontos -= 4;
    }
    candidatos.push({ valor, pontos });
  }
  const vistos = new Set<number>();
  return candidatos
    .sort((a, b) => b.pontos - a.pontos)
    .filter((c) => (vistos.has(c.valor) ? false : (vistos.add(c.valor), true)))
    .slice(0, 3)
    .map((c) => c.valor);
}
