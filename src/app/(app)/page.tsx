import Link from "next/link";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { BotaoLink, Cabecalho, Cartao } from "@/components/ui";
import { BuscaPlaca } from "./veiculos/busca-placa";

export const metadata: Metadata = { title: "Painel" };

const PROXIMAS = [
  { titulo: "Orçamentos e aprovação", fase: "Fase 3" },
  { titulo: "Ordens de serviço e Kanban", fase: "Fase 4" },
];

export default async function Painel() {
  const { supabase, perfil } = await exigirPerfil();
  const contar = (t: string) => supabase.from(t).select("*", { count: "exact", head: true });
  const [abertos, clientes, veiculos] = await Promise.all([
    supabase.from("atendimentos").select("*", { count: "exact", head: true }).not("status", "in", "(entregue,cancelado)"),
    contar("clientes"), contar("veiculos"),
  ]);

  const numeros = [
    { rotulo: "Em aberto", valor: abertos.count ?? 0, href: "/atendimentos" },
    { rotulo: "Clientes", valor: clientes.count ?? 0, href: "/clientes" },
    { rotulo: "Veículos", valor: veiculos.count ?? 0, href: "/veiculos" },
  ];

  return (
    <>
      <Cabecalho
        titulo={`Olá, ${perfil.nome.split(" ")[0]}`}
        descricao="Resumo da oficina"
        acoes={podeEditarCadastros(perfil.papel) && <BotaoLink href="/atendimentos/novo">Novo atendimento</BotaoLink>}
      />

      <Cartao className="mb-6">
        <h2 className="mb-3 font-semibold">Buscar veículo pela placa</h2>
        <BuscaPlaca />
      </Cartao>

      <div className="mb-6 grid grid-cols-3 gap-3">
        {numeros.map((n) => (
          <Link key={n.rotulo} href={n.href} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-marca-500">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{n.rotulo}</p>
            <p className="mt-1 text-3xl font-bold tabular-nums">{n.valor}</p>
          </Link>
        ))}
      </div>

      <Cartao>
        <h2 className="mb-3 font-semibold">Próximos módulos</h2>
        <ul className="divide-y divide-slate-100">
          {PROXIMAS.map((p) => (
            <li key={p.titulo} className="flex items-center justify-between py-2.5 text-sm">
              <span>{p.titulo}</span>
              <span className="text-xs text-slate-500">{p.fase}</span>
            </li>
          ))}
        </ul>
      </Cartao>
    </>
  );
}
