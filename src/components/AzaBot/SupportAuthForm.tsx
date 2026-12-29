import { useState } from "react";
import { Button } from "@/components/ui/button";
import { requestSupportCode, verifySupportCode, type SupportChannel } from "@/lib/support-auth";
import { supabase } from "@/integrations/supabase/client";

export default function SupportAuthForm({ ar, onVerified }: { ar: boolean; onVerified: () => void }) {
  const [channel, setChannel] = useState<SupportChannel>("email");
  const [target, setTarget] = useState("");
  const [pending, setPending] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    if (busy || verified) return;
    setBusy(true); setError("");
    try {
      const {data:{session}, error: sessionError} = await supabase.auth.getSession();
      if (sessionError || session) throw new Error("already_signed_in");
      if (!pending) {
        setPending(await requestSupportCode(channel, target));
        setCode("");
      } else {
        await verifySupportCode(channel, pending, code);
        setCode(""); setTarget(""); setPending(""); setVerified(true); onVerified();
      }
    } catch {
      setCode("");
      setError(pending ? (ar ? "تعذر التحقق. تحقق من الرمز أو استخدم تسجيل الدخول الحالي." : "Verification failed. Check the code or use your existing sign-in.") : (ar ? "تعذر معالجة الطلب. تحقق من البيانات أو حاول لاحقاً." : "Could not process the request. Check the details or try later."));
    } finally { setBusy(false); }
  }
  if (verified) return <div className="rounded-lg border border-green-500/50 p-3 space-y-2" role="status">
    <p className="text-sm font-medium">{ar ? "تم تسجيل الدخول. قد يلزم التحقق الثنائي قبل الوصول للتطبيقات." : "Signed in. MFA may still be required to access applications."}</p>
    <Button asChild><a href="/auth/success">{ar ? "متابعة الدخول" : "Continue sign-in"}</a></Button>
  </div>;
  return <form aria-label={ar ? "نموذج المصادقة الآمن" : "Secure authentication form"} className="rounded-lg border border-border p-3 space-y-2 shrink-0" onSubmit={e => {e.preventDefault(); void submit();}}>
    <p className="text-sm font-semibold">{ar ? "استعادة الوصول إلى حسابك" : "Restore account access"}</p>
    {!pending ? <>
      <div className="flex gap-1 flex-wrap">{(["email","sms","whatsapp"] as const).map(c => <Button key={c} type="button" size="sm" variant={channel===c?"default":"outline"} aria-pressed={channel===c} disabled={busy} onClick={() => {setChannel(c);setTarget("");setError("");}}>{c==="email"?(ar?"البريد":"Email"):c==="sms"?"SMS":(ar?"واتساب":"WhatsApp")}</Button>)}</div>
      <label className="text-xs" htmlFor="support-target">{channel==="email"?(ar?"البريد المسجل":"Registered email"):(ar?"رقم الهاتف المسجل دولياً":"Registered international phone")}</label>
      <input id="support-target" className="w-full rounded-md border bg-background p-2 text-sm" dir="ltr" type={channel==="email"?"email":"tel"} required maxLength={254} autoComplete={channel==="email"?"email":"tel"} value={target} onChange={e=>setTarget(e.target.value)} disabled={busy}/>
    </> : <>
      <p className="text-xs text-muted-foreground">{ar?"إذا كانت البيانات مسجلة والإرسال متاحاً، سيصلك رمز التحقق. أدخله هنا فقط.":"If eligible and delivery is available, you will receive a code. Enter it only here."}</p>
      <label className="text-xs" htmlFor="support-code">{ar?"رمز التحقق":"Verification code"}</label>
      <input id="support-code" className="w-full rounded-md border bg-background p-2 text-sm" dir="ltr" type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,""))} disabled={busy} required/>
      <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={()=>{setPending("");setCode("");setError("");}}>{ar?"تغيير البيانات أو طلب رمز جديد":"Change details or request another code"}</Button>
    </>}
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    <Button type="submit" disabled={busy || (pending ? code.length < 6 : !target.trim())} className="w-full">{pending?(ar?"تحقق من الرمز":"Verify code"):(ar?"طلب رمز الدخول":"Request sign-in code")}</Button>
  </form>;
}
