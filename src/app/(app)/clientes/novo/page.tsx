import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { Cabecalho, Cartao } from "@/components/ui";
import { FormCliente } from "../form-cliente";

export const metadata: Metadata = { title: "Novo cliente" };

export default async function NovoCliente() {
  const { perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) redirect("/clientes");
  return (
    <>
      <Cabecalho titulo="Novo cliente" />
      <Cartao><FormCliente /></Cartao>
    </>
  );
}
