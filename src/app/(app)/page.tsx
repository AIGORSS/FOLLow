import Link from "next/link";
import type { CSSProperties } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { permissoesDe } from "@/lib/permissoes";
import { atrasado } from "@/lib/os";
import { moeda } from "@/lib/orcamento";
import { STATUS_ENCERRADOS, type StatusAtendimento } from "@/lib/tipos";
import { formatarPlaca, linkWhatsApp } from "@/lib/validacao";
import { linkWhatsAppMensagem } from "@/lib/notificacoes";
import { carregarAvisos } from "@/lib/notificacoes-dados";
import { origemAtual } from "@/lib/origem";
import { diaCurto, hojeBrasilia, intervalo, serieDiaria } from "@/lib/relatorios";
import { diaDe, horaDe, limitesDoDia, naoChegou, precisaLembrete, somarDias, type StatusAgendamento } from "@/lib/agenda";
import { abaixoDoMinimo, itensPedido, type PecaEstoque } from "@/lib/estoque";
import { carregarPecasParaOs } from "@/lib/estoque-dados";
import { carregarPosVenda } from "@/lib/pos-venda-dados";
import { itensAtencao, STATUS_SERVICO, type CarroPainel } from "@/lib/painel";
import { CabecalhoPainel, Cartao, Indicador } from "@/components/ui";
import { Icone } from "@/components/icone";
import { semCaixaAlta } from "@/lib/texto";
import { AvisoPendente } from "@/components/os/avisos";
import { AtualizarTempoReal } from "@/components/os/tempo-real";
import { ColunasToque } from "@/components/colunas-toque";
import { PainelPatio, PrecisaAtencao, type Pendencia } from "./painel-interativo";
import { PrimeirosPassos } from "./painel-dono";
import { ResumoDoDono } from "./resumo-dono";
import { inicioDoMes, progressoMeta } from "@/lib/metas";
import { primeirosPassos } from "@/lib/primeiros-passos";

export const metadata: Metadata = { title: "Painel" };

type Linha = {
  id: string; numero: number; status: StatusAtendimento; previsao_entrega: string | null; mecanico_id: string | null;
  clientes: { nome: string; telefone: string | null } | null;
  veiculos: { placa: string; marca: string | null; modelo: string | null } | null;
};

const previsaoCurta = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

const diaDaSemana = (dia: string) =>
  new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" }).replace(".", "");

export default async function Painel() {
  const { supabase, perfil } = await exigirPerfil();
  // O mecânico começa pelas próprias OS.
  if (perfil.papel === "mecanico") redirect("/minhas");
  const editor = podeEditarCadastros(perfil.papel);
  const perm = permissoesDe(perfil);
  const agora = new Date().getTime();

  // Tudo o que não depende da lista de carros sai junto com ela (uma ida ao banco em vez de várias em fila).
  const hojeDia = hojeBrasilia(new Date(agora));
  const semana = intervalo("7d", hojeDia);
  const admin = perfil.papel === "admin";
  const oficinaP = editor ? Promise.resolve(supabase.from("oficinas").select("nome").maybeSingle()) : null;
  const origemP = editor ? origemAtual() : null;
  const [{ data: abertos }, independentes, posVenda, { data: contasHoje }, { data: indMes }, dono] = await Promise.all([
    supabase
      .from("atendimentos")
      .select("id, numero, status, previsao_entrega, mecanico_id, clientes(nome, telefone), veiculos(placa, marca, modelo)")
      .not("status", "in", `(${STATUS_ENCERRADOS.join(",")})`)
      .order("numero")
      .limit(500),
    oficinaP && origemP
      ? Promise.all([
          supabase.from("pagamentos").select("valor, recebido_em").gte("recebido_em", new Date(`${semana.inicio}T03:00:00Z`).toISOString()),
          supabase.from("clientes").select("*", { count: "exact", head: true }),
          supabase.from("veiculos").select("*", { count: "exact", head: true }),
          oficinaP,
          carregarAvisos(supabase, { limite: 10 }),
          origemP,
          supabase
            .from("agendamentos")
            .select("id, nome, placa, servico, inicio, status, telefone, lembrete_enviado_em, atendimento_id, veiculos(placa)")
            .gte("inicio", limitesDoDia(hojeDia).de)
            .lt("inicio", limitesDoDia(somarDias(hojeDia, 1)).ate)
            .order("inicio"),
          supabase.from("pecas").select("id, descricao, codigo, marca, custo, estoque_atual, estoque_minimo").eq("ativo", true).limit(2000),
          carregarPecasParaOs(supabase),
          supabase.from("agendamentos").select("id", { count: "exact", head: true })
            .eq("status", "solicitado").gte("inicio", new Date(agora).toISOString()),
        ])
      : null,
    oficinaP && origemP
      ? Promise.all([oficinaP, origemP]).then(([o, origem]) =>
          carregarPosVenda(supabase, { hoje: hojeDia, oficina: o.data?.nome ?? "oficina", origem: origem ?? "" }))
      : [],
    editor && perm.financeiro
      ? supabase.from("despesas").select("valor").is("pago_em", null).lte("vencimento", hojeDia).limit(500)
      : { data: null },
    // Cards de resumo: ticket do mês e entregas no prazo.
    editor && perm.indicadores
      ? supabase.rpc("indicadores", { p_inicio: inicioDoMes(hojeDia), p_fim: hojeDia })
      : { data: null },
    // Só o dono: meta do mês e roteiro de configuração.
    admin
      ? Promise.all([
          supabase.from("oficinas").select("telefone, endereco, logo, meta_faturamento_mensal").maybeSingle(),
          supabase.from("pagamentos").select("valor").gte("recebido_em", new Date(`${inicioDoMes(hojeDia)}T03:00:00Z`).toISOString()).limit(5000),
          supabase.from("servicos_catalogo").select("*", { count: "exact", head: true }).eq("ativo", true),
          supabase.from("perfis").select("*", { count: "exact", head: true }),
          supabase.from("convites").select("*", { count: "exact", head: true }),
          supabase.from("checklist_modelos").select("*", { count: "exact", head: true }),
          supabase.from("atendimentos").select("*", { count: "exact", head: true }),
          // Resumo de hoje (celular): o movimento do dia.
          supabase.from("atendimentos").select("*", { count: "exact", head: true }).gte("created_at", limitesDoDia(hojeDia).de),
          supabase.from("atendimentos").select("*", { count: "exact", head: true }).gte("entregue_em", limitesDoDia(hojeDia).de),
          supabase.from("orcamentos").select("total_aprovado").gte("respondido_em", limitesDoDia(hojeDia).de).gt("total_aprovado", 0).limit(500),
        ])
      : null,
  ]);
  const linhas = (abertos ?? []) as unknown as Linha[];
  const carros = linhas.map((l) => ({
    id: l.id,
    numero: l.numero,
    status: l.status,
    placa: l.veiculos ? formatarPlaca(l.veiculos.placa) : "—",
    marca: l.veiculos?.marca ?? null,
    veiculo: semCaixaAlta([l.veiculos?.marca, l.veiculos?.modelo].filter(Boolean).join(" ")),
    cliente: semCaixaAlta(l.clientes?.nome ?? ""),
    previsao: l.previsao_entrega ? previsaoCurta(l.previsao_entrega) : null,
    atrasado: atrasado(l.previsao_entrega, l.status, agora),
    previsaoIso: l.previsao_entrega,
    mecanicoId: l.mecanico_id,
    telefone: l.clientes?.telefone ?? null,
  }));
  const conta = (f: (c: CarroPainel) => boolean) => carros.filter(f).length;

  // Segunda ida ao banco: o que depende da lista de carros do pátio.
  const ids = carros.map((c) => c.id);
  const prontos = carros.filter((c) => c.status === "pronto").map((c) => c.id);
  const [orcamentos, pecas, eventosPronto, { data: listaSugestoes }, { data: listaCkSemConfirmacao }] = editor && ids.length
    ? await Promise.all([
        supabase.from("orcamentos").select("atendimento_id, enviado_em, token_publico").eq("status", "enviado").in("atendimento_id", ids),
        supabase.from("os_tarefas").select("id, atendimento_id, descricao").eq("tipo", "peca").eq("status", "pendente").in("atendimento_id", ids).order("posicao"),
        prontos.length
          ? supabase.from("eventos_atendimento").select("atendimento_id, created_at").eq("tipo", "status").eq("status", "pronto").in("atendimento_id", prontos).order("created_at", { ascending: false })
          : { data: [] },
        // Serviços adicionais que a equipe sugeriu e o balcão ainda não orçou.
        supabase.from("sugestoes_servico").select("atendimento_id").eq("situacao", "pendente").in("atendimento_id", ids),
        // D-06: check-list enviado ao cliente há mais de 1 dia e ainda sem confirmação (só alerta).
        supabase.from("checklists").select("atendimento_id").eq("tipo", "entrada").is("finalizado_em", null)
          .lt("enviado_assinatura_em", new Date(agora - 86_400_000).toISOString()).in("atendimento_id", ids),
      ])
    : [null, null, null, { data: [] }, { data: [] }];
  const [pagamentos, clientes, veiculos, oficina, avisos, origem, agenda, estoque, pecasOs, pedidosOnline] = independentes ?? [];

  const prontoDesde = new Map<string, string>();
  for (const e of (eventosPronto?.data ?? []) as { atendimento_id: string; created_at: string }[]) {
    if (!prontoDesde.has(e.atendimento_id)) prontoDesde.set(e.atendimento_id, e.created_at);
  }
  const atencao = editor
    ? itensAtencao({
        carros,
        orcamentosEnviados: ((orcamentos?.data ?? []) as { atendimento_id: string; enviado_em: string | null; token_publico: string }[])
          .filter((o) => o.enviado_em)
          .map((o) => ({ atendimentoId: o.atendimento_id, enviadoEm: o.enviado_em!, token: o.token_publico })),
        pecasPendentes: ((pecas?.data ?? []) as { id: string; atendimento_id: string; descricao: string }[])
          .map((p) => ({ id: p.id, atendimentoId: p.atendimento_id, descricao: p.descricao })),
        prontoDesde,
        linkWhats: (tel, texto) => { const b = linkWhatsApp(tel); return b ? linkWhatsAppMensagem(b, texto) : null; },
        origem: origem ?? "",
        oficina: oficina?.data?.nome ?? "",
        agora,
      })
    : [];

  const porDia = new Map<string, number>();
  for (const p of (pagamentos?.data ?? []) as { valor: number; recebido_em: string }[]) {
    const dia = hojeBrasilia(new Date(p.recebido_em));
    porDia.set(dia, (porDia.get(dia) ?? 0) + Number(p.valor));
  }
  const serie = serieDiaria(semana.inicio, semana.fim, [...porDia].map(([dia, valor]) => ({ dia, valor })));
  const totalSemana = serie.reduce((s, d) => s + d.valor, 0);

  type LinhaAgenda = {
    id: string; nome: string; placa: string | null; servico: string; inicio: string; status: StatusAgendamento;
    telefone: string | null; lembrete_enviado_em: string | null; atendimento_id: string | null; veiculos: { placa: string } | null;
  };
  const agendaLinhas = ((agenda?.data ?? []) as unknown as LinhaAgenda[]);
  const agendaHoje = agendaLinhas.filter((a) => diaDe(a.inicio) === hojeDia && a.status !== "cancelado" && a.status !== "solicitado");
  const lembretesAmanha = agendaLinhas.filter((a) => precisaLembrete(a, new Date(agora))).length;
  const atrasadosAgenda = agendaHoje.filter((a) => naoChegou(a, new Date(agora)));

  const contarPv = (t: string) => posVenda.filter((c) => c.tipo === t).length;
  const resumoPv = [
    [contarPv("pesquisa"), "avaliação a pedir", "avaliações a pedir"],
    [contarPv("revisao"), "revisão a lembrar", "revisões a lembrar"],
    [contarPv("pendencia"), "serviço a lembrar", "serviços a lembrar"],
    [contarPv("garantia"), "garantia vencendo", "garantias vencendo"],
  ].filter(([n]) => Number(n) > 0).map(([n, um, varios]) => `${n} ${n === 1 ? um : varios}`);
  const contasVencendo = (contasHoje ?? []).length;
  const valorContas = (contasHoje ?? []).reduce((s, d) => s + Number(d.valor), 0);
  const repor = itensPedido((estoque?.data ?? []) as PecaEstoque[], pecasOs ?? []);
  const pecasRepor = repor.length;
  const faltamParaOs = repor.filter((i) => i.paraOs > Math.max(0, i.saldo)).length;

  const mes = indMes as { ticket_medio: number | null; entregues: number; com_previsao: number; no_prazo: number } | null;
  const parados = ((orcamentos?.data ?? []) as { atendimento_id: string; enviado_em: string | null }[])
    .filter((o) => o.enviado_em && agora - new Date(o.enviado_em).getTime() > 2 * 86_400_000);
  const pecasBaixas = ((estoque?.data ?? []) as PecaEstoque[]).filter(abaixoDoMinimo).length;

  const dadosOficina = dono?.[0].data as { telefone: string | null; endereco: string | null; logo: string | null; meta_faturamento_mensal: number | null } | null;
  const meta = dadosOficina?.meta_faturamento_mensal ? Number(dadosOficina.meta_faturamento_mensal) : null;
  const recebidoMes = ((dono?.[1].data ?? []) as { valor: number }[]).reduce((s, p) => s + Number(p.valor), 0);
  const progresso = meta ? progressoMeta(recebidoMes, meta, hojeDia) : null;
  const colunaDinheiro = !!(progresso && meta) || perm.financeiro;
  const passos = dono
    ? primeirosPassos({
        temContato: !!(dadosOficina?.telefone && dadosOficina?.endereco),
        temLogo: !!dadosOficina?.logo,
        servicos: dono[2].count ?? 0,
        pessoas: dono[3].count ?? 0,
        convites: dono[4].count ?? 0,
        modelos: dono[5].count ?? 0,
        atendimentos: dono[6].count ?? 0,
        temMeta: !!meta,
      })
    : null;

  const atrasados = conta((c) => c.atrasado);
  const numeros = [
    { rotulo: "No pátio", valor: carros.length, filtro: { tipo: "todos" as const } },
    { rotulo: "Aguardando aprovação", valor: conta((c) => c.status === "aguardando_aprovacao"), filtro: { tipo: "aguardando" as const } },
    { rotulo: "Em serviço", valor: conta((c) => STATUS_SERVICO.includes(c.status)), filtro: { tipo: "servico" as const } },
    { rotulo: "Prontos p/ retirada", valor: conta((c) => c.status === "pronto"), filtro: { tipo: "prontos" as const } },
    { rotulo: "Atrasados", valor: atrasados, filtro: { tipo: "atrasados" as const }, alerta: atrasados > 0 },
    { rotulo: "Clientes · veículos", valor: `${clientes?.count ?? 0} · ${veiculos?.count ?? 0}`, href: "/clientes" },
  ];
  // Sem os dados internos (telefone, ids de mecânico) no navegador.
  const carrosTela: CarroPainel[] = carros.map(({ id, numero, status, placa, veiculo, cliente, previsao, atrasado }) =>
    ({ id, numero, status, placa, veiculo, cliente, previsao, atrasado }));

  const ckSemConfirmacao = ((listaCkSemConfirmacao ?? []) as { atendimento_id: string }[]).map((x) => x.atendimento_id);
  const carrosSugestao = [...new Set(((listaSugestoes ?? []) as { atendimento_id: string }[]).map((x) => x.atendimento_id))];

  // Pendências da oficina que entram no topo do bloco "Agora".
  const pendencias: Pendencia[] = [];
  if (carrosSugestao.length > 0) pendencias.push({
    chave: "sugestoes", icone: "alerta", tom: "ambar", acao: "Orçar",
    href: `/atendimentos/${carrosSugestao[0]}?aba=orcamento`,
    texto: `${listaSugestoes!.length} ${listaSugestoes!.length === 1 ? "serviço adicional sugerido" : "serviços adicionais sugeridos"} pela equipe aguardando orçamento`
      + (carrosSugestao.length > 1 ? ` (${carrosSugestao.length} carros)` : ""),
  });
  if (ckSemConfirmacao.length > 0) pendencias.push({
    chave: "checklist", icone: "alerta", tom: "ambar", acao: "Ver",
    href: `/atendimentos/${ckSemConfirmacao[0]}`,
    texto: `${ckSemConfirmacao.length} ${ckSemConfirmacao.length === 1 ? "check-list de entrada aguarda" : "check-lists de entrada aguardam"} a confirmação do cliente há mais de 1 dia`,
  });
  if (contasVencendo > 0) pendencias.push({
    chave: "contas", icone: "dinheiro", tom: "vermelho", href: "/financeiro#pagar", acao: "Pagar",
    texto: `${contasVencendo} ${contasVencendo === 1 ? "conta vencida ou vencendo hoje" : "contas vencidas ou vencendo hoje"} · ${moeda(valorContas)}`,
  });
  if (pecasRepor > 0) pendencias.push({
    chave: "estoque", icone: "caixa", tom: faltamParaOs > 0 ? "vermelho" : "ambar", href: "/estoque/pedido", acao: "Pedir",
    texto: `${pecasRepor} ${pecasRepor === 1 ? "peça para pedir ao fornecedor" : "peças para pedir ao fornecedor"}`
      + (faltamParaOs > 0 ? ` · ${faltamParaOs} ${faltamParaOs === 1 ? "falta" : "faltam"} para OS em aberto` : ""),
  });
  const nPedidos = pedidosOnline?.count ?? 0;
  if (nPedidos > 0) pendencias.push({
    chave: "pedidos-online", icone: "calendario", tom: "ambar", href: "/agenda", acao: "Responder",
    texto: `${nPedidos} ${nPedidos === 1 ? "pedido de horário feito pela internet aguarda" : "pedidos de horário feitos pela internet aguardam"} a sua resposta`,
  });
  if (atrasadosAgenda.length > 0) pendencias.push({
    chave: "faltas", icone: "calendario", tom: "ambar", href: `/agenda?dia=${hojeDia}`, acao: "Ligar",
    texto: `${atrasadosAgenda.length} ${atrasadosAgenda.length === 1 ? "cliente não apareceu" : "clientes não apareceram"} no horário de hoje (${atrasadosAgenda.map((a) => horaDe(a.inicio)).join(", ")}) · ligue ou reagende`,
  });
  if (lembretesAmanha > 0) pendencias.push({
    chave: "lembretes", icone: "celular", tom: "verde", href: `/agenda?dia=${somarDias(hojeDia, 1)}`, acao: "Lembrar",
    texto: `${lembretesAmanha} ${lembretesAmanha === 1 ? "cliente para lembrar" : "clientes para lembrar"} do horário de amanhã`,
  });
  if (resumoPv.length > 0) pendencias.push({
    chave: "posvenda", icone: "posvenda", tom: "verde", href: "/pos-venda", acao: "Abrir", texto: `Pós-venda: ${resumoPv.join(" · ")}`,
  });

  const aprovadosHoje = ((dono?.[9].data ?? []) as { total_aprovado: number }[]);
  const resumoDono = dono ? {
    oficina: oficina?.data?.nome ?? "Oficina",
    dia: hojeDia,
    recebidoHoje: serie.at(-1)?.valor ?? 0,
    recebidoOntem: serie.at(-2)?.valor ?? 0,
    recebidoMes,
    meta,
    entraram: dono[7].count ?? 0,
    aprovados: { quantidade: aprovadosHoje.length, valor: aprovadosHoje.reduce((s, o) => s + Number(o.total_aprovado), 0) },
    entregues: dono[8].count ?? 0,
    patio: { total: carros.length, atrasados, prontos: conta((c) => c.status === "pronto") },
    pendencias: atencao.length + pendencias.length,
  } : null;

  return (
    <>
      <AtualizarTempoReal
        oficinaId={perfil.oficina_id}
        tabelas={editor ? ["atendimentos", "os_tarefas", "orcamentos", "sugestoes_servico", "notificacoes", "pagamentos", "agendamentos", "estoque_movimentos", "despesas"] : ["atendimentos", "os_tarefas"]}
      />

      {resumoDono && <ResumoDoDono r={resumoDono} />}

      <PainelPatio
        carros={carrosTela}
        numeros={numeros}
        titulo={`Olá, ${perfil.nome.split(" ")[0]}`}
        data={new Date(agora).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" }).replace(/^./, (l) => l.toUpperCase())}
      />

      {passos && <PrimeirosPassos passos={passos} />}

      {editor && (
        <div className={`mb-6 grid grid-cols-2 gap-3 sm:gap-4 ${perm.indicadores ? "xl:grid-cols-4" : ""}`}>
          {perm.indicadores && <>
          <Indicador rotulo="Ticket médio do mês" icone="dinheiro" tom="violeta" href="/relatorios?periodo=mes"
            valor={mes?.ticket_medio ? moeda(Number(mes.ticket_medio)) : "—"}
            dica={`${mes?.entregues ?? 0} ${mes?.entregues === 1 ? "veículo entregue" : "veículos entregues"}`} />
          <Indicador rotulo="Entregues no prazo" icone="relogio" tom="verde" href="/relatorios?periodo=mes"
            valor={mes?.com_previsao ? `${Math.round((mes.no_prazo / mes.com_previsao) * 100)}%` : "—"}
            dica={mes?.com_previsao ? `${mes.no_prazo} de ${mes.com_previsao} com previsão, neste mês` : "Nenhuma entrega com previsão neste mês"} />
          </>}
          <Indicador rotulo="Orçamentos parados" icone="nota" tom="ambar" destaque={parados.length > 0}
            href={parados.length === 1 ? `/atendimentos/${parados[0].atendimento_id}?aba=orcamento` : "/atendimentos"}
            valor={parados.length} dica="sem resposta há mais de 2 dias" />
          <Indicador rotulo="Peças abaixo do mínimo" icone="peca" tom="vermelho" destaque={pecasBaixas > 0}
            href="/estoque?f=baixo" valor={pecasBaixas} dica={pecasBaixas ? "toque para ver e pedir" : "estoque em dia"} />
        </div>
      )}

      {editor && (
        // 1º o que pede ação agora; depois números; por último o dinheiro do período.
        // Em monitor largo (2xl) as três partes ficam lado a lado, sem rolar para ver o dinheiro.
        <div className={`grid items-start gap-6 lg:grid-cols-[3fr_2fr] ${colunaDinheiro ? "2xl:grid-cols-[5fr_4fr_4fr]" : "2xl:grid-cols-[5fr_4fr]"}`}>
          <PrecisaAtencao id="agora" itens={atencao} pendencias={pendencias} />
          <div className="flex flex-col gap-6">
            <Cartao>
              <CabecalhoPainel titulo="Agenda de hoje" icone="calendario" tom="marca" contagem={agendaHoje.length} acao={{ href: "/agenda", rotulo: "Abrir agenda" }} />
              {agendaHoje.length === 0 ? (
                <div className="flex flex-col items-start gap-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-500">
                  Nenhum horário marcado para hoje.
                  <Link href="/agenda/novo" className="alvo-toque font-semibold text-marca-700 hover:underline">+ Marcar horário</Link>
                </div>
              ) : (
                <ul className="flex flex-col gap-1">
                  {agendaHoje.map((a) => {
                    const placa = a.veiculos?.placa ?? a.placa;
                    return (
                      <li key={a.id} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-slate-50">
                        <span className="w-14 shrink-0 self-start rounded-lg bg-marca-50 py-1 text-center text-sm font-bold tabular-nums text-marca-700">{horaDe(a.inicio)}</span>
                        <span className="min-w-0 flex-1 text-sm">
                          <span className="block truncate font-medium">
                            {semCaixaAlta(a.nome)}
                            {placa && <span className="ml-1.5 font-mono text-xs font-normal text-slate-500">{formatarPlaca(placa)}</span>}
                          </span>
                          {a.servico && <span className="line-clamp-2 text-slate-500">{a.servico}</span>}
                        </span>
                        {a.atendimento_id ? (
                          <Link href={`/atendimentos/${a.atendimento_id}`} className="shrink-0 text-sm font-semibold text-green-700">Chegou ✓</Link>
                        ) : a.status === "faltou" ? (
                          <span className="shrink-0 text-sm font-semibold text-red-700">Faltou</span>
                        ) : (
                          <Link href={`/atendimentos/novo?agendamento=${a.id}`} className="botao-3d botao-3d-claro inline-flex min-h-9 shrink-0 items-center rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold hover:border-marca-500 hover:text-marca-700">
                            Chegou
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Cartao>

            {avisos && avisos.length > 0 && (
              <Cartao>
                <CabecalhoPainel titulo="Avisar clientes" icone="conversa" tom="verde" contagem={avisos.length} descricao="Mudou a etapa do carro: mande a mensagem pronta." className="mb-2" />
                <ul className="divide-y divide-slate-100">
                  {avisos.map((a) => <AvisoPendente key={a.id} aviso={a} compacto />)}
                </ul>
              </Cartao>
            )}
          </div>

        {colunaDinheiro && (
        <div className="grid items-start gap-6 lg:col-span-2 lg:grid-cols-2 2xl:col-span-1 2xl:grid-cols-1">
          {progresso && meta && (
            <Cartao>
              <CabecalhoPainel titulo="Meta do mês" icone="alvo" tom={progresso.batida || progresso.noRitmo ? "verde" : "ambar"}
                descricao={progresso.batida ? "Meta batida" : progresso.noRitmo ? "No ritmo para bater a meta" : "Abaixo do ritmo"}
                acao={{ href: "/ajustes/oficina", rotulo: "Alterar meta", discreta: true }} />
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                <p className="text-3xl font-bold tracking-tight tabular-nums">{moeda(recebidoMes)}</p>
                <p className="pb-1 text-sm text-slate-500">de <span className="font-semibold text-slate-700">{moeda(meta)}</span></p>
              </div>
              <div className="relative mt-3 mb-1">
                <div className="h-3 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.min(progresso.pct, 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Meta do mês">
                  <div className="barra-progresso h-full rounded-full"
                    style={{ width: `${Math.max(Math.min(progresso.pct, 100), 2)}%`, ...(progresso.batida || progresso.noRitmo ? { "--barra-de": "#4ade80", "--barra-ate": "#16a34a" } : { "--barra-de": "#fbbf24", "--barra-ate": "#ea580c" }) } as CSSProperties} />
                </div>
                {!progresso.batida && (
                  <span aria-hidden title="Onde deveria estar hoje" className="absolute -top-1 h-5 w-0.5 rounded-full bg-slate-400" style={{ left: `${progresso.ritmoPct}%` }} />
                )}
              </div>
              <p className="mb-4 text-xs text-slate-500">{progresso.batida ? "" : `O traço marca onde a barra deveria estar hoje (${progresso.ritmoPct}% do mês).`}</p>
              {progresso.batida ? (
                <p className="flex items-center gap-2 rounded-xl bg-green-50 px-3 py-2 text-sm font-medium text-green-800">
                  <Icone nome="festa" className="h-4 w-4" />Meta batida: {progresso.pct}% do objetivo.
                </p>
              ) : (
                <dl className="grid grid-cols-3 gap-2 text-center">
                  {[
                    ["Atingido", `${progresso.pct}%`],
                    ["Falta", moeda(progresso.falta)],
                    [`Por dia (${progresso.diasRestantes} ${progresso.diasRestantes === 1 ? "dia" : "dias"})`, moeda(progresso.porDia)],
                  ].map(([r, v]) => (
                    <div key={r} className="rounded-xl bg-slate-50 px-2 py-2">
                      <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{r}</dt>
                      <dd className="mt-0.5 text-sm font-bold tabular-nums">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </Cartao>
          )}

          {perm.financeiro && (
          <Cartao>
            <CabecalhoPainel titulo="Recebido nos últimos 7 dias" icone="grafico" tom="violeta"
              acao={perm.indicadores ? { href: "/relatorios", rotulo: "Indicadores" } : { href: "/financeiro", rotulo: "Financeiro" }} />
            <p className="mb-3 text-3xl font-bold tracking-tight tabular-nums">{moeda(totalSemana)}</p>
            <ColunasToque
              titulo="Recebido por dia nos últimos 7 dias"
              dados={serie}
              rotulos={serie.map((d) => `${diaDaSemana(d.dia)} ${diaCurto(d.dia)}`)}
              valores={serie.map((d) => moeda(d.valor))}
              curtos={serie.map((d) => valorCurto(d.valor))}
              vazio="Nenhum recebimento nos últimos 7 dias."
            />
          </Cartao>
          )}
        </div>
        )}
        </div>
      )}
    </>
  );
}

/** "R$ 1.450,00" → "1,4 mil"; usado em cima das colunas do gráfico. */
function valorCurto(v: number) {
  if (v <= 0) return "";
  if (v >= 1000) return `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return Math.round(v).toLocaleString("pt-BR");
}
