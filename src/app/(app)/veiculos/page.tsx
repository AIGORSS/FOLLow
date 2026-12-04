import Link from "next/link";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import type { Veiculo } from "@/lib/tipos";
import { formatarPlaca, limparBusca, normalizarPlaca } from "@/lib/validacao";
import { BotaoLink, Cabecalho, Cartao, Placa, Vazio } from "@/components/ui";
import { BuscaPlaca } from "./busca-placa";

export const metadata: Metadata = { title: "Veículos" };

type Linha = Pick<Veiculo, "id" | "placa" | "marca" | "modelo" | "ano"> & { clientes: { nome: string } | null };

export default async function PaginaVeiculos({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  const q = limparBusca((await searchParams).q);

  let consulta = supabase
    .from("veiculos")
    .select("id, placa, marca, modelo, ano, clientes(nome)")
    .order("placa")
    .limit(100);
  if (q) {
    const placa = normalizarPlaca(q);
    const filtros = [`modelo.ilike.%${q}%`, `marca.ilike.%${q}%`];
    if (placa) filtros.push(`placa.like.%${placa}%`);
    consulta = consulta.or(filtros.join(","));
  }
  const { data } = await consulta;
  const veiculos = (data ?? []) as unknown as Linha[];

  return (
    <>
      <Cabecalho
        titulo="Veículos"
        descricao="Busque pela placa para encontrar o carro e o dono"
        acoes={podeEditarCadastros(perfil.papel) && <BotaoLink href="/veiculos/novo">Novo veículo</BotaoLink>}
      />
      <Cartao className="mb-4"><BuscaPlaca inicial={q} /></Cartao>

      {veiculos.length === 0 ? (
        <Vazio titulo={q ? "Nenhum veículo encontrado" : "Nenhum veículo cadastrado"}>
          {q && podeEditarCadastros(perfil.papel) && (
            <Link href="/veiculos/novo" className="font-semibold text-marca-700 hover:underline">Cadastrar veículo</Link>
          )}
        </Vazio>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {veiculos.map((v) => (
            <li key={v.id}>
              <Link href={`/veiculos/${v.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50">
                <Placa valor={formatarPlaca(v.placa)} />
                <div className="min-w-0">
                  <p className="truncate font-medium">{[v.marca, v.modelo, v.ano].filter(Boolean).join(" ") || "—"}</p>
                  <p className="truncate text-sm text-slate-500">{v.clientes?.nome}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
