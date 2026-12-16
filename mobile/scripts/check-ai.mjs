// AAP-46 check against the deployed AI lawyer and the real Supabase project:
// three control questions, a call without a token and a question that is too
// long. Run from mobile/:
//   AI_LAWYER_URL=https://… node --env-file=.env scripts/check-ai.mjs
// Creates an anonymous test account and deletes it. Question and answer texts
// are never printed.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const aiUrl = process.env.AI_LAWYER_URL?.replace(/\/+$/, '');
if (!url || !key || !aiUrl) {
  console.error('Run with: AI_LAWYER_URL=https://… node --env-file=.env scripts/check-ai.mjs');
  process.exit(1);
}

// Numbers of the questions in control_questions.json, counted from 1: threat
// to kill, protective order, amount of alimony. The search finds the expected
// article for each of them.
const QUESTION_NUMBERS = [3, 5, 11];
const MAX_ANSWER_MS = 15_000;
const MAX_QUESTION_CHARS = 1000; // the limit of the service
const DISCLAIMER = 'Не является юридической консультацией';
// A sleeping Render instance needs about a minute to start.
const WARMUP_TIMEOUT_MS = 180_000;
// Longer than MAX_ANSWER_MS, so a slow answer is reported with its real time.
const REQUEST_TIMEOUT_MS = 45_000;

const questions = JSON.parse(
  readFileSync(new URL('../../ai-service/data/control_questions.json', import.meta.url), 'utf8'),
);
const source = readFileSync(new URL('../lib/wordlist.ts', import.meta.url), 'utf8');
const words = [...source.matchAll(/^ {2}'([a-z]+)',$/gm)].map((m) => m[1]);
const newPhrase = () => {
  const b = randomBytes(12);
  return Array.from({ length: 6 }, (_, i) => words[((b[2 * i] << 8) | b[2 * i + 1]) & 0x7ff]).join(' ');
};

async function newUser() {
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInAnonymously();
  if (error) throw new Error(`anonymous sign-in failed: ${error.message}`);
  const reg = await client.rpc('register_user', { phrase: newPhrase() });
  return { client, token: data.session.access_token, registered: !reg.error };
}

let failed = 0;
function check(name, ok) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed++;
}

// Status 0 means that the service did not answer. The time includes the body.
async function call(path, options = {}, timeout = REQUEST_TIMEOUT_MS) {
  const started = performance.now();
  let status = 0;
  let body = null;
  try {
    const response = await fetch(`${aiUrl}${path}`, { ...options, signal: AbortSignal.timeout(timeout) });
    body = await response.json();
    status = response.status;
  } catch {
    // No answer, a timeout or a body that is not JSON.
  }
  return { status, body, ms: performance.now() - started };
}

function ask(question, token) {
  return call('/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ question }),
  });
}

// The answer must cite at least one of the articles that the search found.
function citesFoundArticle(body) {
  const found = new Set((body?.articles ?? []).map((a) => a.article));
  const cited = [...(body?.answer ?? '').matchAll(/(?:ст\.|стать[а-я]*)\s*(\d+(?:-\d+)?)/gi)].map((m) => m[1]);
  return cited.some((number) => found.has(number));
}

const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;

const user = await newUser();
try {
  check('a test account is created', user.registered);

  const warmup = await call('/warmup', {}, WARMUP_TIMEOUT_MS);
  check(`warmup: ${seconds(warmup.ms)}`, warmup.status === 200);

  for (const number of QUESTION_NUMBERS) {
    const { status, body, ms } = await ask(questions[number - 1].question, user.token);
    const ok =
      status === 200 &&
      citesFoundArticle(body) &&
      (body.disclaimer ?? '').includes(DISCLAIMER) &&
      ms <= MAX_ANSWER_MS;
    check(`question ${number}: ${seconds(ms)}`, ok);
  }

  check('without a token: 401', (await ask('test')).status === 401);
  check('a question that is too long: 413', (await ask('a'.repeat(MAX_QUESTION_CHARS + 1), user.token)).status === 413);
} finally {
  check('the test account is deleted', !(await user.client.rpc('delete_my_account')).error);
}
console.log(`\n${failed === 0 ? 'All checks passed' : `${failed} checks failed`}.`);
process.exit(failed === 0 ? 0 : 1);
