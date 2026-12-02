-- Permite que a exclusão em cascata (ex.: encerrar a conta da oficina) remova
-- check-lists assinados e suas fotos. Exclusão/alteração direta continua bloqueada.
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

create or replace function public.proteger_fotos_checklist()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_checklist uuid := coalesce(new.checklist_id, old.checklist_id);
  v_oficina uuid := coalesce(new.oficina_id, old.oficina_id);
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  if not exists (select 1 from public.checklists c where c.id = v_checklist and c.oficina_id = v_oficina) then
    raise exception 'Check-list não pertence a esta oficina';
  end if;
  if exists (select 1 from public.checklists c where c.id = v_checklist and c.finalizado_em is not null) then
    raise exception 'Check-list assinado não pode ser alterado';
  end if;
  return coalesce(new, old);
end;
$$;
