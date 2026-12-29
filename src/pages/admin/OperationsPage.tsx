import {useCallback,useEffect,useRef,useState} from "react";
import {Activity,CheckCircle2,AlertCircle,HelpCircle,RefreshCw,ShieldCheck} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Switch} from "@/components/ui/switch";
import {Label} from "@/components/ui/label";
import {Link} from "react-router-dom";
import {useLanguage} from "@/contexts/LanguageContext";
import {supabase} from "@/integrations/supabase/client";
import {checkServices,checkSupportPolicy,type ProbeResult,type SupportPolicyState} from "@/lib/operations";

export default function OperationsPage(){
  const {lang}=useLanguage(),ar=lang==="ar";
  const [results,setResults]=useState<ProbeResult[]>([]);
  const [policy,setPolicy]=useState<SupportPolicyState>("unknown");
  const [busy,setBusy]=useState(true);
  const [auto,setAuto]=useState(false);
  const [checked,setChecked]=useState<Date|null>(null);
  const controller=useRef<AbortController|null>(null);
  const check=useCallback(async()=>{
    if(controller.current)return;
    const c=new AbortController();controller.current=c;setBusy(true);
    const timer=window.setTimeout(()=>c.abort(),12000);
    try{
      const {data}=await supabase.auth.getSession();
      if(!data.session)throw Error("session");
      const [rows,p]=await Promise.all([checkServices(c.signal,data.session.access_token),checkSupportPolicy(c.signal,data.session.access_token)]);
      if(controller.current===c){setResults(rows);setPolicy(p);setChecked(new Date());}
    }catch{if(controller.current===c){setResults([]);setPolicy("unknown");setChecked(new Date());}}
    finally{window.clearTimeout(timer);if(controller.current===c){controller.current=null;setBusy(false);}}
  },[]);
  useEffect(()=>{void check();return()=>{const c=controller.current;controller.current=null;c?.abort();};},[check]);
  useEffect(()=>{if(!auto)return;const t=window.setInterval(()=>{if(!document.hidden)void check();},60000);return()=>window.clearInterval(t);},[auto,check]);
  const names:Record<string,string>={auth:"Supabase Auth",gateway:"API Gateway",portal:"Portal JWT"};
  const issues=results.filter(r=>r.state!=="reachable").length;
  const status=(s:string)=>s==="reachable"? (ar?"يستجيب":"Responding"):s==="unavailable"?(ar?"تعذر الوصول":"Unreachable"):(ar?"غير مؤكد":"Unverified");
  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><p className="text-xs text-muted-foreground">AZ-Auth</p><h1 className="font-heading text-2xl md:text-3xl font-bold">{ar?"المراقبة والتشغيل":"Operations & monitoring"}</h1></div>
      <Button variant="outline" disabled={busy} onClick={()=>void check()}><RefreshCw className={`w-4 h-4 me-2 ${busy?"animate-spin":""}`}/>{ar?"فحص الآن":"Check now"}</Button>
    </header>
    <section aria-live="polite" aria-busy={busy} className="rounded-2xl border bg-card p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-medium">{busy?(ar?"جارٍ الفحص…":"Checking…"):results.length!==3?(ar?"الفحص غير متاح":"Check unavailable"):issues||policy!=="approved"?(ar?"توجد نقاط تحتاج مراجعة":"Attention required"):(ar?"نجحت الفحوص المحددة":"Selected checks passed")}</p>
        <div className="flex items-center gap-2"><Switch id="ops-auto" checked={auto} onCheckedChange={setAuto}/><Label htmlFor="ops-auto">{ar?"كل دقيقة":"Every minute"}</Label></div>
      </div>
      <p className="text-sm text-muted-foreground">{ar?"آخر فحص":"Last check"}: {checked?.toLocaleString(ar?"ar-EG":"en")??"—"}</p>
      <p className="text-xs text-muted-foreground">{ar?"هذه فحوص استجابة وتهيئة فقط، لا تثبت تسليم OTP أو نجاح الدخول أو الجاهزية الإنتاجية.":"These are reachability and configuration checks, not proof of OTP delivery, successful sign-in, or production readiness."}</p>
    </section>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {["auth","gateway","portal"].map(id=>{const r=results.find(x=>x.id===id);const s=busy?"unknown":r?.state??"unknown";const Icon=s==="reachable"?CheckCircle2:s==="unavailable"?AlertCircle:HelpCircle;return <article key={id} className="rounded-2xl border bg-card p-5 space-y-4">
        <div className="flex gap-2 items-center"><Activity className="w-5 h-5 text-primary"/><h2 className="font-semibold">{names[id]}</h2></div>
        <div className={`flex gap-2 items-center text-sm ${s==="reachable"?"text-health-success":s==="unavailable"?"text-destructive":"text-muted-foreground"}`}><Icon className="w-4 h-4"/>{busy?(ar?"جارٍ الفحص":"Checking"):status(s)}</div>
        <p className="font-mono text-lg" dir="ltr">{!busy&&r?.latency!=null?`${r.latency} ms`:"—"}</p>
        {!busy&&r?.httpStatus&&<p className="text-xs text-muted-foreground">HTTP {r.httpStatus}</p>}
      </article>;})}
    </div>
    <section className="rounded-2xl border bg-card p-5 space-y-3">
      <h2 className="font-semibold flex gap-2 items-center"><ShieldCheck className="w-5 h-5"/>AzAuth · ElevenLabs</h2>
      <p className={policy==="approved"&&!busy?"text-health-success":"text-health-warning"}>{busy?(ar?"جارٍ الفحص":"Checking"):policy==="approved"?(ar?"سياسة الوكيل مطابقة":"Agent policy approved"):policy==="blocked"?(ar?"تهيئة الوكيل غير مطابقة":"Agent policy blocked"):(ar?"حالة سياسة الوكيل غير مؤكدة":"Agent policy unknown")}</p>
      <p className="text-xs text-muted-foreground">{ar?"فحص إعدادات النسخة المحددة، دون بدء محادثة أو إرسال رموز. لا يشمل اختبار الاتصال الصوتي أو الحصة.":"Checks the pinned agent policy without starting a conversation or sending codes. Voice delivery and quota are not exercised."}</p>
    </section>
    <div className="flex flex-wrap gap-2"><Button variant="outline" asChild><Link to="/admin/settings">{ar?"مزوّدو المصادقة":"Auth providers"}</Link></Button><Button variant="outline" asChild><Link to="/admin/audit">{ar?"سجل التدقيق":"Audit log"}</Link></Button><Button variant="outline" asChild><Link to="/admin/apps">{ar?"سجل التطبيقات":"Applications"}</Link></Button></div>
  </div>;
}
