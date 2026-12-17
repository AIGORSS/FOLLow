-- Permissões por pessoa da equipe (tela Equipe). O administrador sempre pode tudo e o
-- mecânico nunca vê estas áreas; para o atendente, cada uma é ligada ou desligada.
-- Os padrões mantêm o que o atendente já fazia, exceto excluir lançamentos, que passa
-- a depender de permissão. Toda exclusão de despesa ou pagamento fica registrada.

alter table public.perfis
  add column pode_ver_financeiro      boolean not null default true,
  add column pode_ver_indicadores     boolean not null default true,
  add column pode_editar_precos       boolean not null default true,
  add column pode_excluir_lancamentos boolean not null default false;

create or replace function public.tem_permissao(p_permissao text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case public.papel_atual()
    when 'admin' then true
    when 'atendente' then coalesce((
      select case p_permissao
               when 'financeiro'  then p.pode_ver_financeiro
               when 'indicadores' then p.pode_ver_indicadores
               when 'precos'      then p.pode_editar_precos
               when 'excluir'     then p.pode_excluir_lancamentos
               else false end
        from public.perfis p where p.id = auth.uid()), false)
    else false end
$$;
revoke execute on function public.tem_permissao(text) from public, anon;
grant execute on function public.tem_permissao(text) to authenticated;

-- Só o administrador muda permissões (o usuário edita o próprio perfil, mas não isso).
create or replace function public.proteger_permissoes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.eh_chamada_direta() and public.papel_atual() is distinct from 'admin'
     and (new.pode_ver_financeiro, new.pode_ver_indicadores, new.pode_editar_precos, new.pode_excluir_lancamentos)
         is distinct from
         (old.pode_ver_financeiro, old.pode_ver_indicadores, old.pode_editar_precos, old.pode_excluir_lancamentos) then
    raise exception 'Só o administrador pode alterar permissões';
  end if;
  return new;
end;
$$;
create trigger perfis_protege_permissoes before update on public.perfis
  for each row execute function public.proteger_permissoes();

-- ---------------------------------------------------------------------------
-- Financeiro: contas a pagar só para quem vê o financeiro
-- ---------------------------------------------------------------------------
drop policy despesas_editor on public.despesas;
create policy despesas_editor on public.despesas for all to authenticated
  using (oficina_id = public.oficina_atual() and public.tem_permissao('financeiro'))
  with check (oficina_id = public.oficina_atual() and public.tem_permissao('financeiro'));

-- ---------------------------------------------------------------------------
-- Excluir despesa ou pagamento: exige permissão e fica registrado
-- ---------------------------------------------------------------------------
create table public.lancamentos_excluidos (
  id            uuid primary key default gen_random_uuid(),
  oficina_id    uuid not null references public.oficinas (id) on delete cascade,
  tipo          text not null check (tipo in ('despesa', 'pagamento')),
  descricao     text not null,
  valor         numeric(12,2) not null,
  data_lancamento date,
  atendimento_id uuid,
  excluido_por  uuid references public.perfis (id) on delete set null,
  excluido_em   timestamptz not null default now()
);
create index lancamentos_excluidos_oficina_idx on public.lancamentos_excluidos (oficina_id, excluido_em desc);

alter table public.lancamentos_excluidos enable row level security;
revoke all on public.lancamentos_excluidos from anon, authenticated;
grant select on public.lancamentos_excluidos to authenticated;
create policy lancamentos_excluidos_admin on public.lancamentos_excluidos for select to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() = 'admin');

create or replace function public.exigir_permissao_exclusao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.eh_chamada_direta() and not public.tem_permissao('excluir') then
    raise exception 'Você não tem permissão para excluir lançamentos. Peça ao administrador.';
  end if;
  return old;
end;
$$;
-- O nome ordena depois de pagamentos_protege_entregue, que tem a mensagem mais específica.
create trigger pagamentos_protege_exclusao before delete on public.pagamentos
  for each row execute function public.exigir_permissao_exclusao();
create trigger despesas_protege_exclusao before delete on public.despesas
  for each row execute function public.exigir_permissao_exclusao();

create or replace function public.registrar_exclusao_lancamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Exclusão em cascata da oficina inteira não precisa de registro.
  if auth.uid() is null or not exists (select 1 from public.oficinas where id = old.oficina_id) then
    return null;
  end if;
  if tg_table_name = 'despesas' then
    insert into public.lancamentos_excluidos (oficina_id, tipo, descricao, valor, data_lancamento, excluido_por)
    values (old.oficina_id, 'despesa', old.descricao, old.valor, coalesce(old.pago_em, old.vencimento), auth.uid());
  else
    insert into public.lancamentos_excluidos (oficina_id, tipo, descricao, valor, data_lancamento, atendimento_id, excluido_por)
    select old.oficina_id, 'pagamento',
           'Pagamento' || coalesce(' da OS #' || a.numero::text, '') || ' (' || old.forma::text || ')',
           old.valor, (old.recebido_em at time zone 'America/Sao_Paulo')::date, old.atendimento_id, auth.uid()
      from (select 1) x left join public.atendimentos a on a.id = old.atendimento_id;
  end if;
  return null;
end;
$$;
revoke execute on function public.registrar_exclusao_lancamento() from public, anon, authenticated;
create trigger pagamentos_registra_exclusao after delete on public.pagamentos
  for each row execute function public.registrar_exclusao_lancamento();
create trigger despesas_registra_exclusao after delete on public.despesas
  for each row execute function public.registrar_exclusao_lancamento();

-- ---------------------------------------------------------------------------
-- Catálogo: mudar preço ou excluir item exige permissão (cadastrar continua livre)
-- ---------------------------------------------------------------------------
create or replace function public.exigir_permissao_precos()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_mudou boolean;
begin
  if not public.eh_chamada_direta() or public.tem_permissao('precos') then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE' then
    raise exception 'Você não tem permissão para excluir itens do catálogo. Peça ao administrador.';
  end if;
  if tg_table_name = 'pecas' then
    v_mudou := (new.custo, new.preco_venda) is distinct from (old.custo, old.preco_venda);
  else
    v_mudou := new.valor is distinct from old.valor;
  end if;
  if v_mudou then
    raise exception 'Você não tem permissão para alterar preços. Peça ao administrador.';
  end if;
  return new;
end;
$$;
create trigger pecas_protege_precos before update or delete on public.pecas
  for each row execute function public.exigir_permissao_precos();
create trigger servicos_catalogo_protege_precos before update or delete on public.servicos_catalogo
  for each row execute function public.exigir_permissao_precos();

-- ---------------------------------------------------------------------------
-- Indicadores: exige a permissão (mesma função, só muda a verificação de acesso)
-- ---------------------------------------------------------------------------
create or replace function public.indicadores(p_inicio date, p_fim date)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_de timestamptz;
  v_ate timestamptz;
  v_resultado jsonb;
begin
  if not public.tem_permissao('indicadores') then
    raise exception 'Você não tem permissão para ver os indicadores.' using errcode = '42501';
  end if;
  if p_inicio is null or p_fim is null or p_fim < p_inicio or p_fim - p_inicio > 366 then
    raise exception 'Período inválido (máximo de 1 ano).' using errcode = '22023';
  end if;
  v_de := p_inicio::timestamp at time zone 'America/Sao_Paulo';
  v_ate := (p_fim + 1)::timestamp at time zone 'America/Sao_Paulo';

  with
  pag as (
    select * from public.pagamentos where recebido_em >= v_de and recebido_em < v_ate
  ),
  entregues as (
    select a.*, (
      select coalesce(sum(o.total_aprovado), 0) from public.orcamentos o
       where o.atendimento_id = a.id and o.status in ('aprovado', 'aprovado_parcial')
    ) as valor
    from public.atendimentos a
    where a.status = 'entregue' and a.entregue_em >= v_de and a.entregue_em < v_ate
  ),
  respondidos as (
    select * from public.orcamentos
     where respondido_em >= v_de and respondido_em < v_ate
       and status in ('aprovado', 'aprovado_parcial', 'recusado')
  ),
  itens_aprovados as (
    select i.* from public.orcamento_itens i
      join respondidos o on o.id = i.orcamento_id
     where i.aprovado and o.status in ('aprovado', 'aprovado_parcial')
  ),
  apont as (
    select ap.mecanico_id,
           sum(extract(epoch from (least(coalesce(ap.fim, now()), v_ate) - greatest(ap.inicio, v_de)))) as segundos
      from public.os_apontamentos ap
     where ap.inicio < v_ate and coalesce(ap.fim, now()) > v_de
     group by ap.mecanico_id
  ),
  concl as (
    select t.concluida_por as mecanico_id, count(*) as tarefas
      from public.os_tarefas t
     where t.tipo = 'servico' and t.concluida_em >= v_de and t.concluida_em < v_ate
     group by t.concluida_por
  ),
  -- Carros entregues no período por mecânico e quantos voltaram à oficina em até 30 dias (possível retrabalho).
  retornos as (
    select e.mecanico_id, count(*) as entregues,
           count(*) filter (where exists (
             select 1 from public.atendimentos b
              where b.veiculo_id = e.veiculo_id and b.id <> e.id and b.status <> 'cancelado'
                and b.created_at > e.entregue_em and b.created_at <= e.entregue_em + interval '30 days'
           )) as voltaram
      from entregues e
     where e.mecanico_id is not null
     group by e.mecanico_id
  )
  select jsonb_build_object(
    'faturamento', (select coalesce(sum(valor), 0) from pag),
    'recebimentos', (select count(*) from pag),
    'por_forma', coalesce((
      select jsonb_agg(jsonb_build_object('forma', forma, 'valor', total, 'quantidade', qtd) order by total desc)
        from (select forma, sum(valor) as total, count(*) as qtd from pag group by forma) f
    ), '[]'::jsonb),
    'por_dia', coalesce((
      select jsonb_agg(jsonb_build_object('dia', dia, 'valor', total) order by dia)
        from (select (recebido_em at time zone 'America/Sao_Paulo')::date as dia, sum(valor) as total from pag group by 1) d
    ), '[]'::jsonb),
    'abertos', (select count(*) from public.atendimentos where created_at >= v_de and created_at < v_ate),
    'entregues', (select count(*) from entregues),
    'ticket_medio', (select round(avg(valor), 2) from entregues where valor > 0),
    'permanencia_horas', (select round((avg(extract(epoch from (entregue_em - created_at))) / 3600)::numeric, 1) from entregues),
    'com_previsao', (select count(*) from entregues where previsao_entrega is not null),
    'no_prazo', (select count(*) from entregues where previsao_entrega is not null and entregue_em <= previsao_entrega),
    'orcamentos_respondidos', (select count(*) from respondidos),
    'orcamentos_aprovados', (select count(*) from respondidos where status in ('aprovado', 'aprovado_parcial')),
    'valor_orcado', (select coalesce(sum(total), 0) from respondidos),
    'valor_aprovado', (select coalesce(sum(total_aprovado), 0) from respondidos where status in ('aprovado', 'aprovado_parcial')),
    'margem_pecas', (
      select coalesce(sum(round(quantidade * preco_unitario - desconto - quantidade * custo_unitario, 2)), 0)
        from itens_aprovados where tipo = 'peca' and custo_unitario is not null
    ),
    'top_servicos', coalesce((
      select jsonb_agg(jsonb_build_object('descricao', descricao, 'quantidade', qtd, 'valor', total) order by total desc, qtd desc)
        from (
          select min(trim(descricao)) as descricao, count(*) as qtd,
                 sum(round(quantidade * preco_unitario - desconto, 2)) as total
            from itens_aprovados where tipo = 'servico'
           group by lower(trim(descricao))
           order by total desc, qtd desc
           limit 8
        ) s
    ), '[]'::jsonb),
    'mecanicos', coalesce((
      select jsonb_agg(jsonb_build_object('nome', p.nome, 'horas', round(coalesce(a.segundos, 0) / 3600.0, 1), 'tarefas', coalesce(c.tarefas, 0),
                                          'entregues', coalesce(r.entregues, 0), 'voltaram', coalesce(r.voltaram, 0))
                       order by coalesce(a.segundos, 0) desc, p.nome)
        from public.perfis p
        left join apont a on a.mecanico_id = p.id
        left join concl c on c.mecanico_id = p.id
        left join retornos r on r.mecanico_id = p.id
       where coalesce(a.segundos, 0) > 0 or coalesce(c.tarefas, 0) > 0 or coalesce(r.entregues, 0) > 0
    ), '[]'::jsonb)
  ) into v_resultado;

  return v_resultado;
end;
$$;

revoke execute on function public.indicadores(date, date) from public, anon;
grant execute on function public.indicadores(date, date) to authenticated;
