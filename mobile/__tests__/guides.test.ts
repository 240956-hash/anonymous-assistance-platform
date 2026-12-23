import { beforeEach, expect, jest, test } from '@jest/globals';

import { BUNDLED_GUIDES } from '../lib/bundled-guides';
import type * as GuidesModule from '../lib/guides';

// Jest gives every test file its folder; the app has no Node types.
declare const __dirname: string;
const { readFileSync } = jest.requireActual<{
  readFileSync: (path: string, encoding: 'utf8') => string;
}>('fs');
const { join } = jest.requireActual<{ join: (...parts: string[]) => string }>('path');

type Answer = { data: unknown; error: { message: string } | null };

const mockStorage = new Map<string, string>();
// What the next request gets: an answer, or a thrown error as without
// internet.
let mockAnswer: () => Promise<Answer>;
let mockQueries: { table: string; columns: string; filters: [string, unknown][] }[];

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (key: string) => mockStorage.get(key) ?? null,
  setItem: async (key: string, value: string) => void mockStorage.set(key, value),
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => ({
      select: (columns: string) => {
        const query = { table, columns, filters: [] as [string, unknown][] };
        mockQueries.push(query);
        const filter = {
          eq: (column: string, value: unknown) => {
            query.filters.push([column, value]);
            return query.filters.length === 2 ? mockAnswer() : filter;
          },
        };
        return filter;
      },
    }),
  },
}));

const OFFLINE = async (): Promise<Answer> => {
  throw new TypeError('Network request failed');
};

const NEW_GUIDE = {
  situation: 'locked_in',
  steps: ['Новый шаг 1.', 'Новый шаг 2.', 'Новый шаг 3.'],
  source: 'Новый источник',
};

function answer(data: unknown, error: Answer['error'] = null) {
  return async (): Promise<Answer> => ({ data, error });
}

// A fresh module each time, as after the app starts again.
function guidesModule(): typeof GuidesModule {
  let loaded: typeof GuidesModule | undefined;
  jest.isolateModules(() => {
    loaded = jest.requireActual<typeof GuidesModule>('../lib/guides');
  });
  return loaded!;
}

// The guides the screen shows after the download.
async function shownAfterRefresh(): Promise<GuidesModule.Guides> {
  const guides = guidesModule();
  await guides.refreshGuides();
  return guides.getGuides();
}

beforeEach(() => {
  mockStorage.clear();
  mockQueries = [];
  mockAnswer = answer([]);
});

// The steps and sources of the migration of AAP-55, with '' as '.
function migrationGuides(): Record<string, { steps: string[]; source: string }> {
  const sql = readFileSync(
    join(__dirname, '../../supabase/migrations/20261222130000_guides_content.sql'),
    'utf8',
  );
  const literal = String.raw`'((?:[^']|'')*)'`;
  const row = new RegExp(
    String.raw`\(\s*${literal},\s*'ru',\s*array\[([\s\S]*?)\],\s*${literal},\s*true\s*\)`,
    'g',
  );
  const unquote = (text: string) => text.replaceAll("''", "'");
  const guides: Record<string, { steps: string[]; source: string }> = {};
  for (const [, situation, steps, source] of sql.matchAll(row)) {
    guides[situation] = {
      steps: [...steps.matchAll(new RegExp(literal, 'g'))].map(([, step]) => unquote(step)),
      source: unquote(source),
    };
  }
  return guides;
}

test('the built-in guides are the published texts of AAP-55', () => {
  const published = migrationGuides();
  expect(Object.keys(published)).toHaveLength(5);
  expect(BUNDLED_GUIDES).toEqual(published);
});

test('every built-in guide has 3 to 7 steps and a source', () => {
  const { SITUATIONS } = guidesModule();
  expect(Object.keys(BUNDLED_GUIDES).sort()).toEqual([...SITUATIONS].sort());
  for (const { steps, source } of Object.values(BUNDLED_GUIDES)) {
    expect(steps.length).toBeGreaterThanOrEqual(3);
    expect(steps.length).toBeLessThanOrEqual(7);
    expect(source.length).toBeGreaterThan(0);
  }
});

test('before any download the built-in guides are shown', () => {
  expect(guidesModule().getGuides()).toEqual(BUNDLED_GUIDES);
});

test('the first start without internet shows the built-in guides and keeps nothing', async () => {
  mockAnswer = OFFLINE;
  expect(await shownAfterRefresh()).toEqual(BUNDLED_GUIDES);
  expect(mockStorage.size).toBe(0);
});

test('a server error is treated like no internet', async () => {
  mockAnswer = answer(null, { message: 'permission denied for table guides' });
  expect(await shownAfterRefresh()).toEqual(BUNDLED_GUIDES);
  expect(mockStorage.size).toBe(0);
});

test('only published Russian guides are asked for', async () => {
  await shownAfterRefresh();
  expect(mockQueries).toEqual([
    {
      table: 'guides',
      columns: 'situation, steps, source',
      filters: [
        ['language', 'ru'],
        ['is_published', true],
      ],
    },
  ]);
});

test('downloaded guides are shown and kept on the phone', async () => {
  mockAnswer = answer([NEW_GUIDE]);
  const shown = await shownAfterRefresh();
  expect(shown.locked_in).toEqual({ steps: NEW_GUIDE.steps, source: NEW_GUIDE.source });
  // The others come from the built-in copy.
  expect(shown.abuser_nearby).toEqual(BUNDLED_GUIDES.abuser_nearby);
  expect(JSON.parse(mockStorage.get('guides')!)).toEqual([NEW_GUIDE]);
});

test('kept guides are shown after a restart without internet', async () => {
  mockAnswer = answer([NEW_GUIDE]);
  await shownAfterRefresh();
  mockAnswer = OFFLINE;
  const shown = await shownAfterRefresh();
  expect(shown.locked_in.steps).toEqual(NEW_GUIDE.steps);
  expect(JSON.parse(mockStorage.get('guides')!)).toEqual([NEW_GUIDE]);
});

test('kept guides are shown before the download ends', async () => {
  mockStorage.set('guides', JSON.stringify([NEW_GUIDE]));
  let finish!: (value: Answer) => void;
  mockAnswer = () => new Promise<Answer>((resolve) => (finish = resolve));
  const guides = guidesModule();
  const refresh = guides.refreshGuides();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(guides.getGuides().locked_in.steps).toEqual(NEW_GUIDE.steps);
  finish({ data: [], error: null });
  await refresh;
  // The server no longer publishes it: the built-in copy is shown.
  expect(guides.getGuides()).toEqual(BUNDLED_GUIDES);
});

test.each<[string, unknown]>([
  ['an unknown situation', { ...NEW_GUIDE, situation: 'other' }],
  ['two steps', { ...NEW_GUIDE, steps: ['1', '2'] }],
  ['eight steps', { ...NEW_GUIDE, steps: Array(8).fill('Шаг') }],
  ['an empty step', { ...NEW_GUIDE, steps: ['1', ' ', '3'] }],
  ['no source', { ...NEW_GUIDE, source: '' }],
  ['steps that are not text', { ...NEW_GUIDE, steps: [1, 2, 3] }],
  ['null', null],
])('a downloaded guide with %s is ignored', async (_name, row) => {
  mockAnswer = answer([row]);
  expect(await shownAfterRefresh()).toEqual(BUNDLED_GUIDES);
});

test('unreadable kept guides give way to the built-in ones', async () => {
  mockStorage.set('guides', '{');
  mockAnswer = OFFLINE;
  expect(await shownAfterRefresh()).toEqual(BUNDLED_GUIDES);
});

test('two screens share one download', async () => {
  const guides = guidesModule();
  await Promise.all([guides.refreshGuides(), guides.refreshGuides()]);
  expect(mockQueries).toHaveLength(1);
});
