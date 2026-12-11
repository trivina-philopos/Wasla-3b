import { requireUser, json, err, dbError } from '@/lib/http';
import { isUuid } from '@/lib/validation';

type Ctx = { params: Promise<{ id: string }> };

async function likesCount(supabase: any, postId: string) {
  const { count } = await supabase
    .from('likes')
    .select('post_id', { count: 'exact', head: true })
    .eq('post_id', postId);
  return count ?? 0;
}

// POST /api/posts/:id/like  -> like (idempotent)
export async function POST(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return err('Invalid post id', 400);
  const auth = await requireUser();
  if ('response' in auth) return auth.response;

  const { error } = await auth.supabase
    .from('likes')
    .upsert({ post_id: id, user_id: auth.user.id }, { onConflict: 'post_id,user_id', ignoreDuplicates: true });
  if (error?.code === '23503') return err('Post not found', 404);
  if (error) return dbError(error, 'like:add');

  return json({ liked: true, likes_count: await likesCount(auth.supabase, id) });
}

// DELETE /api/posts/:id/like  -> unlike (idempotent)
export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return err('Invalid post id', 400);
  const auth = await requireUser();
  if ('response' in auth) return auth.response;

  const { error } = await auth.supabase.from('likes').delete().eq('post_id', id).eq('user_id', auth.user.id);
  if (error) return dbError(error, 'like:remove');

  return json({ liked: false, likes_count: await likesCount(auth.supabase, id) });
}
