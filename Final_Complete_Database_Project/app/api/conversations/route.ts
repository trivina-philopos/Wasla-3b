import { requireUser, readJson, json, err, dbError } from '@/lib/http';
import { parseStartConversation } from '@/lib/validation';

const COLS = 'id, user_one, user_two, created_at';

// GET /api/conversations -> my inbox: other person, last message, unread_count (newest activity first)
export async function GET() {
  const auth = await requireUser();
  if ('response' in auth) return auth.response;

  const { data, error } = await auth.supabase.rpc('list_my_conversations');
  if (error) return dbError(error, 'conversations:list');
  return json({ data });
}

// POST /api/conversations  { user_id }  -> start (or reopen) a conversation with that user.
// 201 { created: true } for a new one, 200 { created: false } if it already existed.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ('response' in auth) return auth.response;
  const { supabase, user } = auth;

  const parsed = parseStartConversation(await readJson(req));
  if (!parsed.ok) return err(parsed.error, 400);
  const other = parsed.value;
  if (other === user.id) return err('You cannot start a conversation with yourself', 400);

  const { data: target, error: targetErr } = await supabase
    .from('profiles').select('id').eq('id', other).maybeSingle();
  if (targetErr) return dbError(targetErr, 'conversations:target');
  if (!target) return err('User not found', 404);

  // both ids are validated UUIDs, so building the filter string is safe
  const pair = `and(user_one.eq.${user.id},user_two.eq.${other}),and(user_one.eq.${other},user_two.eq.${user.id})`;
  const find = () => supabase.from('conversations').select(COLS).or(pair).maybeSingle();

  const existing = await find();
  if (existing.error) return dbError(existing.error, 'conversations:find');
  if (existing.data) return json({ data: existing.data, created: false });

  const { data, error } = await supabase
    .from('conversations')
    .insert({ user_one: user.id, user_two: other })
    .select(COLS)
    .single();

  if (error?.code === '23505') {
    // the other person started it at the same moment; return that one
    const again = await find();
    if (again.data) return json({ data: again.data, created: false });
  }
  if (error) return dbError(error, 'conversations:create');
  return json({ data, created: true }, 201);
}
