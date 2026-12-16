import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';

import {
  closeRequest,
  createRequest,
  deleteRequest,
  getRequest,
  listMessages,
  RejectedError,
  sendMessage,
} from '../lib/requests';
import { newSubmission } from '../lib/submission';

jest.mock('expo-crypto', () => ({ randomUUID: () => globalThis.crypto.randomUUID() }));

// The real supabase-js client; its fetch goes to the server below.
jest.mock('../lib/supabase', () => {
  const { createClient } =
    jest.requireActual<typeof import('@supabase/supabase-js')>('@supabase/supabase-js');
  const supabase = createClient('http://server.test', 'publishable-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => mockServer(String(input), init) },
  });
  supabase.auth.getSession = jest.fn(async () => ({
    data: { session: { access_token: 'token', user: { id: 'user-1' } } },
    error: null,
  })) as unknown as typeof supabase.auth.getSession;
  return { supabase };
});

type Row = Record<string, unknown>;

// A small PostgREST: two tables with their unique keys, as in the migrations.
const tables: Record<string, Row[]> = {};
// What happens to the next calls: 'lost' saves the row but the answer never
// comes, 'offline' does not reach the server, 'refused' is a server error.
let faults: ('lost' | 'offline' | 'refused')[] = [];

function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

async function mockServer(input: string, init?: RequestInit): Promise<Response> {
  const fault = faults.shift();
  if (fault === 'offline') {
    throw new TypeError('Network request failed');
  }
  if (fault === 'refused') {
    return json(400, { code: '22023', message: 'text must be 1 to 5000 characters' });
  }
  const url = new URL(input);
  const name = url.pathname.replace('/rest/v1/', '');
  const response = name.startsWith('rpc/') ? rpc(init) : table(name, url, init);
  if (fault === 'lost') {
    throw new TypeError('Network request failed');
  }
  return response;
}

function rpc(init?: RequestInit): Response {
  const { request_id: id } = JSON.parse(String(init?.body)) as { request_id: string };
  if (!tables.requests.some((row) => row.id === id)) {
    return json(400, { code: 'P0002', message: 'request not found' });
  }
  tables.requests = tables.requests.filter((row) => row.id !== id);
  return json(204);
}

function table(name: string, url: URL, init?: RequestInit): Response {
  if (init?.method === 'POST') {
    const row = JSON.parse(String(init.body)) as Row;
    const key = name === 'messages' ? ['author_id', 'client_id'] : ['id'];
    if (tables[name].some((other) => key.every((column) => other[column] === row[column]))) {
      const ignored =
        url.searchParams.get('on_conflict') === key.join(',') &&
        new Headers(init.headers).get('Prefer')?.includes('resolution=ignore-duplicates');
      return ignored ? json(201) : json(409, { code: '23505', message: 'duplicate key' });
    }
    tables[name].push(row);
    return json(201);
  }
  const rows = tables[name].filter((row) =>
    [...url.searchParams].every(([key, value]) => !value.startsWith('eq.') || `eq.${row[key]}` === value),
  );
  if (init?.method === 'PATCH') {
    rows.forEach((row) => Object.assign(row, JSON.parse(String(init.body))));
    return json(204);
  }
  return json(200, rows);
}

beforeEach(() => {
  tables.requests = [];
  tables.messages = [];
  faults = [];
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('creating a request', () => {
  test('the same id twice is one request', async () => {
    await createRequest('id-1', 'legal', 'text');
    await createRequest('id-1', 'legal', 'text');
    expect(tables.requests).toEqual([
      { id: 'id-1', user_id: 'user-1', category: 'legal', text: 'text' },
    ]);
  });

  test('a server refusal is told apart from a lost connection', async () => {
    faults = ['refused', 'offline'];
    await expect(createRequest('id-1', 'legal', 'text')).rejects.toBeInstanceOf(RejectedError);
    const offline = createRequest('id-1', 'legal', 'text');
    await expect(offline).rejects.toThrow('Could not create the request');
    await expect(offline).rejects.not.toBeInstanceOf(RejectedError);
  });

  test('a second tap while the first is sent joins it', async () => {
    const submission = newSubmission();
    const ids = await Promise.all([
      submission.submit('legal', 'text'),
      submission.submit('legal', 'text'),
    ]);
    expect(tables.requests.map((row) => row.id)).toEqual([ids[0]]);
    expect(ids[1]).toBe(ids[0]);
  });

  test('a retry after a lost answer does not create a duplicate', async () => {
    const submission = newSubmission();
    faults = ['lost'];
    await expect(submission.submit('psych', 'text')).rejects.toThrow();
    expect(submission.unanswered()).toBe(true);
    const id = await submission.submit('psych', 'text');
    expect(tables.requests.map((row) => row.id)).toEqual([id]);
  });

  test('a retry after a lost answer repeats the first text: it may be saved already', async () => {
    const submission = newSubmission();
    faults = ['offline'];
    await expect(submission.submit('psych', 'first')).rejects.toThrow();
    await submission.submit('legal', 'second');
    expect(tables.requests).toMatchObject([{ category: 'psych', text: 'first' }]);
  });

  test('after a refusal nothing is saved, so the text can change', async () => {
    const submission = newSubmission();
    faults = ['refused'];
    await expect(submission.submit('psych', 'first')).rejects.toThrow();
    expect(submission.unanswered()).toBe(false);
    await submission.submit('legal', 'second');
    expect(tables.requests).toMatchObject([{ category: 'legal', text: 'second' }]);
  });

  test('two submissions are two requests', async () => {
    await newSubmission().submit('legal', 'text');
    await newSubmission().submit('legal', 'text');
    expect(tables.requests).toHaveLength(2);
  });
});

describe('messages', () => {
  test('resending with the same client ID is one message', async () => {
    faults = ['lost'];
    await expect(sendMessage('id-1', 'text', 'client-1')).rejects.toThrow();
    await sendMessage('id-1', 'text', 'client-1');
    expect(tables.messages).toHaveLength(1);
  });

  test('loaded messages carry the client ID, to recognise the sent ones', async () => {
    await sendMessage('id-1', 'text', 'client-1');
    expect(await listMessages('id-1')).toMatchObject([{ client_id: 'client-1' }]);
  });
});

describe('closing a request', () => {
  test('only this request is closed', async () => {
    await createRequest('id-1', 'legal', 'text');
    await createRequest('id-2', 'legal', 'text');
    await closeRequest('id-1');
    expect(await getRequest('id-1')).toMatchObject({ status: 'closed' });
    expect(await getRequest('id-2')).not.toMatchObject({ status: 'closed' });
  });

  test('a retry after a lost answer succeeds', async () => {
    await createRequest('id-1', 'legal', 'text');
    faults = ['lost'];
    await expect(closeRequest('id-1')).rejects.toThrow('Could not close the request');
    await closeRequest('id-1');
    expect(await getRequest('id-1')).toMatchObject({ status: 'closed' });
  });

  test('without a connection it fails and the request stays open', async () => {
    await createRequest('id-1', 'legal', 'text');
    faults = ['offline'];
    await expect(closeRequest('id-1')).rejects.toThrow('Could not close the request');
    expect(await getRequest('id-1')).not.toMatchObject({ status: 'closed' });
  });
});

describe('deleting a request', () => {
  test('the request is gone', async () => {
    await createRequest('id-1', 'legal', 'text');
    await deleteRequest('id-1');
    expect(await getRequest('id-1')).toBeNull();
  });

  test('a retry after a lost answer succeeds: the request is already deleted', async () => {
    await createRequest('id-1', 'legal', 'text');
    faults = ['lost'];
    await expect(deleteRequest('id-1')).rejects.toThrow('Could not delete the request');
    await expect(deleteRequest('id-1')).resolves.toBeUndefined();
  });

  test('without a connection it fails and the request stays', async () => {
    await createRequest('id-1', 'legal', 'text');
    faults = ['offline'];
    await expect(deleteRequest('id-1')).rejects.toThrow('Could not delete the request');
    expect(await getRequest('id-1')).toMatchObject({ id: 'id-1' });
  });
});

test('texts are not logged and not in the errors', async () => {
  const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
    jest.spyOn(console, method).mockImplementation(() => {}),
  );
  faults = ['refused', 'offline', 'refused', 'offline'];
  const errors = [
    await createRequest('id-1', 'legal', 'SECRET').catch(String),
    await createRequest('id-1', 'legal', 'SECRET').catch(String),
    await sendMessage('id-1', 'SECRET', 'client-1').catch(String),
    await sendMessage('id-1', 'SECRET', 'client-1').catch(String),
  ];
  expect(errors.join()).not.toContain('SECRET');
  for (const spy of spies) {
    expect(spy).not.toHaveBeenCalled();
  }
});
