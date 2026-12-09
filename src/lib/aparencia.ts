/**
 * Preferências de aparência guardadas no aparelho (localStorage): tema e tamanho do texto.
 * O script SCRIPT_APARENCIA roda no <head> antes da página aparecer, para não piscar claro→escuro.
 * Ele também põe data-pronto no <html> quando a página termina de carregar (esconde a abertura com o carrinho).
 */
export type Tema = "auto" | "claro" | "escuro";
export type Texto = "normal" | "grande";

export const CHAVE_TEMA = "follow-tema";
export const CHAVE_TEXTO = "follow-texto";

/** Resolve o tema efetivo: "auto" segue o aparelho. */
export function temaEfetivo(tema: Tema, aparelhoEscuro: boolean): "claro" | "escuro" {
  if (tema === "auto") return aparelhoEscuro ? "escuro" : "claro";
  return tema;
}

export function lerTema(valor: string | null): Tema {
  return valor === "claro" || valor === "escuro" ? valor : "auto";
}

export function lerTexto(valor: string | null): Texto {
  return valor === "grande" ? "grande" : "normal";
}

/** Aplica no <html>: data-tema e data-texto. Também acompanha a troca de tema do aparelho. */
export const SCRIPT_APARENCIA = `(function(){var d=document.documentElement,m=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)');
function ler(k){try{return localStorage.getItem(k)}catch(e){return null}}
function aplicar(){var t=ler('${CHAVE_TEMA}');var escuro=t==='escuro'||(t!=='claro'&&!!(m&&m.matches));
d.setAttribute('data-tema',escuro?'escuro':'claro');
if(ler('${CHAVE_TEXTO}')==='grande')d.setAttribute('data-texto','grande');else d.removeAttribute('data-texto');}
aplicar();if(m&&m.addEventListener)m.addEventListener('change',aplicar);window.__aplicarAparencia=aplicar;
function pronto(){d.setAttribute('data-pronto','')}
if(document.readyState==='complete')pronto();else{window.addEventListener('load',pronto);setTimeout(pronto,10000);}})();`;
