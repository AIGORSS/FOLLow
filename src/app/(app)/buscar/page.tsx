import Link from "next/link";
import type { Metadata } from "next";
import { exigirPerfil } from "@/lib/sessao";
import { NOMES_STATUS, STATUS_ENCERRADOS, type StatusAtendimento } from "@/lib/tipos";
import { buscaPorDescricao } from "@/lib/veiculo-modelo";
import { formatarPlaca, formatarTelefone, limparBusca, normalizarPlaca, somenteDigitos, validarPlaca } from "@/lib/validacao";
import { Cabecalho, Cartao, Placa, Vazio } from "@/components/ui";
import { LogoMarca } from "@/components/veiculo/logo-marca";
import { ContatoRapido } from "@/components/contato";
import { CampoBusca } from "./campo-busca";
import { StatusEtiqueta } from "@/components/os/status-etiqueta";

export const metadata: Metadata = { title: "Buscar" };

type Veic = {
  id: string; placa: string; marca: string | null; modelo: string | null; ano: number | null;
  cor: string | null; versao: string | null; motorizacao: string | null; combustivel: string | null;
  clientes: { id: string; nome: string; telefone: string | null } | null;
  atendimentos: { id: string; numero: number; status: StatusAtendimento }[];
};
type Cli = { id: string; nome: string; telefone: string | null; veiculos: { placa: string }[] };
type Atd = { id: string; numero: number; status: StatusAtendimento; veiculos: { placa: string; modelo: string | null } | null; clientes: { nome: string } | null };

export default async function PaginaBuscar({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { supabase } = await exigirPerfil();
  const q = limparBusca((await searchParams).q);
  const placa = normalizarPlaca(q);
  const digitos = somenteDigitos(q);
  const soNumero = /^#?\d{1,6}$/.test(q);

  let veiculos: Veic[] = [];
  let clientes: Cli[] = [];
  let atendimentos: Atd[] = [];

  if (q.length >= 2) {
    const descricao = buscaPorDescricao(q);
    const filtrosVeic = descricao?.filtros ?? [`modelo.ilike.%${q}%`, `marca.ilike.%${q}%`, `versao.ilike.%${q}%`, `motorizacao.ilike.%${q}%`];
    if (placa.length >= 3 && /[A-Z]/.test(placa)) filtrosVeic.push(`placa.like.%${placa}%`);
    const filtrosCli = [`nome.ilike.%${q}%`];
    if (digitos.length >= 4) filtrosCli.push(`telefone.like.%${digitos}%`, `documento.like.%${digitos}%`);

    const [v, c, a] = await Promise.all([
      supabase.from("veiculos")
        .select("id, placa, marca, modelo, versao, ano, cor, motorizacao, combustivel, clientes(id, nome, telefone), atendimentos(id, numero, status)")
        .or(filtrosVeic.join(",")).order("placa").limit(descricao ? 100 : 20),
      supabase.from("clientes").select("id, nome, telefone, veiculos(placa)").or(filtrosCli.join(",")).order("nome").limit(20),
      soNumero
        ? supabase.from("atendimentos").select("id, numero, status, veiculos(placa, modelo), clientes(nome)").eq("numero", Number(q.replace("#", ""))).limit(5)
        : Promise.resolve({ data: [] }),
    ]);
    veiculos = ((v.data ?? []) as unknown as Veic[])
      .filter((x) => !descricao || descricao.confere(x) || (placa.length >= 3 && x.placa.includes(placa))).slice(0, 20);
    clientes = (c.data ?? []) as unknown as Cli[];
    atendimentos = (a.data ?? []) as unknown as Atd[];
  }
  const nada = q.length >= 2 && !veiculos.length && !clientes.length && !atendimentos.length;

  return (
    <>
      <Cabecalho titulo="Buscar" descricao="Placa, cliente, telefone, nº do atendimento ou o carro (ex.: civic 2018)" />
      <Cartao className="mb-6"><CampoBusca inicial={q} focar={!q} /></Cartao>

      {nada && (
        <Vazio titulo="Nada encontrado">
          Confira a grafia ou busque só parte do nome. {validarPlaca(placa) && (
            <Link href={`/atendimentos/novo?placa=${placa}`} className="font-semibold text-marca-700 hover:underline">Abrir atendimento para {formatarPlaca(placa)}</Link>
          )}
        </Vazio>
      )}

      {atendimentos.length > 0 && (
        <Secao titulo="Atendimentos">
          {atendimentos.map((a) => (
            <li key={a.id}>
              <Link href={`/atendimentos/${a.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                <span className="font-semibold">#{a.numero}</span>
                {a.veiculos && <Placa valor={formatarPlaca(a.veiculos.placa)} />}
                <span className="min-w-0 flex-1 truncate text-sm text-slate-600">{a.clientes?.nome}</span>
                <StatusEtiqueta status={a.status} />
              </Link>
            </li>
          ))}
        </Secao>
      )}

      {veiculos.length > 0 && (
        <Secao titulo="Veículos">
          {veiculos.map((v) => {
            const aberto = v.atendimentos.find((a) => !STATUS_ENCERRADOS.includes(a.status));
            return (
              <li key={v.id} className="flex items-center gap-3 px-4 py-3">
                <Link href={`/veiculos/${v.id}`} className="flex min-w-0 flex-1 items-center gap-3 hover:text-marca-700">
                  <LogoMarca marca={v.marca} tamanho="sm" />
                  <Placa valor={formatarPlaca(v.placa)} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{[v.marca, v.modelo, v.ano, v.motorizacao].filter(Boolean).join(" ") || "—"}</span>
                    <span className="block truncate text-sm text-slate-500">{v.clientes?.nome}</span>
                  </span>
                </Link>
                {aberto ? (
                  <Link href={`/atendimentos/${aberto.id}`} className="hidden shrink-0 text-sm font-semibold text-marca-700 hover:underline sm:inline">
                    #{aberto.numero} · {NOMES_STATUS[aberto.status]} →
                  </Link>
                ) : null}
                <ContatoRapido telefone={v.clientes?.telefone} nome={v.clientes?.nome} />
              </li>
            );
          })}
        </Secao>
      )}

      {clientes.length > 0 && (
        <Secao titulo="Clientes">
          {clientes.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-4 py-3">
              <Link href={`/clientes/${c.id}`} className="min-w-0 flex-1 hover:text-marca-700">
                <span className="block truncate font-medium">{c.nome}</span>
                <span className="block truncate text-sm text-slate-500">
                  {[formatarTelefone(c.telefone), c.veiculos.map((x) => formatarPlaca(x.placa)).join(", ")].filter(Boolean).join(" · ")}
                </span>
              </Link>
              <ContatoRapido telefone={c.telefone} nome={c.nome} />
            </li>
          ))}
        </Secao>
      )}
    </>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{titulo}</h2>
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">{children}</ul>
    </section>
  );
}
