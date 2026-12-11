-- Trigger: auto-create a profile for every new user
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture')
  );
  return new;

-- ============================================================
-- [ملف ناقص] الصورة بتقطع هنا عند السطر 14 (return new;).
-- باقي الـ function (بعد السطر ده) والأمر اللي بيربطها بـ auth.users
-- (create trigger) مش ظاهرين في المحادثة، فمش مكتوبين هنا.
-- انسخ الباقي من الـ query الأصلي في Supabase SQL Editor.
-- ============================================================
