// AZ-Auth v3: agents can only provide generic guidance. All identity
// verification, delivery and state changes belong to native Auth UI.
export const guidance = {
  invalid_credentials: 'Use the secure sign-in or recovery form.',
  unconfirmed: 'Complete verification in the secure form.',
  provider_disabled: 'Choose another available sign-in method.',
  mfa: 'Complete MFA in the secure interface; contact authorized support if needed.',
  expired_otp: 'Request a fresh code in the secure form.',
  other: 'Use the secure sign-in form or contact authorized support.',
} as const;
export const supportTool = {
  name: 'auth_support',
  description: 'Generic authentication guidance only. No account identifiers, credentials, codes or account operations.',
  inputSchema: {type:'object',properties:{reason:{type:'string',enum:Object.keys(guidance)}},required:['reason'],additionalProperties:false},
};
const retired = new Set(['verify_account','check_account','send_magic_link','send_auth_otp','recover_account','get_user_identity','get_account_status','check_account_status','log_audit_event','audit_event']);
const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const headers = {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'};
const json = (body:unknown,status=200) => new Response(JSON.stringify(body),{status,headers});
async function equal(a:string,b:string) {
  const enc=new TextEncoder();
  const [x,y]=await Promise.all([a,b].map(v=>crypto.subtle.digest('SHA-256',enc.encode(v))));
  const yy=new Uint8Array(y);
  return new Uint8Array(x).reduce((d,v,i)=>d|(v^yy[i]),0)===0;
}
async function body(req:Request):Promise<unknown> {
  const reader=req.body?.getReader();
  if (!reader) throw new Error('invalid');
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let total=0, raw='';
  try {
    while (true) {
      const {done,value}=await reader.read();
      if(done) break;
      total+=value.byteLength;
      if(total>8192) { await reader.cancel(); throw new Error('large'); }
      raw+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(raw+decoder.decode());
  } finally {reader.releaseLock();}
}
export function supportHandler(kind:'mcp'|'webhook',secret:string|undefined,takeSlot:()=>Promise<boolean>) {
  return async (req:Request):Promise<Response> => {
    if(req.method!=='POST') return new Response(null,{status:405,headers:{...headers,Allow:'POST'}});
    const bearer=req.headers.get('authorization')??'';
    if(!secret || !bearer.startsWith('Bearer ') || !await equal(bearer.slice(7),secret)) return json({error:'unauthorized'},401);
    if(req.headers.has('x-user-access-token')) return json({error:'user_token_not_accepted'},400);
    if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return json({error:'unsupported_media_type'},415);
    let data:unknown;
    try { data=await body(req); } catch(e) { return json({error:'invalid_body'},e instanceof Error && e.message==='large'?413:400); }
    if(!obj(data)) return json({error:'invalid_body'},400);
    try { if(!await takeSlot()) return json({error:'rate_limited'},429); } catch {return json({error:'unavailable'},503);}
    const rpc=kind==='mcp' && data.jsonrpc==='2.0';
    const id=data.id;
    const validId=typeof id==='string'||typeof id==='number';
    const rpcError=(code:number,message:string)=>json({jsonrpc:'2.0',id:validId?id:null,error:{code,message}});
    const rpcResult=(result:unknown)=>json({jsonrpc:'2.0',id,result});
    if(kind==='mcp' && !rpc) return json({error:'jsonrpc_required'},400);
    if(rpc) {
      if(data.method==='notifications/initialized' && id===undefined) return new Response(null,{status:202,headers});
      if(!validId || typeof data.method!=='string') return rpcError(-32600,'Invalid request');
      if(data.method==='initialize') return rpcResult({protocolVersion:'2025-03-26',capabilities:{tools:{}},serverInfo:{name:'az-auth-mcp',version:'3.0.0'}});
      if(data.method==='ping') return rpcResult({});
      if(data.method==='tools/list') return rpcResult({tools:[supportTool]});
      if(data.method!=='tools/call') return rpcError(-32601,'Method not found');
    }
    const params=rpc?data.params:data;
    if(!obj(params)) return rpc?rpcError(-32602,'Invalid parameters'):json({error:'invalid_parameters'},400);
    const name=rpc?params.name:params.tool_name;
    if(typeof name==='string' && retired.has(name)) return rpc?rpcError(-32602,'Account operations require the secure form'):json({error:'secure_form_required'},410);
    if(name!=='auth_support' && !(kind==='webhook' && name==='diagnose_auth_issue')) return rpc?rpcError(-32602,'Unknown tool'):json({error:'unknown_tool'},400);
    const args=rpc?params.arguments:params.parameters;
    if(!obj(args)||Object.keys(args).length!==1||typeof args.reason!=='string'||!Object.hasOwn(guidance,args.reason)) return rpc?rpcError(-32602,'Invalid arguments'):json({error:'invalid_arguments'},400);
    const result={message:guidance[args.reason as keyof typeof guidance],next_step:'secure_form'};
    return rpc?rpcResult({content:[{type:'text',text:JSON.stringify(result)}],isError:false}):json(result);
  };
}
