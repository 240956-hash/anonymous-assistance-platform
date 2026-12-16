import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { AppStateStatus } from 'react-native';

type StatusModule = typeof import('../lib/account-status');
type LockModule = typeof import('../lib/lock');
type SupabaseModule = typeof import('../lib/supabase');
type AuthModule = typeof import('../lib/auth');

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
  registerAccount: jest.fn(),
}));

// SecureStore is a Map in memory, as in code.test.ts.
jest.mock('expo-secure-store', () => {
  const items = new Map<string, string>();
  return {
    items,
    getItemAsync: jest.fn(async (key: string) => items.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      items.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      items.delete(key);
    }),
  };
});

// Only to see that nothing is written there.
jest.mock('@react-native-async-storage/async-storage', () => {
  const storage = {
    getItem: jest.fn(),
    setItem: jest.fn(),
    mergeItem: jest.fn(),
    removeItem: jest.fn(),
    clear: jest.fn(),
    multiGet: jest.fn(),
    multiSet: jest.fn(),
    multiMerge: jest.fn(),
    multiRemove: jest.fn(),
  };
  return { __esModule: true, default: storage, ...storage };
});

type SecureStoreMock = {
  items: Map<string, string>;
  getItemAsync: jest.Mock<(key: string) => Promise<string | null>>;
  setItemAsync: jest.Mock<(key: string, value: string) => Promise<void>>;
};

let accountStatus: StatusModule;
let lock: LockModule;
let getSession: jest.Mock<() => Promise<unknown>>;
let getAccount: jest.Mock<() => Promise<unknown>>;
let registerAccount: jest.Mock<() => Promise<unknown>>;
let secureStore: SecureStoreMock;
// The AppState listener that lib/lock.ts registers when it is loaded.
let setAppState: (state: AppStateStatus) => void;

// Fresh modules for every test: the app right after start.
beforeEach(() => {
  jest.resetModules();
  accountStatus = jest.requireActual<StatusModule>('../lib/account-status');
  lock = jest.requireActual<LockModule>('../lib/lock');
  const { supabase } = jest.requireMock<SupabaseModule>('../lib/supabase');
  getSession = supabase.auth.getSession as unknown as jest.Mock<() => Promise<unknown>>;
  const auth = jest.requireMock<AuthModule>('../lib/auth');
  getAccount = auth.getAccount as unknown as jest.Mock<() => Promise<unknown>>;
  registerAccount = auth.registerAccount as unknown as jest.Mock<() => Promise<unknown>>;
  secureStore = jest.requireMock<SecureStoreMock>('expo-secure-store');
  const { AppState } = jest.requireActual<typeof import('react-native')>('react-native');
  setAppState = jest.mocked(AppState.addEventListener).mock.calls[0][1] as (
    state: AppStateStatus,
  ) => void;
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
  const session = new Promise((resolve) => (answer = resolve));
  getSession.mockImplementationOnce(() => session);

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

// Without internet home and SOS open only on a phone that has an account
// (AAP-69).
describe('an account on this phone', () => {
  const SESSION = { data: { session: {} }, error: null };

  async function visit() {
    lock.lock();
    lock.unlock();
    await accountStatus.checkAccount();
  }

  function online(account: object | null) {
    getSession.mockResolvedValueOnce(SESSION);
    getAccount.mockResolvedValueOnce(account);
  }

  function offline() {
    getSession.mockResolvedValueOnce(SESSION);
    getAccount.mockRejectedValueOnce(new Error('Account check failed'));
  }

  test('is not known on the first run', async () => {
    await visit();
    expect(accountStatus.getAccountStatus()).toBe('none');
    expect(accountStatus.isAccountKnown()).toBe(false);
  });

  test('is not known without internet when only the session is there', async () => {
    // The app signed in, but the registration did not go through.
    offline();
    await visit();
    expect(accountStatus.getAccountStatus()).toBe('failed');
    expect(accountStatus.isAccountKnown()).toBe(false);
  });

  test('is known without internet after a visit with internet', async () => {
    online({ publicId: 'ABCD' });
    await visit();
    expect(accountStatus.isAccountKnown()).toBe(true);
    offline();
    await visit();
    expect(accountStatus.getAccountStatus()).toBe('failed');
    expect(accountStatus.isAccountKnown()).toBe(true);
  });

  test('is known before the server answers', async () => {
    online({ publicId: 'ABCD' });
    await visit();
    lock.lock();
    expect(accountStatus.isAccountKnown()).toBe(false);

    getSession.mockImplementationOnce(() => new Promise(() => {}));
    lock.unlock();
    void accountStatus.checkAccount();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(accountStatus.getAccountStatus()).toBe('checking');
    expect(accountStatus.isAccountKnown()).toBe(true);
  });

  test('is known after recovery', async () => {
    await visit();
    accountStatus.accountReady();
    expect(accountStatus.isAccountKnown()).toBe(true);
    offline();
    await visit();
    expect(accountStatus.isAccountKnown()).toBe(true);
  });

  test('is forgotten when the server has no account for this phone', async () => {
    online({ publicId: 'ABCD' });
    await visit();
    online(null);
    await visit();
    expect(accountStatus.getAccountStatus()).toBe('none');
    expect(accountStatus.isAccountKnown()).toBe(false);
    offline();
    await visit();
    expect(accountStatus.isAccountKnown()).toBe(false);
  });

  test('is known only after its ID and phrase are confirmed', async () => {
    registerAccount.mockResolvedValueOnce({ publicId: 'ABCD', phrase: 'phrase' });
    await visit();
    await accountStatus.createAccount();
    expect(accountStatus.isAccountKnown()).toBe(false);
    await accountStatus.confirmNewAccount();
    expect(accountStatus.isAccountKnown()).toBe(true);
    offline();
    await visit();
    expect(accountStatus.isAccountKnown()).toBe(true);
  });
});

describe('new account', () => {
  const ACCOUNT = {
    publicId: 'ABCD-EFGH-JKLM',
    phrase: 'abandon ability able about above absent',
  };

  // Whether SecureStore holds the ID and the phrase.
  function kept(): boolean {
    return [...secureStore.items.values()].some(
      (value) => value.includes(ACCOUNT.publicId) && value.includes(ACCOUNT.phrase),
    );
  }

  // The user is on the ID and phrase screen of a just registered account.
  async function register() {
    registerAccount.mockResolvedValueOnce(ACCOUNT);
    lock.unlock();
    await accountStatus.checkAccount();
    expect(accountStatus.getAccountStatus()).toBe('none');
    expect(await accountStatus.createAccount()).toEqual(ACCOUNT);
    expect(accountStatus.getAccountStatus()).toBe('unconfirmed');
  }

  async function nextVisit() {
    lock.unlock();
    await accountStatus.checkAccount();
  }

  test('the ID and the phrase are kept in SecureStore, not in AsyncStorage', async () => {
    await register();
    expect(kept()).toBe(true);
    const asyncStorage = jest.requireMock<{ default: Record<string, jest.Mock> }>(
      '@react-native-async-storage/async-storage',
    ).default;
    for (const call of Object.values(asyncStorage)) {
      expect(call).not.toHaveBeenCalled();
    }
  });

  test('after quick exit the next visit by code opens the same ID and phrase', async () => {
    await register();
    lock.lock();
    // Not in memory while the platform is locked.
    expect(accountStatus.getNewAccount()).toBeNull();

    await nextVisit();
    expect(accountStatus.getAccountStatus()).toBe('unconfirmed');
    expect(accountStatus.getNewAccount()).toEqual(ACCOUNT);
  });

  test('after leaving the app the next visit opens them too', async () => {
    await register();
    setAppState('background');
    setAppState('active');

    await nextVisit();
    expect(accountStatus.getAccountStatus()).toBe('unconfirmed');
    expect(accountStatus.getNewAccount()).toEqual(ACCOUNT);
  });

  test('they are opened again without the network', async () => {
    await register();
    lock.lock();
    getSession.mockClear();

    await nextVisit();
    expect(accountStatus.getNewAccount()).toEqual(ACCOUNT);
    expect(getSession).not.toHaveBeenCalled();
  });

  test('a registration that ends after quick exit is kept too', async () => {
    let answer: (account: typeof ACCOUNT) => void = () => {};
    const registration = new Promise((resolve) => (answer = resolve));
    registerAccount.mockImplementationOnce(() => registration);
    lock.unlock();
    await accountStatus.checkAccount();
    const creating = accountStatus.createAccount();
    lock.lock();
    answer(ACCOUNT);
    await creating;
    expect(accountStatus.getAccountStatus()).toBe('checking');
    expect(accountStatus.getNewAccount()).toBeNull();

    await nextVisit();
    expect(accountStatus.getNewAccount()).toEqual(ACCOUNT);
  });

  test('a visit while that registration is still running opens its ID and phrase', async () => {
    let answer: (account: typeof ACCOUNT) => void = () => {};
    const registration = new Promise((resolve) => (answer = resolve));
    registerAccount.mockImplementationOnce(() => registration);
    lock.unlock();
    await accountStatus.checkAccount();
    const creating = accountStatus.createAccount();
    lock.lock();

    lock.unlock();
    const check = accountStatus.checkAccount();
    // The first-run screen does not open meanwhile.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(accountStatus.getAccountStatus()).toBe('checking');
    answer(ACCOUNT);
    await Promise.all([creating, check]);
    expect(accountStatus.getAccountStatus()).toBe('unconfirmed');
    expect(accountStatus.getNewAccount()).toEqual(ACCOUNT);
  });

  test('if that registration fails, the visit goes on as usual', async () => {
    let fail: (error: Error) => void = () => {};
    const registration = new Promise((_, reject) => (fail = reject));
    registerAccount.mockImplementationOnce(() => registration);
    lock.unlock();
    await accountStatus.checkAccount();
    const creating = accountStatus.createAccount();
    lock.lock();

    lock.unlock();
    const check = accountStatus.checkAccount();
    fail(new Error('Registration failed'));
    await expect(creating).rejects.toThrow('Registration failed');
    await check;
    expect(accountStatus.getAccountStatus()).toBe('none');
  });

  test('the confirmation deletes them and opens the home screen', async () => {
    await register();
    await accountStatus.confirmNewAccount();
    expect(accountStatus.getAccountStatus()).toBe('ready');
    expect(accountStatus.getNewAccount()).toBeNull();
    expect(kept()).toBe(false);

    lock.lock();
    getSession.mockResolvedValueOnce({ data: { session: {} }, error: null });
    getAccount.mockResolvedValueOnce({ publicId: ACCOUNT.publicId });
    await nextVisit();
    expect(accountStatus.getAccountStatus()).toBe('ready');
    expect(accountStatus.getNewAccount()).toBeNull();
  });

  test('nothing is logged', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
      jest.spyOn(console, method).mockImplementation(() => {}),
    );
    try {
      await register();
      lock.lock();
      await nextVisit();
      await accountStatus.confirmNewAccount();
      for (const spy of spies) {
        expect(spy).not.toHaveBeenCalled();
      }
    } finally {
      for (const spy of spies) {
        spy.mockRestore();
      }
    }
  });

  test('a stored value that is not an account is ignored', async () => {
    await register();
    lock.lock();
    for (const key of secureStore.items.keys()) {
      secureStore.items.set(key, '{"publicId":1}');
    }

    await nextVisit();
    expect(accountStatus.getAccountStatus()).toBe('none');
    expect(accountStatus.getNewAccount()).toBeNull();
  });

  test('an error reading SecureStore does not keep the platform closed', async () => {
    secureStore.getItemAsync.mockRejectedValueOnce(new Error('Keystore'));
    await nextVisit();
    expect(accountStatus.getAccountStatus()).toBe('none');
  });

  test('if SecureStore cannot save them, they are still shown', async () => {
    secureStore.setItemAsync.mockRejectedValueOnce(new Error('Keystore'));
    await register();
    expect(accountStatus.getNewAccount()).toEqual(ACCOUNT);
  });
});
