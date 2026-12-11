-- =====================================================================
-- Wasla Database Schema (PostgreSQL / Supabase)
-- Task: W1-T3-A | Backend & Database
-- Tables: profiles, ecosystem_directory, posts, conversations, messages
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1) profiles
-- Unified profile for every user (startup founder, investor, ...).
-- Linked 1:1 with Supabase Auth (auth.users). Rows are created
-- automatically by a trigger (task W1-T3-B).
-- ---------------------------------------------------------------------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  user_type text,              -- startup / investor / ...
  bio text,
  governorate text,            -- المحافظة
  city text,
  university text,             -- الجامعة
  faculty text,                -- الكلية
  phone text,
  startup_name text,
  startup_description text,
  startup_stage text,
  portfolio_url text,
  is_open_to_work boolean default false,
  created_at timestamptz default now()
);


-- ---------------------------------------------------------------------
-- 2) ecosystem_directory
-- Directory of important entities in the ecosystem
-- (incubators, funds, mentors, ...) that the "barista" can recommend.
-- ---------------------------------------------------------------------
create table ecosystem_directory (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text,                   -- incubator / fund / mentor ...
  description text,
  website text,
  created_at timestamptz default now()
);


-- ---------------------------------------------------------------------
-- 3) posts
-- Posts published by users. Has a category and a tags array
-- so posts can be classified and matched to the right people.
-- ---------------------------------------------------------------------
create table posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references profiles(id) on delete cascade,
  title text,
  content text,
  category text,
  tags text[] default '{}',
  image_url text,
  created_at timestamptz default now()
);


-- ---------------------------------------------------------------------
-- 4) conversations
-- A conversation between two users.
-- ---------------------------------------------------------------------
create table conversations (
  id uuid primary key default gen_random_uuid(),
  user_one uuid references profiles(id) on delete cascade,
  user_two uuid references profiles(id) on delete cascade,
  created_at timestamptz default now()
);


-- ---------------------------------------------------------------------
-- 5) messages
-- Messages inside a conversation.
-- ---------------------------------------------------------------------
create table messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references conversations(id) on delete cascade,
  sender_id uuid references profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz default now()
);
