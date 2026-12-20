import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { getNetworkStateAsync } from 'expo-network';

import { supabase } from './supabase';

// The AI lawyer (AAP-73): POST /ask of ai-service, see ai-service/README.md,
// «AI lawyer API». Questions, answers and the token are never logged, and
// the errors here are fixed strings, so neither gets into a message.

// The service counts the trimmed question; the field allows no more.
export const MAX_QUESTION_LENGTH = 1000;

// Shown under every answer, also if the service sends none.
export const DISCLAIMER = 'Не является юридической консультацией.';

// The free Render plan sleeps after 15 minutes without requests, and the
// first request after that waits 50 s and more for the service to start. Up
// to 13 s more go to the LLM.
export const REQUEST_TIMEOUT_MS = 90_000;
// After this long without an answer the screen says that the service is
// starting.
export const SLOW_AFTER_MS = 5000;

export type Article = {
  lawName: string;
  // The number, such as "73" or "73-1".
  article: string;
};

export type LawyerAnswer = {
  answer: string;
  // Without repeats: the service may send several parts of one article.
  articles: Article[];
  disclaimer: string;
  // A threat to life: the screen shows the emergency numbers.
  sos: boolean;
};

//   offline:     no network, the request was not sent;
//   network:     the request failed on the way;
//   timeout:     no answer in REQUEST_TIMEOUT_MS;
//   auth:        no session, or the service did not accept it (401);
//   too_long:    over MAX_QUESTION_LENGTH (413);
//   invalid:     an empty or unreadable question (422);
//   rate_limit:  too many questions (429);
//   unavailable: the service or the LLM is down for now (503);
//   server:      any other answer.
export type LawyerErrorKind =
  | 'offline'
  | 'network'
  | 'timeout'
  | 'auth'
  | 'too_long'
  | 'invalid'
  | 'rate_limit'
  | 'unavailable'
  | 'server';

export class LawyerError extends Error {
  readonly kind: LawyerErrorKind;
  // The service checks the question for a threat to life before anything
  // else, so a refusal may still say that the user is in danger.
  readonly sos: boolean;
  // From Retry-After with 429: in how many seconds to ask again.
  readonly retryAfter: number | null;

  constructor(kind: LawyerErrorKind, sos = false, retryAfter: number | null = null) {
    super(`AI lawyer: ${kind}`);
    this.name = 'LawyerError';
    this.kind = kind;
    this.sos = sos;
    this.retryAfter = retryAfter;
  }
}

// Whether the same question may get an answer if it is sent again.
export function canRetry(error: LawyerError): boolean {
  return !['too_long', 'invalid'].includes(error.kind);
}

// For the user: what happened and what to do.
export function errorText(error: LawyerError): string {
  switch (error.kind) {
    case 'offline':
      return 'Нет подключения к интернету. Вопрос не отправлен. Проверьте связь и попробуйте ещё раз.';
    case 'network':
      return 'Не удалось связаться с AI-юристом. Проверьте подключение к интернету и попробуйте ещё раз.';
    case 'timeout':
      return 'AI-юрист не ответил вовремя. Попробуйте ещё раз.';
    case 'auth':
      return 'Не удалось подтвердить вход. Нажмите «Выход», откройте платформу снова и повторите вопрос.';
    case 'too_long':
      return `Вопрос слишком длинный. Сократите его до ${MAX_QUESTION_LENGTH} символов.`;
    case 'invalid':
      return 'Вопрос не удалось прочитать. Напишите его ещё раз.';
    case 'rate_limit':
      return `Слишком много вопросов подряд. ${waitText(error.retryAfter)}`;
    case 'unavailable':
      return 'AI-юрист сейчас недоступен. Попробуйте через минуту.';
    case 'server':
      return 'AI-юрист ответил с ошибкой. Попробуйте ещё раз.';
  }
}

function waitText(seconds: number | null): string {
  if (seconds === null) {
    return 'Попробуйте позже.';
  }
  if (seconds < 60) {
    return 'Попробуйте снова через минуту.';
  }
  return `Попробуйте снова через ${Math.ceil(seconds / 60)} мин.`;
}

function serviceUrl(): string {
  const url = process.env.EXPO_PUBLIC_AI_SERVICE_URL;
  if (!url) {
    throw new Error('Set EXPO_PUBLIC_AI_SERVICE_URL in mobile/.env');
  }
  return url.replace(/\/+$/, '');
}

// Without network a request is not sent at all: the answer is known at once.
// If the state cannot be read, the request tries anyway.
async function isOffline(): Promise<boolean> {
  try {
    const { isConnected, isInternetReachable } = await getNetworkStateAsync();
    return isConnected === false || isInternetReachable === false;
  } catch {
    return false;
  }
}

// Asks the AI lawyer. Throws LawyerError; the signal stops the request, for
// example after quick exit, and then the error does not matter.
export async function askLawyer(question: string, signal?: AbortSignal): Promise<LawyerAnswer> {
  const text = question.trim();
  if (text === '') {
    throw new LawyerError('invalid');
  }
  if (text.length > MAX_QUESTION_LENGTH) {
    throw new LawyerError('too_long');
  }
  if (await isOffline()) {
    throw new LawyerError('offline');
  }

  // Refreshes the token first if it has expired.
  const { data, error } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    // An expired session that could not be refreshed for lack of internet.
    throw new LawyerError(error && isAuthRetryableFetchError(error) ? 'network' : 'auth');
  }

  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(`${serviceUrl()}/ask`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ question: text }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    body = await readJson(response);
  } catch {
    // The error itself is not passed on: it may hold the address.
    throw new LawyerError(timeout.aborted ? 'timeout' : 'network');
  }

  if (response.ok) {
    return parseAnswer(body);
  }
  throw responseError(response, body);
}

// Null for a body that is not JSON, such as the page of a proxy.
async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function responseError(response: Response, body: unknown): LawyerError {
  const sos = (body as { sos?: unknown } | null)?.sos === true;
  switch (response.status) {
    case 401:
      return new LawyerError('auth', sos);
    case 413:
      return new LawyerError('too_long', sos);
    case 422:
      return new LawyerError('invalid', sos);
    case 429:
      return new LawyerError('rate_limit', sos, parseRetryAfter(response.headers.get('Retry-After')));
    case 503:
      return new LawyerError('unavailable', sos);
    default:
      return new LawyerError('server', sos);
  }
}

// Seconds; the service never sends the date form.
export function parseRetryAfter(value: string | null): number | null {
  if (value === null || !/^\s*\d+\s*$/.test(value)) {
    return null;
  }
  return Number(value);
}

// Checks the answer of /ask. Throws LawyerError('server') if there is no
// answer text; a broken article is left out.
export function parseAnswer(body: unknown): LawyerAnswer {
  const value = body as Record<string, unknown> | null;
  const sos = value?.sos === true;
  const answer = typeof value?.answer === 'string' ? value.answer.trim() : '';
  if (answer === '') {
    throw new LawyerError('server', sos);
  }
  const disclaimer =
    typeof value?.disclaimer === 'string' && value.disclaimer.trim() !== ''
      ? value.disclaimer.trim()
      : DISCLAIMER;
  return { answer, articles: parseArticles(value?.articles), disclaimer, sos };
}

function parseArticles(value: unknown): Article[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  const articles: Article[] = [];
  for (const item of value) {
    const lawName = typeof item?.law_name === 'string' ? item.law_name.trim() : '';
    const article = typeof item?.article === 'string' ? item.article.trim() : '';
    const key = `${lawName}\n${article}`;
    if (lawName !== '' && article !== '' && !seen.has(key)) {
      seen.add(key);
      articles.push({ lawName, article });
    }
  }
  return articles;
}

// Wakes the service while the user types the question, so the answer comes
// sooner. Needs no token and sends nothing about the user. The result does
// not matter.
export function wakeUp(): void {
  try {
    fetch(`${serviceUrl()}/warmup`, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }).then(
      (response) => response.text().catch(() => {}),
      () => {},
    );
  } catch {
    // No address set: the question shows the error.
  }
}
