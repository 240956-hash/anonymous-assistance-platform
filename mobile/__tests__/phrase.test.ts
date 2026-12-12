import { afterEach, describe, expect, jest, test } from '@jest/globals';
import * as Crypto from 'expo-crypto';

import { PHRASE_WORDS, generatePhrase, isValidPhrase, normalizePhrase } from '../lib/phrase';
import { WORDLIST } from '../lib/wordlist';

// Random bytes come from Web Crypto instead of the native module.
jest.mock('expo-crypto', () => ({
  getRandomBytes: jest.fn((n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n))),
}));

const getRandomBytes = jest.mocked(Crypto.getRandomBytes);

afterEach(() => {
  jest.clearAllMocks();
});

test('the word list has 2048 different words', () => {
  expect(WORDLIST).toHaveLength(2048);
  expect(new Set(WORDLIST).size).toBe(2048);
});

describe('generatePhrase', () => {
  test('gives 6 words from the list', () => {
    for (let i = 0; i < 200; i++) {
      const words = generatePhrase().split(' ');
      expect(words).toHaveLength(PHRASE_WORDS);
      for (const word of words) {
        expect(WORDLIST).toContain(word);
      }
    }
  });

  test('takes 2 random bytes per word', () => {
    generatePhrase();
    expect(getRandomBytes).toHaveBeenCalledWith(12);
  });

  test('uses the low 11 bits of each pair of bytes', () => {
    getRandomBytes.mockReturnValueOnce(new Uint8Array(12).fill(0x00));
    expect(generatePhrase()).toBe('abandon abandon abandon abandon abandon abandon');

    getRandomBytes.mockReturnValueOnce(new Uint8Array(12).fill(0xff));
    expect(generatePhrase()).toBe('zoo zoo zoo zoo zoo zoo');

    // The high 5 bits are dropped: 0xf801 gives 1 and 0x0800 gives 0.
    getRandomBytes.mockReturnValueOnce(
      new Uint8Array([0xf8, 0x01, 0x07, 0xff, 0x00, 0x02, 0x08, 0x00, 0x00, 0x03, 0x04, 0x00]),
    );
    expect(generatePhrase()).toBe(
      [WORDLIST[1], WORDLIST[2047], WORDLIST[2], WORDLIST[0], WORDLIST[3], WORDLIST[1024]].join(' '),
    );
  });

  test('a generated phrase passes the check', () => {
    expect(isValidPhrase(generatePhrase())).toBe(true);
  });
});

describe('isValidPhrase', () => {
  const phrase = 'abandon ability able about above absent';

  test('accepts 6 words from the list', () => {
    expect(isValidPhrase(phrase)).toBe(true);
  });

  test('ignores case and extra spaces', () => {
    expect(isValidPhrase('  ABANDON ability\tAble   about\nabove absent ')).toBe(true);
  });

  test('rejects another number of words', () => {
    expect(isValidPhrase('abandon ability able about above')).toBe(false);
    expect(isValidPhrase(`${phrase} zoo`)).toBe(false);
    expect(isValidPhrase('')).toBe(false);
    expect(isValidPhrase('   ')).toBe(false);
  });

  test('rejects a word that is not in the list', () => {
    expect(isValidPhrase('abandon ability able about above absentx')).toBe(false);
    expect(isValidPhrase('abandon ability able about above вода')).toBe(false);
    expect(isValidPhrase('abandon ability able about above 123')).toBe(false);
    expect(isValidPhrase('abandon, ability able about above absent')).toBe(false);
  });
});

test('normalizePhrase lowercases and keeps single spaces', () => {
  expect(normalizePhrase('  Zoo\t ZONE  zero ')).toBe('zoo zone zero');
});
