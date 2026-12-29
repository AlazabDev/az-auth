import { useEffect, useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ShieldCheck, ArrowLeft, ArrowRight, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import { useResendCooldown } from "@/hooks/use-resend-cooldown";
import { authFeedback } from "@/lib/auth-feedback";
import { toast } from "sonner";
import { logAuthEvent } from "@/lib/audit";

const VerifyPage = () => {
  const { t, dir, lang, toggleLang } = useLanguage();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const email = searchParams.get("email") || "";
  const phone = searchParams.get("phone") || "";
  const target = email || phone;
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [resending, setResending] = useState(false);
  const { seconds, restart } = useResendCooldown();
  const Arrow = dir === "rtl" ? ArrowRight : ArrowLeft;

  useEffect(() => {
    if (!target) navigate("/auth/login", { replace: true });
  }, [target, navigate]);

  const handleVerify = async () => {
    if (!/^\d{6}$/.test(otp) || !target || loading || resending) return;
    setLoading(true);
    setError(false);
    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp(
        phone
          ? { phone, token: otp, type: "sms" }
          : { email, token: otp, type: "email" }
      );
      if (verifyError || !data.session) throw new Error("Invalid or expired code");
      await logAuthEvent({ event: "otp_verified", email: email || undefined, description: "One-time code verified" });
      await logAuthEvent({ event: "login", email: email || undefined, description: "Signed in with one-time code" });
      navigate("/auth/success");
    } catch {
      await logAuthEvent({ event: "otp_verified", status: "failure", email: email || undefined, description: "Invalid one-time code" });
      setError(true);
      setOtp("");
      toast.error(t("otp.verify.error"));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!target || loading || resending) return;
    if (seconds > 0) { toast.error(t("otp.resend.wait")); return; }
    setResending(true);
    try {
      const { error } = await supabase.auth.signInWithOtp(
        phone
          ? { phone, options: { shouldCreateUser: false, channel: (searchParams.get("channel") === "whatsapp" ? "whatsapp" : "sms") } }
          : { email, options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth/success` } }
      );
      if (error) throw error;
      await logAuthEvent({ event: "otp_requested", email: email || undefined, description: "Code resent" });
      restart();
      toast.success(t("otp.check.resent"));
    } catch (err) {
      toast.error(authFeedback(err, lang, "code"));
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center relative">
      <div className="absolute inset-0 bg-dot-pattern opacity-30 pointer-events-none" />
      <div className="absolute top-6 start-6 z-10">
        <Link to="/auth/login" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors px-3 py-2 rounded-lg hover:bg-muted">
          <Arrow className="w-4 h-4" />
          {t("auth.back")}
        </Link>
      </div>

      <Button variant="outline" size="sm" className="absolute top-6 end-6 z-20" onClick={toggleLang}>{lang === "ar" ? "English" : "العربية"}</Button>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md mx-6 text-center space-y-8 relative z-10"
      >
        {/* Logo */}
        <div>
          <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto mb-4">
            <ShieldCheck className="w-8 h-8 text-primary" />
          </div>
          <h1 className="font-heading text-2xl font-bold text-foreground">{t("otp.verify.title")}</h1>
          <p className="text-muted-foreground mt-2">{phone ? t("otp.verify.subtitle.phone") : t("otp.verify.subtitle")}</p>
          <p className="text-primary font-semibold mt-1" dir="ltr">{target}</p>
        </div>

        {/* OTP Input */}
        <div className="flex justify-center" dir="ltr">
          <InputOTP
            maxLength={6}
            aria-label={t("otp.verify.title")}
            pattern="^[0-9]+$"
            disabled={loading || resending}
            autoComplete="one-time-code"
            value={otp}
            onChange={(val) => { setOtp(val); setError(false); }}
          >
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <InputOTPSlot
                  key={i}
                  index={i}
                  className={`w-12 h-14 text-xl font-bold rounded-xl border-2 ${
                    error ? "border-destructive" : "border-border"
                  } focus-within:border-primary transition-colors`}
                />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>

        {error && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            role="alert"
            className="text-destructive text-sm"
          >
            {t("otp.verify.error")}
          </motion.p>
        )}

        <div className="space-y-3">
          <Button
            onClick={handleVerify}
            disabled={!/^\d{6}$/.test(otp) || loading || resending}
            className="w-full h-12 text-base rounded-xl shadow-md"
          >
            {loading ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> {t("otp.verify.verifying")}</>
            ) : (
              t("otp.verify.btn")
            )}
          </Button>

          <Button variant="ghost" disabled={resending || loading || seconds > 0} onClick={handleResend} className="w-full gap-2">
            <RefreshCw className="w-4 h-4" />
            {t("otp.verify.resend")}{seconds > 0 ? ` (${seconds}s)` : ""}
          </Button>
        </div>
      </motion.div>
    </div>
  );
};

export default VerifyPage;
