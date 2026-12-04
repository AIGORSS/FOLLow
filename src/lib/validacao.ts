/** Funções puras de validação e formatação de dados brasileiros. */

export const somenteDigitos = (v: string) => v.replace(/\D/g, "");

export function validarCPF(valor: string): boolean {
  const cpf = somenteDigitos(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digito = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(cpf[i]) * (n + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(cpf[9]) && digito(10) === Number(cpf[10]);
}

export function validarCNPJ(valor: string): boolean {
  const cnpj = somenteDigitos(valor);
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;
  const digito = (n: number) => {
    const pesos = n === 12
      ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
      : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = pesos.reduce((acc, p, i) => acc + Number(cnpj[i]) * p, 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return digito(12) === Number(cnpj[12]) && digito(13) === Number(cnpj[13]);
}

/** Remove hífen/espaços e coloca em maiúsculas: "abc-1d23" → "ABC1D23". */
export const normalizarPlaca = (v: string) =>
  v.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Aceita padrão antigo (ABC1234) e Mercosul (ABC1D23). */
export const validarPlaca = (v: string) =>
  /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(normalizarPlaca(v));

/** ABC1234 → ABC-1234; Mercosul permanece sem hífen. */
export function formatarPlaca(v: string): string {
  const p = normalizarPlaca(v);
  return /^[A-Z]{3}[0-9]{4}$/.test(p) ? `${p.slice(0, 3)}-${p.slice(3)}` : p;
}

export function formatarDocumento(v: string | null | undefined): string {
  const d = somenteDigitos(v ?? "");
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return v ?? "";
}

export function formatarTelefone(v: string | null | undefined): string {
  const d = somenteDigitos(v ?? "");
  if (d.length === 11) return d.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  if (d.length === 10) return d.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
  return v ?? "";
}

/** Link "clique para conversar" do WhatsApp (DDI 55 se faltar). */
export function linkWhatsApp(telefone: string | null | undefined): string | null {
  const d = somenteDigitos(telefone ?? "");
  if (d.length < 10) return null;
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}`;
}

/** Limpa o termo de busca para uso seguro em filtros `.or()` do PostgREST. */
export const limparBusca = (v: string | undefined) =>
  (v ?? "").replace(/[,()*%\\"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
