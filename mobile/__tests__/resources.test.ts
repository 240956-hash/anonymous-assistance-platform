import { beforeEach, expect, jest, test } from '@jest/globals';

import { filterResources, type Resource, siteOf } from '../lib/resources';

type ResourcesModule = typeof import('../lib/resources');
type Answer = { data: unknown; error: { message: string } | null };

const mockStorage = new Map<string, string>();
let mockAnswer: () => Promise<Answer>;
// Every call that builds the request, so the test sees all that is sent.
let mockCalls: unknown[][];

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (key: string) => mockStorage.get(key) ?? null,
  setItem: async (key: string, value: string) => void mockStorage.set(key, value),
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      mockCalls.push(['from', table]);
      const query = {
        select: (columns: string) => {
          mockCalls.push(['select', columns]);
          return query;
        },
        eq: (column: string, value: unknown) => {
          mockCalls.push(['eq', column, value]);
          return query;
        },
        order: (column: string) => {
          mockCalls.push(['order', column]);
          return query;
        },
        // The query runs when it is awaited, as in supabase-js.
        then: (done: (answer: Answer) => void, failed: (error: unknown) => void) =>
          mockAnswer().then(done, failed),
      };
      return query;
    },
  },
}));

const PODCAST: Resource = {
  id: 'podcast',
  type: 'podcast',
  title: 'Тестовый подкаст',
  description: 'О чём подкаст.',
  url: 'https://www.example.kz/podcast?id=1',
  language: 'kk',
};
const BOOK: Resource = { ...PODCAST, id: 'book', type: 'book', title: 'Книга', language: 'ru' };
const ARTICLE: Resource = { ...BOOK, id: 'article', type: 'article', title: 'Статья' };
const ALL = [PODCAST, BOOK, ARTICLE];

const OFFLINE = async (): Promise<Answer> => {
  throw new TypeError('Network request failed');
};

function answer(data: unknown, error: Answer['error'] = null) {
  return async (): Promise<Answer> => ({ data, error });
}

// A fresh module each time, as after the app starts again.
async function shownAfterRefresh(): Promise<Resource[] | null | undefined> {
  let loaded: ResourcesModule | undefined;
  jest.isolateModules(() => {
    loaded = jest.requireActual<ResourcesModule>('../lib/resources');
  });
  await loaded!.refreshResources();
  return loaded!.getResources();
}

beforeEach(() => {
  mockStorage.clear();
  mockCalls = [];
  mockAnswer = answer([]);
});

test('the filter keeps one type, or all in the same order', () => {
  expect(filterResources(ALL, 'all')).toEqual(ALL);
  expect(filterResources(ALL, 'podcast')).toEqual([PODCAST]);
  expect(filterResources(ALL, 'book')).toEqual([BOOK]);
  expect(filterResources(ALL, 'article')).toEqual([ARTICLE]);
  expect(filterResources([BOOK], 'article')).toEqual([]);
});

test.each([
  ['https://www.gov.kz/situations/677/1395?lang=ru', 'gov.kz'],
  ['http://podcasts.apple.com', 'podcasts.apple.com'],
  ['https://example.kz?id=1', 'example.kz'],
])('the site of %s is %s', (url, site) => {
  expect(siteOf(url)).toBe(site);
});

test('the request asks for all published materials and holds nothing about the user', async () => {
  await shownAfterRefresh();
  expect(mockCalls).toEqual([
    ['from', 'resources'],
    ['select', 'id, type, title, description, url, language'],
    ['eq', 'is_published', true],
    ['order', 'type'],
    ['order', 'title'],
  ]);
});

test('downloaded materials open without internet after a restart', async () => {
  mockAnswer = answer(ALL);
  expect(await shownAfterRefresh()).toEqual(ALL);
  mockAnswer = OFFLINE;
  expect(await shownAfterRefresh()).toEqual(ALL);
});

test('a server error keeps the kept materials', async () => {
  mockStorage.set('resources', JSON.stringify([BOOK]));
  mockAnswer = answer(null, { message: 'permission denied for table resources' });
  expect(await shownAfterRefresh()).toEqual([BOOK]);
});

test('without internet and without kept materials there is nothing, and nothing is kept', async () => {
  mockAnswer = OFFLINE;
  expect(await shownAfterRefresh()).toBeNull();
  expect(mockStorage.size).toBe(0);
});

test('a material removed on the server disappears from the phone, up to the last one', async () => {
  mockStorage.set('resources', JSON.stringify(ALL));
  mockAnswer = answer([BOOK]);
  expect(await shownAfterRefresh()).toEqual([BOOK]);
  mockAnswer = answer([]);
  expect(await shownAfterRefresh()).toEqual([]);
  expect(mockStorage.get('resources')).toBe('[]');
});

test.each<[string, unknown]>([
  ['an unknown type', { ...PODCAST, type: 'video' }],
  ['no title', { ...PODCAST, title: ' ' }],
  ['no description', { ...PODCAST, description: null }],
  ['an unknown language', { ...PODCAST, language: 'de' }],
  ['no link', { ...PODCAST, url: null }],
  ['a link without a site', { ...PODCAST, url: 'https:///page' }],
  ['a link that opens another app', { ...PODCAST, url: 'intent://example.kz#Intent;end' }],
  ['a script instead of a link', { ...PODCAST, url: 'javascript:alert(1)' }],
  ['spaces in the link', { ...PODCAST, url: 'https://example.kz/a b' }],
  ['a link that is too long', { ...PODCAST, url: `https://example.kz/${'a'.repeat(500)}` }],
  ['no object', null],
])('a row with %s is skipped, also among the kept ones', async (_name, row) => {
  mockAnswer = answer([row, BOOK]);
  expect(await shownAfterRefresh()).toEqual([BOOK]);
  mockStorage.set('resources', JSON.stringify([row, ARTICLE]));
  mockAnswer = OFFLINE;
  expect(await shownAfterRefresh()).toEqual([ARTICLE]);
});

test('an answer that cannot be read does not replace the kept materials', async () => {
  mockStorage.set('resources', JSON.stringify([BOOK]));
  mockAnswer = answer([{ id: 1 }]);
  expect(await shownAfterRefresh()).toEqual([BOOK]);
  mockAnswer = answer('<html>');
  expect(await shownAfterRefresh()).toEqual([BOOK]);
});

test('broken kept data is ignored', async () => {
  mockStorage.set('resources', '{broken');
  mockAnswer = OFFLINE;
  expect(await shownAfterRefresh()).toBeNull();
});
