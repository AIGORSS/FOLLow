"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { limparArquivosOrfaos } from "@/lib/limpeza-storage";
import { lerDecimal } from "@/lib/orcamento";
import { COOKIE_SUPORTE } from "@/lib/suporte";
import type { EstadoForm } from "@/lib/tipos";
import { ID, DATA, texto, inteiro, erroAmigavel, atualizarTelas } from "./util";

const CICLOS_VALIDOS = [1, 3, 6, 12];
const pct = (v: number | null) => v != null && v >= 0 && v <= 100;

/** Preço especial, desconto temporário e ciclo de cobrança de uma oficina. */
export async function salvarPreco(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const oficina = texto(f, "oficina");
  if (!ID.test(oficina)) return { erro: "Oficina inválida." };
  const precoTxt = texto(f, "preco_especial", 20);
  const preco = precoTxt ? lerDecimal(precoTxt) : null;
  if (precoTxt && (preco == null || preco < 0)) return { erro: "Preço especial inválido." };
  const descTxt = texto(f, "desconto_pct", 10);
  const desconto = descTxt ? lerDecimal(descTxt) : null;
  if (descTxt && !pct(desconto)) return { erro: "Desconto de 0 a 100%." };
  const ate = texto(f, "desconto_ate");
  if (ate && !DATA.test(ate)) return { erro: "Data do fim do desconto inválida." };
  if (desconto && !ate) return { erro: "Informe até quando vale o desconto." };
  const ciclo = inteiro(f, "ciclo") ?? 1;
  if (!CICLOS_VALIDOS.includes(ciclo)) return { erro: "Ciclo de cobrança inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_salvar_preco", {
    p_oficina: oficina, p_preco_especial: preco as number, p_desconto_pct: (desconto || null) as number,
    p_desconto_ate: (desconto ? ate : null) as string, p_motivo: texto(f, "motivo", 200), p_ciclo: ciclo,
  });
  if (error) return { erro: erroAmigavel(error.message) };
  atualizarTelas(oficina);
  return { sucesso: "Preço salvo." };
}

export async function aplicarCupom(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const oficina = texto(f, "oficina");
  const codigo = texto(f, "codigo", 30).toUpperCase().replace(/\s/g, "");
  if (!ID.test(oficina)) return { erro: "Oficina inválida." };
  if (!codigo) return { erro: "Digite o código do cupom." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_aplicar_cupom", { p_oficina: oficina, p_codigo: codigo });
  if (error) return { erro: erroAmigavel(error.message) };
  atualizarTelas(oficina);
  return { sucesso: `Cupom ${codigo} aplicado.` };
}

export async function salvarCupom(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const id = texto(f, "id");
  const codigo = texto(f, "codigo", 30).toUpperCase().replace(/\s/g, "");
  const desconto = lerDecimal(texto(f, "desconto_pct", 10));
  const meses = inteiro(f, "meses");
  const validoAte = texto(f, "valido_ate");
  if (id && !ID.test(id)) return { erro: "Cupom inválido." };
  if (!/^[A-Z0-9_-]{3,30}$/.test(codigo)) return { erro: "Código: 3 a 30 letras, números, - ou _." };
  if (!desconto || !pct(desconto)) return { erro: "Desconto de 1 a 100%." };
  if (!meses || meses > 24) return { erro: "Por quantos meses vale o desconto (1 a 24)?" };
  if (validoAte && !DATA.test(validoAte)) return { erro: "Data de validade inválida." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_salvar_cupom", {
    p_id: (id || null) as string, p_codigo: codigo, p_descricao: texto(f, "descricao", 200), p_desconto_pct: desconto,
    p_meses: meses, p_valido_ate: (validoAte || null) as string, p_max_usos: inteiro(f, "max_usos") as number,
    p_ativo: id ? f.get("ativo") === "on" : true,
  });
  if (error) return { erro: error.message.includes("cupons_codigo_key") ? "Já existe um cupom com esse código." : erroAmigavel(error.message) };
  atualizarTelas();
  return { sucesso: id ? "Cupom salvo." : `Cupom ${codigo} criado.` };
}

/** Marca que a cobrança foi enviada (some da lista por 3 dias). */
export async function marcarCobrado(oficina: string): Promise<EstadoForm> {
  if (!ID.test(oficina)) return { erro: "Oficina inválida." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_marcar_cobrado", { p_oficina: oficina });
  if (error) return { erro: erroAmigavel(error.message) };
  atualizarTelas(oficina);
  return { sucesso: "Marcado como cobrado." };
}

/** Desconto por ciclo, Pix, dados do recibo e bônus de indicação. */
export async function salvarCobrancaConfig(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const tri = lerDecimal(texto(f, "trimestral", 10) || "0");
  const sem = lerDecimal(texto(f, "semestral", 10) || "0");
  const anual = lerDecimal(texto(f, "anual", 10) || "0");
  if (![tri, sem, anual].every((v) => v != null && v >= 0 && v < 100)) return { erro: "Descontos de 0 a 99%." };
  const indicacao = inteiro(f, "indicacao_meses") ?? 0;
  if (indicacao > 12) return { erro: "Bônus de indicação: de 0 a 12 meses." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_salvar_cobranca_config", {
    p_trimestral: tri as number, p_semestral: sem as number, p_anual: anual as number,
    p_chave_pix: texto(f, "chave_pix", 120), p_emissor_nome: texto(f, "emissor_nome", 120),
    p_emissor_documento: texto(f, "emissor_documento", 30), p_indicacao_meses: indicacao,
  });
  if (error) return { erro: erroAmigavel(error.message) };
  atualizarTelas();
  return { sucesso: "Cobrança salva." };
}

/** Plano visível na página pública de preços, destaque e ordem. */
export async function salvarVitrine(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const id = texto(f, "id");
  if (!ID.test(id)) return { erro: "Plano inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_plano_vitrine", {
    p_id: id, p_publico: f.get("publico") === "on", p_destaque: f.get("destaque") === "on",
    p_ordem: Math.min(inteiro(f, "ordem") ?? 0, 999),
  });
  if (error) return { erro: erroAmigavel(error.message) };
  atualizarTelas();
  revalidatePath("/planos");
  return { sucesso: "Página de preços atualizada." };
}

// ---------------------------------------------------------------------------
// Avisos para as oficinas
// ---------------------------------------------------------------------------
const TIPOS_AVISO = ["novidade", "manutencao", "importante"];
/** "2026-12-11T08:00" (horário de Brasília) → ISO com fuso. */
const dataHora = (v: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? `${v}:00-03:00` : null);

export async function salvarAviso(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const id = texto(f, "id");
  const titulo = texto(f, "titulo", 120);
  const corpo = texto(f, "texto", 1000);
  const tipo = texto(f, "tipo", 20);
  const plano = texto(f, "plano");
  const link = texto(f, "link", 300);
  const inicioTxt = texto(f, "inicio", 20);
  const fimTxt = texto(f, "fim", 20);
  if (id && !ID.test(id)) return { erro: "Aviso inválido." };
  if (!titulo || !corpo) return { erro: "Preencha título e texto." };
  if (!TIPOS_AVISO.includes(tipo)) return { erro: "Escolha o tipo do aviso." };
  if (plano && !ID.test(plano)) return { erro: "Plano inválido." };
  if (link && !/^(https:\/\/|\/)/.test(link)) return { erro: "O link deve começar com https:// ou /" };
  const inicio = inicioTxt ? dataHora(inicioTxt) : null;
  const fim = fimTxt ? dataHora(fimTxt) : null;
  if ((inicioTxt && !inicio) || (fimTxt && !fim)) return { erro: "Data inválida." };
  if (inicio && fim && fim <= inicio) return { erro: "O fim deve ser depois do início." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_salvar_aviso", {
    p_id: (id || null) as string, p_titulo: titulo, p_texto: corpo, p_tipo: tipo, p_plano: (plano || null) as string,
    p_so_admins: f.get("so_admins") === "on", p_link: (link || null) as string,
    p_inicio: (inicio ?? new Date().toISOString()) as string, p_fim: fim as string,
    p_ativo: id ? f.get("ativo") === "on" : true, p_push: f.get("push") === "on",
  });
  if (error) return { erro: erroAmigavel(error.message) };
  atualizarTelas();
  return { sucesso: f.get("push") === "on" ? "Aviso publicado e notificação enviada." : "Aviso publicado." };
}

export async function excluirAviso(id: string): Promise<EstadoForm> {
  if (!ID.test(id)) return { erro: "Aviso inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_excluir_aviso", { p_id: id });
  if (error) return { erro: erroAmigavel(error.message) };
  atualizarTelas();
  return { sucesso: "Aviso excluído." };
}

// ---------------------------------------------------------------------------
// Administradores da plataforma
// ---------------------------------------------------------------------------
export async function adicionarAdmin(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const email = texto(f, "email", 200).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { erro: "E-mail inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_adicionar_admin", { p_email: email });
  if (error) return { erro: erroAmigavel(error.message) };
  atualizarTelas();
  return { sucesso: `${email} agora administra a plataforma.` };
}

export async function removerAdmin(email: string): Promise<EstadoForm> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_remover_admin", { p_email: email.slice(0, 200) });
  if (error) return { erro: erroAmigavel(error.message) };
  atualizarTelas();
  return { sucesso: "Administrador removido." };
}

// ---------------------------------------------------------------------------
// Modo suporte (ver o app como a oficina, só consulta)
// ---------------------------------------------------------------------------
export async function iniciarSuporte(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const oficina = texto(f, "oficina");
  const motivo = texto(f, "motivo", 300);
  if (!ID.test(oficina)) return { erro: "Oficina inválida." };
  if (!motivo) return { erro: "Diga o motivo (fica registrado no histórico da oficina)." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_iniciar_suporte", { p_oficina: oficina, p_motivo: motivo });
  if (error) return { erro: erroAmigavel(error.message) };
  (await cookies()).set(COOKIE_SUPORTE, oficina, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 2 * 60 * 60 });
  revalidatePath("/", "layout");
  redirect("/");
}

export async function encerrarSuporte(): Promise<void> {
  const loja = await cookies();
  const oficina = loja.get(COOKIE_SUPORTE)?.value;
  const supabase = await createClient();
  await supabase.rpc("encerrar_suporte");
  loja.delete(COOKIE_SUPORTE);
  revalidatePath("/", "layout");
  redirect(oficina && ID.test(oficina) ? `/plataforma/oficinas/${oficina}` : "/plataforma");
}

// ---------------------------------------------------------------------------
// Encerrar a oficina (LGPD): apaga dados, arquivos e logins da equipe
// ---------------------------------------------------------------------------
export async function encerrarOficina(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const oficina = texto(f, "oficina");
  const confirmacao = texto(f, "confirmacao", 200);
  if (!ID.test(oficina)) return { erro: "Oficina inválida." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("plataforma_encerrar_oficina", { p_oficina: oficina, p_confirmacao: confirmacao });
  if (error) return { erro: erroAmigavel(error.message) };

  const usuarios = ((data ?? []) as { usuario_id: string }[]).map((u) => u.usuario_id);
  const falhas: string[] = [];
  try {
    const admin = createAdminClient();
    // Os arquivos da oficina viraram órfãos: a limpeza remove a pasta dela.
    await limparArquivosOrfaos(admin).catch((e: Error) => falhas.push(`arquivos (${e.message})`));
    for (const id of usuarios) {
      const { error: e } = await admin.auth.admin.deleteUser(id);
      if (e) falhas.push(`login ${id.slice(0, 8)} (${e.message})`);
    }
  } catch (e) {
    falhas.push((e as Error).message);
  }
  atualizarTelas();
  if (falhas.length) {
    return { erro: `Os dados da oficina foram apagados, mas faltou limpar: ${falhas.join("; ")}. Rode a limpeza do Storage depois.` };
  }
  redirect("/plataforma/oficinas?encerrada=1");
}
