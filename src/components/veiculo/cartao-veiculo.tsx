import type { ReactNode } from "react";
import { corDoCarro, logoMarca, marcaCurta } from "@/lib/veiculo-modelo";
import type { FotoVeiculo } from "@/lib/veiculo-foto";
import { formatarPlaca } from "@/lib/validacao";
import { detalhesVeiculo } from "@/lib/frota-brasil";
import { semCaixaAlta } from "@/lib/texto";

type DadosCartao = {
  placa: string; marca: string | null; modelo: string | null; ano: number | null; cor: string | null;
  versao?: string | null; motorizacao?: string | null; combustivel?: string | null;
};

/** Desenho lateral do carro na cor cadastrada (quando não há foto). */
export function DesenhoCarro({ cor, className }: { cor: string | null; className?: string }) {
  const tinta = corDoCarro(cor);
  return (
    <svg viewBox="0 0 320 140" role="img" aria-label="Desenho do veículo" className={className}>
      <ellipse cx="160" cy="124" rx="140" ry="8" fill="#0f172a" opacity="0.12" />
      <path d="M22 98 Q20 78 40 72 L92 64 Q118 38 150 34 L206 34 Q232 36 252 62 L284 70 Q302 74 302 92 L302 104 Q302 110 296 110 L28 110 Q22 110 22 104 Z"
        fill={tinta} stroke="#334155" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M104 64 Q124 44 150 42 L178 42 L178 64 Z" fill="#bae6fd" stroke="#334155" strokeWidth="1.5" />
      <path d="M186 42 L206 42 Q226 44 242 64 L186 64 Z" fill="#bae6fd" stroke="#334155" strokeWidth="1.5" />
      <line x1="182" y1="64" x2="182" y2="104" stroke="#334155" strokeWidth="1.5" opacity="0.6" />
      <rect x="286" y="78" width="12" height="7" rx="2" fill="#fde68a" stroke="#334155" strokeWidth="1" />
      {[78, 244].map((x) => (
        <g key={x}>
          <circle cx={x} cy="108" r="20" fill="#1f2937" />
          <circle cx={x} cy="108" r="9" fill="#cbd5e1" />
        </g>
      ))}
    </svg>
  );
}

/**
 * Cartão do veículo: logo da marca, ano, modelo, motorização, placa e foto
 * (do check-list de entrada, do modelo pela Wikimedia ou o desenho na cor do carro).
 */
export function CartaoVeiculo({ veiculo, foto, acao, compacto = false }: {
  veiculo: DadosCartao; foto?: FotoVeiculo | null; acao?: ReactNode; compacto?: boolean;
}) {
  const logo = logoMarca(veiculo.marca);
  const marca = veiculo.marca ? semCaixaAlta(marcaCurta(veiculo.marca)) : null;
  const nome = [marca, veiculo.modelo ? semCaixaAlta(veiculo.modelo) : null].filter(Boolean).join(" ") || "Veículo";
  const detalhes = detalhesVeiculo({ ...veiculo, cor: veiculo.cor ? semCaixaAlta(veiculo.cor) : null }).join(" · ");
  const imagem = (
        <figure className={`overflow-hidden rounded-lg bg-slate-50 ${compacto ? "aspect-[4/3] w-28 shrink-0 sm:w-36" : "aspect-[16/9]"}`}>
          {foto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={foto.url} alt={foto.origem === "checklist" ? `Foto de ${nome}` : `Foto ilustrativa: ${nome}`} loading="lazy"
              className={`h-full w-full ${foto.origem === "checklist" ? "object-cover" : "object-contain"}`} />
          ) : (
            <div className={`flex h-full items-center justify-center ${compacto ? "p-1" : "p-4"}`}><DesenhoCarro cor={veiculo.cor} className="h-full max-h-40 w-auto" /></div>
          )}
        </figure>
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-14 shrink-0 items-center justify-center fundo-logo rounded-lg" aria-hidden={!logo}>
          {logo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={logo} alt={`Logo ${marca ?? ""}`} className="max-h-10 max-w-14 object-contain" />
            : <span className="text-lg font-bold text-slate-400">{(marca ?? "?").slice(0, 2).toUpperCase()}</span>}
        </span>
        <div className="min-w-0 flex-1">
          {veiculo.ano && <p className="text-sm font-medium text-slate-600">{veiculo.ano}</p>}
          <p className="line-clamp-2 text-base font-semibold leading-tight" title={nome}>{nome}</p>
          {detalhes && <p className="truncate text-sm text-slate-600">{detalhes}</p>}
          <p className="font-mono text-sm tracking-wider text-slate-500">{formatarPlaca(veiculo.placa)}</p>
        </div>
        {compacto && imagem}
        {acao}
      </div>
      {!compacto && imagem}
      {foto?.origem === "modelo" && (
        <p className="-mt-1 text-[11px] leading-tight text-slate-500">
          Foto ilustrativa do modelo{foto.credito ? `: ${foto.credito}` : ""}{foto.licenca ? `, ${foto.licenca}` : ""},{" "}
          <a href={foto.pagina} target="_blank" rel="noreferrer" className="underline">Wikimedia Commons</a>
        </p>
      )}
      {foto?.origem === "checklist" && (
        <p className="-mt-1 text-[11px] text-slate-500">
          Foto da entrada em {new Date(foto.em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
        </p>
      )}
    </div>
  );
}
