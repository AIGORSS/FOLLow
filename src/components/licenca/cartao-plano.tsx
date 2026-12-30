import { ESTADOS, FORMAS_PAGAMENTO, MODULOS, dataBR, nomeCiclo, prazoTexto, usoPct, usoTexto, type Fatura, type MinhaLicenca } from "@/lib/licenca";
import { moeda } from "@/lib/orcamento";
import { CopiarLink } from "./copiar-link";
import { linkWhatsApp } from "@/lib/validacao";
import { Etiqueta } from "@/components/ui";
import { PagarAssinatura, type Pagamento } from "./pagar-assinatura";

/** Resumo da assinatura para o dono da oficina (em Ajustes). */
export function CartaoPlano({ licenca, faturas = [], origem = "", pagamento = null }: {
  licenca: MinhaLicenca; faturas?: Fatura[]; origem?: string; pagamento?: Pagamento | null;
}) {
  const forma = Object.fromEntries(FORMAS_PAGAMENTO.map((f) => [f.valor, f.rotulo])) as Record<string, string>;
  const linkIndicacao = licenca.codigo_indicacao && origem ? `${origem}/cadastro?ind=${licenca.codigo_indicacao}` : null;
  const bonus = licenca.indicacao_meses ?? 0;
  const estado = ESTADOS[licenca.estado];
  const zap = linkWhatsApp(licenca.contato_whatsapp);
  const usos = [
    { rotulo: "Usuários", uso: licenca.usuarios, limite: licenca.max_usuarios, un: "" },
    { rotulo: "Atendimentos neste mês", uso: licenca.atendimentos_mes, limite: licenca.max_atendimentos_mes, un: "" },
    { rotulo: "Fotos e arquivos", uso: Math.round(licenca.armazenamento_mb), limite: licenca.max_armazenamento_mb, un: " MB" },
  ];
  return (
    <section id="plano" className="mb-6 scroll-mt-20 painel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm text-slate-500">Seu plano</p>
          <p className="text-lg font-bold">{licenca.plano ?? "—"}{licenca.em_teste ? " · teste grátis" : ""}</p>
        </div>
        <Etiqueta cor={estado.cor}>{estado.rotulo}</Etiqueta>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {licenca.ate ? <>Válido até {dataBR(licenca.ate)} ({prazoTexto(licenca.dias)})</> : "Sem data de vencimento"}
        {!licenca.em_teste && licenca.preco_mensal ? <> · {moeda(licenca.preco_mensal)}/mês{licenca.ciclo_meses && licenca.ciclo_meses > 1 ? `, cobrança ${nomeCiclo(licenca.ciclo_meses).toLowerCase()}` : ""}</> : null}
      </p>
      <dl className="mt-4 grid gap-3 sm:grid-cols-3">
        {usos.map((u) => (
          <div key={u.rotulo}>
            <dt className="text-xs text-slate-500">{u.rotulo}</dt>
            <dd className="text-sm font-medium">{usoTexto(u.uso, u.limite, u.un)}</dd>
            {u.limite != null && (
              <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                <div className={`h-1.5 rounded-full ${usoPct(u.uso, u.limite) >= 90 ? "bg-red-500" : "bg-marca-600"}`} style={{ width: `${usoPct(u.uso, u.limite)}%` }} />
              </div>
            )}
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-slate-500">
        Módulos: {MODULOS.map((m) => `${licenca.modulos.includes(m.valor) ? "✓" : "✗"} ${m.rotulo}`).join(" · ")}
      </p>
      {pagamento && licenca.ate && <PagarAssinatura pagamento={pagamento} />}
      {faturas.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-semibold">Pagamentos e recibos ({faturas.length})</summary>
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {faturas.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{dataBR(f.pago_em)} · <strong>{moeda(f.valor)}</strong> · {forma[f.forma] ?? f.forma} · {f.meses} {f.meses === 1 ? "mês" : "meses"}</span>
                <a href={`/recibo-assinatura/${f.id}`} target="_blank" className="font-semibold text-marca-700 hover:underline">Recibo</a>
              </li>
            ))}
          </ul>
        </details>
      )}
      {linkIndicacao && bonus > 0 && (
        <div className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-950">
          <p className="font-semibold">Indique o AutoSyn e ganhe {bonus === 1 ? "1 mês grátis" : `${bonus} meses grátis`}</p>
          <p className="mt-1">Quando uma oficina se cadastrar pelo seu link e fizer o primeiro pagamento, sua licença ganha {bonus === 1 ? "1 mês" : `${bonus} meses`}.</p>
          <CopiarLink link={linkIndicacao} />
          {(licenca.indicacoes ?? 0) > 0 && (
            <p className="mt-2 text-xs">{licenca.indicacoes} {licenca.indicacoes === 1 ? "oficina se cadastrou" : "oficinas se cadastraram"} pelo seu link · {licenca.indicacoes_pagas ?? 0} já {licenca.indicacoes_pagas === 1 ? "virou bônus" : "viraram bônus"}</p>
          )}
        </div>
      )}
      {zap && (
        <a href={`${zap}?text=${encodeURIComponent("Olá! Quero falar sobre o meu plano do AutoSyn.")}`} target="_blank" rel="noopener noreferrer"
          className="botao-3d botao-3d-claro mt-4 inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 text-sm font-semibold hover:bg-slate-50">
          Renovar ou mudar de plano
        </a>
      )}
    </section>
  );
}
