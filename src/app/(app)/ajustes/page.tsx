import Link from "next/link";
import type { Metadata } from "next";
import { exigirPerfil } from "@/lib/sessao";
import { NOMES_PAPEIS } from "@/lib/tipos";
import { Cabecalho } from "@/components/ui";
import { minhaLicenca } from "@/lib/licenca-servidor";
import { CartaoPlano } from "@/components/licenca/cartao-plano";
import { origemAtual } from "@/lib/origem";
import type { Fatura } from "@/lib/licenca";

export const metadata: Metadata = { title: "Ajustes" };

export default async function PaginaAjustes() {
  const { perfil, email, supabase } = await exigirPerfil();
  const admin = perfil.papel === "admin";
  const [licenca, faturas, origem] = admin
    ? await Promise.all([minhaLicenca(), supabase.rpc("minhas_faturas").then((r) => (r.data ?? []) as Fatura[]), origemAtual()])
    : [null, [] as Fatura[], ""];
  const itens = [
    { href: "/ajustes/servicos", titulo: "Serviços", descricao: "Mão de obra com valor padrão para os orçamentos" },
    { href: "/ajustes/pecas", titulo: "Peças", descricao: "Custo, preço de venda e margem" },
    { href: "/ajustes/fornecedores", titulo: "Fornecedores", descricao: "Contatos para cotação de peças" },
    { href: "/equipe", titulo: "Equipe", descricao: "Pessoas com acesso, convites e perfis" },
    ...(admin
      ? [
          { href: "/ajustes/oficina", titulo: "Dados da oficina", descricao: "Nome, contatos, margem de peças e validade dos orçamentos" },
          { href: "/ajustes/fiscal", titulo: "Dados fiscais", descricao: "Razão social, inscrições, endereço e padrões das notas de serviço (NFS-e) e de peças (NF-e)" },
          { href: "/ajustes/agenda", titulo: "Agenda online", descricao: "Link para o cliente pedir horário, dias e horários de atendimento" },
          { href: "/ajustes/modelos", titulo: "Modelos de check-list", descricao: "Itens verificados na entrada do veículo" },
          { href: "/ajustes/privacidade", titulo: "Privacidade (LGPD)", descricao: "Prazos de guarda, contato do titular e política de privacidade" },
        ]
      : []),
  ];

  return (
    <>
      <Cabecalho titulo="Ajustes" descricao={`${perfil.nome} · ${NOMES_PAPEIS[perfil.papel]} · ${email}`} />
      {licenca && <CartaoPlano licenca={licenca} faturas={faturas} origem={origem} />}
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {itens.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="flex items-center justify-between gap-3 px-4 py-4 hover:bg-slate-50">
              <div>
                <p className="font-medium">{i.titulo}</p>
                <p className="text-sm text-slate-500">{i.descricao}</p>
              </div>
              <span aria-hidden className="text-slate-400">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
