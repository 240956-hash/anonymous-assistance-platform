// AAP-47 check against the real Supabase project: deleting a request and a
// whole account through the server functions. Since AAP-80 it also checks
// that Realtime sends no DELETE events. Run from mobile/:
//   node --env-file=.env scripts/check-deletion.mjs
// Creates anonymous test accounts and deletes them. Phrases are never printed.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) {
  console.error('Run with: node --env-file=.env scripts/check-deletion.mjs');
  process.exit(1);
}

const source = readFileSync(new URL('../lib/wordlist.ts', import.meta.url), 'utf8');
const words = [...source.matchAll(/^ {2}'([a-z]+)',$/gm)].map((m) => m[1]);
const newPhrase = () => {
  const b = randomBytes(12);
  return Array.from({ length: 6 }, (_, i) => words[((b[2 * i] << 8) | b[2 * i + 1]) & 0x7ff]).join(' ');
};

async function newUser() {
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data } = await client.auth.signInAnonymously();
  const phrase = newPhrase();
  const reg = await client.rpc('register_user', { phrase });
  await client.realtime.setAuth(data.session.access_token);
  return { client, id: data.user.id, publicId: reg.data, phrase };
}

const TIMEOUT_MS = 15_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(condition, ms) {
  const deadline = Date.now() + ms;
  while (!condition() && Date.now() < deadline) await sleep(100);
}

// All events of every kind on requests and messages, as an attacker would
// subscribe. Resolves with true once the server watches both tables.
function listenToAll(client, sink) {
  const config = { postgres_changes_options: { wait: true, timeout: TIMEOUT_MS } };
  const channel = client.channel('all-changes', { config });
  for (const table of ['requests', 'messages']) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, (payload) =>
      sink.push({ type: payload.eventType, table, id: payload.new?.id ?? payload.old?.id }),
    );
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), TIMEOUT_MS);
    channel.subscribe((status) => {
      clearTimeout(timer);
      resolve(status === 'SUBSCRIBED');
    });
  });
}

let failed = 0;
function check(name, ok) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed++;
}

const a = await newUser();
const b = await newUser();

const r1 = await a.client.from('requests').insert({ user_id: a.id, category: 'legal', text: 'AAP-47 check 1' }).select('id').single();
const r2 = await a.client.from('requests').insert({ user_id: a.id, category: 'psych', text: 'AAP-47 check 2' }).select('id').single();
await a.client.from('messages').insert({ request_id: r1.data.id, author_id: a.id, author_role: 'user', text: 'message' });
check('user A creates two requests', !r1.error && !r2.error);

check('user B cannot delete a request of A', !!(await b.client.rpc('delete_request', { request_id: r1.data.id })).error);
const direct = await a.client.from('requests').delete().eq('id', r1.data.id).select('id');
check('user A cannot delete directly, only through the function', !!direct.error || direct.data.length === 0);

// User B listens to every event on both tables while A deletes request 1.
const toB = [];
const bListens = await listenToAll(b.client, toB);
check('user B subscribes to all events on requests and messages', bListens);

check('user A deletes request 1 through the function', !(await a.client.rpc('delete_request', { request_id: r1.data.id })).error);
const left = await a.client.from('requests').select('id');
check('only request 2 is left', left.data?.length === 1 && left.data[0].id === r2.data.id);
const msgs = await a.client.from('messages').select('id').eq('request_id', r1.data.id);
check('the messages of request 1 are gone', msgs.data?.length === 0);

// Realtime sends changes in the order of the WAL. Once the INSERT of B's own
// request, made after the deletion, has arrived, a DELETE event from the
// deletion would have arrived before it.
const own = await b.client.from('requests').insert({ user_id: b.id, category: 'legal', text: 'AAP-80 check' }).select('id').single();
await waitFor(() => toB.some((e) => e.type === 'INSERT' && e.id === own.data?.id), TIMEOUT_MS);
check('user B receives the INSERT of its own request', toB.some((e) => e.type === 'INSERT' && e.id === own.data?.id));
check('user B receives no DELETE events', toB.every((e) => e.type !== 'DELETE'));
check('user B receives no event about request 1 of A', toB.every((e) => e.id !== r1.data.id));
await b.client.removeAllChannels();

check('user A deletes the whole account', !(await a.client.rpc('delete_my_account')).error);
check('the old session no longer works', !!(await a.client.auth.refreshSession()).error);

const c = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
await c.auth.signInAnonymously();
const recover = await c.rpc('recover_access', { public_id: a.publicId, phrase: a.phrase });
check('the old ID and phrase no longer open the account', recover.data === 'invalid');

await b.client.rpc('delete_my_account');
await c.auth.signOut();
console.log(`\n${failed === 0 ? 'All checks passed' : `${failed} checks failed`}.`);
process.exit(failed === 0 ? 0 : 1);
