"use client";
import { AreaTexto, Campo } from "@/components/ui";
import { FormCatalogo } from "@/components/catalogo";
import { PRECO_TRAVADO as TRAVADO } from "@/lib/permissoes";
import { GRUPOS_PADRAO } from "@/lib/diagnostico";

export function FormServico(props: { id: string | null; inicial: Record<string, string>; somenteLeitura?: boolean; travarPrecos?: boolean }) {
  const { travarPrecos, ...resto } = props;
  return (
    <FormCatalogo tabela="servicos_catalogo" {...resto} campos={(v, e) => (
      <>
        <Campo rotulo="Nome do serviço" name="nome" required defaultValue={v.nome} erro={e.nome} className="sm:col-span-2" placeholder="Ex.: Troca de óleo e filtro" />
        <Campo rotulo="Grupo (opcional)" name="grupo" list="grupos-servico" maxLength={60} defaultValue={v.grupo} erro={e.grupo} placeholder="Ex.: Suspensão" />
        <Campo rotulo="Subgrupo (opcional)" name="subgrupo" list="subgrupos-servico" maxLength={60} defaultValue={v.subgrupo} erro={e.subgrupo} placeholder="Ex.: Bieletas" />
        <datalist id="grupos-servico">{GRUPOS_PADRAO.map((g) => <option key={g.nome} value={g.nome} />)}</datalist>
        <datalist id="subgrupos-servico">{[...new Set(GRUPOS_PADRAO.flatMap((g) => g.subgrupos))].map((s) => <option key={s} value={s} />)}</datalist>
        <Campo rotulo="Valor da mão de obra (R$)" name="valor" required inputMode="decimal" defaultValue={v.valor} erro={e.valor} placeholder="0,00"
          readOnly={travarPrecos} dica={travarPrecos ? TRAVADO : undefined} />
        <Campo rotulo="Tempo padrão (minutos)" name="tempo_minutos" inputMode="numeric" defaultValue={v.tempo_minutos} erro={e.tempo_minutos} />
        <AreaTexto rotulo="Explicação para o cliente (opcional)" name="explicacao" maxLength={500} defaultValue={v.explicacao} erro={e.explicacao} className="sm:col-span-2"
          placeholder="Ex.: O óleo lubrifica o motor. Velho, ele perde a proteção e o motor desgasta mais rápido."
          dica="Aparece no orçamento do cliente, em “O que é isso?”. Use palavras simples." />
      </>
    )} />
  );
}
