-- Check-list digital: fotos vinculadas (posição guiada, avaria, item, pertence)
-- e lista de pertences conferida na devolução.

alter table public.checklists
  add column pertences jsonb not null default '[]'::jsonb
    check (jsonb_typeof(pertences) = 'array' and jsonb_array_length(pertences) <= 50);

-- Vínculo da foto: "slot:frente", "avaria:<id>", "item:<índice>", "pertence:<id>".
-- Nulo = foto avulsa (check-lists antigos).
alter table public.checklist_fotos
  add column referencia text
    check (referencia is null or referencia ~ '^(slot|avaria|item|pertence):[a-z0-9_]{1,40}$');
create index checklist_fotos_referencia_idx on public.checklist_fotos (checklist_id, referencia);

create or replace function public.proteger_checklist_finalizado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    -- pg_trigger_depth() > 1: disparado por ON DELETE CASCADE de outra tabela.
    if old.finalizado_em is not null and pg_trigger_depth() <= 1 then
      raise exception 'Check-list assinado não pode ser excluído';
    end if;
    return old;
  end if;
  if old.finalizado_em is not null and (
       new.km is distinct from old.km
    or new.combustivel is distinct from old.combustivel
    or new.itens is distinct from old.itens
    or new.avarias is distinct from old.avarias
    or new.pertences is distinct from old.pertences
    or new.objetos is distinct from old.objetos
    or new.observacoes is distinct from old.observacoes
    or new.assinatura_path is distinct from old.assinatura_path
    or new.assinado_por is distinct from old.assinado_por
    or new.finalizado_em is distinct from old.finalizado_em
    or new.atendimento_id is distinct from old.atendimento_id
    or new.oficina_id is distinct from old.oficina_id
  ) then
    raise exception 'Check-list assinado não pode ser alterado';
  end if;
  return new;
end;
$$;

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
      'finalizado_em', c.finalizado_em,
      'urls', case when c.urls_expiram_em > now() then c.urls_publicas else null end)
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
