-- Ajustes apontados pelo verificador do Supabase.
revoke execute on function public.licenca_calcular(boolean, date, boolean) from public, anon;
grant execute on function public.licenca_calcular(boolean, date, boolean) to authenticated;
alter function public.proteger_acesso_oficina() set search_path = '';
