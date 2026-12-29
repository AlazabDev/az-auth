import { supabase } from "@/integrations/supabase/client";
export type SupportChannel = "email" | "sms" | "whatsapp";
export function normalizeSupportTarget(channel: SupportChannel, input: string): string {
  const value = input.trim();
  if (channel === "email") {
    if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error("invalid_target");
    return value.toLowerCase();
  }
  const phone = value.replace(/[\s-]/g, "");
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw new Error("invalid_target");
  return phone;
}
export async function requestSupportCode(channel: SupportChannel, input: string) {
  const target = normalizeSupportTarget(channel, input);
  const result = await supabase.auth.signInWithOtp(channel === "email"
    ? { email: target, options: { shouldCreateUser: false } }
    : { phone: target, options: { shouldCreateUser: false, channel } });
  // Unknown account and delivery rejection must not expose an account directory.
  if (result.error && (result.error.status === 429 || (result.error.status ?? 0) >= 500 || !result.error.status)) throw new Error("temporarily_unavailable");
  return target;
}
export async function verifySupportCode(channel: SupportChannel, target: string, token: string) {
  if (!/^\d{6,8}$/.test(token)) throw new Error("invalid_code");
  const result = await supabase.auth.verifyOtp(channel === "email"
    ? { email: target, token, type: "email" }
    : { phone: target, token, type: "sms" });
  if (result.error || !result.data.session || !result.data.user) throw new Error("invalid_code");
  return result.data.user;
}
