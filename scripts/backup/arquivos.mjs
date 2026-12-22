// Baixa todos os arquivos do Storage (fotos, vídeos, assinaturas) para uma pasta.
// Uso: SUPABASE_URL=... SUPABASE_SECRET_KEY=... node scripts/backup/arquivos.mjs <pasta>
// Não imprime nomes de arquivos (os registros do GitHub de um repositório público são abertos).
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const base = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
const chave = process.env.SUPABASE_SECRET_KEY ?? "";
const destino = process.argv[2];
if (!base || !chave || !destino) {
  console.error("Uso: SUPABASE_URL=... SUPABASE_SECRET_KEY=... node scripts/backup/arquivos.mjs <pasta>");
  process.exit(1);
}
const cabecalhos = { apikey: chave, Authorization: `Bearer ${chave}` };

async function pedir(caminho, opcoes = {}, tentativas = 3) {
  for (let i = 1; ; i++) {
    const r = await fetch(`${base}/storage/v1${caminho}`, { ...opcoes, headers: { ...cabecalhos, ...opcoes.headers } });
    if (r.ok) return r;
    if (i >= tentativas || r.status < 500) throw new Error(`Storage respondeu ${r.status}`);
    await new Promise((ok) => setTimeout(ok, 1000 * i));
  }
}

async function listar(balde, prefixo) {
  const itens = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await pedir(`/object/list/${encodeURIComponent(balde)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prefix: prefixo, limit: 1000, offset, sortBy: { column: "name", order: "asc" } }),
    });
    const pagina = await r.json();
    itens.push(...pagina);
    if (pagina.length < 1000) return itens;
  }
}

const seguro = (p) => p.split("/").every((parte) => parte && parte !== "." && parte !== "..");
let total = 0;
let bytes = 0;

async function copiarPasta(balde, prefixo) {
  for (const item of await listar(balde, prefixo)) {
    const caminho = prefixo ? `${prefixo}/${item.name}` : item.name;
    if (!seguro(caminho)) continue;
    if (item.id === null) { await copiarPasta(balde, caminho); continue; }
    const r = await pedir(`/object/${encodeURIComponent(balde)}/${caminho.split("/").map(encodeURIComponent).join("/")}`);
    const conteudo = Buffer.from(await r.arrayBuffer());
    const arquivo = path.join(destino, balde, ...caminho.split("/"));
    await mkdir(path.dirname(arquivo), { recursive: true });
    await writeFile(arquivo, conteudo, { mode: 0o600 });
    total++;
    bytes += conteudo.length;
  }
}

const baldes = await (await pedir("/bucket")).json();
for (const b of baldes) {
  const antes = total;
  await copiarPasta(b.id, "");
  console.log(`${b.id}: ${total - antes} arquivos`);
}
console.log(`total=${total}`);
console.log(`tamanho=${(bytes / 1048576).toFixed(1)} MB`);
