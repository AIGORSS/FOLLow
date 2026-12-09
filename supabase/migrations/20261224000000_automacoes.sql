-- Automações da oficina.
--
-- 1. Ajustes do dono: resumo diário por e-mail (liga/desliga) e o desconto a partir do qual
--    o orçamento vira alerta para o administrador.
-- 2. Agenda: horários de dias anteriores em que o cliente não chegou passam a "faltou"
--    sozinhos (de madrugada, pelo agendador do banco), para a agenda e o painel não
--    ficarem com horários pendurados.

alter table public.oficinas
  add column resumo_diario       boolean  not null default true,
  add column alerta_desconto_pct smallint not null default 15 check (alerta_desconto_pct between 0 and 100);

comment on column public.oficinas.resumo_diario is 'Envia aos administradores, às 7h, o resumo do dia por e-mail (se o e-mail estiver configurado no servidor).';
comment on column public.oficinas.alerta_desconto_pct is 'Orçamento com desconto acima deste % avisa o administrador. 0 desliga o alerta.';

-- ---------------------------------------------------------------------------
-- Faltas na agenda: agendado/confirmado, sem atendimento aberto e de um dia que já passou
-- (no fuso de Brasília). Devolve quantos horários foram marcados.
-- ---------------------------------------------------------------------------
create or replace function public.marcar_faltas_agenda(p_oficina uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje timestamptz := (date_trunc('day', now() at time zone 'America/Sao_Paulo')) at time zone 'America/Sao_Paulo';
  v_total integer;
begin
  update public.agendamentos
     set status = 'faltou'
   where status in ('agendado', 'confirmado')
     and atendimento_id is null
     and inicio < v_hoje
     and (p_oficina is null or oficina_id = p_oficina);
  get diagnostics v_total = row_count;
  return v_total;
end;
$$;
-- Só o agendador do banco (e o dono do banco) chama; ninguém pelo app.
revoke execute on function public.marcar_faltas_agenda(uuid) from public, anon, authenticated;

-- Agenda todo dia às 3h13 de Brasília (6h13 UTC), quando o pg_cron existe (no Supabase existe;
-- no Postgres dos testes, não, e a migração segue sem o agendamento).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('follow-marcar-faltas-agenda', '13 6 * * *', 'select public.marcar_faltas_agenda()');
  end if;
end $$;
