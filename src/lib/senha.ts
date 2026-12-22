/** Regras de senha para contas novas e troca de senha (o login continua aceitando senhas antigas). */

export const SENHA_MINIMA = 10;
export const DICA_SENHA = `Pelo menos ${SENHA_MINIMA} caracteres, com letras e números.`;

// Senhas que aparecem no topo das listas de vazamentos (e variações óbvias do nome do app).
const COMUNS = new Set([
  "1234567890", "12345678910", "0123456789", "1234567890a", "a1234567890", "qwerty1234", "qwertyuiop1",
  "password12", "password123", "senha12345", "senha123456", "mudar12345", "trocar1234", "abc1234567",
  "abcd123456", "brasil1234", "brasil2024", "brasil2025", "brasil2026", "oficina123", "oficina1234",
  "mecanica123", "mecanico123", "autosyn123", "autosyn1234", "admin12345", "admin123456", "iloveyou12",
  "1q2w3e4r5t", "q1w2e3r4t5", "1qaz2wsx3edc", "zaq12wsxcde", "flamengo123", "corinthians1", "palmeiras1",
]);

/** Devolve o problema da senha (texto para a pessoa) ou null se estiver boa. */
export function problemaNaSenha(senha: string, contexto: { email?: string; nome?: string } = {}): string | null {
  if (senha.length < SENHA_MINIMA) return `Use pelo menos ${SENHA_MINIMA} caracteres.`;
  if (senha.length > 72) return "Use no máximo 72 caracteres.";
  if (!/\p{L}/u.test(senha) || !/\d/.test(senha)) return "Misture letras e números.";
  const minuscula = senha.toLowerCase();
  if (/^(.)\1+$/.test(senha) || new Set(minuscula).size < 4) return "Senha muito repetitiva. Escolha outra.";
  if (COMUNS.has(minuscula) || /^(autosyn|oficina|senha|password|admin)\d*$/.test(minuscula.replace(/\d+$/, (d) => d))) {
    return "Essa senha é muito comum. Escolha outra.";
  }
  const usuario = contexto.email?.split("@")[0]?.toLowerCase() ?? "";
  if (usuario.length >= 4 && minuscula.includes(usuario)) return "Não use o seu e-mail na senha.";
  const primeiroNome = contexto.nome?.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  if (primeiroNome.length >= 4 && minuscula.includes(primeiroNome)) return "Não use o seu nome na senha.";
  return null;
}
