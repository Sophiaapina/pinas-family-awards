-- Fotos de participantes para The Piñas Family Awards 2026
-- Ejecuta este SQL una sola vez en Supabase > SQL Editor.

alter table public.participants
  add column if not exists photo_url text;

grant update(photo_url) on public.participants to anon;

drop policy if exists "Public can update participant photos" on public.participants;
create policy "Public can update participant photos"
on public.participants
for update to anon
using (true)
with check (true);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('participant-photos', 'participant-photos', true, 8388608, array['image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do update set
  public = true,
  file_size_limit = 8388608,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/heic'];

drop policy if exists "Public can read participant photos" on storage.objects;
create policy "Public can read participant photos"
on storage.objects for select to anon, authenticated
using (bucket_id = 'participant-photos');

drop policy if exists "Public can upload participant photos" on storage.objects;
create policy "Public can upload participant photos"
on storage.objects for insert to anon, authenticated
with check (bucket_id = 'participant-photos');

drop policy if exists "Public can replace participant photos" on storage.objects;
create policy "Public can replace participant photos"
on storage.objects for update to anon, authenticated
using (bucket_id = 'participant-photos')
with check (bucket_id = 'participant-photos');
