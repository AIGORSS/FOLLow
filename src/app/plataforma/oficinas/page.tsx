import type { Metadata } from "next";
import Link from "next/link";
import { obterSessao } from "@/lib/sessao";
import { moeda } from "@/lib/orcamento";
import { ESTADOS, dataBR, faixaSaude, nomeCiclo, prazoTexto, usoTexto } from "@/lib/licenca";
import { Alerta, Etiqueta, Vazio } from "@/components/ui";
import type { OficinaLista } from "../tipos";

export const metadata: Metadata = { title: "Plataforma · oficinas" };

const FILTROS = [
  { valor: "todas", rotulo: "Todas" },
  { valor: "teste", rotulo: "Em teste" },
  { valor: "em_dia", rotulo: "Em dia" },
  { valor: "vencendo", rotulo: "Vencendo" },
  { valor: "vencidas", rotulo: "Vencidas" },
  { valor: "bloqueadas", rotulo: "Bloqueadas" },
] as const;
type Filtro = (typeof FILTROS)[number]["valor"];

function passa(o: OficinaLista, f: Filtro) {
  switch (f) {
    case "teste": return o.em_teste && ["teste", "vencendo"].includes(o.licenca_estado);
    case "em_dia": return ["ativa", "teste"].includes(o.licenca_estado);
    case "vencendo": return o.licenca_estado === "vencendo";
    case "vencidas": return ["carencia", "somente_leitura"].includes(o.licenca_estado);
    case "bloqueadas": return o.licenca_estado === "bloqueada";
    default: return true;
  }
}

const sem = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default async function PaginaOficinas({ searchParams }: { searchParams: Promise<{ filtro?: string; q?: string; encerrada?: string }> }) {
  const p = await searchParams;
  const filtro = (FILTROS.find((f) => f.valor === p.filtro)?.valor ?? "todas") as Filtro;
  const busca = sem((p.q ?? "").slice(0, 60).trim());
  const { supabase } = await obterSessao();
  const { data, error } = await supabase.rpc("plataforma_oficinas");
  const todas = ((data ?? []) as OficinaLista[]).filter((o) => o.acesso === "liberada");
  const lista = todas.filter((o) => passa(o, filtro) && (!busca || sem(`${o.nome} ${o.cidade ?? ""} ${o.responsavel_nome ?? ""} ${o.responsavel_email ?? ""}`).includes(busca)));

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Oficinas</h1>
        <p className="mt-1 text-sm text-slate-600">{todas.length} {todas.length === 1 ? "oficina liberada" : "oficinas liberadas"}. Toque numa oficina para mudar plano, validade, registrar pagamento ou bloquear.</p>
      </div>
      {error && <Alerta>{error.message}</Alerta>}
      {p.encerrada && <Alerta tipo="sucesso">Oficina encerrada: dados, arquivos e logins da equipe foram apagados.</Alerta>}

      <form className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {FILTROS.map((f) => {
            const n = todas.filter((o) => passa(o, f.valor)).length;
            const ativo = f.valor === filtro;
            const q = p.q ? `&q=${encodeURIComponent(p.q)}` : "";
            return (
              <Link key={f.valor} href={`/plataforma/oficinas?filtro=${f.valor}${q}`} aria-current={ativo ? "page" : undefined}
                className={`flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold ${ativo ? "border-marca-600 bg-marca-50 text-marca-700" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"}`}>
                {f.rotulo} <span className="text-xs font-normal text-slate-500">{n}</span>
              </Link>
            );
          })}
        </div>
        <input type="hidden" name="filtro" value={filtro} />
        <label className="sm:w-72">
          <span className="sr-only">Buscar oficina</span>
          <input name="q" defaultValue={p.q ?? ""} placeholder="Buscar por nome, cidade ou responsável"
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm" />
        </label>
      </form>

      {lista.length === 0 ? (
        <Vazio titulo="Nenhuma oficina aqui">Tente outro filtro ou busca.</Vazio>
      ) : (
        <>
          {/* Celular: cartões */}
          <ul className="flex flex-col gap-2 md:hidden">
            {lista.map((o) => (
              <li key={o.oficina_id}>
                <Link href={`/plataforma/oficinas/${o.oficina_id}`} className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-marca-300">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold">{o.nome}</p>
                      <p className="text-sm text-slate-600">{o.cidade ?? "—"} · {o.plano ?? "Sem plano"}</p>
                    </div>
                    <Etiqueta cor={ESTADOS[o.licenca_estado].cor}>{ESTADOS[o.licenca_estado].rotulo}</Etiqueta>
                  </div>
                  <p className="mt-2 text-sm text-slate-600">
                    {o.licenca_ate ? `${dataBR(o.licenca_ate)} · ${prazoTexto(o.dias)}` : "Sem vencimento"} · {usoTexto(o.usuarios, o.max_usuarios)} usuários
                    {o.saude ? <> · saúde <Etiqueta cor={faixaSaude(o.saude.nota).cor}>{o.saude.nota}</Etiqueta></> : null}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
          {/* Computador: tabela */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Oficina</th>
                  <th className="px-4 py-3 font-semibold">Plano</th>
                  <th className="px-4 py-3 font-semibold">Validade</th>
                  <th className="px-4 py-3 font-semibold">Situação</th>
                  <th className="px-4 py-3 font-semibold">Usuários</th>
                  <th className="px-4 py-3 font-semibold">Atend. no mês</th>
                  <th className="px-4 py-3 font-semibold">Saúde</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lista.map((o) => (
                  <tr key={o.oficina_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link href={`/plataforma/oficinas/${o.oficina_id}`} className="font-semibold text-slate-900 hover:underline">{o.nome}</Link>
                      <p className="text-xs text-slate-500">{o.cidade ?? "—"}{o.responsavel_nome ? ` · ${o.responsavel_nome}` : ""}</p>
                    </td>
                    <td className="px-4 py-3">{o.plano ?? "—"}<p className="text-xs text-slate-500">{o.em_teste ? "teste grátis" : `${moeda(o.preco_mensal)}/mês${o.ciclo_meses > 1 ? ` · ${nomeCiclo(o.ciclo_meses).toLowerCase()}` : ""}`}</p></td>
                    <td className="px-4 py-3">{o.licenca_ate ? dataBR(o.licenca_ate) : "Sem vencimento"}<p className="text-xs text-slate-500">{o.licenca_ate ? prazoTexto(o.dias) : ""}</p></td>
                    <td className="px-4 py-3"><Etiqueta cor={ESTADOS[o.licenca_estado].cor}>{ESTADOS[o.licenca_estado].rotulo}</Etiqueta></td>
                    <td className="px-4 py-3">{usoTexto(o.usuarios, o.max_usuarios)}</td>
                    <td className="px-4 py-3">{usoTexto(o.atendimentos_mes, o.max_atendimentos_mes)}</td>
                    <td className="px-4 py-3">
                      {o.saude ? <Etiqueta cor={faixaSaude(o.saude.nota).cor}>{o.saude.nota}</Etiqueta> : "—"}
                      <p className="text-xs text-slate-500">{o.ultimo_uso ? new Date(o.ultimo_uso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "sem uso"}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
