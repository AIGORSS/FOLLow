-- ===========================================================================
-- Limpeza do Storage: arquivos de oficinas excluídas
-- ===========================================================================
-- Excluir uma oficina apaga as linhas em cascata, mas não os arquivos do bucket
-- `checklists` em <oficina_id>/... (o Storage proíbe `delete from storage.objects`,
-- e as políticas de RLS do bucket dependem de a oficina existir).
-- Esta função lista esses arquivos órfãos para que o servidor (service role) os
-- remova pela API do Storage. Veja src/lib/limpeza-storage.ts.

create or replace function public.storage_arquivos_orfaos(p_limite integer default 1000)
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'checklists'
    and not exists (
      select 1 from public.oficinas f where f.id::text = split_part(o.name, '/', 1)
    )
  order by o.name
  limit least(greatest(coalesce(p_limite, 1000), 1), 1000);
$$;

comment on function public.storage_arquivos_orfaos(integer) is
  'Arquivos do bucket checklists cuja primeira pasta não é uma oficina existente. Só para service_role.';

revoke execute on function public.storage_arquivos_orfaos(integer) from public, anon, authenticated;
grant execute on function public.storage_arquivos_orfaos(integer) to service_role;
