import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';

import { type ChatState, openChat } from '../lib/chat';
import type { ChannelStatus } from '../lib/connection';
import { lock, unlock } from '../lib/lock';
import type { AssistanceRequest, ChatMessage, RequestEvents } from '../lib/requests';

jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => {} }),
}));

// The server: what it holds, and the channels the app has opened.
let mockRequest: AssistanceRequest | null;
let mockMessages: ChatMessage[];
let mockOffline: boolean;
const mockChannels: RequestEvents[] = [];
let mockOpen = 0;

jest.mock('../lib/requests', () => ({
  getRequest: jest.fn(async () => {
    if (mockOffline) throw new Error('Could not load the request');
    return mockRequest;
  }),
  listMessages: jest.fn(async () => {
    if (mockOffline) throw new Error('Could not load messages');
    return mockMessages;
  }),
  subscribeToRequest: (_id: string, events: RequestEvents) => {
    mockChannels.push(events);
    mockOpen += 1;
    return () => {
      mockOpen -= 1;
    };
  },
}));

const REQUEST: AssistanceRequest = {
  id: 'id-1',
  category: 'legal',
  text: 'text',
  status: 'new',
  created_at: '2026-12-16T10:00:00+00:00',
  closed_at: null,
};

function message(id: string, second: string): ChatMessage {
  return {
    id,
    request_id: 'id-1',
    author_role: 'specialist',
    text: id,
    created_at: `2026-12-16T10:00:${second}+00:00`,
    client_id: `client-${id}`,
  };
}

let state: ChatState;
let chat: ReturnType<typeof openChat>;

const settle = () => jest.advanceTimersByTimeAsync(0);
const channel = () => mockChannels[mockChannels.length - 1];
const report = (status: ChannelStatus) => channel().onChannel(status);
const shown = () => state.messages.map((m) => m.id);

function open() {
  chat = openChat('id-1', (next) => (state = next));
}

beforeEach(() => {
  jest.useFakeTimers();
  mockRequest = REQUEST;
  mockMessages = [message('a', '01')];
  mockOffline = false;
  mockChannels.length = 0;
  mockOpen = 0;
  unlock();
});

afterEach(() => {
  chat.close();
  jest.useRealTimers();
});

test('shows the request and its messages', async () => {
  open();
  await settle();
  expect(state).toMatchObject({ phase: 'ready', request: REQUEST, live: false });
  expect(shown()).toEqual(['a']);
  report('SUBSCRIBED');
  await settle();
  expect(state.live).toBe(true);
});

test('a new message comes through Realtime, once and in time order', async () => {
  open();
  report('SUBSCRIBED');
  await settle();
  channel().onMessage(message('c', '03'));
  channel().onMessage(message('b', '02'));
  channel().onMessage(message('c', '03'));
  expect(shown()).toEqual(['a', 'b', 'c']);
});

test.each<ChannelStatus>(['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'])(
  'messages missed after %s are loaded',
  async (status) => {
    open();
    report('SUBSCRIBED');
    await settle();
    report(status);
    expect(state.live).toBe(false);
    mockMessages = [...mockMessages, message('b', '02')];
    mockRequest = { ...REQUEST, status: 'answered' };
    await jest.advanceTimersByTimeAsync(1000);
    report('SUBSCRIBED');
    await settle();
    expect(shown()).toEqual(['a', 'b']);
    expect(state.request?.status).toBe('answered');
    expect(state.live).toBe(true);
  },
);

test('a message that comes while the list is loading is kept', async () => {
  open();
  channel().onMessage(message('b', '02'));
  await settle();
  expect(shown()).toEqual(['a', 'b']);
});

test('a status that comes while the request is loading is not overwritten by the old one', async () => {
  open();
  await settle();
  report('SUBSCRIBED');
  channel().onStatus({ status: 'answered', closed_at: null });
  await settle();
  expect(state.request?.status).toBe('answered');
});

test('without a connection the first load fails, and the next attempt opens the chat', async () => {
  mockOffline = true;
  open();
  await settle();
  expect(state.phase).toBe('failed');
  mockOffline = false;
  report('CHANNEL_ERROR');
  await jest.advanceTimersByTimeAsync(1000);
  expect(state.phase).toBe('ready');
});

test('«Повторить» loads again', async () => {
  mockOffline = true;
  open();
  await settle();
  mockOffline = false;
  await chat.reload();
  expect(state.phase).toBe('ready');
});

test('a failed reload keeps the chat on screen', async () => {
  open();
  await settle();
  mockOffline = true;
  await chat.reload();
  expect(state.phase).toBe('ready');
  expect(shown()).toEqual(['a']);
});

test('a deleted request is missing', async () => {
  mockRequest = null;
  mockMessages = [];
  open();
  await settle();
  expect(state.phase).toBe('missing');
});

test('locking the platform closes the chat at once, before its screen is gone', async () => {
  open();
  report('SUBSCRIBED');
  await settle();
  expect(mockOpen).toBe(1);
  const before = state;
  lock();
  expect(mockOpen).toBe(0);
  channel().onMessage(message('b', '02'));
  await jest.advanceTimersByTimeAsync(60_000);
  expect(mockOpen).toBe(0);
  expect(state).toBe(before);
});

test('a closed chat reports nothing', async () => {
  open();
  chat.close();
  const before = state;
  await jest.advanceTimersByTimeAsync(60_000);
  expect(state).toBe(before);
});
