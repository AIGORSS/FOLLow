import { autorizadoPorSegredo } from "@/lib/segredo";
import { createAdminClient } from "@/lib/supabase/admin";
import { asaasLigado, linkDePagamento } from "@/lib/asaas";
import { registrarAlerta } from "@/lib/alertas";

// Chamado todo dia pelo agendamento "cobrancas" (vercel.json): para cada oficina com a licença
// (ou o teste) vencendo dentro do prazo de aviso e sem cobrança em aberto, gera a cobrança no Asaas.
// O próprio Asaas manda o link por e-mail/SMS e lembra antes e depois do vencimento.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!autorizadoPorSegredo(request)) {
    return new Response("Unauthorized", { status: 401 });
  }
  // Cobrança sozinha só depois de ligada de propósito (ASAAS_COBRAR_SOZINHO=sim): o botão Pagar funciona sem isso.
  if (!asaasLigado() || process.env.ASAAS_COBRAR_SOZINHO?.trim() !== "sim") return Response.json({ ligado: false });
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("asaas_cobrancas_a_gerar");
  if (error) return Response.json({ erro: error.message }, { status: 500 });

  let geradas = 0;
  const falhas: string[] = [];
  for (const o of (data ?? []) as { oficina_id: string; meses: number; vencimento: string }[]) {
    try {
      const r = await linkDePagamento(admin, o.oficina_id, { meses: o.meses, origem: "automatica", vencimento: o.vencimento });
      if (r.nova) geradas++;
    } catch (e) {
      falhas.push(`${o.oficina_id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  const { data: limpos } = await admin.rpc("asaas_limpar_eventos");
  if (falhas.length) {
    await registrarAlerta({
      tipo: "erro", chave: "asaas-cobrancas", titulo: `${falhas.length} cobrança(s) automática(s) não foram geradas`,
      detalhe: falhas.join("\n").slice(0, 1800),
    });
  }
  const resultado = { geradas, falhas: falhas.length, eventosLimpos: Number(limpos ?? 0) };
  console.log("cobrancas", JSON.stringify(resultado));
  return Response.json(resultado);
}
