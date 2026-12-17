import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil } from "@/lib/sessao";
import type { ModeloChecklist } from "@/lib/tipos";
import { MODELOS_PRONTOS } from "@/lib/checklist";
import { TIPOS_VEICULO } from "@/lib/tipos";
import { BotaoLink, Cabecalho, CabecalhoPainel, Etiqueta, IconeLinha } from "@/components/ui";
import { Icone } from "@/components/icone";

export const metadata: Metadata = { title: "Modelos de check-list" };

export default async function PaginaModelos() {
  const { supabase, perfil } = await exigirPerfil();
  if (perfil.papel !== "admin") redirect("/ajustes");
  const { data } = await supabase.from("checklist_modelos").select("id, nome, itens, padrao, tipo_veiculo").order("nome");
  const modelos = (data ?? []) as ModeloChecklist[];
  return (
    <>
      <Cabecalho
        titulo="Modelos de check-list"
        descricao="Crie modelos diferentes para revisão, funilaria, motos…"
        acoes={<BotaoLink href="/ajustes/modelos/novo">Novo modelo</BotaoLink>}
      />
      <ul className="divide-y divide-slate-100 overflow-hidden painel">
        {modelos.map((m) => (
          <li key={m.id}>
            <Link href={`/ajustes/modelos/${m.id}`} className="linha-lista">
                <IconeLinha icone="check" tom="verde" />
              <div>
                <p className="font-medium">{m.nome}</p>
                <p className="text-sm text-slate-500">
                  {m.itens.length} itens
                  {m.tipo_veiculo ? ` · só para ${TIPOS_VEICULO.find((t) => t.valor === m.tipo_veiculo)?.rotulo.toLowerCase()}` : ""}
                </p>
              </div>
              {m.padrao && <Etiqueta cor="laranja">Padrão</Etiqueta>}
              <Icone nome="seta" className="seta-linha" />
              </Link>
          </li>
        ))}
      </ul>

      <CabecalhoPainel titulo="Modelos prontos" icone="nota" tom="violeta" className="mb-2 mt-8" />
      <p className="mb-3 text-sm text-slate-600">
        Comece de um modelo por tipo de serviço. Itens com medição (ex.: sulco do pneu em mm) marcam
        Atenção ou Problema sozinhos conforme o valor digitado.
      </p>
      <div className="min-w-0 flex-1 flex flex-wrap gap-2">
        {MODELOS_PRONTOS.filter((p) => !modelos.some((m) => m.nome.toLowerCase() === p.nome.toLowerCase())).map((p) => (
          <Link key={p.id} href={`/ajustes/modelos/novo?pronto=${p.id}`}
            className="botao-3d botao-3d-claro inline-flex min-h-10 items-center rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold hover:bg-slate-100">
            + {p.nome}
          </Link>
        ))}
      </div>
    </>
  );
}
