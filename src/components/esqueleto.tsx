/** Blocos cinza pulsando enquanto a próxima tela carrega (mostra que o toque foi recebido). */
const Bloco = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-lg bg-slate-200 animate-[pulsar_1.4s_ease-in-out_infinite] ${className}`} />
);

export function EsqueletoTela({ cartoes = 3 }: { cartoes?: number }) {
  return (
    <div role="status" aria-label="Carregando" aria-busy="true">
      <Bloco className="mb-2 h-8 w-48" />
      <Bloco className="mb-8 h-4 w-72 max-w-full" />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <Bloco key={i} className="h-20" />)}
      </div>
      <div className="flex flex-col gap-4">
        {Array.from({ length: cartoes }, (_, i) => (
          <div key={i} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
            <Bloco className="mb-4 h-5 w-40" />
            <Bloco className="mb-2 h-4 w-full" />
            <Bloco className="mb-2 h-4 w-5/6" />
            <Bloco className="h-4 w-2/3" />
          </div>
        ))}
      </div>
      <span className="sr-only">Carregando…</span>
    </div>
  );
}

export function EsqueletoPublico() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <EsqueletoTela cartoes={2} />
    </main>
  );
}
