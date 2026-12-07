import { compararChecklists, rotuloSituacao } from "@/lib/checklist";
import { NIVEIS_COMBUSTIVEL, type Avaria, type ItemChecklist, type Pertence } from "@/lib/tipos";

type Dados = { km: number | null; combustivel: number | null; itens: ItemChecklist[]; avarias: Avaria[]; pertences?: Pertence[] | null };

const nivel = (v: number | null) => NIVEIS_COMBUSTIVEL.find((n) => n.valor === v)?.rotulo ?? "—";
const num = (v: number) => v.toLocaleString("pt-BR");

/** Resumo do que mudou entre o check-list de entrada e o de saída. */
export function ComparacaoChecklists({ entrada, saida, className }: { entrada: Dados; saida: Dados; className?: string }) {
  const c = compararChecklists(entrada, saida);
  const cartao = "rounded-lg border border-slate-200 bg-white p-3";
  return (
    <section className={`break-inside-avoid rounded-xl border border-slate-200 bg-slate-50 p-4 ${className ?? ""}`}>
      <h2 className="mb-3 font-semibold">Entrada × saída</h2>
      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div className={cartao}>
          <p className="text-xs text-slate-500">Rodou na oficina</p>
          <p className={`font-semibold ${c.kmRodados != null && c.kmRodados > 50 ? "text-red-700" : ""}`}>
            {c.kmRodados != null ? `${num(c.kmRodados)} km` : "—"}
          </p>
        </div>
        <div className={cartao}>
          <p className="text-xs text-slate-500">Combustível</p>
          <p className="font-semibold">{nivel(c.combustivel.entrada)} → {nivel(c.combustivel.saida)}</p>
        </div>
        <div className={cartao}>
          <p className="text-xs text-slate-500">Avarias novas</p>
          <p className={`font-semibold ${c.avariasNovas ? "text-red-700" : "text-green-700"}`}>
            {c.avariasNovas} <span className="text-xs font-normal text-slate-500">(entrada: {c.avariasEntrada})</span>
          </p>
        </div>
        <div className={cartao}>
          <p className="text-xs text-slate-500">Pertences</p>
          <p className={`font-semibold ${c.pertencesNaoDevolvidos.length ? "text-red-700" : "text-green-700"}`}>
            {c.pertencesNaoDevolvidos.length ? `${c.pertencesNaoDevolvidos.length} a conferir` : "OK"}
          </p>
        </div>
      </div>
      {c.mudancas.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-200 text-sm">
          {c.mudancas.map((m) => (
            <li key={`${m.categoria}-${m.item}`} className="flex items-center justify-between gap-3 py-1.5">
              <span>{m.item}</span>
              <span className={`shrink-0 text-xs font-semibold ${m.sentido === "melhorou" ? "text-green-700" : m.sentido === "piorou" ? "text-red-700" : "text-slate-600"}`}>
                {m.sentido === "melhorou" ? "▲ " : m.sentido === "piorou" ? "▼ " : ""}
                {rotuloSituacao(m.de)}{m.valorDe != null ? ` (${num(m.valorDe)} ${m.unidade ?? ""})` : ""}
                {" → "}
                {rotuloSituacao(m.para)}{m.valorPara != null ? ` (${num(m.valorPara)} ${m.unidade ?? ""})` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
      {c.pertencesNaoDevolvidos.length > 0 && (
        <p className="mt-2 text-sm text-red-700">Não conferidos: {c.pertencesNaoDevolvidos.join(", ")}</p>
      )}
    </section>
  );
}
