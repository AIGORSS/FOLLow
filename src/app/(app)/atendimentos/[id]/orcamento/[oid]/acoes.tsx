"use client";
import { useState, useTransition } from "react";
import { moeda, totalSelecionado } from "@/lib/orcamento";
import { Alerta, Botao, BotaoLink } from "@/components/ui";
import { VisualizacaoOrcamento, type ItemVisivel } from "@/components/orcamento/visualizacao";
import { criarOrcamento, novaVersao, registrarResposta } from "../../../orcamento-actions";

export function CompartilharOrcamento({ link, whatsapp }: { link: string; whatsapp: string | null }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      {whatsapp && (
        <BotaoLink href={whatsapp} target="_blank" rel="noopener noreferrer" className="bg-green-600 hover:bg-green-700">
          Enviar pelo WhatsApp
        </BotaoLink>
      )}
      <Botao type="button" variante="secundario" onClick={async () => {
        await navigator.clipboard.writeText(link);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2000);
      }}>
        {copiado ? "Link copiado!" : "Copiar link"}
      </Botao>
      <BotaoLink href={link} target="_blank" variante="secundario">Abrir / imprimir PDF</BotaoLink>
    </div>
  );
}

export function RegistrarResposta({
  orcamentoId, atendimentoId, itens, desconto, totais, clienteNome,
}: {
  orcamentoId: string;
  atendimentoId: string;
  itens: (ItemVisivel & { id: string })[];
  desconto: number;
  totais: { servicos: number; pecas: number; total: number };
  clienteNome: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [selecionados, setSelecionados] = useState(itens.map(() => true));
  const [nome, setNome] = useState(clienteNome);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();
  const [lembrar, setLembrar] = useState(true);
  const total = totalSelecionado(itens, selecionados, desconto);
  const nenhum = selecionados.every((s) => !s);

  if (!aberto) {
    return (
      <Botao type="button" variante="secundario" onClick={() => setAberto(true)}>
        Registrar resposta recebida por telefone
      </Botao>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-xl border-2 border-marca-500 bg-white p-4">
      <p className="text-sm text-slate-700">Marque os itens que o cliente aprovou. Itens desmarcados ficam como não aprovados.</p>
      <VisualizacaoOrcamento itens={itens} desconto={desconto} totais={totais} selecionados={selecionados}
        onAlternar={(k) => setSelecionados((s) => s.map((v, j) => (j === k ? !v : v)))} />
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Quem respondeu</span>
        <input value={nome} onChange={(e) => setNome(e.target.value)} className="min-h-11 rounded-lg border border-slate-300 px-3" />
      </label>
      {nenhum && (
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Motivo da recusa (opcional)</span>
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} className="min-h-11 rounded-lg border border-slate-300 px-3" />
        </label>
      )}
      {selecionados.some((v) => !v) && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-marca-600" checked={lembrar} onChange={(e) => setLembrar(e.target.checked)} />
          O cliente quer ser lembrado depois do que não aprovou (vai para o pós-venda)
        </label>
      )}
      {erro && <Alerta>{erro}</Alerta>}
      <div className="flex flex-wrap gap-2">
        <Botao type="button" disabled={salvando} className={nenhum ? "bg-red-600 hover:bg-red-700" : "bg-green-600 hover:bg-green-700"}
          onClick={() => iniciar(async () => {
            setErro(null);
            const r = await registrarResposta(orcamentoId, atendimentoId, {
              aprovados: itens.filter((_, k) => selecionados[k]).map((i) => i.id), nome, motivo,
              lembrar: lembrar ? itens.filter((_, k) => !selecionados[k]).map((i) => i.id) : [],
            });
            if (r.erro) setErro(r.erro);
            else setAberto(false);
          })}>
          {salvando ? "Salvando…" : nenhum ? "Registrar recusa" : `Registrar aprovação (${moeda(total)})`}
        </Botao>
        <Botao type="button" variante="fantasma" onClick={() => setAberto(false)}>Cancelar</Botao>
      </div>
    </div>
  );
}

export function BotaoNovaVersao({ orcamentoId, atendimentoId, aviso }: { orcamentoId: string; atendimentoId: string; aviso: string }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <Botao type="button" variante="secundario" disabled={pendente} onClick={() => {
        if (!confirm(aviso)) return;
        iniciar(async () => { const r = await novaVersao(orcamentoId, atendimentoId); if (r?.erro) setErro(r.erro); });
      }}>
        {pendente ? "Criando…" : "Criar nova versão"}
      </Botao>
      {erro && <Alerta>{erro}</Alerta>}
    </div>
  );
}

export function BotaoNovoOrcamento({ atendimentoId, rotulo }: { atendimentoId: string; rotulo: string }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <Botao type="button" disabled={pendente} onClick={() => iniciar(async () => {
        const r = await criarOrcamento(atendimentoId);
        if (r?.erro) setErro(r.erro);
      })}>
        {pendente ? "Abrindo…" : rotulo}
      </Botao>
      {erro && <Alerta>{erro}</Alerta>}
    </div>
  );
}
