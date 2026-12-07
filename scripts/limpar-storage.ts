// Limpeza manual dos arquivos órfãos do Storage (pastas de oficinas excluídas).
//   node --env-file=.env.local --experimental-strip-types scripts/limpar-storage.ts            # só lista
//   node --env-file=.env.local --experimental-strip-types scripts/limpar-storage.ts --aplicar  # remove
// Requer NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY.
import { createClient } from "@supabase/supabase-js";
import { limparArquivosOrfaos, pastasDe } from "../src/lib/limpeza-storage.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const chave = process.env.SUPABASE_SECRET_KEY;
if (!url || !chave) {
  console.error("Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY (ex.: em .env.local).");
  process.exit(1);
}
const aplicar = process.argv.includes("--aplicar");
const admin = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
const r = await limparArquivosOrfaos(admin, { simular: !aplicar });
console.log(`${aplicar ? "Removidos" : "Órfãos encontrados (até 1000)"}: ${r.arquivos.length} arquivo(s)`);
for (const pasta of pastasDe(r.arquivos)) console.log(`  ${pasta}/`);
if (!aplicar && r.arquivos.length) console.log("Rode de novo com --aplicar para remover.");
