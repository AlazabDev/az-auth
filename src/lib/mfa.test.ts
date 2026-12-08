import { afterEach, describe, expect, it, vi } from "vitest";
import { beginPasswordStepUp } from "./mfa";

describe("password sign-in step-up", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("routes password checks through the gateway and returns no session", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, data: { mfa_required: true } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await beginPasswordStepUp("person@example.com", "correct-password");

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/functions\/v1\/api-gateway\/v1\/auth\/password\/login$/);
    expect(JSON.parse(String(options.body))).toEqual({ email: "person@example.com", password: "correct-password" });
    expect(result).toBeUndefined();
  });
});