import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { Icone, type NomeIcone } from "@/components/icone";
import { Logo } from "@/components/marca";

export const metadata: Metadata = {
  title: { absolute: "AutoSyn · gestão de oficina mecânica" },
  description:
    "Check-list com fotos, orçamento aprovado pelo WhatsApp, ordem de serviço, pátio e agenda. O cliente acompanha tudo por um link.",
};

const RECURSOS: { icone: NomeIcone; titulo: string; texto: string }[] = [
  { icone: "camera", titulo: "Check-list com fotos", texto: "Avarias marcadas no desenho do carro, fotos guiadas, pertences e assinatura do cliente no celular. Funciona até sem sinal." },
  { icone: "conversa", titulo: "Orçamento aprovado no link", texto: "O cliente recebe pelo WhatsApp, vê foto e motivo de cada item e aprova o que quiser. Nada de “quem autorizou isso?”." },
  { icone: "chave", titulo: "OS e pátio em tempo real", texto: "Cada mecânico vê o que fazer, aponta o tempo e pede peça. O balcão vê o pátio inteiro e o que está parado." },
  { icone: "calendario", titulo: "Agenda com lembrete", texto: "Horários do dia, confirmação e lembrete pelo WhatsApp e aviso de quem não apareceu." },
  { icone: "celular", titulo: "Cliente acompanha", texto: "Um link mostra a etapa do serviço, o orçamento e a entrega, com o nome e a cor da sua oficina." },
  { icone: "dinheiro", titulo: "Financeiro e indicadores", texto: "Contas a pagar e receber, comissões, recibo, meta do mês e quanto cada serviço rende." },
  { icone: "peca", titulo: "Estoque de peças", texto: "Baixa automática na OS, aviso de estoque mínimo e pedido ao fornecedor com as peças que faltam." },
  { icone: "posvenda", titulo: "Pós-venda", texto: "Lembrete de revisão, pesquisa de satisfação e garantia vencendo: o cliente volta sem você precisar lembrar." },
];

const PASSOS = [
  { titulo: "Crie a sua conta", texto: "Com o e-mail do responsável pela oficina." },
  { titulo: "Peça o acesso", texto: "Conte o nome e a cidade da oficina. Conferimos e liberamos; você recebe um e-mail." },
  { titulo: "Chame a equipe", texto: "Convide o balcão e os mecânicos. Cada um vê só o que precisa." },
];

const PAPEIS = [
  { titulo: "Dono", texto: "Painel do dia, faturamento, meta e o que precisa de atenção." },
  { titulo: "Balcão", texto: "Recebe o carro, faz o check-list, monta e envia o orçamento." },
  { titulo: "Mecânico", texto: "Lista do que fazer, cronômetro, fotos e pedido de peça com um toque." },
  { titulo: "Cliente", texto: "Aprova pelo celular e acompanha o carro sem precisar ligar." },
];

/** Capturas reais do app, com a oficina fictícia “Auto Center Modelo”. */
const TELAS: { img: string; alt: string; rotulo: string; titulo: string; texto: string }[] = [
  {
    img: "painel", rotulo: "Painel", titulo: "O dia da oficina numa tela só",
    alt: "Painel do AutoSyn com pendências do dia, agenda de hoje e clientes a avisar",
    texto: "Contas vencendo, peças a pedir, pedidos de horário, carro atrasado e cliente para avisar: o que precisa de você aparece primeiro, com o botão para resolver.",
  },
  {
    img: "patio", rotulo: "Pátio", titulo: "Todos os carros, etapa por etapa",
    alt: "Pátio em colunas com os carros por etapa, mecânico, box e previsão",
    texto: "Arraste o cartão para mudar a etapa. Veja quem está atrasado, parado ou sem mecânico, e quanto há em orçamentos em cada coluna.",
  },
  {
    img: "atendimento", rotulo: "Ordem de serviço", titulo: "Cada tarefa com dono e cronômetro",
    alt: "Ordem de serviço com tarefas, mecânico responsável e tempo trabalhado",
    texto: "O orçamento aprovado vira tarefas. O mecânico inicia, pausa e conclui; o balcão acompanha o progresso e o tempo de cada serviço.",
  },
  {
    img: "agenda", rotulo: "Agenda", titulo: "Agenda com pedidos pela internet",
    alt: "Agenda da semana com um pedido de horário feito pela internet aguardando resposta",
    texto: "O cliente escolhe o horário no link da oficina, você aceita ou recusa com um toque e a confirmação sai pronta para o WhatsApp.",
  },
  {
    img: "indicadores", rotulo: "Indicadores", titulo: "Números que mostram para onde ir",
    alt: "Indicadores de faturamento, ticket médio, aprovação de orçamentos e margem em peças",
    texto: "Faturamento, ticket médio, aprovação de orçamentos, entregas no prazo e margem em peças, comparados com o período anterior.",
  },
  {
    img: "financeiro", rotulo: "Financeiro", titulo: "O que entrou, o que saiu, o que falta",
    alt: "Financeiro com entradas, saídas, resultado e contas a pagar",
    texto: "Caixa do mês, contas a pagar com vencimento e o que os clientes ainda devem. Sem planilha paralela.",
  },
];

const TELAS_CELULAR: { img: string; alt: string; titulo: string; texto: string }[] = [
  { img: "minhas", titulo: "Mecânico", texto: "Tarefa em andamento com cronômetro.", alt: "Tela Minhas OS do mecânico com cronômetro da tarefa em andamento" },
  { img: "orcamento", titulo: "Orçamento", texto: "O cliente aprova pelo celular.", alt: "Orçamento aberto pelo cliente no celular com botão de aprovar" },
  { img: "acompanhamento", titulo: "Acompanhamento", texto: "Etapa e previsão de entrega.", alt: "Página de acompanhamento do cliente com a linha do tempo do serviço" },
  { img: "agendar", titulo: "Agenda online", texto: "O cliente pede o horário.", alt: "Página pública para o cliente escolher o serviço, o dia e o horário" },
];

function Marca({ claro = false }: { claro?: boolean }) {
  return <Logo claro={claro} className="text-2xl" />;
}

/** Celular ilustrativo com a linha do tempo que o cliente recebe. */
function CelularExemplo() {
  const etapas = [
    { t: "Carro recebido", h: "08:12", feito: true },
    { t: "Orçamento aprovado", h: "10:40", feito: true },
    { t: "Em serviço", h: "agora", feito: true, atual: true },
    { t: "Pronto para retirar", h: "", feito: false },
  ];
  return (
    <div aria-hidden className="mx-auto w-full max-w-[280px] rounded-[2.2rem] border-[6px] border-[#1f2937] bg-[#f8fafc] p-4 shadow-2xl shadow-black/40">
      <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-[#cbd5e1]" />
      <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Oficina do Zé</p>
      <p className="mt-1 text-lg font-bold text-[#0f172a]">Onix · ABC1D23</p>
      <div className="mt-3 rounded-xl bg-[#eff6ff] p-3 text-sm text-[#1e3a8a]">
        Previsão de entrega: <strong>hoje, 17h</strong>
      </div>
      <ol className="mt-4 space-y-3">
        {etapas.map((e) => (
          <li key={e.t} className="flex items-center gap-3">
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                e.atual ? "bg-[#2563eb] text-white ring-4 ring-[#bfdbfe]" : e.feito ? "bg-[#16a34a] text-white" : "bg-[#e2e8f0] text-[#94a3b8]"
              }`}
            >
              {e.feito && !e.atual ? "✓" : ""}
            </span>
            <span className={`flex-1 text-sm ${e.feito ? "font-semibold text-[#0f172a]" : "text-[#94a3b8]"}`}>{e.t}</span>
            <span className="text-xs text-[#64748b]">{e.h}</span>
          </li>
        ))}
      </ol>
      <div className="mt-5 rounded-xl bg-[#16a34a] py-2.5 text-center text-sm font-semibold text-white">Falar com a oficina</div>
    </div>
  );
}

export default function PaginaApresentacao() {
  return (
    <div className="min-h-dvh bg-white text-slate-900">
      <header className="bg-[#111827]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
          <Marca claro />
          <nav className="flex items-center gap-2 text-sm font-semibold">
            <Link href="/planos" className="hidden rounded-lg px-3 py-2 min-[400px]:block text-[#e2e8f0] hover:bg-white/10">Planos</Link>
            <Link href="/entrar" className="rounded-lg px-3 py-2 text-[#e2e8f0] hover:bg-white/10">Entrar</Link>
            <Link href="/cadastro" className="rounded-lg bg-[#2563eb] px-3 py-2 text-white hover:bg-[#1d4ed8]">Criar conta</Link>
          </nav>
        </div>

        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-8 md:grid-cols-[1.2fr_1fr] md:pb-24 md:pt-14">
          <div>
            <p className="mb-3 inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[#93c5fd]">
              Gestão de oficina mecânica
            </p>
            <h1 className="text-balance text-4xl font-extrabold leading-tight text-white md:text-5xl">
              A oficina inteira a um clique, do check-list à entrega.
            </h1>
            <p className="mt-4 max-w-xl text-lg text-[#cbd5e1]">
              Check-list com fotos, orçamento aprovado pelo WhatsApp, ordem de serviço, pátio e agenda. E o cliente
              acompanha tudo por um link, sem ligar para perguntar.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/cadastro" className="flex min-h-12 items-center justify-center rounded-xl bg-[#2563eb] px-6 text-base font-semibold text-white hover:bg-[#1d4ed8]">
                Pedir acesso para minha oficina
              </Link>
              <Link href="/demo" className="botao-3d botao-3d-escuro flex min-h-12 items-center justify-center rounded-xl border border-[#475569] px-6 text-base font-semibold text-white hover:bg-white/10">
                Experimentar sem cadastro
              </Link>
            </div>
            <p className="mt-4 text-sm text-[#94a3b8]">Funciona no navegador e instala no celular como aplicativo. A demonstração abre uma oficina de exemplo só sua.</p>
          </div>
          <CelularExemplo />
        </section>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-center text-3xl font-extrabold">Tudo o que acontece com o carro, num lugar só</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-slate-600">
            Feito para a rotina de oficina: botões grandes, pouco digitar e foto em vez de papel.
          </p>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {RECURSOS.map((r) => (
              <li key={r.titulo} className="rounded-2xl border border-slate-200 p-5">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-marca-50 text-marca-700">
                  <Icone nome={r.icone} className="h-6 w-6" />
                </span>
                <h3 className="mt-4 font-bold">{r.titulo}</h3>
                <p className="mt-1 text-sm text-slate-600">{r.texto}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-slate-50" aria-labelledby="por-dentro">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <h2 id="por-dentro" className="text-center text-3xl font-extrabold">Veja o AutoSyn por dentro</h2>
            <p className="mx-auto mt-3 max-w-2xl text-center text-slate-600">
              Telas reais do sistema, com uma oficina e clientes fictícios.
            </p>
            <div className="mt-12 space-y-16 md:space-y-24">
              {TELAS.map((t, i) => (
                <figure key={t.img} className={`grid items-center gap-6 md:gap-10 ${i % 2 ? "md:grid-cols-[1fr_1.6fr]" : "md:grid-cols-[1.6fr_1fr]"}`}>
                  <div className={`min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 ${i % 2 ? "md:order-2" : ""}`}>
                    <div aria-hidden className="flex items-center gap-1.5 border-b border-slate-200 bg-slate-100 px-3 py-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#f87171]" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#fbbf24]" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#4ade80]" />
                    </div>
                    <Image src={`/apresentacao/${t.img}.webp`} alt={t.alt} width={1600} height={1000} sizes="(min-width: 768px) 680px, 100vw" className="block h-auto w-full" />
                  </div>
                  <figcaption className={i % 2 ? "md:order-1" : ""}>
                    <p className="text-sm font-semibold uppercase tracking-wide text-marca-700">{t.rotulo}</p>
                    <h3 className="mt-2 text-2xl font-extrabold">{t.titulo}</h3>
                    <p className="mt-3 text-slate-600">{t.texto}</p>
                  </figcaption>
                </figure>
              ))}
            </div>

            <h3 className="mt-20 text-center text-2xl font-extrabold">No celular do mecânico e do cliente</h3>
            <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
              {TELAS_CELULAR.map((t) => (
                <li key={t.img} className="text-center">
                  <div className="mx-auto max-w-[230px] overflow-hidden rounded-[1.8rem] border-[5px] border-[#1f2937] bg-white shadow-xl shadow-slate-900/15">
                    <Image src={`/apresentacao/${t.img}.webp`} alt={t.alt} width={780} height={1688} sizes="230px" className="block h-auto w-full" />
                  </div>
                  <p className="mt-4 font-bold">{t.titulo}</p>
                  <p className="text-sm text-slate-600">{t.texto}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section>
          <div className="mx-auto max-w-6xl px-4 py-16">
            <h2 className="text-center text-3xl font-extrabold">Cada pessoa vê o que precisa</h2>
            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PAPEIS.map((p) => (
                <li key={p.titulo} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h3 className="text-lg font-bold text-marca-700">{p.titulo}</h3>
                  <p className="mt-1 text-sm text-slate-600">{p.texto}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-4 py-16">
          <h2 className="text-center text-3xl font-extrabold">Como começar</h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            {PASSOS.map((p, i) => (
              <li key={p.titulo} className="text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-marca-600 text-lg font-bold text-white">{i + 1}</span>
                <h3 className="mt-4 font-bold">{p.titulo}</h3>
                <p className="mt-1 text-sm text-slate-600">{p.texto}</p>
              </li>
            ))}
          </ol>
          <div className="mt-10 rounded-2xl border border-slate-200 p-5 text-sm text-slate-600">
            <p className="font-semibold text-slate-900">Seus dados e os dos seus clientes protegidos</p>
            <p className="mt-1">
              Cada oficina só enxerga os próprios dados. Os links enviados aos clientes expiram, as fotos antigas são apagadas no
              prazo que você escolher e o cliente pode pedir os dados dele, como manda a LGPD.
            </p>
          </div>
        </section>

        <section className="bg-[#111827]">
          <div className="mx-auto max-w-4xl px-4 py-14 text-center">
            <h2 className="text-3xl font-extrabold text-white">Quer testar na sua oficina?</h2>
            <p className="mx-auto mt-3 max-w-xl text-[#cbd5e1]">Mexa numa oficina de exemplo agora mesmo, ou crie a conta e peça o acesso. Avisamos por e-mail assim que estiver liberado.</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/cadastro" className="flex min-h-12 items-center justify-center rounded-xl bg-[#2563eb] px-6 font-semibold text-white hover:bg-[#1d4ed8]">
                Criar conta
              </Link>
              <Link href="/demo" className="botao-3d botao-3d-escuro flex min-h-12 items-center justify-center rounded-xl border border-[#475569] px-6 font-semibold text-white hover:bg-white/10">
                Ver a demonstração
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-sm text-slate-500 sm:flex-row">
        <Marca />
        <p>Gestão de oficina mecânica · {new Date().getFullYear()}</p>
      </footer>
    </div>
  );
}
