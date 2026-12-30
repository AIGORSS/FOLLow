import { autorizadoPorSegredo } from "@/lib/segredo";
import { createAdminClient } from "@/lib/supabase/admin";
import { fazerBackup, senhaDoBackup } from "@/lib/backup";
import { registrarAlerta } from "@/lib/alertas";

// Chamado todo dia pelo agendamento "backup" (vercel.json): copia o banco inteiro (app, contas e
// lista de arquivos), cifra com BACKUP_SENHA e guarda no Vercel Blob privado por 30 dias.
// Precisa de CRON_SECRET, SUPABASE_SECRET_KEY, BACKUP_SENHA e BLOB_READ_WRITE_TOKEN na Vercel.
// Como restaurar: docs/autosyn/BACKUP.md.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!autorizadoPorSegredo(request)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const senha = senhaDoBackup();
  try {
    if (!senha) throw new Error("BACKUP_SENHA falta ou tem menos de 24 caracteres");
    if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error("BLOB_READ_WRITE_TOKEN falta (Vercel Blob não conectado)");
    const resultado = await fazerBackup(createAdminClient(), senha);
    console.log("backup", JSON.stringify(resultado));
    return Response.json(resultado);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("backup", msg);
    await registrarAlerta({ tipo: "erro", chave: "backup-diario", titulo: "O backup diário falhou", detalhe: msg });
    return Response.json({ erro: msg }, { status: 500 });
  }
}
