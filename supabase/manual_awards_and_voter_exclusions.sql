-- THE PINAS FAMILY AWARDS 2026
-- Zoé y Jonah quedan fuera de la votación. Se eliminan las dos categorías extra.
-- Habilita premios manuales desde el panel: nombre, ganador y foto.
-- Ejecutar una sola vez en Supabase > SQL Editor ANTES de usar la nueva versión.

begin;

alter table public.participants
  add column if not exists can_vote boolean not null default true;

update public.participants
set can_vote = false
where family = 'Extras' and name in ('Zoé', 'Jonah');

alter table public.categories
  add column if not exists is_manual boolean not null default false,
  add column if not exists manual_winner_id uuid references public.participants(id) on delete set null,
  add column if not exists manual_photo_url text;

-- Elimina las dos categorías extras y sus votos asociados, pero conserva a Zoé y Jonah
-- en el directorio para que puedan ser elegidos como ganadores manuales o nominados.
delete from public.votes
where category_id in (
  select id from public.categories
  where name in ('La Perfeccionista en Jefe', 'El Rey del After')
);

delete from public.categories
where name in ('La Perfeccionista en Jefe', 'El Rey del After');

-- Los premios manuales solo pueden ser creados/modificados desde el panel.
-- La app usa acceso público con enlace de administración, sin inicio de sesión.
grant select, insert, update, delete on public.categories to anon, authenticated;

drop policy if exists "Public can manage manual awards" on public.categories;
create policy "Public can manage manual awards"
on public.categories
for all to anon, authenticated
using (is_manual = true)
with check (is_manual = true);

-- Almacenamiento público de las fotos de premios manuales.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('manual-award-photos', 'manual-award-photos', true, 8388608,
        array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/avif'])
on conflict (id) do update
set public = true, file_size_limit = 8388608,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "Public can upload manual award photos" on storage.objects;
create policy "Public can upload manual award photos"
on storage.objects for insert to anon, authenticated
with check (bucket_id = 'manual-award-photos');

drop policy if exists "Public can delete manual award photos" on storage.objects;
create policy "Public can delete manual award photos"
on storage.objects for delete to anon, authenticated
using (bucket_id = 'manual-award-photos');

-- Impide que Zoé y Jonah registren votos incluso si alguien intenta llamar el RPC directamente.
-- Las categorías manuales nunca forman parte de la boleta.
create or replace function public.submit_family_ballot(
  p_participant_id uuid,
  p_selections jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  voter public.participants%rowtype;
  item jsonb;
  cat public.categories%rowtype;
  candidate public.participants%rowtype;
  submitted_count integer := 0;
  active_count integer := 0;
begin
  select * into voter from public.participants where id = p_participant_id for update;
  if not found then raise exception 'No encontramos ese participante.'; end if;
  if not voter.can_vote then raise exception 'Este participante no está habilitado para votar.'; end if;
  if voter.has_voted then raise exception 'Este participante ya registró su voto.'; end if;

  if jsonb_typeof(p_selections) <> 'array' then
    raise exception 'La boleta no tiene un formato válido.';
  end if;

  select count(*) into active_count
  from public.categories where active = true and is_manual = false;
  if jsonb_array_length(p_selections) <> active_count then
    raise exception 'Debes responder todas las categorías.';
  end if;

  for item in select * from jsonb_array_elements(p_selections)
  loop
    select * into cat from public.categories
    where id = (item->>'category_id')::uuid and active = true and is_manual = false;
    if not found then raise exception 'Categoría no válida.'; end if;

    select * into candidate from public.participants
    where id = (item->>'candidate_id')::uuid;
    if not found then raise exception 'Candidato no válido.'; end if;

    if candidate.id = voter.id then raise exception 'No puedes votarte a ti mismo.'; end if;
    if cat.group_type <> 'mixed' and candidate.age_group <> cat.group_type then
      raise exception 'El candidato no pertenece a este grupo.';
    end if;

    insert into public.votes(participant_id, category_id, candidate_id)
    values (voter.id, cat.id, candidate.id);
    submitted_count := submitted_count + 1;
  end loop;

  if submitted_count <> active_count then
    raise exception 'La boleta contiene categorías repetidas o incompletas.';
  end if;

  update public.participants set has_voted = true, voted_at = now()
  where id = voter.id;
end;
$$;

revoke all on function public.submit_family_ballot(uuid,jsonb) from public;
grant execute on function public.submit_family_ballot(uuid,jsonb) to anon, authenticated;

commit;

-- Verificación:
select name, family, can_vote
from public.participants
where family = 'Extras'
order by name;

select name, is_manual, active
from public.categories
where active = true
order by sort_order;
