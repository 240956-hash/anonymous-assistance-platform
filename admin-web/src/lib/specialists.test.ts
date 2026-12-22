import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeSupabase } from '../test/fakeSupabase';

const mock = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./supabase', () => ({
  get supabase() {
    return mock.client;
  },
}));

const { aiServiceUrl, createSpecialist } = await import('./specialists');

const TOKEN = 'admin-access-token';
const INPUT = { email: 'new@example.com', displayName: 'Новый юрист', role: 'lawyer' as const };
const CREATED = {
  specialist: {
    id: 'b0000000-0000-0000-0000-00000000000b',
    email: 'new@example.com',
    role: 'lawyer',
    display_name: 'Новый юрист',
    is_active: true,
    created_at: '2026-12-22T10:00:00+00:00',
  },
  temporary_password: 'Temp-Password-123!xyz',
};

function answer(status: number, body: unknown = { detail: 'server text that is never shown' }) {
  return vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
}

describe('createSpecialist (POST /admin/specialists)', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_AI_SERVICE_URL', 'https://ai.example.com/');
    mock.client = fakeSupabase({}, { access_token: TOKEN, user: { id: 'admin' } });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends the admin's own token and returns the temporary password once", async () => {
    const fetch = answer(201, CREATED);
    vi.stubGlobal('fetch', fetch);

    const result = await createSpecialist(INPUT);

    expect(result.temporaryPassword).toBe('Temp-Password-123!xyz');
    expect(result.specialist).toMatchObject({ id: CREATED.specialist.id, email: 'new@example.com', role: 'lawyer' });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://ai.example.com/admin/specialists');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body as string)).toEqual({
      email: 'new@example.com',
      display_name: 'Новый юрист',
      role: 'lawyer',
    });
    expect(init.credentials).toBe('omit');
    expect(init.cache).toBe('no-store');
  });

  it.each([
    [401, 'Сессия истекла'],
    [403, 'только администратор'],
    [409, 'Аккаунт с этим email уже есть'],
    [422, 'проверьте email'],
    [503, 'Попробуйте позже'],
  ])('shows a fixed text for status %i, never the server message', async (status, text) => {
    vi.stubGlobal('fetch', answer(status));
    const error = await createSpecialist(INPUT).catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain(text);
    expect((error as Error).message).not.toContain('server text');
  });

  it('reports a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(createSpecialist(INPUT)).rejects.toThrow('Нет связи с сервером');
  });

  it('does not call the service without a session', async () => {
    const fetch = answer(201, CREATED);
    vi.stubGlobal('fetch', fetch);
    mock.client = fakeSupabase({}, null);
    await expect(createSpecialist(INPUT)).rejects.toThrow('Сессия истекла');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not call the service when its address is not set', async () => {
    const fetch = answer(201, CREATED);
    vi.stubGlobal('fetch', fetch);
    vi.stubEnv('VITE_AI_SERVICE_URL', '');
    await expect(createSpecialist(INPUT)).rejects.toThrow('VITE_AI_SERVICE_URL');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('treats a 201 without a password as an unknown result', async () => {
    vi.stubGlobal('fetch', answer(201, { specialist: CREATED.specialist }));
    await expect(createSpecialist(INPUT)).rejects.toThrow('Специалист мог быть создан');
  });
});

describe('aiServiceUrl', () => {
  it('accepts HTTPS and local HTTP and drops the trailing slash', () => {
    expect(aiServiceUrl('https://ai.example.com/')).toBe('https://ai.example.com');
    expect(aiServiceUrl('http://localhost:8000')).toBe('http://localhost:8000');
    expect(aiServiceUrl('http://127.0.0.1:8000/')).toBe('http://127.0.0.1:8000');
  });

  it('refuses a missing address and plain HTTP to another host', () => {
    expect(() => aiServiceUrl(undefined)).toThrow('VITE_AI_SERVICE_URL');
    expect(() => aiServiceUrl('not a url')).toThrow('VITE_AI_SERVICE_URL');
    expect(() => aiServiceUrl('http://ai.example.com')).toThrow('https://');
  });
});
