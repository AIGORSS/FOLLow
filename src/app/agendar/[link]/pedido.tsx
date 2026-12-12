"use client";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { diaDe, horaDe, nomeDia } from "@/lib/agenda";
import { formatarPlaca, linkWhatsApp } from "@/lib/validacao";
import { Alerta, AreaTexto, Campo } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { enviarPedido, horariosLivres, type EstadoPedido } from "./actions";
import type { AgendaPublica } from "./page";

const passo = "mt-6 min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm";
const tituloPasso = "mb-3 flex items-center gap-2 font-semibold";
const numero = "flex h-6 w-6 items-center justify-center rounded-full bg-marca-600 text-xs font-bold text-white";

const diaCurto = (dia: string) => nomeDia(dia, { day: "2-digit", month: "2-digit" });
const quandoTexto = (iso: string) => `${nomeDia(diaDe(iso), { weekday: "long", day: "2-digit", month: "2-digit" })} às ${horaDe(iso)}`;

export function PedidoHorario({ link, agenda }: { link: string; agenda: AgendaPublica }) {
  const { oficina } = agenda;
  const [tipo, setTipo] = useState(agenda.tipos.length === 1 ? agenda.tipos[0] : "");
  const [dia, setDia] = useState("");
  const [horarios, setHorarios] = useState<string[] | null>(null);
  const [inicio, setInicio] = useState("");
  const [carregando, iniciar] = useTransition();

  const [estado, acao] = useActionState(async (anterior: EstadoPedido, fd: FormData) => {
    const r = await enviarPedido(anterior, fd);
    if (r.estado === "ocupado" && dia) {
      // Alguém ficou com a vaga: mostra de novo só o que ainda está livre.
      setInicio("");
      setHorarios(await horariosLivres(link, dia));
    }
    return r;
  }, {});
  const v = estado.valores ?? {};
  const e = estado.campos ?? {};

  function escolherDia(d: string) {
    setDia(d);
    setInicio("");
    setHorarios(null);
    iniciar(async () => setHorarios(await horariosLivres(link, d)));
  }

  const whatsOficina = linkWhatsApp(oficina.telefone);

  if (estado.estado === "ok" && estado.token) {
    const msg = `Olá! Acabei de pedir um horário pelo site: ${v.tipo} — ${quandoTexto(v.inicio)}, placa ${formatarPlaca(v.placa ?? "")}. Nome: ${v.nome}.`;
    return (
      <section className="mt-6 flex flex-col gap-4 rounded-xl border border-green-200 bg-green-50 p-5 text-green-950" role="status">
        <p className="text-lg font-bold">Pedido enviado ✓</p>
        <p>
          <span className="font-semibold first-letter:uppercase">{quandoTexto(v.inicio)}</span> · {v.tipo}
        </p>
        <p className="text-sm">
          A {oficina.nome} vai conferir a agenda e confirmar o seu horário. Você recebe a resposta pelo WhatsApp
          e pode acompanhar ou desistir do pedido pelo link abaixo.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link href={`/ag/${estado.token}`} className="inline-flex min-h-12 flex-1 items-center justify-center botao-3d botao-3d-primario rounded-lg bg-marca-600 px-4 font-semibold text-white hover:bg-marca-700">
            Acompanhar meu pedido
          </Link>
          {whatsOficina && (
            <a href={`${whatsOficina}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer"
              className="inline-flex min-h-12 flex-1 items-center justify-center rounded-lg bg-[#16a34a] px-4 font-semibold text-white hover:bg-[#15803d]">
              Avisar no WhatsApp
            </a>
          )}
        </div>
      </section>
    );
  }

  return (
    <form action={acao} className="flex flex-col" noValidate>
      <input type="hidden" name="link" value={link} />
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="inicio" value={inicio} />
      {/* Armadilha para robôs: escondido de quem usa a página. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>Site <input name="site" tabIndex={-1} autoComplete="off" /></label>
      </div>

      <fieldset className={passo}>
        <legend className="sr-only">Tipo de atendimento</legend>
        <p className={tituloPasso}><span className={numero}>1</span>O que você precisa?</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {agenda.tipos.map((t) => (
            <label key={t} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 ${tipo === t ? "border-marca-600 bg-marca-50 font-semibold" : "border-slate-300 hover:bg-slate-50"}`}>
              <input type="radio" name="tipo_escolha" value={t} checked={tipo === t} onChange={() => setTipo(t)} className="h-4 w-4 accent-marca-600" />
              {t}
            </label>
          ))}
        </div>
        {e.tipo && <p className="mt-2 text-sm text-red-700">{e.tipo}</p>}
      </fieldset>

      <fieldset className={passo}>
        <legend className="sr-only">Dia</legend>
        <p className={tituloPasso}><span className={numero}>2</span>Qual dia?</p>
        {agenda.dias.every((d) => d.livres === 0) ? (
          <p className="text-sm text-slate-600">A agenda está cheia nos próximos dias. Fale com a oficina pelo WhatsApp.</p>
        ) : (
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2" role="radiogroup" aria-label="Dias disponíveis">
            {agenda.dias.map((d) => {
              const lotado = d.livres === 0;
              const ativo = d.dia === dia;
              return (
                <button
                  key={d.dia} type="button" role="radio" aria-checked={ativo} disabled={lotado}
                  onClick={() => escolherDia(d.dia)}
                  className={`flex min-w-16 shrink-0 flex-col items-center rounded-lg border px-2 py-2 text-center ${
                    ativo ? "border-marca-600 bg-marca-600 text-white" : lotado ? "border-slate-200 bg-slate-50 text-slate-400" : "border-slate-300 bg-white hover:bg-slate-50"
                  }`}
                >
                  <span className="text-xs uppercase">{nomeDia(d.dia)}</span>
                  <span className="text-lg font-bold leading-tight">{d.dia.slice(8)}</span>
                  <span className="text-[11px]">{lotado ? "lotado" : d.dia.slice(5, 7) + "/" + d.dia.slice(2, 4)}</span>
                </button>
              );
            })}
          </div>
        )}
      </fieldset>

      {dia && (
        <fieldset className={passo}>
          <legend className="sr-only">Horário</legend>
          <p className={tituloPasso}><span className={numero}>3</span>Horário · {diaCurto(dia)}</p>
          {carregando || horarios === null ? (
            <p className="text-sm text-slate-500">Buscando horários livres…</p>
          ) : horarios.length === 0 ? (
            <p className="text-sm text-slate-600">Não sobrou horário livre neste dia. Escolha outro dia.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Horários livres">
              {horarios.map((h) => (
                <button
                  key={h} type="button" role="radio" aria-checked={inicio === h} onClick={() => setInicio(h)}
                  className={`min-h-12 rounded-lg border text-base font-semibold tabular-nums ${inicio === h ? "border-marca-600 bg-marca-600 text-white" : "border-slate-300 bg-white hover:bg-slate-50"}`}
                >
                  {horaDe(h)}
                </button>
              ))}
            </div>
          )}
          {e.inicio && <p className="mt-2 text-sm text-red-700">{e.inicio}</p>}
          {estado.estado === "ocupado" && !inicio && <div className="mt-3"><Alerta>Esse horário acabou de ser ocupado. Escolha outro.</Alerta></div>}
        </fieldset>
      )}

      {inicio && tipo && (
        <fieldset className={`${passo} flex flex-col gap-4`}>
          <legend className="sr-only">Seus dados</legend>
          <p className={`${tituloPasso} mb-0`}><span className={numero}>4</span>Seus dados</p>
          <Campo rotulo="Nome" name="nome" autoComplete="name" required defaultValue={v.nome} erro={e.nome} />
          <Campo rotulo="WhatsApp com DDD" name="telefone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="(11) 98765-4321" defaultValue={v.telefone} erro={e.telefone} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Placa do carro" name="placa" required autoCapitalize="characters" placeholder="ABC1D23" defaultValue={v.placa} erro={e.placa} />
            <Campo rotulo="Carro (opcional)" name="veiculo" placeholder="Ex.: Onix 2019" defaultValue={v.veiculo} erro={e.veiculo} />
          </div>
          <AreaTexto rotulo="Conte o que está acontecendo (opcional)" name="observacoes" rows={3} maxLength={500} defaultValue={v.observacoes} erro={e.observacoes} />
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="aceite" defaultChecked={v.aceite === "on"} className="mt-0.5 h-5 w-5 shrink-0 accent-marca-600" />
            <span>
              Concordo que a {oficina.nome} use meu nome, WhatsApp e os dados do carro para responder a este pedido e
              marcar o atendimento.{" "}
              <a href={`/privacidade/${oficina.id}`} target="_blank" className="font-semibold underline">Política de privacidade</a>
            </span>
          </label>
          {e.aceite && <p className="-mt-2 text-sm text-red-700">{e.aceite}</p>}

          <Resultado estado={estado} whats={whatsOficina} />
          <BotaoEnviar className="min-h-14 text-base" pendente="Enviando pedido…">
            Pedir horário · {quandoTexto(inicio)}
          </BotaoEnviar>
        </fieldset>
      )}
      {!(inicio && tipo) && estado.estado !== "ocupado" && (estado.erro || estado.estado) && (
        <div className="mt-4"><Resultado estado={estado} whats={whatsOficina} /></div>
      )}
    </form>
  );
}

function Resultado({ estado, whats }: { estado: EstadoPedido; whats: string | null }) {
  const falar = whats && (
    <a href={whats} target="_blank" rel="noopener noreferrer" className="font-semibold underline">Falar com a oficina no WhatsApp</a>
  );
  if (estado.estado === "repetido")
    return <Alerta tipo="info">Você (ou este carro) já tem horário ou pedido na oficina neste dia. Para mudar, {falar ?? "fale com a oficina"}.</Alerta>;
  if (estado.estado === "muitos")
    return <Alerta tipo="info">Você já tem pedidos aguardando resposta da oficina. Aguarde o retorno ou {falar ?? "fale com a oficina"}.</Alerta>;
  if (estado.estado === "ocupado")
    return <Alerta>Esse horário acabou de ser ocupado. Escolha outro horário acima.</Alerta>;
  if (estado.erro) return <Alerta>{estado.erro}</Alerta>;
  return null;
}
