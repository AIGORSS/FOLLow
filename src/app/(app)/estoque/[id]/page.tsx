import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { moeda } from "@/lib/orcamento";
import { dataHora } from "@/lib/os";
import {
  abaixoDoMinimo, NOMES_ORIGEM, NOMES_TIPO_MOVIMENTO, quantidade,
  type OrigemMovimento, type PecaEstoque, type TipoMovimento,
} from "@/lib/estoque";
import { Cabecalho, Cartao, Etiqueta } from "@/components/ui";
import { AtualizarTempoReal } from "@/components/os/tempo-real";
import { FormMovimento } from "./form";

export const metadata: Metadata = { title: "Peça no estoque" };

type Movimento = {
  id: string; tipo: TipoMovimento; quantidade: number; saldo_apos: number | null; custo_unitario: number | null;
  origem: OrigemMovimento; observacao: string | null; created_at: string; atendimento_id: string | null;
  atendimentos: { numero: number } | null; fornecedores: { nome: string } | null;
};

export default async function PecaEstoquePagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase, perfil } = await exigirPerfil();
  const editor = podeEditarCadastros(perfil.papel);
  const [{ data: peca }, { data: movs }, { data: fornecedores }] = await Promise.all([
    supabase.from("pecas").select("id, descricao, codigo, marca, custo, estoque_atual, estoque_minimo").eq("id", id).maybeSingle(),
    supabase
      .from("estoque_movimentos")
      .select("id, tipo, quantidade, saldo_apos, custo_unitario, origem, observacao, created_at, atendimento_id, atendimentos(numero), fornecedores(nome)")
      .eq("peca_id", id)
      .order("created_at", { ascending: false })
      .limit(100),
    editor ? supabase.from("fornecedores").select("id, nome").eq("ativo", true).order("nome") : Promise.resolve({ data: [] }),
  ]);
  if (!peca) notFound();
  const p = peca as PecaEstoque;
  const movimentos = (movs ?? []) as unknown as Movimento[];
  const baixo = abaixoDoMinimo(p);

  return (
    <>
      <Link href="/estoque" className="mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">← Estoque</Link>
      <Cabecalho titulo={p.descricao} descricao={[p.codigo, p.marca].filter(Boolean).join(" · ") || undefined} />
      <AtualizarTempoReal oficinaId={perfil.oficina_id} tabelas={["estoque_movimentos"]} />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className={`rounded-xl border bg-white p-4 shadow-sm ${baixo ? "border-red-300" : "border-slate-200"}`}>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Saldo</p>
          <p className={`mt-1 text-3xl font-bold tabular-nums ${baixo ? "text-red-700" : ""}`}>{quantidade(p.estoque_atual)}</p>
          {baixo && <Etiqueta cor="vermelho">Repor</Etiqueta>}
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Mínimo</p>
          <p className="mt-1 text-3xl font-bold tabular-nums">{quantidade(p.estoque_minimo)}</p>
          {editor && <Link href={`/ajustes/pecas/${p.id}`} className="text-xs font-medium text-marca-700 hover:underline">Alterar</Link>}
        </div>
        <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-1">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Custo</p>
          <p className="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">{moeda(p.custo)}</p>
        </div>
      </div>

      {editor && (
        <Cartao className="mb-6">
          <h2 className="mb-3 font-semibold">Registrar movimento</h2>
          <FormMovimento pecaId={p.id} saldo={Number(p.estoque_atual)} custo={Number(p.custo)}
            fornecedores={(fornecedores ?? []) as { id: string; nome: string }[]} />
        </Cartao>
      )}

      <Cartao>
        <h2 className="mb-3 font-semibold">Histórico</h2>
        {movimentos.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum movimento ainda.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {movimentos.map((m) => {
              const q = Number(m.quantidade);
              return (
                <li key={m.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0 text-sm">
                    <p className="font-medium">
                      {NOMES_TIPO_MOVIMENTO[m.tipo]}
                      <span className="font-normal text-slate-500"> · {NOMES_ORIGEM[m.origem]}</span>
                    </p>
                    <p className="text-slate-500">
                      {dataHora(m.created_at)}
                      {m.atendimento_id && m.atendimentos && (
                        <> · <Link href={`/atendimentos/${m.atendimento_id}`} className="text-marca-700 hover:underline">OS nº {m.atendimentos.numero}</Link></>
                      )}
                      {m.fornecedores && ` · ${m.fornecedores.nome}`}
                      {m.custo_unitario != null && ` · ${moeda(m.custo_unitario)} cada`}
                    </p>
                    {m.observacao && <p className="text-slate-600">{m.observacao}</p>}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`font-bold tabular-nums ${q > 0 ? "text-green-700" : "text-red-700"}`}>{q > 0 ? "+" : "−"}{quantidade(Math.abs(q))}</p>
                    {m.saldo_apos != null && <p className="text-xs text-slate-500 tabular-nums">saldo {quantidade(m.saldo_apos)}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Cartao>
    </>
  );
}
