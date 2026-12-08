// AAP-43 check against the real Supabase project: requests, statuses,
// duplicate messages and Realtime. Two clients act as users A and B. Run
// from mobile/:
//   node --env-file=.env scripts/check-chat.mjs
// Creates two anonymous test accounts. Texts are test strings.
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) {
  console.error('Run with: node --env-file=.env scripts/check-chat.mjs');
  process.exit(1);
}

const source = readFileSync(new URL('../lib/wordlist.ts', import.meta.url), 'utf8');
const words = [...source.matchAll(/^ {2}'([a-z]+)',$/gm)].map((m) => m[1]);

function newPhrase() {
  const b = randomBytes(12);
  return Array.from({ length: 6 }, (_, i) => words[((b[2 * i] << 8) | b[2 * i + 1]) & 0x7ff]).join(' ');
}

async function newUser() {
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data } = await client.auth.signInAnonymously();
  await client.rpc('register_user', { phrase: newPhrase() });
  await client.realtime.setAuth(data.session.access_token);
  return { client, id: data.user.id };
}

function listen(client, name, filter, sink) {
  return new Promise((resolve, reject) => {
    const options = { event: 'INSERT', schema: 'public', table: 'messages', ...(filter ? { filter } : {}) };
    client
      .channel(name)
      .on('postgres_changes', options, (payload) => sink.push(payload.new))
      .subscribe((status, err) => {
        if (status === 'SUBSCRIBED') resolve();
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(err ?? new Error(status));
      });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failed = 0;
function check(name, ok) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed++;
}

const a = await newUser();
const b = await newUser();

const created = await a.client
  .from('requests')
  .insert({ user_id: a.id, category: 'legal', text: 'AAP-43 check', status: 'closed' })
  .select('id, status')
  .single();
check('user A creates a request and the server sets status new', !created.error && created.data.status === 'new');
const requestId = created.data.id;

const seenByB = await b.client.from('requests').select('id').eq('id', requestId);
check('user B cannot read the request of A', !seenByB.error && seenByB.data.length === 0);

const toA = [];
const toB = [];
await listen(a.client, `a:${requestId}`, `request_id=eq.${requestId}`, toA);
await listen(b.client, 'b:all', null, toB);

const clientId = randomUUID();
const row = { request_id: requestId, author_id: a.id, author_role: 'user', text: 'first message', client_id: clientId };
const opts = { onConflict: 'author_id,client_id', ignoreDuplicates: true };
const first = await a.client.from('messages').upsert(row, opts);
const again = await a.client.from('messages').upsert(row, opts);
const count = await a.client.from('messages').select('id').eq('request_id', requestId);
check('resending a message does not create a duplicate', !first.error && !again.error && count.data?.length === 1);

await sleep(3000);
check('user A receives the message through Realtime', toA.length === 1);
check('user B receives nothing through Realtime', toB.length === 0);

const jump = await a.client.from('requests').update({ status: 'in_progress' }).eq('id', requestId);
check('user A cannot change the status except to closed', !!jump.error);

const long = await a.client.from('messages').insert({ ...row, client_id: randomUUID(), text: 'y'.repeat(5001) });
check('text over 5000 characters is rejected without echoing it', !!long.error && !long.error.message.includes('yyyy') && !(long.error.details ?? '').includes('yyyy'));

const closeByB = await b.client.from('requests').update({ status: 'closed' }).eq('id', requestId).select('id');
check('user B cannot close the request of A', !closeByB.error && closeByB.data.length === 0);

const close = await a.client.from('requests').update({ status: 'closed' }).eq('id', requestId).select('status, closed_at').single();
check('user A closes the request and closed_at is set', !close.error && close.data.status === 'closed' && !!close.data.closed_at);

const late = await a.client.from('messages').insert({ ...row, client_id: randomUUID(), text: 'late' });
check('no messages in a closed request', !!late.error);

await a.client.removeAllChannels();
await b.client.removeAllChannels();
console.log(`\n${failed === 0 ? 'All checks passed' : `${failed} checks failed`}.`);
process.exit(failed === 0 ? 0 : 1);
