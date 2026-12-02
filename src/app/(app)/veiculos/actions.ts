"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { esquemaVeiculo, errosDoZod, lerForm } from "@/lib/esquemas";
import { exigirPerfil, mensagemErroBanco, podeEditarCadastros } from "@/lib/sessao";
import type { EstadoForm } from "@/lib/tipos";

const ERROS = { duplicado: "Já existe um veículo com esta placa na oficina." };

export async function salvarVeiculo(id: string | null, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) return { erro: "Você não tem permissão para esta ação." };

  const valores = lerForm(formData);
  const r = esquemaVeiculo.safeParse(valores);
  if (!r.success) return errosDoZod(r.error, valores);

  if (id) {
    const { error } = await supabase.from("veiculos").update(r.data).eq("id", id);
    if (error) return { erro: mensagemErroBanco(error, ERROS), valores };
    revalidatePath("/veiculos", "layout");
    revalidatePath(`/clientes/${r.data.cliente_id}`);
    return { sucesso: "Veículo atualizado.", valores };
  }

  const { data, error } = await supabase
    .from("veiculos")
    .insert({ ...r.data, oficina_id: perfil.oficina_id })
    .select("id")
    .single();
  if (error) return { erro: mensagemErroBanco(error, ERROS), valores };
  revalidatePath("/veiculos");
  revalidatePath(`/clientes/${r.data.cliente_id}`);
  redirect(`/veiculos/${data.id}`);
}

export async function excluirVeiculo(id: string, _: EstadoForm): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) return { erro: "Você não tem permissão para esta ação." };
  const { error, count } = await supabase.from("veiculos").delete({ count: "exact" }).eq("id", id);
  if (error) return { erro: mensagemErroBanco(error) };
  if (!count) return { erro: "Veículo não encontrado." };
  revalidatePath("/veiculos");
  redirect("/veiculos");
}
