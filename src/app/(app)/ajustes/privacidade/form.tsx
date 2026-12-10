"use client";
import { useActionState } from "react";
import { removerFotosVencidas, salvarPrivacidade } from "./actions";
import { Alerta, Campo } from "@/components/ui";
import { BotaoConfirmar, BotaoEnviar } from "@/components/botao-enviar";

export function FormPrivacidade({ inicial }: { inicial: Record<string, string> }) {
  const [estado, acao] = useActionState(salvarPrivacidade, { valores: inicial });
  const v = estado.valores ?? inicial;
  const e = estado.campos ?? {};
  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
      <Campo rotulo="Contato para privacidade" name="privacidade_contato" defaultValue={v.privacidade_contato} erro={e.privacidade_contato}
        placeholder="privacidade@suaoficina.com.br ou WhatsApp"
        dica="Por onde o cliente pede acesso, correção ou exclusão dos dados. Vazio: usa o e-mail ou telefone da oficina." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Campo rotulo="Guardar fotos e vídeos (meses)" name="retencao_midia_meses" inputMode="numeric" defaultValue={v.retencao_midia_meses}
          erro={e.retencao_midia_meses} dica="Contados da entrega. Sugerido: 12." />
        <Campo rotulo="Links do cliente valem (dias)" name="validade_links_dias" inputMode="numeric" defaultValue={v.validade_links_dias}
          erro={e.validade_links_dias} dica="Depois da entrega ou do horário marcado. Sugerido: 90." />
        <Campo rotulo="Anonimizar clientes inativos (anos)" name="anonimizar_inativos_anos" inputMode="numeric" defaultValue={v.anonimizar_inativos_anos}
          erro={e.anonimizar_inativos_anos} dica="Sem atendimento nesse tempo. Sugerido: 5. 0 desliga." />
      </div>
      <div><BotaoEnviar>Salvar</BotaoEnviar></div>
    </form>
  );
}

export function RemoverFotosVencidas({ arquivos }: { arquivos: number }) {
  const [estado, acao] = useActionState(removerFotosVencidas, {});
  return (
    <form action={acao} className="flex flex-col gap-3">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
      <p className="text-sm text-slate-600">
        {arquivos
          ? `${arquivos >= 1000 ? "Mais de 1.000" : arquivos} arquivo(s) passaram do prazo de guarda.`
          : "Nenhuma foto ou vídeo passou do prazo de guarda."}
      </p>
      {arquivos > 0 && (
        <div>
          <BotaoConfirmar mensagem="Remover agora as fotos e vídeos com prazo vencido? Isso não pode ser desfeito.">
            Remover fotos vencidas
          </BotaoConfirmar>
        </div>
      )}
    </form>
  );
}
