"use client";
import { AreaTexto, Campo } from "@/components/ui";
import { FormCatalogo } from "@/components/catalogo";

export function FormFornecedor(props: { id: string | null; inicial: Record<string, string>; somenteLeitura?: boolean }) {
  return (
    <FormCatalogo tabela="fornecedores" {...props} campos={(v, e) => (
      <>
        <Campo rotulo="Nome" name="nome" required defaultValue={v.nome} erro={e.nome} className="sm:col-span-2" placeholder="Ex.: Auto Peças Centro" />
        <Campo rotulo="Pessoa de contato" name="contato" defaultValue={v.contato} erro={e.contato} />
        <Campo rotulo="Telefone / WhatsApp" name="telefone" type="tel" defaultValue={v.telefone} erro={e.telefone}
          dica="Usado no botão “Pedir cotação” pelo WhatsApp" />
        <Campo rotulo="E-mail" name="email" type="email" defaultValue={v.email} erro={e.email} />
        <Campo rotulo="Prazo médio de entrega (dias)" name="prazo_medio_dias" inputMode="numeric" defaultValue={v.prazo_medio_dias} erro={e.prazo_medio_dias} />
        <AreaTexto rotulo="Observações" name="observacoes" rows={3} defaultValue={v.observacoes} erro={e.observacoes} className="sm:col-span-2" />
      </>
    )} />
  );
}
