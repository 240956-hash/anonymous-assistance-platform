import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { type LawyerAnswer, LawyerError, SLOW_AFTER_MS } from '../lib/ai-lawyer';
import { ask, getLawyerChat, isWaiting, retry } from '../lib/lawyer-chat';
import { lock, unlock } from '../lib/lock';

type Pending = {
  question: string;
  signal?: AbortSignal;
  resolve: (answer: LawyerAnswer) => void;
  reject: (error: unknown) => void;
};

// Questions on their way, oldest first.
let mockPending: Pending[];

jest.mock('../lib/ai-lawyer', () => ({
  ...jest.requireActual<typeof import('../lib/ai-lawyer')>('../lib/ai-lawyer'),
  askLawyer: (question: string, signal?: AbortSignal) =>
    new Promise((resolve, reject) => mockPending.push({ question, signal, resolve, reject })),
}));

jest.mock('../lib/supabase', () => ({ supabase: {} }));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
}));

const ANSWER: LawyerAnswer = {
  answer: 'Ответ',
  articles: [{ lawName: 'КоАП РК', article: '73' }],
  disclaimer: 'Не является юридической консультацией.',
  sos: false,
};

// Lets the awaited answer reach the chat.
async function settle() {
  for (let i = 0; i < 5; i += 1) {
    await Promise.resolve();
  }
}

beforeEach(() => {
  jest.useFakeTimers();
  mockPending = [];
  unlock();
});

afterEach(() => {
  lock();
  jest.useRealTimers();
});

test('a question waits, then gets its answer', async () => {
  const asked = ask('  Вопрос  ');
  expect(getLawyerChat()).toMatchObject([{ question: 'Вопрос', state: 'waiting', answer: null }]);
  expect(isWaiting()).toBe(true);

  mockPending[0].resolve(ANSWER);
  await asked;
  expect(getLawyerChat()).toMatchObject([{ state: 'answered', answer: ANSWER, slow: false }]);
  expect(isWaiting()).toBe(false);
});

test(`after ${SLOW_AFTER_MS / 1000} s without an answer the service is said to be starting`, async () => {
  const asked = ask('Вопрос');
  jest.advanceTimersByTime(SLOW_AFTER_MS - 1);
  expect(getLawyerChat()[0].slow).toBe(false);
  jest.advanceTimersByTime(1);
  expect(getLawyerChat()[0].slow).toBe(true);

  mockPending[0].resolve(ANSWER);
  await asked;
  expect(getLawyerChat()[0]).toMatchObject({ state: 'answered', slow: false });
});

test('a fast answer is never called slow', async () => {
  const asked = ask('Вопрос');
  mockPending[0].resolve(ANSWER);
  await asked;
  jest.advanceTimersByTime(SLOW_AFTER_MS * 2);
  expect(getLawyerChat()[0].slow).toBe(false);
});

test('one question at a time', async () => {
  const asked = ask('Первый');
  await ask('Второй');
  expect(getLawyerChat()).toHaveLength(1);
  expect(mockPending).toHaveLength(1);
  mockPending[0].resolve(ANSWER);
  await asked;
});

test('an error with sos is kept in the turn, and the question can be sent again', async () => {
  const asked = ask('Вопрос');
  mockPending[0].reject(new LawyerError('unavailable', true));
  await asked;
  const [turn] = getLawyerChat();
  expect(turn.state).toBe('failed');
  expect(turn.error).toMatchObject({ kind: 'unavailable', sos: true });

  const again = retry(turn.id);
  expect(getLawyerChat()[0]).toMatchObject({ state: 'waiting', error: null });
  expect(mockPending[1].question).toBe('Вопрос');
  mockPending[1].resolve({ ...ANSWER, sos: true });
  await again;
  expect(getLawyerChat()[0]).toMatchObject({ state: 'answered', answer: { sos: true } });
});

test('an unexpected error is a server error', async () => {
  const asked = ask('Вопрос');
  mockPending[0].reject(new Error('Unexpected'));
  await asked;
  expect(getLawyerChat()[0].error?.kind).toBe('server');
});

test('quick exit clears the history', async () => {
  const asked = ask('Вопрос');
  mockPending[0].resolve(ANSWER);
  await asked;
  expect(getLawyerChat()).toHaveLength(1);

  lock();
  expect(getLawyerChat()).toEqual([]);
});

test('locking stops the question on its way, and its late answer is dropped', async () => {
  const asked = ask('Вопрос');
  const [pending] = mockPending;
  lock();
  expect(pending.signal?.aborted).toBe(true);
  expect(getLawyerChat()).toEqual([]);
  expect(isWaiting()).toBe(false);

  pending.resolve(ANSWER);
  await asked;
  await settle();
  jest.advanceTimersByTime(SLOW_AFTER_MS);
  expect(getLawyerChat()).toEqual([]);

  // The next visit starts empty and can ask again.
  unlock();
  const next = ask('Новый вопрос');
  expect(getLawyerChat()).toMatchObject([{ question: 'Новый вопрос' }]);
  mockPending[1].resolve(ANSWER);
  await next;
});

test('while the platform is locked nothing is asked', async () => {
  lock();
  await ask('Вопрос');
  expect(getLawyerChat()).toEqual([]);
  expect(mockPending).toHaveLength(0);
});

test('the chat is never written to the phone', async () => {
  const asked = ask('Вопрос');
  mockPending[0].resolve(ANSWER);
  await asked;
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
});
