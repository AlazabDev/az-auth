import { useState, useEffect, lazy, Suspense } from "react";
import { useLocation } from "react-router-dom";
import { MessageSquare, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useLanguage } from "@/contexts/LanguageContext";
const AzAuthConversation = lazy(() => import("./AzAuthConversation"));

type Status = "online" | "checking" | "offline";

const AzaBotWidget = () => {
  const { pathname } = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [status, setStatus] = useState<Status>("checking");
  const { lang } = useLanguage();

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      if (!navigator.onLine) {
        if (!cancelled) setStatus("offline");
        return;
      }
      if (!cancelled) setStatus("online");
    };

    check();
    const id = setInterval(check, 30000);
    const on = () => check();
    const off = () => setStatus('offline');
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      cancelled = true;
      clearInterval(id);
      window.removeEventListener("online", on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => { setIsOpen(false); }, [pathname]);
  const statusMeta = {
    online: {
      dot: "bg-green-400",
      ring: "bg-green-400/50",
      label: lang === "ar" ? "الشبكة متاحة" : "Network available",
    },
    checking: {
      dot: "bg-amber-300",
      ring: "bg-amber-300/50",
      label: lang === "ar" ? "جارٍ الاتصال..." : "Connecting...",
    },
    offline: {
      dot: "bg-red-400",
      ring: "bg-red-400/40",
      label: lang === "ar" ? "غير متصل" : "Offline",
    },
  }[status];

  if (!["/auth/login", "/auth/check-email", "/auth/verify", "/auth/forgot-password", "/auth/reset-password", "/auth/mfa", "/login", "/forgot-password", "/reset-password"].includes(pathname)) return null;

  return (
    <>
      {/* Floating Button */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => setIsOpen(true)}
            className="fixed bottom-6 end-6 z-50 w-14 h-14 rounded-full bg-amber-500 text-white shadow-lg flex items-center justify-center hover:bg-amber-600 transition-colors"
            aria-label="Open AzAuth support"
          >
            <MessageSquare className="w-6 h-6" />
            <span className="absolute top-0 end-0 flex h-3.5 w-3.5">
              <span className={`absolute inline-flex h-full w-full rounded-full ${statusMeta.ring} animate-ping`} />
              <span className={`relative inline-flex rounded-full h-3.5 w-3.5 ${statusMeta.dot} ring-2 ring-white`} />
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Chat Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="fixed bottom-6 end-6 z-50 w-[380px] max-w-[calc(100vw-3rem)] h-[640px] max-h-[85vh] rounded-2xl overflow-hidden shadow-2xl flex flex-col border border-border bg-background"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-amber-500 to-amber-600 p-4 flex items-center justify-between text-white">
              <div className="flex items-center gap-3">
                <div className="relative w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-lg font-bold">
                  🤖
                  <span className="absolute -bottom-0.5 -end-0.5 flex h-3.5 w-3.5">
                    <span className={`absolute inline-flex h-full w-full rounded-full ${statusMeta.ring} animate-ping`} />
                    <span className={`relative inline-flex rounded-full h-3.5 w-3.5 ${statusMeta.dot} ring-2 ring-white`} />
                  </span>
                </div>
                <div>
                  <h3 className="font-bold text-sm">AzAuth</h3>
                  <p className="text-xs text-white/85 flex items-center gap-1.5">
                    <span className={`inline-block w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
                    {lang === "ar" ? "مساعد المصادقة" : "Authentication support"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center hover:bg-white/30 transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Chat Content */}
            <Suspense fallback={<p role="status" className="p-4 text-sm">{lang === "ar" ? "جارٍ تحميل المساعدة…" : "Loading support…"}</p>}><AzAuthConversation /></Suspense>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default AzaBotWidget;
