import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil } from "@/lib/sessao";
import type { ModeloChecklist } from "@/lib/tipos";
import { BotaoLink, Cabecalho, Etiqueta } from "@/components/ui";

export const metadata: Metadata = { title: "Modelos de check-list" };

export default async function PaginaModelos() {
  const { supabase, perfil } = await exigirPerfil();
  if (perfil.papel !== "admin") redirect("/ajustes");
  const { data } = await supabase.from("checklist_modelos").select("id, nome, itens, padrao").order("nome");
  const modelos = (data ?? []) as ModeloChecklist[];
  return (
    <>
      <Cabecalho
        titulo="Modelos de check-list"
        descricao="Crie modelos diferentes para revisão, funilaria, motos…"
        acoes={<BotaoLink href="/ajustes/modelos/novo">Novo modelo</BotaoLink>}
      />
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {modelos.map((m) => (
          <li key={m.id}>
            <Link href={`/ajustes/modelos/${m.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
              <div>
                <p className="font-medium">{m.nome}</p>
                <p className="text-sm text-slate-500">{m.itens.length} itens</p>
              </div>
              {m.padrao && <Etiqueta cor="laranja">Padrão</Etiqueta>}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
