# AZ-Auth phase 03: dedicated guest authentication support

GitHub development branch. ElevenLabs AzAuth dev branch only, no traffic promotion.
Agent: `agent_5301m8znv9n5f3cbc1w1gfrqxzzf`.
Branch: `agtbrch_1001mb0mbc0xe2q8ge4fhf6nscce`.
Version: `agtvrsn_5801mb0md719ejks96sxkwrms019`.

## Contract

- The floating panel is limited to authentication routes. It works for guests; text/voice is optional. The old general-chat component is not mounted by the panel.
- `open_auth_form` is a no-argument ElevenLabs client tool that only opens the secure form. Email, phone and OTP are submitted to native Supabase Auth and are never passed from that form to ElevenLabs. Native Auth handles eligibility, delivery limits and verification. No account creation on OTP requests; neutral feedback does not establish delivery or account existence. SMS and WhatsApp OTP verify as native phone OTP.
- The code form can be used without contacting ElevenLabs. Successful native verification establishes a normal session, not AAL2. Continue explicitly through existing success/MFA flow. No account-role changes. Existing password reset and MFA routes remain unchanged.
- Guest broker `azauth-support-token` requires an exact allowed origin, server-configured agent/branch/version, global and per-network quotas using existing rate-slot RPC; one-use signed URL, no bearer/session forwarded to ElevenLabs, no user-data tools. No body-controlled agent selection. Origin checks aren't caller identity; global quota bounds broker usage, not direct provider traffic.
- Agent branch removes account webhooks, internal MCP and knowledge attachments; only the client form-opening tool is attached to relevant workflow nodes. Production agent remains unchanged.
- No account verification, credentials, direct SQL, or auth tokens are sent to the model. Free-form speech/text can still contain volunteered information; do not share private data. Review provider privacy/retention and direct-access policy before live rollout.

## Staging setup and acceptance

Set server secrets (never frontend): existing `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID` = agent above, `AZAUTH_AGENT_BRANCH_ID` = branch above, `AZAUTH_AGENT_VERSION_ID` = version above, `AZAUTH_ALLOWED_ORIGINS` = exact staging/production portal origins separated by commas. Default origin is https://auth.alazab.com. Existing rate RPC must be applied and verified. Read-only inspection of the linked database on 2026-12-29 found the rate RPC absent; the existing 20261220013100_auth_rate_limits.sql migration is therefore a staging prerequisite. The broker deliberately fails closed until it exists. Deploy the new function and dev frontend in staging only. Confirm browser origin is allowed by ElevenLabs. Review agent authentication settings and retention before promotion; no agent main changes or Supabase production deployment in this phase.

Acceptance: test text/voice guest session, client tool opens panel, native existing-user email/SMS/WhatsApp and invalid OTP, no account enumeration, MFA-protected handoff, rate limiting, closing the panel stops agent, verify user remains on login until choosing continue. Use designated test accounts and actual provider settings. Automated tests use mocks only; no real code delivery or conversation calls.
