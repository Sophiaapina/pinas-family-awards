-- THE PIÑAS FAMILY AWARDS 2026
-- Ejecuta este archivo completo en Supabase > SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  family text not null,
  age_group text not null check (age_group in ('adult','child')),
  has_voted boolean not null default false,
  voted_at timestamptz,
  created_at timestamptz not null default now(),
  unique(name, family)
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text not null default '',
  group_type text not null check (group_type in ('adult','child','mixed')),
  sort_order integer not null default 0,
  active boolean not null default true
);

create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.participants(id),
  category_id uuid not null references public.categories(id),
  candidate_id uuid not null references public.participants(id),
  created_at timestamptz not null default now(),
  unique(participant_id, category_id),
  check (participant_id <> candidate_id)
);

create table if not exists public.family_award_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.participants enable row level security;
alter table public.categories enable row level security;
alter table public.votes enable row level security;
alter table public.family_award_admins enable row level security;

-- Permisos SQL base; las políticas RLS de abajo limitan qué filas puede ver/modificar cada rol.
grant select on public.participants, public.categories to anon, authenticated;
grant select on public.votes to authenticated;
grant select, insert, update, delete on public.participants, public.categories, public.family_award_admins to authenticated;

create or replace function public.is_family_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists(select 1 from public.family_award_admins where user_id = auth.uid());
$$;

drop policy if exists "Public can read participant directory" on public.participants;
create policy "Public can read participant directory" on public.participants
for select to anon, authenticated using (true);

drop policy if exists "Public can read active categories" on public.categories;
create policy "Public can read active categories" on public.categories
for select to anon, authenticated using (active = true);

drop policy if exists "Admins can read all votes" on public.votes;
create policy "Admins can read all votes" on public.votes
for select to authenticated using (public.is_family_admin());

drop policy if exists "Admins can manage participants" on public.participants;
create policy "Admins can manage participants" on public.participants
for all to authenticated using (public.is_family_admin()) with check (public.is_family_admin());

drop policy if exists "Admins can manage categories" on public.categories;
create policy "Admins can manage categories" on public.categories
for all to authenticated using (public.is_family_admin()) with check (public.is_family_admin());

drop policy if exists "Admins can manage admins" on public.family_award_admins;
create policy "Admins can manage admins" on public.family_award_admins
for all to authenticated using (public.is_family_admin()) with check (public.is_family_admin());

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
  if voter.has_voted then raise exception 'Este participante ya registró su voto.'; end if;

  if jsonb_typeof(p_selections) <> 'array' then
    raise exception 'La boleta no tiene un formato válido.';
  end if;

  select count(*) into active_count from public.categories where active = true;
  if jsonb_array_length(p_selections) <> active_count then
    raise exception 'Debes responder todas las categorías.';
  end if;

  for item in select * from jsonb_array_elements(p_selections)
  loop
    select * into cat from public.categories
      where id = (item->>'category_id')::uuid and active = true;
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
grant execute on function public.is_family_admin() to anon, authenticated;

-- Participantes: 30 en total, separados por familia.
insert into public.participants(name,family,age_group) values
('Isabella','Vega','adult'),
('Octavio','Vega','adult'),
('Barbara','Vega','adult'),
('Regina','Vega','adult'),
('Tía Espe','Vega','adult'),
('Tío Tavo','Vega','adult'),
('Sophia','Frías','adult'),
('Mario','Frías','adult'),
('Sebastián','Frías','adult'),
('Alika','Hach','child'),
('Aless','Hach','adult'),
('Kaarin','Piña 1','adult'),
('Mamá Tita','Piña 1','adult'),
('Abuelo','Piña 1','adult'),
('Santiago','Piña 1','adult'),
('Paulo','Piña 1','adult'),
('Chino','Piña 1','adult'),
('Julia','Piña 1','adult'),
('Tío Paulo','Piña 1','adult'),
('Linda','Piña 1','adult'),
('Andrea','Piña 1','child'),
('Gus','Ibarra','adult'),
('Diego','Ibarra','adult'),
('Tía Claudia','Ibarra','adult'),
('Tía Mon','Piña 2','adult'),
('Tío Mario','Piña 2','adult'),
('Adrián','Piña 2','child'),
('María Paula','Piña 2','child'),
('Isaac','Piña 2','child'),
('Tío Pedro','Piña 2','adult')
on conflict (name,family) do nothing;

-- Categorías iniciales editables desde el SQL Editor.
insert into public.categories(name,description,group_type,sort_order) values
('El alma de la fiesta','¿Quién pone el ambiente y termina animando a todos?','adult',1),
('El chismecito premium','¿Quién siempre se entera de todo?','adult',2),
('Drama Queen / King','¿Quién convierte cualquier situación en una novela?','adult',3),
('El estómago sin fondo','¿Quién siempre tiene hambre?','adult',4),
('El más impuntual','¿Quién nunca llega a la hora?','adult',5),
('El desaparecido del año','¿Quién nunca aparece cuando se le necesita?','adult',6),
('El experto en todo','¿Quién siempre tiene una explicación para todo?','adult',7),
('El personaje del año','¿Quién tuvo la personalidad más inolvidable?','adult',8),
('Mini terremoto','¿Quién nunca se queda quieto?','child',9),
('Mini influencer','¿Quién ama posar para las fotos?','child',10),
('El más travieso','¿Quién hace más travesuras?','child',11),
('Risa contagiosa','¿Quién tiene la risa más contagiosa?','child',12),
('Mini artista','¿Quién destaca cantando, bailando o dibujando?','child',13),
('El más preguntón','¿Quién siempre tiene mil preguntas?','child',14),
('La frase del año','¿Quién dijo la frase más memorable?','mixed',15),
('Momento más memorable','¿Quién protagonizó uno de los momentos del año?','mixed',16),
('La Piña de Oro','¿Quién merece el máximo reconocimiento familiar?','mixed',17),
('El/la más tecnológico/a','¿Quién siempre sabe cómo arreglar, configurar o usar cualquier aparato?','adult',18),
('El/la más fashion','¿Quién siempre tiene el mejor estilo y look?','mixed',19),
('El/la más dormilón/a','¿Quién podría quedarse dormido/a en cualquier lugar?','mixed',20),
('El/la más intenso/a en los juegos','¿Quién se toma la competencia más en serio?','mixed',21),
('El/la más fotogénico/a','¿Quién siempre sale increíble en las fotos?','mixed',22),
('El/la que siempre tiene un plan','¿Quién siempre organiza, resuelve o propone qué hacer?','adult',23),
('El/la más ingenioso/a','¿Quién tiene las ideas y ocurrencias más creativas?','child',24),
('El/la más servicial','¿Quién siempre está dispuesto/a a ayudar a los demás?','mixed',25)
on conflict (name) do nothing;

-- Después de crear tu usuario en Authentication > Users, copia su UUID y ejecuta:
-- insert into public.family_award_admins(user_id) values ('UUID-DE-TU-USUARIO');
