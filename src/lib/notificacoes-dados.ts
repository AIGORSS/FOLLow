import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { origemAtual } from "@/lib/origem";
import { formatarPlaca, formatarTelefone, linkWhatsApp } from "@/lib/validacao";
import { linkWhatsAppMensagem, mensagemAviso } from "@/lib/notificacoes";
import type { StatusAtendimento } from "@/lib/tipos";

type Cliente = Awaited<ReturnType<typeof createClient>>;

export type Aviso = {
  id: string;
  atendimentoId: string;
  numero: number;
  canal: "whatsapp" | "email";
  status: StatusAtendimento;
  situacao: "pendente" | "enviada" | "falhou" | "descartada";
  criadoEm: string;
  enviadaEm: string | null;
  erro: string | null;
  cliente: string;
  placa: string;
  mensagem: string;
  whatsapp: string | null;
};

type Linha = {
  id: string; atendimento_id: string; canal: Aviso["canal"]; status: StatusAtendimento; situacao: Aviso["situacao"];
  created_at: string; enviada_em: string | null; erro: string | null;
  atendimentos: {
    numero: number; token_publico: string; previsao_entrega: string | null; garantia_ate: string | null;
    clientes: { nome: string; telefone: string | null } | null;
    veiculos: { placa: string; marca: string | null; modelo: string | null } | null;
  } | null;
};

/**
 * Avisos ao cliente com a mensagem pronta. Sem `atendimentoId`, traz os de WhatsApp pendentes da
 * oficina (para o painel); com ele, traz o histórico recente daquele atendimento.
 */
export async function carregarAvisos(supabase: Cliente, opcoes: { atendimentoId?: string; limite?: number } = {}): Promise<Aviso[]> {
  let consulta = supabase
    .from("notificacoes")
    .select(`id, atendimento_id, canal, status, situacao, created_at, enviada_em, erro,
      atendimentos(numero, token_publico, previsao_entrega, garantia_ate, clientes(nome, telefone), veiculos(placa, marca, modelo))`)
    .order("created_at", { ascending: false })
    .limit(opcoes.limite ?? 20);
  consulta = opcoes.atendimentoId
    ? consulta.eq("atendimento_id", opcoes.atendimentoId).neq("situacao", "descartada")
    : consulta.eq("canal", "whatsapp").eq("situacao", "pendente");
  const [{ data }, { data: oficina }] = await Promise.all([
    consulta,
    supabase.from("oficinas").select("nome, telefone").maybeSingle(),
  ]);
  const origem = await origemAtual();

  return ((data ?? []) as unknown as Linha[]).flatMap((n) => {
    const a = n.atendimentos;
    if (!a) return [];
    const v = a.veiculos;
    const mensagem = mensagemAviso({
      status: n.status,
      cliente: a.clientes?.nome ?? "",
      veiculo: [v?.marca, v?.modelo].filter(Boolean).join(" "),
      placa: v ? formatarPlaca(v.placa) : "",
      oficina: oficina?.nome ?? "Oficina",
      oficinaTelefone: oficina?.telefone ? formatarTelefone(oficina.telefone) : null,
      link: `${origem}/a/${a.token_publico}`,
      previsao: a.previsao_entrega,
      garantiaAte: a.garantia_ate,
    });
    const base = linkWhatsApp(a.clientes?.telefone);
    return [{
      id: n.id,
      atendimentoId: n.atendimento_id,
      numero: a.numero,
      canal: n.canal,
      status: n.status,
      situacao: n.situacao,
      criadoEm: n.created_at,
      enviadaEm: n.enviada_em,
      erro: n.erro,
      cliente: a.clientes?.nome ?? "",
      placa: v ? formatarPlaca(v.placa) : "",
      mensagem,
      whatsapp: base ? linkWhatsAppMensagem(base, mensagem) : null,
    }];
  });
}
