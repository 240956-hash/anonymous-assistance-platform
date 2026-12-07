// AAP-41 check against the real Supabase project. Two separate clients act
// as two devices. Run from mobile/:
//   node --env-file=.env scripts/check-auth.mjs
// Creates three anonymous auth users and one test account. Phrases are
// generated here and never printed.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) {
  console.error('Run with: node --env-file=.env scripts/check-auth.mjs');
  process.exit(1);
}

const source = readFileSync(new URL('../lib/wordlist.ts', import.meta.url), 'utf8');
const words = [...source.matchAll(/^ {2}'([a-z]+)',$/gm)].map((m) => m[1]);
if (words.length !== 2048) {
  console.error('Word list must have 2048 words');
  process.exit(1);
}

function newPhrase() {
  const b = randomBytes(12);
  return Array.from({ length: 6 }, (_, i) => words[((b[2 * i] << 8) | b[2 * i + 1]) & 0x7ff]).join(' ');
}

function device() {
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

let failed = 0;
function check(name, ok) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed++;
}

// Device A: first run.
const a = device();
const signA = await a.auth.signInAnonymously();
check('device A signs in anonymously', !signA.error && signA.data.user?.is_anonymous === true);
const phrase = newPhrase();
const reg = await a.rpc('register_user', { phrase });
const publicId = reg.data;
check('device A registers and gets a 12-character ID', !reg.error && typeof publicId === 'string' && publicId.length === 12);
check('second registration is rejected', !!(await a.rpc('register_user', { phrase })).error);
const own = await a.from('users').select('public_id').maybeSingle();
check('device A reads its own ID', own.data?.public_id === publicId);
check('device A cannot read the phrase hash', !!(await a.from('users').select('recovery_hash')).error);
const req = await a.from('requests').insert({ user_id: signA.data.user.id, category: 'psych', text: 'AAP-41 check' }).select('id, status').single();
check('device A creates a request', !req.error && req.data?.status === 'new');

// Device B: recovery.
const b = device();
const signB = await b.auth.signInAnonymously();
check('device B signs in anonymously as another user', !signB.error && signB.data.user?.id !== signA.data.user.id);
const unknown = await b.rpc('recover_access', { public_id: '0000-0000-0000', phrase });
const wrong = await b.rpc('recover_access', { public_id: publicId, phrase: newPhrase() });
check('unknown ID gives invalid', unknown.data === 'invalid');
check('wrong phrase gives the same invalid', wrong.data === 'invalid');
const dashed = publicId.toLowerCase().match(/.{4}/g).join('-');
const ok = await b.rpc('recover_access', { public_id: dashed, phrase: ` ${phrase.toUpperCase()} ` });
check('right ID and phrase on device B gives ok', ok.data === 'ok');
const moved = await b.from('requests').select('id');
check('device B sees the request', moved.data?.length === 1);
const left = await a.from('requests').select('id');
check('device A sees no requests', !!left.error || left.data.length === 0);
check('device A cannot refresh its session', !!(await a.auth.refreshSession()).error);

// Device C: guessing.
const c = device();
await c.auth.signInAnonymously();
for (let i = 0; i < 5; i++) {
  await c.rpc('recover_access', { public_id: publicId, phrase: newPhrase() });
}
const locked = await c.rpc('recover_access', { public_id: publicId, phrase });
check('6th attempt within 15 minutes is locked even with the right phrase', locked.data === 'locked');

console.log(`\n${failed === 0 ? 'All checks passed' : `${failed} checks failed`}. Test account ID: ${publicId}`);
process.exitCode = failed === 0 ? 0 : 1;
