"use server";

import { revalidatePath } from "next/cache";
import { lerForm } from "@/lib/esquemas";
import { lerPrazos } from "@/lib/privacidade";
import { removerMidiasVencidas } from "@/lib/retencao";
import { exigirPerfil, mensagemErroBanco } from "@/lib/sessao";
import type { EstadoForm } from "@/lib/tipos";

async function exigirAdmin() {
  const sessao = await exigirPerfil();
  if (sessao.perfil.papel !== "admin") throw new Error("Apenas administradores.");
  return sessao;
}

export async function salvarPrivacidade(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirAdmin();
  const valores = lerForm(formData);
  const { prazos, erros } = lerPrazos(valores);
  const contato = (valores.privacidade_contato ?? "").trim();
  if (contato.length > 200) erros.privacidade_contato = "Use até 200 caracteres";
  if (Object.keys(erros).length) return { erro: "Corrija os campos destacados.", campos: erros, valores };
  const { error } = await supabase.from("oficinas")
    .update({ ...prazos, privacidade_contato: contato || null })
    .eq("id", perfil.oficina_id);
  if (error) return { erro: mensagemErroBanco(error), valores };
  revalidatePath("/ajustes/privacidade");
  return { sucesso: "Ajustes de privacidade salvos.", valores };
}

export async function removerFotosVencidas(_: EstadoForm): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirAdmin();
  try {
    const r = await removerMidiasVencidas(supabase, perfil.oficina_id);
    revalidatePath("/ajustes/privacidade");
    return {
      sucesso: r.arquivos
        ? `${r.arquivos} arquivo(s) removido(s) de ${r.atendimentos} atendimento(s).`
        : "Nenhuma foto ou vídeo com prazo vencido.",
    };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não foi possível remover as fotos." };
  }
}
