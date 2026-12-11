import { createBrowserClient } from '@supabase/ssr';

/**
 * Browser-side Supabase client. Used for sign-in and for Realtime subscriptions.
 * Uses the PUBLISHABLE/anon key only; the session is kept in cookies, so the
 * /api/... routes see the same signed-in user.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
