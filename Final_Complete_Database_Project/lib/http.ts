import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const err = (message: string, status: number) => NextResponse.json({ error: message }, { status });

/** Returns the Supabase client and the signed-in user, or a ready 401 response. */
export async function requireUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { response: err('Unauthorized', 401) } as const;
  return { supabase, user: data.user } as const;
}

export async function readJson(req: Request): Promise<unknown | undefined> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}

/** Log the real error server-side, return a generic message to the client. */
export function dbError(e: { message: string; code?: string }, context: string) {
  console.error(`[${context}]`, e.code, e.message);
  return err('Internal error', 500);
}
