import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import type { ReactNode } from 'react';
import { act } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import type { Resource } from '../lib/resources';

type Answer = { data: unknown; error: null };

const mockStorage = new Map<string, string>();
let mockAnswer: () => Promise<Answer>;

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (key: string) => mockStorage.get(key) ?? null,
  setItem: async (key: string, value: string) => void mockStorage.set(key, value),
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ order: () => ({ order: () => mockAnswer() }) }) }),
    }),
  },
}));

// Loads everything the screen needs once, before the tests: compiled inside
// the first test it would use up its 5 s in CI (see
// help-points-screen.test.tsx).
void [ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View];
jest.requireActual('../app/(platform)/resources');

const PODCAST: Resource = {
  id: 'podcast',
  type: 'podcast',
  title: 'Тестовый подкаст',
  description: 'О чём подкаст.',
  url: 'https://www.podcast.example/show?id=1',
  language: 'kk',
};
const BOOK: Resource = {
  id: 'book',
  type: 'book',
  title: 'Тестовая книга',
  description: 'О чём книга.',
  url: 'https://book.example/catalog/1',
  language: 'ru',
};
const ARTICLE: Resource = {
  id: 'article',
  type: 'article',
  title: 'Тестовая статья',
  description: 'О чём статья.',
  url: 'https://article.example/',
  language: 'ru',
};
const ALL = [PODCAST, BOOK, ARTICLE];

const OFFLINE = async (): Promise<Answer> => {
  throw new TypeError('Network request failed');
};

let root: Root;
let opened: string[];

function texts(node: TestInstance = root.container): string[] {
  return node.children.flatMap((child) => (typeof child === 'string' ? [child] : texts(child)));
}

function screen(): string {
  return texts().join('\n');
}

function labelled(label: string): TestInstance[] {
  return root.container.queryAll((node) => node.props.accessibilityLabel === label);
}

async function press(label: string) {
  const [button] = labelled(label);
  await act(async () => button.props.onClick({ stopPropagation: () => {} }));
}

// The titles of the materials in the order of the screen.
function titles(): string[] {
  return texts().filter((text) => ALL.some(({ title }) => title === text));
}

// A fresh screen and store each time, as after the app starts again. React and
// React Native stay the ones of this file, which renders the screen.
async function show() {
  let Screen: () => ReactNode = () => null;
  const react = jest.requireActual('react');
  const reactNative = jest.requireActual('react-native');
  jest.isolateModules(() => {
    jest.doMock('react', () => react);
    jest.doMock('react-native', () => reactNative);
    Screen = jest.requireActual<{ default: () => ReactNode }>('../app/(platform)/resources')
      .default;
  });
  await act(async () => root.render(<Screen />));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockStorage.clear();
  mockAnswer = async () => ({ data: ALL, error: null });
  opened = [];
  jest.spyOn(Linking, 'openURL').mockImplementation(async (url) => void opened.push(url));
  root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
});

afterEach(async () => {
  await act(async () => root.unmount());
  jest.restoreAllMocks();
});

test('every material has its type, language, description and site', async () => {
  await show();
  expect(titles()).toEqual(['Тестовый подкаст', 'Тестовая книга', 'Тестовая статья']);
  expect(screen()).toContain('Подкаст на казахском');
  expect(screen()).toContain('Книга на русском');
  expect(screen()).toContain('Статья на русском');
  expect(screen()).toContain('О чём подкаст.');
  expect(labelled('Открыть сайт podcast.example')).toHaveLength(1);
});

test('the filter shows one type and then all again', async () => {
  await show();
  await press('Подкасты');
  expect(titles()).toEqual(['Тестовый подкаст']);
  await press('Книги');
  expect(titles()).toEqual(['Тестовая книга']);
  expect(labelled('Книги')[0].props.accessibilityState).toMatchObject({ checked: true });
  expect(labelled('Все')[0].props.accessibilityState).toMatchObject({ checked: false });
  await press('Статьи');
  expect(titles()).toEqual(['Тестовая статья']);
  await press('Все');
  expect(titles()).toHaveLength(3);
});

test('a type without materials says so', async () => {
  mockAnswer = async () => ({ data: [BOOK], error: null });
  await show();
  await press('Статьи');
  expect(titles()).toEqual([]);
  expect(screen()).toContain('В этом разделе пока нет материалов');
});

test('a link opens only after the warning is confirmed', async () => {
  await show();
  await press('Открыть сайт book.example');
  expect(opened).toEqual([]);
  expect(screen()).toContain('откроется в браузере и останется в его истории');
  expect(screen()).toContain('Платформа при этом закроется');
  expect(screen()).toContain('снова введите код');
  await press('Открыть в браузере');
  expect(opened).toEqual(['https://book.example/catalog/1']);
  expect(screen()).not.toContain('останется в его истории');
});

test('a cancelled warning opens nothing and keeps the filter', async () => {
  await show();
  await press('Книги');
  await press('Открыть сайт book.example');
  await press('Отмена');
  expect(opened).toEqual([]);
  expect(screen()).not.toContain('останется в его истории');
  expect(titles()).toEqual(['Тестовая книга']);
});

test('a phone that cannot open the link says so', async () => {
  await show();
  jest.mocked(Linking.openURL).mockRejectedValue(new Error('no browser'));
  await press('Открыть сайт book.example');
  await press('Открыть в браузере');
  expect(texts().join('')).toContain('Не удалось открыть ссылку');
  expect(screen()).not.toContain('подключение к интернету');
});

test('without internet the kept materials open without an error', async () => {
  mockStorage.set('resources', JSON.stringify(ALL));
  mockAnswer = OFFLINE;
  await show();
  expect(titles()).toHaveLength(3);
  expect(screen()).not.toContain('Не удалось');
});

test('without internet and kept materials there is a message and a retry', async () => {
  mockAnswer = OFFLINE;
  await show();
  expect(screen()).toContain('Не удалось загрузить материалы');
  mockAnswer = async () => ({ data: ALL, error: null });
  await press('Загрузить ещё раз');
  expect(titles()).toHaveLength(3);
});

test('an empty list is not an error', async () => {
  mockAnswer = async () => ({ data: [], error: null });
  await show();
  expect(screen()).toContain('Сейчас в списке нет материалов');
  expect(screen()).not.toContain('Не удалось');
});
