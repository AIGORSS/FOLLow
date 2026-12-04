import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { carregarMidia } from "@/lib/midia";
import { origemAtual } from "@/lib/origem";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { NOMES_STATUS, type Atendimento, type Checklist } from "@/lib/tipos";
import { formatarPlaca, formatarTelefone, somenteDigitos } from "@/lib/validacao";
import { Alerta, BotaoLink, Cabecalho, Cartao, Etiqueta, Placa } from "@/components/ui";
import { VisualizacaoChecklist } from "@/components/checklist/visualizacao";
import { Compartilhar } from "./compartilhar";
import { BotaoNovoOrcamento } from "./orcamento/[oid]/acoes";
import { COR_STATUS_ORCAMENTO, NOMES_STATUS_ORCAMENTO, moeda, type StatusOrcamento } from "@/lib/orcamento";
import { atrasado, dataHora, type Pagamento } from "@/lib/os";
import { carregarEventos, carregarPessoas, carregarTarefas } from "@/lib/os-dados";
import { ListaTarefas, NovaTarefa } from "@/components/os/tarefas";
import { LinhaTempo, NovoRegistro } from "@/components/os/linha-tempo";
import { MudarStatus } from "@/components/os/status";
import { DadosOS, Pagamentos, RegistrarEntrega } from "@/components/os/entrega";
import { BotoesChecklistSaida, CompartilharLink } from "@/components/os/acoes";
import { AtualizarTempoReal } from "@/components/os/tempo-real";
import { AvisoPendente, HistoricoAvisos } from "@/components/os/avisos";
import { carregarAvisos } from "@/lib/notificacoes-dados";

export const metadata: Metadata = { title: "Atendimento" };

const data = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function DetalheAtendimento({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ assinado?: string }> }) {
  const { id } = await params;
  const { assinado } = await searchParams;
  const ehSaida = assinado === "saida";
  const { supabase, perfil } = await exigirPerfil();

  const { data: a } = await supabase
    .from("atendimentos")
    .select("*, clientes(id, nome, telefone), veiculos(id, placa, marca, modelo, ano, cor), oficinas(nome)")
    .eq("id", id)
    .maybeSingle();
  if (!a) notFound();

  const atendimento = a as Atendimento & {
    clientes: { id: string; nome: string; telefone: string | null } | null;
    veiculos: { id: string; placa: string; marca: string | null; modelo: string | null; ano: number | null; cor: string | null } | null;
    oficinas: { nome: string } | null;
  };
  const { data: ck } = await supabase
    .from("checklists")
    .select("*, urls_expiram_em")
    .eq("atendimento_id", id)
    .eq("tipo", "entrada")
    .maybeSingle();
  const checklist = ck as (Checklist & { urls_expiram_em: string | null }) | null;
  const finalizado = Boolean(checklist?.finalizado_em);
  const midia = checklist && finalizado ? await carregarMidia(supabase, checklist.id, checklist.assinatura_path) : null;

  const { data: listaOrcamentos } = await supabase
    .from("orcamentos")
    .select("id, versao, complementar, status, total, total_aprovado, created_at")
    .eq("atendimento_id", id)
    .order("versao", { ascending: false });
  const orcamentos = (listaOrcamentos ?? []) as {
    id: string; versao: number; complementar: boolean; status: StatusOrcamento; total: number; total_aprovado: number | null; created_at: string;
  }[];
  const temOrcamentoAberto = orcamentos.some((o) => o.status === "rascunho" || o.status === "enviado");
  const temAprovado = orcamentos.some((o) => o.status === "aprovado" || o.status === "aprovado_parcial");

  const editor = podeEditarCadastros(perfil.papel);
  const encerrado = atendimento.status === "entregue" || atendimento.status === "cancelado";
  const pessoas = await carregarPessoas(supabase);
  const nomes = new Map(pessoas.map((p) => [p.id, p.nome]));
  const [{ tarefas, abertos }, eventos, { data: ckSaida }, { data: listaPagamentos }] = await Promise.all([
    carregarTarefas(supabase, [id]),
    carregarEventos(supabase, id, nomes),
    supabase.from("checklists").select("*").eq("atendimento_id", id).eq("tipo", "saida").maybeSingle(),
    editor
      ? supabase.from("pagamentos").select("id, forma, valor, parcelas, observacao, recebido_em").eq("atendimento_id", id).order("recebido_em")
      : Promise.resolve({ data: [] }),
  ]);
  const checklistSaida = ckSaida as Checklist | null;
  const midiaSaida = checklistSaida?.finalizado_em ? await carregarMidia(supabase, checklistSaida.id, checklistSaida.assinatura_path) : null;
  const pagamentos = (listaPagamentos ?? []) as Pagamento[];
  const totalAprovado = orcamentos
    .filter((o) => o.status === "aprovado" || o.status === "aprovado_parcial")
    .reduce((s, o) => s + Number(o.total_aprovado ?? 0), 0);
  const saldo = Math.round((totalAprovado - pagamentos.reduce((s, p) => s + Number(p.valor), 0)) * 100) / 100;
  const pessoasTarefa = pessoas.map((p) => ({ id: p.id, nome: p.nome }));
  const fase = ["controle_qualidade", "pronto", "entregue"].includes(atendimento.status) || pagamentos.length > 0 || Boolean(checklistSaida);

  const v = atendimento.veiculos;
  const c = atendimento.clientes;
  const link = `${await origemAtual()}/c/${atendimento.token_publico}`;
  const tel = somenteDigitos(c?.telefone ?? "");
  const mensagem = `Olá, ${c?.nome?.split(" ")[0] ?? ""}! Aqui é da ${atendimento.oficinas?.nome ?? "oficina"}. ` +
    `Segue o check-list de entrada do seu veículo ${v ? formatarPlaca(v.placa) : ""}: ${link}`;
  const wa = (texto: string) => tel.length >= 10
    ? `https://wa.me/${tel.length <= 11 ? `55${tel}` : tel}?text=${encodeURIComponent(texto)}`
    : null;
  const whatsapp = wa(mensagem);
  const linkAcompanhamento = `${await origemAtual()}/a/${atendimento.token_publico}`;
  const whatsappAcompanhamento = wa(
    `Olá, ${c?.nome?.split(" ")[0] ?? ""}! Aqui é da ${atendimento.oficinas?.nome ?? "oficina"}. ` +
    `Acompanhe o serviço do seu veículo ${v ? formatarPlaca(v.placa) : ""} por este link: ${linkAcompanhamento}`,
  );
  const avisos = editor ? await carregarAvisos(supabase, { atendimentoId: id, limite: 10 }) : [];
  const avisoPendente = avisos.find((n) => n.canal === "whatsapp" && n.situacao === "pendente");
  const responsavel = atendimento.mecanico_id ? nomes.get(atendimento.mecanico_id) : null;
  const emAtraso = atrasado(atendimento.previsao_entrega, atendimento.status);

  return (
    <>
      <Link href="/atendimentos" className="mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">← Atendimentos</Link>
      <Cabecalho
        titulo={`Atendimento nº ${atendimento.numero}`}
        descricao={`Aberto em ${data(atendimento.created_at)}`}
        acoes={
          <>
            <Etiqueta cor={atendimento.status === "entregue" ? "verde" : atendimento.status === "cancelado" ? "vermelho" : "laranja"}>
              {NOMES_STATUS[atendimento.status]}
            </Etiqueta>
            {tarefas.length > 0 && <BotaoLink href={`/os/${id}`} target="_blank" variante="secundario">Imprimir OS</BotaoLink>}
          </>
        }
      />
      <AtualizarTempoReal oficinaId={atendimento.oficina_id} />

      {assinado && <div className="mb-4"><Alerta tipo="sucesso">{ehSaida ? "Check-list de saída assinado e salvo." : "Check-list assinado e salvo."}</Alerta></div>}

      <Cartao className="mb-6">
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
          <span>Responsável: <strong className="text-slate-900">{responsavel ?? "—"}</strong></span>
          {atendimento.box && <span>Box: <strong className="text-slate-900">{atendimento.box}</strong></span>}
          {atendimento.previsao_entrega && (
            <span className={emAtraso ? "font-semibold text-red-700" : ""}>
              Previsão: {dataHora(atendimento.previsao_entrega)}{emAtraso && " · atrasado"}
            </span>
          )}
          {atendimento.entregue_em && <span>Entregue em {dataHora(atendimento.entregue_em)}</span>}
          {atendimento.garantia_ate && <span>Garantia até {new Date(`${atendimento.garantia_ate}T12:00:00`).toLocaleDateString("pt-BR")}</span>}
        </div>
        <MudarStatus atendimentoId={id} status={atendimento.status} editor={editor} />
        {avisoPendente && <div className="mt-3"><AvisoPendente aviso={avisoPendente} /></div>}
        <HistoricoAvisos avisos={avisos} />
        {editor && !encerrado && (
          <details className="mt-4 border-t border-slate-100 pt-3">
            <summary className="cursor-pointer text-sm font-semibold text-slate-700">Responsável, box e previsão de entrega</summary>
            <div className="mt-3">
              <DadosOS atendimentoId={id} mecanicoId={atendimento.mecanico_id} box={atendimento.box} previsao={atendimento.previsao_entrega} pessoas={pessoasTarefa} />
            </div>
          </details>
        )}
        {editor && atendimento.status !== "cancelado" && (
          <details className="mt-3 border-t border-slate-100 pt-3">
            <summary className="cursor-pointer text-sm font-semibold text-slate-700">Link de acompanhamento para o cliente</summary>
            <div className="mt-3">
              <CompartilharLink link={linkAcompanhamento} whatsapp={whatsappAcompanhamento} rotuloAbrir="Abrir página do cliente" />
            </div>
          </details>
        )}
      </Cartao>

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Cartao>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Veículo</h2>
          {v && (
            <Link href={`/veiculos/${v.id}`} className="flex items-center gap-3 hover:underline">
              <Placa valor={formatarPlaca(v.placa)} />
              <span className="text-sm">{[v.marca, v.modelo, v.ano, v.cor].filter(Boolean).join(" · ")}</span>
            </Link>
          )}
        </Cartao>
        <Cartao>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Cliente</h2>
          {c && (
            <Link href={`/clientes/${c.id}`} className="hover:underline">
              <p className="font-medium">{c.nome}</p>
              <p className="text-sm text-slate-500">{formatarTelefone(c.telefone) || "Sem telefone"}</p>
            </Link>
          )}
        </Cartao>
        {atendimento.relato_cliente && (
          <Cartao className="sm:col-span-2">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">O que o cliente relatou</h2>
            <p className="whitespace-pre-line text-sm">{atendimento.relato_cliente}</p>
          </Cartao>
        )}
      </div>

      <Cartao className="mb-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Ordem de serviço</h2>
          {editor && !encerrado && <NovaTarefa atendimentoId={id} pessoas={pessoasTarefa} />}
        </div>
        <ListaTarefas tarefas={tarefas} abertos={abertos} usuarioId={perfil.id} editor={editor} encerrado={encerrado} pessoas={pessoasTarefa} />
      </Cartao>

      <Cartao className="mb-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Orçamentos</h2>
          {editor && !encerrado && !temOrcamentoAberto && (
            <BotaoNovoOrcamento atendimentoId={id} rotulo={temAprovado ? "Orçamento complementar" : "Novo orçamento"} />
          )}
        </div>
        {orcamentos.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum orçamento ainda.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {orcamentos.map((o) => (
              <li key={o.id}>
                <Link href={`/atendimentos/${id}/orcamento/${o.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-marca-700">
                  <span className="text-sm">
                    <span className="font-semibold">Versão {o.versao}</span>
                    {o.complementar && " · complementar"}
                    <span className="text-slate-500"> · {data(o.created_at)}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-semibold tabular-nums">
                      {moeda(o.total_aprovado != null && o.status !== "recusado" ? o.total_aprovado : o.total)}
                    </span>
                    <Etiqueta cor={COR_STATUS_ORCAMENTO[o.status]}>{NOMES_STATUS_ORCAMENTO[o.status]}</Etiqueta>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Cartao>

      {editor && fase && (
        <Cartao className="mb-6">
          <h2 className="mb-3 font-semibold">Saída, pagamento e entrega</h2>
          <div className="flex flex-col gap-5">
            <section>
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Check-list de saída</h3>
              {checklistSaida?.finalizado_em && midiaSaida ? (
                <p className="text-sm text-green-700">Assinado por {checklistSaida.assinado_por} em {dataHora(checklistSaida.finalizado_em)} (detalhes abaixo).</p>
              ) : encerrado ? (
                <p className="text-sm text-slate-500">Não realizado.</p>
              ) : (
                <BotoesChecklistSaida atendimentoId={id} existe={Boolean(checklistSaida)} />
              )}
            </section>
            <section>
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Pagamento</h3>
              <Pagamentos atendimentoId={id} pagamentos={pagamentos} totalAprovado={totalAprovado} encerrado={atendimento.status === "entregue"} />
            </section>
            {atendimento.status === "pronto" && (
              <section>
                <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Entrega</h3>
                <RegistrarEntrega
                  atendimentoId={id}
                  clienteNome={c?.nome ?? ""}
                  saldo={saldo}
                  tarefasAbertas={tarefas.filter((t) => t.status !== "concluida").length}
                />
              </section>
            )}
          </div>
        </Cartao>
      )}

      <Cartao className="mb-6">
        <h2 className="mb-3 font-semibold">Linha do tempo</h2>
        {!encerrado && <div className="mb-4"><NovoRegistro atendimentoId={id} oficinaId={atendimento.oficina_id} /></div>}
        <LinhaTempo eventos={eventos} usuarioId={perfil.id} editor={editor} />
      </Cartao>

      {checklistSaida?.finalizado_em && midiaSaida && (
        <div className="mb-6">
          <h2 className="mb-3 text-lg font-semibold">Check-list de saída</h2>
          <VisualizacaoChecklist dados={checklistSaida} midia={midiaSaida} />
        </div>
      )}

      {!checklist ? (
        <Alerta tipo="info">Este atendimento não tem check-list de entrada.</Alerta>
      ) : !finalizado ? (
        <Cartao className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold">Check-list de entrada</h2>
            <p className="text-sm text-slate-600">Em preenchimento · ainda não assinado pelo cliente</p>
          </div>
          <BotaoLink href={`/atendimentos/${id}/checklist`}>
            {editor ? "Continuar check-list" : "Ver rascunho"}
          </BotaoLink>
        </Cartao>
      ) : (
        <>
          <Cartao className="mb-4">
            <h2 className="mb-3 font-semibold">Enviar check-list ao cliente</h2>
            {editor ? (
              <Compartilhar
                link={link}
                whatsapp={whatsapp}
                checklistId={checklist.id}
                expirado={!checklist.urls_expiram_em || new Date(checklist.urls_expiram_em) < new Date()}
              />
            ) : (
              <BotaoLink href={link} target="_blank" variante="secundario">Abrir página do cliente</BotaoLink>
            )}
          </Cartao>
          <VisualizacaoChecklist dados={checklist} midia={midia!} />
        </>
      )}
    </>
  );
}
