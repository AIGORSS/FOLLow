import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { documentoValido, linkDePagamento, processarEvento } from "./asaas";

type Rpc = (nome: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
const cliente = (rpc: Rpc) => ({ rpc: vi.fn(rpc) }) as never;

const dados = (extra: Record<string, unknown> = {}) => ({
  oficina_id: "11111111-1111-1111-1111-111111111111", nome: "Oficina Teste", email: "dono@x.test", telefone: "41999998888",
  documento: "11222333000181", cliente_id: null, meses: 1, valor: 149, acesso: "liberada", aberta: null, ...extra,
});

describe("asaas", () => {
  beforeEach(() => vi.stubEnv("ASAAS_API_KEY", "chave-teste"));
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("valida CPF e CNPJ", () => {
    expect(documentoValido("11.222.333/0001-81")).toBe("11222333000181");
    expect(documentoValido("529.982.247-25")).toBe("52998224725");
    expect(documentoValido("11111111111")).toBeNull();
    expect(documentoValido("")).toBeNull();
  });

  it("reaproveita a cobrança em aberto sem chamar o Asaas", async () => {
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    const r = await linkDePagamento(cliente(async () => ({ data: dados({ aberta: { link: "https://asaas/i/1" } }), error: null })),
      "11111111-1111-1111-1111-111111111111", { origem: "oficina" });
    expect(r).toEqual({ link: "https://asaas/i/1", nova: false });
    expect(f).not.toHaveBeenCalled();
  });

  it("cria cliente e cobrança na API de testes com o token no cabeçalho", async () => {
    const chamadas: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      chamadas.push({ url, init });
      const corpo = url.includes("/customers?") ? { data: [] } : url.endsWith("/customers") ? { id: "cus_1" }
        : { id: "pay_1", invoiceUrl: "https://sandbox.asaas.com/i/pay_1", dueDate: "2027-01-20", value: 149 };
      return new Response(JSON.stringify(corpo), { status: 200 });
    }));
    const rpcs: string[] = [];
    const r = await linkDePagamento(cliente(async (nome) => { rpcs.push(nome); return { data: nome === "asaas_dados_cobranca" ? dados() : null, error: null }; }),
      "11111111-1111-1111-1111-111111111111", { origem: "oficina", meses: 1 });
    expect(r).toEqual({ link: "https://sandbox.asaas.com/i/pay_1", nova: true });
    expect(chamadas.every((c) => c.url.startsWith("https://api-sandbox.asaas.com/v3/"))).toBe(true);
    expect((chamadas[0].init.headers as Record<string, string>).access_token).toBe("chave-teste");
    const pagamento = JSON.parse(String(chamadas.find((c) => c.url.endsWith("/payments"))!.init.body));
    expect(pagamento).toMatchObject({ customer: "cus_1", billingType: "UNDEFINED", value: 149 });
    expect(rpcs).toEqual(["asaas_dados_cobranca", "asaas_salvar_cliente", "asaas_registrar_cobranca"]);
  });

  it("produção usa a API de produção", async () => {
    vi.stubEnv("ASAAS_AMBIENTE", "producao");
    const f = vi.fn(async () => new Response(JSON.stringify({ data: [{ id: "cus_9" }] }), { status: 200 }));
    vi.stubGlobal("fetch", f);
    await linkDePagamento(cliente(async (n) => ({ data: n === "asaas_dados_cobranca" ? dados() : null, error: null })), "x", { origem: "oficina" }).catch(() => undefined);
    expect(String((f.mock.calls[0] as unknown[])[0])).toMatch(/^https:\/\/api\.asaas\.com\/v3\//);
  });

  it("sem documento válido não cobra", async () => {
    vi.stubGlobal("fetch", vi.fn());
    await expect(linkDePagamento(cliente(async () => ({ data: dados({ documento: null }), error: null })), "x", { origem: "oficina" }))
      .rejects.toThrow("CPF ou CNPJ");
  });

  it("mostra o erro do Asaas", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ errors: [{ description: "CPF/CNPJ inválido" }] }), { status: 400 })));
    await expect(linkDePagamento(cliente(async () => ({ data: dados(), error: null })), "x", { origem: "oficina" })).rejects.toThrow("CPF/CNPJ inválido");
  });

  it("repassa o aviso de pagamento ao banco com a data do pagamento", async () => {
    let args: Record<string, unknown> = {};
    const r = await processarEvento(cliente(async (_, a) => { args = a!; return { data: "pago", error: null }; }), {
      id: "evt_1", event: "PAYMENT_RECEIVED", payment: { id: "pay_1", value: 149, billingType: "PIX", paymentDate: "2027-01-15" },
    });
    expect(r).toBe("pago");
    expect(args).toMatchObject({ p_evento_id: "evt_1", p_asaas_id: "pay_1", p_forma: "PIX", p_pago_em: "2027-01-15" });
    expect(await processarEvento(cliente(async () => ({ data: null, error: null })), { id: "evt_2", event: "TRANSFER_DONE" })).toBe("ignorado");
  });
});
