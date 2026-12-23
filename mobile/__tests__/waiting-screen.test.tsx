import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import { act } from 'react';
import { Linking } from 'react-native';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import WaitingScreen from '../app/(platform)/waiting';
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
  router: { push: (route: string) => mockRoutes.push(route) },
}));

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));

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
  await act(async () => root.render(<WaitingScreen />));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockChecks = 0;
  mockRoutes = [];
  root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
});

afterEach(async () => {
  await act(async () => root.unmount());
  jest.restoreAllMocks();
});

test('while the server is asked only a spinner is shown', async () => {
  await show('checking');
  expect(root.container.queryAll((node) => node.type === 'ActivityIndicator')).toHaveLength(1);
  expect(labelled('Повторить')).toHaveLength(0);
  expect(labelled('Инструкции')).toHaveLength(0);
});

test('without internet the emergency numbers are there', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await show('failed');
  await press('Угроза жизни');
  expect(openURL).toHaveBeenCalledWith('tel:102');
});

test('without internet the check can be repeated', async () => {
  await show('failed');
  await press('Повторить');
  expect(mockChecks).toBe(1);
});

test('without internet and without an account the guides open', async () => {
  await show('failed');
  await press('Инструкции');
  expect(mockRoutes).toEqual(['/guides']);
  expect(mockChecks).toBe(0);
});
