/**
 * Pix "copia e cola" (BR Code estático, padrão EMV do Banco Central).
 * Gerado na hora, sem intermediário: o dinheiro vai direto para a conta da oficina.
 * Como é estático, o banco não avisa o pagamento ao AutoSyn: a oficina confere no extrato e registra.
 */

export type TipoChavePix = "cpf" | "cnpj" | "telefone" | "email" | "aleatoria";

export const NOMES_TIPO_CHAVE: Record<TipoChavePix, string> = {
  cpf: "CPF",
  cnpj: "CNPJ",
  telefone: "Celular",
  email: "E-mail",
  aleatoria: "Chave aleatória",
};

const digitos = (v: string) => v.replace(/\D/g, "");

/** Coloca a chave no formato que o Pix espera; null se não for válida para o tipo. */
export function normalizarChavePix(tipo: TipoChavePix, valor: string): string | null {
  const v = valor.trim();
  switch (tipo) {
    case "cpf": {
      const d = digitos(v);
      return d.length === 11 ? d : null;
    }
    case "cnpj": {
      const d = digitos(v);
      return d.length === 14 ? d : null;
    }
    case "telefone": {
      let d = digitos(v);
      if (d.length === 10 || d.length === 11) d = `55${d}`;
      return /^55\d{10,11}$/.test(d) ? `+${d}` : null;
    }
    case "email": {
      const e = v.toLowerCase();
      return e.length <= 77 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
    }
    case "aleatoria": {
      const a = v.toLowerCase();
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(a) ? a : null;
    }
  }
}

/** Texto para os campos de nome e cidade: sem acento, só letras, números e espaço, no tamanho máximo. */
export function textoPix(v: string, max: number): string {
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim()
    .toUpperCase();
}

const campo = (id: string, valor: string) => `${id}${String(valor.length).padStart(2, "0")}${valor}`;

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), como pede o padrão do Pix. */
export function crc16(texto: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(texto)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export type DadosPix = {
  chave: string;
  nome: string;
  cidade: string;
  valor?: number | null;
  /** Identificador que aparece no extrato da oficina (até 25 letras/números). */
  identificador?: string | null;
  descricao?: string | null;
};

export function gerarPixCopiaECola(d: DadosPix): string {
  const nome = textoPix(d.nome, 25) || "RECEBEDOR";
  const cidade = textoPix(d.cidade, 15) || "BRASIL";
  const txid = (d.identificador ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";
  const descricao = d.descricao ? textoPix(d.descricao, 40) : "";
  const conta = campo("00", "br.gov.bcb.pix") + campo("01", d.chave) + (descricao ? campo("02", descricao) : "");
  const valor = d.valor != null && d.valor > 0 ? campo("54", d.valor.toFixed(2)) : "";
  const semCrc =
    campo("00", "01") +
    campo("26", conta) +
    campo("52", "0000") +
    campo("53", "986") +
    valor +
    campo("58", "BR") +
    campo("59", nome) +
    campo("60", cidade) +
    campo("62", campo("05", txid)) +
    "6304";
  return semCrc + crc16(semCrc);
}
