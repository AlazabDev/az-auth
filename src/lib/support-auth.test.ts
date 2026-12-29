import { afterEach, describe, expect, it, vi } from "vitest";
import { supabase } from "@/integrations/supabase/client";
import { normalizeSupportTarget, requestSupportCode, verifySupportCode } from "./support-auth";

afterEach(() => vi.restoreAllMocks());
describe("inline account access", () => {
  it("rejects local numbers and normalizes channels", () => {
    expect(normalizeSupportTarget("email"," TEST@example.invalid ")).toBe("test@example.invalid");
    expect(normalizeSupportTarget("sms","+20 123-4567890")).toBe("+201234567890");
    expect(() => normalizeSupportTarget("sms","01234567890")).toThrow();
  });
  it.each(["email","sms","whatsapp"] as const)("uses native existing-account %s OTP", async c => {
    const spy=vi.spyOn(supabase.auth,"signInWithOtp").mockResolvedValue({data:{session:null,user:null},error:null});
    const target=c==="email"?"test@example.invalid":"+201234567890";
    await expect(requestSupportCode(c,target)).resolves.toBe(target);
    expect(spy).toHaveBeenCalledWith(c==="email"?{email:target,options:{shouldCreateUser:false}}:{phone:target,options:{shouldCreateUser:false,channel:c}});
  });
  it("does not disclose unknown-account errors", async()=>{
    vi.spyOn(supabase.auth,"signInWithOtp").mockResolvedValue({data:{session:null,user:null},error:{status:400,message:"not found"}} as never);
    await expect(requestSupportCode("email","test@example.invalid")).resolves.toBe("test@example.invalid");
  });
  it("honors rate limit", async()=>{
    vi.spyOn(supabase.auth,"signInWithOtp").mockResolvedValue({data:{session:null,user:null},error:{status:429}} as never);
    await expect(requestSupportCode("email","test@example.invalid")).rejects.toThrow("temporarily_unavailable");
  });
  it("never reports verified without a real session and user", async()=>{
    const spy=vi.spyOn(supabase.auth,"verifyOtp").mockResolvedValue({data:{session:null,user:null},error:null});
    await expect(verifySupportCode("email","test@example.invalid","123456")).rejects.toThrow("invalid_code");
    expect(spy).toHaveBeenCalledWith({email:"test@example.invalid",token:"123456",type:"email"});
  });
  it("verifies phone codes with native SMS type regardless of delivery channel", async()=>{
    const user={id:"synthetic"};
    const spy=vi.spyOn(supabase.auth,"verifyOtp").mockResolvedValue({data:{session:{},user},error:null} as never);
    await expect(verifySupportCode("whatsapp","+201234567890","123456")).resolves.toEqual(user);
    expect(spy).toHaveBeenCalledWith({phone:"+201234567890",token:"123456",type:"sms"});
  });
});
