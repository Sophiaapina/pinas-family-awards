-- Permite eliminar recuerdos familiares desde el panel sin iniciar sesión.
-- IMPORTANTE: como no se requiere proteger el administrador, cualquier visitante
-- que use la aplicación también podrá eliminar recuerdos familiares.
-- Ejecutar en Supabase > SQL Editor.

grant delete on public.family_memory_photos to anon, authenticated;

drop policy if exists "Admins can delete family memory records" on public.family_memory_photos;
drop policy if exists "Public can delete family memory records" on public.family_memory_photos;
create policy "Public can delete family memory records"
on public.family_memory_photos
for delete to anon, authenticated
using (true);

drop policy if exists "Admins can delete family memory files" on storage.objects;
drop policy if exists "Public can delete family memory files" on storage.objects;
create policy "Public can delete family memory files"
on storage.objects
for delete to anon, authenticated
using (bucket_id = 'family-memories');
