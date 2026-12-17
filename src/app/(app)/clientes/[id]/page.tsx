import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import type { Cliente, Veiculo } from "@/lib/tipos";
import { linkWhatsApp } from "@/lib/validacao";
import { Alerta, BotaoLink, Cabecalho, Cartao, Vazio, CabecalhoPainel } from "@/components/ui";
import { FormCliente } from "../form-cliente";
import { ExcluirCliente } from "../excluir";
import { AnonimizarCliente } from "../privacidade-cliente";
import { CartaoVeiculo } from "@/components/veiculo/cartao-veiculo";
import { BuscarFotosModelos } from "@/components/veiculo/foto-modelo";
import { carregarFotosVeiculos } from "@/lib/veiculo-foto";
import { pendenciasTomador } from "@/lib/fiscal";

export const metadata: Metadata = { title: "Cliente" };

export default async function DetalheCliente({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await exigirPerfil();
  const [{ data: cliente }, { data: veiculos }] = await Promise.all([
    supabase.from("clientes").select("*").eq("id", id).maybeSingle(),
    supabase.from("veiculos").select("id, placa, marca, modelo, ano, cor, versao, motorizacao, combustivel").eq("cliente_id", id).order("placa"),
  ]);
  if (!cliente) notFound();

  const c = cliente as Cliente;
  const lista = (veiculos ?? []) as Pick<Veiculo, "id" | "placa" | "marca" | "modelo" | "ano" | "cor" | "versao" | "motorizacao" | "combustivel">[];
  const { fotos, buscar } = await carregarFotosVeiculos(supabase, lista);
  const anonimizado = Boolean(c.anonimizado_em);
  const editavel = podeEditarCadastros(perfil.papel) && !anonimizado;
  const whats = linkWhatsApp(c.telefone);
  const pendFiscal = c.tipo_pessoa === "PJ" && !anonimizado ? pendenciasTomador(c) : null;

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

      {anonimizado && (
        <div className="mb-4">
          <Alerta tipo="info">
            Cliente anonimizado em {new Date(c.anonimizado_em!).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} (LGPD).
            Os dados pessoais foram apagados; os atendimentos continuam nos relatórios.
          </Alerta>
        </div>
      )}
      <section className="mb-6">
        <CabecalhoPainel titulo="Veículos" icone="caixa" tom="grafite" className="mb-3" />
        {lista.length === 0 ? (
          <Vazio titulo="Nenhum veículo cadastrado" />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {lista.map((v) => (
              <li key={v.id}>
                <Link href={`/veiculos/${v.id}`} className="block painel p-4 hover:border-marca-500">
                  <CartaoVeiculo veiculo={v} foto={fotos.get(v.id)} compacto />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {editavel && buscar.size > 0 && <BuscarFotosModelos modelos={[...buscar.values()]} />}
      </section>

      {pendFiscal && (
        <div className="mb-6">
          {pendFiscal.length === 0 ? (
            <Alerta tipo="sucesso">Dados para nota fiscal completos: a empresa pode ser tomadora da NFS-e e destinatária da NF-e.</Alerta>
          ) : (
            <Alerta tipo="info">
              Para emitir nota fiscal para esta empresa, complete no cadastro abaixo: {pendFiscal.join(", ")}.
            </Alerta>
          )}
        </div>
      )}

      <Cartao>
        <CabecalhoPainel titulo="Cadastro" icone="nota" tom="marca" />
        <FormCliente cliente={c} somenteLeitura={!editavel} />
      </Cartao>

      {podeEditarCadastros(perfil.papel) && (
        <Cartao className="mt-6 flex flex-col gap-3">
          <CabecalhoPainel titulo="Dados pessoais (LGPD)" icone="pasta" tom="grafite" className="mb-0" />
          <p className="text-sm text-slate-600">
            Se o cliente pedir: baixe tudo o que a oficina guarda sobre ele (acesso e portabilidade) ou, só o administrador,
            anonimize o cadastro (exclusão). Os registros do serviço ficam pelo prazo da lei.
          </p>
          <div className="flex flex-wrap items-start gap-3">
            <a href={`/clientes/${c.id}/dados`} download
              className="botao-3d botao-3d-claro inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50">
              Baixar dados do cliente
            </a>
            {perfil.papel === "admin" && !anonimizado && <AnonimizarCliente id={c.id} />}
          </div>
        </Cartao>
      )}

      {editavel && (
        <div className="mt-6"><ExcluirCliente id={c.id} /></div>
      )}
    </>
  );
}
