"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CampoAssinatura, type AssinaturaHandle } from "@/components/checklist/assinatura";
import { Alerta, Botao } from "@/components/ui";
import { assinarPeloLink } from "./actions";

const paraDataUrl = (blob: Blob) =>
  new Promise<string>((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => falha(r.error);
    r.readAsDataURL(blob);
  });

export function FormAssinaturaRemota({ token, versao, nomeInicial, saida }: { token: string; versao: string; nomeInicial: string; saida: boolean }) {
  const [nome, setNome] = useState(nomeInicial);
  const [concordo, setConcordo] = useState(false);
  const [comentario, setComentario] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();
  const assinatura = useRef<AssinaturaHandle>(null);
  const router = useRouter();

  function enviar() {
    setErro(null);
    if (nome.trim().length < 2) return setErro("Informe seu nome.");
    if (!concordo) return setErro("Confirme que conferiu o check-list.");
    if (!assinatura.current || assinatura.current.vazia()) return setErro("Assine no quadro acima do botão.");
    iniciar(async () => {
      const blob = await assinatura.current!.paraBlob();
      if (!blob) return setErro("Não foi possível ler a assinatura.");
      const r = await assinarPeloLink(token, versao, nome, await paraDataUrl(blob), comentario);
      if (r.erro) return setErro(r.erro);
      router.refresh();
    });
  }

  return (
    <section id="assinar" className="rounded-xl border-2 border-marca-500 bg-white p-4 sm:p-5">
      <h2 className="mb-2 text-lg font-semibold">Assinar</h2>
      <p className="mb-3 text-sm text-slate-600">
        {saida
          ? "Ao assinar, você confirma que recebeu o veículo no estado descrito acima."
          : "Ao assinar, você concorda com o estado do veículo descrito acima no momento da entrada na oficina."}
      </p>
      {erro && <div className="mb-3"><Alerta>{erro}</Alerta></div>}
      <label htmlFor="nome" className="mb-1 block text-sm font-medium text-slate-700">Seu nome</label>
      <input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} autoComplete="name"
        className="mb-3 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base" />
      <label htmlFor="comentario" className="mb-1 block text-sm font-medium text-slate-700">
        Algo a acrescentar? <span className="font-normal text-slate-500">(opcional)</span>
      </label>
      <textarea id="comentario" value={comentario} onChange={(e) => setComentario(e.target.value)} maxLength={1000} rows={2}
        placeholder="Ex.: o risco na porta já existia; deixei o estepe no porta-malas."
        className="mb-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base" />
      <p className="mb-3 text-xs text-slate-500">A oficina recebe o seu comentário junto com a assinatura.</p>
      <CampoAssinatura ref={assinatura} />
      <label className="mt-3 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={concordo} onChange={(e) => setConcordo(e.target.checked)} className="mt-0.5 h-5 w-5 accent-marca-600" />
        Conferi as informações e as fotos deste check-list.
      </label>
      <Botao type="button" onClick={enviar} disabled={enviando} className="mt-4 w-full">
        {enviando ? "Enviando…" : "Assinar check-list"}
      </Botao>
      <p className="mt-2 text-xs text-slate-500">Registramos data, hora, endereço IP e o aparelho usado na assinatura.</p>
    </section>
  );
}
