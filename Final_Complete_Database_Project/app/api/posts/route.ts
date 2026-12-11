import { requireUser, readJson, json, err, dbError } from '@/lib/http';
import { parseListQuery, parseNewPost } from '@/lib/validation';

const SELECT =
  'id, title, content, category, tags, image_url, created_at, author_id,' +
  ' profiles!inner(id, full_name, avatar_url, user_type, governorate),' +
  ' likes(count), comments(count)';

// GET /api/posts?category=&governorate=&tag=&page=&limit=
export async function GET(req: Request) {
  const auth = await requireUser();
  if ('response' in auth) return auth.response;
  const { supabase, user } = auth;

  const q = parseListQuery(new URL(req.url).searchParams);
  if (!q.ok) return err(q.error, 400);
  const { category, governorate, tag, page, limit } = q.value;

  let query = supabase.from('posts').select(SELECT, { count: 'exact' });
  if (category) query = query.eq('category', category);
  if (tag) query = query.contains('tags', [tag]);
  if (governorate) query = query.eq('profiles.governorate', governorate);

  const from = (page - 1) * limit;
  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .range(from, from + limit - 1);

  // PostgREST answers 416 / PGRST103 when the page is past the end: treat as empty.
  if (error?.code === 'PGRST103') return json({ data: [], page, limit, total: count ?? 0 });
  if (error) return dbError(error, 'posts:list');

  // Which of these posts did the current user like?
  const ids = (data ?? []).map((p: any) => p.id);
  const liked = new Set<string>();
  if (ids.length) {
    const { data: mine, error: likeErr } = await supabase
      .from('likes')
      .select('post_id')
      .eq('user_id', user.id)
      .in('post_id', ids);
    if (likeErr) return dbError(likeErr, 'posts:liked');
    mine?.forEach((l: any) => liked.add(l.post_id));
  }

  const posts = (data ?? []).map((p: any) => {
    const { profiles, likes, comments, ...rest } = p;
    return {
      ...rest,
      author: profiles,
      likes_count: likes?.[0]?.count ?? 0,
      comments_count: comments?.[0]?.count ?? 0,
      liked_by_me: liked.has(p.id),
    };
  });

  return json({ data: posts, page, limit, total: count ?? posts.length });
}

// POST /api/posts  { title, content, category, tags?, image_url? }
export async function POST(req: Request) {
  const auth = await requireUser();
  if ('response' in auth) return auth.response;
  const { supabase, user } = auth;

  const body = await readJson(req);
  const parsed = parseNewPost(body, process.env.NEXT_PUBLIC_SUPABASE_URL!, user.id);
  if (!parsed.ok) return err(parsed.error, 400);

  const { data, error } = await supabase
    .from('posts')
    .insert({ ...parsed.value, author_id: user.id }) // author comes from the session, never the body
    .select('id, title, content, category, tags, image_url, created_at, author_id')
    .single();
  if (error) return dbError(error, 'posts:create');

  return json({ data }, 201);
}
