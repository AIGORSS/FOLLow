-- Check-list: vídeo curto da volta no carro (até 60 s), gravado no celular.
-- O vídeo fica no mesmo bucket privado das fotos e é registrado em checklist_fotos
-- com o vínculo "video:volta".

-- Bucket: aceita vídeo e sobe o limite por arquivo para 30 MB (as fotos continuam
-- sendo comprimidas no aparelho para algumas centenas de KB).
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'],
    file_size_limit = 31457280
where id = 'checklists';

-- Vínculo: inclui "video:<id>".
do $$
declare c text;
begin
  select conname into c from pg_constraint
  where conrelid = 'public.checklist_fotos'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%referencia%';
  if c is not null then
    execute format('alter table public.checklist_fotos drop constraint %I', c);
  end if;
end $$;
alter table public.checklist_fotos add constraint checklist_fotos_referencia_ok
  check (referencia is null or referencia ~ '^(slot|avaria|item|pertence|video):[a-z0-9_]{1,40}$');

-- No máximo um vídeo por check-list.
create unique index checklist_fotos_um_video on public.checklist_fotos (checklist_id)
  where referencia like 'video:%';
