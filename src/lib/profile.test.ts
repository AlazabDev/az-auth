import { describe, expect, it } from "vitest";
import { cleanProfile, extractPreferences, mergePreferences, isAvatarType, safeAvatarUrl } from "./profile";

describe("account profile data",()=>{
 it("allows only editable personal fields and trims values",()=>{
   expect(cleanProfile("  Mohamed  "," Cairo ")).toEqual({full_name:"Mohamed",address:"Cairo"});
   expect(()=>cleanProfile(" ","Cairo")).toThrow();
   expect(()=>cleanProfile("a".repeat(121),"")).toThrow();
 });
 it("preserves preferences owned by other applications",()=>{
   const original={other_app:{enabled:true},az_auth:{other_key:"keep",theme:"light"}};
   const result=mergePreferences(original,{language:"ar",theme:"dark"});
   expect(result).toEqual({other_app:{enabled:true},az_auth:{other_key:"keep",language:"ar",theme:"dark"}});
   expect(extractPreferences(result)).toEqual({language:"ar",theme:"dark"});
   expect(extractPreferences({az_auth:{language:"xx",theme:"invalid"}})).toEqual({});
 });
 it("accepts expected image signatures only",()=>{
   expect(isAvatarType(new Uint8Array([255,216,255]),"image/jpeg")).toBe(true);
   expect(isAvatarType(new Uint8Array([255,216,255]),"image/svg+xml")).toBe(false);
   expect(isAvatarType(new Uint8Array([0,1,2]),"image/png")).toBe(false);
 });
 it("blocks remote tracking and non-storage avatar links",()=>{
   const base="https://project.supabase.co";
   expect(safeAvatarUrl(base+"/storage/v1/object/public/profile-avatars/id/avatar",base)).toContain("profile-avatars");
   expect(safeAvatarUrl("https://other.example/profile.png",base)).toBeNull();
   expect(safeAvatarUrl(base+"/auth/v1/user",base)).toBeNull();
 });
});
