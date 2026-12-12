import { dbError, signInError } from './errors';
import { supabase } from './supabase';

// Sign-in for specialists. The role is read only from the specialists table
// (docs/security/roles.md): a row with user_id = auth.uid(). RLS lets a
// specialist read their own row and nothing else in that table.

export type SpecialistRole = 'lawyer' | 'psychologist';

export type Specialist = {
  role: SpecialistRole;
  displayName: string;
};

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
