import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';

import { type ChatState, openChat } from '../lib/chat';

// The chat on the real supabase-js client, with its real Realtime channels.
// Only the network is replaced: REST and the WebSocket below.

jest.mock('expo-crypto', () => ({}));
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => {} }),
}));

type Row = { id: string; text: string };
type Join = { socket: MockSocket; topic: string; ref: string; config: JoinConfig };
type JoinConfig = {
  postgres_changes: { event: string; table: string }[];
  postgres_changes_options?: { wait?: boolean };
};

// Messages in the database.
let mockRows: Row[] = [];
// Subscriptions that the server has received, newest last.
let mockJoins: Join[] = [];

class MockSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: object) => void) | null = null;
  onerror: ((event: object) => void) | null = null;

  constructor() {
    setTimeout(() => {
      this.readyState = 1;
      this.onopen?.();
    }, 0);
  }

  // The protocol is [join_ref, ref, topic, event, payload].
  send(data: string) {
    const [, ref, topic, event, payload] = JSON.parse(data) as [
      string,
      string,
      string,
      string,
      { config: JoinConfig },
    ];
    if (event === 'phx_join') {
      mockJoins.push({ socket: this, topic, ref, config: payload.config });
    } else {
      this.reply(topic, ref, {});
    }
  }

  reply(topic: string, ref: string, response: object) {
    const message = [ref, ref, topic, 'phx_reply', { status: 'ok', response }];
    this.onmessage?.({ data: JSON.stringify(message) });
  }

  // The connection is lost.
  drop() {
    this.readyState = 3;
    this.onclose?.({ code: 1006, wasClean: false });
  }

  close() {
    this.readyState = 3;
    this.onclose?.({ code: 1000, wasClean: true });
  }
}

jest.mock('../lib/supabase', () => {
  const { createClient } =
    jest.requireActual<typeof import('@supabase/supabase-js')>('@supabase/supabase-js');
  const respond = async (input: unknown) => {
    const row = { id: 'id-1', status: 'new', created_at: '2026-12-16T10:00:00+00:00' };
    const isRequest = String(input).includes('/requests');
    const messages = mockRows.map((message) => ({ ...message, created_at: row.created_at }));
    return new Response(JSON.stringify(isRequest ? [row] : messages), { status: 200 });
  };
  // The client is created before the class above, so look it up on use.
  function transport() {
    return new MockSocket();
  }
  return {
    supabase: createClient('http://server.test', 'publishable-key', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: respond },
      realtime: { transport: transport as unknown as typeof WebSocket },
    }),
  };
});

// The server now follows the tables: with wait it answers only then.
function confirm({ socket, topic, ref, config }: Join) {
  const changes = config.postgres_changes.map((change, i) => ({ ...change, id: i + 1 }));
  socket.reply(topic, ref, { postgres_changes: changes });
}

let state: ChatState;
let close: () => void;
const shown = () => state.messages.map((message) => message.id);
const lastJoin = () => mockJoins[mockJoins.length - 1];

beforeEach(async () => {
  jest.useFakeTimers();
  mockRows = [{ id: 'a', text: 'a' }];
  mockJoins = [];
  ({ close } = openChat('id-1', (next) => (state = next)));
  await jest.advanceTimersByTimeAsync(100);
});

afterEach(async () => {
  close();
  await jest.advanceTimersByTimeAsync(120_000);
  jest.useRealTimers();
});

test('asks the server to confirm only once it follows the tables', () => {
  expect(mockJoins).toHaveLength(1);
  expect(lastJoin().config.postgres_changes_options).toMatchObject({ wait: true });
  expect(lastJoin().config.postgres_changes.map(({ event, table }) => `${event} ${table}`)).toEqual([
    'INSERT messages',
    'UPDATE requests',
  ]);
});

test('a message saved before the confirmation is loaded after it', async () => {
  expect(shown()).toEqual(['a']);
  // Saved after the first load. Realtime does not send it: the server does
  // not follow the table yet.
  mockRows.push({ id: 'b', text: 'b' });
  await jest.advanceTimersByTimeAsync(5000);
  expect(state.live).toBe(false);
  expect(shown()).toEqual(['a']);

  confirm(lastJoin());
  await jest.advanceTimersByTimeAsync(100);
  expect(state.live).toBe(true);
  expect(shown()).toEqual(['a', 'b']);
});

test('the same after a reconnect', async () => {
  confirm(lastJoin());
  await jest.advanceTimersByTimeAsync(100);
  const before = mockJoins.length;

  lastJoin().socket.drop();
  await jest.advanceTimersByTimeAsync(0);
  expect(state.live).toBe(false);
  await jest.advanceTimersByTimeAsync(3000);
  expect(mockJoins.length).toBeGreaterThan(before);
  expect(lastJoin().config.postgres_changes_options).toMatchObject({ wait: true });

  mockRows.push({ id: 'b', text: 'b' });
  expect(shown()).toEqual(['a']);
  confirm(lastJoin());
  await jest.advanceTimersByTimeAsync(100);
  expect(state.live).toBe(true);
  expect(shown()).toEqual(['a', 'b']);
});
