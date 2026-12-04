-- Painel interativo: o painel se atualiza sozinho também quando orçamentos, avisos e pagamentos mudam.
-- O Realtime aplica o RLS de cada tabela, então cada pessoa só recebe o que já pode ver.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orcamentos') then
      alter publication supabase_realtime add table public.orcamentos;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notificacoes') then
      alter publication supabase_realtime add table public.notificacoes;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pagamentos') then
      alter publication supabase_realtime add table public.pagamentos;
    end if;
  end if;
end $$;
