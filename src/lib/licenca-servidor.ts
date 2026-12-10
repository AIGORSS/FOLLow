import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { ROTA_MODULO, type MinhaLicenca, type Modulo } from "@/lib/licenca";

/** Licença da oficina do usuário logado (memoizada por requisição). */
export const minhaLicenca = cache(async (): Promise<MinhaLicenca | null> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("minha_licenca");
  return (data as MinhaLicenca | null) ?? null;
});

export const moduloIncluido = (l: MinhaLicenca | null, m: Modulo) => !l || l.modulos.includes(m);

/** Telas do menu que ficam de fora do plano. */
export const rotasOcultas = (l: MinhaLicenca | null) =>
  Object.entries(ROTA_MODULO).filter(([, m]) => !moduloIncluido(l, m)).map(([rota]) => rota);
