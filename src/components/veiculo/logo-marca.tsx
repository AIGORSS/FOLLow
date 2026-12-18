import { logoMarca, marcaCurta } from "@/lib/veiculo-modelo";

const TAMANHOS = {
  sm: { caixa: "h-8 w-10", img: "max-h-7 max-w-9", letra: "text-xs" },
  md: { caixa: "h-10 w-12", img: "max-h-9 max-w-11", letra: "text-sm" },
} as const;

/** Logo da marca para listas (ou as iniciais, se não houver logo). Funciona no servidor e no cliente. */
export function LogoMarca({ marca, tamanho = "md" }: { marca: string | null | undefined; tamanho?: keyof typeof TAMANHOS }) {
  const t = TAMANHOS[tamanho];
  const logo = logoMarca(marca);
  const curta = marca ? marcaCurta(marca) : "";
  return (
    <span className={`flex shrink-0 items-center justify-center fundo-logo rounded-md ${t.caixa}`} title={curta || undefined}>
      {logo
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={logo} alt={curta ? `Logo ${curta}` : ""} loading="lazy" className={`object-contain ${t.img}`} />
        : <span aria-hidden className={`font-bold text-slate-400 ${t.letra}`}>{curta ? curta.slice(0, 2).toUpperCase() : "—"}</span>}
    </span>
  );
}
