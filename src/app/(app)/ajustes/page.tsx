import Link from "next/link";
import type { Metadata } from "next";
import { exigirPerfil } from "@/lib/sessao";
import { NOMES_PAPEIS } from "@/lib/tipos";
import { Cabecalho, IconeLinha } from "@/components/ui";
import { Icone } from "@/components/icone";
import { minhaLicenca } from "@/lib/licenca-servidor";
import { CartaoPlano } from "@/components/licenca/cartao-plano";
import { origemAtual } from "@/lib/origem";
import type { Fatura } from "@/lib/licenca";
import { asaasLigado } from "@/lib/asaas";
import type { Pagamento } from "@/components/licenca/pagar-assinatura";

export const metadata: Metadata = { title: "Ajustes" };

export default async function PaginaAjustes() {
  const { perfil, email, supabase } = await exigirPerfil();
  const admin = perfil.papel === "admin";
  const [licenca, faturas, origem, pagamento] = admin
    ? await Promise.all([
        minhaLicenca(),
        supabase.rpc("minhas_faturas").then((r) => (r.data ?? []) as Fatura[]),
        origemAtual(),
        asaasLigado() ? supabase.rpc("meu_pagamento").then((r) => (r.data as Pagamento | null) ?? null) : Promise.resolve(null),
      ])
    : [null, [] as Fatura[], "", null];
  const itens = [
    { href: "/ajustes/servicos", icone: "chave" as const, tom: "violeta" as const, titulo: "Serviços", descricao: "Mão de obra com valor padrão para os orçamentos" },
    { href: "/ajustes/pecas", icone: "peca" as const, tom: "marca" as const, titulo: "Peças", descricao: "Custo, preço de venda e margem" },
    { href: "/ajustes/fornecedores", icone: "caixa" as const, tom: "ambar" as const, titulo: "Fornecedores", descricao: "Contatos para cotação de peças" },
    { href: "/equipe", icone: "pessoas" as const, tom: "marca" as const, titulo: "Equipe", descricao: "Pessoas com acesso, convites e perfis" },
    ...(admin
      ? [
          { href: "/ajustes/oficina", icone: "pasta" as const, tom: "grafite" as const, titulo: "Dados da oficina", descricao: "Nome, contatos, margem de peças e validade dos orçamentos" },
          { href: "/ajustes/fiscal", icone: "nota" as const, tom: "verde" as const, titulo: "Dados fiscais", descricao: "Razão social, inscrições, endereço e padrões das notas de serviço (NFS-e) e de peças (NF-e)" },
          { href: "/ajustes/agenda", icone: "calendario" as const, tom: "marca" as const, titulo: "Agenda online", descricao: "Link para o cliente pedir horário, dias e horários de atendimento" },
          { href: "/ajustes/modelos", icone: "check" as const, tom: "verde" as const, titulo: "Modelos de check-list", descricao: "Itens verificados na entrada do veículo" },
          { href: "/ajustes/privacidade", icone: "alerta" as const, tom: "vermelho" as const, titulo: "Privacidade (LGPD)", descricao: "Prazos de guarda, contato do titular e política de privacidade" },
        ]
      : []),
  ];

  return (
    <>
      <Cabecalho titulo="Ajustes" descricao={`${perfil.nome} · ${NOMES_PAPEIS[perfil.papel]} · ${email}`} />
      {licenca && <CartaoPlano licenca={licenca} faturas={faturas} origem={origem} pagamento={pagamento} />}
      <ul className="divide-y divide-slate-100 overflow-hidden painel">
        {itens.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="linha-lista py-4">
              <IconeLinha icone={i.icone} tom={i.tom} />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{i.titulo}</p>
                <p className="text-sm text-slate-500">{i.descricao}</p>
              </div>
              <Icone nome="seta" className="seta-linha" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
