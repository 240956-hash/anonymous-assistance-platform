import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import { act, type ComponentType, type EffectCallback } from 'react';
import { Linking } from 'react-native';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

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

test('red opens the dialer with 102, and the button next to it with 112', async () => {
  await show(SosScreen);
  await press(RED);
  await press('Позвонить 112');
  expect(opened).toEqual(['tel:102', 'tel:112']);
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

test('the help points screen calls 102 and 112 and says that the list comes later', async () => {
  await show(HelpPointsScreen);
  await press('Позвонить 102');
  await press('Позвонить 112');
  expect(opened).toEqual(['tel:102', 'tel:112']);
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
