// Alazab Central Auth — API Gateway
// Single public entrypoint for every Alazab system to talk to auth.alazab.com
// Routes are versioned under /v1 and always return { ok, data|error, request_id }

import { readJsonObject } from "../_shared/request-json.ts";
import { rateBucket } from "../_shared/rate-limit.ts";
import { approvedSupportProvider } from "../_shared/support-provider-policy.ts";
import { verifiedSessionAal, verifiedSessionId } from "../_shared/assurance.ts";
import { authRedirectFor } from "../_shared/auth-security.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-api-key, x-request-id",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/* ------------------------------------------------------------------ utils */

type Json = Record<string, unknown>;

function json(body: Json, status = 200, requestId = "") {
  return new Response(JSON.stringify({ ...body, request_id: requestId }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
const ok = (data: unknown, id: string, status = 200) =>
  json({ ok: true, data }, status, id);
const fail = (code: string, message: string, id: string, status = 400) =>
  json({ ok: false, error: { code, message } }, status, id);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_RE = /^\d{6}$/;

function clientIp(req: Request) {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("cf-connecting-ip") ||
    "unknown"
  );
}

/** Distributed fixed-window limit. A storage failure denies the request. */
async function rateLimit(key: string, limit: number, windowMs: number) {
  const { data, error } = await admin.rpc("az_auth_take_rate_slot", {
    p_bucket: await rateBucket(key), p_limit: limit, p_window_seconds: windowMs / 1000,
  });
  if (error) throw new Error("rate_limit_unavailable");
  return data === true;
}

async function requireUser(req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return { user: null, token: "" };
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return { user: null, token };
  return { user: data.user, token };
}

async function rolesOf(userId: string): Promise<string[]> {
  const { data, error } = await admin.from("adp_user_roles").select("role").eq("user_id", userId);
  if (error) throw new Error("role_lookup_failed");
  return (data ?? []).map((r: { role: string }) => r.role);
}

function canAccess(app: { is_active: boolean; allowed_roles: string[] | null }, roles: string[]) {
  if (!app.is_active) return false;
  const allowed = app.allowed_roles ?? [];
  if (allowed.length === 0) return true;
  if (roles.includes("platform_owner") || roles.includes("platform_admin")) return true;
  return allowed.some((r) => roles.includes(r));
}

async function audit(
  event: string,
  status: "success" | "failure",
  email: string | null,
  description: string,
  req: Request,
  detail: Json = {},
  actorId: string | null = null,
) {
  try {
    const { error } = await admin.from("adp_security_events").insert({
      category: "auth", event_type: event, status, actor_id: actorId,
      actor_email: null, description,
      detail: { ...detail, channel: "api-gateway", source: "server_verified" },
      ip_address: clientIp(req).slice(0, 100),
      user_agent: (req.headers.get("user-agent") ?? "").slice(0, 400),
    });
    if (error) console.error("audit_write_failed", event, error.code);
  } catch {
    console.error("audit_write_failed", event);
  }
}

/* ----------------------------------------------------------------- routes */

async function handle(req: Request, path: string, requestId: string): Promise<Response> {
  const url = new URL(req.url);
  const ip = clientIp(req);
  let body: Json = {};
  if (req.method === "POST") {
    try {
      const raw = await readJsonObject(req);
      if (!raw) return fail("invalid_json", "Request body must be a JSON object", requestId, 400);
      body = raw;
    } catch (e) {
      if (e instanceof RangeError) return fail("payload_too_large", "Request body too large", requestId, 413);
      return fail("invalid_json", "Request body must be valid JSON", requestId, 400);
    }
  }

  switch (`${req.method} ${path}`) {
    /* ------------------------------------------------------------ health */
    case "GET /health":
    case "GET /v1/health":
      return ok({ status: "healthy", service: "alazab-auth-gateway", version: "1.0.0", time: new Date().toISOString() }, requestId);

    case "GET /v1/openapi":
      return ok(OPENAPI, requestId);

    /* --------------------------------------------------------- otp login */
    case "POST /v1/auth/otp/request": {
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!EMAIL_RE.test(email) || email.length > 254)
        return fail("invalid_email", "A valid email address is required", requestId, 400);
      if (!await rateLimit(`otp:${ip}`, 5, 60_000) || !await rateLimit(`otp:${email}`, 3, 60_000))
        return fail("rate_limited", "Too many code requests. Try again in a minute.", requestId, 429);

      const anon = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
      const { error } = await anon.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false, emailRedirectTo: authRedirectFor("otp", body.redirect_to) },
      });
      if (error) {
        await audit("otp_requested", "failure", email, "Provider did not accept code request", req);
        if (error.status === 429) return fail("rate_limited", "Try again later", requestId, 429);
        return ok({ accepted: true, sent: true, email }, requestId);
      }
      await audit("otp_requested", "success", email, "OTP requested via API gateway", req);
      return ok({ accepted: true, sent: true, email }, requestId);
    }

    case "POST /v1/auth/otp/verify": {
      const email = String(body.email ?? "").trim().toLowerCase();
      const token = String(body.token ?? "").trim();
      if (!EMAIL_RE.test(email)) return fail("invalid_email", "A valid email address is required", requestId, 400);
      if (!OTP_RE.test(token)) return fail("invalid_token", "The code must be 6 digits", requestId, 400);
      if (!await rateLimit(`verify:${ip}`, 10, 60_000) || !await rateLimit(`verify-email:${email}`, 10, 60_000))
        return fail("rate_limited", "Too many attempts", requestId, 429);

      const anon = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
      const { data, error } = await anon.auth.verifyOtp({ email, token, type: "email" });
      if (error || !data.session) {
        await audit("otp_verified", "failure", email, "Invalid one-time code", req);
        return fail("otp_invalid", "Invalid or expired code", requestId, 401);
      }
      await audit("otp_verified", "success", email, "OTP verified via API gateway", req, {}, data.user?.id ?? null);
      await audit("login", "success", email, "Signed in with one-time code", req, {}, data.user?.id ?? null);
      return ok(
        {
          session: {
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
            expires_in: data.session.expires_in,
            token_type: "bearer",
          },
          user: { id: data.user?.id, email: data.user?.email },
        },
        requestId,
      );
    }

    /* ---------------------------------------------------- password login */
    case "POST /v1/auth/password/login": {
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      if (!EMAIL_RE.test(email) || password.length < 6 || password.length > 200)
        return fail("invalid_credentials_format", "Email and password are required", requestId, 400);
      if (!await rateLimit(`pw:${ip}`, 10, 60_000) || !await rateLimit(`pw:${email}`, 5, 300_000))
        return fail("rate_limited", "Too many login attempts", requestId, 429);

      const anon = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
      const { data, error } = await anon.auth.signInWithPassword({ email, password });
      if (error || !data.session) {
        await audit("failed_login", "failure", email, "Invalid credentials", req);
        return fail("invalid_credentials", "Invalid email or password", requestId, 401);
      }

      const { error: signOutError } = await anon.auth.signOut({ scope: "local" });
      if (signOutError) return fail("session_revoke_failed", "Could not complete password verification", requestId, 503);
      const { error: otpError } = await anon.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
      if (otpError) {
        await audit("otp_requested", "failure", email, "Email sign-in code could not be sent", req);
        return fail("otp_send_failed", "Could not send the verification code", requestId, 503);
      }
      await audit("otp_requested", "success", email, "Email sign-in code sent", req);
      return ok({ mfa_required: true, email_otp_required: true, next: "/v1/auth/otp/verify", email }, requestId);
    }

    /* -------------------------------------------------- password recovery */
    case "POST /v1/auth/password/reset": {
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!EMAIL_RE.test(email)) return fail("invalid_email", "A valid email address is required", requestId, 400);
      if (!await rateLimit(`reset:${ip}`, 5, 300_000) || !await rateLimit(`reset-email:${email}`, 3, 300_000))
        return fail("rate_limited", "Too many reset requests", requestId, 429);

      const anon = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
      const {error:resetError} = await anon.auth.resetPasswordForEmail(email, {
        redirectTo: authRedirectFor("passwordReset", body.redirect_to),
      });
      await audit("password_reset", resetError ? "failure" : "success", email, resetError ? "Provider did not accept reset request" : "Password reset request accepted", req);
      // Always success — never reveal whether the account exists.
      return ok({ sent: true }, requestId);
    }

    /* ----------------------------------------------------------- session */
    case "GET /v1/me": {
      const { user, token } = await requireUser(req);
      if (!user) return fail("unauthorized", "A valid bearer token is required", requestId, 401);
      const [roles, profile] = await Promise.all([
        rolesOf(user.id),
        admin.from("adp_profiles").select("*").eq("id", user.id).maybeSingle(),
      ]);
      if (profile.error) return fail("profile_unavailable", "Could not load profile", requestId, 503);
      return ok(
        {
          user: { id: user.id, email: user.email, created_at: user.created_at },
          roles,
          is_admin: roles.includes("platform_owner") || roles.includes("platform_admin"),
          mfa: { enrolled: !!user.factors?.some(f => f.status === "verified"), assurance_level: verifiedSessionAal(token) },
          profile: profile.data ?? null,
        },
        requestId,
      );
    }

    case "POST /v1/auth/logout": {
      const { user, token } = await requireUser(req);
      if (!user) return fail("unauthorized", "A valid bearer token is required", requestId, 401);
      const scope = body.scope === "global" ? "global" : "local";
      const { error: logoutError } = await admin.auth.admin.signOut(token, scope);
      if (logoutError) return fail("logout_failed", "Could not revoke session", requestId, 503);
      await audit("logout", "success", user.email ?? null, `Signed out (${scope})`, req, {}, user.id);
      return ok({ signed_out: true, scope }, requestId);
    }

    /* -------------------------------------------------------- app registry */
    case "GET /v1/apps": {
      const { user } = await requireUser(req);
      if (!user) return fail("unauthorized", "A valid bearer token is required", requestId, 401);
      const roles = await rolesOf(user.id);
      const { data, error } = await admin.from("sso_apps").select("*").order("sort_order", { ascending: true });
      if (error) return fail("registry_unavailable", "Could not load applications", requestId, 503);
      const apps = (data ?? []).filter((a) => canAccess(a, roles)).map((a) => ({
        slug: a.slug,
        name_ar: a.name_ar,
        name_en: a.name_en,
        description_ar: a.description_ar,
        description_en: a.description_en,
        base_url: a.base_url,
        logo_url: a.logo_url,
        color: a.color,
        is_default: a.is_default,
      }));
      return ok({ apps, roles }, requestId);
    }

    case "GET /v1/admin/operations": {
      const {user,token}=await requireUser(req);
      if(!user) return fail("unauthorized","A valid bearer token is required",requestId,401);
      const roles=await rolesOf(user.id);
      const session=verifiedSessionId(token);
      if(!roles.some(r=>r==="platform_owner"||r==="platform_admin")||verifiedSessionAal(token)!=="aal2"||!session)
        return fail("forbidden","Verified administrator required",requestId,403);
      const {data:active,error:activeError}=await admin.rpc("az_auth_portal_session_active",{p_user:user.id,p_session:session});
      if(activeError) return fail("registry_unavailable","Session verification unavailable",requestId,503);
      if(active!==true) return fail("forbidden","Verified administrator required",requestId,403);
      if(!await rateLimit("operations:"+user.id,10,60_000)||!await rateLimit("operations:global",100,60_000))
        return fail("rate_limited","Try again later",requestId,429);
      const agent=Deno.env.get("ELEVENLABS_AGENT_ID"), branch=Deno.env.get("AZAUTH_AGENT_BRANCH_ID"), version=Deno.env.get("AZAUTH_AGENT_VERSION_ID"), key=Deno.env.get("ELEVENLABS_API_KEY");
      if(!agent||!branch||!version||!key) return ok({support_policy:"blocked"},requestId);
      if(!/^agent_[a-zA-Z0-9_-]{1,64}$/.test(agent)||!/^agtbrch_[a-zA-Z0-9_-]{1,64}$/.test(branch)||!/^agtvrsn_[a-zA-Z0-9_-]{1,64}$/.test(version))
        return ok({support_policy:"blocked"},requestId);
      try {
        const q=new URLSearchParams({branch_id:branch,version_id:version});
        const res=await fetch("https://api.elevenlabs.io/v1/convai/agents/"+encodeURIComponent(agent)+"?"+q,{headers:{"xi-api-key":key},signal:AbortSignal.timeout(6000),redirect:"error"});
        if(!res.ok) return ok({support_policy:"unknown"},requestId);
        return ok({support_policy:approvedSupportProvider(await res.json())?"approved":"blocked"},requestId);
      } catch {return ok({support_policy:"unknown"},requestId);}
    }

    /* Secret administration: metadata only; no provider key is returned to a browser. */
    case "GET /v1/admin/secrets":
    case "POST /v1/admin/secrets": {
      const { user, token } = await requireUser(req);
      if (!user) return fail("unauthorized", "A valid bearer token is required", requestId, 401);
      const roles = await rolesOf(user.id);
      if (!roles.includes("platform_owner") || verifiedSessionAal(token) !== "aal2")
        return fail("forbidden", "Verified platform owner required", requestId, 403);
      const sessionId = verifiedSessionId(token);
      if (!sessionId) return fail("forbidden", "Verified platform owner required", requestId, 403);
      const {data:active,error:activeError}=await admin.rpc("az_auth_portal_session_active",{p_user:user.id,p_session:sessionId});
      if(activeError) return fail("session_unavailable","Session verification unavailable",requestId,503);
      if(active!==true) return fail("forbidden","Verified platform owner required",requestId,403);
      if (req.method === "GET") {
        const { data, error } = await admin.from("app_secrets").select("id,key,created_at,updated_at").neq("key", "AGENT_FIX_DONE").order("created_at", { ascending: false });
        if (error) return fail("secret_store_unavailable", "Could not list secret metadata", requestId, 503);
        return ok({ secrets: data }, requestId);
      }
      const key = typeof body.key === "string" ? body.key : "";
      if (!/^[A-Z][A-Z0-9_]{1,127}$/.test(key) || key === "AGENT_FIX_DONE")
        return fail("invalid_key", "Invalid secret name", requestId, 400);
      if (!await rateLimit("secret:" + user.id, 10, 60_000))
        return fail("rate_limited", "Too many secret operations", requestId, 429);
      if (body.operation === "set") {
        const value = typeof body.value === "string" ? body.value : "";
        if (!value.trim() || value.length > 16384) return fail("invalid_value", "Invalid secret value", requestId, 400);
        const { error } = await admin.from("app_secrets").upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "key" });
        if (error) return fail("secret_store_unavailable", "Secret could not be saved", requestId, 503);
      } else if (body.operation === "delete") {
        const { error } = await admin.from("app_secrets").delete().eq("key", key);
        if (error) return fail("secret_store_unavailable", "Secret could not be deleted", requestId, 503);
      } else return fail("invalid_operation", "Invalid operation", requestId, 400);
      await audit("secret_metadata_changed", "success", user.email ?? null, "Owner changed a secret", req, { key, operation: body.operation }, user.id);
      return ok({ changed: true }, requestId);
    }

    /* ------------------------------------------------------- sso handoff */
    case "POST /v1/sso/authorize": {
      const { user, token } = await requireUser(req);
      if (!user) return fail("unauthorized", "A valid bearer token is required", requestId, 401);
      const slug = String(body.slug ?? "").trim();
      if (!slug || slug.length > 64) return fail("invalid_slug", "An app slug is required", requestId, 400);

      const roles = await rolesOf(user.id);
      const { data: app, error: appError } = await admin.from("sso_apps").select("*").eq("slug", slug).maybeSingle();
      if (appError) return fail("registry_unavailable", "Could not load application", requestId, 503);
      if (!app || !canAccess(app, roles)) {
        if (app) {
          await audit("provider_used", "failure", user.email ?? null, "SSO application unavailable", req, { slug });
        }
        return fail("application_unavailable", "Application unavailable", requestId, 404);
      }

      if (verifiedSessionAal(token) !== "aal2") return fail("mfa_required", "Verified MFA session required", requestId, 403);
      const issued = await fetch(SUPABASE_URL + "/functions/v1/portal-jwt/issue", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, apikey: ANON_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
      });
      const payload = await issued.json();
      if (!issued.ok || !payload?.ok) return fail("portal_issue_failed", "Could not issue application token", requestId, issued.status >= 400 ? issued.status : 502);
      return ok({ slug, redirect_url: payload.data.launch_url }, requestId);
    }

    /* -------------------------------------------------------- audit trail */
    case "GET /v1/audit": {
      const { user, token } = await requireUser(req);
      if (!user) return fail("unauthorized", "A valid bearer token is required", requestId, 401);
      const roles = await rolesOf(user.id);
      const isAdmin = roles.includes("platform_owner") || roles.includes("platform_admin");
      const limit = Math.max(1, Math.min(Math.trunc(Number(url.searchParams.get("limit") ?? 50)) || 50, 200));
      let q = admin.from("adp_security_events").select("*").eq("category", "auth");
      if (isAdmin && verifiedSessionAal(token) !== "aal2") return fail("mfa_required", "Verified MFA session required", requestId, 403);
      if (isAdmin) {
        const sessionId=verifiedSessionId(token);
        if(!sessionId) return fail("forbidden","Verified session required",requestId,403);
        const {data:active,error}=await admin.rpc("az_auth_portal_session_active",{p_user:user.id,p_session:sessionId});
        if(error) return fail("session_unavailable","Session verification unavailable",requestId,503);
        if(active!==true) return fail("forbidden","Verified session required",requestId,403);
      } else q = q.eq("actor_id", user.id);
      const { data, error } = await q.order("created_at", { ascending: false }).limit(limit);
      if(error) return fail("audit_unavailable","Could not load activity",requestId,503);
      return ok({ events: data ?? [], scope: isAdmin ? "all" : "self" }, requestId);
    }

    default:
      return fail("not_found", `No route for ${req.method} ${path}`, requestId, 404);
  }
}

/* ------------------------------------------------------------- openapi doc */

const OPENAPI = {
  service: "Alazab Central Authentication Gateway",
  base_path: "/functions/v1/api-gateway",
  auth: "Bearer <supabase_access_token> for protected routes",
  endpoints: [
    { method: "GET", path: "/v1/health", auth: false, description: "Service health probe" },
    { method: "GET", path: "/v1/admin/operations", auth: true, description: "AAL2 admin-only read-only support policy diagnostic" },
    { method: "GET", path: "/v1/openapi", auth: false, description: "This document" },
    { method: "POST", path: "/v1/auth/otp/request", auth: false, body: { email: "string" }, description: "Always returns to the central authentication portal" },
    { method: "POST", path: "/v1/auth/otp/verify", auth: false, body: { email: "string", token: "6 digits" } },
    { method: "POST", path: "/v1/auth/password/login", auth: false, body: { email: "string", password: "string" } },
    { method: "POST", path: "/v1/auth/password/reset", auth: false, body: { email: "string" }, description: "Always returns to the central password-reset page" },
    { method: "POST", path: "/v1/auth/logout", auth: true, body: { scope: "local | global" } },
    { method: "GET", path: "/v1/me", auth: true, description: "User, roles, MFA state and profile" },
    { method: "GET", path: "/v1/apps", auth: true, description: "RBAC-filtered app registry" },
    { method: "POST", path: "/v1/sso/authorize", auth: true, body: { slug: "string" } },
    { method: "GET", path: "/v1/audit", auth: true, description: "Auth audit events (self, or all for admins)" },
  ],
  rate_limits: {
    "otp/request": "5 per minute per IP, 3 per minute per email",
    "password/login": "10 per minute per IP, 5 per 5 minutes per account",
    "password/reset": "5 per 5 minutes per IP",
  },
};

/* -------------------------------------------------------------- entrypoint */

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const requestId = req.headers.get("x-request-id") ?? crypto.randomUUID();
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/functions\/v1/, "").replace(/^\/api-gateway/, "").replace(/\/+$/, "") || "/health";

  try {
    return await handle(req, path.startsWith("/") ? path : `/${path}`, requestId);
  } catch (e) {
    console.error("gateway_error", requestId, e instanceof Error ? e.name : "unknown");
    return fail("internal_error", "An unexpected error occurred", requestId, 500);
  }
});
