/** Só caminhos internos (evita mandar a pessoa para outro site depois do login). */
export function destinoSeguro(v: string | null | undefined): string {
  return v && /^\/(?!\/)[\w\-/]*$/.test(v) ? v : "/";
}
