#!/usr/bin/env node
// Abre um backup diário da Vercel (arquivo .bkp do Vercel Blob) e gera um SQL que devolve os dados.
//
//   BACKUP_SENHA='...' node scripts/backup/abrir.mjs 2027-01-15.bkp > restaurar.sql
//   BACKUP_SENHA='...' node scripts/backup/abrir.mjs 2027-01-15.bkp --json > copia.json
//   BACKUP_SENHA='...' node scripts/backup/abrir.mjs 2027-01-15.bkp --resumo
//
// O SQL vai num banco que já tem as tabelas (projeto novo com as migrações aplicadas, ou o próprio
// banco). Ele APAGA o conteúdo atual de cada tabela copiada e põe o da cópia; com --somar só acrescenta
// as linhas que faltam. --so limita a esquemas ou tabelas. Passo a passo em docs/autosyn/BACKUP.md.
import { readFileSync } from "node:fs";
import { createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { gunzipSync } from "node:zlib";

const MAGICO = Buffer.from("ASBKP1");
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const LOTE = 500;

/** @param {Buffer} arquivo @param {string} senha @returns {string} */
export function abrir(arquivo, senha) {
  if (!arquivo.subarray(0, MAGICO.length).equals(MAGICO)) throw new Error("Não é um backup do AutoSyn");
  let p = MAGICO.length;
  const sal = arquivo.subarray(p, (p += 16));
  const iv = arquivo.subarray(p, (p += 12));
  const etiqueta = arquivo.subarray(p, (p += 16));
  const d = createDecipheriv("aes-256-gcm", scryptSync(senha, sal, 32, SCRYPT), iv);
  d.setAuthTag(etiqueta);
  try {
    return gunzipSync(Buffer.concat([d.update(arquivo.subarray(p)), d.final()])).toString("utf8");
  } catch {
    throw new Error("Senha errada ou arquivo danificado");
  }
}

const id = (s) => `"${s.replaceAll('"', '""')}"`;

/**
 * @param {{ criado_em: string, tabelas: { schema: string, tabela: string, colunas: string[], linhas: unknown[] }[] }} copia
 * @param {{ tabelas?: string[], somar?: boolean }} [opcoes]
 */
export function gerarSql(copia, { tabelas, somar = false } = {}) {
  const ordem = { auth: 0, public: 1, storage: 2 };
  const lista = copia.tabelas
    .filter((t) => !tabelas || tabelas.includes(`${t.schema}.${t.tabela}`) || tabelas.includes(t.schema))
    .sort((a, b) => (ordem[a.schema] ?? 9) - (ordem[b.schema] ?? 9));
  const out = [
    `-- Backup AutoSyn de ${copia.criado_em}`,
    "begin;",
    // Desliga as checagens de chave estrangeira e os gatilhos durante a carga (a ordem das tabelas não importa).
    "set local session_replication_role = replica;",
  ];
  for (const t of lista) {
    const nome = `${id(t.schema)}.${id(t.tabela)}`;
    // Padrão: o conteúdo da tabela vira o da cópia. Com --somar, só acrescenta o que falta.
    if (!somar) out.push(`delete from ${nome};`);
    if (!t.linhas.length) continue;
    const cols = t.colunas.map(id).join(", ");
    out.push(`-- ${t.schema}.${t.tabela}: ${t.linhas.length} linhas`);
    for (let i = 0; i < t.linhas.length; i += LOTE) {
      const json = JSON.stringify(t.linhas.slice(i, i + LOTE));
      let tag;
      do tag = `j${randomBytes(6).toString("hex")}`; while (json.includes(`$${tag}$`));
      out.push(`insert into ${nome} (${cols}) overriding system value select ${cols} from jsonb_populate_recordset(null::${nome}, $${tag}$${json}$${tag}$::jsonb) on conflict do nothing;`);
    }
  }
  // Acerta os contadores (sequências) para continuar depois do maior id carregado.
  out.push(`do $$
declare r record;
begin
  for r in
    select s.oid::regclass as seq, a.attname, t.oid::regclass as tab
      from pg_class s
      join pg_depend d on d.objid = s.oid and d.deptype in ('a', 'i')
      join pg_class t on t.oid = d.refobjid
      join pg_attribute a on a.attrelid = t.oid and a.attnum = d.refobjsubid
     where s.relkind = 'S' and t.relnamespace::regnamespace::text in ('public', 'auth', 'storage')
  loop
    execute format('select setval(%L, greatest(coalesce((select max(%I) from %s), 0), 1))', r.seq, r.attname, r.tab);
  end loop;
end $$;`);
  out.push("commit;", "");
  return out.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [caminho, ...opcoes] = process.argv.slice(2);
  const senha = process.env.BACKUP_SENHA?.trim();
  if (!caminho || !senha) {
    console.error("Uso: BACKUP_SENHA='...' node scripts/backup/abrir.mjs <arquivo.bkp> [--json | --resumo] [--so public,auth.users] [--somar]");
    process.exit(2);
  }
  try {
    const json = abrir(readFileSync(caminho), senha);
    const copia = JSON.parse(json);
    if (opcoes.includes("--json")) {
      process.stdout.write(json);
    } else if (opcoes.includes("--resumo")) {
      console.log(`Backup de ${copia.criado_em}`);
      for (const t of copia.tabelas) console.log(`${String(t.linhas.length).padStart(7)}  ${t.schema}.${t.tabela}`);
    } else {
      const so = opcoes.indexOf("--so");
      const tabelas = so >= 0 ? opcoes[so + 1]?.split(",") : undefined;
      process.stdout.write(gerarSql(copia, { tabelas, somar: opcoes.includes("--somar") }));
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
