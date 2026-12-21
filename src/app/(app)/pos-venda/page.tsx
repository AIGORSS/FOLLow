import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { hojeBrasilia } from "@/lib/relatorios";
import { origemAtual } from "@/lib/origem";
import { calcularNps, detalheContato } from "@/lib/pos-venda";
import { carregarPosVenda, type ContatoPosVenda, type TipoContato } from "@/lib/pos-venda-dados";
import { formatarPlaca } from "@/lib/validacao";
import { Cabecalho, Cartao, CabecalhoPainel } from "@/components/ui";
import { AtualizarTempoReal } from "@/components/os/tempo-real";
import { CartaoContato } from "./cartao";

export const metadata: Metadata = { title: "Pós-venda" };

const SECOES: { tipo: TipoContato; titulo: string; vazio: string; dica: string }[] = [
  { tipo: "pesquisa", titulo: "Pedir avaliação", vazio: "Nenhuma entrega recente sem avaliação.", dica: "Carros entregues há pelo menos 2 dias (até 30), quando o cliente já usou o carro. Ele dá a nota no próprio link de acompanhamento." },
  { tipo: "revisao", titulo: "Lembrar revisão", vazio: "Nenhuma revisão chegando.", dica: "Revisões previstas para os próximos 15 dias (ou atrasadas), de carros que não voltaram desde então." },
  { tipo: "pendencia", titulo: "Lembrar serviço pendente", vazio: "Nenhum serviço para lembrar.", dica: "O cliente não aprovou e pediu para lembrar depois. Aparece a partir de 7 dias da entrega (até 6 meses), se o carro não voltou." },
  { tipo: "garantia", titulo: "Garantia vencendo", vazio: "Nenhuma garantia vence nesta semana.", dica: "Pergunte se está tudo certo antes de a garantia acabar." },
];

type Avaliacao = {
  nota: number; comentario: string | null; created_at: string; atendimento_id: string;
  atendimentos: { numero: number; clientes: { nome: string } | null; veiculos: { placa: string } | null } | null;
};

const corNota = (n: number) => (n >= 9 ? "bg-green-100 text-green-800" : n >= 7 ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800");

export default async function PosVenda() {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) redirect("/");
  const hoje = hojeBrasilia();
  const desde = new Date(Date.parse(`${hoje}T03:00:00Z`) - 90 * 86400000).toISOString();
  const [{ data: oficina }, origem, { data: avaliacoes }] = await Promise.all([
    supabase.from("oficinas").select("nome, agenda_online, agenda_link, lembrete_revisao_auto, lembrete_revisao_dias").maybeSingle(),
    origemAtual(),
    supabase
      .from("pesquisas_satisfacao")
      .select("nota, comentario, created_at, atendimento_id, atendimentos(numero, clientes(nome), veiculos(placa))")
      .gte("created_at", desde)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);
  const contatos = await carregarPosVenda(supabase, {
    hoje, oficina: oficina?.nome ?? "oficina", origem, agendaLink: oficina?.agenda_online ? oficina.agenda_link : null,
  });
  const lista = (avaliacoes ?? []) as unknown as Avaliacao[];
  const resumo = calcularNps(lista.map((a) => a.nota));
  const porTipo = (t: TipoContato) => contatos.filter((c) => c.tipo === t).sort((a, b) => (t === "pesquisa" || t === "pendencia" ? b.data.localeCompare(a.data) : a.data.localeCompare(b.data)));

  return (
    <>
      <Cabecalho titulo="Pós-venda" descricao="Quem chamar hoje no WhatsApp: avaliação depois da entrega, revisão chegando, serviço que ficou para depois e garantia vencendo." />
      <AtualizarTempoReal oficinaId={perfil.oficina_id} tabelas={["atendimentos", "pesquisas_satisfacao"]} />

      <nav aria-label="Seções" className="mb-5 flex flex-wrap gap-2">
        {SECOES.map((s) => (
          <a key={s.tipo} href={`#${s.tipo}`} className="inline-flex min-h-9 items-center rounded-full border border-slate-300 bg-white px-3 text-sm font-medium hover:bg-slate-50">
            {s.titulo} <span className="tabular-nums text-slate-500">({porTipo(s.tipo).length})</span>
          </a>
        ))}
        <a href="#avaliacoes" className="inline-flex min-h-9 items-center rounded-full border border-slate-300 bg-white px-3 text-sm font-medium hover:bg-slate-50">Avaliações</a>
      </nav>

      {SECOES.map((s) => {
        const itens = porTipo(s.tipo);
        return (
          <section key={s.tipo} id={s.tipo} className="mb-8 scroll-mt-20">
            <CabecalhoPainel titulo={s.titulo} icone="posvenda" tom="verde" contagem={itens.length} className="mb-3"
              descricao={s.tipo === "revisao" ? (
                <>
                  {s.dica}{" "}
                  {oficina?.lembrete_revisao_auto
                    ? `Lembrete automático ligado: ${oficina.lembrete_revisao_dias === 0 ? "no dia da revisão" : `${oficina.lembrete_revisao_dias} ${oficina.lembrete_revisao_dias === 1 ? "dia" : "dias"} antes`}, às 8h, sai o e-mail para quem tem e-mail e a equipe recebe um aviso.`
                    : <>Quer que saia sozinho? Ligue o <Link href="/ajustes/oficina" className="text-marca-700 hover:underline">lembrete automático</Link>.</>}
                </>
              ) : s.dica} />
            {itens.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">{s.vazio}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {itens.map((c: ContatoPosVenda) => <CartaoContato key={`${c.tipo}-${c.atendimentoId}`} c={c} detalhe={detalheContato(c, hoje)} />)}
              </ul>
            )}
          </section>
        );
      })}

      <section id="avaliacoes" className="scroll-mt-20">
        <CabecalhoPainel titulo="Avaliações dos últimos 90 dias" icone="festa" tom="ambar" className="mb-3" />
        <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
          <div className="painel p-3 sm:p-4">
            <p className="text-[11px] font-medium uppercase text-slate-500 sm:text-xs sm:tracking-wide">NPS</p>
            <p className={`mt-1 text-2xl font-bold sm:text-3xl tabular-nums ${resumo.total === 0 ? "text-slate-400" : resumo.nps >= 50 ? "text-green-700" : resumo.nps >= 0 ? "text-amber-700" : "text-red-700"}`}>
              {resumo.total ? resumo.nps : "—"}
            </p>
          </div>
          <div className="painel p-3 sm:p-4">
            <p className="text-[11px] font-medium uppercase text-slate-500 sm:text-xs sm:tracking-wide">Nota média</p>
            <p className="mt-1 text-2xl font-bold sm:text-3xl tabular-nums">{resumo.total ? resumo.media.toLocaleString("pt-BR") : "—"}</p>
          </div>
          <div className="painel p-3 sm:p-4">
            <p className="text-[11px] font-medium uppercase text-slate-500 sm:text-xs sm:tracking-wide">Respostas</p>
            <p className="mt-1 text-2xl font-bold sm:text-3xl tabular-nums">{resumo.total}</p>
          </div>
        </div>
        {resumo.total > 0 && (
          <p className="mb-3 text-sm text-slate-600">
            Notas 9–10: {resumo.promotores} · 7–8: {resumo.neutros} · 0–6: {resumo.detratores}.
            O NPS é a % de notas 9–10 menos a % de notas 0–6 (vai de −100 a 100); acima de 50 é muito bom.
          </p>
        )}
        <Cartao>
          {lista.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma avaliação ainda. Peça a avaliação aos clientes acima.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {lista.slice(0, 30).map((a) => (
                <li key={a.atendimento_id} className="flex items-start gap-3 py-3">
                  <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${corNota(a.nota)}`}>{a.nota}</span>
                  <div className="min-w-0 text-sm">
                    <p>
                      <span className="font-medium">{a.atendimentos?.clientes?.nome ?? "Cliente"}</span>
                      {a.atendimentos?.veiculos && <span className="ml-1 font-mono text-xs text-slate-500">{formatarPlaca(a.atendimentos.veiculos.placa)}</span>}
                      <span className="text-slate-500"> · {new Date(a.created_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} · </span>
                      <Link href={`/atendimentos/${a.atendimento_id}`} className="text-marca-700 hover:underline">OS nº {a.atendimentos?.numero}</Link>
                    </p>
                    {a.comentario && <p className="mt-0.5 whitespace-pre-line text-slate-700">“{a.comentario}”</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </section>
    </>
  );
}
