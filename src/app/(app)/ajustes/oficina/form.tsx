"use client";
import { useActionState, useState } from "react";
import { salvarOficina } from "../actions";
import { Alerta, Campo } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { STATUS_NOTIFICAVEIS } from "@/lib/notificacoes";
import { NOMES_TIPO_CHAVE, type TipoChavePix } from "@/lib/pix";

export function FormOficina({ inicial, emailConfigurado, cidadeOficina }: { inicial: Record<string, string>; emailConfigurado: boolean; cidadeOficina: string }) {
  const [estado, acao] = useActionState(salvarOficina, { valores: inicial });
  const v = estado.valores ?? inicial;
  const e = estado.campos ?? {};
  const avisar = new Set((v.notificar_status ?? "").split(",").filter(Boolean));
  const [logo, setLogo] = useState(v.logo ?? "");
  const [cor, setCor] = useState(v.cor_marca || "#2563eb");
  const [erroLogo, setErroLogo] = useState<string | null>(null);

  async function escolherLogo(arquivo: File | undefined) {
    if (!arquivo) return;
    setErroLogo(null);
    try {
      setLogo(await reduzirLogo(arquivo));
    } catch {
      setErroLogo("Não foi possível ler a imagem. Use PNG ou JPG.");
    }
  }
  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Nome da oficina" name="nome" required defaultValue={v.nome} erro={e.nome} className="sm:col-span-2" />
        <Campo rotulo="CNPJ" name="cnpj" inputMode="numeric" defaultValue={v.cnpj} erro={e.cnpj} />
        <Campo rotulo="Telefone / WhatsApp" name="telefone" type="tel" defaultValue={v.telefone} erro={e.telefone} />
        <Campo rotulo="E-mail" name="email" type="email" defaultValue={v.email} erro={e.email} />
        <Campo rotulo="Endereço" name="endereco" defaultValue={v.endereco} erro={e.endereco} />
      </div>
      <h2 className="mt-2 font-semibold">Identidade nas páginas do cliente</h2>
      <p className="-mt-2 text-sm text-slate-600">Logo e cor aparecem no check-list, no orçamento e no acompanhamento que o cliente recebe.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-slate-700">Logo</span>
          <input type="hidden" name="logo" value={logo} />
          <div className="flex items-center gap-3">
            <div className="flex h-16 w-28 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-[#fff]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logo ? <img src={logo} alt="Logo da oficina" className="max-h-14 max-w-24 object-contain" /> : <span className="text-xs text-[#64748b]">Sem logo</span>}
            </div>
            <div className="flex flex-col gap-1">
              <label className="cursor-pointer text-sm font-semibold text-marca-700 hover:underline">
                {logo ? "Trocar imagem" : "Escolher imagem"}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(ev) => { void escolherLogo(ev.target.files?.[0]); ev.target.value = ""; }} />
              </label>
              {logo && <button type="button" onClick={() => setLogo("")} className="text-left text-sm text-slate-600 hover:underline">Remover</button>}
            </div>
          </div>
          {(erroLogo || e.logo) && <p className="text-sm text-red-700">{erroLogo ?? e.logo}</p>}
        </div>
        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium text-slate-700">Cor principal</span>
          <span className="flex items-center gap-3">
            <input type="color" name="cor_marca" value={cor} onChange={(ev) => setCor(ev.target.value)} className="h-11 w-16 cursor-pointer rounded border border-slate-300 bg-white p-1" />
            <span className="font-mono text-sm text-slate-600">{cor}</span>
          </span>
          <span className="text-xs text-slate-500">Usada no topo e nos botões das páginas do cliente.</span>
        </label>
      </div>
      <h2 className="mt-2 font-semibold">Orçamentos, garantia e entrega</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Margem padrão sobre o custo das peças (%)" name="margem_pecas" inputMode="decimal" required
          defaultValue={v.margem_pecas} erro={e.margem_pecas} dica="Ex.: custo R$ 100 com margem 30% → venda R$ 130" />
        <Campo rotulo="Validade do orçamento (dias)" name="validade_orcamento_dias" inputMode="numeric" required
          defaultValue={v.validade_orcamento_dias} erro={e.validade_orcamento_dias} />
        <Campo rotulo="Garantia dos serviços (dias)" name="garantia_dias" inputMode="numeric" required
          defaultValue={v.garantia_dias} erro={e.garantia_dias} dica="Contada a partir da entrega. Use 0 para não registrar garantia." />
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="exigir_revisao_final" defaultChecked={v.exigir_revisao_final === "on"} className="mt-0.5 h-5 w-5 accent-marca-600" />
        <span>
          Exigir revisão final (check-list de saída assinado) para marcar o carro como <strong>Pronto para retirada</strong>.
          <span className="block text-xs text-slate-500">Recomendado. Sem ela, só o administrador libera, com justificativa registrada.</span>
        </span>
      </label>
      <h2 className="mt-2 font-semibold">Meta</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Meta de faturamento do mês (R$)" name="meta_faturamento_mensal" inputMode="decimal"
          defaultValue={v.meta_faturamento_mensal} erro={e.meta_faturamento_mensal} dica="Aparece no painel com o quanto já entrou no mês. Deixe vazio para não usar." />
      </div>
      <h2 className="mt-2 font-semibold">Pós-venda</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Revisão a cada (meses)" name="revisao_meses" inputMode="numeric" required
          defaultValue={v.revisao_meses} erro={e.revisao_meses} dica="A próxima revisão é marcada na entrega. Use 0 para não lembrar por data." />
        <Campo rotulo="Revisão a cada (km)" name="revisao_km" inputMode="numeric" required
          defaultValue={v.revisao_km} erro={e.revisao_km} dica="Somado ao km do check-list de entrada. Use 0 para não lembrar por km." />
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="lembrete_revisao_auto" defaultChecked={v.lembrete_revisao_auto === "on"} className="mt-0.5 h-5 w-5 accent-marca-600" />
        <span>
          Lembrar a revisão automaticamente.
          <span className="block text-xs text-slate-500">
            No dia escolhido, às 8h, o cliente recebe o lembrete por e-mail (quando tem e-mail cadastrado{emailConfigurado ? "" : " e o envio de e-mail estiver configurado"})
            e a equipe recebe um aviso no celular com a mensagem de WhatsApp pronta para mandar com um toque.
          </span>
        </span>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Lembrar quantos dias antes da revisão" name="lembrete_revisao_dias" inputMode="numeric"
          defaultValue={v.lembrete_revisao_dias} erro={e.lembrete_revisao_dias} dica="De 0 (no próprio dia) a 30." />
      </div>
      <h2 className="mt-2 font-semibold">Pix no link do cliente</h2>
      <p className="-mt-2 text-sm text-slate-600">
        Com a chave cadastrada, o link de acompanhamento mostra o QR Code e o Pix copia e cola com o valor que falta pagar.
        O dinheiro vai direto para a sua conta; quando o cliente avisar que pagou, confira no extrato e registre o pagamento.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-slate-700">Tipo da chave</span>
          <select name="pix_tipo" defaultValue={v.pix_tipo} className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-base">
            <option value="">Não usar Pix no link</option>
            {(Object.keys(NOMES_TIPO_CHAVE) as TipoChavePix[]).map((t) => <option key={t} value={t}>{NOMES_TIPO_CHAVE[t]}</option>)}
          </select>
          {e.pix_tipo && <span className="text-sm text-red-700">{e.pix_tipo}</span>}
        </label>
        <Campo rotulo="Chave Pix" name="pix_chave" defaultValue={v.pix_chave} erro={e.pix_chave} autoComplete="off" />
        <Campo rotulo="Nome do recebedor (como no banco)" name="pix_nome" defaultValue={v.pix_nome} erro={e.pix_nome}
          dica="Vazio: usa o nome da oficina. Aparece no app do banco do cliente." />
        <Campo rotulo="Cidade do recebedor" name="pix_cidade" defaultValue={v.pix_cidade} erro={e.pix_cidade}
          dica={cidadeOficina ? `Vazio: usa ${cidadeOficina}.` : "Cidade da conta que recebe."} />
      </div>
      <h2 className="mt-2 font-semibold">Automações para o dono</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Avisar desconto acima de (%)" name="alerta_desconto_pct" inputMode="numeric" required
          defaultValue={v.alerta_desconto_pct} erro={e.alerta_desconto_pct}
          dica="Orçamento enviado com desconto maior que isso aparece no sino do administrador. Use 0 para desligar." />
        <label className={`flex items-start gap-3 self-center text-sm ${emailConfigurado ? "" : "text-slate-500"}`}>
          <input type="checkbox" name="resumo_diario" defaultChecked={v.resumo_diario === "on"} className="mt-0.5 h-5 w-5 accent-marca-600" />
          <span>
            Resumo do dia por e-mail, às 7h, para os administradores: carros atrasados, orçamentos sem resposta,
            agenda, peças a pedir, contas e pós-venda.
            {!emailConfigurado && <span className="block text-xs">Só é enviado quando o e-mail estiver configurado no servidor.</span>}
          </span>
        </label>
      </div>
      <h2 className="mt-2 font-semibold">Avisos ao cliente</h2>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm text-slate-600">
          Quando o carro chegar nestas etapas, a mensagem para o cliente fica pronta no painel e no atendimento
          (envio pelo WhatsApp com 1 clique).
        </legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {STATUS_NOTIFICAVEIS.map((s) => (
            <label key={s.status} className="flex min-h-11 items-center gap-3 rounded-lg border border-slate-200 px-3 text-sm">
              <input type="checkbox" name="notificar_status" value={s.status} defaultChecked={avisar.has(s.status)} className="h-5 w-5 accent-marca-600" />
              {s.descricao}
            </label>
          ))}
        </div>
        <label className={`mt-2 flex items-start gap-3 text-sm ${emailConfigurado ? "" : "text-slate-500"}`}>
          <input type="checkbox" name="notificar_email" defaultChecked={emailConfigurado && v.notificar_email === "on"} disabled={!emailConfigurado} className="mt-0.5 h-5 w-5 accent-marca-600" />
          <span>
            Enviar também por e-mail, automaticamente, para clientes com e-mail cadastrado.
            {!emailConfigurado && <span className="block text-xs">Indisponível: o envio de e-mail não está configurado no servidor (RESEND_API_KEY e EMAIL_REMETENTE).</span>}
          </span>
        </label>
      </fieldset>
      <div className="flex justify-end"><BotaoEnviar>Salvar</BotaoEnviar></div>
    </form>
  );
}

/** Reduz o logo para no máximo 320×160 px (fica leve para guardar e carregar no celular do cliente). */
async function reduzirLogo(arquivo: File): Promise<string> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = await new Promise<HTMLImageElement>((ok, falha) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = falha;
      i.src = url;
    });
    const escala = Math.min(1, 320 / img.width, 160 / img.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * escala));
    canvas.height = Math.max(1, Math.round(img.height * escala));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const webp = canvas.toDataURL("image/webp", 0.9);
    return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}
