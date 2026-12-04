import { createClient, type User } from 'npm:@supabase/supabase-js@2.110.8'

const url = Deno.env.get('SUPABASE_URL') ?? ''
const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
const secret = Deno.env.get('ELEVENLABS_WEBHOOK_SECRET') || Deno.env.get('MCP_SECRET_TOKEN') || ''
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(url, service, options)
const auth = createClient(url, anon, options)
const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers })
const names = ['verify_account','send_magic_link','send_auth_otp','recover_account','get_user_identity','check_account_status','diagnose_auth_issue','log_audit_event'] as const
type Tool = typeof names[number]
const generic = 'إذا كانت البيانات مسجلة وكانت خدمة الإرسال متاحة، ستصلك التعليمات عبر القناة المحددة.'
const verificationRequired = 'يرجى إثبات ملكية الحساب عبر بوابة auth.alazab.com قبل عرض بياناته.'
const normalize = (v: unknown) => typeof v === 'string' ? v.trim().toLowerCase() : ''
const isEmail = (v: string) => v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
const isPhone = (v: string) => /^\+[1-9]\d{7,14}$/.test(v)
const samePhone = (a: string, b: string) => a.replace(/^\+/, '') === b.replace(/^\+/, '')
const owns = (user: User, target: string) => isEmail(target) ? !!user.email_confirmed_at && normalize(user.email) === target : isPhone(target) && !!user.phone_confirmed_at && samePhone(user.phone ?? '', target)
async function equal(a: string, b: string) {
  const e = new TextEncoder()
  const [x,y] = await Promise.all([a,b].map(v => crypto.subtle.digest('SHA-256', e.encode(v))))
  const yy = new Uint8Array(y)
  return new Uint8Array(x).reduce((d,v,i) => d | (v ^ yy[i]), 0) === 0
}
async function audit(tool: Tool, status: string, requestId: string, user?: User | null, extra: Record<string, unknown> = {}) {
  const { error } = await admin.from('audit_logs').insert({
    table_name: 'auth.users',
    action: 'agent_' + tool,
    record_id: user?.id ?? null,
    actor_id: user?.id ?? null,
    entity_type: 'elevenlabs_auth_tool',
    new_data: { source: 'elevenlabs-auth-tools', status, request_id: requestId, ...extra },
  })
  if (error) throw new Error('Audit unavailable')
}
async function lookup(target: string): Promise<boolean> {
  // Bounded pagination; never disclose result to unauthenticated callers.
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 })
    if (error) throw new Error('Account lookup unavailable')
    if (data.users.some(u => isEmail(target) ? normalize(u.email) === target : samePhone(u.phone ?? '', target))) return true
    if (data.users.length < 100) return false
  }
  throw new Error('Account lookup limit reached')
}
Deno.serve(async req => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const bearer = req.headers.get('Authorization') ?? ''
  if (!secret || !bearer.startsWith('Bearer ') || !await equal(bearer.slice(7), secret)) return json({ error: 'Unauthorized' }, 401)
  let payload: Record<string, unknown>
  try {
    if (Number(req.headers.get('content-length') ?? 0) > 16384) return json({ error: 'Payload too large' }, 413)
    const raw = await req.text()
    if (raw.length > 16384) return json({ error: 'Payload too large' }, 413)
    payload = JSON.parse(raw)
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error()
  } catch { return json({ error: 'Invalid JSON' }, 400) }
  const tool = (payload.tool_name ?? payload.name ?? payload.action) as Tool
  if (!names.includes(tool)) return json({ error: 'Unknown tool' }, 400)
  const args = (payload.parameters ?? payload.args ?? payload) as Record<string, unknown>
  if (!args || typeof args !== 'object' || Array.isArray(args)) return json({ error: 'Invalid arguments' }, 400)
  const target = normalize(args.identifier ?? args.email ?? args.target)
  const requestId = crypto.randomUUID()
  let user: User | null = null
  try {
    // This header must be injected by a trusted application transport. Never accept model-supplied verification flags.
    const token = req.headers.get('x-user-access-token')
    if (token) {
      const { data, error } = await auth.auth.getUser(token)
      if (!error && data.user && (!target || owns(data.user, target))) user = data.user
    }
    await audit(tool, 'requested', requestId, user)
    let result: Record<string, unknown> = {}
    let status = 'success'
    let extra: Record<string, unknown> = {}
    switch (tool) {
      case 'verify_account': {
        if (!isEmail(target) && !isPhone(target)) { status = 'invalid'; result = { message: 'أدخل بريدًا أو هاتفًا بالصيغة الدولية.' }; break }
        const exists = await lookup(target)
        extra = { lookup_completed: true, match: exists }
        result = { verified: !!user, message: user ? 'تم التحقق من الهوية.' : verificationRequired }
        break
      }
      case 'send_magic_link':
      case 'send_auth_otp':
      case 'recover_account': {
        const channel = tool === 'send_auth_otp' ? args.channel : 'email'
        if ((channel === 'email' && !isEmail(target)) || (channel === 'whatsapp' && !isPhone(target)) || !['email','whatsapp'].includes(String(channel))) {
          status = 'invalid'; result = { message: 'بيانات الإرسال غير صالحة.' }; break
        }
        // Supabase Auth enforces its configured delivery rate limits. Never use admin.generateLink.
        let error
        if (tool === 'recover_account') ({ error } = await auth.auth.resetPasswordForEmail(target, { redirectTo: 'https://auth.alazab.com/auth/reset-password' }))
        else if (channel === 'whatsapp') ({ error } = await auth.auth.signInWithOtp({ phone: target, options: { channel: 'whatsapp', shouldCreateUser: false } }))
        else ({ error } = await auth.auth.signInWithOtp({ email: target, options: { shouldCreateUser: false, emailRedirectTo: 'https://auth.alazab.com/auth/success' } }))
        status = error ? 'delivery_failed' : 'delivery_requested'
        extra = { channel }
        result = { message: generic }
        break
      }
      case 'get_user_identity':
        if (!user) { status = 'verification_required'; result = { message: verificationRequired }; break }
        // User ID is recorded internally in the audit row, not sent to the model.
        result = { verified: true, message: 'تم تحديد هوية الحساب داخليًا.', reference: requestId }
        break
      case 'check_account_status': {
        if (!user) { status = 'verification_required'; result = { message: verificationRequired }; break }
        const { data, error } = await admin.auth.admin.getUserById(user.id)
        if (error || !data.user) throw new Error('Account status unavailable')
        const account = data.user
        const banned = account.banned_until ? Date.parse(account.banned_until) > Date.now() : false
        result = { verified: true, status: banned ? 'banned' : 'active', email_confirmed: !!account.email_confirmed_at, phone_confirmed: !!account.phone_confirmed_at, mfa_enrolled: !!account.factors?.some(f => f.status === 'verified'), last_sign_in_at: account.last_sign_in_at ?? null }
        break
      }
      case 'diagnose_auth_issue': {
        const guidance: Record<string,string> = { invalid_credentials: 'استخدم صفحة استعادة كلمة المرور أو رمز التحقق.', unconfirmed: 'أكمل التحقق عبر قناتك المسجلة.', provider_disabled: 'استخدم مزود دخول آخر متاح.', mfa: 'أكمل التحقق متعدد العوامل أو تواصل مع الدعم.', expired_otp: 'اطلب رمزًا جديدًا من بوابة الدخول.' }
        const issue = String(args.issue_type ?? '')
        result = { recommendation: guidance[issue] ?? 'استخدم بوابة الدخول أو تواصل مع الدعم.' }
        if (user) {
          const { count, error } = await admin.from('audit_logs').select('id', { count: 'exact', head: true }).eq('actor_id', user.id).gte('created_at', new Date(Date.now() - 86400000).toISOString())
          if (error) throw new Error('Diagnostic unavailable')
          result.recent_events_count = count ?? 0
        }
        break
      }
      case 'log_audit_event':
        // No arbitrary notes or credentials in audit records.
        result = { recorded: true, reference: requestId }; break
    }
    await audit(tool, status, requestId, user, extra)
    return json(result)
  } catch {
    try { await audit(tool, 'failed', requestId, user) } catch { /* fail closed */ }
    return json({ error: 'تعذر إكمال الطلب' }, 503)
  }
})
