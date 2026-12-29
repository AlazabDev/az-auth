import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ScrollText, Loader2, RefreshCw, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { fetchAuthAudit, type AuthAuditRow } from "@/lib/audit";
import { useLanguage } from "@/contexts/LanguageContext";

const labels: Record<string, string> = {
  login: "تسجيل دخول",
  logout: "تسجيل خروج",
  failed_login: "محاولة دخول فاشلة",
  otp_requested: "طلب رمز تحقق",
  otp_verified: "تأكيد رمز تحقق",
  password_reset: "إعادة تعيين كلمة المرور",
  provider_used: "دخول عبر مزوّد",
  mfa_enabled: "تفعيل التحقق الثنائي",
  mfa_disabled: "تعطيل التحقق الثنائي",
  session_revoked: "إنهاء جلسة",
  role_granted: "منح صلاحية",
  role_revoked: "سحب صلاحية",
  notification_sent: "إرسال إشعار",
  portal_token_issued: "إصدار رمز بوابة",
  portal_token_refreshed: "تجديد رمز بوابة",
  portal_token_denied: "رفض رمز بوابة",
};

const AuditAdminPage = () => {
  const { lang } = useLanguage();
  const ar = lang === "ar";
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState("all");
  const [rows, setRows] = useState<AuthAuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  const load = async () => {
    setLoading(true);
    setFailed(false);
    try {
      setRows(await fetchAuthAudit(200));
    } catch {
      setRows([]);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter((r) => (status === "all" || r.status === status) && (!term || [r.event_type, r.actor_email, r.description, r.status, labels[r.event_type]].some((v) => (v ?? "").toLowerCase().includes(term))));
  }, [rows, q, status]);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-heading font-extrabold text-3xl text-foreground">{ar ? "سجل تدقيق المصادقة" : "Authentication audit"}</h1>
          <p className="text-muted-foreground mt-2 text-sm">
            {ar ? "آخر 200 حدث مصادقة متاح من سجل الأمان، والبحث والتصفية ضمن هذه المجموعة." : "Latest 200 available authentication events. Search and filters apply to this window."}
          </p>
        </div>
        <Button variant="outline" onClick={load} disabled={loading} className="gap-2">
          <RefreshCw className="w-4 h-4" /> {ar ? "تحديث" : "Refresh"}
        </Button>
      </div>

      <div className="flex flex-wrap gap-3">
      <div className="relative flex-1 min-w-48 max-w-md">
        <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} aria-label={ar ? "بحث في السجل" : "Search audit"} placeholder={ar ? "بحث بالبريد أو نوع الحدث..." : "Search email or event..."} className="ps-10" />
      </div>
      <select className="rounded-md border bg-background px-3 text-sm" aria-label={ar ? "حالة الحدث" : "Event status"} value={status} onChange={e=>setStatus(e.target.value)}><option value="all">{ar ? "كل الحالات" : "All statuses"}</option><option value="success">{ar ? "ناجح" : "Success"}</option><option value="failure">{ar ? "فاشل" : "Failure"}</option></select>
      </div>

      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-border/50 bg-card overflow-hidden">
        {loading ? (
          <div className="p-10 grid place-items-center"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
        ) : failed ? (
          <div role="alert" className="p-10 text-center space-y-3"><p>{ar ? "تعذر تحميل السجل؛ لا يمكن تحديد عدد الأحداث." : "Audit unavailable; event count is unknown."}</p><Button variant="outline" onClick={load}>{ar ? "إعادة المحاولة" : "Retry"}</Button></div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground flex flex-col items-center gap-2">
            <ScrollText className="w-6 h-6" />
            {ar ? "لا توجد أحداث مطابقة في المجموعة المتاحة." : "No matching events in the available window."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="text-start p-3 font-medium">{ar ? "الحدث" : "Event"}</th>
                  <th className="text-start p-3 font-medium">{ar ? "الحالة" : "Status"}</th>
                  <th className="text-start p-3 font-medium">{ar ? "المستخدم" : "User"}</th>
                  <th className="text-start p-3 font-medium">{ar ? "الجهاز" : "Device"}</th>
                  <th className="text-start p-3 font-medium">IP</th>
                  <th className="text-start p-3 font-medium">{ar ? "التوقيت" : "Time"}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className="border-t border-border/40">
                    <td className="p-3 font-medium">{ar ? labels[r.event_type] ?? r.event_type : r.event_type.replace(/_/g, " ")}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs ${r.status === "success" ? "bg-emerald-500/10 text-emerald-500" : r.status === "failure" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"}`}>
                        {r.status === "success" ? (ar ? "ناجح" : "Success") : r.status === "failure" ? (ar ? "فاشل" : "Failure") : r.status}
                      </span>
                    </td>
                    <td className="p-3" dir="ltr">{r.actor_email ?? "—"}</td>
                    <td className="p-3 text-xs text-muted-foreground" dir="ltr">
                      {(r.detail as { platform?: string; browser?: string } | null)?.browser ?? "—"}
                      {" / "}
                      {(r.detail as { platform?: string } | null)?.platform ?? "—"}
                    </td>
                    <td className="p-3 text-xs text-muted-foreground" dir="ltr">{r.ip_address ?? "—"}</td>
                    <td className="p-3 text-xs text-muted-foreground" dir="ltr">
                      {new Date(r.created_at).toLocaleString(ar ? "ar-EG" : "en-GB")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>
    </div>
  );
};

export default AuditAdminPage;
