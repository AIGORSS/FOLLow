import { NOMES_AVARIA, type Avaria, type ItemChecklist, type MidiaChecklist } from "@/lib/tipos";
import { regiaoAvaria, resumoItens, rotuloSituacao } from "@/lib/checklist";
import { dataHora } from "@/lib/os";

type Dados = {
  itens: ItemChecklist[];
  avarias: Avaria[];
  assinado_por: string | null;
  finalizado_em: string | null;
  assinatura_remota?: boolean;
  assinatura_oficina_nome?: string | null;
  comentario_cliente?: string | null;
};

const COR = {
  atencao: "border-amber-200 bg-amber-50 text-amber-900",
  avaria: "border-red-200 bg-red-50 text-red-900",
  ausente: "border-slate-200 bg-slate-50 text-slate-800",
} as const;

/**
 * Cartão-resumo do check-list finalizado, na tela principal do atendimento:
 * o que pede atenção, as avarias, algumas fotos e um atalho para o check-list completo.
 */
export function ResumoChecklist({ dados, midia, href }: { dados: Dados; midia: MidiaChecklist | null; href: string }) {
  const r = resumoItens(dados.itens);
  const destaque = dados.itens
    .filter((i) => i.situacao === "avaria" || i.situacao === "atencao" || i.situacao === "ausente")
    .sort((a, b) => peso(a.situacao) - peso(b.situacao));
  const fotos = (midia?.fotos ?? [])
    .filter((f) => !f.referencia?.startsWith("video:"))
    // Fotos de avarias e de itens com problema primeiro.
    .sort((a, b) => pesoFoto(a.referencia) - pesoFoto(b.referencia))
    .slice(0, 6);
  const totalFotos = (midia?.fotos ?? []).filter((f) => !f.referencia?.startsWith("video:")).length;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-slate-600">
        Assinado por <strong className="text-slate-800">{dados.assinado_por}</strong>
        {dados.finalizado_em && <> em {dataHora(dados.finalizado_em)}</>}
        {dados.assinatura_remota && " pelo celular"}
        {dados.assinatura_oficina_nome && <> · conferido por {dados.assinatura_oficina_nome}</>}
      </p>

      <ul className="flex flex-wrap gap-1.5 text-xs font-semibold" aria-label="Situação dos itens">
        <li className="rounded-full bg-green-50 px-2.5 py-1 text-green-800">{r.ok} OK</li>
        {r.atencao > 0 && <li className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-800">{r.atencao} atenção</li>}
        {r.avaria > 0 && <li className="rounded-full bg-red-50 px-2.5 py-1 text-red-800">{r.avaria} problema</li>}
        {r.ausente > 0 && <li className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">{r.ausente} ausente</li>}
        <li className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
          {dados.avarias.length} {dados.avarias.length === 1 ? "avaria" : "avarias"}
        </li>
        <li className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">{totalFotos} {totalFotos === 1 ? "foto" : "fotos"}</li>
      </ul>

      {dados.comentario_cliente && (
        <blockquote className="rounded-lg border-l-4 border-marca-500 bg-marca-50 px-3 py-2 text-sm">
          <p className="text-xs font-semibold text-marca-700">Comentário do cliente ao assinar</p>
          <p className="whitespace-pre-line text-slate-800">“{dados.comentario_cliente}”</p>
        </blockquote>
      )}

      {destaque.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Pede atenção</p>
          <ul className="flex flex-col gap-1">
            {destaque.slice(0, 8).map((i, k) => (
              <li key={k} className={`rounded-lg border px-2.5 py-1.5 text-sm ${COR[i.situacao as keyof typeof COR]}`}>
                <span className="font-semibold">{rotuloSituacao(i.situacao, i)}</span> · {i.item}
                <span className="text-xs opacity-75"> ({i.categoria})</span>
                {i.valor != null && i.medida && <span className="tabular-nums"> · {i.valor.toLocaleString("pt-BR")} {i.medida.unidade}</span>}
                {i.obs && <span className="block text-xs opacity-90">{i.obs}</span>}
              </li>
            ))}
          </ul>
          {destaque.length > 8 && <p className="mt-1 text-xs text-slate-500">e mais {destaque.length - 8}…</p>}
        </div>
      )}

      {dados.avarias.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Avarias</p>
          <ul className="flex flex-col gap-0.5 text-sm text-slate-700">
            {dados.avarias.slice(0, 4).map((a, k) => (
              <li key={a.id ?? k}>
                <span className="font-medium">{k + 1}. {NOMES_AVARIA[a.tipo] ?? a.tipo}</span> · {regiaoAvaria(a.x, a.y, a.vista)}
                {a.preexistente && <span className="text-xs text-slate-500"> (já existia)</span>}
                {a.descricao && <span className="text-slate-500"> · {a.descricao}</span>}
              </li>
            ))}
          </ul>
          {dados.avarias.length > 4 && <p className="mt-0.5 text-xs text-slate-500">e mais {dados.avarias.length - 4}…</p>}
        </div>
      )}

      {fotos.length > 0 && (
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
          {fotos.map((f, k) => (
            <a key={f.id ?? k} href={f.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.url} alt={f.legenda ?? "Foto do check-list"} loading="lazy" className="aspect-square w-full object-cover" />
            </a>
          ))}
        </div>
      )}

      <a href={href} className="botao-3d botao-3d-claro inline-flex min-h-10 w-fit items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800">
        Ver check-list completo
      </a>
    </div>
  );
}

const peso = (s: ItemChecklist["situacao"]) => (s === "avaria" ? 0 : s === "atencao" ? 1 : 2);
const pesoFoto = (ref: string | null | undefined) =>
  ref?.startsWith("avaria:") ? 0 : ref?.startsWith("item:") ? 1 : ref?.startsWith("slot:") ? 2 : 3;
