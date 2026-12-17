import Link from "next/link";
import { ContatoRapido } from "@/components/contato";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import type { Cliente } from "@/lib/tipos";
import { formatarDocumento, formatarTelefone, limparBusca, somenteDigitos } from "@/lib/validacao";
import { BotaoLink, Cabecalho, CabecalhoPainel, Etiqueta, Vazio } from "@/components/ui";
import { Icone } from "@/components/icone";

const iniciais = (nome: string) =>
  nome.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";

export const metadata: Metadata = { title: "Clientes" };

export default async function PaginaClientes({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  const q = limparBusca((await searchParams).q);

  let consulta = supabase
    .from("clientes")
    .select("id, nome, tipo_pessoa, documento, telefone, veiculos(count)")
    .order("nome")
    .limit(100);
  if (q) {
    const d = somenteDigitos(q);
    const filtros = [`nome.ilike.%${q}%`, `email.ilike.%${q}%`];
    if (d.length >= 3) filtros.push(`documento.like.%${d}%`, `telefone.like.%${d}%`);
    consulta = consulta.or(filtros.join(","));
  }
  const { data } = await consulta;
  const clientes = (data ?? []) as (Pick<Cliente, "id" | "nome" | "tipo_pessoa" | "documento" | "telefone"> & { veiculos: { count: number }[] })[];

  return (
    <>
      <Cabecalho
        titulo="Clientes"
        descricao="Pessoas e empresas atendidas pela oficina"
        acoes={podeEditarCadastros(perfil.papel) && <BotaoLink href="/clientes/novo">Novo cliente</BotaoLink>}
      />
      <form role="search" className="mb-4">
        <label htmlFor="q" className="sr-only">Buscar</label>
        <span className="relative block">
          <Icone nome="busca" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Buscar por nome, CPF/CNPJ, telefone ou e-mail"
            className="campo-moderno min-h-11 w-full pl-9 pr-3 text-base sm:text-sm"
          />
        </span>
      </form>

      {clientes.length === 0 ? (
        <Vazio icone="pessoas" titulo={q ? "Nenhum cliente encontrado" : "Nenhum cliente cadastrado"}>
          {!q && "Cadastre o primeiro cliente para começar."}
        </Vazio>
      ) : (
        <section className="painel overflow-hidden">
        <CabecalhoPainel className="mb-0 border-b border-slate-100 px-4 py-3 sm:px-5" titulo={q ? "Resultado da busca" : "Clientes cadastrados"}
          icone="pessoas" tom="marca" contagem={clientes.length} />
        <ul className="divide-y divide-slate-100">
          {clientes.map((c) => (
            <li key={c.id} className="flex items-center gap-2 pr-3 transition-colors hover:bg-marca-50/50">
              <Link href={`/clientes/${c.id}`} className="group flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 sm:pl-5">
                <span aria-hidden className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${c.tipo_pessoa === "PJ" ? "bg-violet-100 text-violet-700" : "bg-marca-50 text-marca-700"}`}>
                  {iniciais(c.nome)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{c.nome}</p>
                  <p className="truncate text-sm text-slate-500">
                    {[formatarDocumento(c.documento), formatarTelefone(c.telefone)].filter(Boolean).join(" · ") || "Sem telefone cadastrado"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {c.tipo_pessoa === "PJ" && <Etiqueta>PJ</Etiqueta>}
                  <Etiqueta cor="cinza">{c.veiculos[0]?.count ?? 0} veíc.</Etiqueta>
                </div>
              </Link>
              <ContatoRapido telefone={c.telefone} nome={c.nome} />
            </li>
          ))}
        </ul>
        </section>
      )}
    </>
  );
}
