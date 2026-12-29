import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import { act, type ReactNode } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import PlatformLayout from '../app/(platform)/_layout';
import type { AccountStatus } from '../lib/account-status';
import { isUnlocked, lock, unlock } from '../lib/lock';

let mockStatus: AccountStatus;
let mockKnown: boolean;
// The screens the navigator lets the user open.
let mockScreens: string[];
// Where each closed screen leads.
let mockClosed: Map<string, string>;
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
  Stack.Protected = function Protected(props: {
    guard: boolean;
    redirectTo: string;
    children: ReactNode;
  }) {
    if (props.guard) {
      return props.children;
    }
    const { Children, isValidElement } = jest.requireActual<typeof import('react')>('react');
    Children.forEach(props.children, (child) => {
      if (isValidElement<{ name: string }>(child)) {
        mockClosed.set(child.props.name, props.redirectTo);
      }
    });
    return null;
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

// Need no account: open in every state.
const GUIDES = ['guide/[situation]', 'guides'];
const FIRST_RUN = ['emergency', ...GUIDES, 'recover', 'welcome'].sort();
const WAITING = [...GUIDES, 'waiting'].sort();
const OFFLINE = [...GUIDES, 'help-points', 'home', 'resources', 'sos', 'trusted-contact'].sort();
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
  mockClosed = new Map();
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

// Every closed screen leads to the same one.
function closedLeadTo(): string[] {
  return [...new Set(mockClosed.values())];
}

test.each<AccountStatus>(['none', 'unconfirmed'])(
  'without an account (%s) only the first-run screens, the emergency calls and the guides open',
  async (status) => {
    expect(await show(status, false)).toEqual(FIRST_RUN);
    expect(closedLeadTo()).toEqual(['/welcome']);
  },
);

test.each<AccountStatus>(['checking', 'failed'])(
  'only the waiting screen and the guides open while it is not known whether there is an account (%s)',
  async (status) => {
    expect(await show(status, false)).toEqual(WAITING);
    expect(closedLeadTo()).toEqual(['/waiting']);
  },
);

test.each<AccountStatus>(['checking', 'failed'])(
  'with an account on the phone home, SOS, the materials and the guides open while it is %s',
  async (status) => {
    expect(await show(status, true)).toEqual(OFFLINE);
    expect(closedLeadTo()).toEqual(['/home']);
  },
);

test('a ready account opens everything but the first-run and waiting screens', async () => {
  expect(await show('ready', true)).toEqual(READY);
  expect([...mockClosed.keys()].sort()).toEqual([...FIRST_RUN.filter((name) => !GUIDES.includes(name)), 'waiting'].sort());
  expect(closedLeadTo()).toEqual(['/home']);
});

test.each<[AccountStatus, boolean]>([
  ['none', false],
  ['unconfirmed', false],
  ['checking', false],
  ['failed', false],
  ['failed', true],
  ['ready', true],
])('the guides are never closed (%s, known: %s)', async (status, known) => {
  expect(await show(status, known)).toEqual(expect.arrayContaining(GUIDES));
  for (const name of GUIDES) {
    expect(mockClosed.has(name)).toBe(false);
  }
});

test('a locked platform opens nothing but the calculator', async () => {
  lock();
  expect(await show('ready', true)).toEqual([]);
  expect(mockRedirects).toContain('/');
});

test.each<[AccountStatus, boolean]>([
  ['none', false],
  ['checking', false],
  ['failed', false],
  ['failed', true],
  ['ready', true],
])('quick exit locks the platform (%s)', async (status, known) => {
  await show(status, known);
  await press('Выход');
  expect(isUnlocked()).toBe(false);
});
