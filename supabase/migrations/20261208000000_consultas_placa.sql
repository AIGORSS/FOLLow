-- Consulta automática de placa (serviço pago por consulta).
-- Guarda cada resultado por oficina: a mesma placa não é cobrada de novo,
-- e serve para limitar o número de consultas por dia.

create table public.consultas_placa (
  id            uuid primary key default gen_random_uuid(),
  oficina_id    uuid not null references public.oficinas (id) on delete cascade,
  placa         text not null check (placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  encontrado    boolean not null,
  dados         jsonb,
  consultado_por uuid references auth.users (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  unique (oficina_id, placa)
);
create index consultas_placa_dia_idx on public.consultas_placa (oficina_id, created_at desc);

alter table public.consultas_placa enable row level security;
revoke all on public.consultas_placa from anon, authenticated;
grant select, insert, update on public.consultas_placa to authenticated;

create policy consultas_placa_select on public.consultas_placa for select to authenticated
  using (oficina_id = public.oficina_atual());
create policy consultas_placa_insert on public.consultas_placa for insert to authenticated
  with check (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'));
create policy consultas_placa_update on public.consultas_placa for update to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'))
  with check (oficina_id = public.oficina_atual());
