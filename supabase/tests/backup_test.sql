-- Backup pela Vercel: só a chave do servidor lê o banco inteiro.
do $$
declare n int; l jsonb;
begin
  select jsonb_array_length(public.backup_tabelas()) into n;
  if n < 30 then raise exception 'backup_tabelas devolveu só % tabelas', n; end if;
  if not exists (select 1 from jsonb_array_elements(public.backup_tabelas()) t where t->>'schema' = 'auth' and t->>'tabela' = 'users') then
    raise exception 'auth.users fora do backup';
  end if;
  select public.backup_linhas('public', 'oficinas', 0, 10) into l;
  if jsonb_typeof(l) <> 'array' then raise exception 'backup_linhas não devolveu lista'; end if;
  begin
    perform public.backup_linhas('auth', 'refresh_tokens', 0, 10);
    raise exception 'leu tabela fora da lista';
  exception when others then
    if sqlerrm not like 'Tabela fora do backup%' then raise; end if;
  end;
  begin
    perform public.backup_linhas('public', 'oficinas', 0, 999999);
    raise exception 'aceitou página gigante';
  exception when others then
    if sqlerrm <> 'Página inválida' then raise; end if;
  end;
  if has_function_privilege('authenticated', 'public.backup_linhas(text,text,bigint,int)', 'execute')
     or has_function_privilege('anon', 'public.backup_tabelas()', 'execute') then
    raise exception 'backup aberto para usuários';
  end if;
  if not has_function_privilege('service_role', 'public.backup_linhas(text,text,bigint,int)', 'execute') then
    raise exception 'service_role sem acesso ao backup';
  end if;
  raise notice 'ok backup: % tabelas, só a chave do servidor', n;
end $$;
