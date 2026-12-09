import Link from "next/link";
import { ContatoRapido } from "@/components/contato";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import type { Cliente } from "@/lib/tipos";
import { formatarDocumento, formatarTelefone, limparBusca, somenteDigitos } from "@/lib/validacao";
import { BotaoLink, Cabecalho, Etiqueta, Vazio } from "@/components/ui";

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
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Buscar por nome, CPF/CNPJ, telefone ou e-mail"
          className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-marca-500 sm:text-sm"
        />
      </form>

      {clientes.length === 0 ? (
        <Vazio titulo={q ? "Nenhum cliente encontrado" : "Nenhum cliente cadastrado"}>
          {!q && "Cadastre o primeiro cliente para começar."}
        </Vazio>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {clientes.map((c) => (
            <li key={c.id} className="flex items-center gap-2 pr-3 hover:bg-slate-50">
              <Link href={`/clientes/${c.id}`} className="flex min-w-0 flex-1 items-center justify-between gap-3 py-3 pl-4">
                <div className="min-w-0">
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
      )}
    </>
  );
}
