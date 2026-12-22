import { isAuthApiError } from '@supabase/supabase-js';

import { AppError, dbError, passwordError, SESSION_TEXT, signInError } from './errors';
import { supabase } from './supabase';

// Sign-in for specialists and the admin. Roles are read only from server
// tables (docs/security/roles.md): a row in admins or in specialists with
// user_id = auth.uid(). RLS lets each account read its own row and nothing
// else in these tables. What the web shows follows the role; what an account
// may do is decided by RLS and the AI lawyer service, not by the web.

export type SpecialistRole = 'lawyer' | 'psychologist';

export type Specialist = {
  role: SpecialistRole;
  displayName: string;
};

// An account is an admin or a specialist, never both (roles.md, rule 3).
export type Account =
  | { kind: 'admin' }
  | { kind: 'specialist'; specialist: Specialist; mustChangePassword: boolean };

export async function signIn(email: string, password: string): Promise<string> {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.user) {
    throw signInError(error);
  }
  return data.user.id;
}

export async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

// Whether the account has a row in admins. Before the AAP-76 migration is
// applied, clients may not read that table at all (42501): the account is
// then treated as not an admin, so specialists can still sign in.
export async function isAdmin(userId: string): Promise<boolean> {
  const { data, error } = await supabase.from('admins').select('user_id').eq('user_id', userId).maybeSingle();
  if (error) {
    if (error.code === '42501') {
      return false;
    }
    throw dbError(error, 'Не удалось проверить доступ.');
  }
  return data !== null;
}

// Null when the account is neither an admin nor an active specialist.
export async function loadAccount(userId: string): Promise<Account | null> {
  if (await isAdmin(userId)) {
    return { kind: 'admin' };
  }
  const specialist = await loadSpecialist(userId);
  if (!specialist) {
    return null;
  }
  return { kind: 'specialist', specialist, mustChangePassword: await mustChangePassword() };
}

// A specialist created by the admin starts with a temporary password that the
// admin saw (AAP-48). POST /admin/specialists marks such an account with
// must_change_password = true in its user_metadata; the web then asks for a
// new password before anything else and clears the flag with the change.
// Accounts without the flag, created before or with SQL, are not asked. The
// user can edit user_metadata, so the flag only decides whether the screen is
// shown; no access depends on it.
export const MUST_CHANGE_PASSWORD = 'must_change_password';

async function mustChangePassword(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  const metadata = data.session?.user.user_metadata as Record<string, unknown> | undefined;
  return metadata?.[MUST_CHANGE_PASSWORD] === true;
}

// Checks the current password, then sets the new one and clears the flag in
// the same request. Other sessions of the account stay signed in.
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const email = data.session?.user.email;
  if (!email) {
    throw new AppError(SESSION_TEXT, 'session');
  }
  const check = await supabase.auth.signInWithPassword({ email, password: currentPassword });
  if (check.error) {
    if (isAuthApiError(check.error) && check.error.code === 'invalid_credentials') {
      throw new AppError('Текущий пароль указан неверно.');
    }
    throw signInError(check.error);
  }
  const { error } = await supabase.auth.updateUser({
    password: newPassword,
    data: { [MUST_CHANGE_PASSWORD]: false },
  });
  if (error) {
    throw passwordError(error);
  }
}

// Null when the account is not an active specialist: the server gives such an
// account no requests, so the web gives it no access either.
export async function loadSpecialist(userId: string): Promise<Specialist | null> {
  const { data, error } = await supabase
    .from('specialists')
    .select('role, display_name, is_active')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    throw dbError(error, 'Не удалось проверить доступ.');
  }
  if (!data || data.is_active !== true) {
    return null;
  }
  return { role: data.role as SpecialistRole, displayName: data.display_name as string };
}

// Ends the session in this tab only. With scope 'local' the stored session is
// removed before the request that revokes its refresh token, so an error
// (for example no network) still leaves this tab signed out. Other sessions
// of the same account stay.
export async function signOut(): Promise<void> {
  await supabase.removeAllChannels();
  await supabase.auth.signOut({ scope: 'local' });
}

// Called when the session ends without the Sign out button, for example when
// the refresh token is revoked. Returns a function that stops listening.
export function onSessionEnded(callback: () => void): () => void {
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      callback();
    }
  });
  return () => data.subscription.unsubscribe();
}
