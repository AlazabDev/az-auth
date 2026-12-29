import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { hasVerifiedMfa } from "@/lib/mfa";
import { normalizePhone } from "@/lib/oauth";
import { toast } from "sonner";
import type { User } from "@supabase/supabase-js";

export function VerifiedPhone({ user, aal, ar, onVerified }: {
  user: User; aal: string | null; ar: boolean; onVerified: (user: User) => void;
}) {
  const [phone, setPhone] = useState("");
  const [pending, setPending] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    if (busy) return;
    setBusy(true);
    try {
      if (!await hasVerifiedMfa()) throw new Error("mfa_required");
      const normalized = normalizePhone(phone);
      const { error } = await supabase.auth.updateUser({ phone: normalized });
      if (error) throw error;
      setPending(normalized);
      setCode("");
      toast.success(ar ? "تم قبول طلب رمز الهاتف" : "Phone verification requested");
    } catch {
      toast.error(ar ? "تعذر طلب الرمز. تحقق من الرقم وجلسة التحقق الثنائي." : "Could not request the code. Check the number and MFA session.");
    } finally { setBusy(false); }
  }
  async function verify() {
    if (busy || !pending || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    try {
      if (!await hasVerifiedMfa()) throw new Error("mfa_required");
      const { error } = await supabase.auth.verifyOtp({ phone: pending, token: code, type: "phone_change" });
      if (error) throw error;
      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !data.user?.phone_confirmed_at || !data.user.phone ||
          data.user.phone.replace(/^\+/, "") !== pending.replace(/^\+/, "") ||
          data.user.id !== user.id) throw new Error("phone_not_confirmed");
      onVerified(data.user);
      setPending("");
      setCode("");
      setPhone("");
      toast.success(ar ? "تم ربط رقم الهاتف بالحساب" : "Phone linked to your account");
    } catch {
      toast.error(ar ? "تعذر التحقق من رقم الهاتف" : "Could not verify the phone number");
      setCode("");
    } finally { setBusy(false); }
  }
  return <section className="rounded-2xl border border-border/60 bg-card p-6 space-y-4">
    <h2 className="font-heading font-bold text-lg">{ar ? "رقم الهاتف للمصادقة" : "Authentication phone"}</h2>
    <p className="text-sm text-muted-foreground" dir="ltr">{user.phone_confirmed_at && user.phone ? user.phone : (ar ? "لا يوجد رقم هاتف متحقق" : "No verified phone")}</p>
    {aal !== "aal2" ? <Button variant="outline" asChild><Link to="/auth/mfa?return=profile">{ar ? "تحقق ثنائيًا لربط الهاتف" : "Verify MFA to link a phone"}</Link></Button> :
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); void (pending ? verify() : send()); }}>
      <label htmlFor="auth-phone" className="text-sm">{ar ? "رقم الهاتف بالصيغة الدولية" : "Phone number in international format"}</label>
      <Input id="auth-phone" dir="ltr" type="tel" autoComplete="tel" value={phone} disabled={!!pending || busy} onChange={e => setPhone(e.target.value)} placeholder="+201XXXXXXXXX" required />
      {pending && <><label htmlFor="phone-code" className="text-sm">{ar ? "رمز التحقق المرسل للهاتف" : "Phone verification code"}</label><Input id="phone-code" dir="ltr" maxLength={6} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g,""))} required /></>}
      <Button disabled={busy || (pending ? code.length !== 6 : !phone.trim())} type="submit">{pending ? (ar ? "تحقق" : "Verify") : (ar ? "إرسال رمز" : "Request code")}</Button>
      {pending && <Button type="button" variant="ghost" disabled={busy} onClick={() => { setPending(""); setCode(""); }}>{ar ? "تغيير الرقم" : "Change number"}</Button>}
    </form>}
  </section>;
}
