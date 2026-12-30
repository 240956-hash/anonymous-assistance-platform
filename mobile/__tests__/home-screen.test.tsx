import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import { act } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import HomeScreen from '../app/(platform)/home';
import type { AccountStatus } from '../lib/account-status';

let mockStatus: AccountStatus;
let mockChecks: number;
let mockRoutes: string[];

jest.mock('../lib/account-status', () => ({
  useAccountStatus: () => mockStatus,
  checkAccount: async () => void (mockChecks += 1),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async () => null,
  setItem: async () => {},
}));

jest.mock('expo-router', () => ({
  Link: 'Text',
  router: { push: (route: string) => mockRoutes.push(route) },
}));

const SOS = 'SOS, срочная помощь';

let root: Root;

function labelled(label: string): TestInstance[] {
  return root.container.queryAll((node) => node.props.accessibilityLabel === label);
}

async function press(label: string) {
  const [button] = labelled(label);
  await act(async () => button.props.onClick({ stopPropagation: () => {} }));
}

async function show(status: AccountStatus) {
  mockStatus = status;
  await act(async () => root.render(<HomeScreen />));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockChecks = 0;
  mockRoutes = [];
  root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
});

afterEach(async () => {
  await act(async () => root.unmount());
});

// Without internet the account check fails, and SOS must still open.
test.each<AccountStatus>(['checking', 'failed', 'ready'])(
  'SOS opens while the account is %s',
  async (status) => {
    await show(status);
    await press(SOS);
    expect(mockRoutes).toEqual(['/sos']);
  },
);

// The guides are built into the app, so they too open without internet.
test.each<AccountStatus>(['checking', 'failed', 'ready'])(
  'the guides open while the account is %s',
  async (status) => {
    await show(status);
    await press('Инструкции');
    expect(mockRoutes).toEqual(['/guides']);
  },
);

// The same screen as the yellow SOS level, open in the same states.
test.each<AccountStatus>(['checking', 'failed', 'ready'])(
  'the help points open while the account is %s',
  async (status) => {
    await show(status);
    await press('Пункты помощи');
    expect(mockRoutes).toEqual(['/help-points']);
  },
);

// The materials are kept on the phone, so they too open without internet.
test.each<AccountStatus>(['checking', 'failed', 'ready'])(
  'the materials open while the account is %s',
  async (status) => {
    await show(status);
    await press('Материалы');
    expect(mockRoutes).toEqual(['/resources']);
  },
);

test.each<AccountStatus>(['checking', 'failed'])(
  'the sections that need the account are hidden while it is %s',
  async (status) => {
    await show(status);
    expect(labelled('Новое обращение')).toHaveLength(0);
    expect(labelled('AI-юрист')).toHaveLength(0);
  },
);

test('the AI lawyer opens from home once the account is ready', async () => {
  await show('ready');
  await press('AI-юрист');
  expect(mockRoutes).toEqual(['/lawyer']);
});

test('without a connection the check can be repeated', async () => {
  await show('failed');
  await press('Повторить');
  expect(mockChecks).toBe(1);
});
