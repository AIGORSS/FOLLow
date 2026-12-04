"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Botao } from "@/components/ui";
import { avisar } from "@/components/toast";
import { excluirAgendamento } from "../actions";

export function BotaoExcluir({ id, dia }: { id: string; dia: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  return (
    <Botao
      type="button"
      variante="perigo"
      disabled={pendente}
      onClick={() => {
        if (!confirm("Excluir este agendamento? Para registrar que o cliente desistiu, prefira \"Cancelar\".")) return;
        iniciar(async () => {
          const r = await excluirAgendamento(id);
          if (r.erro) return avisar(r.erro, "erro");
          avisar("Agendamento excluído.");
          router.push(`/agenda?dia=${dia}`);
        });
      }}
    >
      Excluir
    </Botao>
  );
}
