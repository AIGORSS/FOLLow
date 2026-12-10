"use client";
import Link from "next/link";
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { CHAVE_VISTO, contarNaoLidos, haQuanto, type AvisoApp, type TipoAvisoApp } from "@/lib/avisos-app";
import { carregarAvisosApp } from "@/app/(app)/avisos-actions";
import { Icone, type NomeIcone } from "@/components/icone";
import { AvisosAparelho } from "@/components/avisos-aparelho";

const ICONE_AVISO: Record<TipoAvisoApp, NomeIcone> = {
  orcamento: "dinheiro",
  comentario: "conversa",
  peca: "peca",
  assinatura: "assinatura",
  agenda: "calendario",
  etapa: "chave",
  excecao: "alerta",
};

// "Visto em" guardado no aparelho, lido como loja externa (sem divergência servidor × navegador).
const ouvintes = new Set<() => void>();
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
const lerVisto = () => { try { return localStorage.getItem(CHAVE_VISTO); } catch { return null; } };
function marcarVisto(quando: string) {
  try { localStorage.setItem(CHAVE_VISTO, quando); } catch { /* sem armazenamento */ }
  ouvintes.forEach((f) => f());
}

/** Sininho com o que aconteceu na oficina nos últimos dias. `escuro`: na barra lateral escura. */
export function Sino({ escuro = false, chavePush = null }: { escuro?: boolean; chavePush?: string | null }) {
  const [avisos, setAvisos] = useState<AvisoApp[] | null>(null);
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState(false);
  const [agora, setAgora] = useState(0);
  const [vistoAoAbrir, setVistoAoAbrir] = useState<string | null>(null);
  const visto = useSyncExternalStore(assinar, lerVisto, () => null);
  const caminho = usePathname();

  async function carregar() {
    if (document.visibilityState === "hidden") return;
    try {
      const lista = await carregarAvisosApp();
      setAvisos(lista);
      setAgora(Date.now());
      setErro(false);
    } catch {
      setErro(true);
    }
  }
  const carregarNoEfeito = useEffectEvent(() => { void carregar(); });

  useEffect(() => {
    // Primeira carga logo depois de montar; depois a cada 2 min e ao voltar para a aba.
    const primeira = window.setTimeout(carregarNoEfeito, 0);
    const intervalo = window.setInterval(carregarNoEfeito, 120_000);
    const aoVoltar = () => { if (document.visibilityState === "visible") carregarNoEfeito(); };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      window.clearTimeout(primeira);
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, []);

  // Fecha ao trocar de tela.
  const [ultimo, setUltimo] = useState(caminho);
  if (ultimo !== caminho) { setUltimo(caminho); setAberto(false); }

  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [aberto]);

  const naoLidos = avisos ? contarNaoLidos(avisos, visto) : 0;

  function alternar() {
    if (aberto) {
      setAberto(false);
      return;
    }
    setAberto(true);
    setVistoAoAbrir(visto);
    void carregar();
    // Ao abrir, tudo o que está na lista passa a contar como visto (os novos continuam destacados nesta abertura).
    if (avisos?.length) marcarVisto(avisos[0].quando);
  }

  return (
    <>
      <button
        type="button"
        onClick={alternar}
        aria-expanded={aberto}
        aria-label={naoLidos ? `Avisos: ${naoLidos} novo(s)` : "Avisos"}
        className={`relative flex h-11 w-11 items-center justify-center rounded-full ${escuro ? "text-[#cbd5e1] hover:bg-[#1e293b] hover:text-white" : "text-slate-600 hover:bg-slate-100"}`}
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0" />
        </svg>
        {naoLidos > 0 && (
          <span className="absolute right-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">
            {naoLidos > 9 ? "9+" : naoLidos}
          </span>
        )}
      </button>

      {/* No corpo da página: o cabeçalho do celular tem desfoque, que prenderia o painel dentro dele. */}
      {aberto && createPortal(
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Avisos">
          <button aria-label="Fechar avisos" className="absolute inset-0 bg-black/30" onClick={() => setAberto(false)} />
          <div className="absolute inset-x-2 top-2 flex max-h-[80dvh] flex-col overflow-hidden rounded-2xl bg-white shadow-xl animate-[entrar_.15s_ease-out] md:left-64 md:right-auto md:top-4 md:w-96">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <p className="font-semibold">Avisos <span className="text-xs font-normal text-slate-500">· últimos 7 dias</span></p>
              <button type="button" onClick={() => setAberto(false)} className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100">Fechar</button>
            </div>
            <div className="overflow-y-auto">
              {erro && <p className="px-4 py-3 text-sm text-red-700">Não foi possível carregar os avisos. Verifique a internet.</p>}
              {avisos === null && !erro && <p className="px-4 py-6 text-center text-sm text-slate-500">Carregando…</p>}
              {avisos?.length === 0 && (
                <p className="px-4 py-8 text-center text-sm text-slate-500">Nada novo por aqui. Respostas de clientes, pedidos de peça e comentários aparecem neste sino.</p>
              )}
              <ul className="divide-y divide-slate-100">
                {avisos?.map((a) => {
                  const novo = !vistoAoAbrir || a.quando > vistoAoAbrir;
                  return (
                    <li key={a.id}>
                      <Link href={a.href} className={`flex gap-3 px-4 py-3 hover:bg-slate-50 ${novo ? "bg-marca-50" : ""}`}>
                        <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600"><Icone nome={ICONE_AVISO[a.tipo]} /></span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="truncate text-sm font-semibold">{a.titulo}</span>
                            <span className="shrink-0 text-xs text-slate-500">{haQuanto(a.quando, agora)}</span>
                          </span>
                          <span className="line-clamp-2 text-sm text-slate-600">{a.texto}</span>
                        </span>
                        {novo && <span className="sr-only">(novo)</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
            <AvisosAparelho chavePublica={chavePush} compacto />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
