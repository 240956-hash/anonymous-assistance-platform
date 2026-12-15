import * as Crypto from 'expo-crypto';

import { WORDLIST } from './wordlist';

export const PHRASE_WORDS = 6;

const WORDS = new Set(WORDLIST);

// Six words from 2048 give 66 bits (threat model X1). 2048 = 2^11, so the
// low 11 bits of a random 16-bit value pick a word without bias.
// The phrase is never logged. It is kept in SecureStore only until the user
// confirms writing it down (AAP-67), then deleted.
export function generatePhrase(): string {
  const bytes = Crypto.getRandomBytes(PHRASE_WORDS * 2);
  const words: string[] = [];
  for (let i = 0; i < PHRASE_WORDS; i++) {
    const n = ((bytes[2 * i] << 8) | bytes[2 * i + 1]) & 0x7ff;
    words.push(WORDLIST[n]);
  }
  return words.join(' ');
}

export function normalizePhrase(input: string): string {
  return input.trim().toLowerCase().split(/\s+/).join(' ');
}

// Checks what the user typed on the recovery screen before sending it.
export function isValidPhrase(input: string): boolean {
  const words = normalizePhrase(input).split(' ');
  return words.length === PHRASE_WORDS && words.every((w) => WORDS.has(w));
}
