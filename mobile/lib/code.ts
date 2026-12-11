import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

// The calculator code (AAP-66). The phone keeps only a random salt and
// SHA-256 of the salt and the code, together in one SecureStore item
// (Android Keystore), so the two always change together. The code itself is
// never stored or logged.

const STORE_KEY = 'code_hash';
const SALT_BYTES = 16;

export const CODE_MIN_LENGTH = 4;
export const CODE_MAX_LENGTH = 8;

const CODE_FORMAT = new RegExp(`^\\d{${CODE_MIN_LENGTH},${CODE_MAX_LENGTH}}$`);

export function isCodeFormat(input: string): boolean {
  return CODE_FORMAT.test(input);
}

function hash(salt: string, code: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, salt + code);
}

export async function hasCode(): Promise<boolean> {
  return (await SecureStore.getItemAsync(STORE_KEY)) !== null;
}

export async function saveCode(code: string): Promise<void> {
  if (!isCodeFormat(code)) {
    throw new Error('The code must have 4 to 8 digits');
  }
  const salt = Array.from(Crypto.getRandomBytes(SALT_BYTES), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  await SecureStore.setItemAsync(STORE_KEY, `${salt}:${await hash(salt, code)}`);
}

export async function checkCode(code: string): Promise<boolean> {
  const stored = await SecureStore.getItemAsync(STORE_KEY);
  if (!stored || !isCodeFormat(code)) {
    return false;
  }
  const [salt, expected] = stored.split(':');
  return (await hash(salt, code)) === expected;
}

// Demo builds (EXPO_PUBLIC_DEMO_BUILD=1) get the code 0734 on first run
// instead of the setup screen. A release build without the flag has no demo
// code: the bundler inlines the variable and drops this branch.
export async function setDemoCode(): Promise<boolean> {
  if (process.env.EXPO_PUBLIC_DEMO_BUILD !== '1') {
    return false;
  }
  await saveCode('0734');
  return true;
}
