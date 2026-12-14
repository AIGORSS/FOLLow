"use client";
import { useActionState, useState, useTransition } from "react";
import { Alerta, AreaTexto, Botao, Campo, Selecao } from "@/components/ui";
import { CICLOS, nomeCiclo, valorCiclo } from "@/lib/licenca";
import { moeda } from "@/lib/orcamento";
import type { EstadoForm } from "@/lib/tipos";
import {
  adicionarAdmin, aplicarCupom, encerrarOficina, excluirAviso, iniciarSuporte, marcarCobrado, removerAdmin,
  salvarAviso, salvarCobrancaConfig, salvarCupom, salvarPreco, salvarVitrine,
} from "./gestao-actions";
import type { Aviso, Config, Cupom, Plano } from "./tipos";

function Retorno({ estado }: { estado: EstadoForm }) {
  if (estado.erro) return <Alerta>{estado.erro}</Alerta>;
  if (estado.sucesso) return <Alerta tipo="sucesso">{estado.sucesso}</Alerta>;
  return null;
}

const botaoPequeno = "botao-3d botao-3d-claro min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold hover:bg-slate-100 disabled:opacity-50";
const numeroBR = (v: number | null | undefined) => (v == null ? "" : String(v).replace(".", ","));

// ---------------------------------------------------------------------------
// Preço da oficina
// ---------------------------------------------------------------------------
type Descontos = { trimestral: number; semestral: number; anual: number };

export function FormPreco({ oficina, precoPlano, precoEspecial, descontoPct, descontoAte, motivo, ciclo, descontos }: {
  oficina: string; precoPlano: number | null; precoEspecial: number | null; descontoPct: number | null;
  descontoAte: string | null; motivo: string | null; ciclo: number; descontos: Descontos;
}) {
  const [estado, acao, pendente] = useActionState(salvarPreco, {});
  const [especial, setEspecial] = useState(numeroBR(precoEspecial));
  const [desc, setDesc] = useState(numeroBR(descontoPct));
  const [meses, setMeses] = useState(ciclo);
  const base = especial ? Number(especial.replace(",", ".")) || 0 : precoPlano ?? 0;
  const mensal = Math.round(base * (1 - (Number(desc.replace(",", ".")) || 0) / 100) * 100) / 100;
  return (
    <form action={acao} className="flex flex-col gap-3">
      <Retorno estado={estado} />
      <input type="hidden" name="oficina" value={oficina} />
      <Campo rotulo="Preço especial por mês (R$)" name="preco_especial" inputMode="decimal" value={especial}
        onChange={(e) => setEspecial(e.target.value)} placeholder={numeroBR(precoPlano)}
        dica={`Em branco = preço do plano (${moeda(precoPlano ?? 0)}).`} />
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Desconto (%)" name="desconto_pct" inputMode="decimal" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="0" />
        <Campo rotulo="Desconto até" name="desconto_ate" type="date" defaultValue={descontoAte ?? ""} />
      </div>
      <Campo rotulo="Motivo" name="motivo" defaultValue={motivo ?? ""} placeholder="Ex.: parceria, primeira oficina da cidade" />
      <Selecao rotulo="Cobrança" name="ciclo" value={meses} onChange={(e) => setMeses(Number(e.target.value))}>
        {CICLOS.map((c) => {
          const d = c.meses >= 12 ? descontos.anual : c.meses >= 6 ? descontos.semestral : c.meses >= 3 ? descontos.trimestral : 0;
          return <option key={c.meses} value={c.meses}>{c.rotulo}{d ? ` (−${numeroBR(d)}%)` : ""}</option>;
        })}
      </Selecao>
      <p className="rounded-lg bg-slate-50 p-3 text-sm">
        {moeda(mensal)}/mês · cobrança {nomeCiclo(meses).toLowerCase()} de <strong>{moeda(valorCiclo(mensal, meses, descontos))}</strong>
      </p>
      <Botao type="submit" disabled={pendente}>{pendente ? "Salvando…" : "Salvar preço"}</Botao>
    </form>
  );
}

export function FormAplicarCupom({ oficina }: { oficina: string }) {
  const [estado, acao, pendente] = useActionState(aplicarCupom, {});
  return (
    <form action={acao} className="flex flex-col gap-2">
      <Retorno estado={estado} />
      <input type="hidden" name="oficina" value={oficina} />
      <div className="flex gap-2">
        <div className="flex-1"><Campo rotulo="Aplicar cupom" name="codigo" placeholder="CODIGO" autoCapitalize="characters" /></div>
        <button type="submit" disabled={pendente} className={`${botaoPequeno} mt-6 self-start`}>{pendente ? "…" : "Aplicar"}</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Cobranças
// ---------------------------------------------------------------------------
export function BotaoCobrar({ oficina, href, cobrado }: { oficina: string; href: string | null; cobrado: boolean }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string>();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {href && (
        <a href={href} target="_blank" rel="noopener noreferrer"
          onClick={() => iniciar(async () => { const r = await marcarCobrado(oficina); setErro(r.erro); })}
          className="flex min-h-10 items-center rounded-lg bg-green-600 px-3 text-sm font-semibold text-white hover:bg-green-700">
          Cobrar no WhatsApp
        </a>
      )}
      {!cobrado && (
        <button type="button" disabled={pendente} className={botaoPequeno}
          onClick={() => iniciar(async () => { const r = await marcarCobrado(oficina); setErro(r.erro); })}>
          {pendente ? "…" : "Já cobrei"}
        </button>
      )}
      {erro && <p className="w-full text-sm text-red-700">{erro}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cupons
// ---------------------------------------------------------------------------
export function FormCupom({ cupom, aoSalvar }: { cupom?: Cupom; aoSalvar?: () => void }) {
  const [estado, acao, pendente] = useActionState(async (s: EstadoForm, f: FormData) => {
    const r = await salvarCupom(s, f);
    if (r.sucesso) aoSalvar?.();
    return r;
  }, {});
  return (
    <form action={acao} className="flex flex-col gap-3">
      <Retorno estado={estado} />
      {cupom && <input type="hidden" name="id" value={cupom.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo rotulo="Código" name="codigo" required defaultValue={cupom?.codigo} placeholder="BEMVINDO" autoCapitalize="characters" />
        <Campo rotulo="Desconto (%)" name="desconto_pct" inputMode="decimal" required defaultValue={numeroBR(cupom?.desconto_pct)} />
        <Campo rotulo="Por quantos meses" name="meses" inputMode="numeric" required defaultValue={cupom?.meses ?? 3} />
      </div>
      <Campo rotulo="Descrição (só você vê)" name="descricao" defaultValue={cupom?.descricao ?? ""} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Vale até" name="valido_ate" type="date" defaultValue={cupom?.valido_ate ?? ""} dica="Em branco = sem prazo" />
        <Campo rotulo="Limite de usos" name="max_usos" inputMode="numeric" defaultValue={cupom?.max_usos ?? ""} dica="Em branco = sem limite" />
      </div>
      {cupom && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="ativo" defaultChecked={cupom.ativo} className="size-5" /> Ativo
        </label>
      )}
      <Botao type="submit" disabled={pendente}>{pendente ? "Salvando…" : cupom ? "Salvar cupom" : "Criar cupom"}</Botao>
    </form>
  );
}

export function EditarCupom({ cupom }: { cupom: Cupom }) {
  const [aberto, setAberto] = useState(false);
  if (!aberto) return <button type="button" className={botaoPequeno} onClick={() => setAberto(true)}>Editar</button>;
  return <div className="mt-3 w-full border-t border-slate-100 pt-3"><FormCupom cupom={cupom} aoSalvar={() => setAberto(false)} /></div>;
}

// ---------------------------------------------------------------------------
// Configuração de cobrança e vitrine
// ---------------------------------------------------------------------------
export function FormCobrancaConfig({ config }: { config: Config }) {
  const [estado, acao, pendente] = useActionState(salvarCobrancaConfig, {});
  return (
    <form action={acao} className="flex flex-col gap-4">
      <Retorno estado={estado} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo rotulo="Desconto trimestral (%)" name="trimestral" inputMode="decimal" defaultValue={numeroBR(config.desconto_trimestral_pct)} />
        <Campo rotulo="Desconto semestral (%)" name="semestral" inputMode="decimal" defaultValue={numeroBR(config.desconto_semestral_pct)} />
        <Campo rotulo="Desconto anual (%)" name="anual" inputMode="decimal" defaultValue={numeroBR(config.desconto_anual_pct)} />
      </div>
      <Campo rotulo="Chave Pix" name="chave_pix" defaultValue={config.chave_pix ?? ""} dica="Vai junto na mensagem de cobrança do WhatsApp." />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Nome no recibo" name="emissor_nome" defaultValue={config.emissor_nome ?? ""} placeholder="AutoSyn" />
        <Campo rotulo="CPF/CNPJ no recibo" name="emissor_documento" defaultValue={config.emissor_documento ?? ""} />
      </div>
      <Campo rotulo="Indicação: meses grátis para quem indica" name="indicacao_meses" inputMode="numeric" defaultValue={config.indicacao_meses}
        dica="Quando a oficina indicada faz o primeiro pagamento, quem indicou ganha esses meses. 0 = desligado." />
      <Botao type="submit" disabled={pendente}>{pendente ? "Salvando…" : "Salvar cobrança"}</Botao>
    </form>
  );
}

export function FormVitrine({ plano }: { plano: Plano }) {
  const [estado, acao, pendente] = useActionState(salvarVitrine, {});
  return (
    <form action={acao} className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3">
      <Retorno estado={estado} />
      <input type="hidden" name="id" value={plano.id} />
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Página de preços</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <label className="flex min-h-10 items-center gap-2"><input type="checkbox" name="publico" defaultChecked={plano.publico} className="size-5" /> Mostrar</label>
        <label className="flex min-h-10 items-center gap-2"><input type="checkbox" name="destaque" defaultChecked={plano.destaque} className="size-5" /> Destaque</label>
        <label className="flex min-h-10 items-center gap-2">Ordem
          <input name="ordem" inputMode="numeric" defaultValue={plano.ordem} className="min-h-10 w-16 rounded-lg border border-slate-300 px-2" />
        </label>
        <button type="submit" disabled={pendente} className={botaoPequeno}>{pendente ? "…" : "Salvar"}</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Avisos
// ---------------------------------------------------------------------------
const paraCampo = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() - 3 * 3600_000);
  return d.toISOString().slice(0, 16);
};

export function FormAviso({ aviso, planos, aoSalvar }: { aviso?: Aviso; planos: Pick<Plano, "id" | "nome">[]; aoSalvar?: () => void }) {
  const [estado, acao, pendente] = useActionState(async (s: EstadoForm, f: FormData) => {
    const r = await salvarAviso(s, f);
    if (r.sucesso) aoSalvar?.();
    return r;
  }, {});
  return (
    <form action={acao} className="flex flex-col gap-3">
      <Retorno estado={estado} />
      {aviso && <input type="hidden" name="id" value={aviso.id} />}
      <Campo rotulo="Título" name="titulo" required maxLength={120} defaultValue={aviso?.titulo} placeholder="Novidade: agenda online" />
      <AreaTexto rotulo="Texto" name="texto" required maxLength={1000} rows={3} defaultValue={aviso?.texto} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Selecao rotulo="Tipo" name="tipo" defaultValue={aviso?.tipo ?? "novidade"}>
          <option value="novidade">Novidade</option>
          <option value="manutencao">Manutenção</option>
          <option value="importante">Importante</option>
        </Selecao>
        <Selecao rotulo="Para quem" name="plano" defaultValue={aviso?.plano_id ?? ""}>
          <option value="">Todas as oficinas</option>
          {planos.map((p) => <option key={p.id} value={p.id}>Só plano {p.nome}</option>)}
        </Selecao>
      </div>
      <Campo rotulo="Link (opcional)" name="link" defaultValue={aviso?.link ?? ""} placeholder="https://… ou /agenda" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Mostrar a partir de" name="inicio" type="datetime-local" defaultValue={paraCampo(aviso?.inicio ?? null)} dica="Em branco = agora" />
        <Campo rotulo="Até" name="fim" type="datetime-local" defaultValue={paraCampo(aviso?.fim ?? null)} dica="Em branco = até a pessoa fechar" />
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name="so_admins" defaultChecked={aviso?.so_admins} className="size-5" /> Só para os donos/administradores
      </label>
      {aviso && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="ativo" defaultChecked={aviso.ativo} className="size-5" /> Ativo
        </label>
      )}
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name="push" className="size-5" /> Enviar também como notificação no celular
      </label>
      <Botao type="submit" disabled={pendente}>{pendente ? "Publicando…" : aviso ? "Salvar aviso" : "Publicar aviso"}</Botao>
    </form>
  );
}

export function EditarAviso({ aviso, planos }: { aviso: Aviso; planos: Pick<Plano, "id" | "nome">[] }) {
  const [aberto, setAberto] = useState(false);
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string>();
  return (
    <div className="mt-2">
      <div className="flex gap-2">
        <button type="button" className={botaoPequeno} onClick={() => setAberto((v) => !v)}>{aberto ? "Fechar" : "Editar"}</button>
        <button type="button" disabled={pendente} className={`${botaoPequeno} text-red-700`}
          onClick={() => { if (confirm("Excluir este aviso?")) iniciar(async () => setErro((await excluirAviso(aviso.id)).erro)); }}>
          Excluir
        </button>
      </div>
      {erro && <p className="mt-2 text-sm text-red-700">{erro}</p>}
      {aberto && <div className="mt-3 border-t border-slate-100 pt-3"><FormAviso aviso={aviso} planos={planos} aoSalvar={() => setAberto(false)} /></div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Administradores
// ---------------------------------------------------------------------------
export function FormAdmin() {
  const [estado, acao, pendente] = useActionState(adicionarAdmin, {});
  return (
    <form action={acao} className="flex flex-col gap-2">
      <Retorno estado={estado} />
      <div className="flex gap-2">
        <div className="flex-1"><Campo rotulo="E-mail" name="email" type="email" required placeholder="pessoa@empresa.com" /></div>
        <button type="submit" disabled={pendente} className={`${botaoPequeno} mt-6 self-start`}>{pendente ? "…" : "Adicionar"}</button>
      </div>
      <p className="text-xs text-slate-500">A pessoa entra com esse e-mail (cria a conta em /cadastro se ainda não tiver) e vê este painel.</p>
    </form>
  );
}

export function RemoverAdmin({ email }: { email: string }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string>();
  return (
    <>
      <button type="button" disabled={pendente} className={`${botaoPequeno} text-red-700`}
        onClick={() => { if (confirm(`Remover ${email} da administração da plataforma?`)) iniciar(async () => setErro((await removerAdmin(email)).erro)); }}>
        {pendente ? "…" : "Remover"}
      </button>
      {erro && <p className="w-full text-sm text-red-700">{erro}</p>}
    </>
  );
}

// ---------------------------------------------------------------------------
// Suporte e encerramento
// ---------------------------------------------------------------------------
export function FormSuporte({ oficina }: { oficina: string }) {
  const [estado, acao, pendente] = useActionState(iniciarSuporte, {});
  return (
    <form action={acao} className="flex flex-col gap-3">
      <Retorno estado={estado} />
      <input type="hidden" name="oficina" value={oficina} />
      <Campo rotulo="Motivo" name="motivo" required maxLength={300} placeholder="Ex.: ajudar a configurar a agenda" />
      <Botao type="submit" variante="secundario" disabled={pendente}>{pendente ? "Entrando…" : "Entrar como suporte (só consulta)"}</Botao>
      <p className="text-xs text-slate-500">Você vê o app como o dono da oficina por até 2 horas, sem poder alterar nada. Fica registrado no histórico.</p>
    </form>
  );
}

export function FormEncerrar({ oficina, nome }: { oficina: string; nome: string }) {
  const [estado, acao, pendente] = useActionState(encerrarOficina, {});
  const [texto, setTexto] = useState("");
  const confere = texto.trim().toLowerCase() === nome.trim().toLowerCase();
  return (
    <form action={acao} className="flex flex-col gap-3">
      <Retorno estado={estado} />
      <input type="hidden" name="oficina" value={oficina} />
      <Campo rotulo={`Para confirmar, digite: ${nome}`} name="confirmacao" value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" />
      <Botao type="submit" variante="perigo" disabled={!confere || pendente}
        onClick={(e) => { if (!confirm("Apagar a oficina, todos os dados, fotos e logins da equipe? Não dá para desfazer.")) e.preventDefault(); }}>
        {pendente ? "Apagando…" : "Encerrar e apagar tudo"}
      </Botao>
    </form>
  );
}
