import { requireUser, json, err, dbError } from '@/lib/http';
import { escapeLike, parseDirectoryQuery } from '@/lib/filters';

const FIELDS = 'id, name, type, description, website, specialty, governorate, tags';

// GET /api/bridge?specialty=&governorate=&type=&tag=&tags=a,b&page=&limit=
// The investors / ecosystem directory (incubators, funds, mentors ...).
export async function GET(req: Request) {
  const auth = await requireUser();
  if ('response' in auth) return auth.response;

  const q = parseDirectoryQuery(new URL(req.url).searchParams);
  if (!q.ok) return err(q.error, 400);
  const { specialty, governorate, type, tags, page, limit } = q.value;

  let query = auth.supabase.from('ecosystem_directory').select(FIELDS, { count: 'exact' });
  if (type) query = query.ilike('type', escapeLike(type));
  if (specialty) query = query.ilike('specialty', escapeLike(specialty));
  if (governorate) query = query.eq('governorate', governorate);
  if (tags.length) query = query.overlaps('tags', tags);

  const from = (page - 1) * limit;
  const { data, count, error } = await query
    .order('name', { ascending: true })
    .range(from, from + limit - 1);

  if (error?.code === 'PGRST103') return json({ data: [], page, limit, total: count ?? 0 });
  if (error) return dbError(error, 'bridge:list');
  return json({ data: data ?? [], page, limit, total: count ?? (data ?? []).length });
}
