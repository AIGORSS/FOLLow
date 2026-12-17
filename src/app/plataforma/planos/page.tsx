import type { Metadata } from "next";
import { obterSessao } from "@/lib/sessao";
import { moeda } from "@/lib/orcamento";
import { MODULOS, dataBR } from "@/lib/licenca";
import { Alerta, Cartao, Etiqueta, CabecalhoPainel } from "@/components/ui";
import type { Cupom, Plano } from "../tipos";
import { EditarCupom, FormCupom, FormVitrine } from "../gestao-forms";
import { EditarPlano, NovoPlano } from "./form-plano";

export const metadata: Metadata = { title: "Plataforma · planos" };

const limite = (v: number | null, unidade: string) => (v == null ? `${unidade} sem limite` : `até ${v} ${unidade}`);

export default async function PaginaPlanos() {
  const { supabase } = await obterSessao();
  const [{ data, error }, { data: c }] = await Promise.all([
    supabase.rpc("plataforma_planos"),
    supabase.rpc("plataforma_cupons"),
  ]);
  const planos = (data ?? []) as Plano[];
  const cupons = (c ?? []) as Cupom[];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Planos</h1>
          <p className="mt-1 text-sm text-slate-600">
            Preço, limites e módulos. Mudanças valem na hora para todas as oficinas do plano. Os planos marcados em “Mostrar” aparecem
            na <a href="/planos" target="_blank" className="font-semibold text-marca-700 hover:underline">página pública de preços</a>.
          </p>
        </div>
        <NovoPlano />
      </div>
      {error && <Alerta>{error.message}</Alerta>}
      {planos.some((p) => p.preco_mensal === 0 && p.ativo) && (
        <Alerta tipo="info">Há planos com preço R$ 0,00. Defina os preços para a receita prevista ficar certa.</Alerta>
      )}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {planos.map((p) => (
          <li key={p.id}>
            <Cartao className={p.ativo ? "" : "opacity-70"}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-lg font-bold">{p.nome}</p>
                  <p className="text-2xl font-extrabold tracking-tight">{moeda(p.preco_mensal)}<span className="text-sm font-normal text-slate-500">/mês</span></p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {p.padrao && <Etiqueta cor="laranja">Padrão</Etiqueta>}
                  {p.destaque && <Etiqueta cor="verde">Destaque</Etiqueta>}
                  {!p.ativo && <Etiqueta>Inativo</Etiqueta>}
                </div>
              </div>
              {p.descricao && <p className="mt-2 text-sm text-slate-600">{p.descricao}</p>}
              <ul className="mt-3 space-y-1 text-sm">
                <li>👥 {limite(p.max_usuarios, "usuários")}</li>
                <li>🚗 {limite(p.max_atendimentos_mes, "atendimentos/mês")}</li>
                <li>📷 {p.max_armazenamento_mb == null ? "fotos sem limite" : `até ${Math.round((p.max_armazenamento_mb / 1024) * 10) / 10} GB de fotos`}</li>
              </ul>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {MODULOS.map((m) => (
                  <li key={m.valor}><Etiqueta cor={p.modulos.includes(m.valor) ? "verde" : "cinza"}>{p.modulos.includes(m.valor) ? "✓" : "✕"} {m.rotulo}</Etiqueta></li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-slate-500">{p.oficinas} {p.oficinas === 1 ? "oficina usa" : "oficinas usam"} este plano</p>
              <EditarPlano plano={p} />
              {p.ativo && <FormVitrine plano={p} />}
            </Cartao>
          </li>
        ))}
      </ul>

      <section className="mt-4 grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <CabecalhoPainel titulo="Cupons de desconto" icone="festa" tom="violeta" className="mb-0" />
          <p className="mt-1 text-sm text-slate-600">Aplique na página da oficina. O desconto vale pelos meses do cupom e depois volta ao preço normal.</p>
          <Cartao className="mt-3"><h3 className="mb-3 font-bold">Novo cupom</h3><FormCupom /></Cartao>
        </div>
        <ul className="flex flex-col gap-2 lg:col-span-3">
          {cupons.length === 0 && <li className="text-sm text-slate-500">Nenhum cupom criado.</li>}
          {cupons.map((x) => (
            <li key={x.id}>
              <Cartao className={`!p-4 ${x.ativo ? "" : "opacity-70"}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-lg font-bold">{x.codigo}</p>
                    <p className="text-sm text-slate-600">
                      −{String(x.desconto_pct).replace(".", ",")}% por {x.meses} {x.meses === 1 ? "mês" : "meses"} · usado {x.usos}
                      {x.max_usos != null ? ` de ${x.max_usos}` : ""} {x.usos === 1 ? "vez" : "vezes"}
                      {x.valido_ate ? ` · até ${dataBR(x.valido_ate)}` : ""}
                    </p>
                    {x.descricao && <p className="text-xs text-slate-500">{x.descricao}</p>}
                  </div>
                  {!x.ativo && <Etiqueta>Inativo</Etiqueta>}
                </div>
                <div className="mt-2"><EditarCupom cupom={x} /></div>
              </Cartao>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
