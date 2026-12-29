import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
type Sdk = { ready: Promise<unknown>; getSession(): unknown; signOut(): Promise<void>; revalidate(): Promise<unknown> };
const w = window as unknown as { AZ_AUTH_CONFIG: Record<string, string>; AlazabAuth: Sdk };
const script = readFileSync(resolve(process.cwd(), "public/az-auth-sdk.js"), "utf8");
const claims = { aud: "app-a", sub: "test-user", exp: Math.floor(Date.now()/1000)+900, roles: ["read_only"] };
describe("application SDK v2", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    window.history.replaceState({}, "", "/");
    w.AZ_AUTH_CONFIG = { app: "app-a", supabaseUrl: "https://example.test", supabaseAnonKey: "test-public-key" };
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); sessionStorage.clear(); });
  it("verifies scoped token, strips the fragment and only stores the app token", async () => {
    window.location.hash = "#portal_token=synthetic-local-token";
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, data: { valid: true, claims } }) });
    vi.stubGlobal("fetch", fetchMock);
    new Function(script)();
    await w.AlazabAuth.ready;
    expect(window.location.hash).toBe("");
    const [, req] = fetchMock.mock.calls[0];
    expect(JSON.parse(req.body)).toEqual({ token: "synthetic-local-token", audience: "app-a" });
    expect(w.AlazabAuth.getSession()).toMatchObject({ token: "synthetic-local-token" });
    expect(sessionStorage.getItem("az.portal.v2.app-a")).toBe("synthetic-local-token");
    fetchMock.mockResolvedValueOnce({ok:true,json:async()=>({ok:true,data:{revoked:true}})});
    await w.AlazabAuth.signOut();
    expect(fetchMock.mock.calls[1][0]).toContain("/revoke");
    expect(w.AlazabAuth.getSession()).toBeNull();
  });
  it("clears a revoked token after online revalidation", async () => {
    window.location.hash="#portal_token=sample";
    const mock=vi.fn().mockResolvedValueOnce({ok:true,json:async()=>({ok:true,data:{valid:true,claims}})}).mockResolvedValueOnce({ok:true,json:async()=>({ok:true,data:{valid:false}})});
    vi.stubGlobal("fetch",mock); new Function(script)(); await w.AlazabAuth.ready;
    await w.AlazabAuth.revalidate(); expect(w.AlazabAuth.getSession()).toBeNull();
  });
  it("rejects wrong audience or invalid verification instead of storing credentials", async () => {
    window.location.hash = "#portal_token=sample";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, data: { valid: true, claims: { ...claims, aud: "other" } } }) }));
    new Function(script)();
    await w.AlazabAuth.ready;
    expect(w.AlazabAuth.getSession()).toBeNull();
    expect(sessionStorage.getItem("az.portal.v2.app-a")).toBeNull();
  });
});
