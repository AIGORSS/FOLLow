import Link from "next/link";
import { consultaPlacaConfigurada } from "@/lib/placa-servico";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { type StatusAtendimento, type Veiculo } from "@/lib/tipos";
import { formatarPlaca } from "@/lib/validacao";
import { BotaoLink, Cabecalho, Cartao, CabecalhoPainel } from "@/components/ui";
import { historicoVeiculo, type ChecklistHistorico } from "@/lib/checklist";
import { ExcluirVeiculo, FormVeiculo } from "../form-veiculo";
import { StatusEtiqueta } from "@/components/os/status-etiqueta";
import { CartaoVeiculo } from "@/components/veiculo/cartao-veiculo";
import { BuscarFotosModelos } from "@/components/veiculo/foto-modelo";
import { carregarFotosVeiculos } from "@/lib/veiculo-foto";

export const metadata: Metadata = { title: "Veículo" };

export default async function DetalheVeiculo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await exigirPerfil();
  const { data } = await supabase.from("veiculos").select("*, clientes(id, nome)").eq("id", id).maybeSingle();
  if (!data) notFound();

  const veiculo = data as Veiculo & { clientes: { id: string; nome: string } | null };
  const editavel = podeEditarCadastros(perfil.papel);
  const { data: historico } = await supabase
    .from("atendimentos")
    .select("id, numero, status, created_at")
    .eq("veiculo_id", id)
    .order("numero", { ascending: false })
    .limit(50);
  const atendimentos = (historico ?? []) as { id: string; numero: number; status: StatusAtendimento; created_at: string }[];
  // Condição do veículo ao longo das visitas (check-lists assinados).
  const { data: cks } = await supabase
    .from("checklists")
    .select("id, tipo, km, combustivel, itens, avarias, pertences, finalizado_em, atendimento_id, atendimentos!inner(numero, veiculo_id)")
    .eq("atendimentos.veiculo_id", id)
    .not("finalizado_em", "is", null)
    .order("finalizado_em", { ascending: false })
    .limit(40);
  const historicoCondicao = historicoVeiculo((cks ?? []).map((c) => ({
    ...(c as unknown as ChecklistHistorico),
    numero: (c.atendimentos as unknown as { numero: number }).numero,
  })));
  const { fotos, buscar } = await carregarFotosVeiculos(supabase, [veiculo]);
  const dataCurta = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const { data: clientes } = editavel
    ? await supabase.from("clientes").select("id, nome").order("nome").limit(1000)
    : { data: veiculo.clientes ? [veiculo.clientes] : [] };

  return (
    <>
      <Cabecalho
        titulo={formatarPlaca(veiculo.placa)}
        descricao={[veiculo.marca, veiculo.modelo, veiculo.ano].filter(Boolean).join(" ") || undefined}
        acoes={<>
          {veiculo.clientes && (
            <BotaoLink variante="secundario" href={`/clientes/${veiculo.clientes.id}`}>Ver cliente</BotaoLink>
          )}
          {editavel && veiculo.clientes && <BotaoLink href={`/atendimentos/novo?veiculo=${veiculo.id}`}>Novo atendimento</BotaoLink>}
        </>}
      />
      <Cartao className="mb-6">
        <CartaoVeiculo veiculo={veiculo} foto={fotos.get(veiculo.id)} />
        {editavel && buscar.size > 0 && <BuscarFotosModelos modelos={[...buscar.values()]} />}
      </Cartao>
      <Cartao className="mb-6">
        <CabecalhoPainel titulo="Atendimentos" icone="chave" tom="marca" />
        {atendimentos.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum atendimento registrado para este veículo.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {atendimentos.map((a) => (
              <li key={a.id}>
                <Link href={`/atendimentos/${a.id}`} className="flex items-center justify-between gap-3 py-3 text-sm hover:text-marca-700 sm:py-2.5">
                  <span><span className="font-semibold">#{a.numero}</span> · {new Date(a.created_at).toLocaleDateString("pt-BR")}</span>
                  <StatusEtiqueta status={a.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Cartao>
      {historicoCondicao.visitas.length > 0 && (
        <Cartao className="mb-6">
          <CabecalhoPainel titulo="Condição ao longo das visitas" icone="grafico" tom="violeta" className="mb-2" />
          <p className="mb-3 text-sm text-slate-500">Pelos check-lists assinados de entrada e saída.</p>
          {historicoCondicao.medicoes.length > 0 && (
            <ul className="mb-4 divide-y divide-slate-100 text-sm">
              {historicoCondicao.medicoes.map((m) => (
                <li key={m.item} className="py-2">
                  <p className="text-slate-700">{m.item}</p>
                  <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1">
                    {m.pontos.map((p, k) => (
                      <span key={k} className="whitespace-nowrap">
                        {k > 0 && <span className="text-slate-400">→ </span>}
                        <span className="font-semibold">{p.valor.toLocaleString("pt-BR")} {m.unidade}</span>
                        <span className="text-xs text-slate-500"> ({dataCurta(p.data)}{p.km != null ? ` · ${p.km.toLocaleString("pt-BR")} km` : ""})</span>
                      </span>
                    ))}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <ul className="divide-y divide-slate-100 text-sm">
            {historicoCondicao.visitas.map((v) => (
              <li key={v.id} className="py-2">
                <Link href={`/atendimentos/${v.atendimento_id}`} className="font-medium hover:text-marca-700">
                  #{v.numero} · {v.tipo === "entrada" ? "Entrada" : "Saída"} · {dataCurta(v.data)}
                  {v.km != null && ` · ${v.km.toLocaleString("pt-BR")} km`}
                </Link>
                <p className="text-xs text-slate-600">
                  {v.problemas.length > 0 && <span className="text-red-700">Problema: {v.problemas.join(", ")}. </span>}
                  {v.atencao.length > 0 && <span className="text-amber-700">Atenção: {v.atencao.join(", ")}. </span>}
                  {v.avarias > 0 && <span>{v.avarias} avaria(s) na lataria. </span>}
                  {!v.problemas.length && !v.atencao.length && !v.avarias && <span className="text-green-700">Sem problemas registrados.</span>}
                </p>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
      <Cartao>
        <FormVeiculo veiculo={veiculo} clientes={clientes ?? []} somenteLeitura={!editavel} consultaPlaca={consultaPlacaConfigurada() && !perfil.oficinas?.demo} />
      </Cartao>
      {editavel && <div className="mt-6"><ExcluirVeiculo id={veiculo.id} /></div>}
    </>
  );
}
