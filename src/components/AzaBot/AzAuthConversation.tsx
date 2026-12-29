import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import SupportAuthForm from "./SupportAuthForm";

type Mode = "text" | "voice";
type Message = { role: "user" | "assistant"; text: string };

// Current SDK returns void; tolerate synchronous errors and older async implementations.
async function endSafely(endSession: () => void | Promise<void>) {
  try { await endSession(); } catch { /* cleanup must not interrupt the UI */ }
}

export default function AzAuthConversation() {
  return <ConversationProvider><AzAuthSession /></ConversationProvider>;
}

function AzAuthSession() {
  const { lang } = useLanguage();
  const ar = lang === "ar";
  const [showForm, setShowForm] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const mounted = useRef(true);
  const starting = useRef(false);
  const conversation = useConversation({
    micMuted: showForm,
    clientTools: { open_auth_form: () => { if (mounted.current) setShowForm(true); return "form_opened"; } },
    onMessage: ({ message, source }) => {
      if (mounted.current) setMessages(prev => [...prev, { role: source === "user" ? "user" : "assistant", text: message }]);
    },
    onError: () => { if (mounted.current) setError(ar ? "تعذر الاتصال بالوكيل." : "Agent connection failed."); },
  });
  const end = useRef(conversation.endSession);
  end.current = conversation.endSession;
  useEffect(() => {
    mounted.current = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      if (event === "SIGNED_OUT" || event === "SIGNED_IN") {
        generation.current++;
        void endSafely(end.current);
        setMessages([]);
        setInput("");
      }
    });
    return () => {
      mounted.current = false;
      generation.current++;
      subscription.unsubscribe();
      void endSafely(end.current);
    };
  }, []);

  async function start(mode: Mode) {
    if (starting.current || conversation.status !== "disconnected") return;
    starting.current = true;
    const attempt = ++generation.current;
    setBusy(true);
    setError("");
    setMessages([]);
    try {
      const { data, error: tokenError } = await supabase.functions.invoke("azauth-support-token", { body: {} });
      if (tokenError || typeof data?.signed_url !== "string") throw new Error("broker_failed");
      const url = new URL(data.signed_url);
      if (url.protocol !== "wss:" || url.hostname !== "api.elevenlabs.io") throw new Error("invalid_url");
      if (!mounted.current || generation.current !== attempt) return;
      await conversation.startSession({
        signedUrl: data.signed_url,
        connectionType: "websocket",
        overrides: { conversation: { textOnly: mode === "text" } },
        textOnly: mode === "text",
      });
      if (!mounted.current || generation.current !== attempt) await end.current();
    } catch {
      if (mounted.current && generation.current === attempt) setError(ar ? "تعذر بدء جلسة AzAuth. يمكنك استخدام نموذج المصادقة مباشرة." : "Could not start AzAuth. You can use the secure form directly.");
    } finally {
      starting.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return <section className="flex flex-col flex-1 min-h-0 gap-3 p-3 overflow-y-auto" dir={ar ? "rtl" : "ltr"}>
    <p className="text-xs text-muted-foreground">{ar ? "لا تشارك البريد أو الهاتف أو كلمة المرور أو رمز التحقق في المحادثة. استخدم النموذج الآمن. يتم كتم الميكروفون أثناء فتحه." : "Do not share identifiers, passwords or codes in chat. The microphone is muted while the secure form is open."}</p>
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy || conversation.status !== "disconnected"} onClick={() => void start("text")}>{ar ? "محادثة نصية" : "Text chat"}</Button>
      <Button disabled={busy || conversation.status !== "disconnected"} onClick={() => void start("voice")}>{ar ? "محادثة صوتية" : "Voice chat"}</Button>
      <Button variant="outline" onClick={() => setShowForm(v => !v)}>{ar ? "الدخول واستعادة الوصول" : "Sign in or recover access"}</Button>
      {conversation.status === "connected" && <Button variant="outline" onClick={() => { generation.current++; void endSafely(end.current); }}>{ar ? "إنهاء" : "End"}</Button>}
    </div>
    {showForm && <SupportAuthForm ar={ar} onVerified={() => { generation.current++; void endSafely(end.current); setInput(""); setMessages([]); }} />}
    <p role="status" className="text-xs">{conversation.status}</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div role="log" aria-live="polite" className="flex-1 min-h-16 overflow-y-auto space-y-2">
      {messages.map((m, i) => <div key={i} className="rounded-md bg-muted p-2 text-sm whitespace-pre-wrap break-words"><strong>{m.role === "user" ? (ar ? "أنت" : "You") : "AzAuth"}: </strong>{m.text}</div>)}
    </div>
    <form className="flex gap-2" onSubmit={event => {
      event.preventDefault();
      if (conversation.status !== "connected" || !input.trim()) return;
      if (/@|\b\d{6,}\b|\+\d|\b(?:password|otp|token|رمز|كلمة المرور)\s*[:=]/i.test(input)) { setShowForm(true); setInput(""); setError(ar ? "استخدم النموذج الآمن لإدخال البيانات." : "Use the secure form for account details."); return; }
      conversation.sendUserMessage(input.trim());
      setInput("");
    }}>
      <input className="min-w-0 flex-1 rounded-md border bg-background px-2" aria-label={ar ? "الرسالة" : "Message"} value={input} maxLength={2000} onChange={e => setInput(e.target.value)} disabled={conversation.status !== "connected"} />
      <Button type="submit" disabled={conversation.status !== "connected" || !input.trim()}>{ar ? "إرسال" : "Send"}</Button>
    </form>
  </section>;
}
