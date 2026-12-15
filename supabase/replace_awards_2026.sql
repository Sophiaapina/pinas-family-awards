-- THE PIÑAS FAMILY AWARDS 2026
-- Sustituye nombres y descripciones conservando los UUID de las 35 categorías.
-- No elimina votos, participantes ni fotografías.
-- Ejecutar en Supabase > SQL Editor.

do $$
declare
  current_count integer;
begin
  select count(*) into current_count
  from public.categories
  where active = true;

  if current_count <> 35 then
    raise exception 'Se esperaban 35 categorías activas y se encontraron %. No se hicieron cambios.', current_count;
  end if;
end $$;

with new_categories(sort_order, name, description, group_type) as (
  values
  (1, 'El Detector de Mentiras', 'Tiene un talento especial para descubrir cuando alguien está inventando una historia.', 'adult'),
  (2, 'La Última Palabra', 'Puede discutir cualquier tema, pero nunca se queda sin argumentos.', 'adult'),
  (3, 'El Efecto Dominó', 'Cuando llega, cambia por completo el ambiente de la reunión.', 'adult'),
  (4, 'La Caja de Pandora', 'Siempre tiene una historia inesperada que termina sorprendiendo a todos.', 'adult'),
  (5, 'El Modo Avión', 'Puede estar presente físicamente, pero mentalmente está en otro planeta.', 'adult'),
  (6, 'El Personaje Principal', 'De alguna manera, cualquier situación termina girando a su alrededor.', 'adult'),
  (7, 'La Voz de la Experiencia', 'Siempre tiene una lección de vida o un consejo que compartir.', 'adult'),
  (8, 'El Último en Dormirse', 'Siempre encuentra una razón para seguir despierto cuando todos ya se fueron.', 'adult'),
  (9, 'La Excusa Perfecta', 'Tiene una explicación convincente para absolutamente cualquier situación.', 'adult'),
  (10, 'El Plan de Último Minuto', 'Nunca planea demasiado, pero siempre termina haciendo algo.', 'adult'),
  (11, 'La Memoria Selectiva', 'Recuerda perfectamente lo que le conviene y olvida convenientemente lo demás.', 'adult'),
  (12, 'El Detector de Ofertas', 'No puede ver un descuento sin sentir que acaba de encontrar un tesoro.', 'adult'),
  (13, 'La Operación Silencio', 'Sabe guardar secretos y no se le escapa absolutamente nada.', 'adult'),
  (14, 'El Efecto Repetición', 'Cuenta la misma anécdota tantas veces que ya todos se la saben.', 'adult'),
  (15, 'El Embajador Familiar', 'Representa a la familia con orgullo dondequiera que va.', 'adult'),
  (16, 'La Conexión Perdida', 'Siempre cuesta trabajo localizarlo cuando realmente se necesita.', 'adult'),
  (17, 'El Club de Fans', 'Tiene admiradores dentro de la familia y todos quieren estar cerca.', 'adult'),
  (18, 'El Rompehielos', 'Consigue que hasta las personas más calladas terminen participando.', 'adult'),
  (19, 'La Invitación Extra', 'Siempre termina llevando a alguien más a los planes familiares.', 'adult'),
  (20, 'El Servicio al Cliente', 'Siempre está resolviendo las necesidades de los demás.', 'adult'),
  (21, 'El Plot Twist', 'Siempre termina haciendo algo que nadie se esperaba.', 'adult'),
  (22, 'La Anécdota Viviente', 'Le pasan tantas cosas que podría escribir un libro.', 'adult'),
  (23, 'El Récord Familiar', 'Tiene una habilidad, costumbre o logro que nadie más puede superar.', 'adult'),
  (24, 'El Detector de Problemas', 'Donde todo parecía tranquilo, encuentra algo que necesita investigar.', 'adult'),
  (25, 'El Show de Medio Tiempo', 'Siempre termina entreteniendo a todos, incluso sin proponérselo.', 'adult'),
  (26, 'La Risa Contagiosa', 'Tiene una risa que hace que todos terminen riéndose también.', 'child'),
  (27, 'Pequeño/a Explorador/a', 'Siempre quiere descubrir, conocer o probar algo nuevo.', 'child'),
  (28, 'El/la Más Ocurrente', 'Sus comentarios y ocurrencias siempre sorprenden a los grandes.', 'child'),
  (29, 'Pequeño Gran Artista', 'Tiene una imaginación y creatividad que merece su propio escenario.', 'child'),
  (30, 'Energía Inagotable', 'Parece tener pilas que nunca se terminan, incluso cuando todos ya están cansados.', 'child'),
  (31, 'El Corazón de la Familia', 'Hace que todos se sientan queridos, acompañados e incluidos.', 'mixed'),
  (32, 'El CEO de su Vida', 'Siempre tiene proyectos, planes y objetivos en marcha.', 'mixed'),
  (33, 'La Vida de Lujo', 'Sabe disfrutar de los placeres de la vida y darse sus gustos.', 'mixed'),
  (34, 'El Espíritu Competitivo', 'No sabe perder ni siquiera cuando se trata de un juego familiar.', 'mixed'),
  (35, 'La Revelación del Año', 'Es quien más sorprendió a la familia durante este año.', 'mixed')
)
update public.categories as c
set
  name = n.name,
  description = n.description,
  group_type = n.group_type,
  sort_order = n.sort_order,
  active = true
from new_categories as n
where c.sort_order = n.sort_order;

select sort_order, name, group_type
from public.categories
where active = true
order by sort_order;
