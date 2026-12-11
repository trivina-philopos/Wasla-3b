# Wasla (وصلة) — Final Complete Database Project

Consolidated version: the original team foundation, Week 2 (posts/comments/likes/upload/profile), Week 3 task A (talents + bridge) and Week 3 task B (real-time chat).

This repository contains the database and Supabase setup collected from the two Claude conversations available as of 2026-12-10. It is a database/backend foundation, **not a complete runnable application**. No frontend or application API code was present in the supplied conversations.

## Repository structure

```text
wasla-github-ready/
├── README.md
├── supabase/
│   ├── migrations/
│   │   ├── 01_schema_as_run.sql
│   │   ├── 02_alter_profiles.sql
│   │   └── 03_auth_trigger.sql
│   │   └── 04_storage_buckets_and_policies.sql
│   ├── schema.sql
│   └── reference/account1/
│       ├── storage_policies_executed.sql
│       ├── storage_policies_v1_original.sql
│       └── handle_new_user_INCOMPLETE.sql
├── docs/
│   ├── schema_map_v1.mmd
│   ├── schema_map_v2.mmd
│   ├── wasla_schema_map.pdf
│   └── account1_supabase_summary.pdf
└── tools/
    └── make_schema_pdf.py
```

## SQL execution order

For a **new, empty Supabase project**, the collected execution order documented by the source material is:

1. `supabase/migrations/01_schema_as_run.sql`
2. `supabase/migrations/02_alter_profiles.sql`
3. `supabase/migrations/03_auth_trigger.sql`
4. `supabase/migrations/04_storage_buckets_and_policies.sql`
5. `supabase/migrations/05_comments_likes_rls.sql` (comments, likes, indexes, RLS for profiles/posts/comments/likes)
6. `supabase/migrations/06_talents_bridge.sql` (specialty/skills/tags columns, indexes, read-only RLS for `ecosystem_directory`)
7. `supabase/migrations/07_messages_realtime.sql` (chat: RLS for conversations/messages, read receipts, unread counters, Realtime on `messages`)
8. `supabase/migrations/08_table_grants.sql` (table permissions for signed-in users; fixes `42501 permission denied`)

`supabase/schema.sql` is an alternative consolidated schema for documentation or a new empty database. Do **not** run it after steps 1 and 2, because it creates the same tables and includes the added profile columns already.

Do not run the archived account-1 Storage policy files in addition to migration 04. They define overlapping policies and are kept only to preserve the original material. The archived `handle_new_user_INCOMPLETE.sql` is explicitly incomplete and must not be run; use migration 03 instead.

These files were collected from conversation exports. Before applying them to an existing/production Supabase project, inspect the current database state and back it up. SQL migrations may fail if objects already exist or have been changed.

## What is included

- Five tables: `profiles`, `ecosystem_directory`, `posts`, `conversations`, `messages`.
- Additional profile fields: `governorate`, `city`, `university`, `faculty`, `phone`.
- `handle_new_user()` function and `on_auth_user_created` trigger.
- Three Storage buckets: `avatars`, `post-images`, `portfolio-assets`.
- Four Storage policies for public read and authenticated owner upload/update/delete.
- Schema map source files and generated PDF documentation.

## Known gaps in the collected work

According to the supplied README and SQL files, the following were not present in either conversation export at this stage:

- Frontend application code.
- Application backend/API or Edge Functions.
- Row Level Security enablement and RLS policies for the five public tables.
- Database indexes and additional constraints.
- A written security plan.

The Storage policies do not replace table-level RLS policies. Review and design table RLS before using real user data or deploying the application publicly.

## Supabase Auth configuration notes

The source README records that Google OAuth credentials were configured in the Supabase dashboard and were not included in the conversation. Keep Client Secrets and service-role keys out of Git. Configure provider credentials and redirect URLs through the Supabase dashboard or secure environment configuration.

## Secrets

Never commit `.env`, passwords, Google Client Secrets, Supabase `service_role` keys, or other private credentials. If environment variables are needed later, add a sanitized `.env.example` containing variable names only, with placeholder values.

## Collaboration

Team members can clone this repository and review the SQL/docs. Coordinate migration application so the same migration is not independently re-run against the shared Supabase project. Use branches and pull requests for changes.

## API routes (Week 2: W2-T3-A, W2-T3-B  |  Week 3: W3-T3-A, W3-T3-B)

Next.js App Router route handlers (`app/api/...`), using `@supabase/ssr`. Run migrations 05 to 08 first, copy `.env.example` to `.env.local`, then `npm install && npm run dev`. All routes require a signed-in user (401 otherwise); RLS is enforced because every query runs as the user.

| Route | What it does |
|---|---|
| `GET /api/posts?category=&governorate=&tag=&page=&limit=` | Feed, newest first, with author, `likes_count`, `comments_count`, `liked_by_me` |
| `POST /api/posts` | `{title, content, category, tags?, image_url?}`; author comes from the session |
| `GET/POST /api/posts/:id/comments` | List / add a comment |
| `POST/DELETE /api/posts/:id/like` | Like / unlike (idempotent) |
| `POST /api/upload` | multipart `file` + `bucket`; max 2 MB (avatars) / 5 MB; JPEG/PNG/WebP detected by magic bytes; stored under `<uid>/` |
| `GET /api/profile[?id=]` | My profile (with phone) or another user's (no phone) |
| `PATCH /api/profile` | Partial update of an allow-listed set of fields, incl. startup/portfolio fields, `specialty`, `skills` and `is_open_to_work` |
| `GET /api/talents?specialty=&governorate=&tag=&tags=a,b&page=&limit=` | **W3-T3-A** Talents corner: only profiles with `is_open_to_work = true`; no phone. Tags match "any of" |
| `GET /api/bridge?specialty=&governorate=&type=&tag=&tags=a,b&page=&limit=` | **W3-T3-A** Investors / ecosystem directory (`ecosystem_directory`) |
| `POST /api/conversations` `{user_id}` | **W3-T3-B** Start a conversation (or return the existing one with that user). 201 new / 200 existing |
| `GET /api/conversations` | **W3-T3-B** Inbox: other person, last message, `unread_count`, newest activity first |
| `GET /api/conversations/:id/messages?limit=&before=` | **W3-T3-B** Messages, newest first; pass `next_before` as `before` for older ones |
| `POST /api/conversations/:id/messages` `{content}` | **W3-T3-B** Send a message (1-2000 chars; sender = session user) |
| `POST /api/conversations/:id/read` | **W3-T3-B** Mark the other person's messages as read |
| `GET /api/messages/unread-count` | **W3-T3-B** `{ total, by_conversation }` for the badge |

**Real-time chat:** the browser subscribes with Supabase Realtime (`postgres_changes`, INSERT on `public.messages`); see `app/chat-test/page.tsx` and `lib/supabase/client.ts`. Realtime only delivers rows the user's SELECT policy allows, so strangers never receive someone else's messages. Nobody can edit/delete messages from the client (no UPDATE/DELETE policy); "read" is set only through `mark_conversation_read()`. `/chat-test` is a temporary page to try it with two accounts (normal + incognito window); delete it once the real Frontend exists.

Unit tests for the pure helpers (validation, filters): `npm test` (Node 22+).

## How to run

**1. Database (Supabase SQL Editor), once, in this order:** `01` -> `02` -> `03` -> `04` -> `05` -> `06` -> `07` -> `08` from `supabase/migrations/`. Do not run `schema.sql` or anything in `supabase/reference/`.

**2. Environment:** copy `.env.example` to `.env.local` and fill in your Project URL (just `https://<ref>.supabase.co`, no `/rest/v1/`) and your *publishable* key. Never use the `secret` / `service_role` key here.

**3. App:**

```text
npm install
npm test
npm run dev     # http://localhost:3000
```

Without a signed-in user every `/api/...` route answers `401 {"error":"Unauthorized"}` - that is the expected behaviour.

## What this version contains

- Original team work: the whole Supabase foundation (migrations 01-04, `schema.sql`, reference files, docs, tools), unchanged.
- Week 2: migration 05 (comments, likes, indexes, RLS), W2-T3-A (posts, comments, likes) and W2-T3-B (upload, profile) routes, `lib/*`, `docs/schema_map_v3.mmd`.
- Week 3, task A: migration 06, `app/api/talents`, `app/api/bridge`, `lib/filters.ts`; `lib/validation.ts` and `app/api/profile/route.ts` extended with `specialty` and `skills`; `docs/schema_map_v4.mmd`.
- Week 3, task B: migrations 07 and 08, `app/api/conversations/*`, `app/api/messages/unread-count`, `lib/supabase/client.ts`, chat helpers in `lib/validation.ts` (+ tests), temporary `app/chat-test/page.tsx`, `docs/schema_map_v5.mmd`. `lib/supabase/server.ts` got an explicit cookie type so `next build` type-checks.
- To make the folder runnable on its own: `next.config.ts`, minimal `app/layout.tsx` and `app/page.tsx` (placeholders), `.gitignore`, `package.json` (`next ^16.5.1`), `tsconfig.json`. No `package-lock.json`; `npm install` creates one.

## Not included / still open

- No real Frontend / sign-in page (only the temporary `/chat-test`). The chat (W3-T3-B) was tested end to end on a live Supabase with two accounts: start chat, send, instant delivery, unread counter. The week 2 and W3-T3-A routes were checked by `next build` and unit tests only, not with a signed-in user on a live Supabase.
- `profiles.phone` is readable by any signed-in user directly through Supabase (the API hides it, RLS does not).
- `docs/wasla_schema_map.pdf`, `schema_map_v2.mmd` and `schema_map_v3.mmd`, `schema_map_v4.mmd` are older snapshots; `schema_map_v5.mmd` is current.
- `ecosystem_directory` rows (investors, incubators ...) must be added from the Supabase dashboard; the API is read-only.
