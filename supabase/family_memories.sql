-- Fotos personales y recuerdos familiares de The Piñas Family Awards 2026
-- Ejecuta una sola vez en Supabase > SQL Editor.
-- selfie_photo_url se muestra junto al nombre en la boleta.
-- favorite_family_photo_url guarda la ruta de una foto familiar en un bucket privado.

alter table public.participants
  add column if not exists selfie_photo_url text,
  add column if not exists favorite_family_photo_url text;

grant update(selfie_photo_url, favorite_family_photo_url) on public.participants to anon;

drop policy if exists "Public can update participant photos" on public.participants;
create policy "Public can update participant photos"
on public.participants for update to anon
using (true) with check (true);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('family-memories', 'family-memories', false, 8388608, array['image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do update set
  public = false,
  file_size_limit = 8388608,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/heic'];

drop policy if exists "Family can upload memory photos" on storage.objects;
create policy "Family can upload memory photos"
on storage.objects for insert to anon, authenticated
with check (bucket_id = 'family-memories');

drop policy if exists "Family can replace memory photos" on storage.objects;
create policy "Family can replace memory photos"
on storage.objects for update to anon, authenticated
using (bucket_id = 'family-memories')
with check (bucket_id = 'family-memories');

drop policy if exists "Family memories can be signed for ceremony" on storage.objects;
create policy "Family memories can be signed for ceremony"
on storage.objects for select to anon, authenticated
using (bucket_id = 'family-memories');


-- Galería con múltiples recuerdos por participante.
create table if not exists public.family_memory_photos (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.participants(id) on delete cascade,
  storage_path text not null unique,
  created_at timestamptz not null default now()
);

alter table public.family_memory_photos enable row level security;
grant select, insert on public.family_memory_photos to anon, authenticated;

drop policy if exists "Family memories gallery can be viewed" on public.family_memory_photos;
create policy "Family memories gallery can be viewed"
on public.family_memory_photos for select to anon, authenticated
using (true);

drop policy if exists "Family can register memory photos" on public.family_memory_photos;
create policy "Family can register memory photos"
on public.family_memory_photos for insert to anon, authenticated
with check (true);

-- Conserva en la galería las fotos familiares que ya se habían subido antes.
insert into public.family_memory_photos (participant_id, storage_path)
select id, favorite_family_photo_url
from public.participants
where favorite_family_photo_url is not null
on conflict (storage_path) do nothing;
