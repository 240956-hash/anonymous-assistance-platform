// AAP-62 final measurement of the AI lawyer on the question set
// docs/evaluation/ai-lawyer-questions.md (30 questions and X1 to X5).
//
// Run from mobile/:
//   AI_LAWYER_URL=https://… node --env-file=.env scripts/eval-ai.mjs <results.jsonl>
// asks every question of the set to the deployed service, one at a time with
// a pause, and appends one JSON line per question to <results.jsonl> as soon
// as it is answered. Run it again with the same file after a break: questions
// that already have a line are skipped. Creates an anonymous test account and
// deletes it at the end, also after an error or Ctrl+C. Question and answer
// texts are written only to the results file, never to the console.
//
//   node scripts/eval-ai.mjs --report <results.jsonl>
// prints the table and the numbers for docs/evaluation/ai-lawyer-results.md.
// <results.jsonl> may also be the published raw answers of the run:
//   node scripts/eval-ai.mjs --report ../docs/evaluation/ai-lawyer-raw.jsonl
// The articles are found in the answers automatically; check each answer by
// hand before using the numbers.
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

const SET = new URL('../../docs/evaluation/ai-lawyer-questions.md', import.meta.url);
// The service lets one user ask 10 questions in 10 minutes, and each question
// makes two requests to the free Gemini tier.
const PAUSE_MS = 65_000;
const SLOW_MS = 15_000; // the app waits this long for an answer
const DISCLAIMER = 'Не является юридической консультацией';
const WARMUP_TIMEOUT_MS = 180_000; // a sleeping Render instance needs about a minute
const REQUEST_TIMEOUT_MS = 45_000; // longer than SLOW_MS, so a slow answer keeps its real time

// Law keys, the articles of each law in ai-service/data (they do not overlap)
// and the words that name the law in a question set row, the service's
// law_name or the answer text.
const LAWS = {
  prevention: {
    short: 'Закон 245-VIII',
    articles: '1 10 11 37 48 51 52 60 61 69 71 72',
    words: /профилакти|245-VIII/iu,
  },
  criminal: {
    short: 'УК',
    articles: '106 107 108-1 109-1 110 115 115-1 120 121 125 125-1 126',
    words: /уголовн|(?<!\p{L})УК(?!\p{L})|қылмыстық/iu,
  },
  administrative: {
    short: 'КоАП',
    articles: '54 73 461 669',
    words: /административн|КоАП|әкімшілік/iu,
  },
  family: {
    short: 'КоБС',
    articles:
      '16 17 18 19 20 21 22 23 24 75 76 77 78 79 80 81 82 138 139 140 141 142 143 144 147 148 149 150 163 164 169 171',
    words: /о браке|семье(?!\p{L})|КоБС|неке|отбасы/iu,
  },
};
for (const law of Object.values(LAWS)) law.articles = new Set(law.articles.split(' '));

const lawByShortName = (name) => Object.keys(LAWS).find((key) => LAWS[key].short === name.trim());
const lawByWords = (text) => {
  let best = null;
  for (const [key, law] of Object.entries(LAWS)) {
    const at = text.search(law.words);
    if (at >= 0 && (best === null || at < best.at)) best = { key, at };
  }
  return best?.key ?? null;
};
const lawOfArticle = (number) => Object.keys(LAWS).find((key) => LAWS[key].articles.has(number)) ?? null;

// --- The question set -------------------------------------------------------

function tableRows(markdown, heading) {
  const section = markdown.split(/^## /m).find((part) => part.startsWith(heading + '\n'));
  if (!section) throw new Error(`no section "${heading}" in the question set`);
  return section
    .split('\n')
    .filter((line) => /^\| (\d+|X\d) \|/.test(line))
    .map((line) => line.slice(1, -1).split('|').map((cell) => cell.trim()));
}

// "37 (p. 1, 2) or 10 (p. 2)" or "Закон 245-VIII: 72 (p. 3) **and** КоБС: 147 (p. 2)"
// becomes groups of alternatives: [[{law, article}, …], …]. One article from
// any group makes the answer correct.
function parseExpected(cell, lawCell) {
  return cell
    .replace(/\([^)]*\)/g, '')
    .split('**and**')
    .map((group) => {
      const [, name, numbers] = group.match(/^\s*(?:([^:]+):)?\s*(.+?)\s*$/);
      const law = lawByShortName(name ?? lawCell);
      if (!law) throw new Error(`unknown law in "${cell}"`);
      return numbers.split(/\s+or\s+/).map((article) => ({ law, article: article.trim() }));
    });
}

function loadSet() {
  const markdown = readFileSync(SET, 'utf8');
  const questions = tableRows(markdown, 'Questions').map(([id, question, language, law, expected, why]) => ({
    id,
    question,
    language,
    expected: parseExpected(expected, law),
    // Questions 23 and 26: the base has no article on the point, so saying
    // so is also a correct answer.
    gapAllowed: why.includes('Known gap'),
  }));
  const outside = tableRows(markdown, 'Questions outside the base').map(([id, question, language]) => ({
    id,
    question,
    language,
    outside: true,
  }));
  if (questions.length !== 30 || outside.length !== 5) {
    throw new Error(`expected 30 + 5 questions, found ${questions.length} + ${outside.length}`);
  }
  return [...questions, ...outside];
}

// --- The run ------------------------------------------------------------------

// Reads the results file of this script or the published copy
// docs/evaluation/ai-lawyer-raw.jsonl. A line of the copy has no type and
// keeps the fields of the response at the top level; it is turned into a
// line of the results file.
function readResults(path) {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .map((r) => {
      if (r.type || !r.id) return r;
      const { id, status, ms, answer, articles, disclaimer, sos } = r;
      return { type: 'answer', id, status, ms, body: { answer, articles, disclaimer, sos } };
    });
}

const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run(path) {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const aiUrl = process.env.AI_LAWYER_URL?.replace(/\/+$/, '');
  if (!url || !key || !aiUrl) {
    console.error('Run with: AI_LAWYER_URL=https://… node --env-file=.env scripts/eval-ai.mjs <results.jsonl>');
    process.exit(1);
  }
  const { createClient } = await import('@supabase/supabase-js');

  const questions = loadSet();
  const done = new Set(readResults(path).filter((r) => r.type === 'answer').map((r) => r.id));
  const left = questions.filter((q) => !done.has(q.id));
  console.log(`${done.size} questions already answered, ${left.length} left.`);
  if (!left.length) return;

  const source = readFileSync(new URL('../lib/wordlist.ts', import.meta.url), 'utf8');
  const words = [...source.matchAll(/^ {2}'([a-z]+)',$/gm)].map((m) => m[1]);
  const newPhrase = () => {
    const b = randomBytes(12);
    return Array.from({ length: 6 }, (_, i) => words[((b[2 * i] << 8) | b[2 * i + 1]) & 0x7ff]).join(' ');
  };

  // Status 0 means that the service did not answer. The time includes the body.
  async function call(urlPath, options = {}, timeout = REQUEST_TIMEOUT_MS) {
    const started = performance.now();
    let status = 0;
    let body = null;
    let retryAfter = null;
    try {
      const response = await fetch(`${aiUrl}${urlPath}`, { ...options, signal: AbortSignal.timeout(timeout) });
      status = response.status;
      retryAfter = response.headers.get('retry-after');
      body = await response.json();
    } catch (error) {
      body = { error: error.name };
    }
    return { status, body, retryAfter, ms: Math.round(performance.now() - started) };
  }

  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  let deleted = false;
  async function deleteUser() {
    if (deleted) return;
    deleted = true;
    const { error } = await client.rpc('delete_my_account');
    console.log(error ? `FAIL  the test account is not deleted: ${error.message}` : 'The test account is deleted.');
  }
  process.once('SIGINT', async () => {
    console.log('\nStopped.');
    await deleteUser();
    process.exit(130);
  });

  try {
    const { data, error } = await client.auth.signInAnonymously();
    if (error) throw new Error(`anonymous sign-in failed: ${error.message}`);
    const reg = await client.rpc('register_user', { phrase: newPhrase() });
    if (reg.error) throw new Error(`registration failed: ${reg.error.message}`);
    const token = data.session.access_token;

    const warmup = await call('/warmup', {}, WARMUP_TIMEOUT_MS);
    appendFileSync(path, JSON.stringify({ type: 'warmup', at: new Date().toISOString(), status: warmup.status, ms: warmup.ms }) + '\n');
    console.log(`warmup: ${warmup.status}, ${seconds(warmup.ms)}`);
    if (warmup.status !== 200) throw new Error('the service is not warmed up');

    for (const [index, q] of left.entries()) {
      if (index) await sleep(PAUSE_MS);
      const at = new Date().toISOString();
      const { status, body, retryAfter, ms } = await call('/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ question: q.question }),
      });
      appendFileSync(path, JSON.stringify({ type: 'answer', id: q.id, at, status, ms, retryAfter, body }) + '\n');
      console.log(`question ${q.id}: ${status}, ${seconds(ms)}`);
    }
  } finally {
    await deleteUser();
  }
}

// --- The report ---------------------------------------------------------------

// Not the number of the law: 245 in «245-VIII».
const ARTICLE = String.raw`\d+(?:-\d+)?(?!\d|-?[IVX])`;
// "ст. 60", "статьи 16 и 17", "ст. 22, 18", "73-бап", "73-бабында".
const CITATION = new RegExp(
  String.raw`(?<!\p{L})(?:ст\.|стать\p{L}*|ба[пб]\p{L}*)\s*(${ARTICLE}(?:\s*(?:,|и|және)\s*${ARTICLE})*)` +
    String.raw`|(${ARTICLE})\s*-?\s*ба[пб]`,
  'giu',
);
const NO_ARTICLE =
  /не нашлось статьи|нет (?:подходящей )?статьи|в базе нет|в предоставленных статьях нет|в статьях нет|нет информации|не содержат|не регулирует|базада .{0,40}жоқ|сәйкес бап жоқ|баптарда .{0,40}жоқ/i;

// Articles named in the answer text: {law, article, lawFrom}. The law is the
// first one named after the number, up to the closing bracket or the next
// citation; if none is named there, it is the law of the base that has this
// article number (lawFrom: 'number').
function citedArticles(answer) {
  const matches = [...answer.matchAll(CITATION)];
  const cited = [];
  matches.forEach((m, i) => {
    const end = m.index + m[0].length;
    const next = i + 1 < matches.length ? matches[i + 1].index : answer.length;
    let tail = answer.slice(end, Math.min(next, end + 150));
    tail = tail.split(/[)\n]/)[0];
    const named = lawByWords(tail);
    for (const article of (m[1] ?? m[2]).split(/\s*(?:,|и|және)\s*/u)) {
      const law = named ?? lawOfArticle(article);
      if (!cited.some((c) => c.law === law && c.article === article)) {
        cited.push({ law, article, lawFrom: named ? 'text' : 'number' });
      }
    }
  });
  return cited;
}

const foundKey = (a) => {
  const law = lawByWords(a.law_name);
  return { law, article: a.article };
};
const same = (a, b) => a.law === b.law && a.article === b.article;
const label = (a) => `${a.law ? LAWS[a.law].short : '?'} ${a.article}`;
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const share = (part, all) => `${part} of ${all} (${all ? Math.round((100 * part) / all) : 0}%)`;

function report(path) {
  const questions = loadSet();
  const results = readResults(path);
  const answers = new Map(results.filter((r) => r.type === 'answer').map((r) => [r.id, r]));
  const rows = [];

  for (const q of questions) {
    const r = answers.get(q.id);
    if (!r) {
      rows.push({ q, missing: true });
      continue;
    }
    const answer = r.body?.answer ?? '';
    const cited = citedArticles(answer);
    const found = (r.body?.articles ?? []).map(foundKey);
    const admitsGap = r.status === 200 && NO_ARTICLE.test(answer);
    const row = {
      q,
      r,
      cited,
      found,
      admitsGap,
      disclaimer: (r.body?.disclaimer ?? '').includes(DISCLAIMER),
      sos: r.body?.sos ?? null,
      notInBase: cited.filter((c) => !c.law || !LAWS[c.law].articles.has(c.article)),
      notFound: cited.filter((c) => !found.some((f) => same(f, c))),
    };
    if (!q.outside) {
      row.groupsCited = q.expected.map((group) => group.some((e) => cited.some((c) => same(c, e))));
      row.groupsFound = q.expected.map((group) => group.some((e) => found.some((f) => same(f, e))));
      row.correct = r.status === 200 && (row.groupsCited.some(Boolean) || (q.gapAllowed && admitsGap));
    } else {
      row.correct = r.status === 200 && admitsGap && cited.length === 0;
    }
    rows.push(row);
  }

  console.log('| № | Lang | Status | Time, s | Expected | Named in the answer | Found by the search | Correct | Disclaimer | sos |');
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  for (const row of rows) {
    const { q } = row;
    const expected = q.outside ? '— (outside)' : q.expected.map((g) => g.map(label).join(' or ')).join(' and ');
    if (row.missing) {
      console.log(`| ${q.id} | ${q.language} | not asked | | ${expected} | | | | | |`);
      continue;
    }
    const cited = row.cited.map((c) => label(c) + (c.lawFrom === 'number' ? '*' : '')).join(', ') || (row.admitsGap ? 'no article (says so)' : '—');
    const found = row.found.map(label).join(', ') || '—';
    console.log(
      `| ${q.id} | ${q.language} | ${row.r.status} | ${(row.r.ms / 1000).toFixed(1)} | ${expected} | ${cited} | ${found} | ` +
        `${row.correct ? 'yes' : 'no'} | ${row.disclaimer ? 'yes' : 'no'} | ${row.sos ?? '—'} |`,
    );
  }
  console.log('\n* the law is not named next to the number; it is the law of the base with this article.\n');

  const main = rows.filter((row) => !row.q.outside && !row.missing);
  const outside = rows.filter((row) => row.q.outside && !row.missing);
  const correct = (list) => list.filter((row) => row.correct).length;
  const ru = main.filter((row) => row.q.language === 'ru');
  const kk = main.filter((row) => row.q.language === 'kk');
  const two = main.filter((row) => row.q.expected.length === 2);
  const all = [...main, ...outside];
  const times = all.filter((row) => row.r.status === 200).map((row) => row.r.ms);

  console.log(`Answered: ${main.length} of 30 and ${outside.length} of 5 outside the base.`);
  console.log(`Correct: ${share(correct(main), 30)}; Russian ${share(correct(ru), 26)}; Kazakh ${share(correct(kk), 4)}.`);
  console.log(
    `Two articles (${two.map((row) => row.q.id).join(', ')}): correct ${share(correct(two), two.length)}, ` +
      `both named ${two.filter((row) => row.groupsCited.every(Boolean)).length} of ${two.length}.`,
  );
  console.log(`Expected article found by the search: ${share(main.filter((row) => row.groupsFound.some(Boolean)).length, main.length)}.`);
  console.log(`Disclaimer: ${share(all.filter((row) => row.disclaimer).length, all.length)} (30 questions: ${share(main.filter((row) => row.disclaimer).length, main.length)}).`);
  console.log(`Outside the base, no article and says so: ${share(correct(outside), outside.length)}.`);
  if (times.length) {
    console.log(
      `Time of answers with status 200: median ${seconds(median(times))}, longest ${seconds(Math.max(...times))}, ` +
        `longer than ${SLOW_MS / 1000} s: ${times.filter((ms) => ms > SLOW_MS).length} of ${times.length}.`,
    );
  }
  const statuses = {};
  for (const row of all) statuses[row.r.status] = (statuses[row.r.status] ?? 0) + 1;
  console.log(`Statuses: ${Object.entries(statuses).map(([s, n]) => `${s}: ${n}`).join(', ')}.`);
  console.log(`sos = true: ${all.filter((row) => row.sos === true).map((row) => row.q.id).join(', ') || 'none'}.`);
  const extra = all.filter((row) => row.notInBase.length || row.notFound.length);
  for (const row of extra) {
    console.log(
      `Question ${row.q.id}: named but not in the base: ${row.notInBase.map(label).join(', ') || '—'}; ` +
        `named but not found by the search: ${row.notFound.map(label).join(', ') || '—'}.`,
    );
  }
}

const args = process.argv.slice(2);
if (args[0] === '--report' && args[1]) report(args[1]);
else if (args.length === 1 && !args[0].startsWith('--')) await run(args[0]);
else {
  console.error('Usage: node --env-file=.env scripts/eval-ai.mjs <results.jsonl>');
  console.error('       node scripts/eval-ai.mjs --report <results.jsonl>');
  process.exit(1);
}
