"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { esquemaCliente, errosDoZod, lerForm } from "@/lib/esquemas";
import { exigirPerfil, mensagemErroBanco, podeEditarCadastros } from "@/lib/sessao";
import type { EstadoForm } from "@/lib/tipos";

const ERROS = {
  duplicado: "Já existe um cliente com este CPF/CNPJ.",
  vinculado: "Este cliente possui veículos cadastrados. Remova ou transfira os veículos antes.",
};

export async function salvarCliente(id: string | null, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) return { erro: "Você não tem permissão para esta ação." };

  const valores = lerForm(formData);
  const r = esquemaCliente.safeParse(valores);
  if (!r.success) return errosDoZod(r.error, valores);
  const aceita_marketing = formData.get("aceita_marketing") === "on";
  valores.aceita_marketing = aceita_marketing ? "on" : "";

  if (id) {
    const { error } = await supabase.from("clientes").update({ ...r.data, aceita_marketing }).eq("id", id);
    if (error) return { erro: mensagemErroBanco(error, ERROS), valores };
    revalidatePath("/clientes", "layout");
    return { sucesso: "Cliente atualizado.", valores };
  }

  const { data, error } = await supabase
    .from("clientes")
    .insert({ ...r.data, aceita_marketing, oficina_id: perfil.oficina_id })
    .select("id")
    .single();
  if (error) return { erro: mensagemErroBanco(error, ERROS), valores };
  revalidatePath("/clientes");
  redirect(`/clientes/${data.id}`);
}

export async function excluirCliente(id: string, _: EstadoForm): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) return { erro: "Você não tem permissão para esta ação." };
  const { error, count } = await supabase.from("clientes").delete({ count: "exact" }).eq("id", id);
  if (error) return { erro: mensagemErroBanco(error, ERROS) };
  if (!count) return { erro: "Cliente não encontrado." };
  revalidatePath("/clientes");
  redirect("/clientes");
}

export async function anonimizarCliente(id: string, _: EstadoForm): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirPerfil();
  if (perfil.papel !== "admin") return { erro: "Só o administrador pode anonimizar clientes." };
  const { error } = await supabase.rpc("anonimizar_cliente", { p_cliente: id });
  if (error) return { erro: mensagemErroBanco(error) };
  revalidatePath("/clientes", "layout");
  return { sucesso: "Cliente anonimizado. Nome, contatos e observações foram apagados; os registros do serviço continuam." };
}
