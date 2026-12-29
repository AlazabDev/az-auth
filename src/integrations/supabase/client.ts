// AZ-Auth: direct Supabase client, using the SDK’s origin-local session storage.
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  }
});

// Recovery authorization is scoped to the current page lifetime and SDK event,
// never inferred from an arbitrary persisted signed-in session.
let recoveryUserId: string | null = null;
supabase.auth.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY") recoveryUserId = session?.user.id ?? null;
  else if (!session || (recoveryUserId && session.user.id !== recoveryUserId) || event === "SIGNED_IN") {
    recoveryUserId = null;
  }
});
export function getRecoveryUserId() { return recoveryUserId; }
