-- Fase 5 — Notificações ao cliente nas mudanças de status.
--
-- Cada mudança de status configurada na oficina gera avisos pendentes:
--   * WhatsApp: a equipe envia com 1 clique (link wa.me com a mensagem pronta);
--   * e-mail: enviado pelo servidor (Resend), quando configurado.
-- Uma nova mudança de status descarta os avisos ainda pendentes do status anterior,
-- para o cliente não receber mensagens desatualizadas.

alter table public.oficinas
  add column notificar_status public.status_atendimento[] not null
    default '{em_execucao,pronto,entregue}'::public.status_atendimento[],
  add column notificar_email boolean not null default false;

alter table public.oficinas
  add constraint oficinas_notificar_status_validos check (
    notificar_status <@ '{em_diagnostico,aguardando_pecas,em_execucao,controle_qualidade,pronto,entregue,cancelado}'::public.status_atendimento[]
  );

create type public.canal_notificacao as enum ('whatsapp', 'email');
create type public.situacao_notificacao as enum ('pendente', 'enviada', 'falhou', 'descartada');

create table public.notificacoes (
  id              uuid primary key default gen_random_uuid(),
  oficina_id      uuid not null references public.oficinas (id) on delete cascade,
  atendimento_id  uuid not null references public.atendimentos (id) on delete cascade,
  canal           public.canal_notificacao not null,
  status          public.status_atendimento not null,
  situacao        public.situacao_notificacao not null default 'pendente',
  tentativas      smallint not null default 0,
  reservada_em    timestamptz,
  erro            text check (erro is null or length(erro) <= 500),
  enviada_em      timestamptz,
  enviada_por     uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  check ((situacao = 'enviada') = (enviada_em is not null))
);
create index notificacoes_atendimento_idx on public.notificacoes (atendimento_id, created_at desc);
create index notificacoes_pendentes_idx on public.notificacoes (oficina_id, canal, created_at)
  where situacao = 'pendente';
-- No máximo um aviso pendente por atendimento e canal.
create unique index notificacoes_uma_pendente on public.notificacoes (atendimento_id, canal)
  where situacao = 'pendente';

alter table public.notificacoes enable row level security;
revoke all on public.notificacoes from anon, authenticated;
grant select on public.notificacoes to authenticated;
create policy notificacoes_select on public.notificacoes for select to authenticated
  using (oficina_id = public.oficina_atual());
-- Sem políticas de escrita: avisos só são criados pelo gatilho e alterados pelas funções abaixo.

-- Gera os avisos quando o status muda.
create or replace function public.gerar_notificacoes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_oficina public.oficinas%rowtype;
  v_cliente public.clientes%rowtype;
begin
  if new.status is not distinct from old.status then
    return null;
  end if;

  update public.notificacoes
     set situacao = 'descartada'
   where atendimento_id = new.id and situacao = 'pendente';

  select * into v_oficina from public.oficinas where id = new.oficina_id;
  if not (new.status = any (v_oficina.notificar_status)) then
    return null;
  end if;

  select * into v_cliente from public.clientes where id = new.cliente_id;
  if v_cliente.telefone is not null then
    insert into public.notificacoes (oficina_id, atendimento_id, canal, status)
    values (new.oficina_id, new.id, 'whatsapp', new.status);
  end if;
  if v_oficina.notificar_email and nullif(trim(coalesce(v_cliente.email, '')), '') is not null then
    insert into public.notificacoes (oficina_id, atendimento_id, canal, status)
    values (new.oficina_id, new.id, 'email', new.status);
  end if;
  return null;
end;
$$;
create trigger atendimentos_gerar_notificacoes after update of status on public.atendimentos
  for each row execute function public.gerar_notificacoes();

-- Registra o resultado de um aviso (enviado, descartado ou falhou).
-- WhatsApp é enviado pela equipe do balcão; e-mail é processado pelo servidor na sessão de quem
-- provocou a mudança (pode ser o mecânico).
create or replace function public.atualizar_notificacao(p_id uuid, p_situacao public.situacao_notificacao, p_erro text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.notificacoes%rowtype;
begin
  select * into v from public.notificacoes
   where id = p_id and oficina_id = public.oficina_atual()
   for update;
  if not found then
    raise exception 'Aviso não encontrado.' using errcode = 'P0002';
  end if;
  if v.situacao <> 'pendente' then
    raise exception 'Este aviso já foi %.', v.situacao using errcode = 'P0001';
  end if;
  if p_situacao = 'pendente' then
    raise exception 'Situação inválida.' using errcode = '22023';
  end if;
  if v.canal = 'whatsapp' and public.papel_atual() not in ('admin', 'atendente') then
    raise exception 'Apenas a equipe do balcão envia avisos pelo WhatsApp.' using errcode = '42501';
  end if;

  update public.notificacoes set
    situacao = p_situacao,
    enviada_em = case when p_situacao = 'enviada' then now() end,
    enviada_por = case when p_situacao = 'enviada' then auth.uid() end,
    erro = left(nullif(trim(coalesce(p_erro, '')), ''), 500),
    reservada_em = null
  where id = p_id;
end;
$$;

-- Reserva e-mails pendentes da oficina do usuário para envio (evita envio duplicado
-- entre requisições simultâneas). Reservas antigas (5 min) voltam para a fila;
-- depois de 3 tentativas o aviso é marcado como falho.
create or replace function public.reservar_emails(p_limite integer default 10)
returns table (
  id uuid, status public.status_atendimento, email text, cliente text, numero integer,
  veiculo text, placa text, oficina text, oficina_telefone text, token uuid,
  garantia_ate date, previsao_entrega timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_oficina uuid := public.oficina_atual();
begin
  if v_oficina is null then
    return;
  end if;

  update public.notificacoes n
     set situacao = 'falhou', erro = coalesce(n.erro, 'Não foi possível enviar após 3 tentativas.'), reservada_em = null
   where n.oficina_id = v_oficina and n.canal = 'email' and n.situacao = 'pendente'
     and n.tentativas >= 3 and n.reservada_em < now() - interval '5 minutes';

  return query
  with alvo as (
    select n.id from public.notificacoes n
     where n.oficina_id = v_oficina and n.canal = 'email' and n.situacao = 'pendente'
       and n.tentativas < 3
       and (n.reservada_em is null or n.reservada_em < now() - interval '5 minutes')
     order by n.created_at
     limit least(greatest(coalesce(p_limite, 10), 1), 50)
     for update skip locked
  ), reservadas as (
    update public.notificacoes n
       set reservada_em = now(), tentativas = n.tentativas + 1
      from alvo where n.id = alvo.id
    returning n.id, n.atendimento_id, n.status
  )
  select r.id, r.status, trim(c.email), c.nome, a.numero,
         trim(concat_ws(' ', v.marca, v.modelo)), v.placa, o.nome, o.telefone, a.token_publico,
         a.garantia_ate, a.previsao_entrega
    from reservadas r
    join public.atendimentos a on a.id = r.atendimento_id
    join public.clientes c on c.id = a.cliente_id
    join public.veiculos v on v.id = a.veiculo_id
    join public.oficinas o on o.id = a.oficina_id;
end;
$$;

revoke execute on function public.gerar_notificacoes() from public, anon, authenticated;
revoke execute on function public.atualizar_notificacao(uuid, public.situacao_notificacao, text) from public, anon;
revoke execute on function public.reservar_emails(integer) from public, anon;
grant execute on function public.atualizar_notificacao(uuid, public.situacao_notificacao, text) to authenticated;
grant execute on function public.reservar_emails(integer) to authenticated;
