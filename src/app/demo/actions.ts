"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { pareceRobo } from "@/lib/robo";
import { COOKIE_DEMO, lerSessaoDemo, type SessaoDemo } from "@/lib/demo";
import type { Papel } from "@/lib/tipos";

export type EstadoDemo = { erro?: string };

/** Cria a oficina de demonstração do visitante (cópia da oficina modelo) e entra como dono. */
export async function entrarDemonstracao(_: EstadoDemo): Promise<EstadoDemo> {
  if (await pareceRobo()) return { erro: "Não foi possível abrir a demonstração. Recarregue a página e tente de novo." };
  let servidor: ReturnType<typeof createAdminClient>;
  try {
    servidor = createAdminClient();
  } catch {
    return { erro: "A demonstração não está disponível neste endereço." };
  }
  const supabase = await createClient();
  // Quem já estava logado sai antes (a demonstração usa contas próprias).
  await supabase.auth.signOut();

  // Reservar a cópia é só pelo servidor (ninguém chama direto pela API).
  const { data, error } = await servidor.rpc("demo_criar");
  if (error || !data) {
    return { erro: error?.message?.startsWith("Muitas") || error?.message?.startsWith("Estamos")
      ? error.message
      : "Não foi possível abrir a demonstração agora. Tente de novo em um minuto." };
  }
  const demo = data as SessaoDemo & { oficina: string };
  const dono = demo.contas.find((c) => c.papel === "admin") ?? demo.contas[0];
  if (!dono) return { erro: "Não foi possível abrir a demonstração agora." };

  const { error: erroLogin } = await supabase.auth.signInWithPassword({ email: dono.email, password: demo.senha });
  if (erroLogin) return { erro: "Não foi possível abrir a demonstração agora. Tente de novo em um minuto." };

  // Fotos dos check-lists: copiadas da modelo para a pasta da cópia, depois de abrir a tela
  // (o visitante já começa a usar enquanto as fotos chegam).
  after(async () => {
    const { data: arquivos } = await supabase.rpc("demo_arquivos");
    const lista = (arquivos ?? []) as { origem: string; destino: string }[];
    await Promise.allSettled(lista.map((a) => supabase.storage.from("checklists").copy(a.origem, a.destino)));
  });

  const sessao: SessaoDemo = { senha: demo.senha, contas: demo.contas };
  (await cookies()).set(COOKIE_DEMO, JSON.stringify(sessao), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24,
  });
  redirect("/");
}

/** Troca o perfil da demonstração (dono, balcão, mecânico). */
export async function trocarPerfilDemonstracao(papel: Papel): Promise<void> {
  const demo = lerSessaoDemo((await cookies()).get(COOKIE_DEMO)?.value);
  const conta = demo?.contas.find((c) => c.papel === papel);
  if (!demo || !conta) redirect("/demo");
  const supabase = await createClient();
  await supabase.auth.signOut();
  const { error } = await supabase.auth.signInWithPassword({ email: conta.email, password: demo.senha });
  if (error) {
    (await cookies()).delete(COOKIE_DEMO);
    redirect("/demo?expirou=1");
  }
  redirect("/");
}

/** Sai da demonstração e vai criar a conta de verdade. */
export async function sairDemonstracao(destino: "/cadastro" | "/apresentacao"): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  (await cookies()).delete(COOKIE_DEMO);
  redirect(destino);
}
