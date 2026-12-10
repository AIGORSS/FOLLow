"use server";
import { obterSessao } from "@/lib/sessao";
import { createAdminClient } from "@/lib/supabase/admin";
import { processarPush, pushConfigurado } from "@/lib/push";

/** Manda um aviso de teste para os aparelhos de quem está logado. */
export async function enviarAvisoTeste(): Promise<{ erro?: string }> {
  const { userId } = await obterSessao();
  if (!pushConfigurado()) return { erro: "O envio de avisos ainda não está configurado no servidor." };
  const supabase = createAdminClient();
  // Um teste por minuto por pessoa.
  const { count } = await supabase
    .from("push_fila").select("id", { count: "exact", head: true })
    .eq("usuario_id", userId).eq("tag", "teste").gte("created_at", new Date(Date.now() - 60_000).toISOString());
  if (count) return { erro: "Aguarde um minuto para testar de novo." };
  const { error } = await supabase.from("push_fila").insert({
    usuario_id: userId, titulo: "AutoSyn · teste", corpo: "Os avisos estão funcionando neste aparelho.", url: "/", tag: "teste",
  });
  if (error) return { erro: "Não foi possível enviar o teste." };
  await processarPush();
  return {};
}

/** Entrega os avisos pendentes (usado depois de ações feitas direto no navegador, como a aprovação do orçamento). */
export async function entregarAvisos(): Promise<void> {
  if (pushConfigurado()) await processarPush().catch(() => 0);
}
