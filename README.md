# ALAZAB AUTH

Central identity portal: React 18, TypeScript, Vite 5, Supabase Auth, PostgreSQL/RLS and Edge Functions. Arabic and English interface.

## Development

Use Node 24 and pnpm 11.25.0 (pinned in package.json). The authoritative lockfile is pnpm-lock.yaml.

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Local UI: http://localhost:3000. Configure public client values with .env.example. Use a dedicated staging Supabase URL and publishable key for tests that contact Supabase. Never place service keys or provider secrets in VITE variables.

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
node --check public/az-auth-sdk.js
deno check --node-modules-dir=manual supabase/functions/api-gateway/index.ts supabase/functions/portal-jwt/index.ts supabase/functions/notify/index.ts
deno test --node-modules-dir=manual supabase/functions/api-gateway/security.test.ts
pnpm exec playwright install chromium
pnpm exec playwright test
```

## Architecture
- src/pages/auth: login, OTP, MFA, OAuth consent and account security.
- src/pages/admin: users, application registry, audit and provider settings.
- supabase/functions: identity APIs, scoped portal tokens, notifications and agents.
- supabase/migrations: incremental changes for the existing database, not a complete database bootstrap.
- docs/auth.alazab.com: Nginx SPA example.
- docs/RELEASE-CHECKLIST.md: required staging, rollout and integration instructions.

## Session model (v2)
Email OTP is a first-factor sign-in, not proof of AAL2. Registered application launches and administrative actions require native verified TOTP/AAL2. The portal issues short-lived app-scoped tokens instead of transferring Supabase access/refresh sessions. The receiving application MUST validate issuer, expected audience, expiry, and revocation via its trusted backend. No cross-app bearer refresh credential is shared.

Existing v1 integrations must be updated before deploying v2. See release checklist. SAML/SCIM are not provided by this repository; use a separately configured IdP for those protocols.

Phase 05: receiving applications must validate the token through the portal verification API on every protected backend request; SDK 2.1 revalidates the browser session every 30 seconds and revokes its app token on sign-out. Central logout uses native Auth session removal; the portal checks live AAL2 session membership and application ID, not just JWT expiry. See docs/PHASE-05-ACCEPTANCE.md.
