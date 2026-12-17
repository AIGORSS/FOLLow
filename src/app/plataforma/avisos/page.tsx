import type { Metadata } from "next";
import { obterSessao } from "@/lib/sessao";
import { Alerta, Cartao, Etiqueta, Vazio, CabecalhoPainel } from "@/components/ui";
import { EditarAviso, FormAviso } from "../gestao-forms";
import type { Aviso, Plano } from "../tipos";

export const metadata: Metadata = { title: "Plataforma · avisos" };

const TIPO = { novidade: { rotulo: "Novidade", cor: "verde" }, manutencao: { rotulo: "Manutenção", cor: "laranja" }, importante: { rotulo: "Importante", cor: "vermelho" } } as const;
const quando = (v: string) => new Date(v).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

export default async function PaginaAvisos() {
  const { supabase } = await obterSessao();
  const [{ data, error }, { data: pl }] = await Promise.all([
    supabase.rpc("plataforma_avisos_lista"),
    supabase.rpc("plataforma_planos"),
  ]);
  const avisos = (data ?? []) as Aviso[];
  const planos = ((pl ?? []) as Plano[]).filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.nome }));
  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="flex flex-col gap-4 lg:col-span-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Avisos para as oficinas</h1>
          <p className="mt-1 text-sm text-slate-600">Aparecem no topo do app até a pessoa fechar. Use para novidades, manutenção programada ou recados importantes.</p>
        </div>
        {error && <Alerta>{error.message}</Alerta>}
        <Cartao><CabecalhoPainel titulo="Novo aviso" icone="nota" tom="marca" className="mb-3" /><FormAviso planos={planos} /></Cartao>
      </div>
      <section className="flex flex-col gap-3 lg:col-span-3">
        <CabecalhoPainel titulo="Publicados" icone="conversa" tom="violeta" className="mb-0" />
        {avisos.length === 0 ? <Vazio titulo="Nenhum aviso ainda" /> : (
          <ul className="flex flex-col gap-2">
            {avisos.map((a) => (
              <li key={a.id}>
                <Cartao className={`!p-4 ${a.ativo ? "" : "opacity-70"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-semibold">{a.titulo}</p>
                    <div className="flex flex-wrap gap-1">
                      <Etiqueta cor={TIPO[a.tipo].cor}>{TIPO[a.tipo].rotulo}</Etiqueta>
                      {!a.ativo && <Etiqueta>Inativo</Etiqueta>}
                    </div>
                  </div>
                  <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{a.texto}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {a.plano ? `Plano ${a.plano}` : "Todas as oficinas"}{a.so_admins ? " · só donos" : ""} · de {quando(a.inicio)}
                    {a.fim ? ` até ${quando(a.fim)}` : ""} · {a.lidos} {a.lidos === 1 ? "pessoa fechou" : "pessoas fecharam"}
                    {a.link ? ` · link ${a.link}` : ""}
                  </p>
                  <EditarAviso aviso={a} planos={planos} />
                </Cartao>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
