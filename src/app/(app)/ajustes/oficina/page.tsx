import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil } from "@/lib/sessao";
import { formatarDocumento, formatarTelefone } from "@/lib/validacao";
import { Cabecalho, Cartao } from "@/components/ui";
import { FormOficina } from "./form";

export const metadata: Metadata = { title: "Dados da oficina" };

export default async function PaginaOficina() {
  const { supabase, perfil } = await exigirPerfil();
  if (perfil.papel !== "admin") redirect("/ajustes");
  const { data: o } = await supabase.from("oficinas").select("nome, cnpj, telefone, email, endereco").eq("id", perfil.oficina_id).single();
  return (
    <>
      <Cabecalho titulo="Dados da oficina" descricao="Aparecem no check-list enviado ao cliente" />
      <Cartao>
        <FormOficina inicial={{
          nome: o?.nome ?? "",
          cnpj: formatarDocumento(o?.cnpj),
          telefone: formatarTelefone(o?.telefone),
          email: o?.email ?? "",
          endereco: o?.endereco ?? "",
        }} />
      </Cartao>
    </>
  );
}
