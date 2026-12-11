'use client';
// TEMPORARY test page for W3-T3-B (real-time chat). Delete it when the real Frontend exists.
// Open it in two browsers (normal + incognito), sign in as two different users, and chat.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Msg = { id: string; conversation_id: string; sender_id: string; content: string; created_at: string; read_at: string | null };
type Conv = { conversation_id: string; other_user_id: string; other_full_name: string | null; last_message_content: string | null; unread_count: number };

const api = async (url: string, init?: RequestInit) => {
  const r = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json' } });
  return { ok: r.ok, status: r.status, body: await r.json().catch(() => ({})) };
};

export default function ChatTest() {
  const [supabase] = useState(() => createClient());
  const [me, setMe] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [otherId, setOtherId] = useState('');
  const [convs, setConvs] = useState<Conv[]>([]);
  const [total, setTotal] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const openRef = useRef<string | null>(null);
  openRef.current = open;

  const refreshInbox = useCallback(async () => {
    const [c, u] = await Promise.all([api('/api/conversations'), api('/api/messages/unread-count')]);
    if (c.ok) setConvs(c.body.data);
    if (u.ok) setTotal(u.body.total);
  }, []);

  const openConv = useCallback(async (id: string) => {
    setOpen(id);
    const r = await api(`/api/conversations/${id}/messages?limit=50`);
    if (r.ok) setMsgs([...(r.body.data as Msg[])].reverse());
    await api(`/api/conversations/${id}/read`, { method: 'POST' });
    refreshInbox();
  }, [refreshInbox]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null));
  }, [supabase]);

  // Realtime: one subscription for ALL my messages (the database only sends rows RLS lets me see)
  useEffect(() => {
    if (!me) return;
    refreshInbox();
    const channel = supabase
      .channel('my-messages')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const m = payload.new as Msg;
        if (m.conversation_id === openRef.current) {
          setMsgs((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
          if (m.sender_id !== me) api(`/api/conversations/${m.conversation_id}/read`, { method: 'POST' });
        }
        refreshInbox();
      })
      .subscribe((status) => console.log('realtime status:', status));
    return () => { supabase.removeChannel(channel); };
  }, [me, supabase, refreshInbox]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message); else setMe(data.user.id);
  }

  async function start() {
    setError('');
    const r = await api('/api/conversations', { method: 'POST', body: JSON.stringify({ user_id: otherId.trim() }) });
    if (!r.ok) return setError(`${r.status}: ${r.body.error}`);
    await refreshInbox();
    openConv(r.body.data.id);
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!open || !text.trim()) return;
    const r = await api(`/api/conversations/${open}/messages`, { method: 'POST', body: JSON.stringify({ content: text }) });
    if (!r.ok) return setError(`${r.status}: ${r.body.error}`);
    setText('');
    setMsgs((prev) => (prev.some((x) => x.id === r.body.data.id) ? prev : [...prev, r.body.data]));
  }

  if (!me) {
    return (
      <form onSubmit={login} style={{ padding: 24, display: 'grid', gap: 8, maxWidth: 320 }}>
        <h3>Chat test - sign in</h3>
        <input placeholder="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input placeholder="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button>Sign in</button>
        {error && <p style={{ color: 'crimson' }}>{error}</p>}
      </form>
    );
  }

  return (
    <div style={{ padding: 24, display: 'grid', gap: 12, maxWidth: 560 }}>
      <div>
        <b>My ID:</b> <code>{me}</code> &nbsp; <b>Unread total: {total}</b>
        <button style={{ marginInlineStart: 12 }} onClick={async () => { await supabase.auth.signOut(); setMe(null); setOpen(null); }}>Sign out</button>
      </div>
      <div>
        <input placeholder="other user's ID" value={otherId} onChange={(e) => setOtherId(e.target.value)} style={{ width: 330 }} />
        <button onClick={start}>Start chat</button>
      </div>
      {error && <p style={{ color: 'crimson' }}>{error}</p>}
      <div>
        {convs.map((c) => (
          <div key={c.conversation_id} onClick={() => openConv(c.conversation_id)}
               style={{ cursor: 'pointer', padding: 6, border: '1px solid #ccc', background: c.conversation_id === open ? '#eef' : undefined }}>
            {c.other_full_name ?? c.other_user_id.slice(0, 8)} - {c.last_message_content ?? '(no messages)'}
            {c.unread_count > 0 && <b style={{ color: 'crimson' }}> ({c.unread_count} unread)</b>}
          </div>
        ))}
      </div>
      {open && (
        <div>
          <div style={{ border: '1px solid #ccc', minHeight: 160, padding: 8 }}>
            {msgs.map((m) => (
              <div key={m.id} style={{ textAlign: m.sender_id === me ? 'end' : 'start' }}>
                {m.content} {m.sender_id === me && (m.read_at ? '✓✓' : '✓')}
              </div>
            ))}
          </div>
          <form onSubmit={send}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="message" style={{ width: 400 }} />
            <button>Send</button>
          </form>
        </div>
      )}
    </div>
  );
}
