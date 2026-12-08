import { supabase } from "@/integrations/supabase/client";

export async function beginPasswordStepUp(email: string, password: string): Promise<void> {
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/api-gateway/v1/auth/password/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
    },
    body: JSON.stringify({ email, password }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload?.ok !== true || payload?.data?.mfa_required !== true) {
    throw new Error(
      typeof payload?.error?.message === "string" ? payload.error.message : "Invalid email or password",
    );
  }
}

export async function markMfaVerified(userId: string) {
  await supabase
    .from("adp_user_mfa")
    .upsert({ user_id: userId, last_verified_at: new Date().toISOString() }, { onConflict: "user_id" });
}

const STEP_UP_KEY = "alazab.mfa.pending";

export function setPendingStepUp(email: string) {
  sessionStorage.setItem(STEP_UP_KEY, email);
}
export function getPendingStepUp() {
  return sessionStorage.getItem(STEP_UP_KEY);
}
export function clearPendingStepUp() {
  sessionStorage.removeItem(STEP_UP_KEY);
}
