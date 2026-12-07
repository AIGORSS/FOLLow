"use client";

/**
 * Modo offline do check-list: o rascunho e as fotos/vídeo tirados sem internet ficam
 * guardados no próprio aparelho (IndexedDB) e são enviados quando a conexão volta.
 */

const BANCO = "follow-offline";
const VERSAO = 1;

export type Rascunho = { checklistId: string; dados: unknown; salvoEm: number };
export type Envio = {
  id: string;
  checklistId: string;
  path: string;
  referencia: string | null;
  blob: Blob;
  contentType: string;
  criadoEm: number;
};

let conexao: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  conexao ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(BANCO, VERSAO);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("rascunhos")) db.createObjectStore("rascunhos", { keyPath: "checklistId" });
      if (!db.objectStoreNames.contains("envios")) {
        db.createObjectStore("envios", { keyPath: "id" }).createIndex("checklistId", "checklistId");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { conexao = null; reject(req.error); };
  });
  return conexao;
}

async function operar<T>(loja: "rascunhos" | "envios", modo: IDBTransactionMode, fazer: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(loja, modo);
    const req = fazer(tx.objectStore(loja));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const guardarRascunho = (r: Rascunho) => operar("rascunhos", "readwrite", (s) => s.put(r)).then(() => undefined);
export const lerRascunho = (checklistId: string) =>
  operar<Rascunho | undefined>("rascunhos", "readonly", (s) => s.get(checklistId));
export const apagarRascunho = (checklistId: string) => operar("rascunhos", "readwrite", (s) => s.delete(checklistId)).then(() => undefined);

export const enfileirarEnvio = (e: Omit<Envio, "criadoEm">) =>
  operar("envios", "readwrite", (s) => s.put({ ...e, criadoEm: Date.now() })).then(() => undefined);
export const listarEnvios = (checklistId: string) =>
  operar<Envio[]>("envios", "readonly", (s) => s.index("checklistId").getAll(checklistId))
    .then((l) => l.sort((a, b) => a.criadoEm - b.criadoEm));
export const removerEnvio = (id: string) => operar("envios", "readwrite", (s) => s.delete(id)).then(() => undefined);

/** Falha de conexão (e não um erro de validação do servidor). */
export function ehFalhaDeRede(e: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const msg = e instanceof Error ? e.message : String(e ?? "");
  return e instanceof TypeError || /failed to fetch|load failed|network|fetch failed|conex/i.test(msg);
}

/** Estado da conexão para useSyncExternalStore. */
export function assinarConexao(aviso: () => void) {
  window.addEventListener("online", aviso);
  window.addEventListener("offline", aviso);
  return () => {
    window.removeEventListener("online", aviso);
    window.removeEventListener("offline", aviso);
  };
}
export const estaOnline = () => navigator.onLine;
