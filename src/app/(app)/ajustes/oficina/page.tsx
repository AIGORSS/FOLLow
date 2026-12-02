import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { numeroParaTexto } from "@/lib/orcamento";
import { exigirPerfil } from "@/lib/sessao";
import { formatarDocumento, formatarTelefone } from "@/lib/validacao";
import { Cabecalho, Cartao } from "@/components/ui";
import { FormOficina } from "./form";

export const metadata: Metadata = { title: "Dados da oficina" };

export default async function PaginaOficina() {
  const { supabase, perfil } = await exigirPerfil();
  if (perfil.papel !== "admin") redirect("/ajustes");
  const { data: o } = await supabase.from("oficinas").select("nome, cnpj, telefone, email, endereco, margem_pecas, validade_orcamento_dias, garantia_dias").eq("id", perfil.oficina_id).single();
  return (
    <>
      <Cabecalho titulo="Dados da oficina" descricao="Aparecem no check-list e no orçamento enviados ao cliente" />
      <Cartao>
        <FormOficina inicial={{
          nome: o?.nome ?? "",
          cnpj: formatarDocumento(o?.cnpj),
          telefone: formatarTelefone(o?.telefone),
          email: o?.email ?? "",
          endereco: o?.endereco ?? "",
          margem_pecas: numeroParaTexto(Number(o?.margem_pecas ?? 30), 0),
          validade_orcamento_dias: String(o?.validade_orcamento_dias ?? 7),
          garantia_dias: String(o?.garantia_dias ?? 90),
        }} />
      </Cartao>
    </>
  );
}
