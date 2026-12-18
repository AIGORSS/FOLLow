import Link from "next/link";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import {
  conflitos, diaDe, diaPorExtenso, limitesDoDia, mensagemAgendamento, mensagemRecusa, nomeDia, precisaLembrete, semanaDe, somarDias,
  SELECAO_AGENDAMENTO, STATUS_ATIVOS, type Agendamento,
} from "@/lib/agenda";
import { hojeBrasilia } from "@/lib/relatorios";
import { linkWhatsApp } from "@/lib/validacao";
import { linkWhatsAppMensagem } from "@/lib/notificacoes";
import { origemAtual } from "@/lib/origem";
import { Alerta, BotaoLink, Cabecalho, CabecalhoPainel, Vazio } from "@/components/ui";
import { Icone } from "@/components/icone";
import { AtualizarTempoReal } from "@/components/os/tempo-real";
import { CartaoAgendamento } from "./cartao";
import { CopiarLink } from "@/components/copiar-link";

export const metadata: Metadata = { title: "Agenda" };

type Linha = Agendamento & { veiculos: { placa: string; marca: string | null; modelo: string | null } | null };

export default async function Agenda({ searchParams }: { searchParams: Promise<{ dia?: string; criado?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  const editor = podeEditarCadastros(perfil.papel);
  const params = await searchParams;
  const hoje = hojeBrasilia();
  const dia = params.dia && /^\d{4}-\d{2}-\d{2}$/.test(params.dia) ? params.dia : hoje;
  const semana = semanaDe(dia);

  const [{ data }, { data: equipe }, { data: oficina }, origem, { data: pedidosData }] = await Promise.all([
    supabase
      .from("agendamentos")
      .select(SELECAO_AGENDAMENTO)
      .gte("inicio", limitesDoDia(semana[0]).de)
      .lt("inicio", limitesDoDia(semana[6]).ate)
      .order("inicio")
      .limit(1000),
    supabase.from("perfis").select("id, nome").eq("ativo", true),
    supabase.from("oficinas").select("nome, agenda_online, agenda_link").maybeSingle(),
    origemAtual(),
    supabase
      .from("agendamentos")
      .select(SELECAO_AGENDAMENTO)
      .eq("status", "solicitado")
      .gte("inicio", limitesDoDia(hoje).de)
      .order("inicio")
      .limit(200),
  ]);
  const todos = (data ?? []) as unknown as Linha[];
  const nomes = new Map((equipe ?? []).map((p) => [p.id as string, p.nome as string]));
  const doDia = todos.filter((a) => diaDe(a.inicio) === dia && a.status !== "solicitado");
  const pedidos = (pedidosData ?? []) as unknown as Linha[];
  const linkAgenda = oficina?.agenda_online && oficina.agenda_link ? `${origem}/agendar/${oficina.agenda_link}` : null;
  const emConflito = conflitos(doDia);
  const agora = new Date();
  const contagem = (d: string) => todos.filter((a) => diaDe(a.inicio) === d && (STATUS_ATIVOS.includes(a.status) || a.status === "solicitado")).length;

  const cartao = (a: Linha, mostrarDia = false) => {
    const placa = a.veiculos?.placa ?? a.placa;
    const veiculo = a.veiculos ? [a.veiculos.marca, a.veiculos.modelo].filter(Boolean).join(" ") : a.veiculo_descricao;
    const whats = linkWhatsApp(a.telefone);
    const link = `${origem}/ag/${a.token_publico}`;
    const lembrete = precisaLembrete(a, agora);
    const online = a.origem === "online";
    const msg = (tipo: "confirmacao" | "lembrete") =>
      whats
        ? linkWhatsAppMensagem(whats, mensagemAgendamento({ ...a, placa }, oficina?.nome ?? "oficina", link,
          tipo === "confirmacao" && online && a.status === "confirmado" ? "aceito" : tipo))
        : null;
    const whatsRecusa = whats && online && a.status === "cancelado" && !a.confirmado_pelo_cliente
      ? linkWhatsAppMensagem(whats, mensagemRecusa(a, oficina?.nome ?? "oficina", a.motivo_recusa, linkAgenda))
      : null;
    return {
      id: a.id, nome: a.nome, telefone: a.telefone, placa, veiculo, servico: a.servico, observacoes: a.observacoes,
      inicio: a.inicio, duracao: a.duracao_min, status: a.status, atendimentoId: a.atendimento_id,
      mecanico: a.mecanico_id ? nomes.get(a.mecanico_id) ?? null : null,
      confirmadoPeloCliente: a.confirmado_pelo_cliente, lembreteEnviado: Boolean(a.lembrete_enviado_em),
      conflito: emConflito.has(a.id), precisaLembrete: lembrete,
      whatsConfirmacao: msg("confirmacao"), whatsLembrete: msg("lembrete"),
      online, motivoRecusa: a.motivo_recusa, whatsRecusa, mostrarDia,
    };
  };
  const cartoes = doDia.map((a) => cartao(a));
  const cartoesPedidos = pedidos.map((a) => cartao(a, true));

  return (
    <>
      <Cabecalho
        titulo="Agenda"
        descricao="Horários marcados. Confirme pelo WhatsApp e, quando o carro chegar, abra o atendimento com um toque."
        acoes={editor ? (
          <>
            {linkAgenda && <CopiarLink link={linkAgenda} rotulo="Link da agenda online" titulo={`Agende seu horário · ${oficina?.nome ?? ""}`} />}
            <BotaoLink href={`/agenda/novo?dia=${dia}`}>Novo agendamento</BotaoLink>
          </>
        ) : undefined}
      />
      <AtualizarTempoReal oficinaId={perfil.oficina_id} tabelas={["agendamentos"]} />
      {params.criado && <div className="mb-4"><Alerta tipo="sucesso">Agendamento criado. Envie a confirmação pelo WhatsApp.</Alerta></div>}

      {cartoesPedidos.length > 0 && (
        <section aria-label="Pedidos da agenda online" className="painel mb-6 border-amber-200 bg-amber-50/60 p-4 sm:p-5">
          <CabecalhoPainel titulo={cartoesPedidos.length === 1 ? "1 pedido de horário aguardando resposta" : `${cartoesPedidos.length} pedidos de horário aguardando resposta`}
            icone="calendario" tom="ambar" descricao="Feitos pelos clientes na agenda online. Aceite ou recuse e avise pelo WhatsApp." />
          <ul className="flex flex-col gap-3">
            {cartoesPedidos.map((c) => <li key={c.id}><CartaoAgendamento ag={c} editor={editor} /></li>)}
          </ul>
        </section>
      )}

      <nav aria-label="Dias da semana" className="painel mb-6 p-3 sm:p-4">
        <div className="mb-3 flex items-center justify-between gap-2 text-sm">
          <Link href={`/agenda?dia=${somarDias(semana[0], -7)}`} className="inline-flex min-h-9 items-center gap-1 rounded-full px-3 font-medium text-slate-600 hover:bg-slate-100">
            <Icone nome="seta" className="h-4 w-4 rotate-180" /><span>Semana anterior</span>
          </Link>
          {dia !== hoje && <Link href="/agenda" className="inline-flex min-h-9 items-center rounded-full bg-marca-50 px-4 font-semibold text-marca-700 hover:bg-marca-100">Hoje</Link>}
          <Link href={`/agenda?dia=${somarDias(semana[0], 7)}`} className="inline-flex min-h-9 items-center gap-1 rounded-full px-3 font-medium text-slate-600 hover:bg-slate-100">
            <span>Próxima</span><Icone nome="seta" className="h-4 w-4" />
          </Link>
        </div>
        <ol className="grid grid-cols-7 gap-1 sm:gap-2">
          {semana.map((d) => {
            const n = contagem(d);
            const sel = d === dia;
            return (
              <li key={d}>
                <Link
                  href={`/agenda?dia=${d}`}
                  aria-current={sel ? "date" : undefined}
                  className={`relative flex flex-col items-center rounded-xl px-1 py-2.5 text-center transition-all ${
                    sel ? "chip-marca text-white shadow-lg shadow-marca-600/30" : "hover:bg-slate-100"
                  }`}
                >
                  <span className={`text-[11px] font-semibold uppercase tracking-wide ${sel ? "text-white/85" : "text-slate-500"}`}>{nomeDia(d)}</span>
                  <span className={`text-xl font-bold leading-tight tabular-nums ${d === hoje && !sel ? "text-marca-700" : ""}`}>{d.slice(8)}</span>
                  {n > 0 ? (
                    <span className={`mt-0.5 rounded-full px-1.5 text-[11px] font-semibold ${sel ? "bg-white/20" : "bg-marca-50 text-marca-700"}`}>
                      {n}<span className="hidden sm:inline"> {n === 1 ? "carro" : "carros"}</span>
                    </span>
                  ) : (
                    <span className={`mt-0.5 text-[11px] ${sel ? "text-white/75" : "text-slate-400"}`}>livre</span>
                  )}
                  {d === hoje && !sel && <span aria-hidden className="absolute bottom-1 h-1 w-1 rounded-full bg-marca-600" />}
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>

      <CabecalhoPainel
        titulo={`${diaPorExtenso(dia, hoje).replace(/^./, (c) => c.toUpperCase())}${dia === hoje || dia === somarDias(hoje, 1) ? ` · ${nomeDia(dia, { day: "2-digit", month: "2-digit" })}` : ""}`}
        icone="relogio" tom={dia === hoje ? "marca" : "grafite"} contagem={cartoes.length}
        descricao={cartoes.length ? "Em ordem de horário" : undefined}
        acao={editor && cartoes.length > 0 ? { href: `/agenda/novo?dia=${dia}`, rotulo: "Marcar horário" } : undefined}
      />
      {cartoes.length === 0 ? (
        <Vazio icone="calendario" titulo="Nenhum horário marcado neste dia.">
          {editor && <Link href={`/agenda/novo?dia=${dia}`} className="alvo-toque font-semibold text-marca-700 underline">Marcar um horário</Link>}
        </Vazio>
      ) : (
        <ul className="flex flex-col gap-3">
          {cartoes.map((c) => <li key={c.id}><CartaoAgendamento ag={c} editor={editor} /></li>)}
        </ul>
      )}
    </>
  );
}
