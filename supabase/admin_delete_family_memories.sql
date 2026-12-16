-- Permite que únicamente la sesión autenticada de administración elimine
-- recuerdos familiares de la galería y sus archivos del bucket.
-- Ejecutar una sola vez en Supabase > SQL Editor.

grant delete on public.family_memory_photos to authenticated;

drop policy if exists "Admins can delete family memory records" on public.family_memory_photos;
create policy "Admins can delete family memory records"
on public.family_memory_photos
for delete to authenticated
using (public.is_family_admin());

drop policy if exists "Admins can delete family memory files" on storage.objects;
create policy "Admins can delete family memory files"
on storage.objects
for delete to authenticated
using (
  bucket_id = 'family-memories'
  and public.is_family_admin()
);
