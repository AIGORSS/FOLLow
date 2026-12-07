/** Roteiro de configuração da oficina nova, mostrado no painel do administrador até ser concluído. */
export type Passo = { id: string; titulo: string; detalhe: string; href: string; feito: boolean };

export function primeirosPassos(d: {
  temContato: boolean; temLogo: boolean; servicos: number; pessoas: number; convites: number; modelos: number; atendimentos: number; temMeta: boolean;
}): Passo[] {
  return [
    { id: "dados", titulo: "Dados da oficina", detalhe: "Telefone e endereço aparecem para o cliente.", href: "/ajustes/oficina", feito: d.temContato },
    { id: "logo", titulo: "Logo e cor", detalhe: "As páginas do cliente ficam com a cara da oficina.", href: "/ajustes/oficina", feito: d.temLogo },
    { id: "servicos", titulo: "Catálogo de serviços", detalhe: "Cadastre ao menos 3 serviços com preço para orçar mais rápido.", href: "/ajustes/servicos", feito: d.servicos >= 3 },
    { id: "equipe", titulo: "Equipe", detalhe: "Convide quem atende e os mecânicos.", href: "/equipe", feito: d.pessoas > 1 || d.convites > 0 },
    { id: "modelos", titulo: "Modelo de check-list", detalhe: "Ajuste os itens que a oficina confere na entrada.", href: "/ajustes/modelos", feito: d.modelos > 0 },
    { id: "meta", titulo: "Meta do mês", detalhe: "Acompanhe no painel quanto falta para bater.", href: "/ajustes/oficina", feito: d.temMeta },
    { id: "atendimento", titulo: "Primeiro atendimento", detalhe: "Abra um atendimento com a placa do carro.", href: "/atendimentos/novo", feito: d.atendimentos > 0 },
  ];
}
