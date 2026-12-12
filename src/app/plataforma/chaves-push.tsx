"use client";

import { useState } from "react";
import { bytesParaBase64Url, base64UrlParaBytes } from "@/lib/push-comum";

/** Gera o par de chaves VAPID no próprio navegador: nada sai deste aparelho. */
async function gerarChaves() {
  const par = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const jwk = await crypto.subtle.exportKey("jwk", par.privateKey);
  const x = base64UrlParaBytes(jwk.x!);
  const y = base64UrlParaBytes(jwk.y!);
  const publica = new Uint8Array(65);
  publica[0] = 4;
  publica.set(x, 1);
  publica.set(y, 33);
  return { publica: bytesParaBase64Url(publica), privada: jwk.d! };
}

function Campo({ nome, valor }: { nome: string; valor: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="mt-2">
      <p className="text-xs font-semibold text-slate-600">{nome}</p>
      <div className="mt-1 flex gap-2">
        <input readOnly value={valor} className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-2 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
        <button
          type="button"
          className="botao-3d botao-3d-claro min-h-10 shrink-0 rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-50"
          onClick={async () => {
            await navigator.clipboard?.writeText(valor).catch(() => {});
            setCopiado(true);
            setTimeout(() => setCopiado(false), 1500);
          }}
        >
          {copiado ? "Copiado" : "Copiar"}
        </button>
      </div>
    </div>
  );
}

export function ChavesPush() {
  const [chaves, setChaves] = useState<{ publica: string; privada: string } | null>(null);
  const [erro, setErro] = useState("");
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
      <p className="font-semibold">Notificações no celular ainda não estão ligadas</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>Gere as chaves abaixo (são criadas neste navegador e não são salvas em lugar nenhum).</li>
        <li>
          Na Vercel, em Settings → Environment Variables, crie <code>VAPID_PUBLIC_KEY</code> e <code>VAPID_PRIVATE_KEY</code>
          {" "}(marque a privada como Sensitive).
        </li>
        <li>Confira se <code>SUPABASE_SECRET_KEY</code> também está lá (Supabase → Project Settings → API Keys → Secret key).</li>
        <li>Faça um Redeploy. Depois cada pessoa ativa os avisos no sino do app.</li>
      </ol>
      {!chaves ? (
        <button
          type="button"
          className="mt-3 min-h-11 botao-3d botao-3d-primario rounded-lg bg-marca-600 px-4 font-semibold text-white hover:bg-marca-700"
          onClick={() => gerarChaves().then(setChaves).catch(() => setErro("Este navegador não conseguiu gerar as chaves. Tente no Chrome ou Safari atualizado."))}
        >
          Gerar chaves
        </button>
      ) : (
        <>
          <Campo nome="VAPID_PUBLIC_KEY" valor={chaves.publica} />
          <Campo nome="VAPID_PRIVATE_KEY" valor={chaves.privada} />
          <p className="mt-2 text-xs">Guarde a chave privada só na Vercel. Se gerar de novo, todos precisam ativar os avisos outra vez.</p>
        </>
      )}
      {erro && <p className="mt-2 text-red-700">{erro}</p>}
    </div>
  );
}
