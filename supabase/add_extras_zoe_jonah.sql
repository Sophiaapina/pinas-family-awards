-- THE PIÑAS FAMILY AWARDS 2026
-- Migración aditiva: agrega a Zoé y Jonah y dos categorías adultas.
-- No borra ni modifica votos existentes, fotos, ni el estado has_voted.
-- Ejecutar una sola vez en Supabase > SQL Editor.

begin;

insert into public.participants (name, family, age_group)
values
  ('Zoé', 'Extras', 'adult'),
  ('Jonah', 'Extras', 'adult')
on conflict (name, family) do nothing;

insert into public.categories (name, description, group_type, sort_order, active)
values
  (
    'La Perfeccionista en Jefe',
    '¿Quién tiene todo planeado, quiere que salga perfecto y se estresa cuando algo se sale del plan?',
    'adult',
    36,
    true
  ),
  (
    'El Rey del After',
    '¿Quién siempre está listo para salir, arma plan cada fin de semana y nunca le dice que no a una buena fiesta?',
    'adult',
    37,
    true
  )
on conflict (name) do nothing;

commit;

-- Verificación: deben aparecer 32 participantes y 37 categorías activas.
select name, family, age_group, has_voted
from public.participants
where family = 'Extras'
order by name;

select sort_order, name, group_type, active
from public.categories
where sort_order in (36, 37)
order by sort_order;
