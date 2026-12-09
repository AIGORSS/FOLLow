import Link from "next/link";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { STATUS_ENCERRADOS, type StatusAtendimento, type Veiculo } from "@/lib/tipos";
import { formatarPlaca, formatarTelefone, limparBusca, normalizarPlaca } from "@/lib/validacao";
import { buscaPorDescricao, marcaCurta } from "@/lib/veiculo-modelo";
import { semCaixaAlta } from "@/lib/texto";
import { BotaoLink, Cabecalho, Vazio } from "@/components/ui";
import { BuscaPlaca } from "./busca-placa";
import { ListaVeiculos, type LinhaVeiculo } from "./lista";

export const metadata: Metadata = { title: "Veículos" };

type Linha = Pick<Veiculo, "id" | "placa" | "marca" | "modelo" | "ano" | "cor" | "versao" | "motorizacao" | "combustivel">
  & { created_at: string; clientes: { id: string; nome: string; telefone: string | null } | null };
type Atd = { id: string; numero: number; status: StatusAtendimento; created_at: string; veiculo_id: string };

const DIA = 24 * 60 * 60 * 1000;
const diasDesde = (iso: string, agora = Date.now()) => Math.floor((agora - new Date(iso).getTime()) / DIA);

export default async function PaginaVeiculos({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  const q = limparBusca((await searchParams).q);
  const placa = normalizarPlaca(q);
  const descricao = q ? buscaPorDescricao(q) : null;
  const editor = podeEditarCadastros(perfil.papel);

  let consulta = supabase
    .from("veiculos")
    .select("id, placa, marca, modelo, versao, ano, cor, motorizacao, combustivel, created_at, clientes(id, nome, telefone)")
    .order("placa")
    .limit(descricao ? 300 : 500);
  if (q) {
    const filtros = descricao?.filtros ?? [`modelo.ilike.%${q}%`, `marca.ilike.%${q}%`, `versao.ilike.%${q}%`, `motorizacao.ilike.%${q}%`];
    if (placa.length >= 2) filtros.push(`placa.like.%${placa}%`);
    if (!descricao && /^(19|20)\d{2}$/.test(q)) filtros.push(`ano.eq.${q}`);
    consulta = consulta.or(filtros.join(","));
  }
  const { data } = await consulta;
  const veiculos = ((data ?? []) as unknown as Linha[])
    .filter((v) => !descricao || descricao.confere(v) || (placa.length >= 3 && v.placa.includes(placa)))
    .slice(0, q ? 100 : 500);

  // Atendimentos dos carros listados: o aberto (se houver), a última visita e quantas vezes veio.
  const ids = veiculos.map((v) => v.id);
  const { data: atds } = ids.length
    ? await supabase.from("atendimentos").select("id, numero, status, created_at, veiculo_id")
        .in("veiculo_id", ids).order("created_at", { ascending: false }).limit(3000)
    : { data: [] as Atd[] };
  const porVeiculo = new Map<string, Atd[]>();
  for (const a of (atds ?? []) as Atd[]) porVeiculo.set(a.veiculo_id, [...(porVeiculo.get(a.veiculo_id) ?? []), a]);

  const data2 = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "America/Sao_Paulo" });
  const lista: LinhaVeiculo[] = veiculos.map((v) => {
    const visitas = porVeiculo.get(v.id) ?? [];
    const aberto = visitas.find((a) => !STATUS_ENCERRADOS.includes(a.status)) ?? null;
    const ultima = visitas[0] ?? null;
    return {
      id: v.id,
      placa: formatarPlaca(v.placa),
      marca: v.marca,
      marcaCurta: v.marca ? semCaixaAlta(marcaCurta(v.marca)) : "",
      modelo: semCaixaAlta(v.modelo ?? ""),
      versao: v.versao ?? null,
      ano: v.ano ?? null,
      cor: v.cor ? semCaixaAlta(v.cor) : null,
      motorizacao: v.motorizacao ?? null,
      combustivel: v.combustivel ?? null,
      clienteId: v.clientes?.id ?? null,
      cliente: semCaixaAlta(v.clientes?.nome ?? ""),
      telefone: v.clientes?.telefone ?? null,
      telefoneFormatado: formatarTelefone(v.clientes?.telefone),
      aberto: aberto ? { id: aberto.id, numero: aberto.numero, status: aberto.status } : null,
      visitas: visitas.length,
      ultimaVisita: ultima ? data2(ultima.created_at) : null,
      diasSemVisita: ultima ? diasDesde(ultima.created_at) : null,
      cadastro: v.created_at,
    };
  });

  return (
    <>
      <Cabecalho
        titulo="Veículos"
        descricao={q
          ? `${lista.length} ${lista.length === 1 ? "veículo encontrado" : "veículos encontrados"} para “${q}”`
          : `${lista.length} ${lista.length === 1 ? "veículo cadastrado" : "veículos cadastrados"}`}
        acoes={editor && <span className="hidden md:block"><BotaoLink href="/veiculos/novo">Novo veículo</BotaoLink></span>}
      />
      <div className="mb-3 max-w-xl"><BuscaPlaca inicial={q} /></div>

      {lista.length === 0 ? (
        <Vazio titulo={q ? "Nenhum veículo encontrado" : "Nenhum veículo cadastrado"}>
          {editor && (
            <Link href="/veiculos/novo" className="font-semibold text-marca-700 hover:underline">Cadastrar veículo</Link>
          )}
        </Vazio>
      ) : (
        <ListaVeiculos linhas={lista} editor={editor} busca={q} />
      )}
    </>
  );
}
