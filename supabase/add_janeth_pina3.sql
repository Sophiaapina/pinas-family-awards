-- Agrega a Janeth como adulta habilitada para votar en Familia Piña 3.
-- También mueve a Tío Pedro de Piña 2 a Piña 3 para que queden juntos.
-- Ejecutar una sola vez en Supabase > SQL Editor.

begin;

update public.participants
set family = 'Piña 3',
    age_group = 'adult',
    can_vote = true
where name = 'Tío Pedro';

insert into public.participants (name, family, age_group, has_voted, can_vote)
values ('Janeth', 'Piña 3', 'adult', false, true)
on conflict (name, family) do update
set age_group = 'adult',
    can_vote = true;

commit;

-- Verifica que ambos estén registrados y habilitados para votar.
select name, family, age_group, can_vote, has_voted
from public.participants
where family = 'Piña 3'
order by name;
