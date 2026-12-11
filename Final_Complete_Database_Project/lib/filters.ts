// Query-string parsing for /api/talents and /api/bridge (pure, unit-testable).
import type { Result } from './validation';

export type DirectoryQuery = {
  specialty?: string;
  governorate?: string;
  type?: string;
  tags: string[];
  page: number;
  limit: number;
};

/** Escape % and _ so a user's text is matched literally by ILIKE. */
export const escapeLike = (v: string) => v.replace(/[\\%_]/g, (m) => '\\' + m);

/**
 * ?specialty=&governorate=&type=&tag=ai&tag=web   or   ?tags=ai,web
 * Tags are matched with "any of" (overlap).
 */
export function parseDirectoryQuery(sp: URLSearchParams): Result<DirectoryQuery> {
  const clean = (k: string, max: number) => {
    const v = sp.get(k)?.trim();
    return v ? v.slice(0, max) : undefined;
  };
  const page = Number(sp.get('page') ?? '1');
  const limit = Number(sp.get('limit') ?? '20');
  if (!Number.isInteger(page) || page < 1) return { ok: false, error: 'page must be a positive integer' };
  if (!Number.isInteger(limit) || limit < 1 || limit > 50)
    return { ok: false, error: 'limit must be between 1 and 50' };

  const raw = [...sp.getAll('tag'), ...(sp.get('tags')?.split(',') ?? [])];
  const tags = [
    ...new Set(
      raw
        .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
        .filter(Boolean)
        .map((t) => t.slice(0, 30)),
    ),
  ];
  if (tags.length > 10) return { ok: false, error: 'at most 10 tags are allowed' };

  return {
    ok: true,
    value: {
      specialty: clean('specialty', 100),
      governorate: clean('governorate', 50),
      type: clean('type', 50),
      tags,
      page,
      limit,
    },
  };
}
