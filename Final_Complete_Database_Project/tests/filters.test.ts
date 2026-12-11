import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDirectoryQuery, escapeLike } from '../lib/filters.ts';
import { parseProfilePatch } from '../lib/validation.ts';

const ME = '11111111-1111-4111-8111-111111111111';

test('directory query: tags from tag= and tags=, deduped, lowercased', () => {
  const r = parseDirectoryQuery(new URLSearchParams('specialty=Design&governorate=Cairo&tag=%23AI&tags=ai,Web'));
  assert.ok(r.ok);
  if (r.ok) {
    assert.deepEqual(r.value.tags, ['ai', 'web']);
    assert.equal(r.value.specialty, 'Design');
    assert.equal(r.value.page, 1);
    assert.equal(r.value.limit, 20);
  }
  assert.ok(!parseDirectoryQuery(new URLSearchParams('limit=51')).ok);
  assert.ok(!parseDirectoryQuery(new URLSearchParams('tags=' + Array.from({ length: 11 }, (_, i) => 't' + i))).ok);
});
test('escapeLike escapes wildcards', () => {
  assert.equal(escapeLike('100%_a\\b'), '100\\%\\_a\\\\b');
});
test('profile patch accepts specialty + skills', () => {
  const r = parseProfilePatch({ specialty: 'UI Design', skills: ['#Figma', 'figma', 'CSS'] }, 'https://x.supabase.co', ME);
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.value, { specialty: 'UI Design', skills: ['figma', 'css'] });
  assert.ok(!parseProfilePatch({ skills: 'figma' }, 'https://x.supabase.co', ME).ok);
});
