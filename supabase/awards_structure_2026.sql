-- THE PIÑAS FAMILY AWARDS 2026
-- 25 premios de adultos + 5 de niños + 5 categorías especiales.
-- No borra participantes ni votos existentes. Ejecuta en Supabase SQL Editor.

update public.categories set name='El más querido',description='¿Quién es de las personas más queridas por toda la familia?',group_type='mixed',sort_order=31,active=true where name='El más preguntón';
update public.categories set name='La mejor Piña',description='¿Quién representa mejor el espíritu y la personalidad de esta familia?',group_type='mixed',sort_order=35,active=true where name='El/la más ingenioso/a';
update public.categories set group_type='mixed',sort_order=32,active=true where name='La frase del año';
update public.categories set group_type='mixed',sort_order=33,active=true where name='Momento más memorable';
update public.categories set group_type='mixed',sort_order=34,active=true where name='La Piña de Oro';

with adult_order(name,new_order) as (values
('El alma de la fiesta',1),('El chismecito premium',2),('Drama Queen / King',3),('El estómago sin fondo',4),('El más impuntual',5),
('El desaparecido del año',6),('El experto en todo',7),('El personaje del año',8),('El/la más tecnológico/a',9),('El/la más fashion',10),
('El/la más dormilón/a',11),('El/la más intenso/a en los juegos',12),('El/la más fotogénico/a',13),('El/la que siempre tiene un plan',14),('El/la más servicial',15)
)
update public.categories c set group_type='adult',sort_order=adult_order.new_order,active=true from adult_order where c.name=adult_order.name;

insert into public.categories(name,description,group_type,sort_order,active) values
('El/la más organizado/a','¿Quién siempre tiene todo bajo control?','adult',16,true),
('El/la más aventurero/a','¿Quién siempre se apunta a una nueva experiencia?','adult',17,true),
('El/la mejor anfitrión/a','¿Quién hace que todos se sientan en casa?','adult',18,true),
('El/la más trabajador/a','¿Quién siempre está dando lo mejor de sí?','adult',19,true),
('El/la más generoso/a','¿Quién siempre comparte y da sin esperar nada?','adult',20,true),
('El/la más creativo/a','¿Quién siempre tiene ideas originales?','adult',21,true),
('El/la más competitivo/a','¿Quién nunca quiere perder?','adult',22,true),
('El/la más sabio/a','¿A quién buscan cuando necesitan un buen consejo?','adult',23,true),
('El/la más protector/a','¿Quién siempre cuida a los demás?','adult',24,true),
('El/la mejor cocinero/a','¿Quién prepara o recomienda la mejor comida?','adult',25,true)
on conflict(name) do update set description=excluded.description,group_type=excluded.group_type,sort_order=excluded.sort_order,active=true;

with child_order(name,new_order) as (values
('Mini terremoto',26),('Mini influencer',27),('El más travieso',28),('Risa contagiosa',29),('Mini artista',30)
)
update public.categories c set group_type='child',sort_order=child_order.new_order,active=true from child_order where c.name=child_order.name;

select count(*) filter(where group_type='adult' and sort_order between 1 and 25) as premios_adultos,
count(*) filter(where group_type='child' and sort_order between 26 and 30) as premios_ninos,
count(*) filter(where group_type='mixed' and sort_order between 31 and 35) as premios_especiales,
count(*) as total_categorias from public.categories where active=true;
