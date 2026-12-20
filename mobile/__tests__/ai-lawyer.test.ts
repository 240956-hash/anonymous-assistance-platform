import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';

import {
  askLawyer,
  canRetry,
  DISCLAIMER,
  errorText,
  LawyerError,
  type LawyerErrorKind,
  MAX_QUESTION_LENGTH,
  parseAnswer,
  parseRetryAfter,
  REQUEST_TIMEOUT_MS,
} from '../lib/ai-lawyer';

type NetworkState = { isConnected?: boolean; isInternetReachable?: boolean };

let mockNetwork: NetworkState;
let mockToken: string | null;

jest.mock('expo-network', () => ({
  getNetworkStateAsync: async () => mockNetwork,
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({
        data: { session: mockToken ? { access_token: mockToken } : null },
        error: null,
      }),
    },
  },
}));

const SERVICE = 'https://lawyer.test';
const QUESTION = 'Вопрос для теста';
const TOKEN = 'token-of-the-session';

const ANSWER = {
  answer: 'Ответ (ст. 73, КоАП РК)',
  articles: [
    { law_name: 'КоАП РК', article: '73', title: 'Т', url: 'https://adilet.zan.kz/1', edition_date: null },
    // A second part of the same article.
    { law_name: 'КоАП РК', article: '73', title: 'Т', url: 'https://adilet.zan.kz/1', edition_date: null },
    { law_name: 'УК РК', article: '108-1', title: 'Т', url: 'https://adilet.zan.kz/2', edition_date: null },
    // Broken: no number.
    { law_name: 'УК РК', title: 'Т' },
  ],
  disclaimer: 'Не является юридической консультацией.',
  sos: false,
};

type Call = { url: string; init: RequestInit };
let calls: Call[];
let fetchMock: jest.Mock<(url: string, init: RequestInit) => Promise<Response>>;
const consoleCalls: unknown[][] = [];

function reply(status: number, body: unknown, headers: Record<string, string> = {}) {
  fetchMock.mockImplementation(async (url, init) => {
    calls.push({ url, init });
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    return new Response(text, { status, headers });
  });
}

async function failure(question = QUESTION): Promise<LawyerError> {
  try {
    await askLawyer(question);
  } catch (error) {
    expect(error).toBeInstanceOf(LawyerError);
    return error as LawyerError;
  }
  throw new Error('askLawyer did not fail');
}

beforeEach(() => {
  process.env.EXPO_PUBLIC_AI_SERVICE_URL = `${SERVICE}/`;
  mockNetwork = { isConnected: true, isInternetReachable: true };
  mockToken = TOKEN;
  calls = [];
  fetchMock = jest.fn();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  consoleCalls.length = 0;
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    jest.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      consoleCalls.push(args);
    });
  }
});

afterEach(() => {
  // Neither the question, the answer nor the token is ever logged.
  expect(consoleCalls).toEqual([]);
  jest.restoreAllMocks();
});

describe('an answer', () => {
  test('the question goes to /ask with the session token, and the answer is read', async () => {
    reply(200, ANSWER);
    const answer = await askLawyer(`  ${QUESTION}  `);

    expect(calls).toHaveLength(1);
    const [{ url, init }] = calls;
    expect(url).toBe(`${SERVICE}/ask`);
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(init.body as string)).toEqual({ question: QUESTION });

    expect(answer).toEqual({
      answer: ANSWER.answer,
      articles: [
        { lawName: 'КоАП РК', article: '73' },
        { lawName: 'УК РК', article: '108-1' },
      ],
      disclaimer: ANSWER.disclaimer,
      sos: false,
    });
  });

  test('a threat to life in the question comes as sos', async () => {
    reply(200, { ...ANSWER, sos: true });
    expect((await askLawyer(QUESTION)).sos).toBe(true);
  });

  test('without a disclaimer from the service the app adds its own', () => {
    const answer = parseAnswer({ answer: 'Ответ', articles: null });
    expect(answer.disclaimer).toBe(DISCLAIMER);
    expect(answer.articles).toEqual([]);
    expect(answer.sos).toBe(false);
  });

  test('a reply without the answer text is a server error, and keeps sos', async () => {
    reply(200, { articles: [], sos: true });
    const error = await failure();
    expect(error.kind).toBe('server');
    expect(error.sos).toBe(true);
  });

  test('a page that is not JSON is a server error', async () => {
    reply(502, '<html>Bad gateway</html>');
    expect((await failure()).kind).toBe('server');
  });
});

describe('errors of the service', () => {
  test.each<[number, LawyerErrorKind]>([
    [401, 'auth'],
    [413, 'too_long'],
    [422, 'invalid'],
    [429, 'rate_limit'],
    [503, 'unavailable'],
    [500, 'server'],
  ])('%i is %s', async (status, kind) => {
    reply(status, { detail: 'Текст сервиса' });
    const error = await failure();
    expect(error.kind).toBe(kind);
    expect(error.sos).toBe(false);
    // The app's own words, not the server's.
    expect(errorText(error)).not.toContain('Текст сервиса');
  });

  // The service checks for a threat to life before it refuses.
  test.each([413, 429, 503])('%i still brings sos', async (status) => {
    reply(status, { detail: 'Текст сервиса', sos: true });
    expect((await failure()).sos).toBe(true);
  });

  test('429 says when to ask again', async () => {
    reply(429, { detail: 'Слишком много', sos: false }, { 'Retry-After': '120' });
    const error = await failure();
    expect(error.retryAfter).toBe(120);
    expect(errorText(error)).toBe('Слишком много вопросов подряд. Попробуйте снова через 2 мин.');
  });

  test('Retry-After is read only as seconds', () => {
    expect(parseRetryAfter('45')).toBe(45);
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter('Wed, 21 Oct 2026 07:28:00 GMT')).toBeNull();
    expect(errorText(new LawyerError('rate_limit'))).toContain('Попробуйте позже.');
    expect(errorText(new LawyerError('rate_limit', false, 30))).toContain('через минуту');
  });

  test('a question that is too long or empty is not worth repeating', () => {
    expect(canRetry(new LawyerError('too_long'))).toBe(false);
    expect(canRetry(new LawyerError('invalid'))).toBe(false);
    expect(canRetry(new LawyerError('unavailable'))).toBe(true);
    expect(canRetry(new LawyerError('offline'))).toBe(true);
  });

  test('an error holds neither the question nor the token', async () => {
    reply(503, { detail: 'x', sos: false });
    const error = await failure();
    expect(error.message).not.toContain(QUESTION);
    expect(error.message).not.toContain(TOKEN);
  });
});

describe('before the request', () => {
  test.each<NetworkState>([
    { isConnected: false, isInternetReachable: false },
    { isConnected: true, isInternetReachable: false },
  ])('without internet (%o) nothing is sent', async (state) => {
    mockNetwork = state;
    reply(200, ANSWER);
    const error = await failure();
    expect(error.kind).toBe('offline');
    expect(errorText(error)).toContain('Нет подключения к интернету');
    expect(calls).toHaveLength(0);
  });

  test('an unknown reachability does not stop the request', async () => {
    mockNetwork = { isConnected: true };
    reply(200, ANSWER);
    await askLawyer(QUESTION);
    expect(calls).toHaveLength(1);
  });

  test(`over ${MAX_QUESTION_LENGTH} characters nothing is sent`, async () => {
    reply(200, ANSWER);
    expect((await failure('я'.repeat(MAX_QUESTION_LENGTH + 1))).kind).toBe('too_long');
    expect(calls).toHaveLength(0);
  });

  test(`exactly ${MAX_QUESTION_LENGTH} characters are sent`, async () => {
    reply(200, ANSWER);
    await askLawyer('я'.repeat(MAX_QUESTION_LENGTH));
    expect(calls).toHaveLength(1);
  });

  test('an empty question is not sent', async () => {
    reply(200, ANSWER);
    expect((await failure('   ')).kind).toBe('invalid');
    expect(calls).toHaveLength(0);
  });

  test('without a session nothing is sent', async () => {
    mockToken = null;
    reply(200, ANSWER);
    expect((await failure()).kind).toBe('auth');
    expect(calls).toHaveLength(0);
  });
});

describe('on the way', () => {
  test('a failed request is a network error', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    expect((await failure()).kind).toBe('network');
  });

  test(`no answer in ${REQUEST_TIMEOUT_MS / 1000} s is a timeout`, async () => {
    // Stands in for AbortSignal.timeout: aborted by the test.
    const timer = new AbortController();
    const timeout = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(timer.signal);
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        }),
    );
    const asked = failure();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(timeout).toHaveBeenCalledWith(REQUEST_TIMEOUT_MS);
    timer.abort();
    expect((await asked).kind).toBe('timeout');
  });

  test('the caller can stop the request', async () => {
    const stop = new AbortController();
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        }),
    );
    const asked = askLawyer(QUESTION, stop.signal).catch((error: unknown) => error);
    await new Promise((resolve) => setTimeout(resolve, 0));
    stop.abort();
    expect(await asked).toBeInstanceOf(LawyerError);
  });
});
