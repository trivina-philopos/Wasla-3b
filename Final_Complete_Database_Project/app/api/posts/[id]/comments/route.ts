import { requireUser, readJson, json, err, dbError } from '@/lib/http';
import { isUuid, parseComment } from '@/lib/validation';

type Ctx = { params: Promise<{ id: string }> };

// GET /api/posts/:id/comments?page=&limit=
export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return err('Invalid post id', 400);
  const auth = await requireUser();
  if ('response' in auth) return auth.response;

  const sp = new URL(req.url).searchParams;
  const page = Math.max(1, Number(sp.get('page')) || 1);
  const limit = Math.min(50, Math.max(1, Number(sp.get('limit')) || 20));
  const from = (page - 1) * limit;

  const { data, count, error } = await auth.supabase
    .from('comments')
    .select('id, content, created_at, author_id, profiles(id, full_name, avatar_url)', { count: 'exact' })
    .eq('post_id', id)
    .order('created_at', { ascending: true })
    .range(from, from + limit - 1);

  if (error?.code === 'PGRST103') return json({ data: [], page, limit, total: count ?? 0 });
  if (error) return dbError(error, 'comments:list');

  const comments = (data ?? []).map((c: any) => {
    const { profiles, ...rest } = c;
    return { ...rest, author: profiles };
  });
  return json({ data: comments, page, limit, total: count ?? comments.length });
}

// POST /api/posts/:id/comments  { content }
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return err('Invalid post id', 400);
  const auth = await requireUser();
  if ('response' in auth) return auth.response;

  const parsed = parseComment(await readJson(req));
  if (!parsed.ok) return err(parsed.error, 400);

  const { data, error } = await auth.supabase
    .from('comments')
    .insert({ post_id: id, author_id: auth.user.id, content: parsed.value })
    .select('id, post_id, content, created_at, author_id')
    .single();

  if (error?.code === '23503') return err('Post not found', 404); // foreign key violation
  if (error) return dbError(error, 'comments:create');
  return json({ data }, 201);
}
