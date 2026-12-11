import { revalidatePath } from "next/cache";
import { agendarPush } from "@/lib/push";

export const ID = /^[0-9a-f-]{36}$/i;
export const DATA = /^\d{4}-\d{2}-\d{2}$/;
export const texto = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max);
export const inteiro = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").replace(/\D/g, "");
  return v ? Number(v) : null;
};
export const erroAmigavel = (m: string) => (m === "Sem permissão" ? "Você não administra a plataforma." : m);

export function atualizarTelas(oficina?: string) {
  revalidatePath("/plataforma", "layout");
  if (oficina) revalidatePath(`/plataforma/oficinas/${oficina}`);
  agendarPush();
}
