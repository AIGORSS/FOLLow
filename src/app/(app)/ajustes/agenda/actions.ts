"use server";

import { revalidatePath } from "next/cache";
import { esquemaAgendaOnline } from "@/lib/agenda";
import { errosDoZod, lerForm } from "@/lib/esquemas";
import { exigirPerfil, mensagemErroBanco } from "@/lib/sessao";
import type { EstadoForm } from "@/lib/tipos";

export async function salvarAgendaOnline(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirPerfil();
  if (perfil.papel !== "admin") return { erro: "Apenas administradores." };
  const valores = lerForm(formData);
  const r = esquemaAgendaOnline.safeParse(valores);
  if (!r.success) return errosDoZod(r.error, valores);

  const { error } = await supabase.from("oficinas").update(r.data).eq("id", perfil.oficina_id);
  if (error) {
    if (error.code === "23505") return { erro: "Este link já é usado por outra oficina. Escolha outro.", campos: { agenda_link: "Link em uso" }, valores };
    return { erro: mensagemErroBanco(error), valores };
  }
  revalidatePath("/ajustes/agenda");
  revalidatePath("/agenda");
  return {
    sucesso: r.data.agenda_online ? "Agenda online ligada. Divulgue o link para os clientes." : "Ajustes salvos. A agenda online está desligada.",
    valores,
  };
}
