export function authFeedback(error: unknown, lang: string, flow: "signin" | "code" | "reset" = "signin"): string {
  const ar = lang === "ar";
  const e = (error && typeof error === "object" ? error : {}) as { status?: number; code?: string; name?: string };
  if (e.status === 429 || ["over_email_send_rate_limit", "over_sms_send_rate_limit", "over_request_rate_limit"].includes(e.code ?? "")) return ar ? "انتظر قليلاً قبل المحاولة مرة أخرى." : "Please wait before trying again.";
  if (e.name === "InvalidPhoneError") return ar ? "أدخل رقم الهاتف بالصيغة الدولية مثل +201XXXXXXXXX." : "Enter your phone in international format, e.g. +201XXXXXXXXX.";
  if (e.name === "AuthRetryableFetchError" || e.name === "TypeError") return ar ? "تعذر الاتصال. تحقق من الإنترنت وأعد المحاولة." : "Connection failed. Check your internet and retry.";
  // Do not expose provider details or distinguish registered from unregistered accounts.
  if (flow === "code") return ar ? "تعذر إرسال الرمز. تحقق من البيانات أو استخدم مساعدة المصادقة." : "Could not send the code. Check your details or use authentication support.";
  if (flow === "reset") return ar ? "تعذر تحديث كلمة المرور. أعد المحاولة." : "Could not update your password. Try again.";
  return ar ? "تعذر تسجيل الدخول. تحقق من بياناتك أو استخدم مساعدة المصادقة." : "Could not sign in. Check your details or use authentication support.";
}
