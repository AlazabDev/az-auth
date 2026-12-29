import { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Activity, Fingerprint, Globe, LayoutGrid, LogOut, Monitor, Settings, ShieldCheck, SlidersHorizontal, UserRound, Lock, Loader2 } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTheme } from "@/contexts/ThemeContext";
import { extractPreferences, readProfile, safeAvatarUrl, type Profile } from "@/lib/profile";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import logo from "@/assets/brand/alazab-on-light.png";
import darkLogo from "@/assets/brand/alazab-on-dark.png";

import type { AccountContext } from "./account-context";

export default function ProfileLayout() {
  const { lang, toggleLang } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const ar = lang === "ar", navigate = useNavigate();
  const [user,setUser] = useState<User|null>(null);
  const [profile,setProfile] = useState<Profile|null>(null);
  const [profileError,setProfileError] = useState(false);
  const [aal,setAal] = useState<string|null>(null);
  const [loading,setLoading] = useState(true);
  const [failed,setFailed] = useState(false);
  const [logout,setLogout] = useState(false);
  const identity=useRef<string|null>(null);
  const generation=useRef(0);
  const reload = useCallback(async () => {
    const request=++generation.current;
    setLoading(true); setFailed(false); setProfileError(false); setProfile(null); setAal(null);
    try {
      const {data,error}=await supabase.auth.getUser();
      if(request!==generation.current)return;
      if (!data.user) {
        if(error && error.name!=="AuthSessionMissingError") {setFailed(true);return;}
        navigate("/auth/login",{replace:true});return;
      }
      if(error) throw error;
      identity.current=data.user.id;setUser(data.user);
      const [p,a] = await Promise.allSettled([readProfile(data.user.id),supabase.auth.mfa.getAuthenticatorAssuranceLevel()]);
      if(request!==generation.current)return;
      if(p.status==="fulfilled")setProfile(p.value);else setProfileError(true);
      if(a.status==="fulfilled"&&!a.value.error)setAal(a.value.data.currentLevel);
    } catch {if(request===generation.current)setFailed(true);} finally {if(request===generation.current)setLoading(false);}
  },[navigate]);
  useEffect(()=>{void reload();const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
    if(event==="SIGNED_OUT"){generation.current++;identity.current=null;setUser(null);setProfile(null);navigate("/auth/login",{replace:true});}
    else if(session && event==="SIGNED_IN" && identity.current && identity.current!==session.user.id){generation.current++;setUser(null);setProfile(null);window.setTimeout(()=>void reload(),0);}
    else if(session && event==="USER_UPDATED" && identity.current===session.user.id)setUser(session.user);
  });return()=>{
      // Invalidate every in-flight request when the account center unmounts.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      generation.current++;subscription.unsubscribe();
    };},[reload,navigate]);
  // A saved preference takes effect on account entry; an explicit toggle is local until saved.
  useEffect(()=>{if(!profile)return;const prefs=extractPreferences(profile.preferences);if(prefs.language&&prefs.language!==lang)toggleLang();if(prefs.theme&&prefs.theme!==theme)toggleTheme();},[profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  async function signOut() {setLogout(true);try{const {error}=await supabase.auth.signOut({scope:"local"});if(error)throw error;navigate("/auth/login",{replace:true});}catch{toast.error(ar?"تعذر تسجيل الخروج":"Could not sign out");}finally{setLogout(false);}}
  if(loading)return <main className="min-h-screen grid place-items-center"><p role="status" className="flex items-center gap-2"><Loader2 className="animate-spin"/>{ar?"تحميل حسابك…":"Loading your account…"}</p></main>;
  if(failed)return <main className="min-h-screen grid place-items-center p-6"><div className="space-y-3 text-center"><p role="alert">{ar?"تعذر التحقق من الحساب":"Could not verify your account"}</p><Button onClick={()=>void reload()}>{ar?"إعادة المحاولة":"Retry"}</Button><Button variant="ghost" asChild><Link to="/auth/login">{ar?"تسجيل الدخول":"Sign in"}</Link></Button></div></main>;
  if(!user)return null;
  const items=[{to:"/profile",icon:LayoutGrid,a:"نظرة عامة",e:"Overview",end:true},{to:"/profile/details",icon:UserRound,a:"البيانات الشخصية",e:"Personal details"},{to:"/profile/security",icon:ShieldCheck,a:"الأمان",e:"Security"},{to:"/profile/auth-methods",icon:Fingerprint,a:"طرق المصادقة",e:"Sign-in methods"},{to:"/profile/sessions",icon:Monitor,a:"الجلسات",e:"Sessions"},{to:"/profile/activity-log",icon:Activity,a:"سجل النشاط",e:"Activity log"},{to:"/profile/preferences",icon:SlidersHorizontal,a:"التفضيلات",e:"Preferences"},{to:"/profile/privacy",icon:Lock,a:"الخصوصية",e:"Privacy"},{to:"/profile/settings",icon:Settings,a:"إعدادات الحساب",e:"Account settings"}];
  const name=profile?.full_name||user.email||user.phone||(ar?"حساب العزب":"Alazab account");
  const photo=safeAvatarUrl(profile?.avatar_url);
  return <div className="min-h-screen bg-background">
    <header className="border-b bg-card"><div className="max-w-7xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between gap-3">
      <Link to="/profile" className="flex items-center gap-3 min-w-0"><img src={theme==="dark"?darkLogo:logo} alt="ALAZAB" className="w-12 h-12 object-contain"/><div><span className="font-heading font-bold text-lg block">AZ-Auth</span><span className="text-xs text-muted-foreground">{ar?"مركز حساب العزب":"Alazab account center"}</span></div></Link>
      <div className="flex gap-2"><Button variant="ghost" size="sm" onClick={toggleLang}><Globe className="w-4 h-4 me-1"/>{ar?"EN":"عربي"}</Button><Button variant="outline" size="sm" asChild><Link to="/dashboard">{ar?"التطبيقات":"Apps"}</Link></Button></div>
    </div></header>
    <div className="max-w-7xl mx-auto grid lg:grid-cols-[255px_1fr] gap-6 px-4 sm:px-6 py-6">
      <aside className="space-y-4"><div className="rounded-2xl bg-[#030957] text-white p-5 flex gap-3 items-center overflow-hidden"><div className="w-12 h-12 shrink-0 rounded-full bg-white/15 grid place-items-center overflow-hidden">{photo?<img src={photo} alt="" className="w-full h-full object-cover"/>:<UserRound className="w-6 h-6 text-[#FFB900]"/>}</div><div className="min-w-0"><p className="font-semibold truncate">{name}</p><p className="text-xs text-white/70 truncate" dir="ltr">{user.email||user.phone}</p></div></div>
      <nav aria-label={ar?"أقسام الحساب":"Account sections"} className="flex lg:flex-col overflow-x-auto gap-1 rounded-2xl border bg-card p-2">{items.map(i=><NavLink key={i.to} to={i.to} end={i.end} className={({isActive})=>"flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium whitespace-nowrap "+(isActive?"bg-[#030957] text-white dark:bg-[#FFB900] dark:text-[#030957]":"text-muted-foreground hover:bg-muted hover:text-foreground")}><i.icon className="h-4 w-4 shrink-0"/>{ar?i.a:i.e}</NavLink>)}</nav>
      <Button variant="outline" className="w-full" disabled={logout} onClick={()=>void signOut()}><LogOut className="w-4 h-4 me-2"/>{ar?"تسجيل الخروج من هذا الجهاز":"Sign out this device"}</Button>
      </aside>
      <main className="min-w-0 space-y-5">{profileError&&<div role="alert" className="border border-destructive/40 p-4 rounded-xl flex items-center justify-between gap-2"><span>{ar?"تعذر تحميل بيانات الملف الشخصي":"Profile data unavailable"}</span><Button variant="outline" size="sm" onClick={()=>void reload()}>{ar?"إعادة المحاولة":"Retry"}</Button></div>}<Outlet context={{user,profile,profileError,aal,reload,setProfile,setUser} satisfies AccountContext}/></main>
    </div>
  </div>;
}
