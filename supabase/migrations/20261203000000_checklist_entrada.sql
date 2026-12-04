-- FOLLow · Fase 2 — Check-list de entrada
-- Atendimentos, modelos de check-list, check-lists, fotos (Storage) e página pública.

-- ---------------------------------------------------------------------------
-- Atendimentos: tudo na oficina gira em torno de um atendimento (veículo + cliente)
-- ---------------------------------------------------------------------------
create type public.status_atendimento as enum (
  'recebido', 'em_diagnostico', 'aguardando_aprovacao', 'aguardando_pecas',
  'em_execucao', 'controle_qualidade', 'pronto', 'entregue', 'cancelado'
);

create table public.atendimentos (
  id              uuid primary key default gen_random_uuid(),
  oficina_id      uuid not null references public.oficinas (id) on delete cascade,
  numero          integer not null,
  cliente_id      uuid not null references public.clientes (id) on delete restrict,
  veiculo_id      uuid not null references public.veiculos (id) on delete restrict,
  status          public.status_atendimento not null default 'recebido',
  relato_cliente  text,
  token_publico   uuid not null default gen_random_uuid() unique,
  criado_por      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (oficina_id, numero)
);
create index atendimentos_oficina_idx on public.atendimentos (oficina_id, created_at desc);
create index atendimentos_veiculo_idx on public.atendimentos (veiculo_id);

-- Número sequencial por oficina + consistência veículo/cliente/oficina.
create or replace function public.preparar_atendimento()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended(new.oficina_id::text, 0));
    select coalesce(max(numero), 0) + 1 into new.numero
    from public.atendimentos where oficina_id = new.oficina_id;
  end if;

  if not exists (
    select 1 from public.veiculos v
    where v.id = new.veiculo_id and v.oficina_id = new.oficina_id and v.cliente_id = new.cliente_id
  ) then
    raise exception 'Veículo e cliente não conferem com esta oficina';
  end if;
  return new;
end;
$$;

create trigger atendimentos_preparar
  before insert or update of oficina_id, cliente_id, veiculo_id on public.atendimentos
  for each row execute function public.preparar_atendimento();
create trigger atendimentos_updated_at before update on public.atendimentos
  for each row execute function public.tocar_updated_at();

-- ---------------------------------------------------------------------------
-- Modelos de check-list (configuráveis por oficina)
-- itens: [{ "categoria": "Externo", "item": "Para-choque dianteiro" }, ...]
-- ---------------------------------------------------------------------------
create table public.checklist_modelos (
  id          uuid primary key default gen_random_uuid(),
  oficina_id  uuid not null references public.oficinas (id) on delete cascade,
  nome        text not null check (length(trim(nome)) > 0),
  itens       jsonb not null default '[]' check (jsonb_typeof(itens) = 'array'),
  padrao      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (oficina_id, nome)
);
create unique index checklist_modelos_um_padrao
  on public.checklist_modelos (oficina_id) where padrao;
create trigger checklist_modelos_updated_at before update on public.checklist_modelos
  for each row execute function public.tocar_updated_at();

create or replace function public.itens_checklist_padrao()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_agg(jsonb_build_object('categoria', c, 'item', i) order by ord)
  from (values
    (1, 'Externo', 'Para-choque dianteiro'), (2, 'Externo', 'Para-choque traseiro'),
    (3, 'Externo', 'Capô'), (4, 'Externo', 'Teto'), (5, 'Externo', 'Tampa do porta-malas'),
    (6, 'Externo', 'Portas lado esquerdo'), (7, 'Externo', 'Portas lado direito'),
    (8, 'Externo', 'Para-brisa'), (9, 'Externo', 'Vidros laterais e traseiro'),
    (10, 'Externo', 'Retrovisores'), (11, 'Externo', 'Faróis'), (12, 'Externo', 'Lanternas'),
    (13, 'Externo', 'Rodas e calotas'),
    (20, 'Interno', 'Painel e luzes de alerta'), (21, 'Interno', 'Bancos e forros'),
    (22, 'Interno', 'Tapetes'), (23, 'Interno', 'Som / multimídia'),
    (24, 'Interno', 'Ar-condicionado'), (25, 'Interno', 'Vidros elétricos'),
    (26, 'Interno', 'Buzina'), (27, 'Interno', 'Cintos de segurança'),
    (30, 'Pneus', 'Dianteiro esquerdo'), (31, 'Pneus', 'Dianteiro direito'),
    (32, 'Pneus', 'Traseiro esquerdo'), (33, 'Pneus', 'Traseiro direito'), (34, 'Pneus', 'Estepe'),
    (40, 'Motor', 'Nível de óleo'), (41, 'Motor', 'Líquido de arrefecimento'),
    (42, 'Motor', 'Fluido de freio'), (43, 'Motor', 'Bateria'),
    (50, 'Acessórios e documentos', 'Documento do veículo (CRLV)'),
    (51, 'Acessórios e documentos', 'Manual do proprietário'),
    (52, 'Acessórios e documentos', 'Chave reserva'), (53, 'Acessórios e documentos', 'Macaco'),
    (54, 'Acessórios e documentos', 'Chave de roda'), (55, 'Acessórios e documentos', 'Triângulo'),
    (56, 'Acessórios e documentos', 'Antena')
  ) as t(ord, c, i)
$$;

-- Toda oficina nova ganha o modelo "Padrão".
create or replace function public.criar_modelo_padrao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.checklist_modelos (oficina_id, nome, itens, padrao)
  values (new.id, 'Padrão', public.itens_checklist_padrao(), true);
  return new;
end;
$$;
create trigger oficinas_modelo_padrao after insert on public.oficinas
  for each row execute function public.criar_modelo_padrao();

insert into public.checklist_modelos (oficina_id, nome, itens, padrao)
select o.id, 'Padrão', public.itens_checklist_padrao(), true
from public.oficinas o
where not exists (select 1 from public.checklist_modelos m where m.oficina_id = o.id);

-- ---------------------------------------------------------------------------
-- Check-lists (entrada/saída) de um atendimento
-- itens:   [{ categoria, item, situacao: 'ok'|'avaria'|'ausente'|null, obs }]
-- avarias: [{ x: 0-100, y: 0-100, tipo, descricao }]
-- ---------------------------------------------------------------------------
create type public.tipo_checklist as enum ('entrada', 'saida');

create table public.checklists (
  id               uuid primary key default gen_random_uuid(),
  oficina_id       uuid not null references public.oficinas (id) on delete cascade,
  atendimento_id   uuid not null references public.atendimentos (id) on delete cascade,
  tipo             public.tipo_checklist not null default 'entrada',
  modelo_nome      text,
  km               integer check (km is null or km >= 0),
  combustivel      smallint check (combustivel is null or combustivel in (0, 25, 50, 75, 100)),
  itens            jsonb not null default '[]' check (jsonb_typeof(itens) = 'array'),
  avarias          jsonb not null default '[]' check (jsonb_typeof(avarias) = 'array'),
  objetos          text,
  observacoes      text,
  assinatura_path  text,
  assinado_por     text,
  finalizado_em    timestamptz,
  finalizado_por   uuid references auth.users (id) on delete set null,
  -- URLs assinadas (temporárias) das fotos e da assinatura, para a página pública.
  urls_publicas    jsonb,
  urls_expiram_em  timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (atendimento_id, tipo),
  check (finalizado_em is null or (assinatura_path is not null and assinado_por is not null))
);
create trigger checklists_updated_at before update on public.checklists
  for each row execute function public.tocar_updated_at();

-- Check-list finalizado (assinado) não pode mais ser alterado.
create or replace function public.proteger_checklist_finalizado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.finalizado_em is not null then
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
create trigger checklists_protege before update or delete on public.checklists
  for each row execute function public.proteger_checklist_finalizado();

create or replace function public.validar_checklist_atendimento()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.atendimentos a
    where a.id = new.atendimento_id and a.oficina_id = new.oficina_id
  ) then
    raise exception 'Atendimento não pertence a esta oficina';
  end if;
  return new;
end;
$$;
create trigger checklists_valida_atendimento before insert on public.checklists
  for each row execute function public.validar_checklist_atendimento();

create table public.checklist_fotos (
  id            uuid primary key default gen_random_uuid(),
  oficina_id    uuid not null references public.oficinas (id) on delete cascade,
  checklist_id  uuid not null references public.checklists (id) on delete cascade,
  path          text not null unique,
  legenda       text,
  created_at    timestamptz not null default now(),
  -- Caminho no Storage: <oficina_id>/<checklist_id>/<arquivo>
  check (path like oficina_id::text || '/' || checklist_id::text || '/%')
);
create index checklist_fotos_checklist_idx on public.checklist_fotos (checklist_id, created_at);

-- Fotos não podem ser adicionadas/removidas depois de assinado.
create or replace function public.proteger_fotos_checklist()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_checklist uuid := coalesce(new.checklist_id, old.checklist_id);
  v_oficina uuid := coalesce(new.oficina_id, old.oficina_id);
begin
  if not exists (select 1 from public.checklists c where c.id = v_checklist and c.oficina_id = v_oficina) then
    raise exception 'Check-list não pertence a esta oficina';
  end if;
  if exists (select 1 from public.checklists c where c.id = v_checklist and c.finalizado_em is not null) then
    raise exception 'Check-list assinado não pode ser alterado';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger checklist_fotos_protege before insert or update or delete on public.checklist_fotos
  for each row execute function public.proteger_fotos_checklist();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.atendimentos      enable row level security;
alter table public.checklist_modelos enable row level security;
alter table public.checklists        enable row level security;
alter table public.checklist_fotos   enable row level security;

create policy atendimentos_select on public.atendimentos for select to authenticated
  using (oficina_id = public.oficina_atual());
create policy atendimentos_insert on public.atendimentos for insert to authenticated
  with check (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'));
create policy atendimentos_update on public.atendimentos for update to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'))
  with check (oficina_id = public.oficina_atual());

create policy modelos_select on public.checklist_modelos for select to authenticated
  using (oficina_id = public.oficina_atual());
create policy modelos_admin on public.checklist_modelos for all to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() = 'admin')
  with check (oficina_id = public.oficina_atual() and public.papel_atual() = 'admin');

create policy checklists_select on public.checklists for select to authenticated
  using (oficina_id = public.oficina_atual());
create policy checklists_insert on public.checklists for insert to authenticated
  with check (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'));
create policy checklists_update on public.checklists for update to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'))
  with check (oficina_id = public.oficina_atual());
create policy checklists_delete on public.checklists for delete to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'));

create policy fotos_select on public.checklist_fotos for select to authenticated
  using (oficina_id = public.oficina_atual());
create policy fotos_insert on public.checklist_fotos for insert to authenticated
  with check (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'));
create policy fotos_delete on public.checklist_fotos for delete to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() in ('admin', 'atendente'));

revoke all on public.atendimentos, public.checklist_modelos, public.checklists, public.checklist_fotos from anon;
grant select, insert, update on public.atendimentos to authenticated;
grant select, insert, update, delete on public.checklist_modelos, public.checklists, public.checklist_fotos to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: bucket privado para fotos e assinaturas
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('checklists', 'checklists', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy checklists_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'checklists' and (storage.foldername(name))[1] = public.oficina_atual()::text);
create policy checklists_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'checklists'
              and (storage.foldername(name))[1] = public.oficina_atual()::text
              and public.papel_atual() in ('admin', 'atendente'));
create policy checklists_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'checklists'
         and (storage.foldername(name))[1] = public.oficina_atual()::text
         and public.papel_atual() in ('admin', 'atendente'));

-- ---------------------------------------------------------------------------
-- Página pública do check-list (acesso pelo token do atendimento, sem login)
-- ---------------------------------------------------------------------------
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
revoke execute on function public.criar_modelo_padrao() from public, anon, authenticated;
