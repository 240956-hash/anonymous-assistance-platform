import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

import { deleteAccount, getAccount, type NewAccount, registerAccount } from './auth';
import { isUnlocked, lock, onLockChange } from './lock';
import { clearOutbox } from './outbox';
import { supabase } from './supabase';
import { deleteContact } from './trusted-contact';

// Whether this device has an account (AAP-68). Checked every time the
// platform opens and kept only in memory, and only while the platform is
// open (AAP-67).
//   checking:    the check is running, or the platform is locked;
//   failed:      no internet or a server error, the user can retry;
//   none:        no account yet, the first-run screens are shown;
//   unconfirmed: a new account whose ID and phrase the user has not yet
//                confirmed writing down; their screen opens on every visit;
//   ready:       the platform is open.
export type AccountStatus = 'checking' | 'failed' | 'none' | 'unconfirmed' | 'ready';

// The ID and the phrase of a new account stay in SecureStore (Android
// Keystore) until the user confirms writing them down (AAP-67): quick exit
// or leaving the app on their screen must not lose the phrase, which nobody
// can show again. Never in AsyncStorage, never logged, and deleted right
// after the confirmation.
const NEW_ACCOUNT_KEY = 'new_account';

// Says only that this phone has an account. Kept because without internet a
// stored session does not tell: the app signs in before the registration, so
// a session may have no account (AAP-69).
const KNOWN_KEY = 'account_known';

let status: AccountStatus = 'checking';
// Whether the platform is open on a phone that has an account, whatever the
// status: home and SOS then open without waiting for the server.
let known = false;
// The ID and the phrase while the status is unconfirmed, otherwise null.
let newAccount: NewAccount | null = null;
// The last registration: settles once it has ended and its ID and phrase
// are kept, also when it fails. Its value is not the account, so the phrase
// does not stay in memory.
let registration: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setStatus(next: AccountStatus, account: NewAccount | null = null) {
  // While the platform is locked, nothing is known. An answer that comes
  // after quick exit would otherwise flash the screens of the last visit
  // when the platform opens again.
  const open = isUnlocked();
  status = open ? next : 'checking';
  newAccount = open ? account : null;
  if (!open || next === 'none' || next === 'unconfirmed') {
    known = false;
  } else if (next === 'ready') {
    known = true;
  }
  listeners.forEach((listener) => listener());
}

// Forgotten when the platform locks, so every visit starts with a new check.
onLockChange(() => {
  if (!isUnlocked()) {
    setStatus('checking');
  }
});

export function getAccountStatus(): AccountStatus {
  return status;
}

export function useAccountStatus(): AccountStatus {
  return useSyncExternalStore(subscribe, getAccountStatus);
}

export function isAccountKnown(): boolean {
  return known;
}

export function useAccountKnown(): boolean {
  return useSyncExternalStore(subscribe, isAccountKnown);
}

// The ID and the phrase for their screen while the status is unconfirmed.
export function getNewAccount(): NewAccount | null {
  return newAccount;
}

export async function checkAccount(): Promise<void> {
  setStatus('checking');
  // A registration from before quick exit may still be running: this visit
  // waits for it and opens its ID and phrase.
  await registration;
  // Before the network, so their screen comes back without internet too.
  const kept = await loadNewAccount();
  if (kept) {
    setStatus('unconfirmed', kept);
    return;
  }
  if (await loadKnown()) {
    showKnown();
  }
  try {
    const found = await hasAccount();
    setStatus(found ? 'ready' : 'none');
    await keepKnown(found);
  } catch {
    setStatus('failed');
  }
}

// The account is on this phone, the server has not answered yet.
function showKnown() {
  if (isUnlocked()) {
    known = true;
    listeners.forEach((listener) => listener());
  }
}

async function loadKnown(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(KNOWN_KEY)) !== null;
  } catch {
    return false;
  }
}

async function keepKnown(found: boolean): Promise<void> {
  try {
    if (found) {
      await SecureStore.setItemAsync(KNOWN_KEY, '1');
    } else {
      await SecureStore.deleteItemAsync(KNOWN_KEY);
    }
  } catch {
    // The next visit with internet tries again.
  }
}

// First run: registers the account and keeps its ID and phrase until the
// user confirms writing them down.
export async function createAccount(): Promise<NewAccount> {
  const creating = registerAndKeep();
  registration = creating.then(
    () => {},
    () => {},
  );
  const account = await creating;
  setStatus('unconfirmed', account);
  return account;
}

async function registerAndKeep(): Promise<NewAccount> {
  const account = await registerAccount();
  try {
    await SecureStore.setItemAsync(NEW_ACCOUNT_KEY, JSON.stringify(account));
  } catch {
    // Shown anyway: the user can still write them down now.
  }
  return account;
}

// «Продолжить» on the ID and phrase screen: they are deleted, and the home
// screen opens.
export async function confirmNewAccount(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(NEW_ACCOUNT_KEY);
  } catch {
    // Then their screen comes back on the next visit, which is better than
    // losing the phrase.
  }
  setStatus('ready');
  await keepKnown(true);
}

// After recovery.
export function accountReady(): void {
  setStatus('ready');
  void keepKnown(true);
}

// Deletes the account and everything of it on this phone, then locks the
// platform (AAP-72). The calculator code stays: the next visit by it finds no
// account and opens the first-run screens. Throws if the server did not
// delete the account; then nothing changes.
export async function removeAccount(): Promise<void> {
  await deleteAccount();
  try {
    await SecureStore.deleteItemAsync(NEW_ACCOUNT_KEY);
  } catch {
    // Normally deleted long ago, after the confirmation.
  }
  try {
    await deleteContact();
  } catch {
    // The account is gone already, so the platform is locked anyway. The
    // contact can still be deleted on its own screen after the next sign-in.
  }
  await keepKnown(false);
  await clearOutbox();
  lock();
}

// Null when nothing is kept or the stored value cannot be read.
async function loadNewAccount(): Promise<NewAccount | null> {
  try {
    const stored = await SecureStore.getItemAsync(NEW_ACCOUNT_KEY);
    const value: unknown = stored === null ? null : JSON.parse(stored);
    if (isNewAccount(value)) {
      return { publicId: value.publicId, phrase: value.phrase };
    }
  } catch {
    // An unreadable value is no account.
  }
  return null;
}

function isNewAccount(value: unknown): value is NewAccount {
  const account = value as Partial<Record<keyof NewAccount, unknown>> | null;
  return typeof account?.publicId === 'string' && typeof account.phrase === 'string';
}

// Without a stored session there is no account yet: registration and
// recovery sign in on their own. ensureSession() is not called here: without
// internet it signs out the stored session, and that session may own an
// account.
async function hasAccount(): Promise<boolean> {
  const { data, error } = await supabase.auth.getSession();
  if (data.session) {
    return (await getAccount()) !== null;
  }
  // An expired session that could not be refreshed for lack of internet is
  // still stored and may own an account.
  if (error && isAuthRetryableFetchError(error)) {
    throw new Error('Session check failed');
  }
  return false;
}
