import { useEffect, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/contexts/LanguageContext";

export default function MfaPage() {
  const { lang } = useLanguage();
  const ar = lang === "ar";
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const returnToProfile = params.get("return") === "profile";
  const [factorId, setFactorId] = useState("");
  const [qr, setQr] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    (async () => {
      const { data: user, error: userError } = await supabase.auth.getUser();
      if (!active) return;
      if (userError || !user.user) { navigate("/auth/login", { replace: true }); return; }
      const { data, error: listError } = await supabase.auth.mfa.listFactors();
      if (!active) return;
      if (listError) { setError(ar ? "تعذر قراءة عوامل التحقق" : "Could not read MFA factors"); return; }
      const verified = data.totp.find(f => f.status === "verified");
      if (verified) setFactorId(verified.id);
      setReady(true);
    })().catch(() => active && setError(ar ? "تعذر الاتصال بخدمة المصادقة" : "Authentication service unavailable"));
    return () => { active = false; };
  }, [ar, navigate]);
  async function enroll() {
    setBusy(true); setError("");
    try {
      const { data, error: enrollmentError } = await supabase.auth.mfa.enroll({ factorType: "totp" });
      if (enrollmentError) throw enrollmentError;
      setFactorId(data.id); setQr(data.totp.qr_code); setSecret(data.totp.secret);
    } catch { setError(ar ? "تعذر تسجيل عامل التحقق" : "Could not enroll MFA"); }
    finally { setBusy(false); }
  }
  async function verify() {
    setBusy(true); setError("");
    try {
      const { error: verificationError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
      if (verificationError) throw verificationError;
      const { data, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError || data.currentLevel !== "aal2") throw new Error("assurance");
      setQr(""); setSecret(""); setCode("");
      navigate(returnToProfile ? "/profile/security" : "/auth/success", { replace: true });
    } catch { setError(ar ? "رمز غير صالح أو تعذر التحقق" : "Invalid code or verification unavailable"); setCode(""); }
    finally { setBusy(false); }
  }
  return <main className="min-h-screen grid place-items-center bg-background p-4">
    <section className="w-full max-w-md space-y-4 rounded-2xl border bg-card p-6">
      <ShieldCheck className="h-10 w-10 text-primary" />
      <h1 className="text-2xl font-heading font-bold">{ar ? "التحقق الثنائي الآمن" : "Secure two-factor authentication"}</h1>
      <p className="text-sm text-muted-foreground">{ar ? "استخدم تطبيق المصادقة للوصول إلى الأنظمة والإدارة." : "Use an authenticator app to access registered applications and administration."}</p>
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      {ready && !factorId && <Button disabled={busy} onClick={enroll} className="w-full">{ar ? "إعداد تطبيق المصادقة" : "Set up authenticator"}</Button>}
      {qr && <div className="space-y-2"><img className="mx-auto w-44 bg-white rounded-md p-2" src={qr} alt="Authenticator QR" /><p className="text-sm break-all select-all" dir="ltr">{secret}</p></div>}
      {factorId && <form className="space-y-3" onSubmit={e => { e.preventDefault(); void verify(); }}>
        <label htmlFor="totp-code" className="text-sm">{ar ? "رمز التطبيق المكون من ستة أرقام" : "Six-digit authenticator code"}</label>
        <Input id="totp-code" dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} />
        <Button className="w-full" type="submit" disabled={busy || code.length !== 6}>{ar ? "تحقق" : "Verify"}</Button>
      </form>}
      <Button variant="ghost" asChild className="w-full"><Link to={returnToProfile ? "/profile/security" : "/dashboard"}>{ar ? "العودة إلى الحساب" : "Back to account"}</Link></Button>
    </section>
  </main>;
}
