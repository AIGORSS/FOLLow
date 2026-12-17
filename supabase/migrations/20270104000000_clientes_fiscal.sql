-- Dados do cliente para nota fiscal (tomador da NFS-e / destinatário da NF-e).
-- Endereço estruturado (PF e PJ) e campos fiscais da pessoa jurídica.
-- Todas as colunas são opcionais: clientes existentes não mudam.

create or replace function public.ibge_confere_uf(p_ibge text, p_uf text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_ibge is null or p_uf is null or left(p_ibge, 2) = case p_uf
    when 'RO' then '11' when 'AC' then '12' when 'AM' then '13' when 'RR' then '14' when 'PA' then '15'
    when 'AP' then '16' when 'TO' then '17' when 'MA' then '21' when 'PI' then '22' when 'CE' then '23'
    when 'RN' then '24' when 'PB' then '25' when 'PE' then '26' when 'AL' then '27' when 'SE' then '28'
    when 'BA' then '29' when 'MG' then '31' when 'ES' then '32' when 'RJ' then '33' when 'SP' then '35'
    when 'PR' then '41' when 'SC' then '42' when 'RS' then '43' when 'MS' then '50' when 'MT' then '51'
    when 'GO' then '52' when 'DF' then '53' end
$$;

alter table public.clientes
  add column nome_fantasia       text check (char_length(nome_fantasia) <= 120),
  add column indicador_ie        text check (indicador_ie in ('contribuinte', 'isento', 'nao_contribuinte')),
  add column inscricao_estadual  text check (inscricao_estadual ~ '^([0-9]{2,14}|ISENTO)$'),
  add column inscricao_municipal text check (inscricao_municipal ~ '^[0-9A-Za-z./-]{1,20}$'),
  add column email_nota          text check (char_length(email_nota) <= 254 and email_nota ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  add column logradouro          text check (char_length(logradouro) <= 150),
  add column numero              text check (char_length(numero) <= 20),
  add column complemento         text check (char_length(complemento) <= 60),
  add column bairro              text check (char_length(bairro) <= 60),
  add column municipio           text check (char_length(municipio) <= 60),
  add column uf                  text check (uf in ('RO','AC','AM','RR','PA','AP','TO','MA','PI','CE','RN','PB','PE','AL','SE','BA','MG','ES','RJ','SP','PR','SC','RS','MS','MT','GO','DF')),
  add column codigo_ibge         text check (codigo_ibge ~ '^[1-5][0-9]{6}$'),
  add constraint clientes_ibge_uf check (public.ibge_confere_uf(codigo_ibge, uf)),
  -- Contribuinte do ICMS precisa da inscrição estadual (numérica).
  add constraint clientes_ie_contribuinte check (
    indicador_ie is distinct from 'contribuinte' or (inscricao_estadual is not null and inscricao_estadual <> 'ISENTO')
  );

comment on column public.clientes.indicador_ie is
  'Indicador da IE do destinatário na NF-e: contribuinte (1), isento (2) ou não contribuinte (9).';
comment on column public.clientes.email_nota is
  'E-mail que recebe o XML/PDF das notas (financeiro do cliente PJ). Vazio usa o e-mail do cliente.';

-- Anonimização também apaga o endereço estruturado e os dados fiscais.
create or replace function public.anonimizar_cliente_interno(p_cliente uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('follow.anonimizar', 'on', true);
  update public.clientes
     set nome = 'Cliente anonimizado', documento = null, telefone = null, email = null,
         cep = null, endereco = null, observacoes = null, aceita_marketing = false,
         nome_fantasia = null, indicador_ie = null, inscricao_estadual = null, inscricao_municipal = null,
         email_nota = null, logradouro = null, numero = null, complemento = null, bairro = null,
         municipio = null, uf = null, codigo_ibge = null,
         anonimizado_em = now()
   where id = p_cliente;
  perform set_config('follow.anonimizar', '', true);
  update public.agendamentos set nome = 'Cliente anonimizado', telefone = null where cliente_id = p_cliente;
  update public.pesquisas_satisfacao p set comentario = null
    from public.atendimentos a where a.id = p.atendimento_id and a.cliente_id = p_cliente;
  -- Os links deixam de abrir (mostravam nome e telefone).
  perform public.trocar_links_atendimento(a.id) from public.atendimentos a where a.cliente_id = p_cliente;
end;
$$;
revoke execute on function public.anonimizar_cliente_interno(uuid) from public, anon, authenticated;
