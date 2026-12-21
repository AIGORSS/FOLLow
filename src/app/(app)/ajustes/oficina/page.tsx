import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { numeroParaTexto } from "@/lib/orcamento";
import { exigirPerfil } from "@/lib/sessao";
import { formatarDocumento, formatarTelefone } from "@/lib/validacao";
import { Cabecalho, Cartao } from "@/components/ui";
import { FormOficina } from "./form";
import { emailConfigurado } from "@/lib/notificacoes-email";

export const metadata: Metadata = { title: "Dados da oficina" };

export default async function PaginaOficina() {
  const { supabase, perfil } = await exigirPerfil();
  if (perfil.papel !== "admin") redirect("/ajustes");
  const { data: o } = await supabase.from("oficinas").select("nome, cnpj, telefone, email, endereco, margem_pecas, validade_orcamento_dias, garantia_dias, revisao_meses, revisao_km, meta_faturamento_mensal, notificar_status, notificar_email, logo, cor_marca, exigir_revisao_final, resumo_diario, alerta_desconto_pct, cidade, pix_tipo, pix_chave, pix_nome, pix_cidade, lembrete_revisao_auto, lembrete_revisao_dias").eq("id", perfil.oficina_id).single();
  return (
    <>
      <Cabecalho titulo="Dados da oficina" descricao="Dados que aparecem para o cliente, regras de orçamento e avisos" />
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
          revisao_meses: String(o?.revisao_meses ?? 6),
          revisao_km: String(o?.revisao_km ?? 10000),
          meta_faturamento_mensal: o?.meta_faturamento_mensal ? numeroParaTexto(Number(o.meta_faturamento_mensal), 2) : "",
          notificar_status: ((o?.notificar_status as string[] | null) ?? []).join(","),
          notificar_email: o?.notificar_email ? "on" : "",
          exigir_revisao_final: o?.exigir_revisao_final === false ? "" : "on",
          resumo_diario: o?.resumo_diario === false ? "" : "on",
          alerta_desconto_pct: String(o?.alerta_desconto_pct ?? 15),
          logo: o?.logo ?? "",
          cor_marca: o?.cor_marca ?? "",
          pix_tipo: o?.pix_tipo ?? "",
          pix_chave: o?.pix_chave ?? "",
          pix_nome: o?.pix_nome ?? "",
          pix_cidade: o?.pix_cidade ?? "",
          lembrete_revisao_auto: o?.lembrete_revisao_auto ? "on" : "",
          lembrete_revisao_dias: String(o?.lembrete_revisao_dias ?? 7),
        }}
        cidadeOficina={o?.cidade ?? ""} emailConfigurado={emailConfigurado()} />
      </Cartao>
    </>
  );
}
