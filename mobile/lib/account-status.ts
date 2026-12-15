import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';

import { getAccount } from './auth';
import { isUnlocked, onLockChange } from './lock';
import { supabase } from './supabase';

// Whether this device has an account (AAP-68). Checked every time the
// platform opens and kept only in memory, and only while the platform is
// open (AAP-67).
//   checking: the check is running, or the platform is locked;
//   failed:   no internet or a server error, the user can retry;
//   none:     no account yet, the first-run screens are shown;
//   ready:    the platform is open.
export type AccountStatus = 'checking' | 'failed' | 'none' | 'ready';

let status: AccountStatus = 'checking';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setStatus(next: AccountStatus) {
  // While the platform is locked, nothing is known. An answer that comes
  // after quick exit would otherwise flash the screens of the last visit
  // when the platform opens again.
  status = isUnlocked() ? next : 'checking';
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

export async function checkAccount(): Promise<void> {
  setStatus('checking');
  try {
    setStatus((await hasAccount()) ? 'ready' : 'none');
  } catch {
    setStatus('failed');
  }
}

// After the one-time ID and phrase screen, or after recovery.
export function accountReady(): void {
  setStatus('ready');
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
