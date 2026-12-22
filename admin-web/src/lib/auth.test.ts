import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeSupabase } from '../test/fakeSupabase';

const mock = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./supabase', () => ({
  get supabase() {
    return mock.client;
  },
}));

const { loadAccount } = await import('./auth');

const USER = '11111111-1111-1111-1111-111111111111';
const SPECIALIST = { data: { role: 'lawyer', display_name: 'Юрист А', is_active: true }, error: null };
const NO_ROW = { data: null, error: null };

function session(metadata: Record<string, unknown>) {
  return { user: { id: USER, email: 'a@example.com', user_metadata: metadata } };
}

describe('loadAccount', () => {
  beforeEach(() => {
    mock.client = null;
  });

  it('finds the admin by their row in admins', async () => {
    const client = fakeSupabase({ admins: { data: { user_id: USER }, error: null } });
    mock.client = client;
    expect(await loadAccount(USER)).toEqual({ kind: 'admin' });
    expect(client.calls[0]).toEqual({
      table: 'admins',
      steps: [
        ['select', 'user_id'],
        ['eq', 'user_id', USER],
      ],
    });
    // The admin is never looked up as a specialist.
    expect(client.calls.map((c) => c.table)).toEqual(['admins']);
  });

  it('treats an account without an admins row as a specialist', async () => {
    mock.client = fakeSupabase({ admins: NO_ROW, specialists: SPECIALIST }, session({ password_changed_at: 'x' }));
    expect(await loadAccount(USER)).toEqual({
      kind: 'specialist',
      specialist: { role: 'lawyer', displayName: 'Юрист А' },
      mustChangePassword: false,
    });
  });

  it('asks a specialist with the temporary password to change it', async () => {
    mock.client = fakeSupabase({ admins: NO_ROW, specialists: SPECIALIST }, session({}));
    expect(await loadAccount(USER)).toMatchObject({ kind: 'specialist', mustChangePassword: true });
  });

  it('lets specialists in before the admins migration is applied (42501)', async () => {
    mock.client = fakeSupabase(
      { admins: { data: null, error: { code: '42501', message: 'permission denied' } }, specialists: SPECIALIST },
      session({ password_changed_at: 'x' }),
    );
    expect(await loadAccount(USER)).toMatchObject({ kind: 'specialist' });
  });

  it('gives no access to an account that is neither', async () => {
    mock.client = fakeSupabase({ admins: NO_ROW, specialists: NO_ROW });
    expect(await loadAccount(USER)).toBeNull();
  });

  it('gives no access to a deactivated specialist', async () => {
    mock.client = fakeSupabase({
      admins: NO_ROW,
      specialists: { data: { role: 'lawyer', display_name: 'A', is_active: false }, error: null },
    });
    expect(await loadAccount(USER)).toBeNull();
  });

  it('fails instead of guessing when the check itself fails', async () => {
    mock.client = fakeSupabase({ admins: { data: null, error: { code: 'PGRST301', message: 'jwt expired' } } });
    await expect(loadAccount(USER)).rejects.toThrow('Сессия истекла');
  });
});
