import { supabase } from "@/integrations/supabase/client";
import { authFeedback } from "@/lib/auth-feedback";
import { toast } from "sonner";
import { logAuthEvent } from "@/lib/audit";

export type OAuthProvider = "google" | "facebook" | "azure" | "github";

const OPTIONS: Record<OAuthProvider, { scopes?: string; label: string }> = {
  google: { label: "Google" },
  github: { label: "GitHub", scopes: "user:email" },
  facebook: { scopes: "email public_profile", label: "Facebook" },
  // Entra: tenant is restricted to Alazab staff via the Azure Tenant URL in Supabase settings.
  azure: { scopes: "email openid profile", label: "Microsoft Entra" },
};

export async function signInWithProvider(provider: OAuthProvider): Promise<boolean> {
  const cfg = OPTIONS[provider];
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${window.location.origin}/auth/success`, scopes: cfg.scopes },
  });
  if (error) {
    toast.error(authFeedback(error, document.documentElement.lang));
    return false;
  }
  logAuthEvent({ event: "provider_used", description: `${cfg.label} OAuth`, detail: { provider } }).catch(() => undefined);
  return true;
}

export function normalizePhone(phone: string): string {
  const normalized = phone.replace(/[\s-]/g, "");
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    throw Object.assign(new Error("Invalid phone format"), { name: "InvalidPhoneError" });
  }
  return normalized;
}

export async function sendPhoneOtp(phone: string, channel: "sms" | "whatsapp") {
  const normalized = normalizePhone(phone);
  const { error } = await supabase.auth.signInWithOtp({
    phone: normalized,
    options: { shouldCreateUser: false, channel },
  });
  if (error) throw error;
  logAuthEvent({ event: "otp_requested", description: `Phone code via ${channel}`, detail: { channel } }).catch(() => undefined);
  return normalized;
}
