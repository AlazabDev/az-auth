import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { listAppAccessTokens, revokeAppAccessToken, type AppAccessToken } from "@/lib/portal";
import { toast } from "sonner";

export function AppAccessSessions({ ar }: { ar: boolean }) {
  const [rows,setRows]=useState<AppAccessToken[]>([]);
  const [loading,setLoading]=useState(true);
  const [failed,setFailed]=useState(false);
  const [busy,setBusy]=useState<string|null>(null);
  async function reload() {
    setLoading(true);setFailed(false);
    try {setRows(await listAppAccessTokens());} catch {setRows([]);setFailed(true);} finally {setLoading(false);}
  }
  useEffect(()=>{void reload();},[]);
  async function revoke(jti:string) {
    setBusy(jti);
    try {await revokeAppAccessToken(jti); await reload(); toast.success(ar?"تم إلغاء رمز التطبيق":"Application token revoked");}
    catch {toast.error(ar?"تعذر إلغاء الرمز":"Could not revoke token");}
    finally {setBusy(null);}
  }
  return <section className="rounded-2xl border border-border/60 bg-card p-6 space-y-4">
    <div className="flex justify-between items-center gap-2">
      <h2 className="font-heading font-bold text-lg">{ar?"رموز الوصول للتطبيقات":"Application access tokens"}</h2>
      <Button variant="outline" size="sm" onClick={()=>void reload()} disabled={loading||!!busy}>{ar?"تحديث":"Refresh"}</Button>
    </div>
    <p className="text-sm text-muted-foreground">{ar?"اعرض الرموز غير الملغاة حتى وقت انتهائها. إلغاء الرمز لا ينهي جلسة تسجيل الدخول المركزية.":"View unrevoked tokens until expiry. Revoking a token does not sign out the central session."}</p>
    {loading ? <p role="status">{ar?"جارٍ التحميل...":"Loading..."}</p> : failed ? <p role="alert">{ar?"تعذر تحميل الرموز.":"Could not load tokens."}</p> : rows.length===0 ? <p>{ar?"لا توجد رموز حالية.":"No current tokens."}</p> : rows.map(row=><div key={row.jti} className="flex items-center justify-between gap-3 border-t pt-3">
      <div><p className="font-medium">{row.app_slug}</p><p className="text-xs text-muted-foreground">{new Date(row.expires_at).toLocaleString(ar?"ar-EG":"en")} · {row.current_device?(ar?"هذا الجهاز":"This device"):(ar?"جهاز آخر":"Other device")}</p></div>
      <Button variant="outline" size="sm" disabled={!!busy} onClick={()=>void revoke(row.jti)}>{ar?"إلغاء الرمز":"Revoke token"}</Button>
    </div>)}
  </section>;
}
