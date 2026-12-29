// Call only after Supabase Auth has verified the exact access token using getUser(token).
export function verifiedSessionAal(token: string): "aal1" | "aal2" | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const claims = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    return claims.aal === "aal2" || claims.aal === "aal1" ? claims.aal : null;
  } catch { return null; }
}

// Read only after getUser has verified the exact JWT.
export function verifiedSessionId(token: string): string | null {
  try {
    const claim = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).session_id;
    return typeof claim === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(claim) ? claim : null;
  } catch { return null; }
}
