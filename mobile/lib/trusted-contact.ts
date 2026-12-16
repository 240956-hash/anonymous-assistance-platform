import * as SecureStore from 'expo-secure-store';

// The person who gets the SMS of the orange SOS level (AAP-69). Typed by
// hand: the app has no access to the phone's contacts. Kept only on this
// phone, encrypted, in one SecureStore item (Android Keystore). Never sent to
// the server and never logged (threat model I5).
export type TrustedContact = {
  name: string;
  // As normalizePhone() returns it.
  phone: string;
  // The text of the SMS.
  text: string;
};

const STORE_KEY = 'trusted_contact';

// A SecureStore value may hold only 2048 bytes, so both are limited.
export const MAX_NAME_LENGTH = 50;
export const MAX_SMS_LENGTH = 300;

// Says nothing about the app. The place is not in it: the app does not know
// where the user is.
export const DEFAULT_SMS_TEXT =
  'Мне угрожает опасность, нужна помощь. Если я не отвечу, позвони в полицию: 102.';

// With the country code, or with 8 inside Kazakhstan.
const PHONE_FORMAT = /^(\+7\d{10}|\+[1-689]\d{9,14}|8\d{10})$/;

// The phone without spaces, brackets and dashes, or null if it is not a full
// number.
export function normalizePhone(input: string): string | null {
  const phone = input.replace(/[\s()-]/g, '');
  return PHONE_FORMAT.test(phone) ? phone : null;
}

// Null when there is no contact or it cannot be read: then the user is asked
// to fill it in.
export async function loadContact(): Promise<TrustedContact | null> {
  try {
    const value: unknown = JSON.parse((await SecureStore.getItemAsync(STORE_KEY)) ?? 'null');
    if (isContact(value)) {
      return { name: value.name, phone: value.phone, text: value.text };
    }
  } catch {
    // An unreadable value is no contact.
  }
  return null;
}

export async function saveContact({ name, phone, text }: TrustedContact): Promise<void> {
  await SecureStore.setItemAsync(STORE_KEY, JSON.stringify({ name, phone, text }));
}

export async function deleteContact(): Promise<void> {
  await SecureStore.deleteItemAsync(STORE_KEY);
}

function isContact(value: unknown): value is TrustedContact {
  const contact = value as Partial<Record<keyof TrustedContact, unknown>> | null;
  return (
    typeof contact?.name === 'string' &&
    typeof contact.phone === 'string' &&
    normalizePhone(contact.phone) === contact.phone &&
    typeof contact.text === 'string'
  );
}
