-- Cartão do veículo: motorização e combustível no cadastro, e uma foto de
-- referência por modelo (Wikipédia/Wikimedia Commons, com crédito do autor).
--
-- A foto do modelo é compartilhada entre as oficinas (é pública e livre) e fica guardada
-- pela chave "marca modelo" normalizada (ex.: "honda civic"). O navegador de quem usa o app
-- busca a imagem na Wikipédia (o servidor costuma ser bloqueado por limite de acesso) e o
-- banco só aceita endereços do Wikimedia.

alter table public.veiculos
  add column motorizacao  text check (motorizacao is null or length(motorizacao) <= 40),
  add column combustivel  text check (combustivel is null or length(combustivel) <= 20);

create table public.modelos_veiculo (
  chave            text primary key check (chave ~ '^[a-z0-9 -]{2,80}$'),
  marca            text not null check (length(marca) between 1 and 60),
  modelo           text not null check (length(modelo) between 1 and 60),
  imagem_url       text check (imagem_url is null or (imagem_url ~ '^https://upload\.wikimedia\.org/' and length(imagem_url) <= 600)),
  imagem_pagina    text check (imagem_pagina is null or (imagem_pagina ~ '^https://commons\.wikimedia\.org/' and length(imagem_pagina) <= 600)),
  imagem_credito   text check (imagem_credito is null or length(imagem_credito) <= 200),
  imagem_licenca   text check (imagem_licenca is null or length(imagem_licenca) <= 60),
  artigo           text check (artigo is null or length(artigo) <= 200),
  buscado_em       timestamptz not null default now(),
  buscado_por      uuid references auth.users (id) on delete set null,
  check ((imagem_url is null) = (imagem_pagina is null))
);

alter table public.modelos_veiculo enable row level security;
create policy modelos_veiculo_select on public.modelos_veiculo for select to authenticated using (true);
revoke all on public.modelos_veiculo from anon, authenticated;
grant select on public.modelos_veiculo to authenticated;

-- Registra a foto do modelo (ou que não há foto livre). Não troca uma foto já escolhida,
-- exceto quando o administrador pede para substituir. "Sem foto" pode ser buscado de novo
-- depois de 30 dias.
create or replace function public.salvar_foto_modelo(
  p_chave text, p_marca text, p_modelo text,
  p_imagem_url text default null, p_pagina text default null, p_credito text default null,
  p_licenca text default null, p_artigo text default null, p_substituir boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.modelos_veiculo;
begin
  if public.papel_atual() not in ('admin', 'atendente') then
    raise exception 'Sem permissão';
  end if;
  if p_substituir and public.papel_atual() <> 'admin' then
    raise exception 'Só o administrador troca a foto do modelo';
  end if;
  if (p_imagem_url is null) <> (p_pagina is null) then
    raise exception 'Foto inválida';
  end if;

  select * into m from public.modelos_veiculo where chave = p_chave for update;
  if found then
    if m.imagem_url is not null and not p_substituir then
      return;
    end if;
    if m.imagem_url is null and p_imagem_url is null and m.buscado_em > now() - interval '30 days' then
      return;
    end if;
    update public.modelos_veiculo set
      imagem_url = p_imagem_url, imagem_pagina = p_pagina,
      imagem_credito = left(nullif(trim(p_credito), ''), 200), imagem_licenca = left(nullif(trim(p_licenca), ''), 60),
      artigo = left(nullif(trim(p_artigo), ''), 200), buscado_em = now(), buscado_por = auth.uid()
    where chave = p_chave;
  else
    insert into public.modelos_veiculo (chave, marca, modelo, imagem_url, imagem_pagina, imagem_credito, imagem_licenca, artigo, buscado_por)
    values (p_chave, left(trim(p_marca), 60), left(trim(p_modelo), 60), p_imagem_url, p_pagina,
            left(nullif(trim(p_credito), ''), 200), left(nullif(trim(p_licenca), ''), 60),
            left(nullif(trim(p_artigo), ''), 200), auth.uid());
  end if;
end;
$$;
revoke execute on function public.salvar_foto_modelo(text, text, text, text, text, text, text, text, boolean) from public, anon;
grant execute on function public.salvar_foto_modelo(text, text, text, text, text, text, text, text, boolean) to authenticated;
