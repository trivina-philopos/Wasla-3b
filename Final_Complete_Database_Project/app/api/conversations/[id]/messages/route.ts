import { requireUser, readJson, json, err, dbError } from '@/lib/http';
import { isUuid, parseMessage, parseMessagesQuery } from '@/lib/validation';

type Ctx = { params: Promise<{ id: string }> };
const COLS = 'id, conversation_id, sender_id, content, created_at, read_at';

// GET /api/conversations/:id/messages?limit=30&before=<created_at of oldest loaded>
// Newest first. If next_before is not null, pass it as ?before= to load older messages.
export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return err('Invalid conversation id', 400);
  const auth = await requireUser();
  if ('response' in auth) return auth.response;
  const { supabase } = auth;

  const q = parseMessagesQuery(new URL(req.url).searchParams);
  if (!q.ok) return err(q.error, 400);

  // RLS only returns conversations I belong to, so a stranger gets 404 (not an empty list)
  const conv = await supabase.from('conversations').select('id').eq('id', id).maybeSingle();
  if (conv.error) return dbError(conv.error, 'messages:conv');
  if (!conv.data) return err('Conversation not found', 404);

  let query = supabase.from('messages').select(COLS).eq('conversation_id', id);
  if (q.value.before) query = query.lt('created_at', q.value.before);
  const { data, error } = await query.order('created_at', { ascending: false }).limit(q.value.limit);
  if (error) return dbError(error, 'messages:list');

  const rows = data ?? [];
  const next_before = rows.length === q.value.limit ? rows[rows.length - 1].created_at : null;
  return json({ data: rows, next_before });
}

// POST /api/conversations/:id/messages  { content }
// Everyone subscribed to the table via Realtime receives the new row instantly.
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return err('Invalid conversation id', 400);
  const auth = await requireUser();
  if ('response' in auth) return auth.response;
  const { supabase, user } = auth;

  const parsed = parseMessage(await readJson(req));
  if (!parsed.ok) return err(parsed.error, 400);

  const { data, error } = await supabase
    .from('messages')
    .insert({ conversation_id: id, sender_id: user.id, content: parsed.value }) // sender comes from the session
    .select(COLS)
    .single();

  // 42501 = blocked by RLS (not a member), 23503 = conversation does not exist
  if (error?.code === '42501' || error?.code === '23503') return err('Conversation not found', 404);
  if (error) return dbError(error, 'messages:send');
  return json({ data }, 201);
}
