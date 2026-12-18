import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  COR_STATUS_ORCAMENTO, NOMES_STATUS_ORCAMENTO, moeda, type DadosOrcamento, type ItemOrcamento, type Orcamento,
} from "@/lib/orcamento";
import { origemAtual } from "@/lib/origem";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { formatarPlaca, somenteDigitos } from "@/lib/validacao";
import { Alerta, BotaoLink, Cabecalho, Cartao, Etiqueta, CabecalhoPainel } from "@/components/ui";
import { VisualizacaoOrcamento } from "@/components/orcamento/visualizacao";
import { EditorOrcamento } from "./editor";
import { BotaoNovaVersao, BotaoNovoOrcamento, CompartilharOrcamento, RegistrarResposta } from "./acoes";

export const metadata: Metadata = { title: "Orçamento" };

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const data = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR");

type ItemBanco = ItemOrcamento & { id: string; aprovado: boolean | null; lembrar_depois: boolean; cotacoes: ItemOrcamento["cotacoes"] };

export default async function PaginaOrcamento({
  params, searchParams,
}: { params: Promise<{ id: string; oid: string }>; searchParams: Promise<{ enviado?: string }> }) {
  const { id, oid } = await params;
  const { enviado } = await searchParams;
  const { supabase, perfil } = await exigirPerfil();
  const editor = podeEditarCadastros(perfil.papel);

  const [{ data: o }, { data: a }] = await Promise.all([
    supabase.from("orcamentos").select("*").eq("id", oid).eq("atendimento_id", id).maybeSingle(),
    supabase.from("atendimentos")
      .select("id, numero, clientes(nome, telefone), veiculos(placa, marca, modelo, ano), oficinas(nome, margem_pecas)")
      .eq("id", id).maybeSingle(),
  ]);
  if (!o || !a) notFound();
  const orcamento = o as Orcamento;
  const atendimento = a as unknown as {
    id: string; numero: number;
    clientes: { nome: string; telefone: string | null } | null;
    veiculos: { placa: string; marca: string | null; modelo: string | null; ano: number | null } | null;
    oficinas: { nome: string; margem_pecas: number } | null;
  };

  const { data: itensBanco } = await supabase
    .from("orcamento_itens")
    .select("id, tipo, descricao, servico_id, peca_id, quantidade, custo_unitario, preco_unitario, desconto, prioridade, fornecedor_id, prazo_dias, aprovado, justificativa, foto_path, lembrar_depois, cotacoes(fornecedor_id, preco, prazo_dias, escolhida, created_at)")
    .eq("orcamento_id", oid)
    .order("ordem")
    .order("created_at", { referencedTable: "cotacoes" });
  const itens = (itensBanco ?? []).map((i) => ({
    ...i,
    quantidade: Number(i.quantidade),
    custo_unitario: i.custo_unitario == null ? null : Number(i.custo_unitario),
    preco_unitario: Number(i.preco_unitario),
    desconto: Number(i.desconto),
    cotacoes: (i.cotacoes ?? []).map((c: { fornecedor_id: string; preco: number; prazo_dias: number | null; escolhida: boolean }) => ({
      fornecedor_id: c.fornecedor_id, preco: Number(c.preco), prazo_dias: c.prazo_dias, escolhida: c.escolhida,
    })),
  })) as ItemBanco[];

  const caminhosFoto = itens.map((i) => i.foto_path).filter((p): p is string => Boolean(p));
  const { data: fotosAssinadas } = caminhosFoto.length
    ? await supabase.storage.from("checklists").createSignedUrls(caminhosFoto, 3600)
    : { data: [] };
  const itensVisiveis = itens.map((i) => ({ ...i, fotoUrl: i.foto_path ? fotosAssinadas?.find((f) => f.path === i.foto_path)?.signedUrl ?? null : null }));

  const v = atendimento.veiculos;
  const c = atendimento.clientes;
  const descVeiculo = v ? [formatarPlaca(v.placa), v.marca, v.modelo, v.ano].filter(Boolean).join(" ") : "";
  const oficinaNome = atendimento.oficinas?.nome ?? "oficina";
  const rascunho = orcamento.status === "rascunho";

  const cabecalho = (
    <>
      <Link href={`/atendimentos/${id}`} className="alvo-toque mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">
        ← Atendimento nº {atendimento.numero}
      </Link>
      <Cabecalho
        titulo={`${orcamento.complementar ? "Orçamento complementar" : "Orçamento"} · versão ${orcamento.versao}`}
        descricao={[c?.nome, descVeiculo].filter(Boolean).join(" · ")}
        acoes={<Etiqueta cor={COR_STATUS_ORCAMENTO[orcamento.status]}>{NOMES_STATUS_ORCAMENTO[orcamento.status]}</Etiqueta>}
      />
    </>
  );

  if (rascunho && editor) {
    const [{ data: servicos }, { data: pecas }, { data: fornecedores }] = await Promise.all([
      supabase.from("servicos_catalogo").select("id, nome, valor").eq("ativo", true).order("nome"),
      supabase.from("pecas").select("id, descricao, codigo, marca, custo, preco_venda").eq("ativo", true).order("descricao").limit(2000),
      supabase.from("fornecedores").select("id, nome, telefone, prazo_medio_dias").eq("ativo", true).order("nome"),
    ]);
    const inicial: DadosOrcamento = {
      desconto: Number(orcamento.desconto),
      observacoes: orcamento.observacoes ?? "",
      validade: orcamento.validade,
      itens: itens.map((i) => ({
        tipo: i.tipo, descricao: i.descricao, servico_id: i.servico_id, peca_id: i.peca_id, quantidade: i.quantidade,
        custo_unitario: i.custo_unitario, preco_unitario: i.preco_unitario, desconto: i.desconto, prioridade: i.prioridade,
        fornecedor_id: i.fornecedor_id, prazo_dias: i.prazo_dias, cotacoes: i.cotacoes,
        justificativa: i.justificativa ?? null, foto_path: i.foto_path ?? null,
      })),
    };
    return (
      <>
        {cabecalho}
        <EditorOrcamento
          orcamentoId={oid}
          atendimentoId={id}
          inicial={inicial}
          margem={Number(atendimento.oficinas?.margem_pecas ?? 30)}
          servicos={(servicos ?? []).map((s) => ({ ...s, valor: Number(s.valor) }))}
          pecas={(pecas ?? []).map((p) => ({ ...p, custo: Number(p.custo), preco_venda: p.preco_venda == null ? null : Number(p.preco_venda) }))}
          fornecedores={fornecedores ?? []}
          veiculo={descVeiculo}
          oficina={oficinaNome}
        />
      </>
    );
  }

  const link = `${await origemAtual()}/o/${orcamento.token_publico}`;
  const tel = somenteDigitos(c?.telefone ?? "");
  const mensagem = `Olá, ${c?.nome?.split(" ")[0] ?? ""}! Aqui é da ${oficinaNome}. ` +
    `Segue o orçamento${v ? ` do seu veículo ${formatarPlaca(v.placa)}` : ""} (total ${moeda(orcamento.total)}). ` +
    `Você pode aprovar tudo ou só alguns itens por este link: ${link}`;
  const whatsapp = tel.length >= 10 ? `https://wa.me/${tel.length <= 11 ? `55${tel}` : tel}?text=${encodeURIComponent(mensagem)}` : null;

  const { data: abertos } = await supabase
    .from("orcamentos").select("id").eq("atendimento_id", id).in("status", ["rascunho", "enviado"]).limit(1);
  const temAberto = Boolean(abertos?.length);
  const respondido = ["aprovado", "aprovado_parcial", "recusado"].includes(orcamento.status);
  const totais = { servicos: Number(orcamento.total_servicos), pecas: Number(orcamento.total_pecas), total: Number(orcamento.total) };

  return (
    <>
      {cabecalho}
      {enviado && <div className="mb-4"><Alerta tipo="sucesso">Orçamento pronto para envio. Mande o link ao cliente pelo WhatsApp.</Alerta></div>}

      {rascunho && !editor && <div className="mb-4"><Alerta tipo="info">Rascunho em elaboração pela equipe de atendimento.</Alerta></div>}

      {orcamento.status === "enviado" && editor && (
        <Cartao className="mb-4 flex flex-col gap-3">
          <div>
            <CabecalhoPainel titulo="Aguardando resposta do cliente" icone="relogio" tom="ambar" className="mb-0" />
            <p className="text-sm text-slate-600">
              Enviado em {dataHora(orcamento.enviado_em!)}
              {orcamento.validade && ` · válido até ${data(orcamento.validade)}`}
            </p>
          </div>
          <CompartilharOrcamento link={link} whatsapp={whatsapp} />
          <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-start">
            <RegistrarResposta orcamentoId={oid} atendimentoId={id} itens={itens} desconto={Number(orcamento.desconto)}
              totais={totais} clienteNome={c?.nome ?? ""} />
            <BotaoNovaVersao orcamentoId={oid} atendimentoId={id}
              aviso="Criar uma nova versão para editar? Esta versão será marcada como substituída e o link atual deixará de aceitar respostas." />
          </div>
        </Cartao>
      )}

      {respondido && (
        <Cartao className="mb-4">
          <h2 className="font-semibold">
            {orcamento.status === "recusado" ? "Recusado pelo cliente" : orcamento.status === "aprovado" ? "Aprovado pelo cliente" : "Aprovado em parte pelo cliente"}
          </h2>
          <p className="text-sm text-slate-600">
            {orcamento.resposta_nome} · {dataHora(orcamento.respondido_em!)}
            {orcamento.respondido_por ? " · registrado pela oficina" : orcamento.resposta_ip ? ` · pelo link (IP ${orcamento.resposta_ip})` : " · pelo link"}
          </p>
          {orcamento.motivo_recusa && <p className="mt-1 text-sm">Motivo: {orcamento.motivo_recusa}</p>}
          {editor && (
            <div className="mt-3 flex flex-wrap gap-2">
              <BotaoLink href={link} target="_blank" variante="secundario">Abrir / imprimir PDF</BotaoLink>
              {orcamento.status === "recusado" && !temAberto && (
                <BotaoNovaVersao orcamentoId={oid} atendimentoId={id} aviso="Criar uma nova versão a partir deste orçamento?" />
              )}
              {orcamento.status !== "recusado" && !temAberto && (
                <BotaoNovoOrcamento atendimentoId={id} rotulo="Orçamento complementar" />
              )}
            </div>
          )}
        </Cartao>
      )}

      {orcamento.status === "substituido" && (
        <div className="mb-4"><Alerta tipo="info">Esta versão foi substituída por uma mais recente.</Alerta></div>
      )}

      <VisualizacaoOrcamento
        itens={itensVisiveis}
        desconto={Number(orcamento.desconto)}
        totais={{ ...totais, aprovado: orcamento.total_aprovado == null ? null : Number(orcamento.total_aprovado) }}
        observacoes={orcamento.observacoes}
        mostrarResposta={respondido}
      />
    </>
  );
}
