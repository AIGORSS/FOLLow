import { createClient } from "@/lib/supabase/server";

const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Célula CSV com ; (Excel em português) e proteção contra fórmulas. */
const celula = (v: unknown) => {
  let t = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const numero = (v: number) => String(v).replace(".", ",");

export async function GET(req: Request) {
  const url = new URL(req.url);
  const de = url.searchParams.get("de") ?? "";
  const ate = url.searchParams.get("ate") ?? "";
  const supabase = await createClient();
  const { data: admin } = await supabase.rpc("eh_admin_plataforma");
  if (!admin) return new Response("Não encontrado", { status: 404 });
  const { data, error } = await supabase.rpc("plataforma_pagamentos", {
    p_inicio: (DATA.test(de) ? de : null) as string, p_fim: (DATA.test(ate) ? ate : null) as string,
  });
  if (error) return new Response(error.message, { status: 400 });
  const linhas = [
    ["Data", "Oficina", "Valor", "Meses", "Forma", "Validade anterior", "Nova validade", "Observação", "Registrado em"].join(";"),
    ...((data ?? []) as Record<string, unknown>[]).map((g) => [
      celula(g.pago_em), celula(g.oficina), numero(Number(g.valor)), celula(g.meses), celula(g.forma),
      celula(g.validade_antes), celula(g.validade_nova), celula(g.observacao), celula(g.registrado_em),
    ].join(";")),
  ];
  return new Response(`﻿${linhas.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="recebimentos-autosyn-${DATA.test(de) ? de : "inicio"}-a-${DATA.test(ate) ? ate : "hoje"}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
