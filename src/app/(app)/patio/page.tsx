import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { atrasado, progressoTarefas, tempoNaEtapa } from "@/lib/os";
import { carregarPessoas, carregarTarefas } from "@/lib/os-dados";
import { STATUS_ENCERRADOS, type StatusAtendimento } from "@/lib/tipos";
import { formatarPlaca, linkWhatsApp } from "@/lib/validacao";
import Link from "next/link";
import { Cabecalho, Vazio } from "@/components/ui";
import { AtualizarTempoReal } from "@/components/os/tempo-real";
import { QuadroPatio, type CartaoPatio } from "./quadro";

export const metadata: Metadata = { title: "Pátio" };

type Orc = { atendimento_id: string; versao: number; status: string; total: number; total_aprovado: number | null; enviado_em: string | null };

/** Orçamento enviado e sem resposta: dias completos desde o envio (null se não se aplica). */
function diasSemResposta(o: Orc, agora = Date.now()): number | null {
  if (o.status !== "enviado" || !o.enviado_em) return null;
  return Math.floor((agora - new Date(o.enviado_em).getTime()) / 86_400_000);
}

type Linha = {
  id: string; numero: number; status: StatusAtendimento; mecanico_id: string | null; box: string | null;
  previsao_entrega: string | null; relato_cliente: string | null;
  clientes: { nome: string; telefone: string | null } | null;
  veiculos: { placa: string; marca: string | null; modelo: string | null; ano: number | null; motorizacao: string | null } | null;
};

export default async function Patio() {
  const { supabase, perfil } = await exigirPerfil();
  const { data } = await supabase
    .from("atendimentos")
    .select("id, numero, status, mecanico_id, box, previsao_entrega, relato_cliente, clientes(nome, telefone), veiculos(placa, marca, modelo, ano, motorizacao)")
    .not("status", "in", `(${STATUS_ENCERRADOS.join(",")})`)
    .order("numero")
    .limit(300);
  const linhas = (data ?? []) as unknown as Linha[];
  const ids = linhas.map((l) => l.id);
  const editor = podeEditarCadastros(perfil.papel);
  const [pessoas, { tarefas, abertos }, { data: eventos }, { data: orcs }] = await Promise.all([
    carregarPessoas(supabase),
    carregarTarefas(supabase, ids),
    ids.length
      ? supabase.from("eventos_atendimento").select("atendimento_id, status, created_at")
          .eq("tipo", "status").in("atendimento_id", ids).order("created_at", { ascending: false }).limit(2000)
      : Promise.resolve({ data: [] as { atendimento_id: string; status: StatusAtendimento | null; created_at: string }[] }),
    ids.length && editor
      ? supabase.from("orcamentos").select("atendimento_id, versao, status, total, total_aprovado, enviado_em")
          .in("atendimento_id", ids).neq("status", "substituido").order("versao", { ascending: false })
      : Promise.resolve({ data: [] as Orc[] }),
  ]);
  // Orçamento mais recente de cada carro (só para quem vê valores).
  const orcamento = new Map<string, Orc>();
  for (const o of (orcs ?? []) as Orc[]) if (!orcamento.has(o.atendimento_id)) orcamento.set(o.atendimento_id, o);
  // Desde quando o carro está na etapa atual: a mudança de status mais recente.
  const desde = new Map<string, string>();
  for (const e of eventos ?? []) if (!desde.has(e.atendimento_id)) desde.set(e.atendimento_id, e.created_at);
  const nomes = new Map(pessoas.map((p) => [p.id, p.nome.split(" ")[0]]));

  const cartoes: CartaoPatio[] = linhas.map((l) => {
    const minhas = tarefas.filter((t) => t.atendimento_id === l.id);
    const p = progressoTarefas(minhas);
    return {
      id: l.id,
      numero: l.numero,
      status: l.status,
      placa: l.veiculos ? formatarPlaca(l.veiculos.placa) : "—",
      marca: l.veiculos?.marca ?? null,
      veiculo: [l.veiculos?.marca, l.veiculos?.modelo].filter(Boolean).join(" "),
      modelo: l.veiculos?.modelo ?? "",
      detalhe: [l.veiculos?.motorizacao, l.veiculos?.ano].filter(Boolean).join(" · "),
      cliente: l.clientes?.nome ?? "",
      whatsapp: linkWhatsApp(l.clientes?.telefone),
      relato: l.relato_cliente?.trim() || null,
      orcamento: orcamento.has(l.id)
        ? {
            status: orcamento.get(l.id)!.status,
            valor: Number(orcamento.get(l.id)!.total_aprovado ?? orcamento.get(l.id)!.total),
            diasSemResposta: diasSemResposta(orcamento.get(l.id)!),
          }
        : null,
      mecanicoId: l.mecanico_id,
      responsavel: l.mecanico_id ? nomes.get(l.mecanico_id) ?? null : null,
      box: l.box,
      previsao: l.previsao_entrega
        ? new Date(l.previsao_entrega).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })
        : null,
      atrasado: atrasado(l.previsao_entrega, l.status),
      concluidas: p.concluidas,
      total: p.total,
      rodando: abertos.some((a) => minhas.some((t) => t.id === a.tarefa_id)),
      naEtapa: tempoNaEtapa(desde.get(l.id) ?? null, l.status),
    };
  });

  return (
    <>
      <Cabecalho
        titulo="Pátio"
        descricao={`${cartoes.length} ${cartoes.length === 1 ? "veículo" : "veículos"} na oficina · atualiza sozinho`}
        acoes={editor ? (
          <Link href="/atendimentos/novo" className="hidden min-h-10 items-center gap-1.5 botao-3d botao-3d-primario rounded-lg bg-marca-600 md:inline-flex px-4 text-sm font-semibold text-white hover:bg-marca-700">
            + Novo atendimento
          </Link>
        ) : undefined}
      />
      <AtualizarTempoReal oficinaId={perfil.oficina_id} />
      {cartoes.length === 0 ? (
        <Vazio titulo="Nenhum veículo no pátio">Os atendimentos abertos aparecem aqui, separados por etapa.</Vazio>
      ) : (
        <QuadroPatio cartoes={cartoes} editor={editor} eu={perfil.id} mecanicos={pessoas.filter((p) => cartoes.some((c) => c.mecanicoId === p.id)).map((p) => ({ id: p.id, nome: p.nome.split(" ")[0] }))} />
      )}
    </>
  );
}
