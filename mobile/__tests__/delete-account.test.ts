import { beforeEach, expect, jest, test } from '@jest/globals';

import { loadContact, saveContact } from '../lib/trusted-contact';

type StatusModule = typeof import('../lib/account-status');
type LockModule = typeof import('../lib/lock');
type OutboxModule = typeof import('../lib/outbox');

type RpcResult = { error: { code: string; message: string } | null; status: number };

const OFFLINE: RpcResult = {
  error: { code: '', message: 'TypeError: Network request failed' },
  status: 0,
};

// The server and the session on the phone.
let mockAccountExists: boolean;
let mockSession: object | null;
// The answers to the next calls instead of the real ones.
let mockAnswers: { deletes: boolean; result: RpcResult }[];

const mockEncrypted = new Map<string, string>();
const mockSecure = new Map<string, string>();

jest.mock('../lib/supabase', () => ({
  encryptedStorage: {
    getItem: async (key: string) => mockEncrypted.get(key) ?? null,
    setItem: async (key: string, value: string) => void mockEncrypted.set(key, value),
    removeItem: async (key: string) => void mockEncrypted.delete(key),
  },
  supabase: {
    rpc: async () => {
      const answer = mockAnswers.shift();
      if (answer) {
        if (answer.deletes) mockAccountExists = false;
        return answer.result;
      }
      if (!mockSession) {
        const message = 'permission denied for function delete_my_account';
        return { error: { code: '42501', message }, status: 401 };
      }
      if (!mockAccountExists) {
        return { error: { code: '42501', message: 'not allowed' }, status: 403 };
      }
      mockAccountExists = false;
      return { error: null, status: 204 };
    },
    from: () => ({
      select: () => ({
        maybeSingle: async () => ({
          data: mockAccountExists ? { public_id: 'ABCDEFGHJKLM' } : null,
          error: null,
        }),
      }),
      upsert: async () => OFFLINE,
    }),
    auth: {
      getSession: async () => ({ data: { session: mockSession }, error: null }),
      signOut: async () => {
        mockSession = null;
        return { error: null };
      },
    },
  },
}));

jest.mock('expo-crypto', () => ({ randomUUID: () => globalThis.crypto.randomUUID() }));

jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockSecure.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockSecure.set(key, value),
  deleteItemAsync: async (key: string) => void mockSecure.delete(key),
}));

let accountStatus: StatusModule;
let lock: LockModule;
let outbox: OutboxModule;

// The platform is open on a ready account with an unsent message.
beforeEach(async () => {
  jest.resetModules();
  mockAccountExists = true;
  mockSession = { user: { id: 'user-1' } };
  mockAnswers = [];
  mockEncrypted.clear();
  mockSecure.clear();
  accountStatus = jest.requireActual<StatusModule>('../lib/account-status');
  lock = jest.requireActual<LockModule>('../lib/lock');
  outbox = jest.requireActual<OutboxModule>('../lib/outbox');
  lock.unlock();
  await accountStatus.checkAccount();
  expect(accountStatus.getAccountStatus()).toBe('ready');
  await outbox.send('id-1', 'unsent');
  expect(mockEncrypted.size).toBe(1);
});

async function nextVisit() {
  lock.unlock();
  await accountStatus.checkAccount();
}

test('locks the platform, and the next visit by code starts with the first run', async () => {
  await accountStatus.removeAccount();
  expect(mockAccountExists).toBe(false);
  expect(lock.isUnlocked()).toBe(false);
  await nextVisit();
  expect(accountStatus.getAccountStatus()).toBe('none');
});

test('nothing of the account stays on the phone', async () => {
  // Left over if SecureStore could not delete it after the confirmation.
  mockSecure.set('new_account', JSON.stringify({ publicId: 'ABCD', phrase: 'phrase' }));
  await accountStatus.removeAccount();
  expect(mockSession).toBeNull();
  expect(mockEncrypted.size).toBe(0);
  expect(outbox.getOutbox()).toEqual([]);
  expect(mockSecure.has('new_account')).toBe(false);
});

test('the trusted contact is erased with the account', async () => {
  await saveContact({ name: 'Тест', phone: '+77010000000', text: 'text' });
  await accountStatus.removeAccount();
  expect(await loadContact()).toBeNull();
  expect(mockSecure.size).toBe(0);
});

test('without a connection the trusted contact stays with the account', async () => {
  await saveContact({ name: 'Тест', phone: '+77010000000', text: 'text' });
  mockAnswers = [{ deletes: false, result: OFFLINE }];
  await expect(accountStatus.removeAccount()).rejects.toThrow();
  expect(await loadContact()).not.toBeNull();
});

test('after the deletion the phone does not know the account any more', async () => {
  expect(accountStatus.isAccountKnown()).toBe(true);
  await accountStatus.removeAccount();
  await nextVisit();
  expect(accountStatus.isAccountKnown()).toBe(false);
});

test('the calculator code stays', async () => {
  mockSecure.set('code_hash', 'salt:hash');
  await accountStatus.removeAccount();
  expect(mockSecure.get('code_hash')).toBe('salt:hash');
});

test('without a connection nothing is deleted and the platform stays open', async () => {
  mockAnswers = [{ deletes: false, result: OFFLINE }];
  await expect(accountStatus.removeAccount()).rejects.toThrow('Could not delete the account');
  expect(lock.isUnlocked()).toBe(true);
  expect(accountStatus.getAccountStatus()).toBe('ready');
  expect(mockSession).not.toBeNull();
  expect(mockEncrypted.size).toBe(1);
});

test('a retry after a lost answer succeeds: the account is already deleted', async () => {
  mockAnswers = [{ deletes: true, result: OFFLINE }];
  await expect(accountStatus.removeAccount()).rejects.toThrow();
  await accountStatus.removeAccount();
  expect(lock.isUnlocked()).toBe(false);
  expect(mockSession).toBeNull();
});

test('an error of a server on the way is no answer either', async () => {
  // The answer is not from the database: it has no code.
  const result = { error: { message: 'Bad gateway' }, status: 502 } as RpcResult;
  mockAnswers = [{ deletes: true, result }];
  await expect(accountStatus.removeAccount()).rejects.toThrow();
  await accountStatus.removeAccount();
  expect(lock.isUnlocked()).toBe(false);
});

test('the same when the server has already refused to refresh the session', async () => {
  mockAnswers = [{ deletes: true, result: OFFLINE }];
  await expect(accountStatus.removeAccount()).rejects.toThrow();
  mockSession = null;
  await accountStatus.removeAccount();
  expect(lock.isUnlocked()).toBe(false);
});

test('a refusal is not taken for a deletion', async () => {
  const denied = {
    error: { code: '42501', message: 'permission denied for function delete_my_account' },
    status: 401,
  };
  mockAnswers = [
    { deletes: false, result: OFFLINE },
    { deletes: false, result: denied },
  ];
  await expect(accountStatus.removeAccount()).rejects.toThrow();
  // The session is there, but this call went without it.
  await expect(accountStatus.removeAccount()).rejects.toThrow();
  expect(mockSession).not.toBeNull();
  expect(lock.isUnlocked()).toBe(true);
});

test('an account moved to another phone is not reported as deleted', async () => {
  // Recovery there removed it from this session.
  mockAccountExists = false;
  await expect(accountStatus.removeAccount()).rejects.toThrow('Could not delete the account');
});
