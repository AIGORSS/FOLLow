import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

/**
 * Formato do arquivo de backup (.bkp): "ASBKP1" + sal(16) + iv(12) + etiqueta(16) + dados.
 * Os dados são o JSON compactado (gzip) e cifrado com AES-256-GCM; a chave vem da senha via scrypt.
 * scripts/backup/abrir.mjs faz o caminho inverso no computador de quem for restaurar.
 */
const MAGICO = Buffer.from("ASBKP1");
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function cifrarBackup(json: string, senha: string): Buffer {
  const sal = randomBytes(16);
  const iv = randomBytes(12);
  const chave = scryptSync(senha, sal, 32, SCRYPT);
  const c = createCipheriv("aes-256-gcm", chave, iv);
  const dados = Buffer.concat([c.update(gzipSync(json, { level: 9 })), c.final()]);
  return Buffer.concat([MAGICO, sal, iv, c.getAuthTag(), dados]);
}

export function abrirBackup(arquivo: Buffer, senha: string): string {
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
