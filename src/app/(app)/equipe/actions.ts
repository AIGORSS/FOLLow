"use server";

import { revalidatePath } from "next/cache";
import { esquemaConvite, errosDoZod, lerForm } from "@/lib/esquemas";
import { exigirPerfil, mensagemErroBanco } from "@/lib/sessao";
import { lerDecimal } from "@/lib/orcamento";
import type { EstadoForm } from "@/lib/tipos";
import { PERMISSOES } from "@/lib/permissoes";

async function exigirAdmin() {
  const sessao = await exigirPerfil();
  if (sessao.perfil.papel !== "admin") throw new Error("Apenas administradores.");
  return sessao;
}

export async function convidar(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirAdmin();
  const valores = lerForm(formData);
  const r = esquemaConvite.safeParse(valores);
  if (!r.success) return errosDoZod(r.error, valores);

  const { data: existente } = await supabase.from("perfis").select("id").eq("email", r.data.email).maybeSingle();
  if (existente) return { erro: "Esta pessoa já faz parte da equipe.", valores };

  const { error } = await supabase.from("convites").insert({
    ...r.data,
    oficina_id: perfil.oficina_id,
    criado_por: perfil.id,
  });
  if (error) {
    return { erro: mensagemErroBanco(error, { duplicado: "Já existe um convite pendente para este e-mail." }), valores };
  }
  revalidatePath("/equipe");
  return {
    sucesso: `Convite criado. Peça para ${r.data.email} criar uma conta no AutoSyn com este e-mail (deixando o nome da oficina em branco). O convite vale por 7 dias.`,
  };
}

export async function cancelarConvite(formData: FormData) {
  const { supabase } = await exigirAdmin();
  await supabase.from("convites").delete().eq("id", String(formData.get("id")));
  revalidatePath("/equipe");
}

export async function atualizarMembro(id: string, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase } = await exigirAdmin();
  const papel = String(formData.get("papel"));
  const ativo = formData.get("ativo") === "on";
  if (!["admin", "atendente", "mecanico"].includes(papel)) return { erro: "Papel inválido." };
  const comissao = lerDecimal(String(formData.get("comissao_pct") ?? "")) ?? 0;
  if (comissao < 0 || comissao > 100) return { erro: "A comissão vai de 0 a 100%." };

  // As permissões só vêm no formulário de quem é atendente; nos demais ficam como estão.
  const permissoes = formData.has("permissoes")
    ? Object.fromEntries(PERMISSOES.map((p) => [p.coluna, formData.get(p.coluna) === "on"]))
    : {};

  const { error } = await supabase.from("perfis")
    .update({ papel, ativo, comissao_pct: Math.round(comissao * 100) / 100, ...permissoes }).eq("id", id);
  if (error) return { erro: mensagemErroBanco(error) };
  revalidatePath("/equipe");
  return { sucesso: "Salvo." };
}
