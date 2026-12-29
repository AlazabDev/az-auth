// @vitest-environment node
import { describe, expect, it } from "vitest";
import { checkPortalRecord, portalLaunchUrl, validatePortalDestination, samePortalBinding, signPortalJwt, verifyPortalJwt, type PortalClaims } from "../../supabase/functions/_shared/portal-jwt";
import { rateBucket } from "../../supabase/functions/_shared/rate-limit";
import { verifiedSessionAal, verifiedSessionId } from "../../supabase/functions/_shared/assurance";
const now = 2_000_000_000;
const secret = "local-only-test-secret-with-32-bytes";
const claims: PortalClaims = { iss: "https://auth.example.test", aud: "app-a", app: "app-a", sub: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", jti: "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb", roles: ["read_only"], iat: now, nbf: now, exp: now + 900 };
const expected = { issuer: claims.iss, audience: "app-a", now };
describe("portal token trust boundary", () => {
  it("accepts a valid signed application token", async () => expect((await verifyPortalJwt(await signPortalJwt(claims, secret), secret, expected)).valid).toBe(true));
  it.each([
    { exp: now - 1 }, { aud: "app-b", app: "app-b" }, { iss: "https://another.example.test" },
    { exp: undefined }, { jti: undefined }, { sub: "" }, { roles: "admin" }, { exp: now + 901 },
    { nbf: now + 300 }, { app: "app-b" },
  ])("rejects invalid claims %j", async patch => {
    const signed = await signPortalJwt({ ...claims, ...patch } as PortalClaims, secret);
    expect((await verifyPortalJwt(signed, secret, expected)).valid).toBe(false);
  });
  it("rejects malformed, wrong-signature and tampered tokens", async () => {
    const token = await signPortalJwt(claims, secret);
    for (const candidate of ["!!!", token + "x", token.replace(/^[^.]+/, "e30")]) expect((await verifyPortalJwt(candidate, secret, expected)).valid).toBe(false);
    expect((await verifyPortalJwt(token, "different-secret-valid-length-12345", expected)).valid).toBe(false);
  });
  it("requires a current matching unrevoked record and rejects DB failures", () => {
    const row = { user_id: claims.sub, app_slug: claims.aud, revoked_at: null, expires_at: new Date((now+900)*1000).toISOString() };
    expect(checkPortalRecord(claims, row, null, now*1000)).toBe(true);
    expect(checkPortalRecord(claims, null, null, now*1000)).toBe(false);
    expect(checkPortalRecord(claims, row, new Error(), now*1000)).toBe(false);
    expect(checkPortalRecord(claims, {...row, revoked_at: "revoked"}, null, now*1000)).toBe(false);
    expect(checkPortalRecord(claims, {...row, app_slug: "app-b"}, null, now*1000)).toBe(false);
    expect(checkPortalRecord(claims, row, null, (now+901)*1000)).toBe(false);
  });
  it("uses an HTTPS fragment without central credentials and rejects unsafe URLs", () => {
    const url = new URL(portalLaunchUrl("https://app.example.test/path?p=1", "sample"));
    expect(url.searchParams.has("portal_token")).toBe(false);
    expect(url.hash).toBe("#portal_token=sample");
    expect(() => portalLaunchUrl("http://app.example.test", "sample")).toThrow();
    expect(() => portalLaunchUrl("https://app.example.test/#existing", "sample")).toThrow();
  });
  it("recognizes assurance only from claims of a previously authenticated token", () => {
    function token(aal: unknown) { return "header." + Buffer.from(JSON.stringify({aal})).toString("base64url") + ".signature"; }
    expect(verifiedSessionAal(token("aal1"))).toBe("aal1");
    expect(verifiedSessionAal(token("aal2"))).toBe("aal2");
    expect(verifiedSessionAal(token("yes"))).toBeNull();
    expect(verifiedSessionAal("malformed")).toBeNull();
  });
});

it("rate bucket identifiers are deterministic and separate contexts", async () => {
  const hash = await rateBucket("otp:synthetic");
  expect(hash).toMatch(/^[0-9a-f]{64}$/);
  expect(await rateBucket("otp:synthetic")).toBe(hash);
  expect(await rateBucket("verify:synthetic")).not.toBe(hash);
});

it("binds portal tokens to a verified central session and exact application identity", () => {
  const sid="11111111-1111-4111-8111-111111111111";
  const token="header."+Buffer.from(JSON.stringify({session_id:sid})).toString("base64url")+".signature";
  expect(verifiedSessionId(token)).toBe(sid);
  expect(verifiedSessionId("bad")).toBeNull();
  expect(samePortalBinding({auth_session_id:sid,application_id:"app"}, "app")).toBe(true);
  expect(samePortalBinding({auth_session_id:null,application_id:"app"}, "app")).toBe(false);
  expect(samePortalBinding({auth_session_id:sid,application_id:"old"}, "app")).toBe(false);
});
it("rejects cross-origin and unsafe registered redirects", () => {
  expect(validatePortalDestination("https://app.example.test","https://app.example.test/callback")).toBe("https://app.example.test/callback");
  expect(()=>validatePortalDestination("https://app.example.test","https://other.example.test")).toThrow();
  expect(()=>validatePortalDestination("https://app.example.test","http://app.example.test")).toThrow();
});
