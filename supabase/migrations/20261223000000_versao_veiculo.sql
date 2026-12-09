-- Versão do veículo pela tabela FIPE ("Onix HATCH LT 1.0 12V Flex 5p Mec."), separada do
-- modelo ("Onix"): o cadastro sugere marca → modelo (frota brasileira) → versão (FIPE).
alter table public.veiculos
  add column versao text check (versao is null or length(versao) <= 80);
