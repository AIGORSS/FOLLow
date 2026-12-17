"use client";
import { useState, type RefObject } from "react";

/** Busca o CEP no ViaCEP e preenche logradouro, bairro, município, UF e código IBGE do formulário. */
export function useBuscaCep(form: RefObject<HTMLFormElement | null>) {
  const [buscando, setBuscando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  function preencher(nome: string, valor: string) {
    const el = form.current?.elements.namedItem(nome);
    if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) el.value = valor;
  }

  async function buscar() {
    const cep = ((form.current?.elements.namedItem("cep") as HTMLInputElement | null)?.value ?? "").replace(/\D/g, "");
    setAviso(null);
    if (cep.length !== 8) { setAviso("Digite os 8 números do CEP."); return; }
    setBuscando(true);
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const d = await r.json() as { erro?: boolean; logradouro?: string; bairro?: string; localidade?: string; uf?: string; ibge?: string };
      if (!r.ok || d.erro) { setAviso("CEP não encontrado. Preencha o endereço à mão."); return; }
      if (d.logradouro) preencher("logradouro", d.logradouro);
      if (d.bairro) preencher("bairro", d.bairro);
      if (d.localidade) preencher("municipio", d.localidade);
      if (d.uf) preencher("uf", d.uf);
      if (d.ibge) preencher("codigo_ibge", d.ibge);
      setAviso("Endereço preenchido pelo CEP. Confira e complete o número.");
    } catch {
      setAviso("Não foi possível consultar o CEP agora. Preencha à mão.");
    } finally {
      setBuscando(false);
    }
  }

  return { buscar, buscando, aviso, preencher };
}
