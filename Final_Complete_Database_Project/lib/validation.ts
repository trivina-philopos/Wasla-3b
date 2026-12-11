// Pure validation helpers (no framework imports, so they are easy to unit-test).

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = <T>(error: string): Result<T> => ({ ok: false, error });

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v);

function str(v: unknown, field: string, min: number, max: number): Result<string> {
  if (typeof v !== 'string') return fail(`${field} must be a string`);
  const s = v.trim();
  if (s.length < min) return fail(`${field} is required`);
  if (s.length > max) return fail(`${field} must be at most ${max} characters`);
  return ok(s);
}

/** Optional string: undefined => skip, null/"" => null (clear), otherwise validated. */
function optStr(v: unknown, field: string, max: number): Result<string | null | undefined> {
  if (v === undefined) return ok(undefined);
  if (v === null || v === '') return ok(null);
  return str(v, field, 1, max);
}

export function normalizeTags(v: unknown): Result<string[]> {
  if (v === undefined || v === null) return ok([]);
  if (!Array.isArray(v)) return fail('tags must be an array');
  const out = new Set<string>();
  for (const t of v) {
    if (typeof t !== 'string') return fail('tags must be strings');
    const tag = t.trim().toLowerCase().replace(/^#/, '');
    if (!tag) continue;
    if (tag.length > 30) return fail('each tag must be at most 30 characters');
    out.add(tag);
  }
  if (out.size > 10) return fail('at most 10 tags are allowed');
  return ok([...out]);
}

/** Only accept http(s) URLs. */
export function httpUrl(v: string, field: string): Result<string> {
  try {
    const u = new URL(v);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return fail(`${field} must be an http(s) URL`);
    return ok(u.toString());
  } catch {
    return fail(`${field} must be a valid URL`);
  }
}

/**
 * A file URL we accept from clients must point at OUR storage bucket and the
 * caller's own folder, so users cannot attach arbitrary external images.
 */
export function ownStorageUrl(
  v: string,
  field: string,
  supabaseUrl: string,
  bucket: string,
  userId: string,
): Result<string> {
  const prefix = `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/${bucket}/${userId}/`;
  if (!v.startsWith(prefix)) return fail(`${field} must be a file you uploaded to ${bucket}`);
  return ok(v);
}

// ---------------------------------------------------------------- posts
export type NewPost = {
  title: string;
  content: string;
  category: string;
  tags: string[];
  image_url: string | null;
};

export function parseNewPost(body: unknown, supabaseUrl: string, userId: string): Result<NewPost> {
  if (typeof body !== 'object' || body === null) return fail('body must be a JSON object');
  const b = body as Record<string, unknown>;
  const title = str(b.title, 'title', 1, 150);
  if (!title.ok) return title;
  const content = str(b.content, 'content', 1, 5000);
  if (!content.ok) return content;
  const category = str(b.category, 'category', 1, 50);
  if (!category.ok) return category;
  const tags = normalizeTags(b.tags);
  if (!tags.ok) return tags;
  let image_url: string | null = null;
  if (b.image_url !== undefined && b.image_url !== null && b.image_url !== '') {
    const u = str(b.image_url, 'image_url', 1, 1000);
    if (!u.ok) return u;
    const own = ownStorageUrl(u.value, 'image_url', supabaseUrl, 'post-images', userId);
    if (!own.ok) return own;
    image_url = own.value;
  }
  return ok({ title: title.value, content: content.value, category: category.value, tags: tags.value, image_url });
}

export function parseComment(body: unknown): Result<string> {
  if (typeof body !== 'object' || body === null) return fail('body must be a JSON object');
  return str((body as Record<string, unknown>).content, 'content', 1, 2000);
}

export type ListQuery = {
  category?: string;
  governorate?: string;
  tag?: string;
  page: number;
  limit: number;
};

export function parseListQuery(sp: URLSearchParams): Result<ListQuery> {
  const clean = (k: string, max: number) => {
    const v = sp.get(k)?.trim();
    return v ? v.slice(0, max) : undefined;
  };
  const page = Number(sp.get('page') ?? '1');
  const limit = Number(sp.get('limit') ?? '20');
  if (!Number.isInteger(page) || page < 1) return fail('page must be a positive integer');
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) return fail('limit must be between 1 and 50');
  const tag = clean('tag', 30)?.toLowerCase().replace(/^#/, '');
  return ok({ category: clean('category', 50), governorate: clean('governorate', 50), tag, page, limit });
}

// ------------------------------------------------------------- messaging
export function parseStartConversation(body: unknown): Result<string> {
  if (typeof body !== 'object' || body === null) return fail('body must be a JSON object');
  const id = (body as Record<string, unknown>).user_id;
  if (!isUuid(id)) return fail('user_id must be a valid UUID');
  return ok(id.toLowerCase());
}

export function parseMessage(body: unknown): Result<string> {
  if (typeof body !== 'object' || body === null) return fail('body must be a JSON object');
  return str((body as Record<string, unknown>).content, 'content', 1, 2000);
}

export type MessagesQuery = { limit: number; before?: string };

const ISO_TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:?\d{2})?)$/;

/** `before` is the created_at of the oldest message already loaded (cursor pagination). */
export function parseMessagesQuery(sp: URLSearchParams): Result<MessagesQuery> {
  const limit = Number(sp.get('limit') ?? '30');
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) return fail('limit must be between 1 and 100');
  const raw = sp.get('before')?.trim();
  if (!raw) return ok({ limit });
  // a "+" in a URL query turns into a space; put it back
  const before = raw.replace(/ (\d{2}(:?\d{2})?)$/, '+$1');
  if (!ISO_TS_RE.test(before) || Number.isNaN(Date.parse(before))) return fail('before must be an ISO timestamp');
  return ok({ limit, before });
}

// -------------------------------------------------------------- profile
export type ProfilePatch = Record<string, string | boolean | string[] | null>;

const PROFILE_TEXT_FIELDS: Record<string, number> = {
  full_name: 100,
  user_type: 30,
  bio: 1000,
  governorate: 50,
  city: 50,
  university: 100,
  faculty: 100,
  phone: 20,
  startup_name: 100,
  startup_description: 2000,
  startup_stage: 50,
  specialty: 100,
};

export function parseProfilePatch(body: unknown, supabaseUrl: string, userId: string): Result<ProfilePatch> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return fail('body must be a JSON object');
  const b = body as Record<string, unknown>;
  const patch: ProfilePatch = {};

  for (const [field, max] of Object.entries(PROFILE_TEXT_FIELDS)) {
    const r = optStr(b[field], field, max);
    if (!r.ok) return r;
    if (r.value !== undefined) patch[field] = r.value;
  }
  if (typeof patch.phone === 'string' && !/^\+?[0-9 ()-]{7,20}$/.test(patch.phone)) {
    return fail('phone is not a valid phone number');
  }

  const portfolio = optStr(b.portfolio_url, 'portfolio_url', 500);
  if (!portfolio.ok) return portfolio;
  if (portfolio.value !== undefined) {
    if (portfolio.value === null) patch.portfolio_url = null;
    else {
      const u = httpUrl(portfolio.value, 'portfolio_url');
      if (!u.ok) return u;
      patch.portfolio_url = u.value;
    }
  }

  const avatar = optStr(b.avatar_url, 'avatar_url', 1000);
  if (!avatar.ok) return avatar;
  if (avatar.value !== undefined) {
    if (avatar.value === null) patch.avatar_url = null;
    else {
      const own = ownStorageUrl(avatar.value, 'avatar_url', supabaseUrl, 'avatars', userId);
      if (!own.ok) return own;
      patch.avatar_url = own.value;
    }
  }

  if (b.is_open_to_work !== undefined) {
    if (typeof b.is_open_to_work !== 'boolean') return fail('is_open_to_work must be a boolean');
    patch.is_open_to_work = b.is_open_to_work;
  }

  if (b.skills !== undefined) {
    const sk = normalizeTags(b.skills);
    if (!sk.ok) return fail(sk.error.replace('tags', 'skills').replace('tag', 'skill'));
    patch.skills = sk.value;
  }

  if (Object.keys(patch).length === 0) return fail('no updatable fields were provided');
  return ok(patch);
}

// --------------------------------------------------------------- upload
export const BUCKET_RULES = {
  avatars: { maxBytes: 2 * 1024 * 1024 },
  'post-images': { maxBytes: 5 * 1024 * 1024 },
  'portfolio-assets': { maxBytes: 5 * 1024 * 1024 },
} as const;
export type Bucket = keyof typeof BUCKET_RULES;
export const isBucket = (v: unknown): v is Bucket => typeof v === 'string' && v in BUCKET_RULES;

/** Detect the real image type from magic bytes (never trust the client's Content-Type). */
export function sniffImage(b: Uint8Array): { mime: string; ext: string } | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => b[i] === x))
    return { mime: 'image/png', ext: 'png' };
  if (
    b.length >= 12 &&
    String.fromCharCode(...b.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...b.slice(8, 12)) === 'WEBP'
  )
    return { mime: 'image/webp', ext: 'webp' };
  return null;
}
