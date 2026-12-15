-- THE PIÑAS FAMILY AWARDS 2026
-- Ejecuta este archivo en Supabase > SQL Editor para agregar las 8 categorías nuevas.
-- No modifica ni elimina votos o categorías existentes.

insert into public.categories(name,description,group_type,sort_order) values
('El/la más tecnológico/a','¿Quién siempre sabe cómo arreglar, configurar o usar cualquier aparato?','adult',18),
('El/la más fashion','¿Quién siempre tiene el mejor estilo y look?','mixed',19),
('El/la más dormilón/a','¿Quién podría quedarse dormido/a en cualquier lugar?','mixed',20),
('El/la más intenso/a en los juegos','¿Quién se toma la competencia más en serio?','mixed',21),
('El/la más fotogénico/a','¿Quién siempre sale increíble en las fotos?','mixed',22),
('El/la que siempre tiene un plan','¿Quién siempre organiza, resuelve o propone qué hacer?','adult',23),
('El/la más ingenioso/a','¿Quién tiene las ideas y ocurrencias más creativas?','child',24),
('El/la más servicial','¿Quién siempre está dispuesto/a a ayudar a los demás?','mixed',25)
on conflict (name) do nothing;
