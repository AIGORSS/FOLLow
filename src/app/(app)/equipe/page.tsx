import type { Metadata } from "next";
import { exigirPerfil } from "@/lib/sessao";
import { NOMES_PAPEIS, type Convite, type Perfil } from "@/lib/tipos";
import { Botao, Cabecalho, Cartao, Etiqueta, CabecalhoPainel } from "@/components/ui";
import { cancelarConvite } from "./actions";
import { FormConvite, FormMembro } from "./forms";
import { PADRAO_ATENDENTE, PERMISSOES, permissoesDe } from "@/lib/permissoes";

export const metadata: Metadata = { title: "Equipe" };

export default async function PaginaEquipe() {
  const { supabase, perfil } = await exigirPerfil();
  const admin = perfil.papel === "admin";

  const [{ data: membros }, { data: convites }] = await Promise.all([
    supabase.from("perfis").select("id, nome, email, papel, ativo, comissao_pct, pode_ver_financeiro, pode_ver_indicadores, pode_editar_precos, pode_excluir_lancamentos").order("nome"),
    admin
      ? supabase.from("convites").select("id, email, nome, papel, expira_em, aceito_em").is("aceito_em", null).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  return (
    <>
      <Cabecalho titulo="Equipe" descricao="Quem tem acesso ao sistema da oficina" />

      {admin && (
        <Cartao className="mb-6">
          <CabecalhoPainel titulo="Convidar pessoa" icone="conversa" tom="marca" />
          <FormConvite />
          {!!convites?.length && (
            <div className="mt-6 border-t border-slate-100 pt-4">
              <h3 className="mb-2 text-sm font-semibold text-slate-700">Convites pendentes</h3>
              <ul className="divide-y divide-slate-100">
                {(convites as Convite[]).map((c) => {
                  const expirado = new Date(c.expira_em) < new Date();
                  return (
                    <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span className="min-w-0 truncate">
                        {c.nome ? `${c.nome} · ` : ""}{c.email} · {NOMES_PAPEIS[c.papel]}{" "}
                        {expirado && <Etiqueta cor="vermelho">expirado</Etiqueta>}
                      </span>
                      <form action={cancelarConvite}>
                        <input type="hidden" name="id" value={c.id} />
                        <Botao variante="fantasma" className="min-h-9 py-1.5 text-xs">Cancelar</Botao>
                      </form>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </Cartao>
      )}

      <ul className="flex flex-col gap-3">
        {((membros ?? []) as Perfil[]).map((m) => (
          <li key={m.id}>
            <Cartao className={`flex flex-col gap-3 ${admin && m.papel === "atendente" && m.id !== perfil.id ? "" : "sm:flex-row sm:items-center sm:justify-between"}`}>
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {m.nome} {m.id === perfil.id && <span className="text-sm text-slate-500">(você)</span>}
                </p>
                <p className="truncate text-sm text-slate-500">{m.email}</p>
                <div className="mt-1 flex gap-2">
                  <Etiqueta cor="laranja">{NOMES_PAPEIS[m.papel]}</Etiqueta>
                  {!m.ativo && <Etiqueta cor="vermelho">Inativo</Etiqueta>}
                  {Number(m.comissao_pct) > 0 && <Etiqueta>Comissão {Number(m.comissao_pct).toLocaleString("pt-BR")}%</Etiqueta>}
                  {m.papel === "atendente" && !admin && PERMISSOES.filter((p) => !permissoesDe(m)[p.chave]).map((p) => (
                    <Etiqueta key={p.chave}>Sem: {p.rotulo.toLowerCase()}</Etiqueta>
                  ))}
                </div>
              </div>
              {admin && m.id !== perfil.id && <FormMembro id={m.id} papel={m.papel} ativo={m.ativo} comissao={Number(m.comissao_pct ?? 0)}
                permissoes={Object.fromEntries(PERMISSOES.map((p) => [p.coluna, m[p.coluna] ?? PADRAO_ATENDENTE[p.coluna]])) as Record<(typeof PERMISSOES)[number]["coluna"], boolean>} />}
            </Cartao>
          </li>
        ))}
      </ul>
    </>
  );
}
