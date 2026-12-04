import Link from "next/link";
import { consultaPlacaConfigurada } from "@/lib/placa-servico";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { NOMES_STATUS, type StatusAtendimento, type Veiculo } from "@/lib/tipos";
import { formatarPlaca } from "@/lib/validacao";
import { BotaoLink, Cabecalho, Cartao, Etiqueta } from "@/components/ui";
import { ExcluirVeiculo, FormVeiculo } from "../form-veiculo";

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
        <h2 className="mb-3 font-semibold">Atendimentos</h2>
        {atendimentos.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum atendimento registrado para este veículo.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {atendimentos.map((a) => (
              <li key={a.id}>
                <Link href={`/atendimentos/${a.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-marca-700">
                  <span><span className="font-semibold">#{a.numero}</span> · {new Date(a.created_at).toLocaleDateString("pt-BR")}</span>
                  <Etiqueta cor="laranja">{NOMES_STATUS[a.status]}</Etiqueta>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Cartao>
      <Cartao>
        <FormVeiculo veiculo={veiculo} clientes={clientes ?? []} somenteLeitura={!editavel} consultaPlaca={consultaPlacaConfigurada()} />
      </Cartao>
      {editavel && <div className="mt-6"><ExcluirVeiculo id={veiculo.id} /></div>}
    </>
  );
}
