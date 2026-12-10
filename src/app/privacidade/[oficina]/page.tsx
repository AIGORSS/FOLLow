import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { CabecalhoPublico, estiloMarca } from "@/components/publico";
import { canalPrivacidade, meses } from "@/lib/privacidade";
import { formatarTelefone } from "@/lib/validacao";

export const metadata: Metadata = { title: "Política de privacidade", robots: { index: false, follow: false } };

type Politica = {
  nome: string; logo: string | null; cor: string | null; telefone: string | null; email: string | null; endereco: string | null;
  contato: string | null; retencao_midia_meses: number; validade_links_dias: number; anonimizar_inativos_anos: number;
};

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="mb-5">
      <h2 className="mb-1.5 text-lg font-semibold">{titulo}</h2>
      <div className="space-y-2 text-slate-700">{children}</div>
    </section>
  );
}

export default async function PoliticaPrivacidade({ params }: { params: Promise<{ oficina: string }> }) {
  const { oficina } = await params;
  if (!z.uuid().safeParse(oficina).success) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("politica_privacidade", { p_oficina: oficina });
  if (!data) notFound();
  const p = data as Politica;
  const canal = canalPrivacidade(p);
  const canalTexto = canal && /^\d{10,13}$/.test(canal) ? formatarTelefone(canal) : canal;

  return (
    <main style={estiloMarca(p.cor)} className="mx-auto max-w-2xl px-4 py-6 pb-16">
      <CabecalhoPublico
        identidade={{ nome: p.nome, logo: p.logo, cor: p.cor, telefone: p.telefone }}
        nomeReserva={p.nome}
        detalhe="Política de privacidade"
      />
      <h1 className="mb-4 text-2xl font-bold">Como a {p.nome} cuida dos seus dados</h1>

      <Secao titulo="Quem somos">
        <p>
          A {p.nome} é a responsável (controladora) pelos dados dos clientes atendidos.
          {p.endereco && <> Endereço: {p.endereco}.</>}
          {canalTexto && <> Para assuntos de privacidade, fale com a gente por <strong>{canalTexto}</strong>.</>}
        </p>
        <p>Usamos o sistema AutoSyn, que guarda os dados em nosso nome e só para prestar o serviço (operador).</p>
      </Secao>

      <Secao titulo="Quais dados usamos">
        <ul className="list-disc space-y-1 pl-5">
          <li>Seus dados de contato: nome, telefone, e-mail, CPF/CNPJ e endereço, quando informados.</li>
          <li>Dados do veículo: placa, marca, modelo, quilometragem, fotos e vídeos do estado do carro.</li>
          <li>Registros do serviço: check-list, orçamento, aprovação (com data, hora e IP), assinatura, pagamentos e entrega.</li>
        </ul>
      </Secao>

      <Secao titulo="Para que usamos">
        <ul className="list-disc space-y-1 pl-5">
          <li>Executar o serviço, enviar o orçamento e avisar sobre o seu carro (execução do contrato).</li>
          <li>Comprovar o estado do veículo e o que foi autorizado (exercício regular de direitos).</li>
          <li>Emitir documentos fiscais (obrigação legal).</li>
          <li>Lembrar da revisão e pedir sua avaliação (legítimo interesse). Você pode pedir para não receber.</li>
          <li>Promoções e novidades, só se você autorizar. Dá para retirar a autorização quando quiser.</li>
        </ul>
      </Secao>

      <Secao titulo="Com quem compartilhamos">
        <p>
          Não vendemos seus dados. Eles ficam no AutoSyn e nos provedores de nuvem que ele usa (banco de dados no Brasil;
          alguns serviços de hospedagem e e-mail ficam nos Estados Unidos, com contratos de proteção de dados).
          Também compartilhamos quando a lei exige, como com autoridades fiscais.
        </p>
      </Secao>

      <Secao titulo="Por quanto tempo guardamos">
        <ul className="list-disc space-y-1 pl-5">
          <li>Fotos e vídeos do veículo: {meses(p.retencao_midia_meses)} após a entrega. Se houver reclamação ou garantia em aberto, até resolver.</li>
          <li>Registros do serviço (ordem de serviço, orçamento aprovado, assinatura, pagamentos): 5 anos após a entrega, como pedem o Código de Defesa do Consumidor e a lei fiscal.</li>
          <li>Links enviados a você: deixam de abrir {p.validade_links_dias} dias após a entrega ou o horário marcado.</li>
          {p.anonimizar_inativos_anos > 0 && (
            <li>Se você ficar {p.anonimizar_inativos_anos} {p.anonimizar_inativos_anos === 1 ? "ano" : "anos"} sem usar nossos serviços, seu nome e contatos são apagados.</li>
          )}
        </ul>
      </Secao>

      <Secao titulo="Seus direitos">
        <p>
          Você pode pedir: confirmação de que tratamos seus dados, acesso a eles, correção, uma cópia (portabilidade),
          exclusão ou anonimização e a retirada da autorização para promoções (LGPD, art. 18).
          {canalTexto ? <> Peça por <strong>{canalTexto}</strong>.</> : " Peça na oficina."}
          {" "}Os registros que a lei manda guardar ficam até o fim do prazo, mesmo após um pedido de exclusão.
        </p>
        <p>Se não ficar satisfeito, você pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).</p>
      </Secao>

      <Secao titulo="Segurança">
        <p>
          O acesso ao sistema é individual e com senha; cada oficina só vê os próprios dados; as fotos ficam em armazenamento
          privado e os links enviados a você usam códigos difíceis de adivinhar, que expiram.
        </p>
      </Secao>

      {(p.telefone || p.email) && (
        <p className="text-sm text-slate-500">
          Contato da oficina: {[formatarTelefone(p.telefone), p.email].filter(Boolean).join(" · ")}
        </p>
      )}
      <p className="mt-6 text-center text-xs text-slate-400">AutoSyn · gestão de oficina</p>
    </main>
  );
}
