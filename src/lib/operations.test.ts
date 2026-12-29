import { describe, expect, it } from "vitest";
import { verifiedCount, countRatio, responseState, parseSupportState } from "./operations";
describe("operational diagnostics", () => {
  it("distinguishes real zero from unknown and failed queries", () => {
    expect(verifiedCount({ count: 0, error: null })).toBe(0);
    expect(verifiedCount({ count: 0, error: new Error("unavailable") })).toBeNull();
    expect(verifiedCount({ count: null, error: null })).toBeNull();
    expect(countRatio(0, null)).toBe("—");
    expect(countRatio(0, 5)).toBe("0 / 5");
  });
  it("requires valid service identity and health payload", () => {
    const payload = { ok: true, data: { service: "gateway", status: "healthy" } };
    expect(responseState(200, payload, "gateway")).toBe("reachable");
    expect(responseState(200, payload, "portal")).toBe("unknown");
    expect(responseState(200, null, "gateway")).toBe("unknown");
    expect(responseState(503, payload, "gateway")).toBe("unavailable");
  });
  it("never infers provider approval from a missing or invalid response", () => {
    expect(parseSupportState({ ok: true, data: { support_policy: "approved" } })).toBe("approved");
    expect(parseSupportState({ ok: true, data: { support_policy: "blocked" } })).toBe("blocked");
    expect(parseSupportState({ ok: false, data: { support_policy: "approved" } })).toBe("unknown");
    expect(parseSupportState(null)).toBe("unknown");
  });
});
