import { z } from "zod";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";

// Pedido de acesso/portabilidade do titular (LGPD art. 18, II e V): tudo o que a oficina
// guarda sobre o cliente, em JSON. Sem tokens de links nem dados internos de outras pessoas.
export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response("Não encontrado", { status: 404 });
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) return new Response("Sem permissão", { status: 403 });

  const { data: cliente } = await supabase
    .from("clientes")
    .select("nome, tipo_pessoa, documento, telefone, email, cep, endereco, logradouro, numero, complemento, bairro, municipio, uf, codigo_ibge, nome_fantasia, indicador_ie, inscricao_estadual, inscricao_municipal, email_nota, observacoes, aceita_marketing, marketing_em, anonimizado_em, created_at")
    .eq("id", id).maybeSingle();
  if (!cliente) return new Response("Não encontrado", { status: 404 });

  const { data: atendimentos } = await supabase
    .from("atendimentos")
    .select("id, numero, status, created_at, previsao_entrega, entregue_em, garantia_ate, relato_cliente, veiculos(placa, marca, modelo, ano, cor)")
    .eq("cliente_id", id).order("numero");
  const ids = (atendimentos ?? []).map((a) => a.id as string);
  const porAtendimento = (tabela: string, colunas: string) =>
    ids.length ? supabase.from(tabela).select(colunas).in("atendimento_id", ids) : Promise.resolve({ data: [] });

  const [veiculos, orcamentos, pagamentos, checklists, retiradas, pesquisas, agendamentos, oficina] = await Promise.all([
    supabase.from("veiculos").select("placa, marca, modelo, versao, ano, cor, chassi, created_at").eq("cliente_id", id),
    porAtendimento("orcamentos", "atendimento_id, versao, status, total, total_aprovado, enviado_em, respondido_em, resposta_nome, resposta_ip, orcamento_itens(descricao, tipo, quantidade, preco_unitario, desconto, aprovado)"),
    porAtendimento("pagamentos", "atendimento_id, valor, forma, recebido_em"),
    porAtendimento("checklists", "atendimento_id, tipo, km, combustivel, observacoes, finalizado_em, assinado_por, objetos"),
    porAtendimento("retiradas", "atendimento_id, autorizado_nome, autorizado_em, retirado_tipo, retirado_nome, retirado_em, confirmado_em, confirmado_nome"),
    porAtendimento("pesquisas_satisfacao", "atendimento_id, nota, comentario, created_at"),
    supabase.from("agendamentos").select("nome, telefone, servico, inicio, status").eq("cliente_id", id),
    supabase.from("oficinas").select("nome, cnpj, telefone, email, endereco, privacidade_contato").eq("id", perfil.oficina_id).single(),
  ]);

  const numeroDe = new Map((atendimentos ?? []).map((a) => [a.id as string, a.numero as number]));
  const comNumero = (linhas: unknown) =>
    ((linhas ?? []) as Record<string, unknown>[]).map(({ atendimento_id, ...resto }) => ({ atendimento: numeroDe.get(atendimento_id as string), ...resto }));

  const corpo = {
    gerado_em: new Date().toISOString(),
    controladora: oficina.data,
    titular: cliente,
    veiculos: veiculos.data ?? [],
    atendimentos: (atendimentos ?? []).map(({ id: _id, ...a }) => a),
    orcamentos: comNumero(orcamentos.data),
    pagamentos: comNumero(pagamentos.data),
    checklists: comNumero(checklists.data),
    retiradas: comNumero(retiradas.data),
    pesquisas: comNumero(pesquisas.data),
    agendamentos: agendamentos.data ?? [],
  };
  const nome = `dados-cliente-${new Date().toISOString().slice(0, 10)}.json`;
  return new Response(JSON.stringify(corpo, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nome}"`,
      "Cache-Control": "no-store",
    },
  });
}
