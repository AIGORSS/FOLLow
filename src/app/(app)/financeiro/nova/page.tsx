import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { hojeBrasilia } from "@/lib/relatorios";
import { BotaoLink, Cabecalho, Cartao } from "@/components/ui";
import { FormDespesa } from "./form";

export const metadata: Metadata = { title: "Nova despesa" };

export default async function NovaDespesa() {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) redirect("/");
  const { data: fornecedores } = await supabase.from("fornecedores").select("id, nome").order("nome");
  return (
    <>
      <Cabecalho titulo="Nova despesa" descricao="Conta a pagar da oficina: aluguel, fornecedor, salário, imposto…"
        acoes={<BotaoLink href="/financeiro" variante="secundario">Voltar</BotaoLink>} />
      <Cartao className="max-w-2xl">
        <FormDespesa hoje={hojeBrasilia()} fornecedores={fornecedores ?? []} />
      </Cartao>
    </>
  );
}
