// Alazab Central Auth — Portal JWT service for Outpost (analytics portal)
// Routes (all prefixed by /functions/v1/portal-jwt):
//   GET  /health              → service probe
//   POST /issue               → { slug } + Bearer session  → signed Portal JWT + launch URL
//   GET|POST /refresh         → re-validates the Supabase session and mints a fresh Portal JWT.
//                               With ?redirect=1 it 302-redirects straight back into Outpost —
//                               this is the "Refresh URL" Outpost calls when its session expires.
//   POST /verify { token, audience }    → Outpost-side verification of a Portal JWT
//
// Manual CORS headers (project constraint: no external CORS libraries).

import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { verifiedSessionAal } from "../_shared/assurance.ts";
import { auditActorEmail } from "../_shared/auth-security.ts";
import { signPortalJwt, verifyPortalJwt, checkPortalRecord, portalLaunchUrl } from "../_shared/portal-jwt.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-request-id",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PORTAL_JWT_SECRET = Deno.env.get("PORTAL_JWT_SECRET") ?? "";
const ISSUER = "https://auth.alazab.com";
const TTL_SECONDS = 15 * 60; // short-lived: Outpost refreshes through /refresh

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Json = Record<string, unknown>;

const json = (body: Json, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
const ok = (data: unknown) => json({ ok: true, data });
const fail = (code: string, message: string, status = 400) =>
  json({ ok: false, error: { code, message } }, status);

const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;

function clientIp(req: Request) {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("cf-connecting-ip") ||
    "unknown"
  );
}

async function audit(
  event: string,
  status: "success" | "failure",
  email: string | null,
  description: string,
  req: Request,
  detail: Json = {},
) {
  try {
    await admin.rpc("log_security_event", {
      _category: "auth",
      _event_type: event,
      _status: status,
      _actor_email: auditActorEmail(email),
      _description: description,
      _detail: { ...detail, channel: "portal-jwt" },
      _ip_address: clientIp(req),
      _user_agent: (req.headers.get("user-agent") ?? "").slice(0, 400),
    });
  } catch {
    /* auditing must never break the request */
  }
}

async function sessionUser(req: Request) {
  const header = req.headers.get("Authorization") ?? "";
  const bearer = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  const token = bearer;
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  return { user: data.user, aal: verifiedSessionAal(token) };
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

/** Mints a Portal JWT for a user + registered app and records it centrally. */
async function mint(
  req: Request,
  user: { id: string; email?: string | null; user_metadata?: Record<string, unknown> },
  slug: string,
  refreshedFrom: string | null,
) {
  const roles = await rolesOf(user.id);
  const { data: app, error: appError } = await admin.from("sso_apps").select("*").eq("slug", slug).maybeSingle();
  if (appError) return { error: fail("registry_unavailable", "Application registry unavailable", 503) };
  if (!app || !canAccess(app, roles)) {
    if (app) {
      await audit("portal_token_denied", "failure", user.email ?? null, "Portal application unavailable", req, { slug, actor_user_id: user.id });
    }
    return { error: fail("application_unavailable", "Application unavailable", 404) };
  }

  const now = Math.floor(Date.now() / 1000);
  const jti = crypto.randomUUID();
  const token = await signPortalJwt(
    {
      iss: ISSUER,
      aud: app.slug,
      sub: user.id,
      jti,
      email: user.email ?? null,
      name: (user.user_metadata?.full_name as string) ?? null,
      roles,
      app: app.slug,
      iat: now,
      nbf: now,
      exp: now + TTL_SECONDS,
    },
    PORTAL_JWT_SECRET,
  );

  const launchUrl = portalLaunchUrl(app.redirect_url || app.base_url, token);
  const { error: recordError } = await admin.from("adp_portal_tokens").insert({
    jti,
    user_id: user.id,
    app_slug: app.slug,
    roles,
    expires_at: new Date((now + TTL_SECONDS) * 1000).toISOString(),
    refreshed_from: refreshedFrom,
    ip_address: clientIp(req),
    user_agent: (req.headers.get("user-agent") ?? "").slice(0, 400),
  });

  if (recordError) return { error: fail("registry_unavailable", "Token registry unavailable", 503) };
  const refreshUrl =
    `${SUPABASE_URL}/functions/v1/portal-jwt/refresh?slug=${encodeURIComponent(app.slug)}&redirect=1`;

  await audit(
    refreshedFrom ? "portal_token_refreshed" : "portal_token_issued",
    "success",
    user.email ?? null,
    `Portal JWT ${refreshedFrom ? "refreshed" : "issued"} for ${app.slug}`,
    req,
    { slug: app.slug, jti, actor_user_id: user.id },
  );

  return {
    data: {
      token,
      token_type: "bearer",
      expires_in: TTL_SECONDS,
      expires_at: new Date((now + TTL_SECONDS) * 1000).toISOString(),
      jti,
      roles,
      app: { slug: app.slug, name_ar: app.name_ar, name_en: app.name_en, base_url: app.base_url },
      launch_url: launchUrl,
      refresh_url: refreshUrl,
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const url = new URL(req.url);
  const path =
    url.pathname.replace(/^\/functions\/v1/, "").replace(/^\/portal-jwt/, "").replace(/\/+$/, "") ||
    "/health";

  try {
    if (new TextEncoder().encode(PORTAL_JWT_SECRET).length < 32) return fail("not_configured", "PORTAL_JWT_SECRET is missing", 500);

    if (path === "/health") {
      return ok({ status: "healthy", service: "alazab-portal-jwt", issuer: ISSUER, ttl: TTL_SECONDS });
    }

    if (path === "/verify") {
      if (req.method !== "POST") return fail("method_not_allowed", "Use POST", 405);
      let body: Json;
      try { body = await req.json(); } catch { return fail("invalid_json", "Invalid JSON"); }
      const token = typeof body?.token === "string" ? body.token : "";
      const audience = typeof body?.audience === "string" ? body.audience : "";
      if (!token || !SLUG_RE.test(audience)) return fail("invalid_request", "Token and application audience are required");
      const result = await verifyPortalJwt(token, PORTAL_JWT_SECRET, { issuer: ISSUER, audience });
      if (!result.valid || !result.claims) return ok({ valid: false, reason: result.reason });
      const { data: row, error } = await admin
        .from("adp_portal_tokens")
        .select("user_id, app_slug, revoked_at, expires_at")
        .eq("jti", result.claims.jti)
        .maybeSingle();
      if (!checkPortalRecord(result.claims, row, error)) return ok({ valid: false, reason: "record_invalid" });
      const { data: app, error: appError } = await admin.from("sso_apps").select("is_active, allowed_roles").eq("slug", audience).maybeSingle();
      const currentRoles = await rolesOf(result.claims.sub);
      if (appError || !app || !canAccess(app, currentRoles)) return ok({ valid: false, reason: "application_unavailable" });
      if (result.claims.roles.length !== currentRoles.length || result.claims.roles.some(r => !currentRoles.includes(r))) return ok({ valid: false, reason: "roles_changed" });
      return ok({ valid: true, claims: result.claims });
    }

    if (path === "/issue" || path === "/refresh") {
      let body: Json = {};
      if (req.method === "POST") {
        try {
          body = (await req.json()) as Json;
        } catch {
          body = {};
        }
      }
      const slug = String(body.slug ?? url.searchParams.get("slug") ?? "outpost").trim().toLowerCase();
      if (!SLUG_RE.test(slug)) return fail("invalid_slug", "A valid application slug is required", 400);

      const wantsRedirect = url.searchParams.get("redirect") === "1";
      if (req.method !== "POST" && !(path === "/refresh" && wantsRedirect)) return fail("method_not_allowed", "Use POST", 405);
      const session = await sessionUser(req);

      if (!session) {
        // Session expired → bounce the browser back to the central portal to re-authenticate.
        if (wantsRedirect) {
          const back = `${ISSUER}/portal/refresh?slug=${encodeURIComponent(slug)}`;
          return new Response(null, { status: 302, headers: { ...corsHeaders, Location: back } });
        }
        return fail("unauthorized", "A valid Alazab session is required", 401);
      }

      if (session.aal !== "aal2") return fail("mfa_required", "Verified MFA session required", 403);
      const user = session.user;
      const previous =
        typeof body.previous_jti === "string" && /^[0-9a-f-]{36}$/i.test(body.previous_jti)
          ? body.previous_jti
          : null;

      const result = await mint(req, user, slug, path === "/refresh" ? previous : null);
      if (result.error) return result.error;

      if (wantsRedirect) {
        return new Response(null, {
          status: 302,
          headers: { ...corsHeaders, Location: result.data!.launch_url, "Cache-Control": "no-store" },
        });
      }
      return ok(result.data);
    }

    return fail("not_found", `No route for ${req.method} ${path}`, 404);
  } catch (e) {
    console.error("portal_jwt_error", e);
    return fail("internal_error", "An unexpected error occurred", 500);
  }
});
