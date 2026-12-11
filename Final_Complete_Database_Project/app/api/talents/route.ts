import { requireUser, json, err, dbError } from '@/lib/http';
import { escapeLike, parseDirectoryQuery } from '@/lib/filters';

// Public talent card: NO phone, NO email.
const FIELDS =
  'id, full_name, avatar_url, user_type, bio, specialty, skills, governorate, city,' +
  ' university, faculty, portfolio_url, is_open_to_work';

// GET /api/talents?specialty=&governorate=&tag=&tags=a,b&page=&limit=
// Only accounts that switched "open to work" on are returned.
export async function GET(req: Request) {
  const auth = await requireUser();
  if ('response' in auth) return auth.response;

  const q = parseDirectoryQuery(new URL(req.url).searchParams);
  if (!q.ok) return err(q.error, 400);
  const { specialty, governorate, tags, page, limit } = q.value;

  let query = auth.supabase
    .from('profiles')
    .select(FIELDS, { count: 'exact' })
    .eq('is_open_to_work', true);
  if (specialty) query = query.ilike('specialty', escapeLike(specialty));
  if (governorate) query = query.eq('governorate', governorate);
  if (tags.length) query = query.overlaps('skills', tags);

  const from = (page - 1) * limit;
  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .range(from, from + limit - 1);

  if (error?.code === 'PGRST103') return json({ data: [], page, limit, total: count ?? 0 });
  if (error) return dbError(error, 'talents:list');
  return json({ data: data ?? [], page, limit, total: count ?? (data ?? []).length });
}
