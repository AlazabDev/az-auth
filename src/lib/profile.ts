import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";

export type Profile = Database["public"]["Tables"]["adp_profiles"]["Row"];
export type ProfilePreferences = { language: "ar" | "en"; theme: "light" | "dark" };
type ProfilePatch = Pick<Database["public"]["Tables"]["adp_profiles"]["Update"], "full_name" | "address" | "avatar_url" | "preferences">;
const object = (v: Json | undefined): Record<string, Json | undefined> => v && typeof v === "object" && !Array.isArray(v) ? v : {};
export function extractPreferences(value: Json | undefined): Partial<ProfilePreferences> {
  const p = object(object(value).az_auth);
  return { ...(p.language === "ar" || p.language === "en" ? { language: p.language } : {}), ...(p.theme === "light" || p.theme === "dark" ? { theme: p.theme } : {}) };
}
export function mergePreferences(value: Json | undefined, preferences: ProfilePreferences): Json {
  return { ...object(value), az_auth: { ...object(object(value).az_auth), ...preferences } };
}
export function cleanProfile(name: string, address: string) {
  if (!name.trim() || name.trim().length > 120 || address.trim().length > 500) throw new Error("invalid_profile");
  return { full_name: name.trim(), address: address.trim() || null };
}
export async function currentUser(expectedId?: string) {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || (expectedId && data.user.id !== expectedId)) throw new Error("session_unavailable");
  return data.user;
}
export async function readProfile(id: string): Promise<Profile | null> {
  const { data, error } = await supabase.from("adp_profiles").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}
async function writeProfile(id: string, patch: ProfilePatch, existing: Profile | null) {
  await currentUser(id);
  const updated_at = new Date().toISOString();
  const result = existing
    ? await supabase.from("adp_profiles").update({ ...patch, updated_at }).eq("id", id).eq("updated_at", existing.updated_at).select().single()
    : await supabase.from("adp_profiles").insert({ ...patch, id, updated_at }).select().single();
  if (result.error || !result.data || result.data.id !== id) throw new Error("profile_save_failed");
  return result.data;
}
export async function saveDetails(id: string, name: string, address: string) {
  await currentUser(id);
  return writeProfile(id, cleanProfile(name, address), await readProfile(id));
}
export async function savePreferences(id: string, value: ProfilePreferences) {
  await currentUser(id);
  const previous = await readProfile(id);
  return writeProfile(id, { preferences: mergePreferences(previous?.preferences, value) }, previous);
}
const AVATAR_BUCKET = "profile-avatars";
export const AVATAR_MAX = 2 * 1024 * 1024;
export function isAvatarType(bytes: Uint8Array, mime: string) {
  return mime === "image/png" ? [137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b)
    : mime === "image/jpeg" ? bytes[0]===255 && bytes[1]===216 && bytes[2]===255
    : mime === "image/webp" ? String.fromCharCode(...bytes.slice(0,4))==="RIFF" && String.fromCharCode(...bytes.slice(8,12))==="WEBP" : false;
}
export function safeAvatarUrl(value: string | null | undefined, base: string = import.meta.env.VITE_SUPABASE_URL) {
  if (!value) return null;
  try { const url = new URL(value); return url.protocol==="https:" && url.origin===new URL(base).origin && url.pathname.startsWith("/storage/v1/object/public/profile-avatars/") ? url.href : null; } catch { return null; }
}
export async function uploadAvatar(id: string, file: File) {
  await currentUser(id);
  if (file.size > AVATAR_MAX || !isAvatarType(new Uint8Array(await file.slice(0,12).arrayBuffer()), file.type)) throw new Error("invalid_avatar");
  const previous = await readProfile(id);
  const path = id + "/az-auth-avatar";
  const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, file, { upsert: true, contentType: file.type, cacheControl: "60" });
  if (error) throw error;
  const { data } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
  return writeProfile(id, { avatar_url: data.publicUrl + "?v=" + Date.now() }, previous);
}
export async function removeAvatar(id: string) {
  await currentUser(id);
  const previous = await readProfile(id);
  if (!previous) throw new Error("profile_missing");
  const updated = await writeProfile(id, { avatar_url: null }, previous);
  // Only remove the object owned by this profile feature; existing external photos are not deleted.
  const { error } = await supabase.storage.from(AVATAR_BUCKET).remove([id + "/az-auth-avatar"]);
  return { updated, storageRemoved: !error };
}
