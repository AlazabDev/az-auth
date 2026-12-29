import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import { approvedSupportProvider } from '../_shared/support-provider-policy.ts'
import { rateBucket } from '../_shared/rate-limit.ts'

const permittedOrigins = (Deno.env.get('AZAUTH_ALLOWED_ORIGINS') || 'https://auth.alazab.com').split(',').map(v => v.trim()).filter(Boolean)
const key = Deno.env.get('ELEVENLABS_API_KEY')
const agent = Deno.env.get('ELEVENLABS_AGENT_ID')
const branch = Deno.env.get('AZAUTH_AGENT_BRANCH_ID')
const version = Deno.env.get('AZAUTH_AGENT_VERSION_ID')
const url = Deno.env.get('SUPABASE_URL')
const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

Deno.serve(async req => {
  const origin = req.headers.get('origin') ?? ''
  const allowed = permittedOrigins.includes(origin)
  const headers = {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Vary': 'Origin',
    ...(allowed ? {'Access-Control-Allow-Origin': origin} : {}),
    'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers })
  if (!allowed) return json({error: 'origin_not_allowed'}, 403)
  if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers})
  if (req.method !== 'POST') return json({error: 'method_not_allowed'}, 405)
  if (!key || !agent || !/^agent_[a-zA-Z0-9_-]{1,64}$/.test(agent) ||
      !branch || !/^agtbrch_[a-zA-Z0-9_-]{1,64}$/.test(branch) ||
      !version || !/^agtvrsn_[a-zA-Z0-9_-]{1,64}$/.test(version) || !url || !service) {
    return json({error: 'support_unavailable'}, 503)
  }
  // The guest endpoint cannot authorize account operations. Global rate limit
  // bounds spend even if caller-supplied forwarding headers are spoofed.
  try {
    const admin = createClient(url, service, {auth: {persistSession:false, autoRefreshToken:false}})
    const slot = async (bucket: string, limit: number, seconds: number) => {
      const {data,error} = await admin.rpc('az_auth_take_rate_slot', {
        p_bucket: await rateBucket(bucket), p_limit: limit, p_window_seconds: seconds,
      })
      if (error) throw new Error('rate_unavailable')
      return data === true
    }
    const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    if (!await slot('azauth-support:ip:'+ip, 5, 600) || !await slot('azauth-support:global', 100, 3600)) {
      return json({error: 'rate_limited'}, 429)
    }
    // Read the exact immutable version before issuing a signed URL.
    // The provider's auth/retention policy is a separate gate from our quota.
    const configQuery = new URLSearchParams({branch_id: branch, version_id: version})
    const configResponse = await fetch('https://api.elevenlabs.io/v1/convai/agents/'+encodeURIComponent(agent)+'?'+configQuery, {
      headers: {'xi-api-key': key}, signal: AbortSignal.timeout(8000),
    })
    if (!configResponse.ok || !approvedSupportProvider(await configResponse.json())) return json({error: 'support_unavailable'}, 503)
    const query = new URLSearchParams({agent_id: agent, branch_id: branch, version_id: version, include_conversation_id: 'true'})
    const response = await fetch('https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?'+query, {
      headers: {'xi-api-key': key}, signal: AbortSignal.timeout(12000),
    })
    if (!response.ok) return json({error: 'support_unavailable'}, 502)
    const data = await response.json()
    const signed = new URL(data.signed_url)
    if (signed.protocol !== 'wss:' || signed.hostname !== 'api.elevenlabs.io') return json({error: 'support_unavailable'}, 502)
    return json({signed_url: signed.toString()})
  } catch {
    return json({error: 'support_unavailable'}, 503)
  }
})
