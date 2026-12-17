-- Limite de consultas externas no cartão do veículo.
--
-- 1) Foto do modelo (Wikipédia): quando a Wikipédia recusa a consulta (limite de acesso,
--    fora do ar), o app anota e só tenta de novo depois de 3 dias, em vez de tentar a cada
--    sessão de cada usuário.
-- 2) Catálogo FIPE (marcas, modelos e anos): cada lista fica guardada no banco por 30 dias,
--    compartilhada entre as oficinas. Se a FIPE recusar, o app usa a última lista guardada.

-- ---------------------------------------------------------------------------
-- 1) Foto do modelo: adiar nova tentativa depois de uma falha.
alter table public.modelos_veiculo add column tentar_de_novo_em timestamptz;

create or replace function public.adiar_foto_modelo(p_chave text, p_marca text, p_modelo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.papel_atual() not in ('admin', 'atendente') then
    raise exception 'Sem permissão';
  end if;
  insert into public.modelos_veiculo (chave, marca, modelo, buscado_em, buscado_por, tentar_de_novo_em)
  values (p_chave, left(trim(p_marca), 60), left(trim(p_modelo), 60),
          now() - interval '30 days', auth.uid(), now() + interval '3 days')
  on conflict (chave) do update
    set tentar_de_novo_em = now() + interval '3 days'
    where public.modelos_veiculo.imagem_url is null;
end;
$$;
revoke execute on function public.adiar_foto_modelo(text, text, text) from public, anon;
grant execute on function public.adiar_foto_modelo(text, text, text) to authenticated;

-- Quando a busca dá certo (com ou sem foto livre), a anotação de falha deixa de valer.
create or replace function public.modelos_veiculo_limpa_adiamento()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.buscado_em is distinct from old.buscado_em or new.imagem_url is distinct from old.imagem_url then
    new.tentar_de_novo_em := null;
  end if;
  return new;
end;
$$;
create trigger modelos_veiculo_limpa_adiamento before update on public.modelos_veiculo
  for each row execute function public.modelos_veiculo_limpa_adiamento();

-- ---------------------------------------------------------------------------
-- 2) Catálogo FIPE guardado.
create table public.fipe_catalogo (
  -- "" (marcas), "<marca>" (modelos) ou "<marca>/<modelo>" (anos), só com os códigos da FIPE.
  caminho        text primary key check (caminho ~ '^(\d{1,6}(/\d{1,6})?)?$'),
  itens          jsonb not null check (jsonb_typeof(itens) = 'array' and jsonb_array_length(itens) <= 3000),
  atualizado_em  timestamptz not null default now()
);

alter table public.fipe_catalogo enable row level security;
create policy fipe_catalogo_select on public.fipe_catalogo for select to authenticated using (true);
revoke all on public.fipe_catalogo from anon, authenticated;
grant select on public.fipe_catalogo to authenticated;

-- Grava a lista que o servidor acabou de receber da FIPE. Só guarda itens no formato
-- { code, name } com textos curtos.
create or replace function public.guardar_fipe(p_caminho text, p_itens jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.oficina_atual() is null then
    raise exception 'Sem permissão';
  end if;
  if jsonb_typeof(p_itens) <> 'array' or exists (
    select 1 from jsonb_array_elements(p_itens) i
     where jsonb_typeof(i) <> 'object'
        or jsonb_typeof(i -> 'code') <> 'string' or length(i ->> 'code') > 20
        or jsonb_typeof(i -> 'name') <> 'string' or length(i ->> 'name') > 120
  ) then
    raise exception 'Lista inválida';
  end if;
  insert into public.fipe_catalogo (caminho, itens)
  values (p_caminho, (select coalesce(jsonb_agg(jsonb_build_object('code', i ->> 'code', 'name', i ->> 'name')), '[]'::jsonb)
                        from jsonb_array_elements(p_itens) i))
  on conflict (caminho) do update set itens = excluded.itens, atualizado_em = now();
end;
$$;
revoke execute on function public.guardar_fipe(text, jsonb) from public, anon;
grant execute on function public.guardar_fipe(text, jsonb) to authenticated;
