import { beforeEach, expect, jest, test } from '@jest/globals';

type StatusModule = typeof import('../lib/account-status');
type LockModule = typeof import('../lib/lock');
type SupabaseModule = typeof import('../lib/supabase');

// No session: the account check answers 'none' without the network.
jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(async () => ({ data: { session: null }, error: null })),
    },
  },
}));

jest.mock('../lib/auth', () => ({
  getAccount: jest.fn(),
}));

let accountStatus: StatusModule;
let lock: LockModule;
let getSession: jest.Mock<() => Promise<unknown>>;

// Fresh modules for every test: the app right after start.
beforeEach(() => {
  jest.resetModules();
  accountStatus = jest.requireActual<StatusModule>('../lib/account-status');
  lock = jest.requireActual<LockModule>('../lib/lock');
  const { supabase } = jest.requireMock<SupabaseModule>('../lib/supabase');
  getSession = supabase.auth.getSession as unknown as jest.Mock<() => Promise<unknown>>;
});

test('locking forgets the status, so the next visit starts with a new check', async () => {
  lock.unlock();
  await accountStatus.checkAccount();
  expect(accountStatus.getAccountStatus()).toBe('none');

  lock.lock();
  expect(accountStatus.getAccountStatus()).toBe('checking');
});

test('a check that ends after quick exit is not kept', async () => {
  let answer: (value: unknown) => void = () => {};
  getSession.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));

  lock.unlock();
  const check = accountStatus.checkAccount();
  lock.lock();
  answer({ data: { session: null }, error: null });
  await check;

  expect(accountStatus.getAccountStatus()).toBe('checking');
});

test('an account that becomes ready after quick exit is not kept', () => {
  lock.unlock();
  lock.lock();
  accountStatus.accountReady();
  expect(accountStatus.getAccountStatus()).toBe('checking');
});
