# AZ AUTH release gate

This branch changes authentication contracts. Do not deploy it to the live portal until staging acceptance and the receiving apps have been updated.

## Independent portal rollout
- The application uses the direct Supabase client and its normal origin-local session storage. Existing sessions on other origins are not transferable; users sign in again when moving to the canonical portal.
- Before deploying, confirm the Supabase Auth Site URL, exact redirect allowlist, email templates, and OAuth/provider configuration support `https://auth.alazab.com` and the approved staging environment. Verify actual email OTP and password recovery end to end.
- Deploy the updated API gateway and notification functions together with the frontend after approval: trusted OTP/recovery callbacks and security notification destinations now target the canonical portal.
- Remove retired preview origins and project synchronization/deployment connections only after verifying that no other application depends on them. Do not remove shared database resources or users.
- The `dev` workflow executes verification only; it does not deploy. Production rollout requires the maintainer's review and explicit approval.

## Database
The migration history depends on an existing Supabase schema. First export schema-only from an authorized staging/source project; compare definitions, roles, grants, policies and current migration history. Existing tables/functions must exist, including adp_user_roles, app_role, is_admin and log_security_event. Do not use db reset or push migrations against production until reviewed.
Apply the two new migrations in staging: auth_assurance and auth_rate_limits. Verify the AAL2 restrictions, last-owner protection and the distributed rate RPC with dedicated test users. Schedule retention for rate buckets older than 24 hours using the project's approved scheduler (never run cleanup against unrelated tables). Access policy for other legacy tables/RPCs needs an inventory and review.

The live schema inventory was checked read-only: required tables, RLS, role enum and function signatures exist; app_secrets has unique key and read-only admin policy. The v2 gateway handles metadata/set/delete with verified platform-owner authorization and leaves raw secrets server-side. Verify after migration with test keys only.

## Edge functions
Set PORTAL_JWT_SECRET through the platform secret store (minimum 32 bytes), and RESEND_API_KEY/RESEND_FROM if email is required. Enable TOTP in the Supabase Auth dashboard. Deploy api-gateway, portal-jwt and notify after the migrations in staging. External providers' configured states are separate from verified login.
Verify user-session JWTs at the Auth service; AAL from a decoded token is only trusted after getUser(token) succeeds. Test expiry, invalid/absent claims, wrong audience, revocation and database failure. Keep logs free of bearer tokens.

## Integration changes
- SDK v2 must replace v1: it receives #portal_token, validates on initialization with POST /portal-jwt/verify {token,audience}, strips the fragment and stores an app-specific token in sessionStorage. It does not create a Supabase session or export the central refresh token. Wait for AlazabAuth.ready before accessing its session.
- The configured app audience must come from the receiving app's trusted configuration, not a browser-supplied value used as authorization. Backend must verify every protected operation; frontend SDK is not the authorization boundary. Reject expired or revoked tokens. For standalone apps needing OAuth flows, register an OAuth server client and implement Authorization Code + PKCE instead. Portal JWT is a transitional app-scoped bearer credential, not an OAuth authorization code.
- GET /verify?token= and access_token query authentication are no longer supported. Use POST /verify with token and configured audience; use the appropriate public gateway key for gateway access. No raw JWT in URL query.
- Existing app redirect URLs must be HTTPS, without a fragment or token query parameters. Update external consumers (including Outpost) to consume the scoped fragment, not a query parameter or the original Supabase session. Register exact callback destinations.
- For global sign-out use the central portal and explicitly revoke application token records; SDK signOut is local only. Token lifetime is 15 minutes. Existing tokens are not automatically revoked on rollout. Revoke staged/test tokens and coordinate production rotation separately.
- OAuth consent UI gates approval on AAL2; Supabase hosted OAuth server configuration and its actual policy require separate verification; client UI alone cannot enforce provider-side rules.
- Legacy password gateway uses email OTP after the password check; this is not AAL2. Native TOTP verified session is required for application token issuance and administrative operations.

## Acceptance
1. Frozen install, typecheck, lint, test and build succeed; CI check edge functions.
2. Staging users demonstrate enrollment and MFA challenge; AAL1 cannot issue app tokens or administer roles.
3. App verifies the intended audience and deny revoked/expired/missing records, changed roles, disabled apps, database failure.
4. Verify rate limiting and notification delivery using a test recipient. Verify all application callback integrations and staged provider credentials.
5. Review missing baseline and current database RLS before rollout. Do not claim production readiness until these checks pass.
