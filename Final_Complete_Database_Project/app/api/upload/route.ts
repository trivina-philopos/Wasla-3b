import { requireUser, json, err, dbError } from '@/lib/http';
import { BUCKET_RULES, isBucket, sniffImage } from '@/lib/validation';

// POST /api/upload   (multipart/form-data)
//   file:   the image (jpeg / png / webp)
//   bucket: avatars | post-images | portfolio-assets
// Files are stored under "<user id>/<random>.<ext>", which is exactly what the
// Storage policies from migration 04 require.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ('response' in auth) return auth.response;
  const { supabase, user } = auth;

  // Cheap early rejection before buffering a huge body (Content-Length can lie; real size is re-checked below).
  const declared = Number(req.headers.get('content-length') ?? 0);
  if (declared > 6 * 1024 * 1024) return err('File too large', 413);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return err('Expected multipart/form-data', 400);
  }

  const bucket = form.get('bucket');
  if (!isBucket(bucket)) return err(`bucket must be one of: ${Object.keys(BUCKET_RULES).join(', ')}`, 400);

  const file = form.get('file');
  if (!(file instanceof File)) return err('file is required', 400);
  if (file.size === 0) return err('file is empty', 400);
  const maxBytes = BUCKET_RULES[bucket].maxBytes;
  if (file.size > maxBytes) return err(`File too large (max ${maxBytes / 1024 / 1024} MB for ${bucket})`, 413);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImage(bytes);
  if (!kind) return err('Only JPEG, PNG or WebP images are allowed', 415);

  const path = `${user.id}/${crypto.randomUUID()}.${kind.ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, {
    contentType: kind.mime,
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) return dbError(error, 'upload');

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return json({ url: data.publicUrl, path, bucket, size: file.size, content_type: kind.mime }, 201);
}
