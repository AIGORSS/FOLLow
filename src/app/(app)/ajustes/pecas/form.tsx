"use client";
import { Campo, Selecao } from "@/components/ui";
import { FormCatalogo } from "@/components/catalogo";
import { ORIGENS, pendenciasPeca } from "@/lib/fiscal";
import { PRECO_TRAVADO as TRAVADO } from "@/lib/permissoes";

const CAMPOS_FISCAIS = ["ncm", "cest", "origem", "cfop", "cst_csosn", "unidade", "gtin"];

export function FormPeca(props: { id: string | null; inicial: Record<string, string>; somenteLeitura?: boolean; margem: string; travarPrecos?: boolean }) {
  const { margem, travarPrecos, ...resto } = props;
  return (
    <FormCatalogo tabela="pecas" {...resto} campos={(v, e) => {
      const faltam = pendenciasPeca({ ncm: v.ncm || null, origem: v.origem ? Number(v.origem) : null });
      const abrir = CAMPOS_FISCAIS.some((c) => v[c] || e[c]);
      return (
        <>
          <Campo rotulo="Descrição" name="descricao" required defaultValue={v.descricao} erro={e.descricao} className="sm:col-span-2" placeholder="Ex.: Pastilha de freio dianteira" />
          <Campo rotulo="Código" name="codigo" defaultValue={v.codigo} erro={e.codigo} />
          <Campo rotulo="Marca" name="marca" defaultValue={v.marca} erro={e.marca} />
          <Campo rotulo="Custo (R$)" name="custo" required inputMode="decimal" defaultValue={v.custo} erro={e.custo} placeholder="0,00"
            readOnly={travarPrecos} dica={travarPrecos ? TRAVADO : undefined} />
          <Campo rotulo="Preço de venda (R$)" name="preco_venda" inputMode="decimal" defaultValue={v.preco_venda} erro={e.preco_venda}
            readOnly={travarPrecos} dica={travarPrecos ? TRAVADO : `Em branco: custo + margem padrão de ${margem}%`} />
          <Campo rotulo="Estoque mínimo" name="estoque_minimo" inputMode="decimal" defaultValue={v.estoque_minimo} erro={e.estoque_minimo} />
          <details open={abrir} className="group rounded-lg border border-slate-200 sm:col-span-2">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-4 py-2 text-sm font-semibold">
              <span>Dados fiscais (nota de peças · NF-e)</span>
              <span className={`text-xs font-medium ${faltam.length ? "text-amber-700" : "text-green-700"}`}>
                {faltam.length ? `Falta: ${faltam.join(" e ")}` : "✓ Pronta para NF-e"}
              </span>
            </summary>
            <div className="grid gap-4 border-t border-slate-200 p-4 sm:grid-cols-2">
              <Campo rotulo="NCM" name="ncm" inputMode="numeric" defaultValue={v.ncm} erro={e.ncm} placeholder="8708.30.90"
                dica="8 dígitos. Está na nota de compra do fornecedor." />
              <Selecao key={`origem-${v.origem}`} rotulo="Origem" name="origem" defaultValue={v.origem} erro={e.origem}>
                <option value="">Escolha…</option>
                {ORIGENS.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
              </Selecao>
              <Campo rotulo="CEST" name="cest" inputMode="numeric" defaultValue={v.cest} erro={e.cest} dica="Só para peças com substituição tributária." />
              <Campo rotulo="Unidade" name="unidade" defaultValue={v.unidade} erro={e.unidade} placeholder="UN" dica="Em branco: UN" />
              <Campo rotulo="CFOP próprio" name="cfop" inputMode="numeric" defaultValue={v.cfop} erro={e.cfop} dica="Em branco: o padrão dos Dados fiscais." />
              <Campo rotulo="CST/CSOSN próprio" name="cst_csosn" inputMode="numeric" defaultValue={v.cst_csosn} erro={e.cst_csosn} dica="Em branco: o padrão dos Dados fiscais." />
              <Campo rotulo="Código de barras (GTIN/EAN)" name="gtin" inputMode="numeric" defaultValue={v.gtin} erro={e.gtin} className="sm:col-span-2" dica="Opcional. Em branco sai como SEM GTIN." />
            </div>
          </details>
        </>
      );
    }} />
  );
}
