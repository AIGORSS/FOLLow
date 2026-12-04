"use client";
import { Campo } from "@/components/ui";
import { FormCatalogo } from "@/components/catalogo";

export function FormPeca(props: { id: string | null; inicial: Record<string, string>; somenteLeitura?: boolean; margem: string }) {
  const { margem, ...resto } = props;
  return (
    <FormCatalogo tabela="pecas" {...resto} campos={(v, e) => (
      <>
        <Campo rotulo="Descrição" name="descricao" required defaultValue={v.descricao} erro={e.descricao} className="sm:col-span-2" placeholder="Ex.: Pastilha de freio dianteira" />
        <Campo rotulo="Código" name="codigo" defaultValue={v.codigo} erro={e.codigo} />
        <Campo rotulo="Marca" name="marca" defaultValue={v.marca} erro={e.marca} />
        <Campo rotulo="Custo (R$)" name="custo" required inputMode="decimal" defaultValue={v.custo} erro={e.custo} placeholder="0,00" />
        <Campo rotulo="Preço de venda (R$)" name="preco_venda" inputMode="decimal" defaultValue={v.preco_venda} erro={e.preco_venda}
          dica={`Em branco: custo + margem padrão de ${margem}%`} />
        <Campo rotulo="Estoque mínimo" name="estoque_minimo" inputMode="decimal" defaultValue={v.estoque_minimo} erro={e.estoque_minimo} />
      </>
    )} />
  );
}
