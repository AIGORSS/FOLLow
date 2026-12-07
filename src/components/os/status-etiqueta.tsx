import { NOMES_STATUS, type StatusAtendimento } from "@/lib/tipos";

/**
 * Cada etapa tem cor E ícone próprios: quem não distingue cores (ou vê a tela no sol)
 * reconhece a etapa pelo desenho e pelo texto.
 */
export const ICONE_STATUS: Record<StatusAtendimento, string> = {
  recebido: "M3 13h4l2 3h6l2-3h4M5 5h14l2 8v6H3v-6z",
  em_diagnostico: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  aguardando_aprovacao: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  aguardando_pecas: "M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8",
  em_execucao: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z",
  controle_qualidade: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4",
  pronto: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
  entregue: "M5 21V4h11l-2 4 2 4H5",
  cancelado: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 9l6 6M15 9l-6 6",
};

export const COR_STATUS: Record<StatusAtendimento, string> = {
  recebido: "bg-slate-100 text-slate-700",
  em_diagnostico: "bg-sky-100 text-sky-800",
  aguardando_aprovacao: "bg-amber-100 text-amber-800",
  aguardando_pecas: "bg-violet-100 text-violet-800",
  em_execucao: "bg-marca-100 text-marca-700",
  controle_qualidade: "bg-sky-100 text-sky-800",
  pronto: "bg-green-100 text-green-800",
  entregue: "bg-slate-100 text-slate-600",
  cancelado: "bg-red-100 text-red-800",
};

export function IconeStatus({ status, className = "h-3.5 w-3.5" }: { status: StatusAtendimento; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONE_STATUS[status]} />
    </svg>
  );
}

/** Etiqueta da etapa do atendimento, igual em todas as telas. `atrasado` deixa vermelha e avisa no texto. */
export function StatusEtiqueta({ status, atrasado = false }: { status: StatusAtendimento; atrasado?: boolean }) {
  const cor = atrasado ? "bg-red-100 text-red-800" : COR_STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${cor}`}>
      <IconeStatus status={status} />
      {NOMES_STATUS[status]}{atrasado && " · atrasado"}
    </span>
  );
}
