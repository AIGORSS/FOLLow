import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { atrasado, progressoTarefas, tempoNaEtapa } from "@/lib/os";
import { carregarPessoas, carregarTarefas } from "@/lib/os-dados";
import { STATUS_ENCERRADOS, type StatusAtendimento } from "@/lib/tipos";
import { formatarPlaca } from "@/lib/validacao";
import { Cabecalho, Vazio } from "@/components/ui";
import { AtualizarTempoReal } from "@/components/os/tempo-real";
import { QuadroPatio, type CartaoPatio } from "./quadro";

export const metadata: Metadata = { title: "Pátio" };

type Linha = {
  id: string; numero: number; status: StatusAtendimento; mecanico_id: string | null; box: string | null;
  previsao_entrega: string | null;
  clientes: { nome: string } | null;
  veiculos: { placa: string; marca: string | null; modelo: string | null } | null;
};

export default async function Patio() {
  const { supabase, perfil } = await exigirPerfil();
  const { data } = await supabase
    .from("atendimentos")
    .select("id, numero, status, mecanico_id, box, previsao_entrega, clientes(nome), veiculos(placa, marca, modelo)")
    .not("status", "in", `(${STATUS_ENCERRADOS.join(",")})`)
    .order("numero")
    .limit(300);
  const linhas = (data ?? []) as unknown as Linha[];
  const ids = linhas.map((l) => l.id);
  const [pessoas, { tarefas, abertos }, { data: eventos }] = await Promise.all([
    carregarPessoas(supabase),
    carregarTarefas(supabase, ids),
    ids.length
      ? supabase.from("eventos_atendimento").select("atendimento_id, status, created_at")
          .eq("tipo", "status").in("atendimento_id", ids).order("created_at", { ascending: false }).limit(2000)
      : Promise.resolve({ data: [] as { atendimento_id: string; status: StatusAtendimento | null; created_at: string }[] }),
  ]);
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
      cliente: l.clientes?.nome ?? "",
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
      />
      <AtualizarTempoReal oficinaId={perfil.oficina_id} />
      {cartoes.length === 0 ? (
        <Vazio titulo="Nenhum veículo no pátio">Os atendimentos abertos aparecem aqui, separados por etapa.</Vazio>
      ) : (
        <QuadroPatio cartoes={cartoes} editor={podeEditarCadastros(perfil.papel)} />
      )}
    </>
  );
}
