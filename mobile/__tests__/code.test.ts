import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import * as SecureStore from 'expo-secure-store';

import { checkCode, hasCode, isCodeFormat, saveCode } from '../lib/code';

async function sha256(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

// SecureStore is a Map in memory; SHA-256 and random bytes come from Web
// Crypto instead of the native modules.
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
  };
});

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: jest.fn(async (algorithm: string, data: string) => {
    if (algorithm !== 'SHA-256') throw new Error(`unexpected algorithm ${algorithm}`);
    const digest = await globalThis.crypto.subtle.digest(algorithm, new TextEncoder().encode(data));
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }),
  getRandomBytes: jest.fn((n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n))),
}));

async function stored(): Promise<string | null> {
  return SecureStore.getItemAsync('code_hash');
}

beforeEach(async () => {
  await SecureStore.deleteItemAsync('code_hash');
});

describe('isCodeFormat', () => {
  test.each(['0734', '12345678', '0000'])('accepts %s', (code) => {
    expect(isCodeFormat(code)).toBe(true);
  });

  test.each(['', '123', '123456789', '12a4', '12 34', '-1234', '1.234'])('rejects "%s"', (code) => {
    expect(isCodeFormat(code)).toBe(false);
  });
});

describe('saveCode', () => {
  test('keeps a random salt and SHA-256 of the salt and the code, not the code', async () => {
    await saveCode('0734');
    const value = await stored();
    expect(value).toMatch(/^[0-9a-f]{32}:[0-9a-f]{64}$/);

    const [salt, hash] = value!.split(':');
    expect(hash).toBe(await sha256(salt + '0734'));
    expect(hash).not.toBe(await sha256('0734'));
    expect(await hasCode()).toBe(true);
  });

  test('the same code saved twice gets a new salt and a new hash', async () => {
    await saveCode('0734');
    const first = await stored();
    await saveCode('0734');
    const second = await stored();
    expect(second).not.toBe(first);
    expect(await checkCode('0734')).toBe(true);
  });

  test.each(['123', '123456789', '12a4', ''])('rejects "%s" and stores nothing', async (code) => {
    await expect(saveCode(code)).rejects.toThrow('4 to 8 digits');
    expect(await stored()).toBeNull();
    expect(await hasCode()).toBe(false);
  });
});

describe('checkCode', () => {
  test('there is no code before setup', async () => {
    expect(await hasCode()).toBe(false);
    expect(await checkCode('0734')).toBe(false);
  });

  test('accepts the saved code', async () => {
    await saveCode('0734');
    expect(await checkCode('0734')).toBe(true);
  });

  test.each(['0735', '734', '07340', '4370', '0000', '073a'])('rejects the wrong code %s', async (code) => {
    await saveCode('0734');
    expect(await checkCode(code)).toBe(false);
  });

  test('after a change only the new code works', async () => {
    await saveCode('1111');
    await saveCode('2222');
    expect(await checkCode('1111')).toBe(false);
    expect(await checkCode('2222')).toBe(true);
  });
});
