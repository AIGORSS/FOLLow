import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { carregarMidia } from "@/lib/midia";
import { origemAtual } from "@/lib/origem";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { NOMES_STATUS, type Atendimento, type Checklist } from "@/lib/tipos";
import { formatarPlaca, formatarTelefone, somenteDigitos } from "@/lib/validacao";
import { Alerta, BotaoLink, Cabecalho, Cartao, Etiqueta, Placa } from "@/components/ui";
import { VisualizacaoChecklist } from "@/components/checklist/visualizacao";
import { Compartilhar } from "./compartilhar";

export const metadata: Metadata = { title: "Atendimento" };

const data = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function DetalheAtendimento({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ assinado?: string }> }) {
  const { id } = await params;
  const { assinado } = await searchParams;
  const { supabase, perfil } = await exigirPerfil();

  const { data: a } = await supabase
    .from("atendimentos")
    .select("*, clientes(id, nome, telefone), veiculos(id, placa, marca, modelo, ano, cor), oficinas(nome)")
    .eq("id", id)
    .maybeSingle();
  if (!a) notFound();

  const atendimento = a as Atendimento & {
    clientes: { id: string; nome: string; telefone: string | null } | null;
    veiculos: { id: string; placa: string; marca: string | null; modelo: string | null; ano: number | null; cor: string | null } | null;
    oficinas: { nome: string } | null;
  };
  const { data: ck } = await supabase
    .from("checklists")
    .select("*, urls_expiram_em")
    .eq("atendimento_id", id)
    .eq("tipo", "entrada")
    .maybeSingle();
  const checklist = ck as (Checklist & { urls_expiram_em: string | null }) | null;
  const finalizado = Boolean(checklist?.finalizado_em);
  const midia = checklist && finalizado ? await carregarMidia(supabase, checklist.id, checklist.assinatura_path) : null;

  const v = atendimento.veiculos;
  const c = atendimento.clientes;
  const link = `${await origemAtual()}/c/${atendimento.token_publico}`;
  const tel = somenteDigitos(c?.telefone ?? "");
  const mensagem = `Olá, ${c?.nome?.split(" ")[0] ?? ""}! Aqui é da ${atendimento.oficinas?.nome ?? "oficina"}. ` +
    `Segue o check-list de entrada do seu veículo ${v ? formatarPlaca(v.placa) : ""}: ${link}`;
  const whatsapp = tel.length >= 10
    ? `https://wa.me/${tel.length <= 11 ? `55${tel}` : tel}?text=${encodeURIComponent(mensagem)}`
    : null;

  return (
    <>
      <Link href="/atendimentos" className="mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">← Atendimentos</Link>
      <Cabecalho
        titulo={`Atendimento nº ${atendimento.numero}`}
        descricao={`Aberto em ${data(atendimento.created_at)}`}
        acoes={<Etiqueta cor="laranja">{NOMES_STATUS[atendimento.status]}</Etiqueta>}
      />

      {assinado && <div className="mb-4"><Alerta tipo="sucesso">Check-list assinado e salvo.</Alerta></div>}

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Cartao>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Veículo</h2>
          {v && (
            <Link href={`/veiculos/${v.id}`} className="flex items-center gap-3 hover:underline">
              <Placa valor={formatarPlaca(v.placa)} />
              <span className="text-sm">{[v.marca, v.modelo, v.ano, v.cor].filter(Boolean).join(" · ")}</span>
            </Link>
          )}
        </Cartao>
        <Cartao>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Cliente</h2>
          {c && (
            <Link href={`/clientes/${c.id}`} className="hover:underline">
              <p className="font-medium">{c.nome}</p>
              <p className="text-sm text-slate-500">{formatarTelefone(c.telefone) || "Sem telefone"}</p>
            </Link>
          )}
        </Cartao>
        {atendimento.relato_cliente && (
          <Cartao className="sm:col-span-2">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">O que o cliente relatou</h2>
            <p className="whitespace-pre-line text-sm">{atendimento.relato_cliente}</p>
          </Cartao>
        )}
      </div>

      {!checklist ? (
        <Alerta tipo="info">Este atendimento não tem check-list de entrada.</Alerta>
      ) : !finalizado ? (
        <Cartao className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold">Check-list de entrada</h2>
            <p className="text-sm text-slate-600">Em preenchimento · ainda não assinado pelo cliente</p>
          </div>
          <BotaoLink href={`/atendimentos/${id}/checklist`}>
            {podeEditarCadastros(perfil.papel) ? "Continuar check-list" : "Ver rascunho"}
          </BotaoLink>
        </Cartao>
      ) : (
        <>
          <Cartao className="mb-4">
            <h2 className="mb-3 font-semibold">Enviar check-list ao cliente</h2>
            {podeEditarCadastros(perfil.papel) ? (
              <Compartilhar
                link={link}
                whatsapp={whatsapp}
                checklistId={checklist.id}
                expirado={!checklist.urls_expiram_em || new Date(checklist.urls_expiram_em) < new Date()}
              />
            ) : (
              <BotaoLink href={link} target="_blank" variante="secundario">Abrir página do cliente</BotaoLink>
            )}
          </Cartao>
          <VisualizacaoChecklist dados={checklist} midia={midia!} />
        </>
      )}
    </>
  );
}
