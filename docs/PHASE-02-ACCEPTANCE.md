# AZ-Auth phase 02 — authentication and identity

Scope: development branch only. No production migration, deployment, account creation,
OTP delivery, provider configuration or ElevenLabs agent mutation is implied by tests.

## Change contract

- OTP sign-in and resend for email/phone require an existing account. New accounts use
  the explicit signup flow. This does not disable application-wide Supabase signup or OAuth
  onboarding; provider policy remains authoritative.
- A phone recorded in profile metadata is not a verified Auth phone. An existing user can
  request a phone change and confirm the native `phone_change` OTP from Security after AAL2.
  Never use metadata as a verified phone or as an authorization role.
- Password + email OTP is not native AAL2. Existing verified MFA is challenged after sign-in.
  Admin and portal handoff require AAL2. Recovery requires the SDK recovery event, then
  signs out sessions after password update. Reloading the recovery page requires reopening
  the recovery link if the in-memory SDK recovery context is lost.
- New scoped registry RPC is required by the updated signed-in frontend. Only verified
  admins receive private registry fields; public metadata remains separate.
- Forward-only migration restates essential assurance guards, restores accurate MFA
  enrollment status, restricts administrative access and protects service-only secrets.
  It does not delete rows or reassign user roles.

## Acceptance before deployment

1. Review schema drift and migrations on a disposable/staging copy of the shared database.
   Check dependencies of the app secrets, auth providers, webhook and security event tables.
2. Confirm at least one authorized administrator has enrolled and tested TOTP before applying
   the migration. Confirm recovery and operational break-glass procedure.
3. Apply the migration on staging before deploying the new frontend; verify the new
   `az_auth_list_apps` function and permissions. Deploy Edge Functions and app together.
4. Use designated test accounts to exercise actual email OTP, SMS, WhatsApp, password,
   password recovery, phone change, TOTP enrollment/challenge, normal-user access, admin
   access and SSO handoff. Verify provider configuration and delivery independently.
5. Inspect Supabase security/performance advisors and logs. No shared production migration
   or provider changes until owner review. Do not use fixture SQL against a linked database.

## Reproducible verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`
- `pnpm exec playwright test` (external services blocked in smoke tests)
- Edge function type checks and Deno security tests in `.github/workflows/verify.yml`
- Disposable PostgreSQL 17 CI: `supabase/tests/phase02-fixture.sql`, phase 02 migration,
  `supabase/tests/phase02-assertions.sql`. Fixtures contain only synthetic identities;
  this is focused role/policy regression testing, not a full production schema replay.
