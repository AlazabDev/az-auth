// Call only after Supabase Auth has verified the exact access token using getUser(token).
export function verifiedSessionAal(token: string): "aal1" | "aal2" | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const claims = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    return claims.aal === "aal2" || claims.aal === "aal1" ? claims.aal : null;
  } catch { return null; }
}
