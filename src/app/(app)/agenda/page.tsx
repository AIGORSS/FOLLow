import Link from "next/link";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import {
  conflitos, diaDe, diaPorExtenso, limitesDoDia, mensagemAgendamento, nomeDia, precisaLembrete, semanaDe, somarDias,
  SELECAO_AGENDAMENTO, STATUS_ATIVOS, type Agendamento,
} from "@/lib/agenda";
import { hojeBrasilia } from "@/lib/relatorios";
import { linkWhatsApp } from "@/lib/validacao";
import { linkWhatsAppMensagem } from "@/lib/notificacoes";
import { origemAtual } from "@/lib/origem";
import { Alerta, BotaoLink, Cabecalho, Vazio } from "@/components/ui";
import { AtualizarTempoReal } from "@/components/os/tempo-real";
import { CartaoAgendamento } from "./cartao";

export const metadata: Metadata = { title: "Agenda" };

type Linha = Agendamento & { veiculos: { placa: string; marca: string | null; modelo: string | null } | null };

export default async function Agenda({ searchParams }: { searchParams: Promise<{ dia?: string; criado?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  const editor = podeEditarCadastros(perfil.papel);
  const params = await searchParams;
  const hoje = hojeBrasilia();
  const dia = params.dia && /^\d{4}-\d{2}-\d{2}$/.test(params.dia) ? params.dia : hoje;
  const semana = semanaDe(dia);

  const [{ data }, { data: equipe }, { data: oficina }, origem] = await Promise.all([
    supabase
      .from("agendamentos")
      .select(SELECAO_AGENDAMENTO)
      .gte("inicio", limitesDoDia(semana[0]).de)
      .lt("inicio", limitesDoDia(semana[6]).ate)
      .order("inicio")
      .limit(1000),
    supabase.from("perfis").select("id, nome").eq("ativo", true),
    supabase.from("oficinas").select("nome").maybeSingle(),
    origemAtual(),
  ]);
  const todos = (data ?? []) as unknown as Linha[];
  const nomes = new Map((equipe ?? []).map((p) => [p.id as string, p.nome as string]));
  const doDia = todos.filter((a) => diaDe(a.inicio) === dia);
  const emConflito = conflitos(doDia);
  const agora = new Date();
  const contagem = (d: string) => todos.filter((a) => diaDe(a.inicio) === d && STATUS_ATIVOS.includes(a.status)).length;

  const cartoes = doDia.map((a) => {
    const placa = a.veiculos?.placa ?? a.placa;
    const veiculo = a.veiculos ? [a.veiculos.marca, a.veiculos.modelo].filter(Boolean).join(" ") : a.veiculo_descricao;
    const whats = linkWhatsApp(a.telefone);
    const link = `${origem}/ag/${a.token_publico}`;
    const lembrete = precisaLembrete(a, agora);
    const msg = (tipo: "confirmacao" | "lembrete") =>
      whats ? linkWhatsAppMensagem(whats, mensagemAgendamento({ ...a, placa }, oficina?.nome ?? "oficina", link, tipo)) : null;
    return {
      id: a.id, nome: a.nome, telefone: a.telefone, placa, veiculo, servico: a.servico, observacoes: a.observacoes,
      inicio: a.inicio, duracao: a.duracao_min, status: a.status, atendimentoId: a.atendimento_id,
      mecanico: a.mecanico_id ? nomes.get(a.mecanico_id) ?? null : null,
      confirmadoPeloCliente: a.confirmado_pelo_cliente, lembreteEnviado: Boolean(a.lembrete_enviado_em),
      conflito: emConflito.has(a.id), precisaLembrete: lembrete,
      whatsConfirmacao: msg("confirmacao"), whatsLembrete: msg("lembrete"),
    };
  });

  return (
    <>
      <Cabecalho
        titulo="Agenda"
        descricao="Horários marcados. Confirme pelo WhatsApp e, quando o carro chegar, abra o atendimento com um toque."
        acoes={editor ? <BotaoLink href={`/agenda/novo?dia=${dia}`}>Novo agendamento</BotaoLink> : undefined}
      />
      <AtualizarTempoReal oficinaId={perfil.oficina_id} tabelas={["agendamentos"]} />
      {params.criado && <div className="mb-4"><Alerta tipo="sucesso">Agendamento criado. Envie a confirmação pelo WhatsApp.</Alerta></div>}

      <nav aria-label="Dias da semana" className="mb-5">
        <div className="mb-2 flex items-center justify-between gap-2 text-sm">
          <Link href={`/agenda?dia=${somarDias(semana[0], -7)}`} className="rounded-lg px-3 py-2 font-medium text-slate-600 hover:bg-slate-100">← Semana anterior</Link>
          {dia !== hoje && <Link href="/agenda" className="rounded-lg px-3 py-2 font-semibold text-marca-700 hover:bg-marca-50">Hoje</Link>}
          <Link href={`/agenda?dia=${somarDias(semana[0], 7)}`} className="rounded-lg px-3 py-2 font-medium text-slate-600 hover:bg-slate-100">Próxima →</Link>
        </div>
        <ol className="grid grid-cols-7 gap-1">
          {semana.map((d) => {
            const n = contagem(d);
            return (
              <li key={d}>
                <Link
                  href={`/agenda?dia=${d}`}
                  aria-current={d === dia ? "date" : undefined}
                  className={`flex flex-col items-center rounded-lg border px-1 py-2 text-center ${
                    d === dia ? "border-marca-600 bg-marca-600 text-white" : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <span className={`text-xs uppercase ${d === dia ? "" : "text-slate-500"}`}>{nomeDia(d)}</span>
                  <span className={`text-lg font-bold leading-tight ${d === hoje && d !== dia ? "text-marca-700" : ""}`}>{d.slice(8)}</span>
                  <span className={`text-xs ${n ? "font-semibold" : d === dia ? "opacity-80" : "text-slate-400"}`}>{n ? `${n} ${n === 1 ? "carro" : "carros"}` : "livre"}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>

      <h2 className="mb-3 text-lg font-semibold first-letter:uppercase">{diaPorExtenso(dia, hoje)}{dia === hoje || dia === somarDias(hoje, 1) ? ` · ${nomeDia(dia, { day: "2-digit", month: "2-digit" })}` : ""}</h2>
      {cartoes.length === 0 ? (
        <Vazio titulo="Nenhum horário marcado neste dia.">
          {editor && <Link href={`/agenda/novo?dia=${dia}`} className="font-semibold text-marca-700 underline">Marcar um horário</Link>}
        </Vazio>
      ) : (
        <ul className="flex flex-col gap-3">
          {cartoes.map((c) => <li key={c.id}><CartaoAgendamento ag={c} editor={editor} /></li>)}
        </ul>
      )}
    </>
  );
}
