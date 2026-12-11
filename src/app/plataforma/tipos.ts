import type { EstadoLicenca, Saude } from "@/lib/licenca";

export type OficinaLista = {
  oficina_id: string; nome: string; cidade: string | null; telefone: string | null;
  acesso: "em_analise" | "liberada" | "recusada"; criada_em: string;
  responsavel_nome: string | null; responsavel_email: string | null;
  plano_id: string | null; plano: string | null; preco_mensal: number | null;
  licenca_ate: string | null; dias: number | null; em_teste: boolean;
  licenca_estado: EstadoLicenca; bloqueada: boolean;
  usuarios: number; max_usuarios: number | null; atendimentos_mes: number; max_atendimentos_mes: number | null;
  ultimo_uso: string | null;
  ciclo_meses: number; valor_ciclo: number | null; cobrado_em: string | null; saude: Saude | null; pagante: boolean;
};

export type Resumo = {
  pedidos: number; liberadas: number; em_teste: number; em_dia: number; vencendo: number; carencia: number;
  somente_leitura: number; bloqueadas: number; receita_mensal: number; recebido_mes: number; recebido_mes_anterior: number;
  avisar_dias: number; dias_carencia: number; apos_carencia: "somente_leitura" | "bloqueio"; cobrar: number;
};

export type Plano = {
  id: string; nome: string; descricao: string | null; preco_mensal: number; max_usuarios: number | null;
  max_atendimentos_mes: number | null; max_armazenamento_mb: number | null; modulos: string[];
  ativo: boolean; padrao: boolean; oficinas: number; publico: boolean; destaque: boolean; ordem: number;
};

export type Cupom = {
  id: string; codigo: string; descricao: string | null; desconto_pct: number; meses: number;
  valido_ate: string | null; max_usos: number | null; usos: number; ativo: boolean;
};

export type Aviso = {
  id: string; titulo: string; texto: string; tipo: "novidade" | "manutencao" | "importante"; plano_id: string | null;
  plano: string | null; so_admins: boolean; link: string | null; inicio: string; fim: string | null; ativo: boolean; lidos: number;
};

export type Config = {
  dias_teste: number; dias_carencia: number; apos_carencia: "somente_leitura" | "bloqueio"; avisar_dias: number;
  contato_whatsapp: string | null; desconto_trimestral_pct: number; desconto_semestral_pct: number; desconto_anual_pct: number;
  chave_pix: string | null; emissor_nome: string | null; emissor_documento: string | null; indicacao_meses: number;
};

export const descontosDe = (c: Pick<Config, "desconto_trimestral_pct" | "desconto_semestral_pct" | "desconto_anual_pct"> | null) => ({
  trimestral: Number(c?.desconto_trimestral_pct ?? 0),
  semestral: Number(c?.desconto_semestral_pct ?? 0),
  anual: Number(c?.desconto_anual_pct ?? 0),
});
