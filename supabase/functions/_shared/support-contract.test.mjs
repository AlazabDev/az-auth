import {test} from 'node:test';
import assert from 'node:assert/strict';
import {supportHandler} from './support-contract.ts';
const key='test-only-key';
const request=(body,opts={})=>new Request('https://example.test/',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json',...opts.headers},body:JSON.stringify(body),...Object.fromEntries(Object.entries(opts).filter(([k])=>k!=='headers'))});
const mcp=(method,params={},id=1)=>({jsonrpc:'2.0',id,method,params});
const handler=(kind='mcp',slot=async()=>true)=>supportHandler(kind,key,slot);
test('MCP discovery lists only generic guidance with strict schema',async()=>{
 const r=await handler()(request(mcp('tools/list'))); const j=await r.json();
 assert.equal(r.status,200); assert.equal(j.result.tools.length,1); assert.equal(j.result.tools[0].name,'auth_support'); assert.equal(j.result.tools[0].inputSchema.additionalProperties,false);
});
test('MCP initialize and ping preserve identifiers',async()=>{
 const h=handler();assert.equal((await (await h(request(mcp('initialize',{},'abc')))).json()).id,'abc');
 assert.deepEqual((await (await h(request(mcp('ping')))).json()).result,{});
});
test('MCP and webhook produce identical guidance',async()=>{
 const args={reason:'expired_otp'};
 const a=await (await handler()(request(mcp('tools/call',{name:'auth_support',arguments:args})))).json();
 const b=await (await handler('webhook')(request({tool_name:'auth_support',parameters:args}))).json();
 assert.deepEqual(JSON.parse(a.result.content[0].text),b);assert.equal(b.next_step,'secure_form');
});
test('retired account operations cannot return data or send OTP',async()=>{
 for(const name of ['verify_account','get_account_status','send_auth_otp','recover_account','get_user_identity','audit_event']){
 const b=await handler('webhook')(request({tool_name:name,parameters:{target:'synthetic@example.test'}}));assert.equal(b.status,410);
 const a=await (await handler()(request(mcp('tools/call',{name,arguments:{}})))).json();assert.equal(a.error.code,-32602);
 }
});
test('no arbitrary reason, additional arguments or prototype keys',async()=>{
 for(const args of [{reason:'other',email:'synthetic@example.test'},{reason:'__proto__'},{reason:'toString'},{}]){
 const r=await handler('webhook')(request({tool_name:'auth_support',parameters:args}));assert.equal(r.status,400);
 }
});
test('credentials isolated and no user token accepted',async()=>{
 for(const auth of ['','test-only-key','Bearer other']) assert.equal((await handler()(request(mcp('tools/list'),{headers:{authorization:auth}}))).status,401);
 assert.equal((await supportHandler('mcp',undefined,async()=>true)(request(mcp('tools/list')))).status,401);
 assert.equal((await handler()(request(mcp('tools/list'),{headers:{'x-user-access-token':'synthetic'}}))).status,400);
});
test('quota failures stop execution',async()=>{
 assert.equal((await handler('mcp',async()=>false)(request(mcp('tools/list')))).status,429);
 assert.equal((await handler('mcp',async()=>{throw Error()})(request(mcp('tools/list')))).status,503);
});
test('bounded streaming body, strict media type, invalid RPC',async()=>{
 assert.equal((await handler()(request({x:'ع'.repeat(5000)}))).status,413);
 assert.equal((await handler()(request(mcp('tools/list'),{headers:{'content-type':'text/plain'}}))).status,415);
 assert.equal((await handler()(request({}))).status,400);
 assert.equal((await (await handler()(request(mcp('unknown')))).json()).error.code,-32601);
});
test('no cache and no reflected secrets',async()=>{
 const r=await handler('webhook')(request({tool_name:'auth_support',parameters:{reason:'mfa'}}));
 assert.equal(r.headers.get('cache-control'),'no-store');assert.ok(!(await r.text()).includes(key));
});
import {approvedSupportProvider} from './support-provider-policy.ts';
test('provider gate fails closed unless signed access and privacy controls are verified',()=>{
 const config={platform_settings:{auth:{enable_auth:true},privacy:{record_voice:false,retention_days:0}},conversation_config:{conversation:{max_duration_seconds:300,file_input:{enabled:false}}}};
 assert.equal(approvedSupportProvider(config),true);
 assert.equal(approvedSupportProvider({}),false);
 for(const [k,v] of [['record_voice',true],['retention_days',90]]) assert.equal(approvedSupportProvider({...config,platform_settings:{...config.platform_settings,privacy:{...config.platform_settings.privacy,[k]:v}}}),false);
 assert.equal(approvedSupportProvider({...config,platform_settings:{...config.platform_settings,auth:{enable_auth:false}}}),false);
 assert.equal(approvedSupportProvider({...config,conversation_config:{conversation:{max_duration_seconds:600,file_input:{enabled:true}}}}),false);
});
