import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeSupabase } from '../test/fakeSupabase';

const mock = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./supabase', () => ({
  get supabase() {
    return mock.client;
  },
}));

const { AuthApiError } = await import('@supabase/supabase-js');
const { changePassword, loadAccount } = await import('./auth');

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
    mock.client = fakeSupabase({ admins: NO_ROW, specialists: SPECIALIST }, session({}));
    expect(await loadAccount(USER)).toEqual({
      kind: 'specialist',
      specialist: { role: 'lawyer', displayName: 'Юрист А' },
      mustChangePassword: false,
    });
  });

  it('asks an account created by the admin (must_change_password) to change the password', async () => {
    mock.client = fakeSupabase(
      { admins: NO_ROW, specialists: SPECIALIST },
      session({ must_change_password: true }),
    );
    expect(await loadAccount(USER)).toMatchObject({ kind: 'specialist', mustChangePassword: true });
  });

  it('does not ask an account without the flag, such as the old test accounts', async () => {
    for (const metadata of [{}, { must_change_password: false }, { must_change_password: 'true' }]) {
      mock.client = fakeSupabase({ admins: NO_ROW, specialists: SPECIALIST }, session(metadata));
      expect(await loadAccount(USER)).toMatchObject({ kind: 'specialist', mustChangePassword: false });
    }
  });

  it('lets specialists in before the admins migration is applied (42501)', async () => {
    mock.client = fakeSupabase(
      { admins: { data: null, error: { code: '42501', message: 'permission denied' } }, specialists: SPECIALIST },
      session({}),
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

describe('changePassword', () => {
  it('checks the current password, then sets the new one and clears the flag', async () => {
    const client = fakeSupabase({}, session({ must_change_password: true }));
    mock.client = client;
    await changePassword('temporary-password', 'my-new-password-42');
    expect(client.authCalls).toEqual([
      ['signInWithPassword', { email: 'a@example.com', password: 'temporary-password' }],
      ['updateUser', { password: 'my-new-password-42', data: { must_change_password: false } }],
    ]);
  });

  it('changes nothing when the current password is wrong', async () => {
    const wrong = new AuthApiError('Invalid login credentials', 400, 'invalid_credentials');
    const client = fakeSupabase({}, session({ must_change_password: true }), { signIn: { error: wrong } });
    mock.client = client;
    await expect(changePassword('wrong', 'my-new-password-42')).rejects.toThrow('Текущий пароль указан неверно');
    expect(client.authCalls.map(([name]) => name)).toEqual(['signInWithPassword']);
  });

  it('shows a fixed text when the server rejects the new password', async () => {
    const weak = new AuthApiError('Password is known to be weak', 422, 'weak_password');
    mock.client = fakeSupabase({}, session({ must_change_password: true }), { update: { error: weak } });
    await expect(changePassword('temporary-password', 'my-new-password-42')).rejects.toThrow('Пароль слишком простой');
  });
});
