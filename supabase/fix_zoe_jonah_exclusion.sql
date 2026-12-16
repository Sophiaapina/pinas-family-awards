-- CORRECCIÓN: excluir Zoé y Jonah de todas las opciones de las encuestas.
-- Ejecuta este bloque en Supabase > SQL Editor.
-- No elimina participantes, votos ni premios; solo deshabilita su participación en la votación.

update public.participants
set can_vote = false
where lower(trim(replace(name, 'é', 'e'))) in ('zoe', 'jonah');

-- Verifica que ambos queden deshabilitados:
select id, name, family, can_vote
from public.participants
where lower(trim(replace(name, 'é', 'e'))) in ('zoe', 'jonah')
order by name;
