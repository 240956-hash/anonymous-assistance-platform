import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import { act } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import RequestScreen from '../app/(platform)/request/[id]';
import { unlock } from '../lib/lock';
import type { AssistanceRequest, RequestEvents } from '../lib/requests';

// The server and the channel the screen has opened.
let mockRequest: AssistanceRequest;
let mockOffline: boolean;
let mockEvents: RequestEvents;

jest.mock('../lib/requests', () => ({
  MAX_TEXT_LENGTH: 5000,
  getRequest: async () => mockRequest,
  listMessages: async () => [],
  closeRequest: async () => {
    if (mockOffline) throw new Error('Could not close the request');
    mockRequest = { ...mockRequest, status: 'closed' };
  },
  subscribeToRequest: (_id: string, events: RequestEvents) => {
    mockEvents = events;
    return () => {};
  },
}));

jest.mock('../lib/supabase', () => ({
  encryptedStorage: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async () => null,
  setItem: async () => {},
}));

jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => {} }),
}));

jest.mock('expo-router', () => ({
  router: { back: () => {} },
  useLocalSearchParams: () => ({ id: 'id-1' }),
}));

jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 0 }));

const INPUT = 'Сообщение';
const CLOSE = 'Закрыть обращение';
const NOTICE = 'Обращение закрыто. Написать в него больше нельзя.';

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

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockRequest = {
    id: 'id-1',
    category: 'legal',
    text: 'text',
    status: 'answered',
    created_at: '2026-12-16T10:00:00+00:00',
    closed_at: null,
  };
  mockOffline = false;
  unlock();
  root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
  await act(async () => root.render(<RequestScreen />));
  expect(labelled(INPUT)).toHaveLength(1);
});

afterEach(async () => {
  await act(async () => root.unmount());
});

test('closing asks first, then hides the message field and shows that the request is closed', async () => {
  await press(CLOSE);
  expect(texts()).toContain('Закрыть обращение?');
  expect(mockRequest.status).toBe('answered');

  await press(CLOSE);
  expect(mockRequest.status).toBe('closed');
  expect(labelled(INPUT)).toHaveLength(0);
  expect(labelled(CLOSE)).toHaveLength(0);
  expect(texts()).toEqual(expect.arrayContaining(['Закрыто', NOTICE]));
});

test('«Отмена» leaves the request open', async () => {
  await press(CLOSE);
  await press('Отмена');
  expect(mockRequest.status).toBe('answered');
  expect(labelled(INPUT)).toHaveLength(1);
});

test('without a connection the confirmation stays with an error, and a retry closes', async () => {
  mockOffline = true;
  await press(CLOSE);
  await press(CLOSE);
  expect(texts().join('')).toContain('Не удалось закрыть');
  mockOffline = false;
  await press(CLOSE);
  expect(texts()).toContain(NOTICE);
});

test('a request closed by the specialist meanwhile needs no confirmation', async () => {
  await press(CLOSE);
  await act(async () => mockEvents.onStatus({ status: 'closed', closed_at: null }));
  expect(texts()).toContain(NOTICE);
  expect(labelled(INPUT)).toHaveLength(0);
});
