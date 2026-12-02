"use client";
import { useActionState } from "react";
import type { EstadoForm } from "@/lib/tipos";

/**
 * useActionState que conta os envios com sucesso: use `estado.envios` como `key`
 * do formulário para limpá-lo depois de salvar.
 */
export function useFormLimpo(acao: (anterior: EstadoForm, formData: FormData) => Promise<EstadoForm>) {
  return useActionState<EstadoForm & { envios: number }, FormData>(async (anterior, formData) => {
    const r = await acao(anterior, formData);
    return { ...r, envios: anterior.envios + (r.sucesso ? 1 : 0) };
  }, { envios: 0 });
}
