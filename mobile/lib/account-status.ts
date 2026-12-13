import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';

import { getAccount } from './auth';
import { supabase } from './supabase';

// Whether this device has an account (AAP-68). Checked every time the
// platform opens and kept only in memory.
//   checking: the check is running;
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
  status = next;
  listeners.forEach((listener) => listener());
}

export function useAccountStatus(): AccountStatus {
  return useSyncExternalStore(subscribe, () => status);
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
