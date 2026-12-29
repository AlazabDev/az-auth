import {Shield,Webhook,Users,ArrowUpRight,Boxes,ScrollText,RefreshCw,Activity} from "lucide-react";
import {Link} from "react-router-dom";
import {useEffect,useRef,useState,useCallback} from "react";
import {supabase} from "@/integrations/supabase/client";
import {useLanguage} from "@/contexts/LanguageContext";
import {Button} from "@/components/ui/button";
import {verifiedCount,countRatio} from "@/lib/operations";
type Stats={providers:number|null;enabled:number|null;apps:number|null;active:number|null;profiles:number|null;webhooks:number|null;events:number|null;failed:number|null};

export default function AdminOverviewPage(){
  const {lang}=useLanguage(),ar=lang==="ar";
  const [stats,setStats]=useState<Stats|null>(null);
  const [busy,setBusy]=useState(true);
  const [checked,setChecked]=useState<Date|null>(null);
  const ref=useRef<AbortController|null>(null);
  const load=useCallback(async()=>{
    if(ref.current)return;
    const c=new AbortController();ref.current=c;setBusy(true);
    const timer=window.setTimeout(()=>c.abort(),10000);
    const since=new Date(Date.now()-86400000).toISOString();
    try{
      const q=await Promise.all([
        supabase.from("auth_providers").select("*",{count:"exact",head:true}).abortSignal(c.signal),
        supabase.from("auth_providers").select("*",{count:"exact",head:true}).eq("enabled",true).abortSignal(c.signal),
        supabase.from("sso_apps").select("id",{count:"exact",head:true}).abortSignal(c.signal),
        supabase.from("sso_apps").select("id",{count:"exact",head:true}).eq("is_active",true).abortSignal(c.signal),
        supabase.from("adp_profiles").select("*",{count:"exact",head:true}).abortSignal(c.signal),
        supabase.from("webhook_endpoints").select("*",{count:"exact",head:true}).abortSignal(c.signal),
        supabase.from("adp_security_events").select("*",{count:"exact",head:true}).eq("category","auth").gte("created_at",since).abortSignal(c.signal),
        supabase.from("adp_security_events").select("*",{count:"exact",head:true}).eq("category","auth").eq("status","failure").gte("created_at",since).abortSignal(c.signal),
      ]);
      const [providers,enabled,apps,active,profiles,webhooks,events,failed]=q.map(verifiedCount);
      if(ref.current===c)setStats({providers,enabled,apps,active,profiles,webhooks,events,failed});
    }catch{if(ref.current===c)setStats(null);}
    finally{window.clearTimeout(timer);if(ref.current===c){ref.current=null;setBusy(false);setChecked(new Date());}}
  },[]);
  useEffect(()=>{void load();return()=>{const c=ref.current;ref.current=null;c?.abort();};},[load]);
  const unavailable=!stats||Object.values(stats).some(n=>n===null);
  const show=(n:number|null|undefined)=>n==null?"—":n.toLocaleString(ar?"ar-EG":"en");
  const cards=[
    {icon:Shield,label:ar?"المزوّدون في السجل (مفعّلون)":"Registry providers (enabled)",value:stats?countRatio(stats.enabled,stats.providers):"—",to:"/admin/auth"},
    {icon:Boxes,label:ar?"التطبيقات المسجلة (نشطة)":"Registered apps (active)",value:stats?countRatio(stats.active,stats.apps):"—",to:"/admin/apps"},
    {icon:Users,label:ar?"ملفات المستخدمين المتاحة":"Accessible user profiles",value:show(stats?.profiles),to:"/admin/users"},
    {icon:ScrollText,label:ar?"أحداث المصادقة · 24 ساعة":"Auth events · 24 hours",value:show(stats?.events),to:"/admin/audit"},
    {icon:Shield,label:ar?"أحداث فشل المصادقة · 24 ساعة":"Auth failure events · 24 hours",value:show(stats?.failed),to:"/admin/audit"},
    {icon:Webhook,label:ar?"نقاط Webhooks المسجلة":"Registered webhooks",value:show(stats?.webhooks),to:"/admin/webhooks"}
  ];
  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-4"><div><h1 className="font-heading font-bold text-2xl md:text-3xl">{ar?"بوابة المصادقة المركزية":"Central authentication"}</h1><p className="text-muted-foreground text-sm mt-2">{ar?"بيانات السجل المتاحة وفق صلاحيات الجلسة":"Registry data visible to this session"}</p></div><Button variant="outline" disabled={busy} onClick={()=>void load()}><RefreshCw className={`w-4 h-4 me-2 ${busy?"animate-spin":""}`}/>{ar?"تحديث":"Refresh"}</Button></header>
    <div aria-live="polite" className="text-xs text-muted-foreground">{busy?(ar?"جارٍ التحميل…":"Loading…"):(ar?"آخر تحديث: ":"Last refresh: ")+(checked?.toLocaleString(ar?"ar-EG":"en")??"—")}</div>
    {!busy&&unavailable&&<p role="alert" className="rounded-xl border border-health-warning/40 p-3 text-sm text-health-warning">{ar?"بعض البيانات غير متاحة؛ لا يعني الرمز — أن القيمة صفر.":"Some data is unavailable; — does not mean zero."}</p>}
    <Link to="/admin/operations" className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-5 hover:border-primary/40"><div className="flex gap-3 items-center"><Activity className="w-6 h-6 text-primary"/><div><p className="font-semibold">{ar?"مركز المراقبة والتشغيل":"Operations center"}</p><p className="text-xs text-muted-foreground">{ar?"فحص الخدمات وسياسة الوكيل":"Service and agent policy checks"}</p></div></div><ArrowUpRight className="w-4 h-4"/></Link>
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4" aria-busy={busy}>
      {cards.map(c=><Link key={c.label} to={c.to} className="rounded-2xl border bg-card p-5 hover:border-primary/40 transition-colors"><div className="flex items-center justify-between mb-4"><div className="w-10 h-10 rounded-lg bg-primary/10 grid place-items-center"><c.icon className="w-5 h-5 text-primary"/></div><ArrowUpRight className="w-4 h-4 text-muted-foreground"/></div><p className="text-sm text-muted-foreground">{c.label}</p><p className="font-heading font-bold text-2xl mt-2">{busy?"—":c.value}</p></Link>)}
    </div>
    <p className="text-xs text-muted-foreground">{ar?"تفعيل المزوّد في السجل لا يثبت تفعيله الفعلي أو نجاح الدخول. راجع صفحة صحة المزوّدين.":"A registry flag does not prove hosted activation or successful authentication. See provider health."}</p>
  </div>;
}
