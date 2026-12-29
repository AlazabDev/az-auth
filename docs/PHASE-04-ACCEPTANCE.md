# Phase 04 — ElevenLabs / API / MCP integration (dev only)

## Contract and compatibility
- The guest assistant uses only the phase-03 client tool `open_auth_form`; the browser and native Auth own all identifiers, OTP, MFA, and sessions.
- AZ-Auth MCP and legacy auth-tool webhook share one strict guidance contract, no user token, account lookup, delivery, account mutation or arbitrary audit write. Old account operations deliberately return a secure-form-required error; MCP advertises only `auth_support`, with a closed reason enum. Webhook accepts `{tool_name:"auth_support",parameters:{reason:"expired_otp"}}`; `diagnose_auth_issue` alias accepts the same new reason schema. Legacy callers MUST migrate; do not deploy while a production agent still relies on those operations.
- Distinct dedicated bearer secrets (`MCP_SECRET_TOKEN` and `ELEVENLABS_WEBHOOK_SECRET`), no cross-secret fallback, bounded streaming JSON body, no cache, fail-closed global quotas using existing rate RPC (120/min per service), no request or account data logged by these handlers.
- Broker checks exact pinned provider config before signing: provider signed auth enabled, no recording, zero-day retention, no file input, duration <= 300s. Provider access must include agent config read and signed URL generation. A failed check returns 503; native form remains independent. This protects broker issuance, not existing direct access to the live provider.
- MCP transport is stateless POST JSON-RPC (2025-03-26), initialize, ping, tools/list, tools/call and initialized notification; no server-initiated streams. Validate with actual MCP client in staging before promotion.

## Hosted inventory (read-only, 2026-12-29)
Entry-point text compared exactly with phase-03 dev base, not deployed-bundle hashes:

| Function | Hosted version | Entry point equals base |
|---|---:|---|
| az-auth-mcp | 44 | yes |
| elevenlabs-auth-tools | 11 | yes |
| elevenlabs-token | 80 | no |
| elevenlabs-tts | 60 | yes |
| api-gateway | 41 | no |
| azauth-support-token | not present in inventory | n/a |

Legacy voice/TTS and gateway consumers may include other applications on the shared project; no deployments, secret changes or historical data modifications. Reconcile their ownership and source before any release; do not overwrite from this repo blindly. The two AZ-Auth-specific handlers also require a coordinated migration of old clients.

## ElevenLabs dev
- Agent branch `agtbrch_1001mb0mbc0xe2q8ge4fhf6nscce`; latest tested version `agtvrsn_8301mb0pq097f5e9s9740xb933vk`, not promoted.
- Verified 300-second maximum, attachments disabled, client tool call event added.
- Two new attached LLM tests, one passed (off-topic refusal), one rated failed because the prompt-injection guardrail blocked the reply (not a successful conversational refusal). No real accounts or live OTP used. Suite: `suite_0601mb0pq15mfvqr3jazgzrvcf17`.
- Auth and privacy update calls returned unchanged values on readback (auth disabled, recording enabled, 90-day retention). Do not use current version for broker issuance; configure and read back signed auth and minimal retention on an isolated dev version, then pin that version. Do not change main or historical records.
- This is a release gate, not evidence of provider policy change. No production traffic changes.

## Staging / rollback
1. Apply and verify the existing rate-limit migration on an isolated staging database; confirm service-role-only grants, quota reset/concurrency, and distinct service credentials. Do not apply to the shared production database from dev.
2. Configure approved agent version and exact staging origins; verify provider policy from the API and direct unsigned access rejection. Test text/voice, delivery via designated native Auth accounts, MFA, MCP actual client, and failed/expired credentials or quota. Confirm no model account data.
3. Deploy only after consumers have switched; keep native auth independent of support. Roll back by disabling AI session issuance and restoring the prior reviewed staging deployment if necessary; do not re-enable retired privileged paths on production. GitHub main and agent main are owner-controlled.
4. CI runs frontend and edge checks including the contract tests. No claim of actual delivery, provider privacy compliance, or production readiness until staging and final acceptance succeed.

Provider reference: https://elevenlabs.io/docs/api-reference/agents/get and https://elevenlabs.io/docs/api-reference/conversations/get-signed-url .
