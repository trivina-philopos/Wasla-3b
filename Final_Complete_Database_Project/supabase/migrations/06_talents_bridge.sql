-- =====================================================================
-- Migration 06 | Task W3-T3-A  (Talents corner + Investors/Bridge directory)
--
-- The existing tables had no "specialty" or tag/skill fields, so the filters
-- required by the task need new columns:
--   profiles.specialty, profiles.skills           -> /api/talents
--   ecosystem_directory.specialty/governorate/tags -> /api/bridge
-- =====================================================================

-- 1) talents: specialty + skills on profiles
alter table public.profiles
  add column if not exists specialty text,
  add column if not exists skills text[] not null default '{}';

-- 2) bridge: filterable fields on the ecosystem directory
alter table public.ecosystem_directory
  add column if not exists specialty text,
  add column if not exists governorate text,
  add column if not exists tags text[] not null default '{}';

-- 3) indexes
create index if not exists profiles_open_to_work_idx
  on public.profiles (is_open_to_work) where is_open_to_work = true;
create index if not exists profiles_skills_gin_idx on public.profiles using gin (skills);
create index if not exists profiles_specialty_idx  on public.profiles (lower(specialty));
create index if not exists ecosystem_tags_gin_idx  on public.ecosystem_directory using gin (tags);
create index if not exists ecosystem_governorate_idx on public.ecosystem_directory (governorate);
create index if not exists ecosystem_specialty_idx on public.ecosystem_directory (lower(specialty));
create index if not exists ecosystem_type_idx on public.ecosystem_directory (type);

-- 4) RLS for ecosystem_directory: read-only for signed-in users.
--    (No insert/update/delete policy => nobody can change it through the API;
--     add rows from the Supabase dashboard.)
alter table public.ecosystem_directory enable row level security;

drop policy if exists "ecosystem_select_authenticated" on public.ecosystem_directory;
create policy "ecosystem_select_authenticated"
  on public.ecosystem_directory for select to authenticated using (true);
