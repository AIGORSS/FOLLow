"use client";
import Link from "next/link";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { avisar } from "@/components/toast";
import { formatarPlaca, formatarTelefone } from "@/lib/validacao";
import type { ContatoPosVenda } from "@/lib/pos-venda-dados";
import { registrarContato } from "./actions";
import { Icone } from "@/components/icone";

const ROTULO_WHATS = { pesquisa: "Pedir avaliação", revisao: "Lembrar revisão", garantia: "Avisar garantia", pendencia: "Lembrar serviço" };

export function CartaoContato({ c, detalhe }: { c: ContatoPosVenda; detalhe: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const concluir = (msg?: string) =>
    iniciar(async () => {
      const r = await registrarContato(c.atendimentoId, c.tipo);
      if (r.erro) return avisar(r.erro, "erro");
      if (msg) avisar(msg);
      router.refresh();
    });

  return (
    <li className="flex flex-col gap-3 painel p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-semibold">{c.cliente}</span>
          <span className="font-mono text-xs text-slate-500">{formatarPlaca(c.placa)}</span>
          {c.veiculo && <span className="text-sm text-slate-600">{c.veiculo}</span>}
        </p>
        <p className="text-sm text-slate-600">
          {detalhe} · <Link href={`/atendimentos/${c.atendimentoId}`} className="text-marca-700 hover:underline">OS nº {c.numero}</Link>
        </p>
        {c.emailEm && (
          <p className="text-xs text-green-700">
            Lembrete enviado por e-mail em {new Date(c.emailEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}.
            {c.whatsapp ? " Reforce pelo WhatsApp, se quiser." : ""}
          </p>
        )}
        {!c.whatsapp && <p className="text-xs text-amber-700">Sem telefone válido cadastrado{c.telefone ? ` (${formatarTelefone(c.telefone)})` : ""}.</p>}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {c.whatsapp && (
          <a href={c.whatsapp} target="_blank" rel="noopener noreferrer" onClick={() => concluir()}
            className="botao-3d botao-3d-claro inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-green-200 bg-green-50 px-4 text-sm font-semibold text-green-800 hover:bg-green-100">
            <Icone nome="conversa" />
            {ROTULO_WHATS[c.tipo]}
          </a>
        )}
        <button type="button" disabled={pendente} onClick={() => concluir("Removido da lista.")}
          className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-60">
          {c.whatsapp ? "Dispensar" : "Feito"}
        </button>
      </div>
    </li>
  );
}

