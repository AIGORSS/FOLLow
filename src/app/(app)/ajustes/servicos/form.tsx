"use client";
import { Campo } from "@/components/ui";
import { FormCatalogo } from "@/components/catalogo";

export function FormServico(props: { id: string | null; inicial: Record<string, string>; somenteLeitura?: boolean }) {
  return (
    <FormCatalogo tabela="servicos_catalogo" {...props} campos={(v, e) => (
      <>
        <Campo rotulo="Nome do serviço" name="nome" required defaultValue={v.nome} erro={e.nome} className="sm:col-span-2" placeholder="Ex.: Troca de óleo e filtro" />
        <Campo rotulo="Valor da mão de obra (R$)" name="valor" required inputMode="decimal" defaultValue={v.valor} erro={e.valor} placeholder="0,00" />
        <Campo rotulo="Tempo padrão (minutos)" name="tempo_minutos" inputMode="numeric" defaultValue={v.tempo_minutos} erro={e.tempo_minutos} />
      </>
    )} />
  );
}
