import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icone, type NomeIcone } from "@/components/icone";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const variantes = {
  primario: "botao-3d-primario bg-marca-600 text-white disabled:bg-marca-500/60",
  secundario: "botao-3d-claro bg-white text-slate-800 border border-slate-200 hover:bg-slate-50",
  perigo: "botao-3d-claro bg-white text-red-700 border border-red-300 hover:bg-red-50",
  fantasma: "text-slate-700 hover:bg-slate-100",
};
type Variante = keyof typeof variantes;
const baseBotao =
  "botao-3d inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold min-h-11 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-600";

/** Se a tela pede outra cor de fundo (ex.: verde em "Concluir"), ela vence a cor padrão da variante. */
function classesBotao(variante: Variante, className?: string) {
  const v = className && /(^|\s)bg-(?!marca-600)[a-z]+-\d/.test(className)
    ? variantes[variante].replace(/(^|\s)(hover:|disabled:)?bg-[^\s]+/g, "")
    : variantes[variante];
  return cx(baseBotao, v, className);
}

export function Botao({
  variante = "primario", className, ...props
}: ComponentProps<"button"> & { variante?: Variante }) {
  return <button className={classesBotao(variante, className)} {...props} />;
}

export function BotaoLink({
  variante = "primario", className, ...props
}: ComponentProps<typeof Link> & { variante?: Variante }) {
  return <Link className={classesBotao(variante, className)} {...props} />;
}

const baseInput =
  "campo-moderno w-full px-3 py-2.5 text-base sm:text-sm min-h-11";

type CampoBase = { rotulo: string; erro?: string; dica?: string; className?: string };

function Envolver({ rotulo, erro, dica, id, children, className }: CampoBase & { id: string; children: ReactNode }) {
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-slate-700">{rotulo}</label>
      {children}
      {erro ? (
        <p id={`${id}-erro`} className="text-sm text-red-700">{erro}</p>
      ) : dica ? (
        <p className="text-xs text-slate-500">{dica}</p>
      ) : null}
    </div>
  );
}

export function Campo({ rotulo, erro, dica, className, id, name, ...props }: CampoBase & ComponentProps<"input">) {
  const campoId = id ?? name ?? rotulo;
  return (
    <Envolver rotulo={rotulo} erro={erro} dica={dica} id={campoId} className={className}>
      <input
        id={campoId}
        name={name}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${campoId}-erro` : undefined}
        className={cx(baseInput, erro ? "border-red-400" : "")}
        {...props}
      />
    </Envolver>
  );
}

export function Selecao({ rotulo, erro, dica, className, id, name, children, ...props }: CampoBase & ComponentProps<"select">) {
  const campoId = id ?? name ?? rotulo;
  return (
    <Envolver rotulo={rotulo} erro={erro} dica={dica} id={campoId} className={className}>
      <select id={campoId} name={name} className={cx(baseInput, erro ? "border-red-400" : "")} {...props}>
        {children}
      </select>
    </Envolver>
  );
}

export function AreaTexto({ rotulo, erro, dica, className, id, name, ...props }: CampoBase & ComponentProps<"textarea">) {
  const campoId = id ?? name ?? rotulo;
  return (
    <Envolver rotulo={rotulo} erro={erro} dica={dica} id={campoId} className={className}>
      <textarea id={campoId} name={name} rows={3} className={cx(baseInput, erro ? "border-red-400" : "")} {...props} />
    </Envolver>
  );
}

export function Cartao({ className, ...props }: ComponentProps<"div">) {
  return <div className={cx("painel p-4 sm:p-6", className)} {...props} />;
}

export type TomPainel = "marca" | "verde" | "ambar" | "vermelho" | "violeta" | "grafite";

/** Cabeçalho dos painéis: ícone em chip colorido, título, contador em selo e atalho à direita. */
export function CabecalhoPainel({
  titulo, icone, tom = "marca", contagem, descricao, acao, acoes, className,
}: {
  titulo: string;
  icone?: NomeIcone;
  tom?: TomPainel;
  contagem?: number;
  descricao?: ReactNode;
  acao?: { href: string; rotulo: string; discreta?: boolean };
  /** Botões à direita (no lugar do atalho). */
  acoes?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx(!className?.includes("mb-") && "mb-4", "flex flex-wrap items-center gap-3", className)}>
      {icone && <span aria-hidden className={`chip-painel chip-${tom}`}><Icone nome={icone} className="h-[18px] w-[18px]" /></span>}
      <div className="min-w-0 flex-1">
        <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold leading-tight tracking-tight">
          {titulo}
          {contagem != null && contagem > 0 && (
            <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-700">{contagem}</span>
          )}
        </h2>
        {descricao && <p className="mt-0.5 text-xs text-slate-500">{descricao}</p>}
      </div>
      {acoes && <div className="flex shrink-0 flex-wrap justify-end gap-2">{acoes}</div>}
      {acao && (
        <Link href={acao.href}
          className={cx("inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-semibold transition-colors",
            acao.discreta ? "text-slate-500 hover:bg-slate-100 hover:text-slate-700" : "bg-marca-50 text-marca-700 hover:bg-marca-100")}>
          {acao.rotulo}{!acao.discreta && <Icone nome="seta" className="h-3.5 w-3.5" />}
        </Link>
      )}
    </div>
  );
}

const TINTAS: Record<TomPainel, string> = {
  marca: "bg-marca-50 text-marca-600",
  verde: "bg-green-50 text-green-600",
  ambar: "bg-amber-50 text-amber-600",
  vermelho: "bg-red-50 text-red-600",
  violeta: "bg-violet-50 text-violet-600",
  grafite: "bg-slate-100 text-slate-500",
};

/** Ícone suave (quadrado arredondado tingido) para o início de linhas de lista. */
export function IconeLinha({ icone, tom = "grafite", className }: { icone: NomeIcone; tom?: TomPainel; className?: string }) {
  return (
    <span aria-hidden className={cx("inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", TINTAS[tom], className)}>
      <Icone nome={icone} className="h-5 w-5" />
    </span>
  );
}

export function Cabecalho({ titulo, descricao, acoes }: { titulo: string; descricao?: string; acoes?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{titulo}</h1>
        {descricao && <p className="mt-1 text-sm text-slate-600">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  );
}

export function Alerta({ tipo = "erro", children }: { tipo?: "erro" | "sucesso" | "info"; children: ReactNode }) {
  const cores = {
    erro: { caixa: "border-red-200 bg-red-50 text-red-800", icone: "alerta" as const, chip: "text-red-600" },
    sucesso: { caixa: "border-green-200 bg-green-50 text-green-800", icone: "check" as const, chip: "text-green-600" },
    info: { caixa: "border-sky-200 bg-sky-50 text-sky-900", icone: "nota" as const, chip: "text-sky-600" },
  }[tipo];
  return (
    <div role={tipo === "erro" ? "alert" : "status"} className={cx("flex items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-sm", cores.caixa)}>
      <span aria-hidden className={cx("mt-px inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/70", cores.chip)}>
        <Icone nome={cores.icone} className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 self-center">{children}</div>
    </div>
  );
}

export function Etiqueta({ children, cor = "cinza" }: { children: ReactNode; cor?: "cinza" | "laranja" | "verde" | "vermelho" }) {
  const cores = {
    cinza: "bg-slate-100 text-slate-700",
    laranja: "bg-marca-100 text-marca-700",
    verde: "bg-green-100 text-green-800",
    vermelho: "bg-red-100 text-red-800",
  };
  return <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", cores[cor])}>{children}</span>;
}

export function Vazio({ titulo, children, icone = "caixa" }: { titulo: string; children?: ReactNode; icone?: NomeIcone }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <span aria-hidden className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <Icone nome={icone} className="h-6 w-6" />
      </span>
      <p className="font-medium text-slate-800">{titulo}</p>
      {children && <div className="mt-2 text-sm text-slate-600">{children}</div>}
    </div>
  );
}

/** Cartão de indicador: chip com ícone, rótulo, número grande e dica. Vira link quando recebe href. */
export function Indicador({
  rotulo, valor, icone, tom = "marca", dica, href, ativo, destaque, className,
}: {
  rotulo: string;
  valor: ReactNode;
  icone: NomeIcone;
  tom?: TomPainel;
  dica?: ReactNode;
  href?: string;
  /** Filtro aplicado (anel em volta). */
  ativo?: boolean;
  /** Pede atenção: número em vermelho e borda tingida. */
  destaque?: boolean;
  className?: string;
}) {
  const conteudo = (
    <>
      <span aria-hidden className={`chip-painel chip-${tom}`}><Icone nome={icone} className="h-[18px] w-[18px]" /></span>
      <span className="min-w-0">
        <span className="block text-xs font-medium uppercase tracking-wide text-slate-500">{rotulo}</span>
        <span className={cx("mt-0.5 block text-2xl font-bold leading-tight tabular-nums", destaque && "text-red-700")}>{valor}</span>
        {dica && <span className="block text-xs text-slate-500">{dica}</span>}
      </span>
    </>
  );
  const classes = cx("painel flex flex-col items-start gap-2 p-4 sm:flex-row sm:items-center sm:gap-3", destaque && "border-red-200", ativo && "ring-2 ring-marca-500", className);
  return href
    ? <Link href={href} aria-pressed={ativo} className={classes}>{conteudo}</Link>
    : <div className={classes}>{conteudo}</div>;
}

export function Placa({ valor }: { valor: string }) {
  return (
    <span className="inline-block rounded border-2 border-slate-800 bg-white px-2 py-0.5 font-mono text-sm font-bold tracking-wider">
      {valor}
    </span>
  );
}
