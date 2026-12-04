import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!

const AGENT_ID_RE = /^agent_[a-zA-Z0-9_-]{1,64}$/

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') return new Response(null, { status: 405, headers: { ...corsHeaders, Allow: 'POST, OPTIONS' } })
  const ELEVENLABS_API_KEY = Deno.env.get('ELEVENLABS_API_KEY')
  const configuredAgentId = Deno.env.get('ELEVENLABS_AGENT_ID')
  if (!ELEVENLABS_API_KEY || !configuredAgentId || !AGENT_ID_RE.test(configuredAgentId)) {
    console.error('ElevenLabs server configuration missing or invalid')
    return new Response(JSON.stringify({ error: 'Service unavailable' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  // Require authenticated caller
  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: userData, error: userError } = await supabase.auth.getUser(
    authHeader.replace('Bearer ', ''),
  )
  if (userError || !userData?.user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const { agentId } = await req.json().catch(() => ({}))

    const rawId = configuredAgentId
    if (agentId !== undefined && agentId !== configuredAgentId) {
      return new Response(JSON.stringify({ error: 'invalid agentId' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const response = await fetch(
      `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(rawId)}`,
      { headers: { 'xi-api-key': ELEVENLABS_API_KEY } },
    )

    if (!response.ok) {
      console.error(`ElevenLabs API error [${response.status}]`)
      return new Response(JSON.stringify({ error: 'ElevenLabs service error' }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { signed_url } = await response.json()
    if (typeof signed_url !== 'string' || !signed_url.startsWith('wss://')) {
      return new Response(JSON.stringify({ error: 'Invalid ElevenLabs response' }), { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    return new Response(JSON.stringify({ signed_url }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.error('ElevenLabs token error:', error)
    return new Response(JSON.stringify({ error: 'An internal error occurred' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
