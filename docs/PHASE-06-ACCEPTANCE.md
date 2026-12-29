# Phase 06 — UX, administration and operations

Scope: dev only, no production deployment, no database migration, no provider
configuration changes or manufactured health results.

## Implemented
- Login: Arabic/English switch, localized SSO destination, accessible provider
  and password controls, mutually disabled sign-in methods while a request is
  running; sanitized error messages with rate-limit and connectivity guidance.
- Verification and email confirmation: a visible 60-second resend cooldown,
  clean interval teardown, numeric six-digit code and accessible status. The
  delay is a UX aid, not a server-side security control. Supabase remains the
  issuer and verifier; code entry is never transferred to the AI.
- Admin layout: bilingual navigation, mobile sign-out/dashboard links and
  explicit failed authorization state. Existing role and MFA checks remain.
- Overview: real, bounded Supabase counts; query errors do not appear as zero.
- Audit: most recent 200 events, local search/status filter, explicit
  unavailable/empty distinction and bilingual view.
- Operations (/admin/operations): manual or opt-in 60-second polling while
  the page is visible; bounded liveness checks for Auth settings, API Gateway
  and Portal JWT, elapsed time, and pinned ElevenLabs policy status. No
  external alerts or background scheduler; never claims actual OTP delivery,
  OAuth login, voice success, or production readiness.
- API gateway GET /v1/admin/operations: valid user, platform owner/admin role,
  AAL2 and active phase-05 session RPC are prerequisites; pinned agent policy
  is fetched using server-only credentials and returns only a coarse state.
  Existing distributed rate-limit counters bound provider checks; no provider configuration changes, conversations, or OTP actions.

## Acceptance
Run `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build` and
`node --test supabase/functions/_shared/support-contract.test.mjs`.
CI must exercise Edge checks, migration/contracts and browser tests.

Before deployment, apply previous migrations to an isolated staging database
and deploy the candidate functions there. Verify unauthorized, AAL1,
revoked-session and AAL2 admin cases of the diagnostics endpoint; verify real
liveness and policy response. Exercise OTP/OAuth, delivery, voice, mobile and
accessibility with dedicated staging accounts. The browser smoke test is
offline and does not send codes. Previous security findings and provider
acceptance remain release gates. Other legacy admin subpages are not fully
translated by this phase.
