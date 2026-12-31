import { deepStrictEqual as assertEquals } from "node:assert/strict";
import {
  approvedCrossAccountEmailTemplate,
  auditActorEmail,
  authRedirectFor,
  TRUSTED_AUTH_REDIRECTS,
} from "../_shared/auth-security.ts";

Deno.test("auth redirects always use the trusted portal callbacks", () => {
  assertEquals(TRUSTED_AUTH_REDIRECTS.otp, "https://auth.alazab.com/auth/success");
  assertEquals(TRUSTED_AUTH_REDIRECTS.passwordReset, "https://auth.alazab.com/auth/reset-password");
  assertEquals(
    authRedirectFor("otp", "https://attacker.example/collect"),
    TRUSTED_AUTH_REDIRECTS.otp,
  );
  assertEquals(
    authRedirectFor("passwordReset", "//attacker.example/collect"),
    TRUSTED_AUTH_REDIRECTS.passwordReset,
  );
});

Deno.test("cross-account email rejects unapproved templates", () => {
  assertEquals(approvedCrossAccountEmailTemplate("custom"), null);
  assertEquals(approvedCrossAccountEmailTemplate(undefined), null);
});

Deno.test("approved cross-account email uses fixed reviewed content", () => {
  assertEquals(approvedCrossAccountEmailTemplate("role_changed"), {
    title: "تحديث في صلاحيات حسابك",
    body: "تم تحديث صلاحيات حسابك في بوابة المصادقة المركزية لشركة العزب.",
    link: "https://auth.alazab.com/dashboard",
  });
});

Deno.test("security audit identity never stores an email address", () => {
  assertEquals(auditActorEmail("person@example.com"), null);
  assertEquals(auditActorEmail(null), null);
});
import { readJsonObject } from "../_shared/request-json.ts";
Deno.test("request parser rejects scalar and oversized JSON", async () => {
  const req = (body: string) => new Request("https://example.invalid", {method:"POST",body});
  assertEquals(await readJsonObject(req('{"a":1}')), {a:1});
  assertEquals(await readJsonObject(req("null")), null);
  assertEquals(await readJsonObject(req("[]")), null);
  let rejected=false;
  try { await readJsonObject(req('{"a":"oversized"}'),8); } catch(e) { rejected=e instanceof RangeError; }
  assertEquals(rejected,true);
});
