import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import { act, type ComponentType } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import GuideScreen from '../app/(platform)/guide/[situation]';
import GuidesScreen from '../app/(platform)/guides';
import { BUNDLED_GUIDES } from '../lib/bundled-guides';
import { refreshGuides, type Situation, SITUATION_TITLES, SITUATIONS } from '../lib/guides';

type Answer = { data: unknown; error: { message: string } | null };

const mockStorage = new Map<string, string>();
let mockAnswer: () => Promise<Answer>;
let mockRoutes: unknown[];
let mockParams: { situation?: string };

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (key: string) => mockStorage.get(key) ?? null,
  setItem: async (key: string, value: string) => void mockStorage.set(key, value),
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ eq: () => mockAnswer() }) }),
    }),
  },
}));

jest.mock('expo-router', () => ({
  router: {
    back: () => mockRoutes.push('back'),
    push: (route: unknown) => mockRoutes.push(route),
  },
  useLocalSearchParams: () => mockParams,
}));

const OFFLINE = async (): Promise<Answer> => {
  throw new TypeError('Network request failed');
};

const NEW_GUIDE = {
  situation: 'threatened',
  steps: ['Новый шаг 1.', 'Новый шаг 2.', 'Новый шаг 3.'],
  source: 'Новый источник',
};

let root: Root;

function texts(node: TestInstance = root.container): string[] {
  return node.children.flatMap((child) => (typeof child === 'string' ? [child] : texts(child)));
}

function labelled(label: string): TestInstance[] {
  return root.container.queryAll((node) => node.props.accessibilityLabel === label);
}

async function press(label: string) {
  const [button] = labelled(label);
  await act(async () => button.props.onClick({ stopPropagation: () => {} }));
}

async function show(Screen: ComponentType) {
  await act(async () => root.render(<Screen />));
}

async function showGuide(situation: string) {
  mockParams = { situation };
  await show(GuideScreen);
}

// The texts of the guide screen: its steps and «Источник: …».
function shownSteps(): string[] {
  return root.container
    .queryAll((node) => typeof node.props.accessibilityLabel === 'string')
    .filter((node) => node.props.accessibilityLabel.startsWith('Шаг '))
    .map((node) => texts(node)[1]);
}

function shownSource(): string | undefined {
  return texts().find((_text, index, all) => all[index - 1] === 'Источник: ');
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockStorage.clear();
  mockRoutes = [];
  mockParams = {};
  // The store lives for the whole file: an empty answer brings back the
  // built-in guides.
  mockAnswer = async () => ({ data: [], error: null });
  await refreshGuides();
  mockStorage.clear();
  root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
});

afterEach(async () => {
  await act(async () => root.unmount());
});

test('the list shows the five situations', async () => {
  await show(GuidesScreen);
  for (const situation of SITUATIONS) {
    expect(labelled(SITUATION_TITLES[situation])).toHaveLength(1);
  }
  expect(texts()).toEqual(
    expect.arrayContaining([
      'Агрессор рядом',
      'Вас заперли',
      'Рядом ребёнок',
      'Угрожают физической расправой',
      'Нужно незаметно уйти из дома',
    ]),
  );
});

test('choosing a situation opens its guide', async () => {
  await show(GuidesScreen);
  await press('Вас заперли');
  expect(mockRoutes).toEqual([
    { pathname: '/guide/[situation]', params: { situation: 'locked_in' } },
  ]);
});

test.each<Situation>([...SITUATIONS])('the guide %s shows its steps and source', async (situation) => {
  await showGuide(situation);
  const { steps, source } = BUNDLED_GUIDES[situation];
  expect(texts()).toContain(SITUATION_TITLES[situation]);
  expect(shownSteps()).toEqual(steps);
  expect(labelled(`Шаг 1 из ${steps.length}. ${steps[0]}`)).toHaveLength(1);
  expect(shownSource()).toBe(source);
});

test('without internet the guides open from the built-in copy with no error', async () => {
  mockAnswer = OFFLINE;
  await show(GuidesScreen);
  await press('Нужно незаметно уйти из дома');
  await showGuide('leave_unnoticed');
  expect(shownSteps()).toEqual(BUNDLED_GUIDES.leave_unnoticed.steps);
  expect(shownSource()).toBe(BUNDLED_GUIDES.leave_unnoticed.source);
  const all = texts().join(' ');
  expect(all).not.toMatch(/Не удалось|ошибк|интернет|Повторить/i);
  expect(mockStorage.size).toBe(0);
});

test('downloaded guides are shown and kept on the phone', async () => {
  mockAnswer = async () => ({ data: [NEW_GUIDE], error: null });
  await show(GuidesScreen);
  await showGuide('threatened');
  expect(shownSteps()).toEqual(NEW_GUIDE.steps);
  expect(shownSource()).toBe(NEW_GUIDE.source);
  expect(JSON.parse(mockStorage.get('guides')!)).toEqual([NEW_GUIDE]);
});

test('a guide shown while the download ends is updated', async () => {
  let finish!: (value: Answer) => void;
  mockAnswer = () => new Promise<Answer>((resolve) => (finish = resolve));
  await show(GuidesScreen);
  await showGuide('threatened');
  expect(shownSteps()).toEqual(BUNDLED_GUIDES.threatened.steps);
  await act(async () => finish({ data: [NEW_GUIDE], error: null }));
  expect(shownSteps()).toEqual(NEW_GUIDE.steps);
});

test('an unknown situation leads back to the list', async () => {
  await showGuide('other');
  expect(texts()).toContain('Такой инструкции нет.');
  await press('Все инструкции');
  expect(mockRoutes).toEqual(['back']);
});

test('the source is plain text, not a link', async () => {
  await showGuide('abuser_nearby');
  const pressable = root.container.queryAll(
    (node) => typeof node.props.onClick === 'function' || typeof node.props.onPress === 'function',
  );
  expect(pressable).toHaveLength(0);
});
