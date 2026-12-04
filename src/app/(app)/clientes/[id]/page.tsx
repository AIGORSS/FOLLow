import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import type { Cliente, Veiculo } from "@/lib/tipos";
import { formatarPlaca, linkWhatsApp } from "@/lib/validacao";
import { BotaoLink, Cabecalho, Cartao, Placa, Vazio } from "@/components/ui";
import { FormCliente } from "../form-cliente";
import { ExcluirCliente } from "../excluir";

export const metadata: Metadata = { title: "Cliente" };

export default async function DetalheCliente({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await exigirPerfil();
  const [{ data: cliente }, { data: veiculos }] = await Promise.all([
    supabase.from("clientes").select("*").eq("id", id).maybeSingle(),
    supabase.from("veiculos").select("id, placa, marca, modelo, ano, cor").eq("cliente_id", id).order("placa"),
  ]);
  if (!cliente) notFound();

  const c = cliente as Cliente;
  const lista = (veiculos ?? []) as Pick<Veiculo, "id" | "placa" | "marca" | "modelo" | "ano" | "cor">[];
  const editavel = podeEditarCadastros(perfil.papel);
  const whats = linkWhatsApp(c.telefone);

  return (
    <>
      <Cabecalho
        titulo={c.nome}
        descricao="Dados do cliente e veículos"
        acoes={
          <>
            {whats && <BotaoLink variante="secundario" href={whats} target="_blank" rel="noopener noreferrer">WhatsApp</BotaoLink>}
            {editavel && <BotaoLink href={`/veiculos/novo?cliente=${c.id}`}>Adicionar veículo</BotaoLink>}
          </>
        }
      />

      <section className="mb-6">
        <h2 className="mb-3 font-semibold">Veículos</h2>
        {lista.length === 0 ? (
          <Vazio titulo="Nenhum veículo cadastrado" />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {lista.map((v) => (
              <li key={v.id}>
                <Link href={`/veiculos/${v.id}`} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 hover:border-marca-500">
                  <Placa valor={formatarPlaca(v.placa)} />
                  <span className="truncate text-sm">
                    {[v.marca, v.modelo, v.ano, v.cor].filter(Boolean).join(" · ") || "Sem detalhes"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Cartao>
        <h2 className="mb-4 font-semibold">Cadastro</h2>
        <FormCliente cliente={c} somenteLeitura={!editavel} />
      </Cartao>

      {editavel && (
        <div className="mt-6"><ExcluirCliente id={c.id} /></div>
      )}
    </>
  );
}
