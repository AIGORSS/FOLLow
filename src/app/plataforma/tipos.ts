import type { EstadoLicenca } from "@/lib/licenca";

export type OficinaLista = {
  oficina_id: string; nome: string; cidade: string | null; telefone: string | null;
  acesso: "em_analise" | "liberada" | "recusada"; criada_em: string;
  responsavel_nome: string | null; responsavel_email: string | null;
  plano_id: string | null; plano: string | null; preco_mensal: number | null;
  licenca_ate: string | null; dias: number | null; em_teste: boolean;
  licenca_estado: EstadoLicenca; bloqueada: boolean;
  usuarios: number; max_usuarios: number | null; atendimentos_mes: number; max_atendimentos_mes: number | null;
  ultimo_uso: string | null;
};

export type Resumo = {
  pedidos: number; liberadas: number; em_teste: number; em_dia: number; vencendo: number; carencia: number;
  somente_leitura: number; bloqueadas: number; receita_mensal: number; recebido_mes: number; recebido_mes_anterior: number;
  avisar_dias: number; dias_carencia: number; apos_carencia: "somente_leitura" | "bloqueio";
};

export type Plano = {
  id: string; nome: string; descricao: string | null; preco_mensal: number; max_usuarios: number | null;
  max_atendimentos_mes: number | null; max_armazenamento_mb: number | null; modulos: string[];
  ativo: boolean; padrao: boolean; oficinas: number;
};
