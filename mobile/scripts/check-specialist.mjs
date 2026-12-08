// AAP-43 and AAP-44 check against the real Supabase project, from the
// specialist's side. An anonymous user writes to the test lawyer; the test
// psychologist must see nothing. Run from mobile/ in zsh, so that the
// passwords stay out of the shell history and the repository:
//   read -s "LAWYER_PASSWORD?Lawyer password: " && export LAWYER_PASSWORD && echo
//   read -s "PSYCH_PASSWORD?Psychologist password: " && export PSYCH_PASSWORD && echo
//   node --env-file=.env scripts/check-specialist.mjs
//   unset LAWYER_PASSWORD PSYCH_PASSWORD
// Creates one anonymous test account. Texts are test strings.
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const lawyerEmail = process.env.LAWYER_EMAIL ?? 'aap.lawyer@example.com';
const psychEmail = process.env.PSYCH_EMAIL ?? 'aap.psychologist@example.com';
if (!url || !key || !process.env.LAWYER_PASSWORD || !process.env.PSYCH_PASSWORD) {
  console.error('See the instructions at the top of this file');
  process.exit(1);
}

const source = readFileSync(new URL('../lib/wordlist.ts', import.meta.url), 'utf8');
const words = [...source.matchAll(/^ {2}'([a-z]+)',$/gm)].map((m) => m[1]);
const newPhrase = () => {
  const b = randomBytes(12);
  return Array.from({ length: 6 }, (_, i) => words[((b[2 * i] << 8) | b[2 * i + 1]) & 0x7ff]).join(' ');
};

const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

async function specialist(email, password) {
  const c = client();
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error) {
    console.error(`Sign-in failed for ${email}`);
    process.exit(1);
  }
  await c.realtime.setAuth(data.session.access_token);
  return { client: c, id: data.user.id };
}

function listen(c, name, filter, sink) {
  return new Promise((resolve, reject) => {
    const options = { event: 'INSERT', schema: 'public', table: 'messages', ...(filter ? { filter } : {}) };
    c.channel(name)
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

const lawyer = await specialist(lawyerEmail, process.env.LAWYER_PASSWORD);
const psych = await specialist(psychEmail, process.env.PSYCH_PASSWORD);

const user = client();
const signed = await user.auth.signInAnonymously();
await user.rpc('register_user', { phrase: newPhrase() });
await user.realtime.setAuth(signed.data.session.access_token);
const userId = signed.data.user.id;

const created = await user.from('requests').insert({ user_id: userId, category: 'legal', text: 'AAP-44 check' }).select('id').single();
const requestId = created.data?.id;
check('user creates a legal request', !created.error && !!requestId);

const seenByLawyer = await lawyer.client.from('requests').select('id, status').eq('id', requestId);
check('the lawyer sees the request assigned to them', seenByLawyer.data?.length === 1);
const seenByPsych = await psych.client.from('requests').select('id').eq('id', requestId);
check('the psychologist does not see it', !seenByPsych.error && seenByPsych.data.length === 0);
const users = await lawyer.client.from('users').select('public_id');
check('the lawyer cannot read users or recovery IDs', !!users.error || users.data.length === 0);

const toLawyer = [];
const toPsych = [];
const toUser = [];
await listen(lawyer.client, `lawyer:${requestId}`, `request_id=eq.${requestId}`, toLawyer);
await listen(psych.client, 'psych:all', null, toPsych);
await listen(user, `user:${requestId}`, `request_id=eq.${requestId}`, toUser);

await user.from('messages').insert({ request_id: requestId, author_id: userId, author_role: 'user', text: 'question', client_id: randomUUID() });
await sleep(3000);
check('the lawyer receives the user message through Realtime', toLawyer.length === 1);

const took = await lawyer.client.from('requests').update({ status: 'in_progress' }).eq('id', requestId).select('status').single();
check('the lawyer takes the request (in progress)', took.data?.status === 'in_progress');

await lawyer.client.from('messages').insert({ request_id: requestId, author_id: lawyer.id, author_role: 'specialist', text: 'answer', client_id: randomUUID() });
await sleep(3000);
check('the user receives the answer through Realtime', toUser.some((m) => m.author_role === 'specialist'));
check('the psychologist receives nothing through Realtime', toPsych.length === 0);

const status = await user.from('requests').select('status').eq('id', requestId).single();
check('the answer sets the status to answered', status.data?.status === 'answered');

const asUser = await lawyer.client.from('messages').insert({ request_id: requestId, author_id: userId, author_role: 'user', text: 'fake', client_id: randomUUID() });
check('the lawyer cannot write as the user', !!asUser.error);

const closed = await lawyer.client.from('requests').update({ status: 'closed' }).eq('id', requestId).select('status').single();
check('the lawyer closes the request', closed.data?.status === 'closed');

for (const c of [user, lawyer.client, psych.client]) await c.removeAllChannels();
console.log(`\n${failed === 0 ? 'All checks passed' : `${failed} checks failed`}.`);
process.exit(failed === 0 ? 0 : 1);
