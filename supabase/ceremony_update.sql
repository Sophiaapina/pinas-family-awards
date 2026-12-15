-- Actualización: resultados agregados y video para la ceremonia
-- Ejecuta este archivo en Supabase > SQL Editor.

create or replace function public.get_family_award_results()
returns table(category_id uuid, candidate_id uuid, total bigint)
language sql
stable
security definer
set search_path = public
as $$
  select v.category_id, v.candidate_id, count(*)::bigint
  from public.votes v
  group by v.category_id, v.candidate_id;
$$;

grant execute on function public.get_family_award_results() to anon, authenticated;

create table if not exists public.family_awards_ceremony (
  id integer primary key check (id = 1),
  video_url text not null default '',
  published boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.family_awards_ceremony enable row level security;
grant select, insert, update on public.family_awards_ceremony to anon, authenticated;

drop policy if exists "Public can read ceremony video settings" on public.family_awards_ceremony;
create policy "Public can read ceremony video settings" on public.family_awards_ceremony
for select to anon, authenticated using (true);

drop policy if exists "Public can save ceremony video settings" on public.family_awards_ceremony;
create policy "Public can save ceremony video settings" on public.family_awards_ceremony
for insert to anon, authenticated with check (true);

drop policy if exists "Public can update ceremony video settings" on public.family_awards_ceremony;
create policy "Public can update ceremony video settings" on public.family_awards_ceremony
for update to anon, authenticated using (true) with check (true);

insert into public.family_awards_ceremony(id, video_url, published)
values (1, '', false)
on conflict (id) do nothing;
