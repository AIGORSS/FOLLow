-- Melhorias de interface: pedido de peça pelo mecânico.

-- ---------------------------------------------------------------------------
-- "Preciso de peça": qualquer pessoa da oficina (inclusive o mecânico) pede uma peça
-- para um atendimento em aberto. Vira uma tarefa do tipo peça (entra em "Peças a receber"
-- no painel do balcão) e um comentário interno na linha do tempo.
-- ---------------------------------------------------------------------------
create or replace function public.solicitar_peca(p_atendimento uuid, p_descricao text, p_quantidade numeric default 1)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_oficina uuid := public.oficina_atual();
  v_status public.status_atendimento;
  v_desc text := trim(coalesce(p_descricao, ''));
  v_qtd numeric := coalesce(p_quantidade, 1);
  v_id uuid;
begin
  if v_oficina is null then
    raise exception 'Sem permissão';
  end if;
  if length(v_desc) = 0 or length(v_desc) > 300 then
    raise exception 'Descreva a peça (até 300 caracteres)';
  end if;
  if v_qtd <= 0 or v_qtd > 9999 then
    raise exception 'Quantidade inválida';
  end if;
  select status into v_status from public.atendimentos
  where id = p_atendimento and oficina_id = v_oficina for update;
  if v_status is null then
    raise exception 'Atendimento não encontrado';
  end if;
  if v_status in ('entregue', 'cancelado') then
    raise exception 'Este atendimento já foi encerrado';
  end if;

  insert into public.os_tarefas (oficina_id, atendimento_id, tipo, descricao, quantidade, posicao)
  values (
    v_oficina, p_atendimento, 'peca', v_desc, v_qtd,
    coalesce((select max(posicao) + 1 from public.os_tarefas where atendimento_id = p_atendimento), 0)
  )
  returning id into v_id;

  insert into public.eventos_atendimento (oficina_id, atendimento_id, tipo, texto, publico)
  values (
    v_oficina, p_atendimento, 'comentario',
    'Pedido de peça: ' || v_desc || case when v_qtd <> 1 then ' (× ' || trim(to_char(v_qtd, 'FM9999990.##')) || ')' else '' end,
    false
  );
  return v_id;
end;
$$;
revoke execute on function public.solicitar_peca(uuid, text, numeric) from public, anon;
grant execute on function public.solicitar_peca(uuid, text, numeric) to authenticated;

-- ---------------------------------------------------------------------------
-- Identidade da oficina nas páginas do cliente: logo (imagem pequena, guardada como data URL)
-- e cor principal.
-- ---------------------------------------------------------------------------
alter table public.oficinas
  add column logo text check (
    logo is null or (length(logo) <= 300000 and logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$')
  ),
  add column cor_marca text check (cor_marca is null or cor_marca ~ '^#[0-9a-fA-F]{6}$');

-- Nome, logo, cor e WhatsApp da oficina a partir do link público (check-list/acompanhamento ou orçamento).
create or replace function public.identidade_publica(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('nome', o.nome, 'logo', o.logo, 'cor', o.cor_marca, 'telefone', o.telefone)
  from public.oficinas o
  where o.id = coalesce(
    (select a.oficina_id from public.atendimentos a where a.token_publico = p_token),
    (select r.oficina_id from public.orcamentos r where r.token_publico = p_token)
  )
$$;
revoke execute on function public.identidade_publica(uuid) from public;
grant execute on function public.identidade_publica(uuid) to anon, authenticated;
