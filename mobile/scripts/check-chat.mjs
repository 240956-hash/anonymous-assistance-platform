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

const TIMEOUT_MS = 15_000;

// Opens one channel and resolves with its first status. By default SUBSCRIBED
// only means that the channel has joined: the server may start watching the
// table later, and a message sent in between is lost. With wait, SUBSCRIBED
// comes after the server confirms that it watches the table.
function subscribe(client, user, name, filter, sink) {
  const options = { event: 'INSERT', schema: 'public', table: 'messages', ...(filter ? { filter } : {}) };
  const config = { postgres_changes_options: { wait: true, timeout: TIMEOUT_MS } };
  const channel = client.channel(name, { config });
  const log = (status, err) => console.log(`      channel of user ${user}: ${status}${err ? ` (${err.message})` : ''}`);
  const status = new Promise((resolve) => {
    const timer = setTimeout(() => {
      log('TIMED_OUT');
      resolve('TIMED_OUT');
    }, TIMEOUT_MS);
    channel
      .on('postgres_changes', options, (payload) => sink.push(payload.new))
      .subscribe((value, err) => {
        log(value, err);
        clearTimeout(timer);
        resolve(value);
      });
  });
  return { channel, status };
}

// Returns true once subscribed. After any other status subscribes once more.
async function listen(client, user, name, filter, sink) {
  for (const attempt of [1, 2]) {
    const { channel, status } = subscribe(client, user, `${name}:${attempt}`, filter, sink);
    if ((await status) === 'SUBSCRIBED') return true;
    await client.removeChannel(channel);
    if (attempt === 1) console.log(`      channel of user ${user}: subscribing again`);
  }
  return false;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(condition, ms) {
  const deadline = Date.now() + ms;
  while (!condition() && Date.now() < deadline) await sleep(100);
}

let failed = 0;
function check(name, ok) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed++;
}
function skip(name, reason) {
  console.log(`SKIP  ${name}: ${reason}`);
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
const aListens = await listen(a.client, 'A', `a:${requestId}`, `request_id=eq.${requestId}`, toA);
const bListens = await listen(b.client, 'B', 'b:all', null, toB);

const clientId = randomUUID();
const row = { request_id: requestId, author_id: a.id, author_role: 'user', text: 'first message', client_id: clientId };
const opts = { onConflict: 'author_id,client_id', ignoreDuplicates: true };
const first = await a.client.from('messages').upsert(row, opts);
const again = await a.client.from('messages').upsert(row, opts);
const count = await a.client.from('messages').select('id').eq('request_id', requestId);
check('resending a message does not create a duplicate', !first.error && !again.error && count.data?.length === 1);

if (aListens) await waitFor(() => toA.length > 0, TIMEOUT_MS);
// Time for a duplicate or for a message wrongly sent to B to arrive.
if (toA.length > 0) await sleep(3000);
check('user A receives the message through Realtime', toA.length === 1);
// Silence proves something only if Realtime delivered the message to A and B
// was listening. A message that did reach B is a failure in any case.
const nothingToB = 'user B receives nothing through Realtime';
if (toA.length === 0 && toB.length === 0) {
  skip(nothingToB, 'user A did not get the message, so silence proves nothing');
} else {
  check(nothingToB, bListens && toB.length === 0);
}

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
