-- Dados fiscais: base para emitir duas notas separadas por atendimento:
--   * NFS-e (serviços / mão de obra, ISS, municipal)
--   * NF-e  (peças / mercadorias, ICMS, estadual)
-- O certificado digital A1 fica no provedor fiscal, nunca no AutoSyn.

create table public.fiscal_oficinas (
  oficina_id           uuid primary key references public.oficinas (id) on delete cascade,
  -- Empresa
  razao_social         text check (razao_social is null or length(trim(razao_social)) between 2 and 150),
  inscricao_estadual   text check (inscricao_estadual is null or inscricao_estadual ~ '^([0-9]{2,14}|ISENTO)$'),
  inscricao_municipal  text check (inscricao_municipal is null or inscricao_municipal ~ '^[0-9A-Za-z./-]{1,20}$'),
  regime_tributario    text check (regime_tributario is null or regime_tributario in
                         ('mei', 'simples_nacional', 'simples_excesso', 'lucro_presumido', 'lucro_real')),
  cnae                 text check (cnae is null or cnae ~ '^[0-9]{7}$'),
  -- Endereço fiscal (estruturado, como as notas exigem)
  cep                  text check (cep is null or cep ~ '^[0-9]{8}$'),
  logradouro           text check (logradouro is null or length(logradouro) <= 120),
  numero               text check (numero is null or length(numero) <= 20),
  complemento          text check (complemento is null or length(complemento) <= 60),
  bairro               text check (bairro is null or length(bairro) <= 60),
  municipio            text check (municipio is null or length(municipio) <= 60),
  uf                   text check (uf is null or uf in ('AC','AL','AM','AP','BA','CE','DF','ES','GO','MA','MG','MS','MT',
                         'PA','PB','PE','PI','PR','RJ','RN','RO','RR','RS','SC','SE','SP','TO')),
  codigo_ibge          text check (codigo_ibge is null or codigo_ibge ~ '^[1-5][0-9]{6}$'),
  -- Padrões da nota de serviço (NFS-e)
  nfse_item_lc116      text check (nfse_item_lc116 is null or nfse_item_lc116 ~ '^[0-9]{2}\.[0-9]{2}$'),
  nfse_codigo_tributacao text check (nfse_codigo_tributacao is null or nfse_codigo_tributacao ~ '^[0-9]{6}$'),
  nfse_nbs             text check (nfse_nbs is null or nfse_nbs ~ '^[0-9]{9}$'),
  nfse_aliquota_iss    numeric(5,2) check (nfse_aliquota_iss is null or (nfse_aliquota_iss >= 0 and nfse_aliquota_iss <= 5)),
  nfse_iss_retido      boolean not null default false,
  -- Padrões da nota de peças (NF-e)
  nfe_cfop_interno     text check (nfe_cfop_interno is null or nfe_cfop_interno ~ '^5[0-9]{3}$'),
  nfe_cfop_externo     text check (nfe_cfop_externo is null or nfe_cfop_externo ~ '^6[0-9]{3}$'),
  nfe_cst_csosn        text check (nfe_cst_csosn is null or nfe_cst_csosn ~ '^[0-9]{2,3}$'),
  nfe_serie            integer not null default 1 check (nfe_serie between 0 and 999),
  nfe_proximo_numero   integer not null default 1 check (nfe_proximo_numero between 1 and 999999999),
  -- Homologação = notas de teste, sem valor fiscal
  ambiente             text not null default 'homologacao' check (ambiente in ('homologacao', 'producao')),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  -- O código IBGE começa pelo código da UF
  constraint fiscal_ibge_uf check (
    codigo_ibge is null or uf is null or left(codigo_ibge, 2) = case uf
      when 'RO' then '11' when 'AC' then '12' when 'AM' then '13' when 'RR' then '14' when 'PA' then '15'
      when 'AP' then '16' when 'TO' then '17' when 'MA' then '21' when 'PI' then '22' when 'CE' then '23'
      when 'RN' then '24' when 'PB' then '25' when 'PE' then '26' when 'AL' then '27' when 'SE' then '28'
      when 'BA' then '29' when 'MG' then '31' when 'ES' then '32' when 'RJ' then '33' when 'SP' then '35'
      when 'PR' then '41' when 'SC' then '42' when 'RS' then '43' when 'MS' then '50' when 'MT' then '51'
      when 'GO' then '52' when 'DF' then '53' end
  )
);

comment on table public.fiscal_oficinas is
  'Dados fiscais da oficina para NFS-e (serviços) e NF-e (peças). Certificado A1 fica no provedor fiscal.';

create trigger fiscal_oficinas_updated_at before update on public.fiscal_oficinas
  for each row execute function public.tocar_updated_at();
create trigger a_licenca_gravacao before insert or update or delete on public.fiscal_oficinas
  for each row execute function public.exigir_licenca_gravacao();

alter table public.fiscal_oficinas enable row level security;

-- Equipe lê (vai precisar para emitir); só o administrador grava.
create policy fiscal_oficinas_select on public.fiscal_oficinas for select to authenticated
  using (oficina_id = public.oficina_atual());
create policy fiscal_oficinas_insert on public.fiscal_oficinas for insert to authenticated
  with check (oficina_id = public.oficina_atual() and public.papel_atual() = 'admin');
create policy fiscal_oficinas_update on public.fiscal_oficinas for update to authenticated
  using (oficina_id = public.oficina_atual() and public.papel_atual() = 'admin')
  with check (oficina_id = public.oficina_atual());

grant select, insert, update on public.fiscal_oficinas to authenticated;

-- ---------------------------------------------------------------------------
-- Peças: classificação fiscal (opcional até a oficina começar a emitir NF-e)
-- ---------------------------------------------------------------------------
alter table public.pecas
  add column ncm       text check (ncm is null or ncm ~ '^[0-9]{8}$'),
  add column cest      text check (cest is null or cest ~ '^[0-9]{7}$'),
  add column origem    smallint check (origem is null or origem between 0 and 8),
  add column cfop      text check (cfop is null or cfop ~ '^[56][0-9]{3}$'),
  add column cst_csosn text check (cst_csosn is null or cst_csosn ~ '^[0-9]{2,3}$'),
  add column unidade   text check (unidade is null or unidade ~ '^[A-Z0-9]{1,6}$'),
  add column gtin      text check (gtin is null or gtin ~ '^([0-9]{8}|[0-9]{12,14})$');

comment on column public.pecas.ncm is 'NCM (8 dígitos). Obrigatório para a peça sair em NF-e.';
comment on column public.pecas.cfop is 'Em branco: usa o CFOP padrão da oficina.';
comment on column public.pecas.cst_csosn is 'Em branco: usa o CST/CSOSN padrão da oficina.';
comment on column public.pecas.unidade is 'Em branco: UN.';
