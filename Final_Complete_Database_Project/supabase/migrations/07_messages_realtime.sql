-- =====================================================================
-- Migration 07 | Task W3-T3-B  (Real-time messaging)
-- Adds: constraints, read_at, indexes, RLS for conversations + messages,
--       helper functions (mark read / unread counts / conversation list),
--       and enables Supabase Realtime on public.messages.
--
-- Run AFTER 01..06. Safe to re-run (idempotent).
-- =====================================================================

-- 1) conversations: both users required, not the same person, one row per pair
alter table public.conversations alter column user_one set not null;
alter table public.conversations alter column user_two set not null;

alter table public.conversations drop constraint if exists conversations_distinct_users;
alter table public.conversations
  add constraint conversations_distinct_users check (user_one <> user_two);

-- (A,B) and (B,A) count as the same conversation
create unique index if not exists conversations_pair_uidx
  on public.conversations (least(user_one, user_two), greatest(user_one, user_two));
create index if not exists conversations_user_one_idx on public.conversations (user_one);
create index if not exists conversations_user_two_idx on public.conversations (user_two);

-- 2) messages: required columns, read receipt, length limit, indexes
alter table public.messages alter column conversation_id set not null;
alter table public.messages alter column sender_id set not null;
alter table public.messages add column if not exists read_at timestamptz;

alter table public.messages drop constraint if exists messages_content_len;
alter table public.messages
  add constraint messages_content_len check (char_length(content) between 1 and 2000) not valid;

create index if not exists messages_conv_created_idx
  on public.messages (conversation_id, created_at desc);
create index if not exists messages_unread_idx
  on public.messages (conversation_id) where read_at is null;

-- 3) RLS ----------------------------------------------------------------
alter table public.conversations enable row level security;
alter table public.messages      enable row level security;

-- conversations: only the two participants can see it; a user can only start
-- a conversation as user_one (themselves). No update/delete from the client.
drop policy if exists "conversations_select_member" on public.conversations;
create policy "conversations_select_member"
  on public.conversations for select to authenticated
  using ((select auth.uid()) in (user_one, user_two));

drop policy if exists "conversations_insert_self" on public.conversations;
create policy "conversations_insert_self"
  on public.conversations for insert to authenticated
  with check (user_one = (select auth.uid()));

-- messages: participants can read; a participant can send as themselves.
-- There is deliberately NO update/delete policy: nobody can edit someone's
-- message. "Read" is set only through mark_conversation_read() below.
drop policy if exists "messages_select_member" on public.messages;
create policy "messages_select_member"
  on public.messages for select to authenticated
  using (exists (
    select 1 from public.conversations c
    where c.id = messages.conversation_id
      and (select auth.uid()) in (c.user_one, c.user_two)
  ));

drop policy if exists "messages_insert_member" on public.messages;
create policy "messages_insert_member"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and (select auth.uid()) in (c.user_one, c.user_two)
    )
  );

-- 4) Functions ------------------------------------------------------------

-- Mark every message the OTHER person sent in this conversation as read.
create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.messages m
     set read_at = now()
   where m.conversation_id = p_conversation_id
     and m.sender_id <> auth.uid()
     and m.read_at is null
     and exists (
       select 1 from public.conversations c
       where c.id = p_conversation_id
         and auth.uid() in (c.user_one, c.user_two)
     );
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- Unread messages per conversation for the current user (RLS applies).
create or replace function public.get_unread_counts()
returns table (conversation_id uuid, unread_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select m.conversation_id, count(*)::bigint
  from public.messages m
  where m.read_at is null
    and m.sender_id <> auth.uid()
  group by m.conversation_id;
$$;

revoke all on function public.get_unread_counts() from public, anon;
grant execute on function public.get_unread_counts() to authenticated;

-- Inbox: my conversations, other person's card, last message, unread count.
create or replace function public.list_my_conversations()
returns table (
  conversation_id uuid,
  created_at timestamptz,
  other_user_id uuid,
  other_full_name text,
  other_avatar_url text,
  other_user_type text,
  last_message_content text,
  last_message_at timestamptz,
  last_message_sender_id uuid,
  unread_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    c.id,
    c.created_at,
    o.id,
    o.full_name,
    o.avatar_url,
    o.user_type,
    lm.content,
    lm.created_at,
    lm.sender_id,
    (select count(*) from public.messages m
      where m.conversation_id = c.id
        and m.read_at is null
        and m.sender_id <> auth.uid())::bigint
  from public.conversations c
  join public.profiles o
    on o.id = case when c.user_one = auth.uid() then c.user_two else c.user_one end
  left join lateral (
    select m.content, m.created_at, m.sender_id
    from public.messages m
    where m.conversation_id = c.id
    order by m.created_at desc
    limit 1
  ) lm on true
  where auth.uid() in (c.user_one, c.user_two)
  order by coalesce(lm.created_at, c.created_at) desc;
$$;

revoke all on function public.list_my_conversations() from public, anon;
grant execute on function public.list_my_conversations() to authenticated;

-- 5) Realtime -------------------------------------------------------------
-- Realtime delivers a row only to users whose SELECT policy allows it, so the
-- policies above are what keep other people's chats private.
alter table public.messages replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end;
$$;
