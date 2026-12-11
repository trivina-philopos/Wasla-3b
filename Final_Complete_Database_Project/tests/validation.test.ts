import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseNewPost, parseComment, parseListQuery, parseProfilePatch, normalizeTags, sniffImage, ownStorageUrl,
} from '../lib/validation.ts';

const URL_ = 'https://abc.supabase.co';
const UID = '11111111-1111-4111-8111-111111111111';

test('post: valid + tags normalized', () => {
  const r = parseNewPost({ title: ' T ', content: 'c', category: 'jobs', tags: ['#AI', 'ai', ' Web '] }, URL_, UID);
  assert.ok(r.ok);
  if (r.ok) { assert.deepEqual(r.value.tags, ['ai', 'web']); assert.equal(r.value.title, 'T'); }
});
test('post: rejects missing title, >10 tags, foreign image', () => {
  assert.ok(!parseNewPost({ content: 'c', category: 'x' }, URL_, UID).ok);
  assert.ok(!normalizeTags(Array.from({ length: 11 }, (_, i) => 't' + i)).ok);
  assert.ok(!parseNewPost({ title: 't', content: 'c', category: 'x', image_url: 'https://evil.com/a.png' }, URL_, UID).ok);
});
test('post: accepts own image only', () => {
  const own = `${URL_}/storage/v1/object/public/post-images/${UID}/a.png`;
  assert.ok(parseNewPost({ title: 't', content: 'c', category: 'x', image_url: own }, URL_, UID).ok);
  const other = `${URL_}/storage/v1/object/public/post-images/22222222-2222-4222-8222-222222222222/a.png`;
  assert.ok(!ownStorageUrl(other, 'i', URL_, 'post-images', UID).ok);
});
test('comment', () => {
  assert.ok(parseComment({ content: 'hi' }).ok);
  assert.ok(!parseComment({ content: '   ' }).ok);
  assert.ok(!parseComment({ content: 'x'.repeat(2001) }).ok);
});
test('list query', () => {
  const r = parseListQuery(new URLSearchParams('category=jobs&tag=%23AI&governorate=Cairo'));
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.value, { category: 'jobs', governorate: 'Cairo', tag: 'ai', page: 1, limit: 20 });
  assert.ok(!parseListQuery(new URLSearchParams('limit=500')).ok);
  assert.ok(!parseListQuery(new URLSearchParams('page=0')).ok);
});
test('profile patch: allow-list, clearing, validation', () => {
  const r = parseProfilePatch({ id: 'hack', created_at: 'x', bio: 'hi', is_open_to_work: true, portfolio_url: '' }, URL_, UID);
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.value, { bio: 'hi', portfolio_url: null, is_open_to_work: true });
  assert.ok(!parseProfilePatch({ portfolio_url: 'javascript:alert(1)' }, URL_, UID).ok);
  assert.ok(!parseProfilePatch({ is_open_to_work: 'yes' }, URL_, UID).ok);
  assert.ok(!parseProfilePatch({ phone: 'abc' }, URL_, UID).ok);
  assert.ok(!parseProfilePatch({ id: 'x' }, URL_, UID).ok); // nothing updatable
});
test('sniffImage', () => {
  assert.equal(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.ext, 'jpg');
  assert.equal(sniffImage(new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0]))?.ext, 'png');
  const webp = new Uint8Array([...'RIFF'].map(c=>c.charCodeAt(0)).concat([0,0,0,0], [...'WEBP'].map(c=>c.charCodeAt(0))));
  assert.equal(sniffImage(webp)?.ext, 'webp');
  assert.equal(sniffImage(new TextEncoder().encode('<svg onload=alert(1)>')), null);
});

import { parseStartConversation, parseMessage, parseMessagesQuery } from '../lib/validation.ts';

test('start conversation: needs a UUID', () => {
  assert.ok(parseStartConversation({ user_id: UID }).ok);
  assert.ok(!parseStartConversation({ user_id: 'abc' }).ok);
  assert.ok(!parseStartConversation({}).ok);
  assert.ok(!parseStartConversation(null).ok);
});
test('message: trimmed, 1..2000 chars', () => {
  const r = parseMessage({ content: '  hi  ' });
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.value, 'hi');
  assert.ok(!parseMessage({ content: '   ' }).ok);
  assert.ok(!parseMessage({ content: 'x'.repeat(2001) }).ok);
  assert.ok(!parseMessage({ content: 5 }).ok);
});
test('messages query: limit and before cursor', () => {
  const d = parseMessagesQuery(new URLSearchParams(''));
  assert.ok(d.ok);
  if (d.ok) assert.deepEqual(d.value, { limit: 30 });
  assert.ok(!parseMessagesQuery(new URLSearchParams('limit=101')).ok);
  assert.ok(!parseMessagesQuery(new URLSearchParams('before=yesterday')).ok);
  const ts = '2026-12-10T10:00:00.123456+00:00';
  const ok1 = parseMessagesQuery(new URLSearchParams({ before: ts }));
  assert.ok(ok1.ok && ok1.value.before === ts);
  // "+" lost to a space in the URL is repaired
  const ok2 = parseMessagesQuery(new URLSearchParams('before=2026-12-10T10:00:00.123456 00:00'));
  assert.ok(ok2.ok && ok2.value.before === ts);
});
