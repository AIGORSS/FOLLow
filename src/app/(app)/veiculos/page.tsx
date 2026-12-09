import Link from "next/link";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import type { Veiculo } from "@/lib/tipos";
import { formatarPlaca, limparBusca, normalizarPlaca } from "@/lib/validacao";
import { buscaPorDescricao, marcaCurta } from "@/lib/veiculo-modelo";
import { detalhesVeiculo } from "@/lib/frota-brasil";
import { semCaixaAlta } from "@/lib/texto";
import { BotaoLink, Cabecalho, Cartao, Placa, Vazio } from "@/components/ui";
import { LogoMarca } from "@/components/veiculo/logo-marca";
import { BuscaPlaca } from "./busca-placa";

export const metadata: Metadata = { title: "Veículos" };

type Linha = Pick<Veiculo, "id" | "placa" | "marca" | "modelo" | "ano" | "cor" | "versao" | "motorizacao" | "combustivel"> & { clientes: { nome: string } | null };

export default async function PaginaVeiculos({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  const q = limparBusca((await searchParams).q);
  const placa = normalizarPlaca(q);
  const descricao = q ? buscaPorDescricao(q) : null;

  let consulta = supabase
    .from("veiculos")
    .select("id, placa, marca, modelo, versao, ano, cor, motorizacao, combustivel, clientes(nome)")
    .order("placa")
    .limit(descricao ? 300 : 100);
  if (q) {
    const filtros = descricao?.filtros ?? [`modelo.ilike.%${q}%`, `marca.ilike.%${q}%`, `versao.ilike.%${q}%`, `motorizacao.ilike.%${q}%`];
    if (placa.length >= 2) filtros.push(`placa.like.%${placa}%`);
    if (!descricao && /^(19|20)\d{2}$/.test(q)) filtros.push(`ano.eq.${q}`);
    consulta = consulta.or(filtros.join(","));
  }
  const { data } = await consulta;
  const veiculos = ((data ?? []) as unknown as Linha[])
    .filter((v) => !descricao || descricao.confere(v) || (placa.length >= 3 && v.placa.includes(placa)))
    .slice(0, 100);

  return (
    <>
      <Cabecalho
        titulo="Veículos"
        descricao="Busque pela placa, marca, modelo ou ano para encontrar o carro e o dono"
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
          {veiculos.map((v) => {
            const nome = semCaixaAlta([v.marca ? marcaCurta(v.marca) : null, v.modelo].filter(Boolean).join(" "));
            const detalhes = detalhesVeiculo({ ...v, cor: v.cor ? semCaixaAlta(v.cor) : null }).join(" · ");
            return (
              <li key={v.id}>
                <Link href={`/veiculos/${v.id}`} className="flex items-center gap-3 px-3 py-3 hover:bg-slate-50 sm:gap-4 sm:px-4">
                  <LogoMarca marca={v.marca} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {nome || "—"}{v.ano && <span className="font-normal text-slate-500"> {v.ano}</span>}
                    </p>
                    <p className="truncate text-sm text-slate-500">
                      {[detalhes, v.clientes?.nome].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <Placa valor={formatarPlaca(v.placa)} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
