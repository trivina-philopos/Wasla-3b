import { requireUser, readJson, json, err, dbError } from '@/lib/http';
import { isUuid, parseProfilePatch } from '@/lib/validation';

const PUBLIC_FIELDS =
  'id, full_name, avatar_url, user_type, bio, governorate, city, university, faculty,' +
  ' startup_name, startup_description, startup_stage, portfolio_url, is_open_to_work, specialty, skills, created_at';
const OWN_FIELDS = PUBLIC_FIELDS + ', phone';

// GET /api/profile         -> my full profile (includes phone)
// GET /api/profile?id=<uuid> -> someone else's profile (phone is never returned)
export async function GET(req: Request) {
  const auth = await requireUser();
  if ('response' in auth) return auth.response;
  const { supabase, user } = auth;

  const id = new URL(req.url).searchParams.get('id') ?? user.id;
  if (!isUuid(id)) return err('Invalid profile id', 400);

  const { data, error } = await supabase
    .from('profiles')
    .select(id === user.id ? OWN_FIELDS : PUBLIC_FIELDS)
    .eq('id', id)
    .maybeSingle();
  if (error) return dbError(error, 'profile:get');
  if (!data) return err('Profile not found', 404);
  return json({ data });
}

// PATCH /api/profile  — partial update of my profile. Send only the fields to change.
// null / "" clears a field. Fields not in the allow-list (id, created_at, ...) are ignored.
export async function PATCH(req: Request) {
  const auth = await requireUser();
  if ('response' in auth) return auth.response;
  const { supabase, user } = auth;

  const parsed = parseProfilePatch(await readJson(req), process.env.NEXT_PUBLIC_SUPABASE_URL!, user.id);
  if (!parsed.ok) return err(parsed.error, 400);

  const { data, error } = await supabase
    .from('profiles')
    .update(parsed.value)
    .eq('id', user.id)
    .select(OWN_FIELDS)
    .maybeSingle();
  if (error) return dbError(error, 'profile:update');
  if (!data) return err('Profile not found', 404);
  return json({ data });
}
