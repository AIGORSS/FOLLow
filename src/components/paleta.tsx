"use client";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Papel } from "@/lib/tipos";
import { buscarRapido, type ResultadoRapido } from "@/app/(app)/buscar/actions";

type Opcao = { id: string; titulo: string; detalhe?: string; href: string; grupo: string; termos?: string };

function atalhos(papel: Papel): Opcao[] {
  const ir = (titulo: string, href: string, termos = ""): Opcao => ({ id: `ir:${href}`, titulo, href, grupo: "Ir para", termos });
  const criar = (titulo: string, href: string, termos = ""): Opcao => ({ id: `novo:${href}`, titulo, href, grupo: "Criar", termos });
  if (papel === "mecanico") {
    return [ir("Minhas OS", "/minhas", "inicio servicos tarefas"), ir("Pátio", "/patio", "kanban quadro"), ir("Agenda", "/agenda", "horarios"), ir("Atendimentos", "/atendimentos"), ir("Veículos", "/veiculos", "carros")];
  }
  return [
    criar("Novo atendimento", "/atendimentos/novo", "entrada carro chegou os"),
    criar("Marcar horário", "/agenda/novo", "agendamento agenda"),
    criar("Novo cliente", "/clientes/novo", "cadastro"),
    criar("Novo veículo", "/veiculos/novo", "carro cadastro"),
    criar("Novo lançamento financeiro", "/financeiro/nova", "conta pagar receber despesa"),
    ir("Painel", "/", "inicio resumo"),
    ir("Pátio", "/patio", "kanban quadro"),
    ir("Agenda", "/agenda", "horarios"),
    ir("Atendimentos", "/atendimentos", "os ordens"),
    ir("Clientes", "/clientes"),
    ir("Veículos", "/veiculos", "carros"),
    ir("Estoque", "/estoque", "pecas"),
    ir("Pós-venda", "/pos-venda", "revisao pesquisa garantia"),
    ir("Financeiro", "/financeiro", "caixa contas"),
    ir("Indicadores", "/relatorios", "relatorios faturamento"),
    ir("Ajustes", "/ajustes", "configuracoes oficina modelos catalogo"),
    ir("Equipe", "/equipe", "usuarios mecanicos convite"),
  ];
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Abre com Ctrl+K (⌘K no Mac) ou "/" fora de campos de texto. Também pelo evento "abrir-paleta". */
export function PaletaComandos({ papel, ocultos = [] }: { papel: Papel; ocultos?: string[] }) {
  const router = useRouter();
  const caminho = usePathname();
  const [aberta, setAberta] = useState(false);
  const [q, setQ] = useState("");
  const [resultados, setResultados] = useState<ResultadoRapido[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const campo = useRef<HTMLInputElement>(null);
  const idLista = useId();
  const pedido = useRef(0);

  const abrir = useEffectEvent(() => { setAberta(true); setQ(""); setResultados([]); setAtivo(0); });

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null;
      const digitando = !!alvo && (alvo.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(alvo.tagName));
      if ((e.key === "k" || e.key === "K") && (e.ctrlKey || e.metaKey)) { e.preventDefault(); abrir(); }
      else if (e.key === "/" && !digitando && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); abrir(); }
    };
    const evento = () => abrir();
    window.addEventListener("keydown", tecla);
    window.addEventListener("abrir-paleta", evento);
    return () => { window.removeEventListener("keydown", tecla); window.removeEventListener("abrir-paleta", evento); };
  }, []);

  // Fecha ao trocar de tela.
  const [ultimo, setUltimo] = useState(caminho);
  if (ultimo !== caminho) { setUltimo(caminho); setAberta(false); }

  useEffect(() => { if (aberta) campo.current?.focus(); }, [aberta]);

  function mudar(valor: string) {
    setQ(valor);
    setAtivo(0);
    const n = ++pedido.current;
    if (valor.trim().length < 2) { setResultados([]); setBuscando(false); return; }
    setBuscando(true);
    // Espera a pessoa parar de digitar um instante antes de ir ao servidor.
    window.setTimeout(async () => {
      if (n !== pedido.current) return;
      try {
        const r = await buscarRapido(valor);
        if (n === pedido.current) setResultados(r);
      } catch {
        if (n === pedido.current) setResultados([]);
      } finally {
        if (n === pedido.current) setBuscando(false);
      }
    }, 250);
  }

  const termo = semAcento(q.trim());
  const fixos = atalhos(papel).filter((o) => !ocultos.some((h) => o.href === h || o.href.startsWith(`${h}/`))).filter((o) => !termo || semAcento(`${o.titulo} ${o.termos ?? ""}`).includes(termo));
  const opcoes: Opcao[] = [...resultados, ...fixos.slice(0, termo ? 6 : 20)];
  if (termo.length >= 2) {
    opcoes.push({ id: "buscar-tudo", titulo: `Ver todos os resultados para “${q.trim()}”`, href: `/buscar?q=${encodeURIComponent(q.trim())}`, grupo: "Buscar" });
  }

  function escolher(o: Opcao | undefined) {
    if (!o) return;
    setAberta(false);
    router.push(o.href);
  }

  function teclas(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); setAtivo((a) => Math.min(a + 1, opcoes.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAtivo((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); escolher(opcoes[ativo]); }
    else if (e.key === "Escape") { e.preventDefault(); setAberta(false); }
  }

  if (!aberta) return null;

  let grupoAnterior = "";
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Buscar ou ir para">
      <button aria-label="Fechar" className="absolute inset-0 bg-black/40" onClick={() => setAberta(false)} />
      <div className="absolute inset-x-2 top-2 mx-auto flex max-h-[85dvh] max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl animate-[entrar_.15s_ease-out] md:top-[12vh]">
        <div className="flex items-center gap-2 border-b border-slate-200 px-4">
          <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
            <path d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3" />
          </svg>
          <input
            ref={campo}
            value={q}
            onChange={(e) => mudar(e.target.value)}
            onKeyDown={teclas}
            placeholder="Placa, cliente, telefone, nº da OS ou o que fazer…"
            role="combobox"
            aria-expanded
            aria-controls={idLista}
            aria-activedescendant={opcoes[ativo] ? `${idLista}-${ativo}` : undefined}
            autoComplete="off"
            enterKeyHint="go"
            className="min-h-14 w-full bg-transparent text-base focus:outline-none"
          />
          {buscando && <span className="text-xs text-slate-400">buscando…</span>}
          <kbd className="hidden rounded border border-slate-300 px-1.5 text-xs text-slate-500 md:inline">Esc</kbd>
        </div>
        <ul id={idLista} role="listbox" aria-label="Resultados" className="overflow-y-auto py-2">
          {opcoes.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">Nada encontrado.</li>}
          {opcoes.map((o, i) => {
            const cabecalho = o.grupo !== grupoAnterior ? o.grupo : null;
            grupoAnterior = o.grupo;
            return (
              <li key={o.id} role="presentation">
                {cabecalho && <p className="px-4 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{cabecalho}</p>}
                <div
                  id={`${idLista}-${i}`}
                  role="option"
                  aria-selected={i === ativo}
                  onMouseMove={() => setAtivo(i)}
                  onClick={() => escolher(o)}
                  className="mx-2 flex min-h-11 cursor-pointer flex-col justify-center rounded-lg px-3 py-1.5 aria-selected:bg-marca-50"
                >
                  <span className="text-sm font-medium">{o.titulo}</span>
                  {o.detalhe && <span className="truncate text-xs text-slate-500">{o.detalhe}</span>}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="hidden border-t border-slate-100 px-4 py-2 text-xs text-slate-500 md:block">↑↓ para escolher · Enter para abrir · Ctrl+K ou / abre de qualquer tela</p>
      </div>
    </div>
  );
}

/** Botão que abre a paleta (barra lateral e topo do celular). */
export function BotaoPaleta({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event("abrir-paleta"))}>
      {children}
    </button>
  );
}
