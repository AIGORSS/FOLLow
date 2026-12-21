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
  comissao_pct?: number;
  pode_ver_financeiro?: boolean;
  pode_ver_indicadores?: boolean;
  pode_editar_precos?: boolean;
  pode_excluir_lancamentos?: boolean;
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
  aceita_marketing?: boolean;
  marketing_em?: string | null;
  anonimizado_em?: string | null;
  nome_fantasia?: string | null;
  indicador_ie?: "contribuinte" | "isento" | "nao_contribuinte" | null;
  inscricao_estadual?: string | null;
  inscricao_municipal?: string | null;
  email_nota?: string | null;
  logradouro?: string | null;
  numero?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  municipio?: string | null;
  uf?: string | null;
  codigo_ibge?: string | null;
};

export type TipoVeiculo = "carro" | "moto" | "utilitario";
export const TIPOS_VEICULO: { valor: TipoVeiculo; rotulo: string }[] = [
  { valor: "carro", rotulo: "Carro" },
  { valor: "moto", rotulo: "Moto" },
  { valor: "utilitario", rotulo: "Utilitário" },
];

export type Veiculo = {
  id: string;
  oficina_id: string;
  cliente_id: string;
  placa: string;
  marca: string | null;
  modelo: string | null;
  ano: number | null;
  cor: string | null;
  versao?: string | null;
  motorizacao?: string | null;
  combustivel?: string | null;
  tipo?: TipoVeiculo | null;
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

// ---------------------------------------------------------------- Fase 2

export type StatusAtendimento =
  | "recebido" | "em_diagnostico" | "aguardando_aprovacao" | "aguardando_pecas"
  | "em_execucao" | "controle_qualidade" | "pronto" | "entregue" | "cancelado";

export const NOMES_STATUS: Record<StatusAtendimento, string> = {
  recebido: "Recebido",
  em_diagnostico: "Em diagnóstico",
  aguardando_aprovacao: "Aguardando aprovação",
  aguardando_pecas: "Aguardando peças",
  em_execucao: "Em execução",
  controle_qualidade: "Controle de qualidade",
  pronto: "Pronto para retirada",
  entregue: "Entregue",
  cancelado: "Cancelado",
};

export const STATUS_ENCERRADOS: StatusAtendimento[] = ["entregue", "cancelado"];

export type Atendimento = {
  reter_midia?: boolean;
  midia_removida_em?: string | null;
  link_expirado_em?: string | null;
  pix_informado_em?: string | null;
  pix_informado_valor?: number | string | null;
  id: string;
  oficina_id: string;
  numero: number;
  cliente_id: string;
  veiculo_id: string;
  status: StatusAtendimento;
  relato_cliente: string | null;
  token_publico: string;
  created_at: string;
  mecanico_id: string | null;
  box: string | null;
  previsao_entrega: string | null;
  entregue_em: string | null;
  garantia_ate: string | null;
  encerrado_em: string | null;
};

/** "avaria" é exibido como "Problema" (valor mantido por compatibilidade). */
export type SituacaoItem = "ok" | "atencao" | "avaria" | "ausente" | null;

export type ItemChecklist = {
  categoria: string;
  item: string;
  situacao: SituacaoItem;
  obs?: string;
  /** Já incluído no orçamento a partir do check-list. */
  orcado?: boolean;
  /** Item com medição (ex.: sulco do pneu em mm) e o valor medido. */
  medida?: Medida;
  valor?: number | null;
  /** Respostas escolhidas no modelo (sem isso, o sistema deduz pelo nome e categoria). */
  opcoes?: OpcoesItem;
};

/** Medição de um item: unidade e limites que marcam Problema (abaixo de min) e Atenção (abaixo de atencao). */
export type Medida = { unidade: string; min?: number; atencao?: number };

/** Respostas de um item: todas, só Presente/Ausente (acessórios) ou sem "Ausente" (fluidos, luzes). */
export type OpcoesItem = "todas" | "presenca" | "sem_ausente";

export type TipoAvaria = "risco" | "amassado" | "trinca" | "quebrado" | "faltando" | "observacao" | "outro";

export const NOMES_AVARIA: Record<TipoAvaria, string> = {
  risco: "Risco",
  amassado: "Amassado",
  trinca: "Trinca",
  quebrado: "Quebrado",
  faltando: "Peça faltando",
  observacao: "Observação",
  outro: "Outro dano",
};

/** Vista do desenho do carro em que a avaria foi marcada (sem vista = de cima). */
export type VistaCarro = "cima" | "frente" | "traseira" | "esquerda" | "direita";

export type Avaria = { id?: string; x: number; y: number; tipo: TipoAvaria; descricao: string; preexistente?: boolean; vista?: VistaCarro };

/** Pertence do cliente deixado no veículo; "devolvido" é marcado no check-list de saída. */
export type Pertence = { id: string; descricao: string; devolvido?: boolean | null };

export const NIVEIS_COMBUSTIVEL = [
  { valor: 0, rotulo: "Reserva" },
  { valor: 25, rotulo: "1/4" },
  { valor: 50, rotulo: "1/2" },
  { valor: 75, rotulo: "3/4" },
  { valor: 100, rotulo: "Cheio" },
] as const;

export type Checklist = {
  id: string;
  oficina_id: string;
  atendimento_id: string;
  tipo: "entrada" | "saida";
  modelo_nome: string | null;
  km: number | null;
  combustivel: number | null;
  itens: ItemChecklist[];
  avarias: Avaria[];
  pertences: Pertence[];
  objetos: string | null;
  observacoes: string | null;
  assinatura_path: string | null;
  assinatura_dados?: string | null;
  assinatura_remota?: boolean;
  assinatura_agente?: string | null;
  token_assinatura?: string | null;
  /** Quem conferiu o veículo na oficina (envio ao cliente ou assinatura no balcão). */
  conferido_por?: string | null;
  conferido_em?: string | null;
  /** Enviado ao cliente para confirmar pelo link (D-06: só alerta enquanto não assina). */
  enviado_assinatura_em?: string | null;
  assinado_por: string | null;
  finalizado_em: string | null;
  finalizado_por?: string | null;
  /** Primeira alteração feita pela equipe (início do preenchimento). */
  iniciado_em?: string | null;
  iniciado_por?: string | null;
  /** Assinatura de quem fez o check-list pela oficina (data URL PNG). */
  assinatura_oficina_dados?: string | null;
  assinatura_oficina_nome?: string | null;
  /** Comentário do cliente ao assinar pelo link. */
  comentario_cliente?: string | null;
  updated_at?: string;
};

export type ModeloChecklist = {
  id: string;
  nome: string;
  itens: { categoria: string; item: string; medida?: Medida; opcoes?: OpcoesItem }[];
  padrao: boolean;
  tipo_veiculo?: TipoVeiculo | null;
};

/** URLs temporárias usadas na visualização (fotos e assinatura). */
export type MidiaChecklist = {
  fotos: { id?: string; url: string; legenda?: string | null; referencia?: string | null }[];
  assinatura: string | null;
};
