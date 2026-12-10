"use client";
import { useActionState, useState, useTransition } from "react";
import { manterFotos, trocarLinkCliente } from "@/app/(app)/atendimentos/actions";
import { Alerta } from "@/components/ui";
import { BotaoConfirmar } from "@/components/botao-enviar";

const data = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export function PrivacidadeAtendimento({
  atendimentoId, reter, midiaRemovidaEm, linkExpiradoEm,
}: { atendimentoId: string; reter: boolean; midiaRemovidaEm: string | null; linkExpiradoEm: string | null }) {
  const [estado, acao] = useActionState(trocarLinkCliente.bind(null, atendimentoId), {});
  const [marcado, setMarcado] = useState(reter);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();

  return (
    <div className="flex flex-col gap-3 text-sm">
      {linkExpiradoEm && !estado.sucesso && (
        <p className="text-slate-600">O link do cliente expirou em {data(linkExpiradoEm)} (prazo em Ajustes → Privacidade).</p>
      )}
      <form action={acao} className="flex flex-col items-start gap-2">
        {estado.erro && <Alerta>{estado.erro}</Alerta>}
        {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
        <p className="text-slate-600">Enviou o link para a pessoa errada? Troque: o link atual deixa de abrir e um novo é gerado.</p>
        <BotaoConfirmar variante="secundario" mensagem="Trocar o link do cliente? O link atual (check-list, orçamento e acompanhamento) deixa de abrir.">
          Trocar link do cliente
        </BotaoConfirmar>
      </form>
      {midiaRemovidaEm ? (
        <p className="text-slate-600">Fotos e vídeos removidos em {data(midiaRemovidaEm)}, pelo prazo de guarda. A assinatura e os registros continuam.</p>
      ) : (
        <label className="flex items-start gap-3">
          <input
            type="checkbox" checked={marcado} disabled={salvando} className="mt-0.5 h-5 w-5 accent-marca-600"
            onChange={(e) => {
              const valor = e.target.checked;
              setMarcado(valor);
              setErro(null);
              iniciar(async () => {
                const r = await manterFotos(atendimentoId, valor);
                if (r.erro) { setErro(r.erro); setMarcado(!valor); }
              });
            }}
          />
          <span>
            Manter fotos e vídeos além do prazo de guarda
            <span className="block text-xs text-slate-500">Use quando houver reclamação ou garantia em aberto. Desmarque quando resolver.</span>
          </span>
        </label>
      )}
      {erro && <Alerta>{erro}</Alerta>}
    </div>
  );
}
