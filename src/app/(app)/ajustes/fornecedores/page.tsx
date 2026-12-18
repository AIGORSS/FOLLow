import Link from "next/link";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { formatarTelefone } from "@/lib/validacao";
import { BotaoLink, Cabecalho, Etiqueta, IconeLinha, Vazio } from "@/components/ui";
import { Icone } from "@/components/icone";

export const metadata: Metadata = { title: "Fornecedores" };

export default async function PaginaFornecedores() {
  const { supabase, perfil } = await exigirPerfil();
  const { data } = await supabase.from("fornecedores").select("id, nome, contato, telefone, prazo_medio_dias, ativo").order("nome");
  const itens = data ?? [];
  return (
    <>
      <Link href="/ajustes" className="alvo-toque mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">← Ajustes</Link>
      <Cabecalho titulo="Fornecedores" descricao="Para cotar peças e comparar preço e prazo"
        acoes={podeEditarCadastros(perfil.papel) && <BotaoLink href="/ajustes/fornecedores/novo">Novo fornecedor</BotaoLink>} />
      {itens.length === 0 ? <Vazio titulo="Nenhum fornecedor cadastrado" /> : (
        <ul className="divide-y divide-slate-100 overflow-hidden painel">
          {itens.map((f) => (
            <li key={f.id}>
              <Link href={`/ajustes/fornecedores/${f.id}`} className="linha-lista">
                <IconeLinha icone="caixa" tom="ambar" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{f.nome}</p>
                  <p className="truncate text-sm text-slate-500">
                    {[f.contato, formatarTelefone(f.telefone), f.prazo_medio_dias != null ? `${f.prazo_medio_dias} dia(s)` : null].filter(Boolean).join(" · ") || "—"}
                  </p>
                </div>
                {!f.ativo && <Etiqueta>Inativo</Etiqueta>}
                <Icone nome="seta" className="seta-linha" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
