import { supabase } from "@/integrations/supabase/client";

export type AuthEventType =
  | "login"
  | "logout"
  | "failed_login"
  | "otp_requested"
  | "otp_verified"
  | "password_reset"
  | "provider_used"
  | "mfa_enabled"
  | "mfa_disabled"
  | "session_revoked";

type LogInput = {
  event: AuthEventType;
  status?: "success" | "failure";
  email?: string | null;
  description?: string;
  detail?: Record<string, unknown>;
};

/** Client reports are categorically separate from trusted server events.
 * Never send identifiers, credential material or user-controlled audit descriptions.
 * Guest actions cannot be attributed by this path. */
export async function logAuthEvent({ event, status = "success" }: LogInput) {
  try {
    const {data:session} = await supabase.auth.getSession();
    if (!session.session) return false;
    const {data,error} = await supabase.rpc("az_auth_report_activity", {p_event:event,p_status:status});
    if (error || data !== true) { console.warn("Account activity report unavailable"); return false; }
    return true;
  } catch { return false; }
}

export type AuthAuditRow = {
  id: string;
  event_type: string;
  status: string;
  actor_id: string | null;
  actor_email: string | null;
  description: string | null;
  detail: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
};

export async function fetchAuthAudit(limit = 100): Promise<AuthAuditRow[]> {
  const { data, error } = await supabase
    .from("adp_security_events")
    .select("*")
    .eq("category", "auth")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as AuthAuditRow[];
}

/** Events for the currently signed-in user only (used by the Security page). */
export async function fetchMyAuthAudit(userId: string, limit = 50): Promise<AuthAuditRow[]> {
  const { data, error } = await supabase
    .from("adp_security_events")
    .select("*")
    .eq("category", "auth")
    .eq("actor_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as AuthAuditRow[];
}
