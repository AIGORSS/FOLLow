import Link from "next/link";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { BotaoLink, Cabecalho, Cartao } from "@/components/ui";
import { BuscaPlaca } from "./veiculos/busca-placa";
import { carregarAvisos } from "@/lib/notificacoes-dados";
import { AvisoPendente } from "@/components/os/avisos";

export const metadata: Metadata = { title: "Painel" };

export default async function Painel() {
  const { supabase, perfil } = await exigirPerfil();
  const contar = (t: string) => supabase.from(t).select("*", { count: "exact", head: true });
  const atend = () => supabase.from("atendimentos").select("*", { count: "exact", head: true });
  const agora = new Date().toISOString();
  const [abertos, aguardando, execucao, prontos, atrasados, minhas] = await Promise.all([
    atend().not("status", "in", "(entregue,cancelado)"),
    supabase.from("orcamentos").select("*", { count: "exact", head: true }).eq("status", "enviado"),
    atend().in("status", ["aguardando_pecas", "em_execucao", "controle_qualidade"]),
    atend().eq("status", "pronto"),
    atend().not("status", "in", "(pronto,entregue,cancelado)").lt("previsao_entrega", agora),
    supabase.from("os_tarefas").select("*", { count: "exact", head: true }).eq("mecanico_id", perfil.id).neq("status", "concluida"),
  ]);
  const editor = podeEditarCadastros(perfil.papel);
  const [clientes, veiculos] = editor
    ? await Promise.all([contar("clientes"), contar("veiculos")])
    : [{ count: null }, { count: null }];
  const avisos = editor ? await carregarAvisos(supabase, { limite: 10 }) : [];

  const numeros = [
    { rotulo: "No pátio", valor: abertos.count ?? 0, href: "/patio" },
    { rotulo: "Aguardando aprovação", valor: aguardando.count ?? 0, href: "/patio" },
    { rotulo: "Em serviço", valor: execucao.count ?? 0, href: "/patio" },
    { rotulo: "Prontos p/ retirada", valor: prontos.count ?? 0, href: "/patio" },
    { rotulo: "Atrasados", valor: atrasados.count ?? 0, href: "/patio", alerta: (atrasados.count ?? 0) > 0 },
    perfil.papel === "mecanico"
      ? { rotulo: "Minhas tarefas", valor: minhas.count ?? 0, href: "/minhas" }
      : { rotulo: "Clientes · veículos", valor: `${clientes.count ?? 0} · ${veiculos.count ?? 0}`, href: "/clientes" },
  ];

  return (
    <>
      <Cabecalho
        titulo={`Olá, ${perfil.nome.split(" ")[0]}`}
        descricao="Resumo da oficina"
        acoes={editor
          ? <BotaoLink href="/atendimentos/novo">Novo atendimento</BotaoLink>
          : <BotaoLink href="/minhas">Minhas OS</BotaoLink>}
      />

      <Cartao className="mb-6">
        <h2 className="mb-3 font-semibold">Buscar veículo pela placa</h2>
        <BuscaPlaca />
      </Cartao>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {numeros.map((n) => (
          <Link key={n.rotulo} href={n.href} className={`rounded-xl border bg-white p-4 shadow-sm hover:border-marca-500 ${"alerta" in n && n.alerta ? "border-red-300" : "border-slate-200"}`}>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{n.rotulo}</p>
            <p className={`mt-1 text-3xl font-bold tabular-nums ${"alerta" in n && n.alerta ? "text-red-700" : ""}`}>{n.valor}</p>
          </Link>
        ))}
      </div>

      {editor && (
        <Cartao>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Avisar clientes{avisos.length > 0 && ` (${avisos.length})`}</h2>
            <Link href="/relatorios" className="text-sm font-medium text-marca-700 hover:underline">Ver indicadores →</Link>
          </div>
          {avisos.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum aviso pendente. Quando um carro mudar de etapa, a mensagem para o cliente aparece aqui.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {avisos.map((a) => <AvisoPendente key={a.id} aviso={a} mostrarAtendimento />)}
            </div>
          )}
        </Cartao>
      )}
    </>
  );
}
