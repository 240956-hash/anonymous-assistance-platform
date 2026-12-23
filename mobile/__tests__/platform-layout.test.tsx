import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import { act, type ReactNode } from 'react';
import { Linking } from 'react-native';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import PlatformLayout from '../app/(platform)/_layout';
import type { AccountStatus } from '../lib/account-status';
import { isUnlocked, lock, unlock } from '../lib/lock';

let mockStatus: AccountStatus;
let mockKnown: boolean;
// The screens the navigator lets the user open.
let mockScreens: string[];
let mockRedirects: string[];

jest.mock('../lib/account-status', () => ({
  useAccountStatus: () => mockStatus,
  useAccountKnown: () => mockKnown,
  checkAccount: async () => {},
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async () => null,
  setItem: async () => {},
}));

// Stands in for the navigator: a screen behind a closed guard is not there.
jest.mock('expo-router', () => {
  function Stack({ children }: { children: ReactNode }) {
    return children;
  }
  Stack.Protected = function Protected(props: { guard: boolean; children: ReactNode }) {
    return props.guard ? props.children : null;
  };
  Stack.Screen = function Screen({ name }: { name: string }) {
    mockScreens.push(name);
    return null;
  };
  function Redirect({ href }: { href: string }) {
    mockRedirects.push(href);
    return null;
  }
  return { Stack, Redirect };
});

jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const FIRST_RUN = ['emergency', 'recover', 'welcome'];
const OFFLINE = [
  'guide/[situation]',
  'guides',
  'help-points',
  'home',
  'sos',
  'trusted-contact',
];
const READY = [
  'change-code',
  'delete-account',
  ...OFFLINE,
  'lawyer',
  'new-request',
  'request/[id]',
  'requests',
].sort();

let root: Root;

function labelled(label: string): TestInstance[] {
  return root.container.queryAll((node) => node.props.accessibilityLabel === label);
}

async function press(label: string) {
  const [button] = labelled(label);
  await act(async () => button.props.onClick({ stopPropagation: () => {} }));
}

async function show(status: AccountStatus, known: boolean) {
  mockStatus = status;
  mockKnown = known;
  mockScreens = [];
  mockRedirects = [];
  await act(async () => root.render(<PlatformLayout />));
  return [...new Set(mockScreens)].sort();
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  unlock();
  root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
});

afterEach(async () => {
  await act(async () => root.unmount());
  lock();
  jest.restoreAllMocks();
});

test.each<AccountStatus>(['none', 'unconfirmed'])(
  'without an account (%s) only the first-run screens and the emergency calls open',
  async (status) => {
    expect(await show(status, false)).toEqual(FIRST_RUN);
  },
);

test.each<AccountStatus>(['checking', 'failed'])(
  'no screen opens while it is not known whether there is an account (%s)',
  async (status) => {
    expect(await show(status, false)).toEqual([]);
  },
);

test.each<AccountStatus>(['checking', 'failed'])(
  'with an account on the phone home and SOS open while it is %s',
  async (status) => {
    expect(await show(status, true)).toEqual(OFFLINE);
  },
);

test('a ready account opens everything but the first-run screens', async () => {
  expect(await show('ready', true)).toEqual(READY);
});

test('a locked platform opens nothing but the calculator', async () => {
  lock();
  expect(await show('ready', true)).toEqual([]);
  expect(mockRedirects).toContain('/');
});

test('without internet and without a known account the emergency numbers are there', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await show('failed', false);
  expect(labelled('Повторить')).toHaveLength(1);
  await press('Угроза жизни');
  expect(openURL).toHaveBeenCalledWith('tel:102');
});

test.each<[AccountStatus, boolean]>([
  ['none', false],
  ['failed', false],
  ['failed', true],
  ['ready', true],
])('quick exit locks the platform (%s)', async (status, known) => {
  await show(status, known);
  await press('Выход');
  expect(isUnlocked()).toBe(false);
});
