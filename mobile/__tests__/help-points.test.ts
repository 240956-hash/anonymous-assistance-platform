import { beforeEach, expect, jest, test } from '@jest/globals';

import {
  distance,
  formatDay,
  formatDistance,
  type HelpPoint,
  listPoints,
  phoneNumbers,
  placesOf,
} from '../lib/help-points';

type HelpPointsModule = typeof import('../lib/help-points');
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
          return mockAnswer();
        },
      };
      return query;
    },
  },
}));

const BASE: HelpPoint = {
  id: 'near',
  type: 'support_centre',
  name: 'Ближний центр',
  address: 'г. Астана, ул. Тестовая, 1',
  lat: 51.17,
  lng: 71.42,
  phone: '+7 (7172) 00-00-01',
  hours: 'Пн–пт 9:00–18:00',
  source: 'https://example.kz',
  verified_at: '2026-12-23',
};
const NEAR = BASE;
const FAR: HelpPoint = { ...BASE, id: 'far', name: 'Дальний центр', lat: 51.2, lng: 71.5 };
const HIDDEN: HelpPoint = {
  ...BASE,
  id: 'hidden',
  type: 'crisis_centre',
  name: 'Кризисный центр',
  address: null,
  lat: null,
  lng: null,
};
const HERE = { lat: 51.169, lng: 71.42 };

const OFFLINE = async (): Promise<Answer> => {
  throw new TypeError('Network request failed');
};

function answer(data: unknown, error: Answer['error'] = null) {
  return async (): Promise<Answer> => ({ data, error });
}

// A fresh module each time, as after the app starts again.
async function shownAfterRefresh(): Promise<HelpPoint[] | null | undefined> {
  let loaded: HelpPointsModule | undefined;
  jest.isolateModules(() => {
    loaded = jest.requireActual<HelpPointsModule>('../lib/help-points');
  });
  await loaded!.refreshHelpPoints();
  return loaded!.getHelpPoints();
}

beforeEach(() => {
  mockStorage.clear();
  mockCalls = [];
  mockAnswer = answer([]);
});

test('the nearest points come first, those without coordinates last', () => {
  const listed = listPoints([HIDDEN, FAR, NEAR], HERE);
  expect(listed.map(({ point }) => point.id)).toEqual(['near', 'far', 'hidden']);
  expect(listed[0].metres).toBeCloseTo(111, 0);
  expect(listed[2].metres).toBeNull();
});

test('without a position the order stays, and those without coordinates are still last', () => {
  const listed = listPoints([HIDDEN, FAR, NEAR], null);
  expect(listed.map(({ point }) => point.id)).toEqual(['far', 'near', 'hidden']);
  expect(listed.every(({ metres }) => metres === null)).toBe(true);
});

test('the distance is right', () => {
  expect(distance(HERE, HERE)).toBe(0);
  // One degree of latitude.
  expect(distance({ lat: 51, lng: 71 }, { lat: 52, lng: 71 })).toBeCloseTo(111_195, -1);
  // Astana to Almaty, about 970 km.
  const almaty = distance({ lat: 51.1694, lng: 71.4491 }, { lat: 43.2389, lng: 76.8897 });
  expect(almaty / 1000).toBeGreaterThan(960);
  expect(almaty / 1000).toBeLessThan(985);
});

test.each([
  [0, '10 м'],
  [354, '350 м'],
  [994, '990 м'],
  [996, '1,0 км'],
  [1234, '1,2 км'],
  [9960, '10 км'],
  [12_400, '12 км'],
])('%d metres are shown as %s', (metres, text) => {
  expect(formatDistance(metres)).toBe(text);
});

test('two numbers in one field are two calls', () => {
  expect(phoneNumbers('8 (7172) 25-32-62, 8 700 125 32 62')).toEqual([
    { text: '8 (7172) 25-32-62', dial: '87172253262' },
    { text: '8 700 125 32 62', dial: '87001253262' },
  ]);
  expect(phoneNumbers('+7 702 892 97 77,')).toEqual([
    { text: '+7 702 892 97 77', dial: '+77028929777' },
  ]);
});

test('the day is shown the usual way', () => {
  expect(formatDay('2026-12-23')).toBe('23.12.2026');
});

test('points at one place share a mark, and those without coordinates have none', () => {
  const same = { ...NEAR, id: 'same' };
  expect(placesOf([HIDDEN, NEAR, FAR, same]).map(({ points }) => points)).toEqual([
    [NEAR, same],
    [FAR],
  ]);
});

test('the request asks for all active points and holds nothing about the user', async () => {
  await shownAfterRefresh();
  expect(mockCalls).toEqual([
    ['from', 'safe_points'],
    ['select', 'id, type, name, address, lat, lng, phone, hours, source, verified_at'],
    ['eq', 'is_active', true],
    ['order', 'name'],
  ]);
});

test('downloaded points open without internet after a restart', async () => {
  mockAnswer = answer([NEAR, HIDDEN]);
  expect(await shownAfterRefresh()).toEqual([NEAR, HIDDEN]);
  mockAnswer = OFFLINE;
  expect(await shownAfterRefresh()).toEqual([NEAR, HIDDEN]);
});

test('a server error keeps the kept points', async () => {
  mockStorage.set('help_points', JSON.stringify([NEAR]));
  mockAnswer = answer(null, { message: 'permission denied for table safe_points' });
  expect(await shownAfterRefresh()).toEqual([NEAR]);
});

test('without internet and without kept points there is nothing, and nothing is kept', async () => {
  mockAnswer = OFFLINE;
  expect(await shownAfterRefresh()).toBeNull();
  expect(mockStorage.size).toBe(0);
});

test('a point removed on the server disappears from the phone, up to the last one', async () => {
  mockStorage.set('help_points', JSON.stringify([NEAR, FAR]));
  mockAnswer = answer([FAR]);
  expect(await shownAfterRefresh()).toEqual([FAR]);
  mockAnswer = answer([]);
  expect(await shownAfterRefresh()).toEqual([]);
  expect(mockStorage.get('help_points')).toBe('[]');
});

test.each<[string, unknown]>([
  ['an unknown type', { ...NEAR, type: 'other' }],
  ['no name', { ...NEAR, name: ' ' }],
  ['no number', { ...NEAR, phone: 'нет' }],
  ['half of the coordinates', { ...NEAR, lng: null }],
  ['coordinates as text', { ...NEAR, lat: '51.17' }],
  ['coordinates outside the Earth', { ...NEAR, lat: 91 }],
  ['coordinates of a secret address', { ...NEAR, address: null }],
  ['a wrong date', { ...NEAR, verified_at: 'вчера' }],
  ['no object', null],
])('a row with %s is skipped', async (_name, row) => {
  mockAnswer = answer([row, FAR]);
  expect(await shownAfterRefresh()).toEqual([FAR]);
});

test('an answer that cannot be read does not replace the kept points', async () => {
  mockStorage.set('help_points', JSON.stringify([NEAR]));
  mockAnswer = answer([{ id: 1 }]);
  expect(await shownAfterRefresh()).toEqual([NEAR]);
  mockAnswer = answer('<html>');
  expect(await shownAfterRefresh()).toEqual([NEAR]);
});

test('broken kept data is ignored', async () => {
  mockStorage.set('help_points', '{broken');
  mockAnswer = OFFLINE;
  expect(await shownAfterRefresh()).toBeNull();
});
