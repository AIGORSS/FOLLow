import Link from "next/link";
import { ContatoRapido } from "@/components/contato";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { STATUS_ENCERRADOS, type StatusAtendimento } from "@/lib/tipos";
import { formatarPlaca } from "@/lib/validacao";
import { BotaoLink, Cabecalho, Etiqueta, Placa, Vazio } from "@/components/ui";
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

export default async function PaginaAtendimentos({ searchParams }: { searchParams: Promise<{ todos?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  const todos = Boolean((await searchParams).todos);

  let consulta = supabase
    .from("atendimentos")
    .select("id, numero, status, created_at, clientes(nome, telefone), veiculos(placa, marca, modelo), checklists(finalizado_em)")
    .order("numero", { ascending: false })
    .limit(100);
  if (!todos) consulta = consulta.not("status", "in", `(${STATUS_ENCERRADOS.join(",")})`);
  const { data } = await consulta;
  const lista = (data ?? []) as unknown as Linha[];

  return (
    <>
      <Cabecalho
        titulo="Atendimentos"
        descricao={todos ? "Todos os atendimentos" : "Veículos em atendimento na oficina"}
        acoes={podeEditarCadastros(perfil.papel) && <BotaoLink href="/atendimentos/novo">Novo atendimento</BotaoLink>}
      />
      <div className="mb-4 flex gap-2 text-sm">
        <Link href="/atendimentos" aria-current={!todos ? "page" : undefined}
          className="rounded-full border border-slate-300 px-3 py-1.5 aria-[current=page]:border-marca-600 aria-[current=page]:bg-marca-50 aria-[current=page]:text-marca-700">
          Em aberto
        </Link>
        <Link href="/atendimentos?todos=1" aria-current={todos ? "page" : undefined}
          className="rounded-full border border-slate-300 px-3 py-1.5 aria-[current=page]:border-marca-600 aria-[current=page]:bg-marca-50 aria-[current=page]:text-marca-700">
          Todos
        </Link>
      </div>

      {lista.length === 0 ? (
        <Vazio titulo="Nenhum atendimento">Abra um atendimento quando o carro chegar na oficina.</Vazio>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {lista.map((a) => {
            const assinado = a.checklists.some((c) => c.finalizado_em);
            return (
              <li key={a.id} className="flex items-center gap-2 pr-3 hover:bg-slate-50">
                <Link href={`/atendimentos/${a.id}`} className="flex min-w-0 flex-1 items-center gap-2 py-3 pl-3 sm:gap-3 sm:pl-4">
                  <span className="hidden w-10 shrink-0 text-sm font-bold text-slate-500 min-[380px]:inline">#{a.numero}</span>
                  {a.veiculos && <Placa valor={formatarPlaca(a.veiculos.placa)} />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{semCaixaAlta(a.clientes?.nome)}</p>
                    <p className="truncate text-xs text-slate-500">
                      <span className="min-[380px]:hidden">nº {a.numero} · </span>
                      {semCaixaAlta([a.veiculos?.marca, a.veiculos?.modelo].filter(Boolean).join(" "))} ·{" "}
                      {new Date(a.created_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                    </p>
                  </div>
                  <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
                    <StatusEtiqueta status={a.status} />
                    {!assinado && <Etiqueta cor="cinza">Check-list pendente</Etiqueta>}
                  </div>
                  {!assinado && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500 sm:hidden" aria-label="Check-list pendente" />}
                </Link>
                <ContatoRapido telefone={a.clientes?.telefone} nome={a.clientes?.nome} />
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
