import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import { act } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import WelcomeScreen from '../app/(platform)/welcome';

let mockRoutes: string[];
let mockCreated: number;

jest.mock('../lib/account-status', () => ({
  getNewAccount: () => null,
  confirmNewAccount: async () => {},
  createAccount: async () => {
    mockCreated += 1;
    throw new Error('Registration failed');
  },
}));

jest.mock('../lib/auth', () => ({}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async () => null,
  setItem: async () => {},
}));

jest.mock('expo-router', () => ({
  router: { push: (route: string) => mockRoutes.push(route) },
}));

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));

const SOS = 'SOS, срочная помощь';

let root: Root;

function labelled(label: string): TestInstance[] {
  return root.container.queryAll((node) => node.props.accessibilityLabel === label);
}

async function press(label: string) {
  const [button] = labelled(label);
  await act(async () => button.props.onClick({ stopPropagation: () => {} }));
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockRoutes = [];
  mockCreated = 0;
  root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
  await act(async () => root.render(<WelcomeScreen />));
});

afterEach(async () => {
  await act(async () => root.unmount());
});

test('SOS opens the emergency calls without creating an account', async () => {
  await press(SOS);
  expect(mockRoutes).toEqual(['/emergency']);
  expect(mockCreated).toBe(0);
});

test('SOS stays after a registration that failed without internet', async () => {
  await press('Начать');
  expect(labelled('Повторить')).toHaveLength(1);
  await press(SOS);
  expect(mockRoutes).toEqual(['/emergency']);
});

test('the guides open without creating an account', async () => {
  await press('Инструкции');
  expect(mockRoutes).toEqual(['/guides']);
  expect(mockCreated).toBe(0);
});

test('the guides stay after a registration that failed without internet', async () => {
  await press('Начать');
  expect(labelled('Повторить')).toHaveLength(1);
  await press('Инструкции');
  expect(mockRoutes).toEqual(['/guides']);
});
