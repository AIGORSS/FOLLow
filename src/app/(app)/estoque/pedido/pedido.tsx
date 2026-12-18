"use client";
import { useState } from "react";
import { Botao, CabecalhoPainel, Cartao, Selecao } from "@/components/ui";
import { avisar } from "@/components/toast";
import { mensagemPedido, quantidade } from "@/lib/estoque";
import { lerDecimal } from "@/lib/orcamento";
import { linkWhatsApp } from "@/lib/validacao";
import { linkWhatsAppMensagem } from "@/lib/notificacoes";

import type { ItemPedido as Item } from "@/lib/estoque";

export function PedidoFornecedor({ itens, fornecedores, oficina }: {
  itens: Item[]; fornecedores: { id: string; nome: string; telefone: string | null }[]; oficina: string;
}) {
  const [qtd, setQtd] = useState<Record<string, string>>(() => Object.fromEntries(itens.map((i) => [i.id, String(i.sugestao)])));
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set(itens.map((i) => i.id)));
  const [fornecedorId, setFornecedorId] = useState(fornecedores[0]?.id ?? "");
  const fornecedor = fornecedores.find((f) => f.id === fornecedorId) ?? null;

  const escolhidos = itens
    .filter((i) => marcados.has(i.id))
    .map((i) => ({ ...i, quantidade: lerDecimal(qtd[i.id]) ?? 0 }))
    .filter((i) => i.quantidade > 0);
  const texto = mensagemPedido(fornecedor?.nome ?? null, oficina, escolhidos);
  const whats = fornecedor ? linkWhatsApp(fornecedor.telefone) : null;
  const link = linkWhatsAppMensagem(whats ?? "https://wa.me/", texto);

  const alternar = (id: string) => setMarcados((m) => {
    const n = new Set(m);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  return (
    <div className="flex flex-col gap-4">
      <Cartao>
        <CabecalhoPainel titulo="Itens do pedido" icone="peca" tom="marca" contagem={marcados.size} descricao="Marque as peças e ajuste a quantidade" className="mb-2" />
        <ul className="divide-y divide-slate-100">
          {itens.map((i) => (
            <li key={i.id} className="flex items-center gap-3 py-3">
              <label htmlFor={`m-${i.id}`} className="-m-3 flex shrink-0 cursor-pointer items-center justify-center p-3">
                <input id={`m-${i.id}`} type="checkbox" checked={marcados.has(i.id)} onChange={() => alternar(i.id)} className="size-5 accent-marca-600" />
              </label>
              <label htmlFor={`m-${i.id}`} className="min-w-0 flex-1">
                <span className="block truncate font-medium">{i.descricao}</span>
                <span className="block text-xs text-slate-500">
                  tem {quantidade(i.saldo)}{i.minimo > 0 && ` · mínimo ${quantidade(i.minimo)}`}{i.codigo && ` · ${i.codigo}`}
                </span>
                {i.paraOs > 0 && (
                  <span className="block text-xs font-medium text-amber-800">
                    {quantidade(i.paraOs)} para {i.numerosOs.length === 1 ? "a OS" : "as OS"} nº {i.numerosOs.join(", ")}
                  </span>
                )}
              </label>
              <label className="sr-only" htmlFor={`q-${i.id}`}>Quantidade de {i.descricao}</label>
              <input id={`q-${i.id}`} inputMode="decimal" value={qtd[i.id] ?? ""} disabled={!marcados.has(i.id)}
                onChange={(e) => setQtd({ ...qtd, [i.id]: e.target.value })}
                className="min-h-11 w-20 campo-moderno px-2 text-center text-base tabular-nums disabled:opacity-50" />
            </li>
          ))}
        </ul>
      </Cartao>

      <Cartao className="flex flex-col gap-3">
        <CabecalhoPainel titulo="Mensagem ao fornecedor" icone="conversa" tom="verde" className="mb-1" />
        {fornecedores.length > 0 ? (
          <Selecao rotulo="Fornecedor" name="fornecedor" value={fornecedorId} onChange={(e) => setFornecedorId(e.target.value)}>
            <option value="">Escolher no WhatsApp</option>
            {fornecedores.map((f) => <option key={f.id} value={f.id}>{f.nome}{f.telefone ? "" : " (sem telefone)"}</option>)}
          </Selecao>
        ) : (
          <p className="text-sm text-slate-600">Cadastre os fornecedores em Ajustes → Fornecedores para enviar direto para eles.</p>
        )}
        <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-sans text-sm text-slate-700">{texto}</pre>
        <div className="flex flex-wrap justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={async () => {
            try { await navigator.clipboard.writeText(texto); avisar("Mensagem copiada."); } catch { avisar("Não foi possível copiar.", "erro"); }
          }}>Copiar</Botao>
          <a href={escolhidos.length ? link : undefined} aria-disabled={!escolhidos.length} target="_blank" rel="noopener noreferrer"
            className={`inline-flex min-h-11 items-center rounded-lg bg-green-700 px-4 text-sm font-semibold text-white hover:bg-green-800 ${escolhidos.length ? "" : "pointer-events-none opacity-50"}`}>
            Enviar no WhatsApp{fornecedor && whats ? ` para ${fornecedor.nome}` : ""}
          </a>
        </div>
      </Cartao>
    </div>
  );
}
