import { describe, expect, it } from "vitest";
import { base64UrlParaBytes, bytesParaBase64Url, montarPayloadPush, situacaoAparelho } from "./push-comum";

const base = { agente: "", instalado: false, temServiceWorker: true, temPush: true, temNotificacao: true, permissao: "default" as const };
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15";

describe("payload do push", () => {
  it("leva título, texto, destino e marca de tempo", () => {
    const p = montarPayloadPush({ titulo: "Orçamento aprovado ✓", corpo: "ABC1D23 · nº 12", url: "/atendimentos/x", tag: "orcamento-1", created_at: "2026-12-10T12:00:00Z" });
    expect(p).toEqual({ title: "Orçamento aprovado ✓", body: "ABC1D23 · nº 12", url: "/atendimentos/x", tag: "orcamento-1", timestamp: Date.parse("2026-12-10T12:00:00Z") });
  });
  it("só abre páginas do próprio app", () => {
    expect(montarPayloadPush({ titulo: "x", corpo: "", url: "https://golpe.com", tag: null, created_at: "" }).url).toBe("/");
    expect(montarPayloadPush({ titulo: "x", corpo: "", url: "//golpe.com", tag: null, created_at: "" }).url).toBe("/");
  });
  it("sem tag não manda o campo", () => {
    expect("tag" in montarPayloadPush({ titulo: "x", corpo: "", url: "/", tag: null, created_at: "" })).toBe(false);
  });
});

describe("chave em base64url", () => {
  it("ida e volta", () => {
    const bytes = new Uint8Array([4, 255, 0, 62, 63, 250, 1]);
    const txt = bytesParaBase64Url(bytes);
    expect(txt).not.toMatch(/[+/=]/);
    expect([...base64UrlParaBytes(txt)]).toEqual([...bytes]);
  });
});

describe("situação do aparelho", () => {
  it("iPhone no Safari precisa instalar o app", () => {
    expect(situacaoAparelho({ ...base, agente: IPHONE })).toBe("iphone-instalar");
    expect(situacaoAparelho({ ...base, agente: IPAD_DESKTOP })).toBe("iphone-instalar");
  });
  it("iPhone com o app instalado pode ativar", () => {
    expect(situacaoAparelho({ ...base, agente: IPHONE, instalado: true })).toBe("pronto");
  });
  it("Android e computador funcionam no navegador e instalados", () => {
    expect(situacaoAparelho({ ...base, agente: ANDROID })).toBe("pronto");
    expect(situacaoAparelho({ ...base, agente: ANDROID, instalado: true })).toBe("pronto");
    expect(situacaoAparelho({ ...base, agente: MAC })).toBe("pronto");
  });
  it("permissão negada e navegador sem suporte", () => {
    expect(situacaoAparelho({ ...base, agente: ANDROID, permissao: "denied" })).toBe("bloqueado");
    expect(situacaoAparelho({ ...base, agente: ANDROID, temPush: false })).toBe("sem-suporte");
  });
});
