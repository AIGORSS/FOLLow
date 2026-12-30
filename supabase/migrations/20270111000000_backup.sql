-- Backup diário pela Vercel (rota /api/rotina/backup): o servidor lê o banco tabela por tabela,
-- em páginas, e guarda uma cópia criptografada no Vercel Blob (privado).
-- Só a chave do servidor (service_role) chama estas funções.

-- Tabelas copiadas: todas do app (public) e as de contas e arquivos que um projeto novo precisa.
create or replace function public.backup_tabelas()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'schema', n.nspname,
           'tabela', c.relname,
           'colunas', (select jsonb_agg(a.attname order by a.attnum)
                         from pg_catalog.pg_attribute a
                        where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''),
           'estimativa', c.reltuples::bigint
         ) order by n.nspname = 'public', n.nspname, c.relname), '[]'::jsonb)
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where c.relkind in ('r', 'p')
     and not c.relispartition
     and (n.nspname = 'public'
          or (n.nspname = 'auth' and c.relname in ('users', 'identities', 'mfa_factors'))
          or (n.nspname = 'storage' and c.relname in ('buckets', 'objects')))
$$;

-- Uma página de linhas de uma tabela da lista acima, em ordem estável (chave primária, ou ctid).
create or replace function public.backup_linhas(p_schema text, p_tabela text, p_offset bigint, p_limite int)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_oid oid;
  v_ordem text;
  v_resultado jsonb;
begin
  if not exists (
    select 1 from jsonb_array_elements(public.backup_tabelas()) t
     where t->>'schema' = p_schema and t->>'tabela' = p_tabela
  ) then
    raise exception 'Tabela fora do backup: %.%', p_schema, p_tabela;
  end if;
  if p_limite is null or p_limite < 1 or p_limite > 5000 or p_offset is null or p_offset < 0 then
    raise exception 'Página inválida';
  end if;

  v_oid := format('%I.%I', p_schema, p_tabela)::regclass;
  select string_agg(format('t.%I', a.attname), ', ' order by array_position(i.indkey::int2[], a.attnum))
    into v_ordem
    from pg_catalog.pg_index i
    join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
   where i.indrelid = v_oid and i.indisprimary;

  execute format(
    'select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from (select * from %I.%I t order by %s offset $1 limit $2) t',
    p_schema, p_tabela, coalesce(v_ordem, 't.ctid'))
    into v_resultado using p_offset, p_limite;
  return v_resultado;
end;
$$;

revoke execute on function public.backup_tabelas() from public, anon, authenticated;
revoke execute on function public.backup_linhas(text, text, bigint, int) from public, anon, authenticated;
grant execute on function public.backup_tabelas() to service_role;
grant execute on function public.backup_linhas(text, text, bigint, int) to service_role;
