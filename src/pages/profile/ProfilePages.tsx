import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CheckCircle2, CircleAlert, Download, Fingerprint, KeyRound, Mail, Monitor, ShieldCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useAccount } from "./account-context";
import { cleanProfile, currentUser, extractPreferences, readProfile, saveDetails, savePreferences, uploadAvatar, removeAvatar, safeAvatarUrl } from "@/lib/profile";
import { supabase } from "@/integrations/supabase/client";
import { fetchMyAuthAudit, type AuthAuditRow } from "@/lib/audit";
import { hasVerifiedMfa } from "@/lib/mfa";
import { VerifiedPhone } from "@/components/VerifiedPhone";
import { AppAccessSessions } from "@/components/AppAccessSessions";
import { toast } from "sonner";

const useCopy=()=>{const {lang}=useLanguage();return {ar:lang==="ar",tr:(a:string,e:string)=>lang==="ar"?a:e};};
function Heading({title,description}:{title:string;description:string}){return <header className="space-y-1"><h1 className="font-heading font-bold text-2xl sm:text-3xl">{title}</h1><p className="text-sm text-muted-foreground">{description}</p></header>;}
function Panel({title,children}:{title:string;children:ReactNode}){return <section className="rounded-2xl border bg-card p-5 sm:p-6 space-y-4"><h2 className="font-heading font-semibold text-lg">{title}</h2>{children}</section>;}
function Info({label,value,ltr=false}:{label:string;value:ReactNode;ltr?:boolean}){return <div className="min-w-0 space-y-1"><p className="text-xs text-muted-foreground">{label}</p><p className="font-medium break-words" dir={ltr?"ltr":undefined}>{value||"—"}</p></div>;}
function date(value:string|undefined|null,ar:boolean){return value?new Date(value).toLocaleString(ar?"ar-EG":"en-GB"):"—";}

export function ProfileOverview(){
  const {user,profile,aal,profileError}=useAccount();const {ar,tr}=useCopy();
  const cards=[{to:"details",icon:UserRound,title:tr("البيانات الشخصية","Personal details"),desc:tr("الاسم والعنوان والصورة","Name, address and photo")},{to:"security",icon:ShieldCheck,title:tr("الأمان","Security"),desc:tr("التحقق الثنائي واستعادة كلمة المرور","MFA and password recovery")},{to:"auth-methods",icon:Fingerprint,title:tr("طرق المصادقة","Sign-in methods"),desc:tr("البريد والهاتف والهويات المرتبطة","Email, phone and linked identities")},{to:"sessions",icon:Monitor,title:tr("الجلسات","Sessions"),desc:tr("إدارة الوصول للأجهزة والتطبيقات","Manage device and app access")}];
  return <><Heading title={tr("حسابي","My account")} description={tr("إدارة هويتك المركزية في منظومة العزب.","Manage your central Alazab identity.")}/><Panel title={tr("معلومات الحساب","Account information")}><div className="grid sm:grid-cols-2 gap-5"><Info label={tr("الاسم","Name")} value={profileError?"—":profile?.full_name}/><Info label={tr("البريد الإلكتروني","Email")} value={user.email} ltr/><Info label={tr("تاريخ الإنشاء","Created")} value={date(user.created_at,ar)}/><Info label={tr("آخر دخول","Last sign-in")} value={date(user.last_sign_in_at,ar)}/></div><div className="pt-3 border-t flex gap-2 items-center text-sm">{aal==="aal2"?<CheckCircle2 className="w-4 h-4 text-emerald-600"/>:<CircleAlert className="w-4 h-4 text-amber-600"/>}{aal==="aal2"?tr("الجلسة متحققة ثنائيًا","MFA verified"):aal==="aal1"?tr("جلسة تحقق أولي","First-factor session"):tr("حالة التحقق غير متاحة","Assurance unavailable")}</div></Panel><div className="grid sm:grid-cols-2 gap-4">{cards.map(c=><Link key={c.to} to={"/profile/"+c.to} className="rounded-2xl border bg-card p-5 hover:border-primary/60 transition-colors flex gap-3"><c.icon className="w-5 h-5 text-primary shrink-0"/><div className="flex-1"><p className="font-semibold">{c.title}</p><p className="text-sm text-muted-foreground mt-1">{c.desc}</p></div><ArrowUpRight className="w-4 h-4 text-muted-foreground"/></Link>)}</div></>;
}
export function PersonalDetails(){
  const {user,profile,profileError,setProfile}=useAccount();const {tr}=useCopy();
  const [name,setName]=useState(profile?.full_name??"");const [address,setAddress]=useState(profile?.address??"");const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  const photo=safeAvatarUrl(profile?.avatar_url);
  async function save(){setBusy(true);setError("");try{cleanProfile(name,address);setProfile(await saveDetails(user.id,name,address));toast.success(tr("تم حفظ البيانات","Details saved"));}catch{setError(tr("تعذر الحفظ. تحقق من الاسم ثم أعد المحاولة.","Could not save. Check your name and retry."));}finally{setBusy(false);}}
  async function changePhoto(file:File){setBusy(true);setError("");try{setProfile(await uploadAvatar(user.id,file));toast.success(tr("تم تحديث الصورة","Photo updated"));}catch{setError(tr("تعذر رفع الصورة. استخدم PNG أو JPEG أو WebP بحجم حتى 2 ميجابايت.","Upload failed. Use PNG, JPEG or WebP up to 2 MB."));}finally{setBusy(false);}}
  async function clearPhoto(){setBusy(true);try{const r=await removeAvatar(user.id);setProfile(r.updated);toast[r.storageRemoved?"success":"warning"](r.storageRemoved?tr("تمت إزالة صورة الملف","Profile photo removed"):tr("تم إخفاء الصورة؛ تعذر حذف ملف التخزين","Photo hidden; storage deletion failed"));}catch{setError(tr("تعذر إزالة الصورة","Could not remove photo"));}finally{setBusy(false);}}
  return <><Heading title={tr("البيانات الشخصية","Personal details")} description={tr("حدّث بيانات ملفك دون تغيير معلومات الدخول الموثقة.","Update your profile without changing verified sign-in information.")}/><Panel title={tr("الصورة الشخصية","Profile photo")}><div className="flex flex-wrap items-center gap-4"><div className="w-20 h-20 rounded-full overflow-hidden bg-muted grid place-items-center">{photo?<img src={photo} alt={tr("الصورة الشخصية","Profile photo")} className="w-full h-full object-cover"/>:<UserRound className="w-9 h-9 text-muted-foreground"/>}</div><div className="space-y-2"><Label htmlFor="profile-photo">{tr("رفع صورة","Upload photo")}</Label><Input id="profile-photo" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy||profileError} onChange={e=>{const f=e.target.files?.[0];if(f)void changePhoto(f);e.target.value="";}}/><p className="text-xs text-muted-foreground">{tr("الصورة عامة عند معرفة رابطها؛ لا ترفع مستندات شخصية.","The image is public to anyone with its URL; do not upload identity documents.")}</p>{profile?.avatar_url&&<Button variant="outline" size="sm" disabled={busy||profileError} onClick={()=>void clearPhoto()}>{tr("إزالة الصورة","Remove photo")}</Button>}</div></div></Panel><Panel title={tr("البيانات الأساسية","Basic information")}><form className="space-y-4" onSubmit={e=>{e.preventDefault();void save();}}><div><Label htmlFor="profile-name">{tr("الاسم الكامل","Full name")}</Label><Input id="profile-name" autoComplete="name" value={name} onChange={e=>setName(e.target.value)} maxLength={120} required disabled={busy||profileError}/></div><div><Label htmlFor="profile-address">{tr("العنوان","Address")}</Label><Textarea id="profile-address" autoComplete="street-address" maxLength={500} value={address} onChange={e=>setAddress(e.target.value)} disabled={busy||profileError}/></div>{error&&<p role="alert" className="text-destructive text-sm">{error}</p>}<Button type="submit" disabled={busy||profileError||!name.trim()}>{busy?tr("جارٍ الحفظ…","Saving…"):tr("حفظ التغييرات","Save changes")}</Button></form></Panel><Panel title={tr("معلومات الاتصال الموثقة","Verified contact information")}><div className="grid sm:grid-cols-2 gap-4"><Info label={tr("البريد","Email")} value={user.email} ltr/><Info label={tr("الهاتف","Phone")} value={user.phone_confirmed_at?user.phone:null} ltr/></div><Button asChild variant="outline"><Link to="/profile/auth-methods">{tr("إدارة طرق المصادقة","Manage sign-in methods")}</Link></Button></Panel></>;
}
export function Security(){
 const {user,aal}=useAccount();const {tr}=useCopy();const [factors,setFactors]=useState<number|null>(null);const [failed,setFailed]=useState(false);
 async function load(){setFailed(false);setFactors(null);try{const {data,error}=await supabase.auth.mfa.listFactors();if(error)throw error;setFactors(data.totp.filter(f=>f.status==="verified").length);}catch{setFailed(true);}}
 useEffect(()=>{void load();},[user.id]);
 return <><Heading title={tr("الأمان","Security")} description={tr("التحقق الثنائي واستعادة الوصول إلى الحساب.","MFA and account recovery.")}/><Panel title={tr("التحقق الثنائي","Two-factor authentication")}><Info label={tr("حالة الجلسة","Session assurance")} value={aal==="aal2"?tr("متحققة ثنائيًا","MFA verified"):aal==="aal1"?tr("تحقق أولي","First factor"):tr("غير متاحة","Unavailable")}/><Info label={tr("عوامل TOTP الموثقة","Verified TOTP factors")} value={factors===null?(failed?tr("تعذر التحميل","Unavailable"):tr("جارٍ التحميل","Loading")):String(factors)}/>{failed&&<Button variant="outline" onClick={()=>void load()}>{tr("إعادة المحاولة","Retry")}</Button>}<Button asChild><Link to="/auth/mfa?return=profile">{tr("إعداد أو تحقق من المصادقة الثنائية","Set up or verify MFA")}</Link></Button></Panel><Panel title={tr("كلمة المرور","Password")}><p className="text-sm text-muted-foreground">{tr("استخدم مسار الاستعادة الموثق لتعيين كلمة مرور جديدة.","Use the verified recovery process to set a new password.")}</p><Button variant="outline" asChild><Link to="/auth/forgot-password">{tr("استعادة كلمة المرور","Recover password")}</Link></Button></Panel></>;
}
export function AuthMethods(){
 const {user,aal,setUser}=useAccount();const {ar,tr}=useCopy();const [email,setEmail]=useState("");const [busy,setBusy]=useState(false);
 async function changeEmail(){setBusy(true);try{await currentUser(user.id);if(!await hasVerifiedMfa())throw Error("mfa");const {error}=await supabase.auth.updateUser({email:email.trim()},{emailRedirectTo:window.location.origin+"/profile/auth-methods"});if(error)throw error;setEmail("");toast.success(tr("تم قبول طلب التغيير؛ أكمل التأكيد عبر البريد.","Change requested; complete email confirmation."));}catch{toast.error(tr("تعذر طلب تغيير البريد","Could not request email change"));}finally{setBusy(false);}}
 return <><Heading title={tr("طرق المصادقة","Sign-in methods")} description={tr("معلومات الدخول الموثقة والهويات المرتبطة بالحساب.","Verified contacts and linked identities.")}/><Panel title={tr("البريد الإلكتروني","Email")}><Info label={tr("البريد الحالي","Current email")} value={user.email} ltr/><p className="text-sm">{user.email_confirmed_at?tr("البريد مؤكد","Email confirmed"):tr("لم يتم تأكيد البريد","Email not confirmed")}</p>{aal==="aal2"?<form onSubmit={e=>{e.preventDefault();void changeEmail();}} className="space-y-3"><Label htmlFor="new-email">{tr("البريد الجديد","New email")}</Label><Input id="new-email" type="email" dir="ltr" required value={email} onChange={e=>setEmail(e.target.value)} disabled={busy}/><Button type="submit" disabled={busy||!email.trim()||email.trim()===user.email}>{tr("طلب تغيير البريد","Request email change")}</Button></form>:<Button asChild variant="outline"><Link to="/auth/mfa?return=profile">{tr("تحقق ثنائيًا لتغيير البريد","Verify MFA to change email")}</Link></Button>}</Panel><VerifiedPhone user={user} aal={aal} ar={ar} onVerified={setUser}/><Panel title={tr("الهويات المرتبطة","Linked identities")}>{user.identities?.length?user.identities.map(i=><div key={i.id} className="flex gap-3 items-center border-t pt-3"><Fingerprint className="w-4 h-4"/><span className="capitalize font-medium">{i.provider}</span><span className="ms-auto text-xs text-muted-foreground">{date(i.last_sign_in_at,ar)}</span></div>):<p>{tr("لا توجد هويات معروضة","No identities returned")}</p>}</Panel></>;
}
export function Sessions(){
 const {user,aal}=useAccount(); const {ar,tr}=useCopy();
 type Session = {id:string;created_at:string;updated_at:string|null;user_agent:string|null;assurance:string|null;current_device:boolean};
 const [sessions,setSessions]=useState<Session[]>([]);
 const [state,setState]=useState<"loading"|"ready"|"error">("loading");
 const [busy,setBusy]=useState(false);
 const [confirm,setConfirm]=useState<"others"|"global"|Session|null>(null);
 const load=useCallback(async()=>{
   if(aal!=="aal2")return;
   setState("loading");
   const {data,error}=await supabase.rpc("az_auth_my_sessions");
   if(error){setSessions([]);setState("error");return;}
   setSessions(data??[]);setState("ready");
 },[aal]);
 useEffect(()=>{void load();},[load,user.id]);
 async function revoke(){
   if(!confirm)return;setBusy(true);
   try {
     await currentUser(user.id);
     if(typeof confirm==="string"){
       const {error}=await supabase.auth.signOut({scope:confirm});if(error)throw error;
     } else {
       const {data,error}=await supabase.rpc("az_auth_revoke_session",{p_session:confirm.id});
       if(error||data!==true)throw Error("session_revoke_failed");
     }
     toast.success(tr("تم إنهاء الجلسة","Session revoked"));
     if(confirm!=="global")await load();
   }catch{toast.error(tr("تعذر إنهاء الجلسة","Could not revoke session"));}
   finally{setBusy(false);setConfirm(null);}
 }
 return <>
   <Heading title={tr("الجلسات والأجهزة","Sessions and devices")} description={tr("إدارة الجلسات المركزية ورموز التطبيقات.","Manage central sessions and application tokens.")}/>
   <Panel title={tr("الجلسات المركزية","Central sessions")}>
     {aal!=="aal2"?<Button asChild><Link to="/auth/mfa?return=profile">{tr("تحقق ثنائيًا لعرض الجلسات","Verify MFA to view sessions")}</Link></Button>:<>
       {state==="loading"?<p role="status">{tr("تحميل الجلسات…","Loading sessions…")}</p>:state==="error"?<div role="alert"><p>{tr("تعذر تحميل الجلسات","Could not load sessions")}</p><Button variant="outline" onClick={()=>void load()}>{tr("إعادة المحاولة","Retry")}</Button></div>:sessions.length===0?<p>{tr("لا توجد جلسات متاحة","No sessions available")}</p>:sessions.map(session=><div className="flex flex-wrap gap-3 items-center border-b pb-3" key={session.id}>
         <Monitor className="w-5 h-5 shrink-0"/><div className="flex-1 min-w-0"><p className="text-sm font-semibold">{session.current_device?tr("هذا الجهاز","This device"):tr("جهاز آخر","Other device")}</p><p className="text-xs break-words text-muted-foreground" dir="ltr">{session.user_agent||"—"}</p><p className="text-xs">{tr("آخر تحديث","Last updated")}: {date(session.updated_at,ar)}</p></div>
         {!session.current_device&&<Button disabled={busy} variant="outline" onClick={()=>setConfirm(session)}>{tr("إنهاء","Revoke")}</Button>}
       </div>)}
       <p className="text-xs text-muted-foreground">{tr("إنهاء الجلسة يمنع تجديدها؛ قد تبقى رموز الدخول الأصلية صالحة حتى انتهاء مدتها.","Revocation prevents refresh; existing native access tokens may remain valid until expiry.")}</p>
     </>}
     <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={()=>setConfirm("others")}>{tr("إنهاء الجلسات الأخرى","Sign out other sessions")}</Button><Button variant="destructive" disabled={busy} onClick={()=>setConfirm("global")}>{tr("إنهاء جميع الجلسات","Sign out everywhere")}</Button></div>
     {confirm&&<div role="alert" className="border rounded-xl p-3 space-y-3"><p>{confirm==="global"?tr("ستخرج من جميع الأجهزة، هل تؤكد؟","Sign out all devices?"):tr("هل تؤكد إنهاء الجلسة المحددة؟","Confirm session revocation?")}</p><Button disabled={busy} onClick={()=>void revoke()}>{tr("تأكيد","Confirm")}</Button><Button disabled={busy} variant="ghost" onClick={()=>setConfirm(null)}>{tr("إلغاء","Cancel")}</Button></div>}
   </Panel>
   {aal==="aal2"?<AppAccessSessions ar={ar}/>:<Panel title={tr("رموز التطبيقات","Application tokens")}><Button asChild><Link to="/auth/mfa?return=profile">{tr("تحقق ثنائيًا لعرض الرموز","Verify MFA to view tokens")}</Link></Button></Panel>}
 </>;
}
export function ActivityLog(){
 const {user}=useAccount();const {ar,tr}=useCopy();const [events,setEvents]=useState<AuthAuditRow[]>([]);const [state,setState]=useState<"loading"|"ready"|"error">("loading");const [search,setSearch]=useState("");
 const load=useCallback(async()=>{setState("loading");try{setEvents(await fetchMyAuthAudit(user.id,100));setState("ready");}catch{setEvents([]);setState("error");}},[user.id]);
 useEffect(()=>{void load();},[load]);
 const filtered=events.filter(e=>e.event_type.toLowerCase().includes(search.toLowerCase())||e.status.toLowerCase().includes(search.toLowerCase()));
 return <><Heading title={tr("سجل النشاط","Activity log")} description={tr("آخر 100 حدث مصادقة متاح لحسابك. الأحداث المبلّغ عنها من الجهاز ليست إثباتًا مستقلاً.","Latest 100 available authentication events for your account. Client-reported activity is not independent verification.")}/><Panel title={tr("الأحداث","Events")}><div className="flex gap-2"><Input aria-label={tr("بحث","Search")} placeholder={tr("بحث بنوع الحدث أو الحالة","Search event or status")} value={search} onChange={e=>setSearch(e.target.value)}/><Button variant="outline" disabled={state==="loading"} onClick={()=>void load()}>{tr("تحديث","Refresh")}</Button></div>{state==="loading"?<p role="status">{tr("جارٍ التحميل","Loading")}</p>:state==="error"?<p role="alert">{tr("تعذر تحميل السجل","Unable to load activity")}</p>:filtered.length===0?<p>{tr("لا توجد أحداث مطابقة","No matching events")}</p>:<ul className="divide-y">{filtered.map(e=><li key={e.id} className="py-3 flex flex-wrap items-center gap-3"><span className="font-medium text-sm">{e.event_type.replace(/_/g," ")}</span><span className={"text-xs "+(e.status==="success"?"text-emerald-600":e.status==="failure"?"text-destructive":"text-muted-foreground")}>{e.status}</span><time className="ms-auto text-xs text-muted-foreground">{date(e.created_at,ar)}</time></li>)}</ul>}</Panel></>;
}
export function Preferences(){
 const {user,profile,profileError,setProfile}=useAccount();const {lang,toggleLang}=useLanguage();const {theme,toggleTheme}=useTheme();const {tr}=useCopy();const p=extractPreferences(profile?.preferences);
 const [language,setLanguage]=useState(p.language??lang);const [appearance,setAppearance]=useState(p.theme??theme);const [busy,setBusy]=useState(false);
 async function save(){setBusy(true);try{setProfile(await savePreferences(user.id,{language,theme:appearance}));if(language!==lang)toggleLang();if(appearance!==theme)toggleTheme();toast.success(tr("تم حفظ التفضيلات","Preferences saved"));}catch{toast.error(tr("تعذر حفظ التفضيلات","Could not save preferences"));}finally{setBusy(false);}}
 return <><Heading title={tr("التفضيلات","Preferences")} description={tr("اللغة والمظهر لحساب العزب.","Language and appearance for your Alazab account.")}/><Panel title={tr("واجهة الاستخدام","Interface")}><form onSubmit={e=>{e.preventDefault();void save();}} className="space-y-4"><div><Label htmlFor="profile-language">{tr("اللغة","Language")}</Label><select id="profile-language" className="block w-full rounded-md border bg-background p-2" value={language} onChange={e=>setLanguage(e.target.value==="ar"?"ar":"en")}><option value="ar">العربية</option><option value="en">English</option></select></div><div><Label htmlFor="profile-theme">{tr("المظهر","Appearance")}</Label><select id="profile-theme" className="block w-full rounded-md border bg-background p-2" value={appearance} onChange={e=>setAppearance(e.target.value==="dark"?"dark":"light")}><option value="light">{tr("فاتح","Light")}</option><option value="dark">{tr("داكن","Dark")}</option></select></div><Button type="submit" disabled={busy||profileError}>{tr("حفظ التفضيلات","Save preferences")}</Button></form></Panel></>;
}
export function Privacy(){
 const {user,profileError}=useAccount();const {tr}=useCopy();const [busy,setBusy]=useState(false);
 async function download(){setBusy(true);try{await currentUser(user.id);const events=await fetchMyAuthAudit(user.id,100);const latestProfile=await readProfile(user.id);const data={exported_at:new Date().toISOString(),account:{id:user.id,email:user.email,phone:user.phone,created_at:user.created_at},profile:latestProfile,activity:events.map(e=>({event_type:e.event_type,status:e.status,created_at:e.created_at}))};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="az-auth-account.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{toast.error(tr("تعذر تصدير البيانات","Could not export data"));}finally{setBusy(false);}}
 return <><Heading title={tr("الخصوصية","Privacy")} description={tr("الاطلاع على بيانات حسابك والتحكم في معلوماته.","Review and manage your account information.")}/><Panel title={tr("تصدير بيانات الحساب","Export account data")}><p className="text-sm text-muted-foreground">{tr("ملف JSON يتضمن بيانات حسابك وملفك الشخصي وآخر 100 حدث مصادقة متاح؛ ليس تصديرًا لكل بيانات التطبيقات.","JSON includes account details, profile and the latest 100 available auth events; not a complete export of connected applications.")}</p><Button onClick={()=>void download()} disabled={busy||profileError}><Download className="w-4 h-4 me-2"/>{tr("تنزيل البيانات","Download data")}</Button></Panel><Panel title={tr("البيانات المشتركة","Shared information")}><p className="text-sm text-muted-foreground">{tr("صورة الملف تستخدم مخزنًا عامًا. يمكنك إزالة الصورة من الملف في البيانات الشخصية. لا ترسل كلمة المرور أو رمز التحقق للمساعد.","Profile images use public storage. You can remove your photo under personal details. Never send passwords or codes to the assistant.")}</p><Button variant="outline" asChild><Link to="/profile/details">{tr("إدارة الملف","Manage profile")}</Link></Button></Panel></>;
}
export function AccountSettings(){
 const {user,reload}=useAccount();const {ar,tr}=useCopy();
 return <><Heading title={tr("إعدادات الحساب","Account settings")} description={tr("معرّف الحساب وحالة التحقق وإجراءات الإدارة الذاتية.","Account identifier, verification state and self-service actions.")}/><Panel title={tr("هوية الحساب","Account identity")}><Info label={tr("معرّف الحساب","Account ID")} value={user.id} ltr/><Info label={tr("تاريخ الإنشاء","Created")} value={date(user.created_at,ar)}/><Info label={tr("تأكيد البريد","Email confirmation")} value={date(user.email_confirmed_at,ar)}/><Button variant="outline" onClick={()=>void reload()}>{tr("تحديث بيانات الحساب","Refresh account details")}</Button></Panel><Panel title={tr("إجراءات الحساب","Account actions")}><div className="flex flex-wrap gap-2"><Button variant="outline" asChild><Link to="/profile/auth-methods"><Mail className="w-4 h-4 me-2"/>{tr("تحديث طرق الدخول","Update sign-in methods")}</Link></Button><Button variant="outline" asChild><Link to="/profile/security"><KeyRound className="w-4 h-4 me-2"/>{tr("إدارة الأمان","Manage security")}</Link></Button></div><p className="text-sm text-muted-foreground">{tr("إغلاق الحساب نهائيًا يتطلب مراجعة مسؤول الهوية بسبب ارتباطه بتطبيقات العزب؛ لا يتم حذف بيانات التطبيقات من هذه الصفحة.","Permanent account closure requires identity administrator review because of connected applications; this page does not delete application data.")}</p></Panel></>;
}
