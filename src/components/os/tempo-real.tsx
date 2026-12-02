"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Recarrega a página quando atendimentos/tarefas da oficina mudam (Supabase Realtime),
 * e ao voltar para a aba. Não renderiza nada.
 */
export function AtualizarTempoReal({ oficinaId, tabelas = ["atendimentos", "os_tarefas"] }: { oficinaId: string; tabelas?: string[] }) {
  const router = useRouter();
  const chave = tabelas.join(",");

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ativo = true;
    const canais: ReturnType<typeof supabase.channel>[] = [];
    const atualizar = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 400);
    };

    // O Realtime aplica o RLS com o token do usuário: sem ele a inscrição entra como "anon" e é recusada.
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!ativo || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);
      if (!ativo) return;
      // Um canal por tabela: se uma inscrição falhar, as outras continuam.
      for (const tabela of chave.split(",")) {
        canais.push(
          supabase
            .channel(`oficina-${oficinaId}-${tabela}`)
            .on("postgres_changes", { event: "*", schema: "public", table: tabela, filter: `oficina_id=eq.${oficinaId}` }, atualizar)
            .subscribe(),
        );
      }
    })();

    const aoVoltar = () => { if (document.visibilityState === "visible") atualizar(); };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      ativo = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", aoVoltar);
      for (const c of canais) supabase.removeChannel(c);
    };
  }, [oficinaId, chave, router]);

  return null;
}
