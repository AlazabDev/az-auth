import { useEffect, useState } from "react";

// UI convenience only; Supabase remains responsible for enforcing rate limits.
export function useResendCooldown() {
  const [until, setUntil] = useState(() => Date.now() + 60_000);
  const [seconds, setSeconds] = useState(60);
  useEffect(() => {
    const tick = () => setSeconds(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [until]);
  return { seconds, restart: () => { setSeconds(60); setUntil(Date.now() + 60_000); } };
}
