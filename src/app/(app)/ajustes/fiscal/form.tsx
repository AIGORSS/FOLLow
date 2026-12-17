"use client";
import { useActionState, useRef, useState } from "react";
import { salvarFiscal } from "../actions";
import { Alerta, Campo, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { CFOP_SUGERIDOS, CST_ICMS, CSOSN, PADROES_OFICINA, REGIMES, UFS, formatarNbs, usaCsosn, type RegimeTributario } from "@/lib/fiscal";

function Secao({ titulo, descricao, children }: { titulo: string; descricao?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="font-semibold">{titulo}</h2>
        {descricao && <p className="text-sm text-slate-600">{descricao}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function FormFiscal({ inicial }: { inicial: Record<string, string> }) {
  const [estado, acao] = useActionState(salvarFiscal, { valores: inicial });
  const v = estado.valores ?? inicial;
  const e = estado.campos ?? {};
  const form = useRef<HTMLFormElement>(null);
  const [regime, setRegime] = useState(v.regime_tributario ?? "");
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [avisoCep, setAvisoCep] = useState<string | null>(null);
  const csosn = usaCsosn((regime || null) as RegimeTributario | null);
  const opcoesCst = csosn ? CSOSN : CST_ICMS;

  function preencher(nome: string, valor: string) {
    const el = form.current?.elements.namedItem(nome);
    if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) el.value = valor;
  }

  async function buscarCep() {
    const cep = ((form.current?.elements.namedItem("cep") as HTMLInputElement | null)?.value ?? "").replace(/\D/g, "");
    setAvisoCep(null);
    if (cep.length !== 8) { setAvisoCep("Digite os 8 números do CEP."); return; }
    setBuscandoCep(true);
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const d = await r.json() as { erro?: boolean; logradouro?: string; bairro?: string; localidade?: string; uf?: string; ibge?: string };
      if (!r.ok || d.erro) { setAvisoCep("CEP não encontrado. Preencha o endereço à mão."); return; }
      if (d.logradouro) preencher("logradouro", d.logradouro);
      if (d.bairro) preencher("bairro", d.bairro);
      if (d.localidade) preencher("municipio", d.localidade);
      if (d.uf) preencher("uf", d.uf);
      if (d.ibge) preencher("codigo_ibge", d.ibge);
      setAvisoCep("Endereço preenchido pelo CEP. Confira e complete o número.");
    } catch {
      setAvisoCep("Não foi possível consultar o CEP agora. Preencha à mão.");
    } finally {
      setBuscandoCep(false);
    }
  }

  function sugerirServico() {
    preencher("nfse_item_lc116", PADROES_OFICINA.nfse_item_lc116);
    preencher("nfse_codigo_tributacao", PADROES_OFICINA.nfse_codigo_tributacao);
    preencher("nfse_nbs", formatarNbs(PADROES_OFICINA.nfse_nbs));
  }

  return (
    <form ref={form} action={acao} className="flex flex-col gap-8">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}

      <Secao titulo="Empresa" descricao="Como está no cartão CNPJ. O CNPJ fica em Dados da oficina.">
        <Campo rotulo="Razão social" name="razao_social" defaultValue={v.razao_social} erro={e.razao_social} className="sm:col-span-2" />
        <Selecao rotulo="Regime tributário" name="regime_tributario" value={regime} onChange={(ev) => setRegime(ev.target.value)} erro={e.regime_tributario}>
          <option value="">Escolha…</option>
          {REGIMES.map((r) => <option key={r.valor} value={r.valor}>{r.rotulo}</option>)}
        </Selecao>
        <Campo rotulo="CNAE principal" name="cnae" inputMode="numeric" defaultValue={v.cnae} erro={e.cnae} placeholder="4520-0/01" dica="Manutenção e reparação mecânica: 4520-0/01" />
        <Campo rotulo="Inscrição estadual" name="inscricao_estadual" defaultValue={v.inscricao_estadual} erro={e.inscricao_estadual} dica="Necessária para a nota de peças. Só números." />
        <Campo rotulo="Inscrição municipal" name="inscricao_municipal" defaultValue={v.inscricao_municipal} erro={e.inscricao_municipal} dica="Necessária para a nota de serviço." />
      </Secao>

      <Secao titulo="Endereço fiscal" descricao="As notas exigem o endereço separado em campos e o código IBGE do município.">
        <div className="flex items-end gap-2">
          <Campo rotulo="CEP" name="cep" inputMode="numeric" defaultValue={v.cep} erro={e.cep} className="flex-1" placeholder="00000-000" />
          <button type="button" onClick={() => void buscarCep()} disabled={buscandoCep}
            className="botao-3d-claro min-h-11 rounded-lg px-3 text-sm font-semibold disabled:opacity-60">
            {buscandoCep ? "Buscando…" : "Buscar CEP"}
          </button>
        </div>
        <div className="self-end text-sm text-slate-600" aria-live="polite">{avisoCep}</div>
        <Campo rotulo="Logradouro" name="logradouro" defaultValue={v.logradouro} erro={e.logradouro} className="sm:col-span-2" />
        <Campo rotulo="Número" name="numero" defaultValue={v.numero} erro={e.numero} />
        <Campo rotulo="Complemento" name="complemento" defaultValue={v.complemento} erro={e.complemento} />
        <Campo rotulo="Bairro" name="bairro" defaultValue={v.bairro} erro={e.bairro} />
        <Campo rotulo="Município" name="municipio" defaultValue={v.municipio} erro={e.municipio} />
        <Selecao key={`uf-${v.uf}`} rotulo="UF" name="uf" defaultValue={v.uf} erro={e.uf}>
          <option value="">—</option>
          {Object.keys(UFS).sort().map((uf) => <option key={uf} value={uf}>{uf}</option>)}
        </Selecao>
        <Campo rotulo="Código IBGE do município" name="codigo_ibge" inputMode="numeric" defaultValue={v.codigo_ibge} erro={e.codigo_ibge} dica="7 dígitos. O botão Buscar CEP preenche." />
      </Secao>

      <Secao titulo="Nota de serviço (NFS-e)" descricao="Padrão da mão de obra. Desde 2026 a NFS-e segue o padrão nacional (código de tributação nacional e NBS).">
        <div className="sm:col-span-2">
          <button type="button" onClick={sugerirServico} className="text-sm font-semibold text-marca-700 hover:underline">
            Usar sugestão para oficina mecânica (14.01 · 14.01.01 · NBS 1.2001.31.00)
          </button>
        </div>
        <Campo rotulo="Item da lista de serviços (LC 116)" name="nfse_item_lc116" defaultValue={v.nfse_item_lc116} erro={e.nfse_item_lc116} placeholder="14.01" />
        <Campo rotulo="Código de tributação nacional" name="nfse_codigo_tributacao" inputMode="numeric" defaultValue={v.nfse_codigo_tributacao} erro={e.nfse_codigo_tributacao} placeholder="140101" />
        <Campo rotulo="Código NBS" name="nfse_nbs" defaultValue={v.nfse_nbs} erro={e.nfse_nbs} placeholder="1.2001.31.00" />
        <Campo rotulo="Alíquota do ISS (%)" name="nfse_aliquota_iss" inputMode="decimal" defaultValue={v.nfse_aliquota_iss} erro={e.nfse_aliquota_iss}
          placeholder="2,00" dica="De 2% a 5%, conforme o município. No Simples, a alíquota da sua faixa." />
        <label className="flex items-start gap-3 text-sm sm:col-span-2">
          <input type="checkbox" name="nfse_iss_retido" defaultChecked={v.nfse_iss_retido === "on"} className="mt-0.5 h-5 w-5 accent-marca-600" />
          <span>ISS retido pelo tomador por padrão <span className="block text-xs text-slate-500">Raro para clientes pessoa física. Pode ser trocado em cada nota.</span></span>
        </label>
      </Secao>

      <Secao titulo="Nota de peças (NF-e)" descricao="Padrão das peças. Cada peça pode ter CFOP e CST/CSOSN próprios no cadastro.">
        <Selecao key={`nfe_cfop_interno-${v.nfe_cfop_interno}`} rotulo="CFOP dentro do estado" name="nfe_cfop_interno" defaultValue={v.nfe_cfop_interno} erro={e.nfe_cfop_interno}>
          <option value="">Escolha…</option>
          {CFOP_SUGERIDOS.filter((c) => c.valor.startsWith("5")).map((c) => <option key={c.valor} value={c.valor}>{c.rotulo}</option>)}
        </Selecao>
        <Selecao key={`nfe_cfop_externo-${v.nfe_cfop_externo}`} rotulo="CFOP fora do estado" name="nfe_cfop_externo" defaultValue={v.nfe_cfop_externo} erro={e.nfe_cfop_externo}>
          <option value="">Não vendo para fora do estado</option>
          {CFOP_SUGERIDOS.filter((c) => c.valor.startsWith("6")).map((c) => <option key={c.valor} value={c.valor}>{c.rotulo}</option>)}
        </Selecao>
        <Selecao key={`${csosn ? "csosn" : "cst"}-${v.nfe_cst_csosn}`} rotulo={csosn ? "CSOSN padrão" : "CST do ICMS padrão"} name="nfe_cst_csosn"
          defaultValue={opcoesCst.some((o) => o.valor === v.nfe_cst_csosn) ? v.nfe_cst_csosn : ""} erro={e.nfe_cst_csosn}
          dica={regime ? undefined : "Escolha o regime tributário primeiro"} className="sm:col-span-2">
          <option value="">Escolha…</option>
          {opcoesCst.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
        </Selecao>
        <Campo rotulo="Série" name="nfe_serie" inputMode="numeric" defaultValue={v.nfe_serie} erro={e.nfe_serie} />
        <Campo rotulo="Próximo número da NF-e" name="nfe_proximo_numero" inputMode="numeric" defaultValue={v.nfe_proximo_numero} erro={e.nfe_proximo_numero}
          dica="Se já emitia NF-e em outro sistema, continue a numeração." />
      </Secao>

      <Secao titulo="Ambiente">
        <Selecao key={`ambiente-${v.ambiente}`} rotulo="Emitir em" name="ambiente" defaultValue={v.ambiente} erro={e.ambiente} className="sm:col-span-2"
          dica="Homologação gera notas de teste, sem valor fiscal. Troque para produção só depois de testar com o contador.">
          <option value="homologacao">Homologação (teste)</option>
          <option value="producao">Produção (notas válidas)</option>
        </Selecao>
      </Secao>

      <p className="text-xs text-slate-500">O certificado digital A1 não fica no AutoSyn: ele será enviado direto ao provedor de notas quando a emissão for ativada.</p>
      <div><BotaoEnviar>Salvar dados fiscais</BotaoEnviar></div>
    </form>
  );
}
