-- Interface E: meta de faturamento do mês, explicação dos serviços para o cliente
-- e retornos em até 30 dias por mecânico nos indicadores.

alter table public.oficinas
  add column meta_faturamento_mensal numeric(12,2)
    check (meta_faturamento_mensal is null or (meta_faturamento_mensal > 0 and meta_faturamento_mensal <= 100000000));

-- Texto curto, em linguagem simples, mostrado ao cliente no orçamento ("O que é isso?").
alter table public.servicos_catalogo
  add column explicacao text check (explicacao is null or length(explicacao) between 1 and 500);

-- Página pública do orçamento (sem custos nem fornecedores).
create or replace function public.orcamento_publico(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'oficina', jsonb_build_object('nome', f.nome, 'telefone', f.telefone, 'endereco', f.endereco,
                                  'cnpj', f.cnpj, 'email', f.email),
    'atendimento', jsonb_build_object('numero', a.numero, 'relato_cliente', a.relato_cliente),
    'cliente', jsonb_build_object('nome', cl.nome),
    'veiculo', jsonb_build_object('placa', v.placa, 'marca', v.marca, 'modelo', v.modelo,
                                  'ano', v.ano, 'cor', v.cor),
    'orcamento', jsonb_build_object(
      'versao', o.versao, 'complementar', o.complementar, 'status', o.status,
      'validade', o.validade,
      'vencido', o.status = 'enviado' and o.validade < (now() at time zone 'America/Sao_Paulo')::date,
      'desconto', o.desconto, 'observacoes', o.observacoes,
      'total_servicos', o.total_servicos, 'total_pecas', o.total_pecas, 'total', o.total,
      'total_aprovado', o.total_aprovado, 'enviado_em', o.enviado_em,
      'respondido_em', o.respondido_em, 'resposta_nome', o.resposta_nome,
      'motivo_recusa', o.motivo_recusa),
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'tipo', i.tipo, 'descricao', i.descricao, 'quantidade', i.quantidade,
        'preco_unitario', i.preco_unitario, 'desconto', i.desconto, 'prioridade', i.prioridade,
        'prazo_dias', i.prazo_dias, 'aprovado', i.aprovado,
        'explicacao', (select s.explicacao from public.servicos_catalogo s where s.id = i.servico_id)) order by i.ordem)
      from public.orcamento_itens i where i.orcamento_id = o.id), '[]'::jsonb)
  )
  from public.orcamentos o
  join public.atendimentos a on a.id = o.atendimento_id
  join public.oficinas f on f.id = o.oficina_id
  join public.clientes cl on cl.id = a.cliente_id
  join public.veiculos v on v.id = a.veiculo_id
  where o.token_publico = p_token and o.status <> 'rascunho'
$$;
revoke execute on function public.orcamento_publico(uuid) from public;
grant execute on function public.orcamento_publico(uuid) to anon, authenticated;

-- Indicadores: retornos por mecânico.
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
  if public.papel_atual() is null or public.papel_atual() not in ('admin', 'atendente') then
    raise exception 'Apenas administradores e atendentes veem os indicadores.' using errcode = '42501';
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
