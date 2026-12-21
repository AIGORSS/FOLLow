import Link from "next/link";
import { PrivacidadeAtendimento } from "@/components/os/privacidade-atendimento";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { carregarMidia } from "@/lib/midia";
import { origemAtual } from "@/lib/origem";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { permissoesDe } from "@/lib/permissoes";
import { type Atendimento, type Checklist } from "@/lib/tipos";
import { formatarPlaca, formatarTelefone, somenteDigitos } from "@/lib/validacao";
import { Alerta, BotaoLink, Cartao, Etiqueta, Placa, CabecalhoPainel } from "@/components/ui";
import { VisualizacaoChecklist } from "@/components/checklist/visualizacao";
import { ResumoChecklist } from "@/components/checklist/resumo";
import { ComparacaoChecklists } from "@/components/checklist/comparacao";
import { Compartilhar } from "./compartilhar";
import { BotaoNovoOrcamento } from "./orcamento/[oid]/acoes";
import { COR_STATUS_ORCAMENTO, NOMES_STATUS_ORCAMENTO, moeda, type StatusOrcamento } from "@/lib/orcamento";
import { atrasado, dataHora, type Pagamento } from "@/lib/os";
import { carregarDecisoes, carregarEventos, carregarPessoas, carregarSugestoes, carregarTarefas } from "@/lib/os-dados";
import { ItensNaoAutorizados, ListaSugestoes, SugerirAdicional } from "@/components/os/autorizacao";
import { ListaTarefas, NovaTarefa } from "@/components/os/tarefas";
import { LinhaTempo, NovoRegistro } from "@/components/os/linha-tempo";
import { MudarStatus } from "@/components/os/status";
import { AutorizarExcecao, DadosOS, Pagamentos, RegistrarEntrega, RequisitosEncerramento } from "@/components/os/entrega";
import { COR_SITUACAO_FINANCEIRA, NOMES_SITUACAO_FINANCEIRA, financeiroRegularizado, situacaoFinanceira } from "@/lib/financeiro";
import { BotoesChecklistSaida, CompartilharLink } from "@/components/os/acoes";
import { AtualizarTempoReal } from "@/components/os/tempo-real";
import { AvisoPendente, HistoricoAvisos } from "@/components/os/avisos";
import { AbasAtendimento, type DefAba } from "@/components/abas";
import { ContatoRapido } from "@/components/contato";
import { proximoPasso } from "@/lib/proximo-passo";
import { carregarAvisos } from "@/lib/notificacoes-dados";
import { StatusEtiqueta } from "@/components/os/status-etiqueta";
import { CartaoVeiculo } from "@/components/veiculo/cartao-veiculo";
import { carregarFotosVeiculos } from "@/lib/veiculo-foto";
import { rotuloBox } from "@/lib/texto";

export const metadata: Metadata = { title: "Atendimento" };

const data = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function DetalheAtendimento({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ assinado?: string; aba?: string }> }) {
  const { id } = await params;
  const { assinado, aba } = await searchParams;
  const ehSaida = assinado === "saida";
  const { supabase, perfil } = await exigirPerfil();

  const editor = podeEditarCadastros(perfil.papel);
  // Tudo o que só depende do id sai junto (antes era uma consulta depois da outra).
  const [
    { data: a }, { data: ck }, { data: listaOrcamentos }, pessoas,
    { tarefas, abertos }, { data: ckSaida }, { data: listaPagamentos }, avisos, { data: listaExcecoes }, decisoes, sugestoes, { data: catalogo }, { data: retirada },
  ] = await Promise.all([
    supabase
      .from("atendimentos")
      .select("*, clientes(id, nome, telefone), veiculos(id, placa, marca, modelo, ano, cor, versao, motorizacao, combustivel), oficinas(nome, exigir_revisao_final)")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("checklists").select("*, urls_expiram_em").eq("atendimento_id", id).eq("tipo", "entrada").maybeSingle(),
    supabase
      .from("orcamentos")
      .select("id, versao, complementar, status, total, total_aprovado, created_at")
      .eq("atendimento_id", id)
      .order("versao", { ascending: false }),
    carregarPessoas(supabase),
    carregarTarefas(supabase, [id]),
    supabase.from("checklists").select("*").eq("atendimento_id", id).eq("tipo", "saida").maybeSingle(),
    editor
      ? supabase.from("pagamentos").select("id, forma, valor, parcelas, observacao, recebido_em").eq("atendimento_id", id).order("recebido_em")
      : Promise.resolve({ data: [] }),
    editor ? carregarAvisos(supabase, { atendimentoId: id, limite: 10 }) : Promise.resolve([]),
    supabase.from("excecoes_atendimento").select("tipo, justificativa, valor, created_at").eq("atendimento_id", id).order("created_at"),
    carregarDecisoes(supabase, [id]),
    carregarSugestoes(supabase, [id], true),
    supabase.from("servicos_catalogo").select("id, nome, grupo, subgrupo").eq("ativo", true).order("nome"),
    supabase.from("retiradas").select("autorizado_nome, autorizado_documento, autorizado_em, retirado_tipo, retirado_nome, retirado_documento, confirmado_em, confirmado_nome").eq("atendimento_id", id).maybeSingle(),
  ]);
  if (!a) notFound();

  const atendimento = a as Atendimento & {
    clientes: { id: string; nome: string; telefone: string | null } | null;
    veiculos: { id: string; placa: string; marca: string | null; modelo: string | null; ano: number | null; cor: string | null; versao: string | null; motorizacao: string | null; combustivel: string | null } | null;
    oficinas: { nome: string; exigir_revisao_final: boolean } | null;
  };
  const checklist = ck as (Checklist & { urls_expiram_em: string | null }) | null;
  const finalizado = Boolean(checklist?.finalizado_em);
  const orcamentos = (listaOrcamentos ?? []) as {
    id: string; versao: number; complementar: boolean; status: StatusOrcamento; total: number; total_aprovado: number | null; created_at: string;
  }[];
  const temOrcamentoAberto = orcamentos.some((o) => o.status === "rascunho" || o.status === "enviado");
  const temAprovado = orcamentos.some((o) => o.status === "aprovado" || o.status === "aprovado_parcial");

  const encerrado = atendimento.status === "entregue" || atendimento.status === "cancelado";
  const nomes = new Map(pessoas.map((p) => [p.id, p.nome]));
  const responsavelDe = (c: { iniciado_por?: string | null; finalizado_por?: string | null }) =>
    nomes.get(c.iniciado_por ?? c.finalizado_por ?? "") ?? null;
  const checklistSaida = ckSaida as Checklist | null;
  // Uma ida ao banco só para o que depende do atendimento já carregado.
  const [eventos, midia, midiaSaida, { fotos: fotosVeiculo }] = await Promise.all([
    carregarEventos(supabase, id, nomes),
    checklist && finalizado ? carregarMidia(supabase, checklist.id, checklist.assinatura_path, checklist.assinatura_dados ?? null) : Promise.resolve(null),
    checklistSaida?.finalizado_em ? carregarMidia(supabase, checklistSaida.id, checklistSaida.assinatura_path, checklistSaida.assinatura_dados ?? null) : Promise.resolve(null),
    carregarFotosVeiculos(supabase, atendimento.veiculos ? [atendimento.veiculos] : []),
  ]);
  const pagamentos = (listaPagamentos ?? []) as Pagamento[];
  const totalAprovado = orcamentos
    .filter((o) => o.status === "aprovado" || o.status === "aprovado_parcial")
    .reduce((s, o) => s + Number(o.total_aprovado ?? 0), 0);
  const saldo = Math.round((totalAprovado - pagamentos.reduce((s, p) => s + Number(p.valor), 0)) * 100) / 100;
  const pessoasTarefa = pessoas.map((p) => ({ id: p.id, nome: p.nome }));
  const admin = perfil.papel === "admin";
  const excecoes = (listaExcecoes ?? []) as { tipo: "pronto_sem_revisao" | "entrega_com_pendencia" | "credito_autorizado"; justificativa: string; valor: number | null; created_at: string }[];
  const temExcecao = (tipo: (typeof excecoes)[number]["tipo"]) => excecoes.some((e) => e.tipo === tipo);
  const situacao = situacaoFinanceira(totalAprovado, totalAprovado - saldo, temExcecao("credito_autorizado"));
  // Sem serviço aprovado (orçamento recusado), o carro é devolvido sem cobrança e sem revisão final (D-08).
  const revisaoObrigatoria = atendimento.oficinas?.exigir_revisao_final !== false && temAprovado;
  const saidaAssinada = Boolean(checklistSaida?.finalizado_em);
  const tarefasAbertas = tarefas.filter((t) => t.status !== "concluida").length;
  const entregue = atendimento.status === "entregue";
  const NOMES_EXCECAO = {
    pronto_sem_revisao: "Pronto sem revisão final",
    entrega_com_pendencia: "Entrega com tarefa pendente",
    credito_autorizado: "Crédito/faturamento do saldo",
  } as const;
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
  const mascarar = (d: string | null) => (d ? `•••${d.slice(-3)}` : "");
  const autorizacao = retirada?.autorizado_nome && retirada.autorizado_documento && retirada.autorizado_em
    ? { nome: retirada.autorizado_nome as string, documento: mascarar(retirada.autorizado_documento), em: retirada.autorizado_em as string }
    : null;
  const whatsappAutorizar = wa(
    `Olá, ${c?.nome?.split(" ")[0] ?? ""}! Aqui é da ${atendimento.oficinas?.nome ?? "oficina"}. ` +
    `Se outra pessoa for retirar o seu veículo ${v ? formatarPlaca(v.placa) : ""}, autorize por este link informando o nome e o documento dela: ${linkAcompanhamento}`,
  );
  const whatsappConfirmar = wa(
    `Olá, ${c?.nome?.split(" ")[0] ?? ""}! Obrigado pela confiança na ${atendimento.oficinas?.nome ?? "oficina"}. ` +
    `Confirme o recebimento do seu veículo ${v ? formatarPlaca(v.placa) : ""} por este link: ${linkAcompanhamento}`,
  );
  const avisoPendente = avisos.find((n) => n.canal === "whatsapp" && n.situacao === "pendente");
  const responsavel = atendimento.mecanico_id ? nomes.get(atendimento.mecanico_id) : null;
  // D-06: check-list de entrada não confirmado só gera alerta, nunca bloqueia.
  const checklistAlerta = Boolean(checklist && !finalizado && (checklist.enviado_assinatura_em || atendimento.status !== "recebido"));
  const emAtraso = atrasado(atendimento.previsao_entrega, atendimento.status);

  const servicos = tarefas.filter((t) => t.tipo === "servico");
  const pecasPendentes = tarefas.filter((t) => t.tipo === "peca" && t.status !== "concluida").length;
  const passo = proximoPasso({
    id,
    status: atendimento.status,
    editor,
    checklist: !checklist ? "nenhum" : finalizado ? "assinado" : checklist.enviado_assinatura_em ? "aguardando" : "rascunho",
    orcamentos: orcamentos.map((o) => ({ id: o.id, status: o.status })),
    tarefasServico: { total: servicos.length, abertas: servicos.filter((t) => t.status !== "concluida").length },
    pecasPendentes,
    saldo,
    checklistSaida: !checklistSaida ? "nenhum" : checklistSaida.finalizado_em ? "assinado" : "rascunho",
    revisaoObrigatoria: revisaoObrigatoria && !temExcecao("pronto_sem_revisao"),
    encerrada: Boolean(atendimento.encerrado_em),
    sugestoesPendentes: sugestoes.length,
    temResponsavel: Boolean(atendimento.mecanico_id) || servicos.some((t) => t.mecanico_id),
  });

  const resumo = (
    <>
      {v && (
        <Cartao className="mb-4">
          <CartaoVeiculo veiculo={v} foto={fotosVeiculo.get(v.id)} compacto />
        </Cartao>
      )}
      <Cartao className="mb-4">
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
          <span>Responsável: <strong className="text-slate-900">{responsavel ?? "—"}</strong></span>
          {atendimento.box && <strong className="text-slate-900">{rotuloBox(atendimento.box)}</strong>}
          {atendimento.previsao_entrega && (
            <span className={emAtraso ? "font-semibold text-red-700" : ""}>
              Previsão: {dataHora(atendimento.previsao_entrega)}{emAtraso && " · atrasado"}
            </span>
          )}
          {atendimento.entregue_em && <span>Entregue em {dataHora(atendimento.entregue_em)}</span>}
          {atendimento.garantia_ate && <span>Garantia até {new Date(`${atendimento.garantia_ate}T12:00:00`).toLocaleDateString("pt-BR")}</span>}
          <span>Aberto em {data(atendimento.created_at)}</span>
        </div>
        {avisoPendente && <div className="mt-3"><AvisoPendente aviso={avisoPendente} /></div>}
        <HistoricoAvisos avisos={avisos} />
        {editor && !encerrado && (
          <details className="mt-4 border-t border-slate-100 pt-3">
            <summary className="cursor-pointer py-3 text-sm font-semibold text-slate-700 sm:py-0">Responsável, box e previsão de entrega</summary>
            <div className="mt-3">
              <DadosOS atendimentoId={id} mecanicoId={atendimento.mecanico_id} box={atendimento.box} previsao={atendimento.previsao_entrega} pessoas={pessoasTarefa} />
            </div>
          </details>
        )}
        {editor && atendimento.status !== "cancelado" && (
          <details className="mt-3 border-t border-slate-100 pt-3">
            <summary className="cursor-pointer py-3 text-sm font-semibold text-slate-700 sm:py-0">Link de acompanhamento para o cliente</summary>
            <div className="mt-3">
              <CompartilharLink link={linkAcompanhamento} whatsapp={whatsappAcompanhamento} rotuloAbrir="Abrir página do cliente" />
            </div>
          </details>
        )}
        {editor && (
          <details className="mt-3 border-t border-slate-100 pt-3">
            <summary className="cursor-pointer py-3 text-sm font-semibold text-slate-700 sm:py-0">Privacidade: link e fotos</summary>
            <div className="mt-3">
              <PrivacidadeAtendimento
                atendimentoId={id}
                reter={Boolean(atendimento.reter_midia)}
                midiaRemovidaEm={atendimento.midia_removida_em ?? null}
                linkExpiradoEm={atendimento.link_expirado_em ?? null}
              />
            </div>
          </details>
        )}
      </Cartao>
      {atendimento.relato_cliente && (
        <Cartao className="mb-4">
          <CabecalhoPainel titulo="O que o cliente relatou" icone="conversa" tom="marca" className="mb-2" />
          <p className="whitespace-pre-line text-sm">{atendimento.relato_cliente}</p>
        </Cartao>
      )}
      {!checklist ? (
        <Alerta tipo="info">Este atendimento não tem check-list de entrada.</Alerta>
      ) : !finalizado ? (
        <Cartao className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between${checklistAlerta ? " border-l-4 border-l-amber-400" : ""}`}>
          <div>
            <CabecalhoPainel titulo="Check-list de entrada" icone="check" tom="marca" className="mb-0" />
            {checklist.enviado_assinatura_em ? (
              <p className="text-sm text-amber-900">
                <strong>Aguardando confirmação do cliente.</strong> Enviado pelo link em {dataHora(checklist.enviado_assinatura_em)}
                {checklist.conferido_por && nomes.get(checklist.conferido_por) ? `, conferido por ${nomes.get(checklist.conferido_por)}` : ""}.
                {" "}O serviço pode seguir; se o cliente apontar algo diferente, a divergência fica registrada.
              </p>
            ) : (
              <p className={`text-sm ${checklistAlerta ? "text-amber-900" : "text-slate-600"}`}>
                {checklistAlerta
                  ? <><strong>O diagnóstico começou sem o check-list assinado.</strong> Conclua e colha a assinatura ou envie o link ao cliente.</>
                  : "Em preenchimento · ainda não assinado pelo cliente"}
              </p>
            )}
          </div>
          <BotaoLink href={`/atendimentos/${id}/checklist`}>
            {editor ? "Continuar check-list" : "Ver rascunho"}
          </BotaoLink>
        </Cartao>
      ) : (
        <Cartao>
          <CabecalhoPainel titulo="Check-list de entrada · enviar ao cliente" icone="assinatura" tom="marca" />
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
      )}
      {checklist && finalizado && (
        <Cartao>
          <CabecalhoPainel titulo="Resumo do check-list de entrada" icone="check" tom="verde" className="mb-3" />
          <ResumoChecklist dados={checklist} midia={midia} href={`/atendimentos/${id}?aba=historico#checklist-entrada`} />
        </Cartao>
      )}
    </>
  );

  const abaOrcamento = (
    <Cartao>
      <CabecalhoPainel titulo="Orçamentos" icone="dinheiro" tom="verde" contagem={orcamentos.length}
        acoes={editor && !encerrado && !temOrcamentoAberto ? <BotaoNovoOrcamento atendimentoId={id} rotulo={temAprovado ? "Orçamento complementar" : "Novo orçamento"} /> : undefined} />
      {editor && sugestoes.length > 0 && (
        <div className="mb-4">
          <ListaSugestoes atendimentoId={id} sugestoes={sugestoes} pessoas={pessoasTarefa} editor />
        </div>
      )}
      {orcamentos.length === 0 ? (
        <p className="text-sm text-slate-500">Nenhum orçamento ainda.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {orcamentos.map((o) => (
            <li key={o.id}>
              <Link href={`/atendimentos/${id}/orcamento/${o.id}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3 hover:text-marca-700">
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
  );

  const abaServico = (
    <Cartao>
      <CabecalhoPainel titulo="Ordem de serviço" icone="chave" tom="marca" contagem={tarefas.length}
        acoes={<>
          {tarefas.length > 0 && <BotaoLink href={`/os/${id}`} target="_blank" variante="secundario">Imprimir OS</BotaoLink>}
          {editor && !encerrado && <NovaTarefa atendimentoId={id} pessoas={pessoasTarefa} />}
        </>} />
      <ListaTarefas tarefas={tarefas} abertos={abertos} usuarioId={perfil.id} editor={editor} encerrado={encerrado} pessoas={pessoasTarefa} />
      {!encerrado && (
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4">
          {!temAprovado && (
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Diagnóstico</h3>
              {atendimento.relato_cliente && (
                <p className="mt-1 text-sm text-slate-700"><span className="font-medium">Sintoma relatado:</span> {atendimento.relato_cliente}</p>
              )}
              <p className="mt-1 text-xs text-slate-500">Registre cada achado com o grupo, o porquê e a foto. O balcão leva tudo para o orçamento.</p>
            </div>
          )}
          <ItensNaoAutorizados aguardando={decisoes.aguardando} recusados={decisoes.recusados} />
          <ListaSugestoes atendimentoId={id} sugestoes={sugestoes} pessoas={pessoasTarefa} editor={editor} />
          <div>
            <SugerirAdicional atendimentoId={id} oficinaId={atendimento.oficina_id} diagnostico={!temAprovado}
              servicos={(catalogo ?? []) as { id: string; nome: string; grupo: string | null; subgrupo: string | null }[]} />
          </div>
          <p className="text-xs text-slate-500">
            Serviço que não está aprovado vai para o orçamento: o cliente autoriza antes de executar.
          </p>
        </div>
      )}
    </Cartao>
  );

  const requisitos = [
    { rotulo: "Serviços concluídos", ok: tarefasAbertas === 0 || temExcecao("entrega_com_pendencia"), detalhe: tarefasAbertas > 0 ? (temExcecao("entrega_com_pendencia") ? "liberado com pendência" : `${tarefasAbertas} em aberto`) : undefined },
    { rotulo: "Revisão final (check-list de saída)", ok: saidaAssinada || !temAprovado || temExcecao("pronto_sem_revisao") || (!revisaoObrigatoria && ["pronto", "entregue"].includes(atendimento.status)), detalhe: saidaAssinada ? undefined : !temAprovado ? "não exigida (sem serviço aprovado)" : temExcecao("pronto_sem_revisao") ? "liberado sem revisão" : entregue ? "não registrada" : undefined },
    { rotulo: "Veículo entregue", ok: entregue },
    { rotulo: "Pagamento regularizado", ok: financeiroRegularizado(situacao), detalhe: NOMES_SITUACAO_FINANCEIRA[situacao] },
  ];

  const abaEntrega = (
    <Cartao>
      <CabecalhoPainel titulo="Revisão final, pagamento e entrega" icone="festa" tom="verde" />
      {!fase ? (
        <p className="text-sm text-slate-500">Esta parte é liberada quando o carro chega ao controle de qualidade ou fica pronto. Pagamentos antecipados também podem ser lançados aqui.</p>
      ) : null}
      <div className={`flex flex-col gap-5 ${fase ? "" : "mt-4"}`}>
        {fase && (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Revisão final · check-list de saída</h3>
            {!temAprovado && !saidaAssinada ? (
              <p className="text-sm text-slate-600">Não exigida: nenhum serviço foi aprovado pelo cliente. O carro é devolvido sem cobrança.</p>
            ) : saidaAssinada && midiaSaida ? (
              <p className="text-sm text-green-700">Assinado por {checklistSaida!.assinado_por} em {dataHora(checklistSaida!.finalizado_em!)} (detalhes na aba Histórico).</p>
            ) : encerrado ? (
              <p className="text-sm text-slate-500">Não realizado{temExcecao("pronto_sem_revisao") ? " (liberado pelo administrador)" : ""}.</p>
            ) : (
              <>
                <p className="text-sm text-slate-600">
                  {revisaoObrigatoria && atendimento.status !== "pronto"
                    ? temExcecao("pronto_sem_revisao")
                      ? "Liberado pelo administrador sem revisão final."
                      : "Obrigatória para marcar o carro como Pronto para retirada."
                    : "Recomendada antes de entregar o carro."}
                </p>
                <BotoesChecklistSaida atendimentoId={id} existe={Boolean(checklistSaida)} />
                {admin && revisaoObrigatoria && !temExcecao("pronto_sem_revisao") && atendimento.status !== "pronto" && (
                  <AutorizarExcecao
                    atendimentoId={id}
                    tipo="pronto_sem_revisao"
                    rotulo="Liberar sem revisão final (administrador)"
                    explicacao="O carro poderá ir para Pronto para retirada sem o check-list de saída. O motivo fica registrado na linha do tempo."
                  />
                )}
              </>
            )}
          </section>
        )}
        <section className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Pagamento</h3>
            <Etiqueta cor={COR_SITUACAO_FINANCEIRA[situacao]}>{NOMES_SITUACAO_FINANCEIRA[situacao]}</Etiqueta>
          </div>
          {atendimento.pix_informado_em && saldo > 0 && (
            <Alerta tipo="info">
              <strong>O cliente avisou que pagou por Pix</strong>
              {atendimento.pix_informado_valor ? ` ${Number(atendimento.pix_informado_valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}` : ""} em {dataHora(atendimento.pix_informado_em)}.
              Confira no extrato do banco e registre o pagamento abaixo (forma PIX).
            </Alerta>
          )}
          <Pagamentos atendimentoId={id} pagamentos={pagamentos} totalAprovado={totalAprovado} podeExcluir={permissoesDe(perfil).excluir && (admin || !entregue)} />
          {admin && (situacao === "em_aberto" || situacao === "parcial") && ["pronto", "entregue"].includes(atendimento.status) && (
            <AutorizarExcecao
              atendimentoId={id}
              tipo="credito_autorizado"
              rotulo="Autorizar crédito/faturamento do saldo (administrador)"
              explicacao={`O saldo de ${moeda(saldo)} fica registrado como crédito autorizado e a OS pode ser encerrada depois da entrega. O valor continua em "A receber" no Financeiro até ser pago.`}
            />
          )}
        </section>
        {atendimento.status === "pronto" && (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Entrega</h3>
            {tarefasAbertas > 0 && !temExcecao("entrega_com_pendencia") ? (
              <>
                <Alerta tipo="info">
                  {tarefasAbertas === 1 ? "Há 1 tarefa não concluída" : `Há ${tarefasAbertas} tarefas não concluídas`} na aba Serviço. Conclua ou exclua antes de entregar.
                </Alerta>
                {admin && (
                  <AutorizarExcecao
                    atendimentoId={id}
                    tipo="entrega_com_pendencia"
                    rotulo="Liberar a entrega com pendência (administrador)"
                    explicacao="O carro poderá ser entregue com tarefas em aberto. O motivo fica registrado na linha do tempo."
                  />
                )}
              </>
            ) : (
              <RegistrarEntrega
                atendimentoId={id}
                clienteNome={c?.nome ?? ""}
                saldo={saldo}
                tarefasAbertas={tarefasAbertas}
                autorizacao={autorizacao}
                whatsappLink={whatsappAutorizar}
              />
            )}
          </section>
        )}
        {entregue && (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Retirada</h3>
            {retirada?.retirado_tipo && (
              <p className="text-sm text-slate-700">
                {retirada.retirado_tipo === "representante"
                  ? <>Retirado por <strong>{retirada.retirado_nome}</strong> (representante, documento {mascarar(retirada.retirado_documento)}), autorizado pelo cliente pelo link.</>
                  : <>Retirado pelo cliente{retirada.retirado_nome ? <> (<strong>{retirada.retirado_nome}</strong>)</> : null}.</>}
              </p>
            )}
            {retirada?.confirmado_em ? (
              <p className="text-sm text-green-700">Recebimento confirmado por {retirada.confirmado_nome} pelo link em {dataHora(retirada.confirmado_em)}.</p>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Etiqueta cor="laranja">Aguardando o cliente confirmar o recebimento</Etiqueta>
                {editor && whatsappConfirmar && (
                  <a href={whatsappConfirmar} target="_blank" rel="noreferrer" className="font-medium text-marca-700 underline">Pedir confirmação pelo WhatsApp</a>
                )}
              </div>
            )}
          </section>
        )}
        {(fase || entregue) && atendimento.status !== "cancelado" && (
          <section>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Encerramento da OS</h3>
            <RequisitosEncerramento requisitos={requisitos} encerradoEm={atendimento.encerrado_em} />
          </section>
        )}
        {excecoes.length > 0 && (
          <section>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Exceções autorizadas</h3>
            <ul className="flex flex-col gap-2 text-sm">
              {excecoes.map((e) => (
                <li key={e.tipo} className="rounded-lg bg-amber-50 px-3 py-2">
                  <span className="font-medium">{NOMES_EXCECAO[e.tipo]}</span>
                  {e.valor != null && <span> · {moeda(Number(e.valor))}</span>}
                  <span className="text-slate-500"> · {dataHora(e.created_at)}</span>
                  <span className="block text-slate-700">{e.justificativa}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Cartao>
  );

  const abaHistorico = (
    <>
      <Cartao className="mb-6">
        <CabecalhoPainel titulo="Linha do tempo" icone="relogio" tom="grafite" />
        {!encerrado && <div className="mb-4"><NovoRegistro atendimentoId={id} oficinaId={atendimento.oficina_id} /></div>}
        <LinhaTempo eventos={eventos} usuarioId={perfil.id} editor={editor} />
      </Cartao>
      {checklistSaida?.finalizado_em && checklist && finalizado && (
        <ComparacaoChecklists className="mb-6" entrada={checklist} saida={checklistSaida} />
      )}
      {checklistSaida?.finalizado_em && midiaSaida && (
        <div className="mb-6">
          <CabecalhoPainel titulo="Check-list de saída" icone="check" tom="verde" className="mb-3" />
          <VisualizacaoChecklist dados={{ ...checklistSaida, responsavel: responsavelDe(checklistSaida) }} midia={midiaSaida} />
        </div>
      )}
      {checklist && finalizado && midia && (
        <div id="checklist-entrada" className="mb-6 scroll-mt-24">
          <CabecalhoPainel titulo="Check-list de entrada" icone="check" tom="marca" className="mb-3" />
          <VisualizacaoChecklist dados={{ ...checklist, responsavel: responsavelDe(checklist) }} midia={midia} />
        </div>
      )}
    </>
  );

  const abas: DefAba[] = [
    { id: "resumo", rotulo: "Resumo", conteudo: resumo },
    { id: "orcamento", rotulo: "Orçamento", contador: orcamentos.length, conteudo: abaOrcamento },
    { id: "servico", rotulo: "Serviço", contador: tarefas.length ? `${tarefas.filter((t) => t.status === "concluida").length}/${tarefas.length}` : undefined, conteudo: abaServico },
    ...(editor ? [{ id: "entrega" as const, rotulo: "Entrega", conteudo: abaEntrega }] : []),
    { id: "historico", rotulo: "Histórico", contador: eventos.length, conteudo: abaHistorico },
  ];

  return (
    <>
      <Link href="/atendimentos" className="alvo-toque mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">← Atendimentos</Link>
      <AtualizarTempoReal oficinaId={atendimento.oficina_id} tabelas={["atendimentos", "os_tarefas", "sugestoes_servico", "retiradas"]} />

      <header className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">Nº {atendimento.numero}</h1>
            {v && <Link href={`/veiculos/${v.id}`} className="alvo-toque hover:opacity-80"><Placa valor={formatarPlaca(v.placa)} /></Link>}
            <StatusEtiqueta status={atendimento.status} atrasado={emAtraso} />
            {entregue && (atendimento.encerrado_em
              ? <Etiqueta cor="verde">OS encerrada</Etiqueta>
              : editor && <Etiqueta cor="vermelho">Saldo em aberto</Etiqueta>)}
          </div>
          <p className="mt-1 truncate text-sm text-slate-600">
            {v && [v.marca, v.modelo, v.ano, v.cor].filter(Boolean).join(" · ")}
            {c && <> · <Link href={`/clientes/${c.id}`} className="font-medium text-slate-800 hover:underline">{c.nome}</Link></>}
            {c?.telefone && <span className="text-slate-500"> · {formatarTelefone(c.telefone)}</span>}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <MudarStatus atendimentoId={id} status={atendimento.status} editor={editor} menu />
          {c && <ContatoRapido telefone={c.telefone} nome={c.nome} />}
        </div>
      </header>

      {assinado && <div className="mb-4"><Alerta tipo="sucesso">{ehSaida ? "Check-list de saída assinado e salvo." : "Check-list assinado e salvo."}</Alerta></div>}

      <AbasAtendimento abas={abas} inicial={aba ?? (assinado ? "historico" : undefined)} passo={passo} />
    </>
  );
}
