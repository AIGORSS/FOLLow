import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil } from "@/lib/sessao";
import { origemAtual } from "@/lib/origem";
import { PRAZOS_PADRAO } from "@/lib/privacidade";
import { Cabecalho, Cartao, CabecalhoPainel } from "@/components/ui";
import { FormPrivacidade, RemoverFotosVencidas } from "./form";

export const metadata: Metadata = { title: "Privacidade (LGPD)" };

export default async function PaginaPrivacidade() {
  const { supabase, perfil } = await exigirPerfil();
  if (perfil.papel !== "admin") redirect("/ajustes");
  const [{ data: o }, { data: vencidas }, origem] = await Promise.all([
    supabase.from("oficinas")
      .select("privacidade_contato, retencao_midia_meses, validade_links_dias, anonimizar_inativos_anos")
      .eq("id", perfil.oficina_id).single(),
    supabase.rpc("midias_vencidas", { p_oficina: perfil.oficina_id, p_limite: 1000 }),
    origemAtual(),
  ]);
  const politica = `${origem}/privacidade/${perfil.oficina_id}`;

  return (
    <>
      <Cabecalho titulo="Privacidade (LGPD)" descricao="Prazos de guarda, contato do titular e política de privacidade da oficina" />
      <div className="flex flex-col gap-4">
        <Cartao>
          <FormPrivacidade inicial={{
            privacidade_contato: o?.privacidade_contato ?? "",
            retencao_midia_meses: String(o?.retencao_midia_meses ?? PRAZOS_PADRAO.retencao_midia_meses),
            validade_links_dias: String(o?.validade_links_dias ?? PRAZOS_PADRAO.validade_links_dias),
            anonimizar_inativos_anos: String(o?.anonimizar_inativos_anos ?? PRAZOS_PADRAO.anonimizar_inativos_anos),
          }} />
        </Cartao>

        <Cartao className="flex flex-col gap-2">
          <CabecalhoPainel titulo="Política de privacidade" icone="nota" tom="marca" className="mb-0" />
          <p className="text-sm text-slate-600">
            Página pública, montada com os dados e prazos acima. Ela aparece no rodapé do check-list, do orçamento e do acompanhamento.
          </p>
          <Link href={politica} target="_blank" className="alvo-toque break-all text-sm font-semibold text-marca-700 hover:underline">{politica}</Link>
        </Cartao>

        <Cartao className="flex flex-col gap-2">
          <CabecalhoPainel titulo="Fotos e vídeos vencidos" icone="camera" tom="ambar" className="mb-0" />
          <p className="text-sm text-slate-600">
            O sistema remove sozinho, todo dia, as fotos e vídeos dos atendimentos entregues há mais que o prazo (quando a rotina
            diária do servidor está configurada). Atendimentos com &quot;Manter fotos&quot; marcado ficam de fora. A assinatura do
            check-list e os registros do serviço continuam.
          </p>
          <RemoverFotosVencidas arquivos={(vencidas ?? []).length} />
        </Cartao>

        <Cartao className="flex flex-col gap-2 text-sm text-slate-700">
          <CabecalhoPainel titulo="O que já é feito automaticamente" icone="check" tom="verde" className="mb-0" />
          <ul className="list-disc space-y-1 pl-5">
            <li>Os links do cliente deixam de abrir depois da validade. No atendimento, &quot;Trocar link&quot; gera um novo a qualquer momento.</li>
            <li>Clientes sem atendimento há mais que o prazo são anonimizados: somem nome, contatos e observações; ficam os números para os relatórios.</li>
            <li>Na ficha do cliente: baixar os dados dele (pedido de acesso) e anonimizar (pedido de exclusão).</li>
            <li>Promoções só para quem aceitou, com a data do consentimento na ficha do cliente.</li>
          </ul>
          <CabecalhoPainel titulo="Se houver vazamento de dados" icone="alerta" tom="vermelho" className="mt-2 mb-0" />
          <p>
            Avise a ANPD e os clientes afetados em até 3 dias úteis (Resolução ANPD 15/2024), dizendo o que vazou, o risco e o que
            foi feito. Troque as senhas da equipe e fale com o suporte do AutoSyn.
          </p>
        </Cartao>
      </div>
    </>
  );
}
