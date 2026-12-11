-- =====================================================================
-- Migration 05 | Task W2-T3-A / W2-T3-B support
-- Adds: comments, likes, indexes, and RLS for profiles/posts/comments/likes.
--
-- NOT covered here (still open): RLS for conversations, messages and
-- ecosystem_directory. Do NOT enable RLS on them without policies,
-- or they become unreadable through the API.
-- =====================================================================

-- 1) comments ----------------------------------------------------------
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 2000),
  created_at timestamptz not null default now()
);

-- 2) likes (one like per user per post) --------------------------------
create table if not exists public.likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- 3) indexes -----------------------------------------------------------
create index if not exists posts_created_at_idx on public.posts (created_at desc);
create index if not exists posts_category_idx   on public.posts (category);
create index if not exists posts_tags_gin_idx   on public.posts using gin (tags);
create index if not exists posts_author_idx     on public.posts (author_id);
create index if not exists comments_post_idx    on public.comments (post_id, created_at);
create index if not exists likes_user_idx       on public.likes (user_id);
create index if not exists profiles_governorate_idx on public.profiles (governorate);

-- 4) RLS ---------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.posts    enable row level security;
alter table public.comments enable row level security;
alter table public.likes    enable row level security;

-- profiles: any signed-in user can read; only the owner can update.
-- (Rows are inserted by the handle_new_user trigger, which bypasses RLS.)
drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select to authenticated using (true);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- posts
drop policy if exists "posts_select_authenticated" on public.posts;
create policy "posts_select_authenticated"
  on public.posts for select to authenticated using (true);

drop policy if exists "posts_insert_own" on public.posts;
create policy "posts_insert_own"
  on public.posts for insert to authenticated with check (author_id = auth.uid());

drop policy if exists "posts_update_own" on public.posts;
create policy "posts_update_own"
  on public.posts for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());

drop policy if exists "posts_delete_own" on public.posts;
create policy "posts_delete_own"
  on public.posts for delete to authenticated using (author_id = auth.uid());

-- comments
drop policy if exists "comments_select_authenticated" on public.comments;
create policy "comments_select_authenticated"
  on public.comments for select to authenticated using (true);

drop policy if exists "comments_insert_own" on public.comments;
create policy "comments_insert_own"
  on public.comments for insert to authenticated with check (author_id = auth.uid());

drop policy if exists "comments_delete_own" on public.comments;
create policy "comments_delete_own"
  on public.comments for delete to authenticated using (author_id = auth.uid());

-- likes
drop policy if exists "likes_select_authenticated" on public.likes;
create policy "likes_select_authenticated"
  on public.likes for select to authenticated using (true);

drop policy if exists "likes_insert_own" on public.likes;
create policy "likes_insert_own"
  on public.likes for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "likes_delete_own" on public.likes;
create policy "likes_delete_own"
  on public.likes for delete to authenticated using (user_id = auth.uid());
