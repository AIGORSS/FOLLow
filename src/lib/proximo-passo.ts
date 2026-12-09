import type { StatusAtendimento } from "@/lib/tipos";
import type { StatusOrcamento } from "@/lib/orcamento";
import { moeda } from "@/lib/orcamento";

export type Aba = "resumo" | "orcamento" | "servico" | "entrega" | "historico";

export type ProximoPasso = {
  titulo: string;
  detalhe?: string;
  /** Link para outra tela (ex.: check-list, orçamento). */
  href?: string;
  /** Aba desta tela onde a ação acontece. */
  aba?: Aba;
  /** A ação é mudar a etapa: o botão abre o menu "Mudar etapa" do cabeçalho. */
  etapa?: boolean;
  rotulo?: string;
  tom: "acao" | "espera" | "feito" | "alerta";
};

export type SituacaoAtendimento = {
  id: string;
  status: StatusAtendimento;
  editor: boolean;
  /** "aguardando": enviado ao cliente pelo link e ainda não assinado (só alerta, não trava o fluxo). */
  checklist: "nenhum" | "rascunho" | "aguardando" | "assinado";
  orcamentos: { id: string; status: StatusOrcamento }[];
  tarefasServico: { total: number; abertas: number };
  pecasPendentes: number;
  saldo: number;
  checklistSaida: "nenhum" | "rascunho" | "assinado";
  /** A oficina exige a revisão final para "Pronto" e não há exceção autorizada. */
  revisaoObrigatoria?: boolean;
  /** Entregue e com o financeiro regularizado. */
  encerrada?: boolean;
  temResponsavel: boolean;
  /** Serviços adicionais sugeridos pela equipe que ainda não foram orçados nem descartados. */
  sugestoesPendentes?: number;
};

/** O que fazer agora neste atendimento — mostrado em destaque no topo da tela. */
export function proximoPasso(s: SituacaoAtendimento): ProximoPasso | null {
  const base = `/atendimentos/${s.id}`;
  if (s.status === "cancelado") return { titulo: "Atendimento cancelado", tom: "feito" };
  if (s.status === "entregue") {
    if (s.encerrada || !s.editor || s.saldo <= 0) return { titulo: s.encerrada ? "OS encerrada" : "Veículo entregue", detalhe: "Atendimento concluído.", tom: "feito" };
    return {
      titulo: "Receber o saldo",
      detalhe: `Veículo entregue, mas falta receber ${moeda(s.saldo)}. A OS fecha quando o saldo for quitado ou o crédito for autorizado.`,
      aba: "entrega", rotulo: "Registrar pagamento", tom: "alerta",
    };
  }

  if (s.checklist === "rascunho") {
    return s.editor
      ? { titulo: "Terminar o check-list de entrada", detalhe: "Falta concluir e colher a assinatura do cliente.", href: `${base}/checklist`, rotulo: "Continuar check-list", tom: "acao" }
      : { titulo: "Check-list de entrada em andamento", tom: "espera" };
  }

  const rascunho = s.orcamentos.find((o) => o.status === "rascunho");
  const enviado = s.orcamentos.find((o) => o.status === "enviado");
  const aprovado = s.orcamentos.some((o) => o.status === "aprovado" || o.status === "aprovado_parcial");

  const recusado = s.orcamentos.some((o) => o.status === "recusado");

  if (s.editor) {
    if (s.sugestoesPendentes && !enviado && !aprovado) {
      return {
        titulo: "Orçar os achados do diagnóstico",
        detalhe: `${s.sugestoesPendentes === 1 ? "1 achado registrado" : `${s.sugestoesPendentes} achados registrados`} pela equipe. Envie para o orçamento e defina os preços.`,
        aba: "orcamento", rotulo: "Ver achados", tom: "acao",
      };
    }
    if (s.sugestoesPendentes && !enviado) {
      return {
        titulo: s.sugestoesPendentes === 1 ? "Orçar o serviço adicional sugerido" : `Orçar ${s.sugestoesPendentes} serviços adicionais sugeridos`,
        detalhe: "A equipe encontrou algo fora do autorizado. Inclua no orçamento ou descarte com o motivo.",
        aba: "orcamento", rotulo: "Ver sugestões", tom: "alerta",
      };
    }
    if (rascunho) return { titulo: "Enviar o orçamento ao cliente", detalhe: "O orçamento está em rascunho.", href: `${base}/orcamento/${rascunho.id}`, rotulo: "Abrir orçamento", tom: "acao" };
    if (enviado) return { titulo: "Aguardando o cliente aprovar o orçamento", detalhe: "Se ele demorar, reenvie o link pelo WhatsApp.", href: `${base}/orcamento/${enviado.id}`, rotulo: "Ver orçamento", tom: "espera" };
    if (!aprovado && recusado && !["pronto", "controle_qualidade"].includes(s.status)) {
      return {
        titulo: "Orçamento recusado",
        detalhe: "Faça uma nova versão ou devolva o carro sem cobrança (mude a etapa para Pronto para retirada).",
        aba: "orcamento", rotulo: "Ver orçamento", tom: "alerta",
      };
    }
    if (!aprovado && ["recebido", "em_diagnostico"].includes(s.status)) {
      return { titulo: "Montar o orçamento", detalhe: "Depois do diagnóstico, monte e envie o orçamento.", aba: "orcamento", rotulo: "Ir para orçamento", tom: "acao" };
    }
  } else if (enviado) {
    return { titulo: "Aguardando aprovação do cliente", tom: "espera" };
  }

  if (s.status === "pronto") {
    if (!s.editor) return { titulo: "Pronto para retirada", tom: "feito" };
    if (!aprovado && s.saldo <= 0) {
      return { titulo: "Devolver o veículo", detalhe: "Nenhum serviço foi aprovado: a entrega é sem cobrança e encerra a OS.", aba: "entrega", rotulo: "Registrar entrega", tom: "acao" };
    }
    if (s.saldo > 0) return { titulo: "Receber o pagamento", detalhe: `Falta receber ${moeda(s.saldo)}.`, aba: "entrega", rotulo: "Registrar pagamento", tom: "acao" };
    if (s.checklistSaida === "nenhum" || s.checklistSaida === "rascunho") {
      return { titulo: "Fazer o check-list de saída", detalhe: "Recomendado antes de entregar o carro.", aba: "entrega", rotulo: "Check-list de saída", tom: "acao" };
    }
    return { titulo: "Entregar o veículo", detalhe: "Tudo pago e conferido.", aba: "entrega", rotulo: "Registrar entrega", tom: "acao" };
  }

  if (s.pecasPendentes > 0 && s.editor) {
    return { titulo: `Receber ${s.pecasPendentes === 1 ? "1 peça" : `${s.pecasPendentes} peças`}`, detalhe: "Marque cada peça quando chegar.", aba: "servico", rotulo: "Ver peças", tom: "alerta" };
  }

  if (s.status === "controle_qualidade" && s.editor && s.revisaoObrigatoria && s.checklistSaida !== "assinado") {
    return {
      titulo: "Fazer a revisão final",
      detalhe: "O check-list de saída assinado é obrigatório para o carro ficar Pronto para retirada.",
      aba: "entrega", rotulo: "Check-list de saída", tom: "acao",
    };
  }

  if (s.status === "controle_qualidade") {
    return { titulo: "Conferir o serviço", detalhe: "Depois da conferência, mude para \"Pronto para retirada\".", aba: "resumo", etapa: true, rotulo: "Mudar etapa", tom: "acao" };
  }

  if (s.tarefasServico.total > 0) {
    const feitas = s.tarefasServico.total - s.tarefasServico.abertas;
    if (s.tarefasServico.abertas === 0) {
      return { titulo: "Serviço concluído", detalhe: "Mande para o controle de qualidade.", aba: "resumo", etapa: true, rotulo: "Mudar etapa", tom: "acao" };
    }
    if (!s.temResponsavel && s.editor) {
      return { titulo: "Definir o mecânico responsável", detalhe: `${feitas} de ${s.tarefasServico.total} tarefas feitas.`, aba: "servico", rotulo: "Atribuir tarefas", tom: "alerta" };
    }
    return { titulo: "Serviço em andamento", detalhe: `${feitas} de ${s.tarefasServico.total} tarefas feitas.`, aba: "servico", rotulo: "Ver tarefas", tom: "espera" };
  }

  return null;
}
