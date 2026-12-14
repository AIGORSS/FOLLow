-- Check-list: medições no modelo padrão e registro de quem preencheu e quanto tempo levou.

-- ---------------------------------------------------------------------------
-- Quem começou o preenchimento e quando (o fim já é finalizado_em/finalizado_por).
-- ---------------------------------------------------------------------------
alter table public.checklists
  add column iniciado_em  timestamptz,
  add column iniciado_por uuid references auth.users (id) on delete set null;

-- Marca o início na primeira alteração de conteúdo feita por alguém da equipe.
-- O aparelho pode informar quando a pessoa começou (rascunho feito sem internet);
-- o valor fica entre a criação do check-list e agora. Depois de marcado, não muda.
create or replace function public.marcar_inicio_checklist()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.iniciado_em is not null then
    new.iniciado_em := old.iniciado_em;
    new.iniciado_por := old.iniciado_por;
  elsif auth.uid() is not null and (
       new.km is distinct from old.km
    or new.combustivel is distinct from old.combustivel
    or new.itens is distinct from old.itens
    or new.avarias is distinct from old.avarias
    or new.pertences is distinct from old.pertences
    or new.objetos is distinct from old.objetos
    or new.observacoes is distinct from old.observacoes
    or new.finalizado_em is distinct from old.finalizado_em
  ) then
    new.iniciado_em := greatest(old.created_at, least(coalesce(new.iniciado_em, now()), now()));
    new.iniciado_por := auth.uid();
  else
    new.iniciado_em := null;
    new.iniciado_por := null;
  end if;
  return new;
end;
$$;
create trigger checklists_marcar_inicio before update on public.checklists
  for each row execute function public.marcar_inicio_checklist();

-- Na criação, o início fica vazio (o check-list nasce junto com o atendimento).
create or replace function public.limpar_inicio_checklist()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.iniciado_em := null;
  new.iniciado_por := null;
  return new;
end;
$$;
create trigger checklists_limpar_inicio before insert on public.checklists
  for each row execute function public.limpar_inicio_checklist();

-- ---------------------------------------------------------------------------
-- Modelo padrão das oficinas novas com medições: sulco dos pneus, calibragem e bateria.
-- Os modelos já existentes não mudam; o administrador pode incluir as medições pela tela.
-- ---------------------------------------------------------------------------
create or replace function public.itens_checklist_padrao()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_agg(
    case when m is null then jsonb_build_object('categoria', c, 'item', i)
         else jsonb_build_object('categoria', c, 'item', i, 'medida', m) end
    order by ord)
  from (values
    (1, 'Externo', 'Para-choque dianteiro', null::jsonb), (2, 'Externo', 'Para-choque traseiro', null),
    (3, 'Externo', 'Capô', null), (4, 'Externo', 'Teto', null), (5, 'Externo', 'Tampa do porta-malas', null),
    (6, 'Externo', 'Portas lado esquerdo', null), (7, 'Externo', 'Portas lado direito', null),
    (8, 'Externo', 'Para-brisa', null), (9, 'Externo', 'Vidros laterais e traseiro', null),
    (10, 'Externo', 'Retrovisores', null), (11, 'Externo', 'Faróis', null), (12, 'Externo', 'Lanternas', null),
    (13, 'Externo', 'Rodas e calotas', null),
    (20, 'Interno', 'Painel e luzes de alerta', null), (21, 'Interno', 'Bancos e forros', null),
    (22, 'Interno', 'Tapetes', null), (23, 'Interno', 'Som / multimídia', null),
    (24, 'Interno', 'Ar-condicionado', null), (25, 'Interno', 'Vidros elétricos', null),
    (26, 'Interno', 'Buzina', null), (27, 'Interno', 'Cintos de segurança', null),
    (30, 'Pneus', 'Dianteiro esquerdo', '{"unidade":"mm","min":1.6,"atencao":3}'),
    (31, 'Pneus', 'Dianteiro direito', '{"unidade":"mm","min":1.6,"atencao":3}'),
    (32, 'Pneus', 'Traseiro esquerdo', '{"unidade":"mm","min":1.6,"atencao":3}'),
    (33, 'Pneus', 'Traseiro direito', '{"unidade":"mm","min":1.6,"atencao":3}'),
    (34, 'Pneus', 'Estepe', '{"unidade":"mm","min":1.6,"atencao":3}'),
    (35, 'Pneus', 'Calibragem', '{"unidade":"psi"}'),
    (40, 'Motor', 'Nível de óleo', null), (41, 'Motor', 'Líquido de arrefecimento', null),
    (42, 'Motor', 'Fluido de freio', null), (43, 'Motor', 'Bateria', '{"unidade":"V","min":12,"atencao":12.4}'),
    (50, 'Acessórios e documentos', 'Documento do veículo (CRLV)', null),
    (51, 'Acessórios e documentos', 'Manual do proprietário', null),
    (52, 'Acessórios e documentos', 'Chave reserva', null), (53, 'Acessórios e documentos', 'Macaco', null),
    (54, 'Acessórios e documentos', 'Chave de roda', null), (55, 'Acessórios e documentos', 'Triângulo', null),
    (56, 'Acessórios e documentos', 'Antena', null)
  ) as t(ord, c, i, m)
$$;

-- ---------------------------------------------------------------------------
-- Página pública: mostra quem fez a recepção e quando começou.
-- ---------------------------------------------------------------------------
create or replace function public.checklist_publico(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'oficina', jsonb_build_object('nome', o.nome, 'telefone', o.telefone, 'endereco', o.endereco),
    'atendimento', jsonb_build_object('numero', a.numero, 'criado_em', a.created_at,
                                      'relato_cliente', a.relato_cliente, 'status', a.status),
    'cliente', jsonb_build_object('nome', cl.nome),
    'veiculo', jsonb_build_object('placa', v.placa, 'marca', v.marca, 'modelo', v.modelo,
                                  'ano', v.ano, 'cor', v.cor),
    'checklist', jsonb_build_object(
      'km', c.km, 'combustivel', c.combustivel, 'itens', c.itens, 'avarias', c.avarias,
      'pertences', c.pertences,
      'objetos', c.objetos, 'observacoes', c.observacoes, 'assinado_por', c.assinado_por,
      'finalizado_em', c.finalizado_em, 'assinatura_remota', c.assinatura_remota,
      'iniciado_em', c.iniciado_em,
      'responsavel', (select p.nome from public.perfis p where p.id = coalesce(c.iniciado_por, c.finalizado_por)),
      'urls', case when c.urls_expiram_em > now() then c.urls_publicas
                   when c.assinatura_dados is not null then jsonb_build_object('fotos', '[]'::jsonb, 'assinatura', c.assinatura_dados)
                   else null end)
  )
  from public.atendimentos a
  join public.oficinas o on o.id = a.oficina_id
  join public.clientes cl on cl.id = a.cliente_id
  join public.veiculos v on v.id = a.veiculo_id
  join public.checklists c on c.atendimento_id = a.id and c.tipo = 'entrada'
  where a.token_publico = p_token and c.finalizado_em is not null
$$;
revoke execute on function public.checklist_publico(uuid) from public;
grant execute on function public.checklist_publico(uuid) to anon, authenticated;
