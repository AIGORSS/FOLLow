"use server";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { NOMES_STATUS, STATUS_ENCERRADOS, type StatusAtendimento } from "@/lib/tipos";
import { buscaPorDescricao } from "@/lib/veiculo-modelo";
import { formatarPlaca, formatarTelefone, limparBusca, normalizarPlaca, somenteDigitos, validarPlaca } from "@/lib/validacao";

export type ResultadoRapido = { id: string; titulo: string; detalhe: string; href: string; grupo: "Veículos" | "Clientes" | "Atendimentos" };

/** Busca curta para a paleta (Ctrl+K): poucos resultados, cada um já com a ação mais provável. */
export async function buscarRapido(entrada: string): Promise<ResultadoRapido[]> {
  const { supabase, perfil } = await exigirPerfil();
  const editor = podeEditarCadastros(perfil.papel);
  const q = limparBusca(entrada);
  if (q.length < 2) return [];
  const placa = normalizarPlaca(q);
  const digitos = somenteDigitos(q);
  const soNumero = /^#?\d{1,6}$/.test(q);

  const descricao = buscaPorDescricao(q);
  const filtrosVeic = descricao?.filtros ?? [`modelo.ilike.%${q}%`, `marca.ilike.%${q}%`, `versao.ilike.%${q}%`, `motorizacao.ilike.%${q}%`];
  if (placa.length >= 3 && /[A-Z]/.test(placa)) filtrosVeic.push(`placa.like.%${placa}%`);
  const filtrosCli = [`nome.ilike.%${q}%`];
  if (digitos.length >= 4) filtrosCli.push(`telefone.like.%${digitos}%`);

  const [v, c, a] = await Promise.all([
    supabase.from("veiculos")
      .select("id, placa, marca, modelo, versao, ano, cor, motorizacao, combustivel, clientes(nome), atendimentos(id, numero, status)")
      .or(filtrosVeic.join(",")).order("placa").limit(descricao ? 100 : 6),
    supabase.from("clientes").select("id, nome, telefone").or(filtrosCli.join(",")).order("nome").limit(5),
    soNumero
      ? supabase.from("atendimentos").select("id, numero, status, veiculos(placa)").eq("numero", Number(q.replace("#", ""))).limit(3)
      : Promise.resolve({ data: [] }),
  ]);

  const r: ResultadoRapido[] = [];
  for (const at of (a.data ?? []) as unknown as { id: string; numero: number; status: StatusAtendimento; veiculos: { placa: string } | null }[]) {
    r.push({ id: `a:${at.id}`, grupo: "Atendimentos", titulo: `Nº ${at.numero}${at.veiculos ? ` · ${formatarPlaca(at.veiculos.placa)}` : ""}`, detalhe: NOMES_STATUS[at.status], href: `/atendimentos/${at.id}` });
  }
  const veiculos = ((v.data ?? []) as unknown as {
    id: string; placa: string; marca: string | null; modelo: string | null; ano: number | null;
    cor: string | null; versao: string | null; motorizacao: string | null; combustivel: string | null; clientes: { nome: string } | null;
    atendimentos: { id: string; numero: number; status: StatusAtendimento }[];
  }[]).filter((x) => !descricao || descricao.confere(x) || (placa.length >= 3 && x.placa.includes(placa))).slice(0, 6);
  for (const ve of veiculos) {
    const aberto = ve.atendimentos.filter((x) => !STATUS_ENCERRADOS.includes(x.status)).sort((x, y) => y.numero - x.numero)[0];
    const desc = [[ve.marca, ve.modelo].filter(Boolean).join(" "), ve.clientes?.nome].filter(Boolean).join(" · ");
    r.push(aberto
      ? { id: `v:${ve.id}`, grupo: "Veículos", titulo: formatarPlaca(ve.placa), detalhe: `${desc ? `${desc} · ` : ""}Abrir OS nº ${aberto.numero} (${NOMES_STATUS[aberto.status]})`, href: `/atendimentos/${aberto.id}` }
      : { id: `v:${ve.id}`, grupo: "Veículos", titulo: formatarPlaca(ve.placa), detalhe: desc || "Ver veículo", href: `/veiculos/${ve.id}` });
  }
  for (const cl of (c.data ?? []) as { id: string; nome: string; telefone: string | null }[]) {
    r.push({ id: `c:${cl.id}`, grupo: "Clientes", titulo: cl.nome, detalhe: cl.telefone ? formatarTelefone(cl.telefone) : "Ver cliente", href: `/clientes/${cl.id}` });
  }
  // Placa completa que não existe: atalho para abrir o atendimento já com a placa.
  if (editor && validarPlaca(placa) && !veiculos.some((ve) => ve.placa === placa)) {
    r.push({ id: `n:${placa}`, grupo: "Veículos", titulo: `Novo atendimento para ${formatarPlaca(placa)}`, detalhe: "Placa ainda não cadastrada", href: `/atendimentos/novo?placa=${placa}` });
  }
  return r;
}
