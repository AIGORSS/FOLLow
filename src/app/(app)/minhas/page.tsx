import Link from "next/link";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { atrasado, dataHora, type Tarefa } from "@/lib/os";
import { carregarDecisoes, carregarPessoas, carregarSugestoes, carregarTarefas } from "@/lib/os-dados";
import { ItensNaoAutorizados, SugerirAdicional } from "@/components/os/autorizacao";
import { STATUS_ENCERRADOS, type StatusAtendimento } from "@/lib/tipos";
import { formatarPlaca } from "@/lib/validacao";
import { Cabecalho, Cartao, Placa, Vazio, CabecalhoPainel } from "@/components/ui";
import { LogoMarca } from "@/components/veiculo/logo-marca";
import { ListaTarefas } from "@/components/os/tarefas";
import { MudarStatus } from "@/components/os/status";
import { AtualizarTempoReal } from "@/components/os/tempo-real";
import { AcoesMecanico, CronometroAtivo } from "@/components/os/acoes-mecanico";
import { StatusEtiqueta } from "@/components/os/status-etiqueta";
import { rotuloBox, semCaixaAlta } from "@/lib/texto";

export const metadata: Metadata = { title: "Minhas OS" };

type Linha = {
  id: string; numero: number; status: StatusAtendimento; mecanico_id: string | null; box: string | null;
  previsao_entrega: string | null; relato_cliente: string | null;
  veiculos: { placa: string; marca: string | null; modelo: string | null; cor: string | null } | null;
};

export default async function MinhasOS() {
  const { supabase, perfil } = await exigirPerfil();
  const { data } = await supabase
    .from("atendimentos")
    .select("id, numero, status, mecanico_id, box, previsao_entrega, relato_cliente, veiculos(placa, marca, modelo, cor)")
    .not("status", "in", `(${STATUS_ENCERRADOS.join(",")})`)
    .order("previsao_entrega", { ascending: true, nullsFirst: false })
    .limit(300);
  const linhas = (data ?? []) as unknown as Linha[];
  const ids = linhas.map((l) => l.id);
  const [pessoas, { tarefas, abertos }, decisoes, sugestoes, { data: catalogo }, { data: ckAbertos }] = await Promise.all([
    carregarPessoas(supabase),
    carregarTarefas(supabase, ids),
    carregarDecisoes(supabase, ids),
    carregarSugestoes(supabase, ids, true),
    supabase.from("servicos_catalogo").select("id, nome, grupo, subgrupo").eq("ativo", true).order("nome"),
    ids.length
      ? supabase.from("checklists").select("atendimento_id").eq("tipo", "entrada").is("finalizado_em", null).in("atendimento_id", ids)
      : Promise.resolve({ data: [] }),
  ]);
  // D-06: check-list de entrada não confirmado pelo cliente só alerta.
  const semConfirmacao = new Set(((ckAbertos ?? []) as { atendimento_id: string }[]).map((c) => c.atendimento_id));
  const servicosCatalogo = (catalogo ?? []) as { id: string; nome: string; grupo: string | null; subgrupo: string | null }[];
  const pessoasTarefa = pessoas.map((p) => ({ id: p.id, nome: p.nome }));
  const tarefasDe = (id: string) => tarefas.filter((t) => t.atendimento_id === id);
  const pendentes = (ts: Tarefa[]) => ts.filter((t) => t.status !== "concluida");

  // Minhas: sou o responsável pelo carro ou por alguma tarefa em aberto.
  const minhas = linhas.filter((l) =>
    l.mecanico_id === perfil.id || pendentes(tarefasDe(l.id)).some((t) => t.mecanico_id === perfil.id));
  // Disponíveis: carros liberados para trabalho com serviço sem responsável.
  const disponiveis = linhas.filter((l) =>
    !minhas.includes(l) &&
    ["em_execucao", "aguardando_pecas", "controle_qualidade"].includes(l.status) &&
    pendentes(tarefasDe(l.id)).some((t) => t.tipo === "servico" && !t.mecanico_id));
  const rodando = abertos.find((a) => a.mecanico_id === perfil.id);
  const tarefaRodando = rodando ? tarefas.find((t) => t.id === rodando.tarefa_id) : null;
  const carroRodando = tarefaRodando ? linhas.find((l) => l.id === tarefaRodando.atendimento_id) : null;

  const bloco = (l: Linha, apenasMinhas: boolean) => {
    const ts = tarefasDe(l.id);
    const visiveis = apenasMinhas && l.mecanico_id !== perfil.id ? ts.filter((t) => t.mecanico_id === perfil.id) : ts;
    const v = l.veiculos;
    return (
      <Cartao key={l.id} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Link href={`/atendimentos/${l.id}`} className="flex items-center gap-3 hover:underline">
            <LogoMarca marca={v?.marca} />
            <span>
              {v && <span className="mb-0.5 block"><Placa valor={formatarPlaca(v.placa)} /></span>}
              <span className="block font-semibold">{semCaixaAlta([v?.marca, v?.modelo].filter(Boolean).join(" ")) || "Veículo"}</span>
              <span className="text-sm text-slate-500">
                Nº {l.numero}{v?.cor ? ` · ${semCaixaAlta(v.cor)}` : ""}{l.box ? ` · ${rotuloBox(l.box)}` : ""}
              </span>
            </span>
          </Link>
          <div className="flex flex-col items-end gap-1">
            <StatusEtiqueta status={l.status} />
            {l.previsao_entrega && (
              <span className={`text-sm ${atrasado(l.previsao_entrega, l.status) ? "font-semibold text-red-700" : "text-slate-500"}`}>
                Entrega: {dataHora(l.previsao_entrega)}
              </span>
            )}
          </div>
        </div>
        {l.relato_cliente && <p className="rounded-lg bg-slate-50 p-2 text-sm text-slate-700">“{l.relato_cliente}”</p>}
        {semConfirmacao.has(l.id) && l.status !== "recebido" && (
          <p className="rounded-lg border-l-4 border-amber-400 bg-amber-50 p-2 text-sm text-amber-900">
            Check-list de entrada ainda não confirmado pelo cliente. Fotografe qualquer avaria antes de mexer no carro.
          </p>
        )}
        <ListaTarefas
          tarefas={visiveis}
          abertos={abertos}
          usuarioId={perfil.id}
          editor={false}
          encerrado={false}
          pessoas={pessoasTarefa}
          mostrarProgresso={visiveis.length > 1}
          grande
        />
        <ItensNaoAutorizados
          aguardando={decisoes.aguardando.filter((i) => i.atendimento_id === l.id)}
          recusados={decisoes.recusados.filter((i) => i.atendimento_id === l.id)}
        />
        {sugestoes.some((s) => s.atendimento_id === l.id) && (
          <p className="text-sm text-amber-800">
            Sugerido e aguardando orçamento: {sugestoes.filter((s) => s.atendimento_id === l.id).map((s) => s.descricao).join("; ")}
          </p>
        )}
        {apenasMinhas && (
          <AcoesMecanico
            atendimentoId={l.id}
            oficinaId={perfil.oficina_id}
            legenda={tarefaRodando?.atendimento_id === l.id ? tarefaRodando.descricao : undefined}
          />
        )}
        {apenasMinhas && (
          <SugerirAdicional atendimentoId={l.id} oficinaId={perfil.oficina_id} servicos={servicosCatalogo} grande
            diagnostico={["recebido", "em_diagnostico"].includes(l.status)} />
        )}
        <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <MudarStatus atendimentoId={l.id} status={l.status} editor={podeEditarCadastros(perfil.papel)} />
          <Link href={`/atendimentos/${l.id}`} className="flex min-h-11 items-center text-sm font-semibold text-marca-700 hover:underline">
            Fotos e comentários →
          </Link>
        </div>
      </Cartao>
    );
  };

  return (
    <>
      <Cabecalho titulo={`Olá, ${perfil.nome.split(" ")[0]}`} descricao="Os carros e tarefas sob sua responsabilidade" />
      <AtualizarTempoReal oficinaId={perfil.oficina_id} />

      {rodando && tarefaRodando && carroRodando && (
        <CronometroAtivo
          tarefa={tarefaRodando}
          aberto={rodando}
          placa={carroRodando.veiculos ? formatarPlaca(carroRodando.veiculos.placa) : `Nº ${carroRodando.numero}`}
        />
      )}

      {minhas.length === 0 ? (
        <Vazio titulo="Nenhuma OS com você agora">Pegue uma tarefa disponível abaixo ou peça ao atendimento.</Vazio>
      ) : (
        <div className="flex flex-col gap-4">{minhas.map((l) => bloco(l, true))}</div>
      )}

      {disponiveis.length > 0 && (
        <>
          <CabecalhoPainel titulo="Disponíveis (sem responsável)" icone="chave" tom="ambar" className="mb-3 mt-8" />
          <div className="flex flex-col gap-4">{disponiveis.map((l) => bloco(l, false))}</div>
        </>
      )}
    </>
  );
}
