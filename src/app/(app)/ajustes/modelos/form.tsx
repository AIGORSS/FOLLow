"use client";
import { useActionState } from "react";
import { excluirModelo, salvarModelo } from "../actions";
import type { EstadoForm } from "@/lib/tipos";
import { Alerta, AreaTexto, Campo, Selecao } from "@/components/ui";
import { TIPOS_VEICULO } from "@/lib/tipos";
import { BotaoConfirmar, BotaoEnviar } from "@/components/botao-enviar";

export function FormModelo({ id, inicial }: { id: string | null; inicial: Record<string, string> }) {
  const [estado, acao] = useActionState<EstadoForm, FormData>(salvarModelo.bind(null, id), { valores: inicial });
  const v = estado.valores ?? inicial;
  const e = estado.campos ?? {};
  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      <Campo rotulo="Nome do modelo" name="nome" required placeholder="Ex.: Funilaria" defaultValue={v.nome} erro={e.nome} />
      <Selecao rotulo="Tipo de veículo" name="tipo_veiculo" defaultValue={v.tipo_veiculo ?? ""}
        dica="Em novos atendimentos, o modelo só é sugerido para esse tipo. Uma moto, por exemplo, recebe o modelo de moto em vez do padrão.">
        <option value="">Qualquer tipo</option>
        {TIPOS_VEICULO.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
      </Selecao>
      <AreaTexto
        rotulo="Itens"
        name="itens"
        rows={18}
        defaultValue={v.itens}
        erro={e.itens}
        dica='Um item por linha, no formato "Categoria: Item". Linhas sem categoria usam a da linha anterior. Para medir, termine com a unidade e os limites entre colchetes, ex.: "Pneus: Dianteiro esquerdo [mm min 1,6 atenção 3]". Para escolher as respostas, use {presença} (Presente/Ausente), {sem ausente} ou {todas}; sem isso, acessórios e documentos já usam Presente/Ausente, e fluidos, luzes e medições não têm Ausente.'
        className="font-mono"
      />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="padrao" defaultChecked={v.padrao === "on"} className="h-4 w-4 accent-marca-600" />
        Usar como modelo padrão em novos atendimentos
      </label>
      <div className="flex justify-end"><BotaoEnviar>Salvar modelo</BotaoEnviar></div>
    </form>
  );
}

export function ExcluirModelo({ id }: { id: string }) {
  const [estado, acao] = useActionState<EstadoForm, FormData>(excluirModelo.bind(null, id), {});
  return (
    <form action={acao} className="flex flex-col items-start gap-3">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      <BotaoConfirmar mensagem="Excluir este modelo? Check-lists já feitos não são afetados.">Excluir modelo</BotaoConfirmar>
    </form>
  );
}
