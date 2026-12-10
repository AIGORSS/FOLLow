import type { Metadata } from "next";
import { obterSessao } from "@/lib/sessao";
import { moeda } from "@/lib/orcamento";
import { MODULOS } from "@/lib/licenca";
import { Alerta, Cartao, Etiqueta } from "@/components/ui";
import type { Plano } from "../tipos";
import { EditarPlano, NovoPlano } from "./form-plano";

export const metadata: Metadata = { title: "Plataforma · planos" };

const limite = (v: number | null, unidade: string) => (v == null ? `${unidade} sem limite` : `até ${v} ${unidade}`);

export default async function PaginaPlanos() {
  const { supabase } = await obterSessao();
  const { data, error } = await supabase.rpc("plataforma_planos");
  const planos = (data ?? []) as Plano[];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Planos</h1>
          <p className="mt-1 text-sm text-slate-600">Preço, limites e módulos. Mudanças valem na hora para todas as oficinas do plano.</p>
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
            </Cartao>
          </li>
        ))}
      </ul>
    </div>
  );
}
