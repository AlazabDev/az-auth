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

/** Native Supabase MFA assurance; first-factor email OTP is not AAL2. */
export async function hasVerifiedMfa(): Promise<boolean> {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return !error && data?.currentLevel === "aal2";
}
