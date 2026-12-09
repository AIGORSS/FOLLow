import Link from "next/link";
import { ContatoRapido } from "@/components/contato";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { NOMES_STATUS, STATUS_ENCERRADOS, type StatusAtendimento } from "@/lib/tipos";
import { formatarPlaca } from "@/lib/validacao";
import { BotaoLink, Cabecalho, Placa, Vazio } from "@/components/ui";
import { LogoMarca } from "@/components/veiculo/logo-marca";
import { StatusEtiqueta } from "@/components/os/status-etiqueta";
import { semCaixaAlta } from "@/lib/texto";

export const metadata: Metadata = { title: "Atendimentos" };

type Linha = {
  id: string;
  numero: number;
  status: StatusAtendimento;
  created_at: string;
  clientes: { nome: string; telefone: string | null } | null;
  veiculos: { placa: string; marca: string | null; modelo: string | null } | null;
  checklists: { finalizado_em: string | null }[];
};

export default async function PaginaAtendimentos({ searchParams }: { searchParams: Promise<{ todos?: string; checklist?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  const params = await searchParams;
  const todos = Boolean(params.todos);
  const soSemChecklist = params.checklist === "pendente";

  let consulta = supabase
    .from("atendimentos")
    .select("id, numero, status, created_at, clientes(nome, telefone), veiculos(placa, marca, modelo), checklists(finalizado_em)")
    .order("numero", { ascending: false })
    .limit(100);
  if (!todos) consulta = consulta.not("status", "in", `(${STATUS_ENCERRADOS.join(",")})`);
  const { data } = await consulta;
  const todosDaLista = (data ?? []) as unknown as Linha[];
  const semChecklist = (a: Linha) => !a.checklists.some((c) => c.finalizado_em);
  const pendentes = todosDaLista.filter(semChecklist).length;
  const lista = soSemChecklist ? todosDaLista.filter(semChecklist) : todosDaLista;
  const chip = "rounded-full border border-slate-300 px-3 py-1.5 aria-[current=page]:border-marca-600 aria-[current=page]:bg-marca-50 aria-[current=page]:text-marca-700";

  return (
    <>
      <Cabecalho
        titulo="Atendimentos"
        descricao={todos ? "Todos os atendimentos" : "Veículos em atendimento na oficina"}
        acoes={podeEditarCadastros(perfil.papel) && <BotaoLink href="/atendimentos/novo">Novo atendimento</BotaoLink>}
      />
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <Link href="/atendimentos" aria-current={!todos && !soSemChecklist ? "page" : undefined} className={chip}>
          Em aberto
        </Link>
        <Link href="/atendimentos?todos=1" aria-current={todos && !soSemChecklist ? "page" : undefined} className={chip}>
          Todos
        </Link>
        {(pendentes > 0 || soSemChecklist) && (
          <Link
            href={soSemChecklist ? (todos ? "/atendimentos?todos=1" : "/atendimentos") : `/atendimentos?${todos ? "todos=1&" : ""}checklist=pendente`}
            aria-current={soSemChecklist ? "page" : undefined}
            className={chip}
          >
            Sem check-list de entrada <span className="font-semibold tabular-nums">{pendentes}</span>
          </Link>
        )}
      </div>

      {lista.length === 0 ? (
        <Vazio titulo={soSemChecklist ? "Nenhum atendimento sem check-list" : "Nenhum atendimento"}>{soSemChecklist ? "Todos os carros desta lista já têm check-list de entrada." : "Abra um atendimento quando o carro chegar na oficina."}</Vazio>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {lista.map((a) => (
            <li key={a.id} className="flex items-center gap-2 pr-3 hover:bg-slate-50">
              <Link href={`/atendimentos/${a.id}`} className="flex min-w-0 flex-1 items-center gap-2 py-3 pl-3 sm:gap-3 sm:pl-4">
                <span className="hidden w-10 shrink-0 text-sm font-bold text-slate-500 sm:inline">#{a.numero}</span>
                <LogoMarca marca={a.veiculos?.marca} tamanho="sm" />
                {a.veiculos && <Placa valor={formatarPlaca(a.veiculos.placa)} />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{semCaixaAlta(a.clientes?.nome)}</p>
                  <p className="truncate text-xs text-slate-500">
                    <span className="sm:hidden">nº {a.numero} · <span className="font-medium text-slate-700">{NOMES_STATUS[a.status]}</span> · </span>
                    {semCaixaAlta([a.veiculos?.marca, a.veiculos?.modelo].filter(Boolean).join(" "))}
                    <span className="hidden sm:inline"> · {new Date(a.created_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>
                  </p>
                </div>
                <span className="hidden shrink-0 sm:inline-flex"><StatusEtiqueta status={a.status} /></span>
                <span aria-hidden className="text-slate-400 sm:hidden">›</span>
              </Link>
              <span className="hidden sm:contents"><ContatoRapido telefone={a.clientes?.telefone} nome={a.clientes?.nome} /></span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
