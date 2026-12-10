import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil } from "@/lib/sessao";
import { sugerirLinkAgenda } from "@/lib/agenda";
import { origemAtual } from "@/lib/origem";
import { Cabecalho, Cartao } from "@/components/ui";
import { FormAgendaOnline } from "./form";

export const metadata: Metadata = { title: "Agenda online" };

const hora = (v: string | null | undefined) => (v ? v.slice(0, 5) : "");

export default async function PaginaAgendaOnline() {
  const { supabase, perfil } = await exigirPerfil();
  if (perfil.papel !== "admin") redirect("/ajustes");
  const [{ data: o }, origem] = await Promise.all([
    supabase
      .from("oficinas")
      .select("nome, acesso, agenda_online, agenda_link, agenda_dias, agenda_abre, agenda_fecha, agenda_sabado_fecha, agenda_pausa_inicio, agenda_pausa_fim, agenda_intervalo_min, agenda_vagas, agenda_antecedencia_horas, agenda_janela_dias, agenda_tipos, agenda_aviso")
      .eq("id", perfil.oficina_id)
      .single(),
    origemAtual(),
  ]);

  return (
    <>
      <Cabecalho
        titulo="Agenda online"
        descricao="Página em que o cliente pede horário sozinho. O pedido só vale depois que a oficina aceita."
      />
      <Cartao>
        <FormAgendaOnline
          origem={origem}
          inicial={{
            agenda_online: o?.agenda_online ? "on" : "",
            agenda_link: o?.agenda_link ?? sugerirLinkAgenda(o?.nome ?? ""),
            agenda_dias: ((o?.agenda_dias as number[] | null) ?? [1, 2, 3, 4, 5]).join(","),
            agenda_abre: hora(o?.agenda_abre) || "08:00",
            agenda_fecha: hora(o?.agenda_fecha) || "17:00",
            agenda_sabado_fecha: hora(o?.agenda_sabado_fecha),
            agenda_pausa_inicio: hora(o?.agenda_pausa_inicio),
            agenda_pausa_fim: hora(o?.agenda_pausa_fim),
            agenda_intervalo_min: String(o?.agenda_intervalo_min ?? 60),
            agenda_vagas: String(o?.agenda_vagas ?? 1),
            agenda_antecedencia_horas: String(o?.agenda_antecedencia_horas ?? 2),
            agenda_janela_dias: String(o?.agenda_janela_dias ?? 30),
            agenda_tipos: ((o?.agenda_tipos as string[] | null) ?? []).join("\n"),
            agenda_aviso: o?.agenda_aviso ?? "",
          }}
          salvoLigado={Boolean(o?.agenda_online)}
          linkSalvo={o?.agenda_link ?? null}
        />
      </Cartao>
    </>
  );
}
