import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import { BookOpen, CheckCircle2, Copy, ExternalLink, Info, Terminal, ShieldCheck, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { fetchSsoApps, type SsoApp } from "@/lib/sso";

const CopyBlock = ({ code, label }: { code: string; label?: string }) => {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast({ title: "تم النسخ", description: label ?? "الكود جاهز للصق في تطبيقك" });
    } catch {
      toast({ title: "تعذر النسخ", description: "انسخ الكود يدوياً", variant: "destructive" });
    }
  };
  return (
    <div className="relative group rounded-xl border border-border bg-muted/40 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border/60 bg-muted/60">
        <span className="text-xs text-muted-foreground font-medium">{label ?? "كود"}</span>
        <Button size="sm" variant="ghost" onClick={copy} className="h-7 gap-1.5 text-xs">
          <Copy className="w-3.5 h-3.5" /> نسخ
        </Button>
      </div>
      <pre dir="ltr" className="p-3 text-xs leading-relaxed overflow-x-auto text-foreground/90 font-mono whitespace-pre">
        {code}
      </pre>
    </div>
  );
};

const Step = ({ n, title, icon: Icon, children }: { n: number; title: string; icon: LucideIcon; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-border bg-card p-5 md:p-6 space-y-4">
    <div className="flex items-center gap-3">
      <div className="w-9 h-9 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
        <Icon className="w-4.5 h-4.5 text-primary" />
      </div>
      <h2 className="font-heading font-bold text-lg">
        <span className="text-primary">الخطوة {n} — </span>
        {title}
      </h2>
    </div>
    {children}
  </section>
);

const IntegrationGuidePage = () => {
  const [apps, setApps] = useState<SsoApp[]>([]);
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string) ?? "";
  const anonKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string) ?? "";
  const portalUrl = typeof window !== "undefined" ? window.location.origin : "https://auth.alazab.com";

  useEffect(() => {
    fetchSsoApps()
      .then(setApps)
      .catch(() => setApps([]));
  }, []);

  const snippetFor = (slug: string) =>
    `<script src="${portalUrl}/az-auth-sdk.js"\n  data-app="${slug}"\n  data-supabase-url="${supabaseUrl}"\n  data-supabase-anon-key="${anonKey}"\n  data-auto-require="true"></script>`;

  const genericSnippet = `<script src="${portalUrl}/az-auth-sdk.js"\n  data-app="SLUG_التطبيق"\n  data-supabase-url="${supabaseUrl}"\n  data-supabase-anon-key="${anonKey}"\n  data-auto-require="true"></script>`;

  const usageSnippet = `// بعد إضافة السكربت، كل شيء متاح عبر window.AlazabAuth
await AlazabAuth.ready;
const session = AlazabAuth.requireAuth();      // يوجّه للبوابة إن لم توجد جلسة
const me = await AlazabAuth.getUser();         // بيانات المستخدم الحالي
AlazabAuth.onSession((s) => render(s));        // تحديث الواجهة عند تغيّر الجلسة
await AlazabAuth.signOut();   // إلغاء رمز التطبيق والخروج محليًا`;

  const reactSnippet = `import { useEffect, useState } from "react";

export function useAlazabSession() {
  const [session, setSession] = useState(() => window.AlazabAuth?.getSession() ?? null);

  useEffect(() => {
    return window.AlazabAuth?.onSession(setSession);
  }, []);

  return session;
}

// داخل التطبيق:
const session = useAlazabSession();
if (!session) return null; // الـ SDK يتولى التوجيه للبوابة تلقائياً`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-primary" /> دليل ربط التطبيقات بالبوابة
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            طريقة موحدة تجعل كل تطبيق تابع للشركة يستدعي بوابة المصادقة المركزية تلقائياً.
          </p>
        </div>
        <Button asChild variant="outline" className="gap-2">
          <Link to="/admin/apps">
            إدارة التطبيقات <ExternalLink className="w-4 h-4" />
          </Link>
        </Button>
      </div>

      <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 md:p-5 flex gap-3">
        <Info className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        <div className="text-sm space-y-1">
          <p className="font-semibold">كيف تعمل المنظومة؟</p>
          <p className="text-muted-foreground leading-relaxed">
            يفتح المستخدم أي تطبيق فرعي ← يكتشف الـ SDK غياب الجلسة فيعيده إلى البوابة مع تعريف التطبيق
            (<code className="font-mono text-xs">?app=slug</code>) ← بعد المصادقة تعود البوابة إلى التطبيق
            وتسلّم الجلسة في جزء الرابط غير المرئي للسيرفر (<code className="font-mono text-xs">#portal_token=…</code>) ←
            يتحقق SDK من الرمز الخاص بالتطبيق ويحفظه في جلسة التبويب. لا يتسلم التطبيق جلسة Supabase أو رمز التجديد المركزي.
          </p>
        </div>
      </div>

      <Step n={1} title="سجّل التطبيق في جدول الأنظمة" icon={Layers}>
        <p className="text-sm text-muted-foreground">
          من صفحة <Link to="/admin/apps" className="text-primary underline">ربط الأنظمة</Link> أضف التطبيق:
          المعرّف (<code className="font-mono text-xs">slug</code>)، الرابط الأساسي، رابط الاستقبال، الشعار،
          والأدوار المسموح لها بالدخول. البوابة ترفض أي توجيه لتطبيق غير مسجل — حماية من ثغرة التوجيه المفتوح.
        </p>
      </Step>

      <Step n={2} title="أضف سطر الربط في كل تطبيق" icon={Terminal}>
        <p className="text-sm text-muted-foreground">
          ضع هذا السطر في <code className="font-mono text-xs">index.html</code> للتطبيق الفرعي
          <strong className="text-foreground"> قبل سكربتات التطبيق الأخرى</strong>:
        </p>
        <CopyBlock code={genericSnippet} label="قالب الربط العام" />
        {apps.length > 0 && (
          <div className="space-y-3">
            <p className="text-sm font-semibold">جاهز للنسخ — لكل تطبيق مسجّل:</p>
            <div className="grid gap-3">
              {apps.filter((a) => a.is_active).map((app) => (
                <CopyBlock
                  key={app.id}
                  code={snippetFor(app.slug)}
                  label={`${app.name_ar} (${app.slug})`}
                />
              ))}
            </div>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          إعدادات إضافية: <code className="font-mono">data-auto-require="true"</code> يفرض المصادقة تلقائياً عند
          الفتح، و<code className="font-mono">data-silent-handoff="true"</code> يستقبل الجلسة دون إعادة تحميل الصفحة.
        </p>
      </Step>

      <Step n={3} title="استخدم الجلسة في كود التطبيق" icon={ShieldCheck}>
        <p className="text-sm text-muted-foreground">
          لا تحتاج أي إعداد مصادقة داخل التطبيق — الجلسة القادمة من البوابة مخزّنة بنفس مفتاح supabase-js
          القياسي، فأي عميل Supabase في التطبيق يقرأها ويجدد تلقائياً. وللاستخدام المباشر:
        </p>
        <CopyBlock code={usageSnippet} label="واجهة AlazabAuth" />
        <CopyBlock code={reactSnippet} label="خطاف React جاهز" />
      </Step>

      <Step n={4} title="الصلاحيات والأنظمة المستقلة" icon={CheckCircle2}>
        <ul className="text-sm text-muted-foreground space-y-2 list-disc ps-5">
          <li>
            كل تطبيق يحدد <strong className="text-foreground">الأدوار المسموح لها</strong> في جدول التطبيقات،
            والبوابة تمنع أي مستخدم بلا دور مناسب قبل تسليم الجلسة.
          </li>
          <li>
            للأنظمة المستقلة أو التحليلية (مثل Outpost) استخدم رموز <code className="font-mono text-xs">Portal JWT</code>
            الموقّعة (15 دقيقة) عبر دالة <code className="font-mono text-xs">portal-jwt</code> مع إعادة مصادقة عند انتهاء الرمز.
          </li>
          <li>
            الرمز القادم عبر الـ hash لا يرسل ضمن طلب HTTP الأول، ويُنظّف من الرابط فور
            الاستقبال.
          </li>
        </ul>
      </Step>

      <section className="rounded-2xl border border-border bg-card p-5 md:p-6">
        <h2 className="font-heading font-bold text-lg mb-4">مرجع واجهة AlazabAuth</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-start text-muted-foreground border-b border-border">
                <th className="py-2 pe-4 text-start font-medium">الدالة</th>
                <th className="py-2 text-start font-medium">الوظيفة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {[
                ["AlazabAuth.requireAuth()", "يعيد الجلسة أو يوجّه المستخدم للبوابة فوراً"],
                ["AlazabAuth.getSession()", "الجلسة المخزنة إن وُجدت (null إن لم توجد)"],
                ["AlazabAuth.getUser()", "بيانات المستخدم من خادم المصادقة"],
                ["AlazabAuth.onSession(cb)", "استماع لتغيّرات الجلسة (دخول/خروج/تجديد)"],
                ["AlazabAuth.login()", "توجيه لبوابة دخول التطبيق المسجل"],
                ["AlazabAuth.signOut()", "إلغاء رمز التطبيق ومسح الجلسة المحلية"],
                ["AlazabAuth.buildLoginUrl(url)", "بناء رابط الدخول للتطبيق المسجل"],
              ].map(([fn, desc]) => (
                <tr key={fn}>
                  <td className="py-2.5 pe-4 font-mono text-xs text-primary whitespace-nowrap" dir="ltr">{fn}</td>
                  <td className="py-2.5 text-muted-foreground">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default IntegrationGuidePage;
