"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Botao } from "@/components/ui";
import { avisar } from "@/components/toast";
import { CATALOGO_PADRAO } from "@/lib/diagnostico";
import { carregarCatalogoPadrao } from "../catalogo-actions";

/** Cadastra de uma vez os serviços comuns por grupo (sem preço; os existentes não mudam). */
export function CarregarPadrao({ vazio }: { vazio: boolean }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-dashed border-slate-300 bg-white p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="text-slate-600">
        {vazio ? "Comece pelo catálogo padrão: " : "Faltou algum serviço comum? "}
        {CATALOGO_PADRAO.length} serviços em grupos (Suspensão, Freios, Motor…), sem preço. Os que você já tem não mudam.
      </p>
      <Botao variante="secundario" disabled={pendente} className="shrink-0" onClick={() => iniciar(async () => {
        const r = await carregarCatalogoPadrao();
        if (r.erro) return avisar(r.erro, "erro");
        avisar(r.inseridos ? `${r.inseridos} serviços adicionados. Defina os preços.` : "Todos os serviços padrão já estavam cadastrados.");
        router.refresh();
      })}>
        {pendente ? "Adicionando…" : "Adicionar serviços padrão"}
      </Botao>
    </div>
  );
}
