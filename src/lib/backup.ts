import "server-only";
import { del, list, put } from "@vercel/blob";
import type { SupabaseClient } from "@supabase/supabase-js";
import { abrirBackup, cifrarBackup } from "@/lib/backup-cripto";

type Tabela = { schema: string; tabela: string; colunas: string[]; estimativa: number };
export type Copia = {
  versao: 1;
  criado_em: string;
  tabelas: (Omit<Tabela, "estimativa"> & { linhas: Record<string, unknown>[] })[];
};

const PAGINA = 1000;
const GUARDAR_DIAS = 30;
const PASTA = "banco/";

/** Lê todas as tabelas do backup, em páginas, pela chave do servidor. */
export async function lerBanco(admin: SupabaseClient): Promise<Copia> {
  const { data, error } = await admin.rpc("backup_tabelas");
  if (error) throw new Error(`backup_tabelas: ${error.message}`);
  const tabelas: Copia["tabelas"] = [];
  for (const t of data as Tabela[]) {
    const linhas: Record<string, unknown>[] = [];
    for (let offset = 0; ; offset += PAGINA) {
      const r = await admin.rpc("backup_linhas", { p_schema: t.schema, p_tabela: t.tabela, p_offset: offset, p_limite: PAGINA });
      if (r.error) throw new Error(`${t.schema}.${t.tabela}: ${r.error.message}`);
      const pagina = r.data as Record<string, unknown>[];
      linhas.push(...pagina);
      if (pagina.length < PAGINA) break;
    }
    tabelas.push({ schema: t.schema, tabela: t.tabela, colunas: t.colunas, linhas });
  }
  return { versao: 1, criado_em: new Date().toISOString(), tabelas };
}

export function senhaDoBackup(): string | null {
  const s = process.env.BACKUP_SENHA?.trim();
  return s && s.length >= 24 ? s : null;
}

/** Faz a cópia do dia, confere que abre, guarda no Blob privado e apaga as de mais de 30 dias. */
export async function fazerBackup(admin: SupabaseClient, senha: string, agora = new Date()) {
  const copia = await lerBanco(admin);
  const json = JSON.stringify(copia);
  const arquivo = cifrarBackup(json, senha);
  if (abrirBackup(arquivo, senha) !== json) throw new Error("A cópia não confere depois de cifrada");

  const dia = agora.toISOString().slice(0, 10);
  const salvo = await put(`${PASTA}${dia}.bkp`, arquivo, {
    access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/octet-stream",
  });

  const limite = agora.getTime() - GUARDAR_DIAS * 86_400_000;
  const { blobs } = await list({ prefix: PASTA, limit: 1000 });
  const velhos = blobs.filter((b) => new Date(b.uploadedAt).getTime() < limite).map((b) => b.url);
  if (velhos.length) await del(velhos);

  const linhas = copia.tabelas.reduce((s, t) => s + t.linhas.length, 0);
  return {
    arquivo: salvo.pathname,
    tabelas: copia.tabelas.length,
    linhas,
    tamanhoKB: Math.round(arquivo.length / 1024),
    copiasGuardadas: blobs.length - velhos.length + (blobs.some((b) => b.pathname === salvo.pathname) ? 0 : 1),
    apagadas: velhos.length,
  };
}

/** Última cópia guardada (para o painel da plataforma). Nunca lança erro. */
export async function ultimoBackup(): Promise<{ dia: string; tamanhoKB: number; total: number } | null> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null;
  try {
    const { blobs } = await list({ prefix: PASTA, limit: 1000 });
    if (!blobs.length) return null;
    const ultimo = blobs.reduce((a, b) => (new Date(a.uploadedAt) > new Date(b.uploadedAt) ? a : b));
    return { dia: ultimo.pathname.slice(PASTA.length, PASTA.length + 10), tamanhoKB: Math.round(ultimo.size / 1024), total: blobs.length };
  } catch {
    return null;
  }
}
