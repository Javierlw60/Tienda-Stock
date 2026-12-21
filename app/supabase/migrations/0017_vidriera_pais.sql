-- País ISO del WhatsApp comercial. No reescribe los números ya guardados.

alter table public.vidrieras
  add column if not exists whatsapp_pais text;

alter table public.vidrieras
  drop constraint if exists vidrieras_whatsapp_pais_ok;

alter table public.vidrieras
  add constraint vidrieras_whatsapp_pais_ok
  check (whatsapp_pais is null or whatsapp_pais ~ '^[A-Z]{2}$');

insert into supabase_migrations.schema_migrations (version, name)
values ('0017', 'vidriera_pais')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
