import { createClient } from 'npm:@supabase/supabase-js@2.110.8'

const url = Deno.env.get('SUPABASE_URL')!
const anon = Deno.env.get('SUPABASE_ANON_KEY')!
const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const secret = Deno.env.get('ELEVENLABS_WEBHOOK_SECRET')
const mcpSecret = Deno.env.get('MCP_SECRET_TOKEN')
const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } })
const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } })
const names = ['check_account','send_magic_link','send_auth_otp','recover_account','get_user_identity','get_account_status','auth_support','audit_event'] as const
const definitions = names.map(name => ({
  name,
  description: ({
    check_account: 'Verify the current authenticated account without disclosing existence to unverified callers.',
    send_magic_link: 'Request a login email for an existing account. Never returns the link.',
    send_auth_otp: 'Request an email or WhatsApp OTP. Never returns the code.',
    recover_account: 'Request a password reset email. Does not automatically remove administrative bans.',
    get_user_identity: 'Resolve the verified user internally without returning their identifier to the agent.',
    get_account_status: 'Inspect the verified current account only.',
    auth_support: 'Provide safe guidance for a login failure.',
    audit_event: 'Record a support event without storing credentials.'
  })[name],
  inputSchema: {type:'object', properties: name === 'send_auth_otp' ? {target:{type:'string'},channel:{type:'string',enum:['email','whatsapp']}} : ['send_magic_link','recover_account'].includes(name) ? {target:{type:'string'}} : name === 'auth_support' ? {reason:{type:'string',enum:['invalid_credentials','unconfirmed','provider_disabled','mfa','other']}} : {}, additionalProperties:false}
}))
const headers = {'Content-Type':'application/json','Cache-Control':'no-store'}
const json = (body:unknown,status=200) => new Response(JSON.stringify(body),{status,headers})
async function equal(a:string,b:string) {
  const enc=new TextEncoder()
  const [x,y]=await Promise.all([a,b].map(v=>crypto.subtle.digest('SHA-256',enc.encode(v))))
  return new Uint8Array(x).reduce((d,v,i)=>d|(v^new Uint8Array(y)[i]),0)===0
}
const email = (v:unknown) => typeof v==='string' && v.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
const phone = (v:unknown) => typeof v==='string' && /^\+[1-9]\d{7,14}$/.test(v)
async function audit(name:string,status:string,actor?:string) {
  const {error}=await admin.from('adp_security_events').insert({category:'authentication',event_type:'agent_'+name,status,actor_id:actor||null,detail:{source:'az-auth-mcp'}})
  if(error) throw new Error('Audit unavailable')
}
Deno.serve(async req=>{
  if(req.method!=='POST') return json({error:'Method not allowed'},405)
  const bearer=req.headers.get('authorization')?.replace(/^Bearer /i,'')||''
  const webhook=req.headers.get('x-webhook-secret')||''
  const allowed=(!!secret && !!webhook && await equal(webhook,secret)) || (!!mcpSecret && !!bearer && await equal(bearer,mcpSecret))
  if(!allowed) return json({error:'Unauthorized'},401)
  if(Number(req.headers.get('content-length')||0)>16384) return json({error:'Payload too large'},413)
  let body
  try {const raw=await req.text();if(raw.length>16384)return json({error:'Payload too large'},413);body=JSON.parse(raw)}catch{return json({error:'Invalid JSON'},400)}
  if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Invalid request'},400)
  const rpc=body.jsonrpc==='2.0'
  if(rpc&&body.method==='initialize')return json({jsonrpc:'2.0',id:body.id,result:{protocolVersion:'2025-03-26',capabilities:{tools:{}},serverInfo:{name:'az-auth-mcp',version:'2.0.0'}}})
  if(rpc&&body.method==='notifications/initialized')return new Response(null,{status:202})
  if(rpc&&body.method==='tools/list')return json({jsonrpc:'2.0',id:body.id,result:{tools:definitions}})
  const name=rpc?body.params?.name:body.tool
  const args=rpc?body.params?.arguments||{}:body.arguments||{}
  if(!names.includes(name))return json({error:'Unknown tool'},400)
  if(!args||typeof args!=='object'||Array.isArray(args))return json({error:'Invalid arguments'},400)
  // User token is supplied only by trusted transport, never by model arguments.
  const userToken=req.headers.get('x-user-access-token')
  const verified=userToken?(await auth.auth.getUser(userToken)).data.user:null
  const actor=verified?.id
  let result:Record<string,unknown>={}
  let status='success'
  try {
    await audit(name,'requested',actor)
    switch(name){
      case 'check_account':
        result={verified:!!verified,message:verified?'Identity verified.':'Continue verification in the secure login interface.'};break
      case 'get_user_identity':
        result={verified:!!verified,message:verified?'Identity resolved internally.':'Verification required.'};break
      case 'get_account_status':
        result=verified?{verified:true,email_confirmed:!!verified.email_confirmed_at,phone_confirmed:!!verified.phone_confirmed_at,last_sign_in_at:verified.last_sign_in_at||null,mfa_enrolled:!!verified.factors?.some(f=>f.status==='verified')}:{verified:false,message:'Verification required.'};break
      case 'send_magic_link':
      case 'recover_account':
      case 'send_auth_otp': {
        const target=args.target
        // Require ownership before agent-initiated delivery; unauthenticated users use the public Auth UI.
        if(!verified || (target!==verified.email && target!==verified.phone)){
          result={message:'Continue in the secure login or recovery interface.'};status='verification_required';break
        }
        let error
        if(name==='recover_account'&&email(target))({error}=await auth.auth.resetPasswordForEmail(target,{redirectTo:'https://auth.alazab.com/auth/reset-password'}))
        else if(name==='send_magic_link'&&email(target))({error}=await auth.auth.signInWithOtp({email:target,options:{shouldCreateUser:false,emailRedirectTo:'https://auth.alazab.com/auth/success'}}))
        else if(name==='send_auth_otp'&&args.channel==='email'&&email(target))({error}=await auth.auth.signInWithOtp({email:target,options:{shouldCreateUser:false}}))
        else if(name==='send_auth_otp'&&args.channel==='whatsapp'&&phone(target))({error}=await auth.auth.signInWithOtp({phone:target,options:{channel:'whatsapp',shouldCreateUser:false}}))
        else {result={message:'Invalid delivery channel.'};status='invalid';break}
        status=error?'delivery_failed':'success'
        result={message:'If delivery is available, check your registered channel.'}
        break
      }
      case 'auth_support':
        result={message:({invalid_credentials:'Use the secure password reset or OTP page.',unconfirmed:'Complete verification using your registered channel.',provider_disabled:'Select another enabled login provider.',mfa:'Complete MFA or contact authorized support.',other:'Contact authorized support.'} as Record<string,string>)[String(args.reason)]||'Contact authorized support.'};break
      case 'audit_event':result={recorded:true};break
    }
    await audit(name,status,actor)
    return json(rpc?{jsonrpc:'2.0',id:body.id,result:{content:[{type:'text',text:JSON.stringify(result)}],isError:false}}:result)
  }catch{
    return json({error:'Request could not be completed'},503)
  }
})
