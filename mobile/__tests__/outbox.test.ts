import { beforeEach, describe, expect, jest, test } from '@jest/globals';

type OutboxModule = typeof import('../lib/outbox');

// The encrypted storage is a Map in memory. It outlives jest.resetModules()
// below, like the storage of the phone outlives the app.
const mockStorage = new Map<string, string>();
// What the server keeps: one message per client ID.
const mockSaved = new Map<string, string>();
let mockSend: (clientId: string, text: string) => Promise<void>;

jest.mock('../lib/supabase', () => ({
  encryptedStorage: {
    getItem: async (key: string) => mockStorage.get(key) ?? null,
    setItem: async (key: string, value: string) => void mockStorage.set(key, value),
    removeItem: async (key: string) => void mockStorage.delete(key),
  },
}));

let mockNextId = 0;
jest.mock('../lib/requests', () => ({
  newClientId: () => `client-${++mockNextId}`,
  sendMessage: (_requestId: string, text: string, clientId: string) => mockSend(clientId, text),
}));

let outbox: OutboxModule;

// The app right after start.
function start() {
  jest.resetModules();
  outbox = jest.requireActual<OutboxModule>('../lib/outbox');
}

async function save(clientId: string, text: string) {
  mockSaved.set(clientId, text);
}

async function offline() {
  throw new Error('Could not send the message');
}

const list = () => outbox.getOutbox().map(({ text, state }) => ({ text, state }));

beforeEach(() => {
  mockStorage.clear();
  mockSaved.clear();
  mockSend = save;
  start();
});

test('a message is shown as sending, then as sent until the chat has it', async () => {
  const sending = outbox.send('id-1', 'hello');
  expect(list()).toEqual([{ text: 'hello', state: 'sending' }]);
  await sending;
  expect([...mockSaved.values()]).toEqual(['hello']);
  expect(list()).toEqual([{ text: 'hello', state: 'sent' }]);

  await outbox.confirmDelivered([...mockSaved.keys()]);
  expect(list()).toEqual([]);
  expect(mockStorage.size).toBe(0);
});

test('a message that was not sent stays as failed and can be sent again', async () => {
  mockSend = offline;
  await outbox.send('id-1', 'hello');
  expect(list()).toEqual([{ text: 'hello', state: 'failed' }]);

  mockSend = save;
  await outbox.retry(outbox.getOutbox()[0].clientId);
  expect(list()).toEqual([{ text: 'hello', state: 'sent' }]);
  expect(mockSaved.size).toBe(1);
});

test('a retry after a lost answer does not create a duplicate', async () => {
  mockSend = async (clientId, text) => {
    await save(clientId, text);
    throw new Error('Could not send the message');
  };
  await outbox.send('id-1', 'hello');
  expect(list()).toEqual([{ text: 'hello', state: 'failed' }]);
  mockSend = save;
  await outbox.retry(outbox.getOutbox()[0].clientId);
  expect(mockSaved.size).toBe(1);
});

test('a second tap on the retry does not send twice', async () => {
  mockSend = offline;
  await outbox.send('id-1', 'hello');
  const calls: string[] = [];
  mockSend = async (clientId) => void calls.push(clientId);
  const { clientId } = outbox.getOutbox()[0];
  await Promise.all([outbox.retry(clientId), outbox.retry(clientId)]);
  expect(calls).toEqual([clientId]);
});

test('a failed message that the chat already has is not shown as failed', async () => {
  mockSend = offline;
  await outbox.send('id-1', 'hello');
  await outbox.confirmDelivered([outbox.getOutbox()[0].clientId]);
  expect(list()).toEqual([]);
});

describe('after the app was closed', () => {
  test('a failed message is still there, under the same client ID', async () => {
    mockSend = offline;
    await outbox.send('id-1', 'hello');
    const before = outbox.getOutbox();
    start();
    await outbox.loadOutbox();
    expect(outbox.getOutbox()).toEqual(before);
  });

  test('a message that was being sent is there as failed', async () => {
    mockSend = () => new Promise(() => {});
    void outbox.send('id-1', 'hello');
    await new Promise((resolve) => setTimeout(resolve, 0));
    start();
    await outbox.loadOutbox();
    expect(list()).toEqual([{ text: 'hello', state: 'failed' }]);
  });

  test('a new message does not erase the kept ones', async () => {
    mockSend = offline;
    await outbox.send('id-1', 'first');
    start();
    mockSend = offline;
    await outbox.send('id-1', 'second');
    expect(list().map(({ text }) => text)).toEqual(['first', 'second']);
    start();
    await outbox.loadOutbox();
    expect(list().map(({ text }) => text)).toEqual(['first', 'second']);
  });

  test('an unreadable value is an empty outbox', async () => {
    mockStorage.set('outbox', '{"broken');
    await outbox.loadOutbox();
    expect(list()).toEqual([]);
    mockStorage.set('outbox', '[{"text":1}]');
    start();
    await outbox.loadOutbox();
    expect(list()).toEqual([]);
  });
});

describe('removing', () => {
  beforeEach(async () => {
    mockSend = offline;
    await outbox.send('id-1', 'one');
    await outbox.send('id-2', 'two');
  });

  test('one message', async () => {
    await outbox.discard(outbox.getOutbox()[0].clientId);
    expect(list().map(({ text }) => text)).toEqual(['two']);
    expect(mockStorage.get('outbox')).not.toContain('one');
  });

  test('messages of a deleted request', async () => {
    await outbox.discardRequest('id-1');
    expect(list().map(({ text }) => text)).toEqual(['two']);
    expect(mockStorage.get('outbox')).not.toContain('one');
  });

  test('messages of requests that no longer exist', async () => {
    await outbox.keepRequests(['id-2']);
    expect(list().map(({ text }) => text)).toEqual(['two']);
    expect(mockStorage.get('outbox')).not.toContain('one');
  });

  test('everything, with the account', async () => {
    await outbox.clearOutbox();
    expect(list()).toEqual([]);
    expect(mockStorage.size).toBe(0);
  });

  test('everything, also what was kept before the app was closed', async () => {
    start();
    await outbox.clearOutbox();
    await outbox.loadOutbox();
    expect(list()).toEqual([]);
    expect(mockStorage.size).toBe(0);
  });

  test('a message removed while it is being sent does not come back', async () => {
    let fail: (error: Error) => void = () => {};
    mockSend = () => new Promise((_, reject) => (fail = reject));
    const sending = outbox.send('id-1', 'three');
    await new Promise((resolve) => setTimeout(resolve, 0));
    await outbox.clearOutbox();
    fail(new Error('Could not send the message'));
    await sending;
    expect(list()).toEqual([]);
    expect(mockStorage.size).toBe(0);
  });
});

test('listeners hear every change', async () => {
  const listener = jest.fn();
  const unsubscribe = outbox.onOutboxChange(listener);
  await outbox.send('id-1', 'hello');
  expect(listener).toHaveBeenCalled();
  unsubscribe();
  listener.mockClear();
  await outbox.clearOutbox();
  expect(listener).not.toHaveBeenCalled();
});

test('texts are not logged', async () => {
  const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
    jest.spyOn(console, method).mockImplementation(() => {}),
  );
  mockSend = offline;
  await outbox.send('id-1', 'SECRET');
  await outbox.retry(outbox.getOutbox()[0].clientId);
  for (const spy of spies) {
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  }
});
