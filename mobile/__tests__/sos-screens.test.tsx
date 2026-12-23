import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import { act, type ComponentType, type EffectCallback } from 'react';
import { Linking } from 'react-native';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import EmergencyScreen from '../app/(platform)/emergency';
import HelpPointsScreen from '../app/(platform)/help-points';
import SosScreen from '../app/(platform)/sos';
import TrustedContactScreen from '../app/(platform)/trusted-contact';
import { lock, unlock } from '../lib/lock';
import { smsUrl } from '../lib/sos';
import { DEFAULT_SMS_TEXT, loadContact, saveContact } from '../lib/trusted-contact';

const mockSecure = new Map<string, string>();
// What the screens asked the router for.
let mockRoutes: string[];

jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockSecure.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockSecure.set(key, value),
  deleteItemAsync: async (key: string) => void mockSecure.delete(key),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async () => null,
  setItem: async () => {},
}));

jest.mock('../lib/requests', () => ({ MAX_TEXT_LENGTH: 5000 }));

jest.mock('expo-router', () => ({
  router: {
    back: () => mockRoutes.push('back'),
    push: (route: string) => mockRoutes.push(route),
  },
  // Every screen is focused once, when it is shown.
  useFocusEffect: (effect: EffectCallback) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(effect, [effect]);
  },
}));

jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 0 }));

const CONTACT = { name: 'Тест', phone: '+77010000000', text: 'Нужна помощь' };
const RED = 'Угроза жизни';
const ORANGE = 'Насилие или угроза нападения';
const YELLOW = 'Опасно, но угрозы жизни сейчас нет';

let root: Root;
let opened: string[];
let canOpen: boolean;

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

async function type(label: string, text: string) {
  const [input] = labelled(label);
  await act(async () => input.props.onChangeText(text));
}

async function show(Screen: ComponentType) {
  await act(async () => root.render(<Screen />));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockSecure.clear();
  mockRoutes = [];
  opened = [];
  canOpen = true;
  jest.spyOn(Linking, 'openURL').mockImplementation(async (url) => {
    if (!canOpen) throw new Error(`Could not open URL '${url}'`);
    opened.push(url);
  });
  unlock();
  root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
});

afterEach(async () => {
  await act(async () => root.unmount());
  lock();
  jest.restoreAllMocks();
});

// Red, with and without an account, and the help points.
test.each<[string, ComponentType, string]>([
  ['SOS', SosScreen, RED],
  ['the emergency calls', EmergencyScreen, RED],
  ['the help points', HelpPointsScreen, 'Позвонить 102'],
])('%s open the dialer with 102, 112, 111 and 150', async (_name, Screen, police) => {
  await show(Screen);
  await press(police);
  await press('Позвонить 112');
  await press('Позвонить 111');
  await press('Позвонить 150');
  expect(opened).toEqual(['tel:102', 'tel:112', 'tel:111', 'tel:150']);
  expect(mockRoutes).toEqual([]);
});

test('the emergency calls hold only the red level', async () => {
  await saveContact(CONTACT);
  await show(EmergencyScreen);
  expect(labelled(RED)).toHaveLength(1);
  expect(labelled(ORANGE)).toHaveLength(0);
  expect(labelled(YELLOW)).toHaveLength(0);
  expect(labelled('Доверенный контакт')).toHaveLength(0);
  expect(texts().join('')).not.toContain(CONTACT.name);
});

test('SOS says which traces stay on the phone', async () => {
  await show(SosScreen);
  expect(texts()).toContain(
    'Звонок и SMS останутся в истории телефона, а неотправленное SMS может сохраниться черновиком.',
  );
});

test('orange opens an SMS to the trusted contact', async () => {
  await saveContact(CONTACT);
  await show(SosScreen);
  await press(ORANGE);
  expect(opened).toEqual([smsUrl(CONTACT.phone, CONTACT.text)]);
  expect(mockRoutes).toEqual([]);
});

test('orange without a contact leads to its setup', async () => {
  await show(SosScreen);
  expect(texts()).toContain('Сначала укажите доверенный контакт');
  await press(ORANGE);
  expect(opened).toEqual([]);
  expect(mockRoutes).toEqual(['/trusted-contact']);
});

test('yellow leads to the help points', async () => {
  await show(SosScreen);
  await press(YELLOW);
  expect(opened).toEqual([]);
  expect(mockRoutes).toEqual(['/help-points']);
});

test('the guides open from the yellow level', async () => {
  await show(SosScreen);
  await press('Инструкции: что делать');
  expect(opened).toEqual([]);
  expect(mockRoutes).toEqual(['/guides']);
});

test('a phone that cannot call says what to do', async () => {
  canOpen = false;
  await show(SosScreen);
  await press(RED);
  expect(texts().join('')).toContain('Наберите 102 сами');
});

test('a phone that cannot send SMS shows the number of the contact', async () => {
  canOpen = false;
  await saveContact(CONTACT);
  await show(SosScreen);
  await press(ORANGE);
  expect(texts().join('')).toContain(CONTACT.phone);
});

test('the help points screen says that the list comes later', async () => {
  await show(HelpPointsScreen);
  expect(texts().join('')).toContain('появится позже');
});

test('a new contact starts with the default text and is saved', async () => {
  await show(TrustedContactScreen);
  await type('Имя', ' Тест ');
  await type('Телефон', '+7 701 000 00 00');
  await press('Сохранить');
  expect(await loadContact()).toEqual({
    name: 'Тест',
    phone: '+77010000000',
    text: DEFAULT_SMS_TEXT,
  });
  expect(mockRoutes).toEqual(['back']);
});

test('a wrong phone is not saved', async () => {
  await show(TrustedContactScreen);
  await type('Имя', 'Тест');
  await type('Телефон', '701 000');
  await press('Сохранить');
  expect(await loadContact()).toBeNull();
  expect(mockRoutes).toEqual([]);
  expect(texts().join('')).toContain('Проверьте номер');
});

test('the text of the SMS can be changed', async () => {
  await saveContact(CONTACT);
  await show(TrustedContactScreen);
  await type('Текст SMS', 'Другой текст');
  await press('Сохранить');
  expect(await loadContact()).toEqual({ ...CONTACT, text: 'Другой текст' });
});

test('deleting the contact asks first', async () => {
  await saveContact(CONTACT);
  await show(TrustedContactScreen);
  await press('Удалить контакт');
  expect(await loadContact()).toEqual(CONTACT);
  await press('Удалить контакт');
  expect(await loadContact()).toBeNull();
  expect(mockRoutes).toEqual(['back']);
});
