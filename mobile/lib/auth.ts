import { isAuthApiError } from '@supabase/supabase-js';

import { generatePhrase, normalizePhrase } from './phrase';
import { supabase } from './supabase';

// Anonymous sign-in, registration and recovery (AAP-41).
// Server side: supabase/migrations/*_anonymous_registration.sql.
// Errors never carry the phrase: messages here are fixed strings.

export type RecoveryResult = 'ok' | 'invalid' | 'locked';

export type NewAccount = {
  publicId: string;
  phrase: string;
};

// The ID is stored as 12 characters and shown as XXXX-XXXX-XXXX.
export function formatPublicId(id: string): string {
  return id.match(/.{1,4}/g)?.join('-') ?? id;
}

// Makes sure the app has a working anonymous session. A stored session can
// belong to an auth user that no longer exists, for example after the
// account was recovered on another device. Then the app starts a new one.
// Without a connection it throws and keeps the stored session.
export async function ensureSession(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    const { error } = await supabase.auth.getUser();
    if (!error) {
      return;
    }
    // Sign out only when the server says the user is gone. A network error
    // (no internet, airplane mode) must keep the session, or the account
    // would be lost on this phone.
    if (!isAuthApiError(error) || error.status < 400 || error.status >= 500) {
      throw new Error('Could not reach the server');
    }
    await supabase.auth.signOut({ scope: 'local' });
  }
  const { error } = await supabase.auth.signInAnonymously();
  if (error) {
    throw new Error('Anonymous sign-in failed');
  }
}

// Returns the account of the current session, or null before registration.
export async function getAccount(): Promise<{ publicId: string } | null> {
  const { data, error } = await supabase.from('users').select('public_id').maybeSingle();
  if (error) {
    throw new Error('Account check failed');
  }
  return data ? { publicId: formatPublicId(data.public_id) } : null;
}

// First run. Returns the ID and the phrase for their screen (AAP-68). Call
// it through createAccount() in account-status, which keeps them in
// SecureStore until the user confirms writing them down (AAP-67). The phrase
// is never copied or logged.
export async function registerAccount(): Promise<NewAccount> {
  await ensureSession();
  const phrase = generatePhrase();
  const { data, error } = await supabase.rpc('register_user', { phrase });
  if (error || typeof data !== 'string') {
    throw new Error('Registration failed');
  }
  return { publicId: formatPublicId(data), phrase };
}

// On a new device, before registration. 'invalid' means an unknown ID or a
// wrong phrase; 'locked' means 5 failed attempts for this ID in 15 minutes.
// On 'ok' the current session owns the account; no new sign-in is needed.
export async function recoverAccount(publicId: string, phrase: string): Promise<RecoveryResult> {
  await ensureSession();
  const { data, error } = await supabase.rpc('recover_access', {
    public_id: publicId,
    phrase: normalizePhrase(phrase),
  });
  if (error || (data !== 'ok' && data !== 'invalid' && data !== 'locked')) {
    throw new Error('Recovery failed');
  }
  return data;
}

// Deletes the whole account (AAP-47): all requests and messages, the account
// row and the auth account, so the old ID and phrase stop working. Then the
// local session is cleared; the next start signs in anonymously anew.
export async function deleteAccount(): Promise<void> {
  const { error, status } = await supabase.rpc('delete_my_account');
  if (error && !(deletionUnanswered && (await isAccountGone(error)))) {
    deletionUnanswered ||= !error.code || status >= 500;
    throw new Error('Could not delete the account');
  }
  deletionUnanswered = false;
  await supabase.auth.signOut({ scope: 'local' });
}

// Whether an attempt to delete the account ended without an answer. Then the
// account may be deleted already, and the server refuses the retry.
let deletionUnanswered = false;

// Whether that refusal means that the account is gone: the function found no
// account for this session, or the server no longer refreshes the session.
async function isAccountGone(refusal: { code: string; message: string }): Promise<boolean> {
  if (refusal.code !== '42501') {
    return false;
  }
  const { data, error } = await supabase.auth.getSession();
  return data.session ? refusal.message === 'not allowed' : !error;
}
