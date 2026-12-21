import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import { act } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import LawyerScreen from '../app/(platform)/lawyer';
import { type LawyerAnswer, LawyerError, SLOW_AFTER_MS } from '../lib/ai-lawyer';
import { lock, unlock } from '../lib/lock';

type Pending = { resolve: (answer: LawyerAnswer) => void; reject: (error: unknown) => void };

let mockPending: Pending[];
let mockRoutes: string[];
let mockWakeUps: number;

jest.mock('../lib/ai-lawyer', () => ({
  ...jest.requireActual<typeof import('../lib/ai-lawyer')>('../lib/ai-lawyer'),
  askLawyer: () => new Promise((resolve, reject) => mockPending.push({ resolve, reject })),
  wakeUp: () => {
    mockWakeUps += 1;
  },
}));

jest.mock('../lib/supabase', () => ({ supabase: {} }));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async () => null,
  setItem: async () => {},
}));

jest.mock('expo-router', () => ({
  router: { push: (route: string) => mockRoutes.push(route) },
}));

jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 0 }));

const INPUT = 'Вопрос';
const SEND = 'Спросить';
const SOS_TITLE = 'Если вам угрожает опасность, позвоните сейчас';

const ANSWER: LawyerAnswer = {
  answer: 'Ответ со ссылкой (ст. 73, КоАП РК)',
  articles: [
    { lawName: 'КоАП РК', article: '73' },
    { lawName: 'УК РК', article: '108-1' },
  ],
  disclaimer: 'Не является юридической консультацией.',
  sos: false,
};

let root: Root;

function texts(node: TestInstance = root.container): string[] {
  return node.children.flatMap((child) => (typeof child === 'string' ? [child] : texts(child)));
}

function text(): string {
  return texts().join('');
}

function labelled(label: string): TestInstance[] {
  return root.container.queryAll((node) => node.props.accessibilityLabel === label);
}

async function press(label: string) {
  const [button] = labelled(label);
  await act(async () => button.props.onClick({ stopPropagation: () => {} }));
}

async function type(value: string) {
  const [input] = labelled(INPUT);
  await act(async () => input.props.onChangeText(value));
}

async function askQuestion(value = 'Мой вопрос') {
  await type(value);
  await press(SEND);
}

async function answer(result: LawyerAnswer | LawyerError) {
  const pending = mockPending[mockPending.length - 1];
  await act(async () =>
    result instanceof LawyerError ? pending.reject(result) : pending.resolve(result),
  );
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // Also for the timer that lib/lock.ts starts after locking: a real one
  // would keep Jest's worker running after the last test.
  jest.useFakeTimers();
  mockPending = [];
  mockRoutes = [];
  mockWakeUps = 0;
  unlock();
  root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
  await act(async () => root.render(<LawyerScreen />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  lock();
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('opening the screen wakes the service', () => {
  expect(mockWakeUps).toBe(1);
});

test('the question field takes at most 1000 characters and counts them', async () => {
  const [input] = labelled(INPUT);
  expect(input.props.maxLength).toBe(1000);
  expect(text()).toContain('0 / 1000');
  await type('я'.repeat(1000));
  expect(text()).toContain('1000 / 1000');
});

test('under the field the AI lawyer is said to be for users over 18', () => {
  const all = texts();
  expect(all).toContain('AI-юрист для пользователей старше 18 лет');
  expect(all.indexOf('AI-юрист для пользователей старше 18 лет')).toBeGreaterThan(
    all.indexOf('0 / 1000'),
  );
});

test('an empty question cannot be sent', async () => {
  await type('   ');
  expect(labelled(SEND)[0].props.accessibilityState).toMatchObject({ disabled: true });
});

test('the answer shows the law and the number of every article, and the disclaimer', async () => {
  await askQuestion();
  expect(text()).toContain('Мой вопрос');
  expect(text()).toContain('AI-юрист отвечает…');
  // Cleared for the next question.
  expect(labelled(INPUT)[0].props.value).toBe('');

  await answer(ANSWER);
  expect(texts()).toEqual(
    expect.arrayContaining([ANSWER.answer, 'КоАП РК, ст. 73', 'УК РК, ст. 108-1', ANSWER.disclaimer]),
  );
  expect(text()).not.toContain(SOS_TITLE);
  // No links: nothing in the answer opens a browser.
  expect(root.container.queryAll((node) => String(node.props.href ?? '').includes('adilet'))).toEqual(
    [],
  );
});

test('a second question waits for the first answer', async () => {
  await askQuestion();
  await type('Второй вопрос');
  expect(labelled(SEND)[0].props.accessibilityState).toMatchObject({ disabled: true });
  await answer(ANSWER);
  expect(labelled(SEND)[0].props.accessibilityState).toMatchObject({ disabled: false });
});

test('with sos the emergency numbers and the way to SOS come above the answer', async () => {
  await askQuestion();
  await answer({ ...ANSWER, sos: true });
  const all = texts();
  expect(all.indexOf(SOS_TITLE)).toBeGreaterThan(-1);
  expect(all.indexOf(SOS_TITLE)).toBeLessThan(all.indexOf(ANSWER.answer));
  expect(labelled('Позвонить 112')).toHaveLength(1);

  await press('Открыть SOS');
  expect(mockRoutes).toEqual(['/sos']);
});

test.each(['too_long', 'rate_limit', 'unavailable'] as const)(
  'an error (%s) with sos still shows the emergency numbers',
  async (kind) => {
    await askQuestion();
    await answer(new LawyerError(kind, true));
    expect(text()).toContain(SOS_TITLE);
    expect(labelled('Угроза жизни')).toHaveLength(1);
  },
);

test('without internet the user is told at once and can retry', async () => {
  await askQuestion();
  await answer(new LawyerError('offline'));
  expect(text()).toContain('Нет подключения к интернету');
  expect(text()).not.toContain(SOS_TITLE);

  await press('Повторить');
  expect(mockPending).toHaveLength(2);
  await answer(ANSWER);
  expect(text()).toContain(ANSWER.answer);
  expect(text()).not.toContain('Нет подключения к интернету');
});

test('a question that is too long cannot be repeated as it is', async () => {
  await askQuestion();
  await answer(new LawyerError('too_long'));
  expect(text()).toContain('Сократите его до 1000 символов');
  expect(labelled('Повторить')).toHaveLength(0);
});

test('a slow answer says that the AI lawyer is starting', async () => {
  await askQuestion();
  await act(async () => jest.advanceTimersByTime(SLOW_AFTER_MS));
  expect(text()).toContain('AI-юрист запускается, это может занять до минуты.');
  await answer(ANSWER);
  expect(text()).not.toContain('запускается');
});

test('quick exit clears the chat', async () => {
  await askQuestion();
  await answer(ANSWER);
  await act(async () => lock());
  unlock();
  await act(async () => root.render(<LawyerScreen />));
  expect(text()).not.toContain('Мой вопрос');
  expect(text()).not.toContain(ANSWER.answer);
});
