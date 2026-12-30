import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { somenteDigitos, validarCNPJ, validarCPF } from "@/lib/validacao";

/**
 * Cobrança da assinatura pelo Asaas (https://docs.asaas.com).
 * Variáveis: ASAAS_API_KEY (chave da conta), ASAAS_AMBIENTE ("producao" ou, por padrão, testes),
 * ASAAS_WEBHOOK_TOKEN (o mesmo token cadastrado no webhook do Asaas). Passo a passo: docs/autosyn/ASAAS.md.
 */
export const asaasLigado = () => Boolean(process.env.ASAAS_API_KEY?.trim());
export const asaasProducao = () => process.env.ASAAS_AMBIENTE?.trim() === "producao";
const base = () => (asaasProducao() ? "https://api.asaas.com/v3" : "https://api-sandbox.asaas.com/v3");

export class ErroAsaas extends Error {}

async function asaas<T>(caminho: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const chave = process.env.ASAAS_API_KEY?.trim();
  if (!chave) throw new ErroAsaas("Pagamento online ainda não está ligado");
  const r = await fetch(`${base()}${caminho}`, {
    method: init.method ?? "GET",
    headers: { access_token: chave, "Content-Type": "application/json", "User-Agent": "AutoSyn/1.0" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const texto = await r.text();
  const dados = texto ? JSON.parse(texto) : {};
  if (!r.ok) {
    const msg = (dados?.errors as { description?: string }[] | undefined)?.map((e) => e.description).filter(Boolean).join("; ");
    throw new ErroAsaas(msg || `Asaas respondeu ${r.status}`);
  }
  return dados as T;
}

export function documentoValido(v: string | null | undefined): string | null {
  const d = somenteDigitos(v ?? "");
  if (d.length === 11 && validarCPF(d)) return d;
  if (d.length === 14 && validarCNPJ(d)) return d;
  return null;
}

type Dados = {
  oficina_id: string; nome: string; email: string | null; telefone: string; documento: string | null;
  cliente_id: string | null; meses: number; valor: number; acesso: string;
  aberta: { asaas_id: string; valor: number; meses: number; vencimento: string; status: string; link: string } | null;
};
type Cliente = { id: string; cpfCnpj?: string };
type Cobranca = { id: string; invoiceUrl: string; value: number; dueDate: string };

const hojeBrasil = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
const somarDias = (iso: string, dias: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);

async function garantirCliente(admin: SupabaseClient, d: Dados, documento: string): Promise<string> {
  let id = d.cliente_id;
  if (!id) {
    // Procura antes de criar: o Asaas aceita clientes repetidos.
    const achados = await asaas<{ data: Cliente[] }>(`/customers?externalReference=${encodeURIComponent(d.oficina_id)}&limit=1`);
    id = achados.data[0]?.id ?? null;
  }
  const corpo = {
    name: d.nome.slice(0, 100), cpfCnpj: documento, externalReference: d.oficina_id,
    ...(d.email ? { email: d.email } : {}),
    ...(d.telefone.length >= 10 && d.telefone.length <= 11 ? { mobilePhone: d.telefone } : {}),
  };
  if (!id) {
    id = (await asaas<Cliente>("/customers", { method: "POST", body: corpo })).id;
  } else if (documento !== d.documento) {
    await asaas<Cliente>(`/customers/${id}`, { method: "PUT", body: corpo });
  }
  const { error } = await admin.rpc("asaas_salvar_cliente", { p_oficina: d.oficina_id, p_cliente: id, p_documento: documento });
  if (error) throw new Error(error.message);
  return id;
}

/**
 * Devolve o link de pagamento da oficina: o da cobrança em aberto ou o de uma nova.
 * A oficina escolhe Pix, boleto ou cartão na página do Asaas.
 */
export async function linkDePagamento(
  admin: SupabaseClient,
  oficina: string,
  opcoes: { meses?: number; documento?: string | null; origem: "oficina" | "automatica" | "plataforma"; autor?: string | null; vencimento?: string },
): Promise<{ link: string; nova: boolean }> {
  const { data, error } = await admin.rpc("asaas_dados_cobranca", { p_oficina: oficina, p_meses: opcoes.meses ?? null });
  if (error) throw new Error(error.message);
  const d = data as Dados | null;
  if (!d || d.acesso !== "liberada") throw new ErroAsaas("Oficina não encontrada ou ainda não liberada");
  if (d.aberta) return { link: d.aberta.link, nova: false };
  if (!(Number(d.valor) > 0)) throw new ErroAsaas("Seu plano ainda não tem preço. Fale com a gente pelo WhatsApp.");
  const documento = documentoValido(opcoes.documento) ?? documentoValido(d.documento);
  if (!documento) throw new ErroAsaas("Informe um CPF ou CNPJ válido para a cobrança");

  const cliente = await garantirCliente(admin, d, documento);
  const vencimento = opcoes.vencimento && opcoes.vencimento > hojeBrasil() ? opcoes.vencimento : somarDias(hojeBrasil(), 3);
  const cobranca = await asaas<Cobranca>("/payments", {
    method: "POST",
    body: {
      customer: cliente, billingType: "UNDEFINED", value: Number(d.valor), dueDate: vencimento,
      description: `AutoSyn · assinatura de ${d.meses} ${d.meses === 1 ? "mês" : "meses"}`, externalReference: d.oficina_id,
    },
  });
  const reg = await admin.rpc("asaas_registrar_cobranca", {
    p_oficina: d.oficina_id, p_asaas_id: cobranca.id, p_valor: Number(d.valor), p_meses: d.meses,
    p_vencimento: cobranca.dueDate ?? vencimento, p_link: cobranca.invoiceUrl, p_origem: opcoes.origem, p_autor: opcoes.autor ?? null,
  });
  if (reg.error) {
    // Duas abas pediram ao mesmo tempo: desfaz a cobrança extra no Asaas e usa a que ficou.
    await asaas(`/payments/${cobranca.id}`, { method: "DELETE" }).catch(() => undefined);
    const outra = await admin.rpc("asaas_dados_cobranca", { p_oficina: oficina, p_meses: null });
    const link = (outra.data as Dados | null)?.aberta?.link;
    if (link) return { link, nova: false };
    throw new Error(reg.error.message);
  }
  return { link: cobranca.invoiceUrl, nova: true };
}

/** Aviso do Asaas (webhook) já conferido pelo token. */
export type EventoAsaas = {
  id?: string; event?: string;
  payment?: { id?: string; value?: number; billingType?: string; paymentDate?: string | null; clientPaymentDate?: string | null; confirmedDate?: string | null };
};

export async function processarEvento(admin: SupabaseClient, e: EventoAsaas): Promise<string> {
  if (!e.id || !e.event) return "invalido";
  if (!e.event.startsWith("PAYMENT_") || !e.payment?.id) return "ignorado";
  const p = e.payment;
  const pagoEm = [p.paymentDate, p.clientPaymentDate, p.confirmedDate].find((v) => v && /^\d{4}-\d{2}-\d{2}/.test(v))?.slice(0, 10) ?? null;
  const { data, error } = await admin.rpc("asaas_processar_evento", {
    p_evento_id: e.id, p_evento: e.event, p_asaas_id: p.id, p_valor: p.value ?? null, p_forma: p.billingType ?? null, p_pago_em: pagoEm,
  });
  if (error) throw new Error(error.message);
  return String(data);
}

const EVENTOS_WEBHOOK = [
  "PAYMENT_CONFIRMED", "PAYMENT_RECEIVED", "PAYMENT_OVERDUE", "PAYMENT_DELETED", "PAYMENT_RESTORED",
  "PAYMENT_REFUNDED", "PAYMENT_CHARGEBACK_REQUESTED", "PAYMENT_CHARGEBACK_DISPUTE", "PAYMENT_BANK_SLIP_CANCELLED",
];

/** Cadastra (ou corrige) no Asaas o webhook que avisa o AutoSyn dos pagamentos. */
export async function configurarWebhook(origem: string, email: string | null): Promise<"criado" | "atualizado"> {
  const token = process.env.ASAAS_WEBHOOK_TOKEN?.trim();
  if (!token || token.length < 32) throw new ErroAsaas("ASAAS_WEBHOOK_TOKEN falta na Vercel (32 caracteres ou mais)");
  const url = `${origem.replace(/\/$/, "")}/api/asaas/webhook`;
  const corpo = {
    name: "AutoSyn", url, enabled: true, interrupted: false, apiVersion: 3, authToken: token,
    sendType: "SEQUENTIALLY", events: EVENTOS_WEBHOOK, ...(email ? { email } : {}),
  };
  const lista = await asaas<{ data: { id: string; url: string }[] }>("/webhooks?limit=100");
  const existente = lista.data.find((w) => w.url === url);
  if (existente) {
    await asaas(`/webhooks/${existente.id}`, { method: "PUT", body: corpo });
    return "atualizado";
  }
  await asaas("/webhooks", { method: "POST", body: corpo });
  return "criado";
}
