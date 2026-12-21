import type { Papel } from "@/lib/tipos";

/** Cookie (httpOnly) com as contas da demonstração do visitante, para trocar de perfil. */
export const COOKIE_DEMO = "autosyn_demo";

export type ContaDemo = { email: string; papel: Papel; nome: string };
export type SessaoDemo = { senha: string; contas: ContaDemo[] };

export function lerSessaoDemo(valor: string | undefined): SessaoDemo | null {
  if (!valor) return null;
  try {
    const d = JSON.parse(valor) as SessaoDemo;
    if (typeof d.senha !== "string" || !Array.isArray(d.contas)) return null;
    return d;
  } catch {
    return null;
  }
}

/** Ordem e nome dos perfis no seletor da faixa. */
export const PERFIS_DEMO: { papel: Papel; rotulo: string }[] = [
  { papel: "admin", rotulo: "Dono" },
  { papel: "atendente", rotulo: "Balcão" },
  { papel: "mecanico", rotulo: "Mecânico" },
];
