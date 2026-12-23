import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  approvedCrossAccountEmailTemplate,
  auditActorEmail,
  authRedirectFor,
  TRUSTED_AUTH_REDIRECTS,
} from "../_shared/auth-security.ts";

Deno.test("auth redirects always use the trusted portal callbacks", () => {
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
    link: "https://az-auth.lovable.app/dashboard",
  });
});

Deno.test("security audit identity never stores an email address", () => {
  assertEquals(auditActorEmail("person@example.com"), null);
  assertEquals(auditActorEmail(null), null);
});