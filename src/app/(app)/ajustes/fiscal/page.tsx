import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil } from "@/lib/sessao";
import { numeroParaTexto } from "@/lib/orcamento";
import { formatarCep, formatarNbs, pendenciasNfe, pendenciasNfse, type DadosFiscais } from "@/lib/fiscal";
import { Cabecalho, Cartao } from "@/components/ui";
import { FormFiscal } from "./form";

export const metadata: Metadata = { title: "Dados fiscais" };

function Situacao({ titulo, subtitulo, pendencias }: { titulo: string; subtitulo: string; pendencias: string[] }) {
  const pronto = pendencias.length === 0;
  return (
    <div className={`rounded-xl border p-4 ${pronto ? "border-green-200 bg-green-50" : "border-amber-200 bg-amber-50"}`}>
      <p className="font-semibold">{titulo}</p>
      <p className="text-xs text-slate-600">{subtitulo}</p>
      {pronto ? (
        <p className="mt-2 text-sm font-medium text-green-800">✓ Dados completos</p>
      ) : (
        <>
          <p className="mt-2 text-sm font-medium text-amber-900">Falta preencher:</p>
          <ul className="mt-1 list-disc pl-5 text-sm text-amber-900">
            {pendencias.map((p) => (
              <li key={p}>{p.startsWith("CNPJ") ? <Link href="/ajustes/oficina" className="alvo-toque underline">{p}</Link> : p}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export default async function PaginaFiscal() {
  const { supabase, perfil } = await exigirPerfil();
  if (perfil.papel !== "admin") redirect("/ajustes");
  const [{ data: oficina }, { data: f }, { count: semNcm }] = await Promise.all([
    supabase.from("oficinas").select("cnpj, nome, endereco").eq("id", perfil.oficina_id).single(),
    supabase.from("fiscal_oficinas").select("*").eq("oficina_id", perfil.oficina_id).maybeSingle(),
    supabase.from("pecas").select("id", { count: "exact", head: true }).eq("ativo", true).or("ncm.is.null,origem.is.null"),
  ]);
  const dados = f as DadosFiscais | null;
  const t = (v: string | number | null | undefined) => (v == null ? "" : String(v));
  const inicial: Record<string, string> = {
    razao_social: t(dados?.razao_social),
    inscricao_estadual: t(dados?.inscricao_estadual),
    inscricao_municipal: t(dados?.inscricao_municipal),
    regime_tributario: t(dados?.regime_tributario),
    cnae: t(dados?.cnae),
    cep: formatarCep(dados?.cep),
    logradouro: t(dados?.logradouro),
    numero: t(dados?.numero),
    complemento: t(dados?.complemento),
    bairro: t(dados?.bairro),
    municipio: t(dados?.municipio),
    uf: t(dados?.uf),
    codigo_ibge: t(dados?.codigo_ibge),
    nfse_item_lc116: t(dados?.nfse_item_lc116),
    nfse_codigo_tributacao: t(dados?.nfse_codigo_tributacao),
    nfse_nbs: formatarNbs(dados?.nfse_nbs),
    nfse_aliquota_iss: dados?.nfse_aliquota_iss != null ? numeroParaTexto(Number(dados.nfse_aliquota_iss), 2) : "",
    nfse_iss_retido: dados?.nfse_iss_retido ? "on" : "",
    nfe_cfop_interno: t(dados?.nfe_cfop_interno),
    nfe_cfop_externo: t(dados?.nfe_cfop_externo),
    nfe_cst_csosn: t(dados?.nfe_cst_csosn),
    nfe_serie: t(dados?.nfe_serie ?? 1),
    nfe_proximo_numero: t(dados?.nfe_proximo_numero ?? 1),
    ambiente: dados?.ambiente ?? "homologacao",
  };
  const nfse = pendenciasNfse(oficina?.cnpj, dados);
  const nfe = pendenciasNfe(oficina?.cnpj, dados);
  return (
    <>
      <Link href="/ajustes" className="alvo-toque mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">← Ajustes</Link>
      <Cabecalho titulo="Dados fiscais"
        descricao="Cada atendimento terá duas notas: a de serviço (NFS-e, para a prefeitura) e a de peças (NF-e, para a Sefaz). Confirme os códigos com o seu contador." />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Situacao titulo="Nota de serviço (NFS-e)" subtitulo="Mão de obra · ISS" pendencias={nfse} />
        <Situacao titulo="Nota de peças (NF-e)" subtitulo="Mercadorias · ICMS" pendencias={nfe} />
        <div className={`rounded-xl border p-4 ${semNcm ? "border-amber-200 bg-amber-50" : "border-green-200 bg-green-50"}`}>
          <p className="font-semibold">Peças</p>
          <p className="text-xs text-slate-600">NCM e origem em cada peça ativa</p>
          {semNcm ? (
            <p className="mt-2 text-sm text-amber-900">
              <strong>{semNcm}</strong> {semNcm === 1 ? "peça sem" : "peças sem"} NCM ou origem.{" "}
              <Link href="/ajustes/pecas?fiscal=pendente" className="font-semibold underline">Ver peças</Link>
            </p>
          ) : (
            <p className="mt-2 text-sm font-medium text-green-800">✓ Todas classificadas</p>
          )}
        </div>
      </div>
      <Cartao>
        <FormFiscal inicial={inicial} />
      </Cartao>
    </>
  );
}
