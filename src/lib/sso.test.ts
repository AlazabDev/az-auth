import { describe, expect, it, vi } from "vitest";
import { resolveSsoApp, type SsoApp, fetchSsoApps } from "./sso";
import { supabase } from "@/integrations/supabase/client";

const app: SsoApp = {
  id: "app", slug: "allowed", name_ar: "اختبار", name_en: "Test",
  description_ar: null, description_en: null, base_url: "https://allowed.example",
  redirect_url: null, logo_url: null, color: null, allowed_roles: [],
  is_active: true, is_default: true, sort_order: 0,
};

describe("SSO target selection", () => {
  it("never substitutes the default for an explicit unauthorized target", () => {
    expect(resolveSsoApp("restricted", [app])).toBeNull();
    expect(resolveSsoApp("https://wrong.example", [app])).toBeNull();
  });
  it("accepts only an active registered target", () => {
    expect(resolveSsoApp("allowed", [app])).toEqual(app);
    expect(resolveSsoApp("allowed", [{ ...app, is_active: false }])).toBeNull();
    expect(resolveSsoApp(null, [app])).toEqual(app);
  });
  it("reads authenticated apps from the scoped registry RPC", async () => {
    const rpc = vi.spyOn(supabase, "rpc").mockResolvedValue({ data: [app], error: null } as never);
    try {
      expect(await fetchSsoApps()).toEqual([app]);
      expect(rpc).toHaveBeenCalledWith("az_auth_list_apps");
    } finally { rpc.mockRestore(); }
  });
});
