import Link from "next/link";
import type { Metadata } from "next";
import { moeda } from "@/lib/orcamento";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { BotaoLink, Cabecalho, Etiqueta, Vazio } from "@/components/ui";

export const metadata: Metadata = { title: "Serviços" };

export default async function PaginaServicos() {
  const { supabase, perfil } = await exigirPerfil();
  const { data } = await supabase.from("servicos_catalogo").select("id, nome, valor, tempo_minutos, ativo").order("nome");
  const itens = data ?? [];
  return (
    <>
      <Link href="/ajustes" className="mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">← Ajustes</Link>
      <Cabecalho titulo="Serviços" descricao="Mão de obra com valor padrão, usada nos orçamentos"
        acoes={podeEditarCadastros(perfil.papel) && <BotaoLink href="/ajustes/servicos/novo">Novo serviço</BotaoLink>} />
      {itens.length === 0 ? <Vazio titulo="Nenhum serviço cadastrado">Cadastre os serviços mais comuns para montar orçamentos mais rápido.</Vazio> : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {itens.map((s) => (
            <li key={s.id}>
              <Link href={`/ajustes/servicos/${s.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                <div className="min-w-0">
                  <p className="truncate font-medium">{s.nome}</p>
                  {s.tempo_minutos != null && <p className="text-sm text-slate-500">{s.tempo_minutos} min</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {!s.ativo && <Etiqueta>Inativo</Etiqueta>}
                  <span className="font-semibold tabular-nums">{moeda(s.valor)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
