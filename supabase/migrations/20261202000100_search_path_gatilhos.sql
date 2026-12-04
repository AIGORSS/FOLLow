-- Fixa o search_path das funções de gatilho (recomendação do linter do Supabase).
alter function public.tocar_updated_at() set search_path = '';
alter function public.validar_veiculo_cliente() set search_path = '';
alter function public.proteger_ultimo_admin() set search_path = '';
alter function public.proteger_campos_perfil() set search_path = '';
