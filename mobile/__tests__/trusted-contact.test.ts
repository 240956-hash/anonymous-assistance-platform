import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';

import {
  DEFAULT_SMS_TEXT,
  deleteContact,
  loadContact,
  MAX_NAME_LENGTH,
  MAX_SMS_LENGTH,
  normalizePhone,
  saveContact,
  type TrustedContact,
} from '../lib/trusted-contact';

const mockSecure = new Map<string, string>();
let mockBroken = false;

// Stands in for the Android Keystore storage, the only place the contact may
// be written to: AsyncStorage and the network are not mocked, so using them
// would fail.
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => {
    if (mockBroken) throw new Error('unreadable');
    return mockSecure.get(key) ?? null;
  },
  setItemAsync: async (key: string, value: string) => {
    if (mockBroken) throw new Error('full');
    mockSecure.set(key, value);
  },
  deleteItemAsync: async (key: string) => void mockSecure.delete(key),
}));

const CONTACT: TrustedContact = { name: 'Тест', phone: '+77010000000', text: 'Нужна помощь' };

beforeEach(() => {
  mockSecure.clear();
  mockBroken = false;
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('there is no contact at first', async () => {
  expect(await loadContact()).toBeNull();
});

test('a saved contact is read back', async () => {
  await saveContact(CONTACT);
  expect(await loadContact()).toEqual(CONTACT);
});

test('saving again replaces the contact', async () => {
  await saveContact(CONTACT);
  await saveContact({ ...CONTACT, phone: '87010000001' });
  expect((await loadContact())?.phone).toBe('87010000001');
  expect(mockSecure.size).toBe(1);
});

test('nothing stays after deletion', async () => {
  await saveContact(CONTACT);
  await deleteContact();
  expect(await loadContact()).toBeNull();
  expect(mockSecure.size).toBe(0);
});

test.each([
  ['not JSON', '{'],
  ['null', 'null'],
  ['without a phone', JSON.stringify({ name: 'Тест', text: 'text' })],
  ['with a broken phone', JSON.stringify({ ...CONTACT, phone: 'tel:1' })],
])('a stored value that is %s is no contact', async (_name, value) => {
  await saveContact(CONTACT);
  const [key] = mockSecure.keys();
  mockSecure.set(key, value);
  expect(await loadContact()).toBeNull();
});

test('a storage that cannot be read means no contact', async () => {
  mockBroken = true;
  expect(await loadContact()).toBeNull();
});

test('a failed save is reported', async () => {
  mockBroken = true;
  await expect(saveContact(CONTACT)).rejects.toThrow();
});

test('the contact is never logged', async () => {
  const methods = ['log', 'info', 'warn', 'error', 'debug'] as const;
  const spies = methods.map((method) => jest.spyOn(console, method).mockImplementation(() => {}));
  await saveContact(CONTACT);
  await loadContact();
  await deleteContact();
  mockBroken = true;
  await saveContact(CONTACT).catch(() => {});
  await loadContact();
  for (const spy of spies) {
    expect(spy).not.toHaveBeenCalled();
  }
});

// SecureStore values above 2048 bytes may be refused.
test('the longest contact fits into one SecureStore item', async () => {
  await saveContact({
    name: '😀'.repeat(MAX_NAME_LENGTH / 2),
    phone: '+770100000001234',
    text: 'Ж'.repeat(MAX_SMS_LENGTH),
  });
  const [value] = mockSecure.values();
  expect(new TextEncoder().encode(value).length).toBeLessThanOrEqual(2048);
  expect(DEFAULT_SMS_TEXT.length).toBeLessThanOrEqual(MAX_SMS_LENGTH);
});

test.each([
  ['+7 701 000 00 00', '+77010000000'],
  [' +7 (701) 000-00-00 ', '+77010000000'],
  ['8 701 000 00 00', '87010000000'],
  ['+44 20 7946 0000', '+442079460000'],
])('the phone %s is kept as %s', (input, phone) => {
  expect(normalizePhone(input)).toBe(phone);
});

test.each([
  [''],
  ['102'],
  ['+7 701 000 00 0'],
  ['+7 701 000 00 000'],
  ['701 000 00 00'],
  ['8 701 000 00 000'],
  ['+7 701 000 00 0x'],
  ['+7 701 000 00 00?body=1'],
  ['8+7010000000'],
])('%j is not a full phone number', (input) => {
  expect(normalizePhone(input)).toBeNull();
});
