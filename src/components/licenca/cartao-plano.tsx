import { ESTADOS, MODULOS, dataBR, prazoTexto, usoPct, usoTexto, type MinhaLicenca } from "@/lib/licenca";
import { linkWhatsApp } from "@/lib/validacao";
import { Etiqueta } from "@/components/ui";

/** Resumo da assinatura para o dono da oficina (em Ajustes). */
export function CartaoPlano({ licenca }: { licenca: MinhaLicenca }) {
  const estado = ESTADOS[licenca.estado];
  const zap = linkWhatsApp(licenca.contato_whatsapp);
  const usos = [
    { rotulo: "Usuários", uso: licenca.usuarios, limite: licenca.max_usuarios, un: "" },
    { rotulo: "Atendimentos neste mês", uso: licenca.atendimentos_mes, limite: licenca.max_atendimentos_mes, un: "" },
    { rotulo: "Fotos e arquivos", uso: Math.round(licenca.armazenamento_mb), limite: licenca.max_armazenamento_mb, un: " MB" },
  ];
  return (
    <section id="plano" className="mb-6 scroll-mt-20 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm text-slate-500">Seu plano</p>
          <p className="text-lg font-bold">{licenca.plano ?? "—"}{licenca.em_teste ? " · teste grátis" : ""}</p>
        </div>
        <Etiqueta cor={estado.cor}>{estado.rotulo}</Etiqueta>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {licenca.ate ? <>Válido até {dataBR(licenca.ate)} ({prazoTexto(licenca.dias)})</> : "Sem data de vencimento"}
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
      {zap && (
        <a href={`${zap}?text=${encodeURIComponent("Olá! Quero falar sobre o meu plano do AutoSyn.")}`} target="_blank" rel="noopener noreferrer"
          className="mt-4 inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 text-sm font-semibold hover:bg-slate-50">
          Renovar ou mudar de plano
        </a>
      )}
    </section>
  );
}
