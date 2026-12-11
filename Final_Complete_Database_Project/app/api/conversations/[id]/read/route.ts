import { requireUser, json, err, dbError } from '@/lib/http';
import { isUuid } from '@/lib/validation';

type Ctx = { params: Promise<{ id: string }> };

// POST /api/conversations/:id/read -> mark everything the other person sent as read
export async function POST(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return err('Invalid conversation id', 400);
  const auth = await requireUser();
  if ('response' in auth) return auth.response;

  const { data, error } = await auth.supabase.rpc('mark_conversation_read', { p_conversation_id: id });
  if (error) return dbError(error, 'messages:read');
  return json({ marked: data ?? 0 });
}
