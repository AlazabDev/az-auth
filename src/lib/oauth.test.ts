import { describe, expect, it, vi } from "vitest";
import { normalizePhone, sendPhoneOtp } from "./oauth";
import { supabase } from "@/integrations/supabase/client";

describe("existing phone sign-in", () => {
  it("normalizes international numbers and rejects local numbers", () => {
    expect(normalizePhone("+20 100-123-4567")).toBe("+201001234567");
    expect(() => normalizePhone("01001234567")).toThrow();
  });
  it.each(["sms", "whatsapp"] as const)("requests %s code without implicitly creating an account", async channel => {
    const otp = vi.spyOn(supabase.auth, "signInWithOtp").mockResolvedValue({ data: { user: null, session: null }, error: null });
    const rpc = vi.spyOn(supabase, "rpc").mockResolvedValue({ data: null, error: null } as never);
    try {
      await expect(sendPhoneOtp("+20 100-123-4567", channel)).resolves.toBe("+201001234567");
      expect(otp).toHaveBeenCalledWith({ phone: "+201001234567", options: { shouldCreateUser: false, channel } });
    } finally { otp.mockRestore(); rpc.mockRestore(); }
  });
});
