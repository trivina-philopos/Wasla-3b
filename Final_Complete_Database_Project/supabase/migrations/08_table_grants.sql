-- =====================================================================
-- Migration 08 | Table permissions for signed-in users (fix for 42501)
-- Some Supabase projects do not give the `authenticated` role access to
-- tables created through the SQL Editor, so the API answered
-- "42501 permission denied for table ...". These grants only open the door;
-- Row Level Security (migrations 05, 06, 07) still decides which ROWS each
-- user may see or change. Run after 07. Safe to re-run.
-- =====================================================================
grant usage on schema public to authenticated;

grant select, update                   on public.profiles            to authenticated;
grant select, insert, update, delete   on public.posts               to authenticated;
grant select, insert, delete           on public.comments            to authenticated;
grant select, insert, delete           on public.likes               to authenticated;
grant select                           on public.ecosystem_directory to authenticated;
grant select, insert                   on public.conversations       to authenticated;
grant select, insert                   on public.messages            to authenticated;
