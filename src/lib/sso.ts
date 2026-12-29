import { issuePortalToken } from "@/lib/portal";
import { supabase } from "@/integrations/supabase/client";

export type SsoApp = {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
  description_ar: string | null;
  description_en: string | null;
  base_url: string;
  redirect_url: string | null;
  logo_url: string | null;
  color: string | null;
  allowed_roles: string[];
  is_active: boolean;
  is_default: boolean;
  sort_order: number;
};

const STORAGE_KEY = "alazab.sso.target";

/** Reads ?app= / ?redirect_uri= / ?next= from the URL and remembers it for after auth. */
export function captureSsoTarget(search: string) {
  const params = new URLSearchParams(search);
  const value =
    params.get("app") ||
    params.get("redirect_uri") ||
    params.get("redirect") ||
    params.get("next");
  if (value) sessionStorage.setItem(STORAGE_KEY, value);
}

export function getSsoTarget(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearSsoTarget() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* noop */
  }
}

export async function fetchSsoApps(): Promise<SsoApp[]> {
  const { data, error } = await supabase.rpc("az_auth_list_apps");
  if (error) throw error;
  return data ?? [];
}

type PublicSsoApp = Omit<SsoApp, "allowed_roles" | "redirect_url">;

/** No authorization decisions may be made from the public discovery catalog. */
export async function fetchPublicSsoApps(): Promise<PublicSsoApp[]> {
  const { data, error } = await supabase.from("sso_apps")
    .select("id,slug,name_ar,name_en,description_ar,description_en,base_url,logo_url,color,is_active,is_default,sort_order")
    .eq("is_active", true).order("sort_order", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

function sameOrigin(a: string, b: string) {
  try {
    return new URL(a).origin === new URL(b).origin;
  } catch {
    return false;
  }
}

/**
 * Resolves the stored target (slug or absolute URL) against the registered apps.
 * Only registered + active apps are allowed — this prevents open-redirect abuse.
 */
export function resolveSsoApp<T extends PublicSsoApp & { redirect_url?: string | null }>(target: string | null, apps: T[]): T | null {
  const active = apps.filter((a) => a.is_active);
  if (target) {
    const bySlug = active.find((a) => a.slug === target);
    if (bySlug) return bySlug;
    const byUrl = active.find(
      (a) => sameOrigin(a.base_url, target) || (a.redirect_url && sameOrigin(a.redirect_url, target)),
    );
    if (byUrl) return byUrl;
    return null;
  }
  return active.find((a) => a.is_default) ?? null;
}

/** Central sessions stay on the identity portal. Applications receive a scoped JWT. */
export async function buildHandoffUrl(app: SsoApp): Promise<string> {
  return (await issuePortalToken(app.slug)).launch_url;
}
