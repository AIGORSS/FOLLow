export type Papel = "admin" | "atendente" | "mecanico";

export const NOMES_PAPEIS: Record<Papel, string> = {
  admin: "Administrador",
  atendente: "Atendente",
  mecanico: "Mecânico",
};

export type Perfil = {
  id: string;
  oficina_id: string;
  nome: string;
  email: string | null;
  papel: Papel;
  ativo: boolean;
};

export type Cliente = {
  id: string;
  oficina_id: string;
  tipo_pessoa: "PF" | "PJ";
  nome: string;
  documento: string | null;
  telefone: string | null;
  email: string | null;
  cep: string | null;
  endereco: string | null;
  observacoes: string | null;
  created_at: string;
};

export type Veiculo = {
  id: string;
  oficina_id: string;
  cliente_id: string;
  placa: string;
  marca: string | null;
  modelo: string | null;
  ano: number | null;
  cor: string | null;
  chassi: string | null;
  km_atual: number | null;
  observacoes: string | null;
  created_at: string;
};

export type Convite = {
  id: string;
  email: string;
  nome: string | null;
  papel: Papel;
  expira_em: string;
  aceito_em: string | null;
};

/** Estado devolvido pelas server actions de formulário. */
export type EstadoForm = {
  erro?: string;
  sucesso?: string;
  campos?: Record<string, string>;
  valores?: Record<string, string>;
};
