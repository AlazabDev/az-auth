import { NavLink, Outlet, Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { Shield, Webhook, LayoutGrid, LogOut, ArrowLeft, ArrowRight, Boxes, ScrollText, Plug, Database, Users, Activity, KeyRound, BookOpen } from "lucide-react";
import { hasVerifiedMfa } from "@/lib/mfa";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";

const AdminLayout = () => {
  const { lang, dir, toggleLang } = useLanguage();
  const ar=lang==="ar";
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [failed,setFailed]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const Arrow = dir === "rtl" ? ArrowRight : ArrowLeft;

  useEffect(() => {
    let active=true;
    const check=async()=>{
      setChecking(true);setFailed(false);
      try {
        const {data:{user},error:userError}=await supabase.auth.getUser();
        if(!active)return;
        if(userError&&!user&&userError.name!=="AuthSessionMissingError"){setFailed(true);return;}
        if(!user){navigate("/auth/login",{replace:true});return;}
        const {data,error}=await supabase.rpc("is_admin");
        if(!active)return;
        if(error){setFailed(true);return;}
        if(!data){navigate("/dashboard",{replace:true});return;}
        const verified=await hasVerifiedMfa();
        if(!active)return;
        if(!verified){navigate("/auth/mfa",{replace:true});return;}
        setIsAdmin(true);
      }catch{if(active)setFailed(true);}
      finally{if(active)setChecking(false);}
    };
    void check();
    const {data:{subscription}}=supabase.auth.onAuthStateChange(event=>{
      if(event==="SIGNED_OUT"){setIsAdmin(false);navigate("/auth/login",{replace:true});}
    });
    return()=>{active=false;subscription.unsubscribe();};
  }, [navigate,attempt]);

  const logout=async()=>{
    const {error}=await supabase.auth.signOut();
    if(error){toast({title:ar?"تعذر تسجيل الخروج":"Sign-out failed",variant:"destructive"});return;}
    navigate("/auth/login",{replace:true});
  };

  const items = [
    { to: "/admin", icon: LayoutGrid, label: ar?"نظرة عامة":"Overview", end: true },
    { to: "/admin/operations", icon: Activity, label: ar?"المراقبة والتشغيل":"Operations" },
    { to: "/admin/auth", icon: Shield, label: ar?"إعدادات المصادقة":"Authentication settings" },
    { to: "/admin/settings", icon: Activity, label: ar?"صحة مزوّدي المصادقة":"Provider health" },
    { to: "/admin/users", icon: Users, label: ar?"المستخدمون والصلاحيات":"Users & roles" },
    { to: "/admin/apps", icon: Boxes, label: ar?"ربط الأنظمة":"Applications" },
    { to: "/admin/integration", icon: BookOpen, label: ar?"دليل ربط التطبيقات":"Integration guide" },
    { to: "/admin/tokens", icon: KeyRound, label: ar?"مفاتيح الرموز والربط":"Integration keys" },
    { to: "/admin/audit", icon: ScrollText, label: ar?"سجل التدقيق":"Audit log" },
    { to: "/admin/api", icon: Plug, label: ar?"بوابة API":"API gateway" },
    { to: "/admin/database", icon: Database, label: ar?"قاعدة البيانات":"Database" },
    { to: "/admin/webhooks", icon: Webhook, label: ar?"الهوكات (Webhooks)":"Webhooks" },
  ];

  if (checking) {
    return (
      <div className="min-h-screen grid place-items-center bg-background">
        <div className="text-muted-foreground text-sm">{ar?"جارٍ التحقق من الصلاحيات...":"Checking access…"}</div>
      </div>
    );
  }
  if(failed)return <div className="min-h-screen grid place-items-center p-6"><div className="text-center space-y-4"><p role="alert">{ar?"تعذر التحقق من صلاحيات الإدارة":"Could not verify admin access"}</p><Button onClick={()=>setAttempt(v=>v+1)}>{ar?"إعادة المحاولة":"Retry"}</Button><Button variant="ghost" asChild><Link to="/dashboard">{ar?"العودة":"Back"}</Link></Button></div></div>;
  if (!isAdmin) return null;

  return (
    <div className="min-h-screen bg-background flex">
      <aside className="hidden md:flex w-64 flex-col border-e border-border/50 bg-card/40 backdrop-blur">
        <div className="p-5 border-b border-border/50">
          <Link to="/" className="font-heading font-bold text-lg text-foreground">
            {ar?"لوحة الإدارة":"Administration"}
          </Link>
          <p className="text-xs text-muted-foreground mt-1">{ar?"نظام المصادقة المركزي":"Central authentication"}</p>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {items.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                )
              }
            >
              <it.icon className="w-4 h-4" />
              {it.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-border/50 space-y-2">
          <Button variant="outline" size="sm" className="w-full" onClick={toggleLang}>{ar?"English":"العربية"}</Button>
          <Button variant="ghost" size="sm" className="w-full justify-start gap-2" asChild>
            <Link to="/dashboard"><Arrow className="w-4 h-4" />{ar?"العودة للوحة":"Dashboard"}</Link>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start gap-2 text-destructive"
            onClick={()=>void logout()}
          >
            <LogOut className="w-4 h-4" />
            {ar?"تسجيل الخروج":"Sign out"}
          </Button>
        </div>
      </aside>

      <main className="flex-1 min-w-0">
        <header className="md:hidden border-b border-border/50 p-3 space-y-2"><div className="flex justify-between gap-2 items-center"><Link to="/dashboard" className="font-semibold">{ar?"لوحة الإدارة":"Administration"}</Link><div className="flex gap-1"><Button size="sm" variant="outline" onClick={toggleLang}>{ar?"EN":"عربي"}</Button><Button size="sm" variant="ghost" onClick={()=>void logout()}>{ar?"خروج":"Sign out"}</Button></div></div><nav className="flex gap-2 overflow-x-auto">
          {items.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap",
                  isActive ? "bg-primary/15 text-primary" : "text-muted-foreground bg-muted/40"
                )
              }
            >
              <it.icon className="w-3.5 h-3.5" />
              {it.label}
            </NavLink>
          ))}
        </nav></header>
        <div className="p-5 md:p-8 max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default AdminLayout;
