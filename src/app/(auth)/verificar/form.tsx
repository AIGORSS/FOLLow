"use client";
import { useState } from "react";
import { verificarCodigo } from "@/app/seguranca/mfa-actions";
import { Alerta, Botao, Campo } from "@/components/ui";

export function FormVerificar({ fatorId, destino }: { fatorId: string; destino: string }) {
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function verificar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const codigo = String(new FormData(e.currentTarget).get("codigo") ?? "").replace(/\D/g, "");
    if (codigo.length !== 6) return setErro("Digite os 6 números do aplicativo.");
    setEnviando(true);
    setErro("");
    const r = await verificarCodigo(fatorId, codigo);
    if (r.erro) {
      setEnviando(false);
      return setErro(r.erro);
    }
    // Recarrega a página inteira para o servidor ver a sessão já verificada.
    window.location.assign(destino);
  }

  return (
    <form onSubmit={verificar} className="flex flex-col gap-4">
      {erro && <Alerta>{erro}</Alerta>}
      <Campo
        rotulo="Código" name="codigo" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*"
        maxLength={7} required autoFocus placeholder="000000" className="[&_input]:text-center [&_input]:text-2xl [&_input]:tracking-[0.4em]"
      />
      <Botao type="submit" disabled={enviando}>{enviando ? "Conferindo…" : "Entrar"}</Botao>
    </form>
  );
}
