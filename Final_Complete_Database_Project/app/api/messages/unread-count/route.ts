import { requireUser, json, dbError } from '@/lib/http';

// GET /api/messages/unread-count -> { total, by_conversation: { <conversation_id>: n } }
export async function GET() {
  const auth = await requireUser();
  if ('response' in auth) return auth.response;

  const { data, error } = await auth.supabase.rpc('get_unread_counts');
  if (error) return dbError(error, 'messages:unread');

  const by_conversation: Record<string, number> = {};
  let total = 0;
  for (const r of (data ?? []) as { conversation_id: string; unread_count: number | string }[]) {
    const n = Number(r.unread_count);
    by_conversation[r.conversation_id] = n;
    total += n;
  }
  return json({ total, by_conversation });
}
