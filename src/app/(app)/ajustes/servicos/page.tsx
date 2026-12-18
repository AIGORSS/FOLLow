import Link from "next/link";
import type { Metadata } from "next";
import { moeda } from "@/lib/orcamento";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { BotaoLink, Cabecalho, Etiqueta, IconeLinha, Vazio } from "@/components/ui";
import { Icone } from "@/components/icone";
import { CarregarPadrao } from "./carregar-padrao";

export const metadata: Metadata = { title: "Serviços" };

type Servico = { id: string; nome: string; valor: number; tempo_minutos: number | null; ativo: boolean; grupo: string | null; subgrupo: string | null };

export default async function PaginaServicos() {
  const { supabase, perfil } = await exigirPerfil();
  const editor = podeEditarCadastros(perfil.papel);
  const { data } = await supabase.from("servicos_catalogo").select("id, nome, valor, tempo_minutos, ativo, grupo, subgrupo").order("nome");
  const itens = (data ?? []) as Servico[];
  // Agrupa por grupo (alfabético), "Sem grupo" por último; dentro, por subgrupo e nome.
  const grupos = [...new Set(itens.map((s) => s.grupo ?? ""))].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b, "pt-BR")));
  return (
    <>
      <Link href="/ajustes" className="alvo-toque mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">← Ajustes</Link>
      <Cabecalho titulo="Serviços" descricao="Mão de obra por grupo (Suspensão, Freios…), usada no diagnóstico e nos orçamentos"
        acoes={editor && <BotaoLink href="/ajustes/servicos/novo">Novo serviço</BotaoLink>} />
      {editor && <div className="mb-4"><CarregarPadrao vazio={itens.length === 0} /></div>}
      {itens.length === 0 ? <Vazio titulo="Nenhum serviço cadastrado">Cadastre os serviços mais comuns para montar orçamentos mais rápido.</Vazio> : (
        <div className="flex flex-col gap-5">
          {grupos.map((g) => {
            const doGrupo = itens
              .filter((s) => (s.grupo ?? "") === g)
              .sort((a, b) => (a.subgrupo ?? "").localeCompare(b.subgrupo ?? "", "pt-BR") || a.nome.localeCompare(b.nome, "pt-BR"));
            return (
              <section key={g || "sem-grupo"}>
                <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{g || "Sem grupo"} <span className="font-normal">({doGrupo.length})</span></h2>
                <ul className="divide-y divide-slate-100 overflow-hidden painel">
                  {doGrupo.map((s) => (
                    <li key={s.id}>
                      <Link href={`/ajustes/servicos/${s.id}`} className="linha-lista">
                <IconeLinha icone="chave" tom="violeta" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{s.nome}</p>
                          <p className="text-sm text-slate-500">
                            {[s.subgrupo, s.tempo_minutos != null && `${s.tempo_minutos} min`].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {!s.ativo && <Etiqueta>Inativo</Etiqueta>}
                          {Number(s.valor) === 0 && s.ativo && <Etiqueta cor="laranja">Sem preço</Etiqueta>}
                          <span className="font-semibold tabular-nums">{moeda(s.valor)}</span>
                        </div>
                        <Icone nome="seta" className="seta-linha" />
              </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
