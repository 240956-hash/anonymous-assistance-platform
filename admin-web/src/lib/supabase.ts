import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in admin-web/.env');
}

// Everything in VITE_* variables ends up in the public bundle.
if (supabasePublishableKey.startsWith('sb_secret_')) {
  throw new Error('admin-web/.env must hold the publishable key, never the secret key');
}

// The session lives in sessionStorage, not localStorage: it is gone when the
// tab or the browser is closed, and the specialist signs in again.
export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    storage: window.sessionStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
