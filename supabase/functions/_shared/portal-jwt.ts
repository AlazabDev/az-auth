// Portal JWTs are application-specific and short-lived. No central Auth refresh token.
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const slugPattern = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function b64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decode(input: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) throw new Error("invalid_encoding");
  const bytes = Uint8Array.from(atob(input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - input.length % 4) % 4)), c => c.charCodeAt(0));
  if (b64url(bytes) !== input) throw new Error("noncanonical_encoding");
  return bytes;
}
async function key(secret: string) {
  if (encoder.encode(secret).length < 32) throw new Error("portal_secret_too_short");
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
export type PortalClaims = {
  iss: string; aud: string; sub: string; jti: string;
  email?: string | null; name?: string | null; roles: string[];
  app: string; iat: number; exp: number; nbf: number;
};
export type PortalExpectation = { issuer: string; audience: string; now?: number; maxTtlSeconds?: number };
export async function signPortalJwt(claims: PortalClaims, secret: string): Promise<string> {
  const encoded = b64url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" }))) + "." + b64url(encoder.encode(JSON.stringify(claims)));
  return encoded + "." + b64url(new Uint8Array(await crypto.subtle.sign("HMAC", await key(secret), encoder.encode(encoded))));
}
export async function verifyPortalJwt(token: string, secret: string, expected: PortalExpectation): Promise<{ valid: boolean; reason?: string; claims?: PortalClaims }> {
  const reject = (reason: string) => ({ valid: false, reason });
  try {
    if (token.length > 16384 || !expected?.issuer || !slugPattern.test(expected.audience)) return reject("invalid_request");
    const parts = token.split(".");
    if (parts.length !== 3) return reject("malformed");
    const header = JSON.parse(decoder.decode(decode(parts[0])));
    if (header?.alg !== "HS256" || header.typ !== "JWT" || header.crit !== undefined) return reject("invalid_header");
    const sig = decode(parts[2]);
    if (sig.length !== 32 || !await crypto.subtle.verify("HMAC", await key(secret), sig as BufferSource, encoder.encode(parts[0] + "." + parts[1]))) return reject("bad_signature");
    const c = JSON.parse(decoder.decode(decode(parts[1]))) as PortalClaims;
    if (!c || c.iss !== expected.issuer || c.aud !== expected.audience || c.app !== expected.audience ||
        typeof c.sub !== "string" || !uuidPattern.test(c.sub) || typeof c.jti !== "string" || !uuidPattern.test(c.jti) ||
        !Array.isArray(c.roles) || !c.roles.every(r => typeof r === "string") ||
        ![c.exp, c.iat, c.nbf].every(Number.isSafeInteger)) return reject("invalid_claims");
    const now = expected.now ?? Math.floor(Date.now() / 1000);
    if (c.exp <= now) return reject("expired");
    if (c.iat > now + 60 || c.nbf > now + 60 || c.exp <= c.nbf || c.nbf < c.iat || c.exp - c.iat > (expected.maxTtlSeconds ?? 900)) return reject("invalid_lifetime");
    return { valid: true, claims: c };
  } catch {
    return reject("malformed_or_unverifiable");
  }
}
export function checkPortalRecord(claims: PortalClaims, record: { user_id: string; app_slug: string; revoked_at: string | null; expires_at: string } | null, error: unknown, now = Date.now()): boolean {
  return !error && !!record && record.user_id === claims.sub && record.app_slug === claims.aud &&
    record.revoked_at === null && Number.isFinite(Date.parse(record.expires_at)) && Date.parse(record.expires_at) > now;
}
export function portalLaunchUrl(base: string, token: string): string {
  const url = new URL(base);
  if (url.protocol !== "https:" || url.username || url.password || url.hash) throw new Error("invalid_portal_redirect");
  if (url.searchParams.has("portal_token") || url.searchParams.has("access_token") || url.searchParams.has("refresh_token")) throw new Error("invalid_portal_redirect");
  url.hash = new URLSearchParams({ portal_token: token }).toString();
  return url.href;
}

// Reject invalid/cross-origin registry redirects in every issuance path.
export function validatePortalDestination(base: string, redirect?: string | null): string {
  const baseUrl = new URL(portalLaunchUrl(base, "validation"));
  const destination = redirect || base;
  const target = new URL(portalLaunchUrl(destination, "validation"));
  if (baseUrl.origin !== target.origin) throw new Error("cross_origin_portal_redirect");
  return destination;
}
export function samePortalBinding(record: {auth_session_id?: string | null; application_id?: string | null}, applicationId: string): boolean {
  return !!record.auth_session_id && uuidPattern.test(record.auth_session_id) && record.application_id === applicationId;
}
