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

import type { HelpPoint } from '../lib/help-points';

type Answer = { data: unknown; error: null };

const mockStorage = new Map<string, string>();
let mockAnswer: () => Promise<Answer>;
let mockPermission: { granted: boolean; canAskAgain: boolean; android?: { accuracy: string } };
// What the user chooses in the system dialog.
let mockChoice: typeof mockPermission;
let mockAsked: number;
let mockCoords: { latitude: number; longitude: number } | null;
let mockNetwork: { isConnected?: boolean };
// The props of the map while it is on the screen.
let mockMap: { onDidFailLoadingMap: () => void; onDidFinishLoadingStyle: () => void } | null;

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (key: string) => mockStorage.get(key) ?? null,
  setItem: async (key: string, value: string) => void mockStorage.set(key, value),
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: () => ({ order: () => mockAnswer() }) }) }),
  },
}));

jest.mock('expo-location', () => ({
  Accuracy: { High: 4 },
  getForegroundPermissionsAsync: async () => mockPermission,
  requestForegroundPermissionsAsync: async () => {
    mockAsked += 1;
    return mockChoice;
  },
  getLastKnownPositionAsync: async () => null,
  getCurrentPositionAsync: async () => {
    if (!mockCoords) throw new Error('Location services are disabled');
    return { coords: mockCoords };
  },
}));

jest.mock('expo-network', () => ({ useNetworkState: () => mockNetwork }));

jest.mock('@maplibre/maplibre-react-native', () => ({
  OfflineManager: { setMaximumAmbientCacheSize: async () => {} },
  Camera: () => null,
  // As on Android: only the mark's own onPress works, not a button inside it.
  Marker: ({ onPress, accessibilityLabel }: { onPress: () => void; accessibilityLabel: string }) =>
    jest
      .requireActual<typeof import('react')>('react')
      .createElement('View', { accessibilityLabel, onClick: onPress }),
  Map: ({ children, ...props }: { children: ReactNode } & NonNullable<typeof mockMap>) => {
    mockMap = props;
    return children;
  },
}));

// Loads everything the screen needs once, before the tests. React Native loads
// a component only when it is first used, and CI has no Babel cache, so all of
// it was compiled inside the first test and used up its 5 s (ScrollView alone
// takes most of that time). show() then only runs the app's own modules again.
void [ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View];
jest.requireActual('../app/(platform)/help-points');
jest.requireActual('../components/help-points-map');

const NEAR: HelpPoint = {
  id: 'near',
  type: 'support_centre',
  name: 'Ближний центр',
  address: 'г. Астана, ул. Тестовая, 1',
  lat: 51.17,
  lng: 71.42,
  phone: '8 (7172) 00-00-01, 8 700 000 00 02',
  hours: 'Пн–пт 9:00–18:00',
  source: 'https://example.kz/contacts',
  verified_at: '2026-12-23',
};
const FAR: HelpPoint = {
  ...NEAR,
  id: 'far',
  name: 'Дальний центр',
  lat: 51.2,
  lng: 71.5,
  phone: '+7 700 000 00 03',
};
const HIDDEN: HelpPoint = {
  ...NEAR,
  id: 'hidden',
  type: 'crisis_centre',
  name: 'Скрытый центр',
  address: null,
  lat: null,
  lng: null,
  phone: '+7 700 000 00 04',
};
const ALL = [HIDDEN, FAR, NEAR];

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

// The names of the points in the order of the screen.
function names(): string[] {
  return texts().filter((text) => ALL.some(({ name }) => name === text));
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
    Screen = jest.requireActual<{ default: () => ReactNode }>('../app/(platform)/help-points')
      .default;
  });
  await act(async () => root.render(<Screen />));
}

async function openMap() {
  await press('Показать на карте');
  // The lazy import of the map.
  await act(async () => {});
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockStorage.clear();
  mockAnswer = async () => ({ data: ALL, error: null });
  mockPermission = { granted: false, canAskAgain: true };
  mockChoice = { granted: true, canAskAgain: true, android: { accuracy: 'fine' } };
  mockAsked = 0;
  mockCoords = { latitude: 51.169, longitude: 71.42 };
  mockNetwork = { isConnected: true };
  mockMap = null;
  opened = [];
  jest.spyOn(Linking, 'openURL').mockImplementation(async (url) => void opened.push(url));
  root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
});

afterEach(async () => {
  await act(async () => root.unmount());
  jest.restoreAllMocks();
});

test('the nearest point is first and the one without an address last', async () => {
  await show();
  expect(names()).toEqual(['Ближний центр', 'Дальний центр', 'Скрытый центр']);
  expect(mockAsked).toBe(1);
  expect(screen()).toContain('110 м от вас по прямой');
  expect(texts().filter((text) => text.includes('от вас по прямой'))).toHaveLength(2);
  expect(screen()).toContain('Адрес не публикуется');
});

test('an approximate position is called so', async () => {
  mockChoice = { granted: true, canAskAgain: true, android: { accuracy: 'coarse' } };
  await show();
  expect(screen()).toContain('Примерно 110 м от вас');
});

test('without the permission the list is shown and says why it is not sorted', async () => {
  mockChoice = { granted: false, canAskAgain: false };
  await show();
  expect(names()).toEqual(['Дальний центр', 'Ближний центр', 'Скрытый центр']);
  expect(screen()).toContain('нет доступа к местоположению');
  expect(screen()).not.toContain('от вас по прямой');
});

test('after a final refusal Android is not asked again', async () => {
  mockPermission = { granted: false, canAskAgain: false };
  await show();
  expect(mockAsked).toBe(0);
  expect(screen()).toContain('нет доступа к местоположению');
});

test('with location turned off in the phone the list is still shown', async () => {
  mockCoords = null;
  await show();
  expect(names()).toHaveLength(3);
  expect(screen()).toContain('не смог определить местоположение');
});

test('every number has its own call button right in the card', async () => {
  await show();
  await press('Позвонить 8 (7172) 00-00-01');
  await press('Позвонить 8 700 000 00 02');
  await press('Позвонить +7 700 000 00 04');
  expect(opened).toEqual(['tel:87172000001', 'tel:87000000002', 'tel:+77000000004']);
});

test('a phone that cannot call shows the number', async () => {
  await show();
  jest.mocked(Linking.openURL).mockRejectedValue(new Error('no dialer'));
  await press('Позвонить +7 700 000 00 03');
  expect(screen()).toContain('Наберите +7 700 000 00 03 сами');
});

test('the source and the day of the check are in the card', async () => {
  await show();
  expect(screen()).toContain('Источник: https://example.kz/contacts');
  expect(screen()).toContain('Проверено: 23.12.2026');
});

test('without internet the kept list opens without an error', async () => {
  mockStorage.set('help_points', JSON.stringify(ALL));
  mockAnswer = async () => {
    throw new TypeError('Network request failed');
  };
  await show();
  expect(names()).toEqual(['Ближний центр', 'Дальний центр', 'Скрытый центр']);
  expect(screen()).not.toContain('Не удалось');
});

test('without internet and a kept list there are the emergency numbers and a retry', async () => {
  mockAnswer = async () => {
    throw new TypeError('Network request failed');
  };
  await show();
  expect(screen()).toContain('Не удалось загрузить пункты помощи');
  await press('Угроза жизни');
  await press('Позвонить 112');
  await press('Позвонить 111');
  await press('Позвонить 150');
  expect(opened).toEqual(['tel:102', 'tel:112', 'tel:111', 'tel:150']);
  mockAnswer = async () => ({ data: ALL, error: null });
  await press('Загрузить ещё раз');
  expect(names()).toHaveLength(3);
});

test('the emergency numbers do not wait for the download', async () => {
  let finish: (answer: Answer) => void = () => {};
  mockAnswer = () => new Promise((resolve) => (finish = resolve));
  await show();
  expect(screen()).toContain('Загружаем пункты помощи');
  await press('Угроза жизни');
  expect(opened).toEqual(['tel:102']);
  await act(async () => finish({ data: ALL, error: null }));
  expect(names()).toHaveLength(3);
});

test('the map loads only on request and has no mark without coordinates', async () => {
  await show();
  expect(mockMap).toBeNull();
  await openMap();
  expect(mockMap).not.toBeNull();
  expect(labelled('Ближний центр')).toHaveLength(1);
  expect(labelled('Дальний центр')).toHaveLength(1);
  expect(labelled('Скрытый центр')).toHaveLength(0);
});

test('a mark opens the card with the calls', async () => {
  await show();
  await openMap();
  await press('Дальний центр');
  await press('Позвонить +7 700 000 00 03');
  expect(names()).toEqual(['Дальний центр']);
  expect(opened).toEqual(['tel:+77000000003']);
});

test('without internet the map does not load, says so, and the list is one tap away', async () => {
  mockNetwork = { isConnected: false };
  await show();
  await openMap();
  expect(mockMap).toBeNull();
  expect(screen()).toContain('Нет интернета, поэтому карта не загружается');
  await press('Показать списком');
  expect(names()).toHaveLength(3);
});

test('a map that failed says so and can be loaded again', async () => {
  await show();
  await openMap();
  await act(async () => mockMap?.onDidFailLoadingMap());
  expect(screen()).toContain('Карта не загрузилась');
  mockMap = null;
  await press('Загрузить ещё раз');
  expect(mockMap).not.toBeNull();
});
