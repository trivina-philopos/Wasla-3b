-- =========================================
-- Wasla Database Schema
-- =========================================

-- جدول البروفايلات: بطاقة كل مستخدم
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  user_type text,            -- startup / investor / ...
  bio text,
  startup_name text,
  startup_description text,
  startup_stage text,
  portfolio_url text,
  is_open_to_work boolean default false,
  created_at timestamptz default now()
);

-- جدول دليل المنظومة: جهات وناس مهمة
create table ecosystem_directory (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text,                 -- incubator / fund / mentor ...
  description text,
  website text,
  created_at timestamptz default now()
);

-- جدول البوستات: فيه التصنيف والتاجات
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

-- جدول المحادثات: بين شخصين
create table conversations (
  id uuid primary key default gen_random_uuid(),
  user_one uuid references profiles(id) on delete cascade,
  user_two uuid references profiles(id) on delete cascade,
  created_at timestamptz default now()
);

-- جدول الرسائل: جوه كل محادثة
create table messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references conversations(id) on delete cascade,
  sender_id uuid references profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz default now()
);
