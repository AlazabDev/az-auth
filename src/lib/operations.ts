import { fetchAuthHealth } from "./auth-health";
export type ProbeState = "reachable" | "unavailable" | "unknown";
export type ProbeResult = {id:string; state:ProbeState; latency:number|null; checkedAt:string; httpStatus?:number};
export type CountResult = { count:number|null; error:unknown };
export function verifiedCount(result: CountResult):number|null {
  return !result.error && typeof result.count==="number" && Number.isSafeInteger(result.count) && result.count>=0 ? result.count : null;
}
export function countRatio(a:number|null,b:number|null):string {
  return a===null||b===null ? "—" : `${a} / ${b}`;
}
export function responseState(status:number,payload:unknown,service:string):ProbeState {
  if (status<200||status>=300) return "unavailable";
  if (!payload||typeof payload!=="object") return "unknown";
  const p=payload as {ok?:boolean;data?:{service?:string;status?:string}};
  return p.ok===true && p.data?.service===service && p.data.status==="healthy" ? "reachable":"unknown";
}
export async function checkServices(signal:AbortSignal,accessToken:string) {
  const base=import.meta.env.VITE_SUPABASE_URL;
  const apikey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const probe=async(id:string,path:string,expected:string):Promise<ProbeResult>=>{
    const started=performance.now();
    try {
      const res=await fetch(base+path,{headers:{apikey,Authorization:`Bearer ${accessToken}`},cache:"no-store",signal,redirect:"error"});
      const payload=await res.json().catch(()=>null);
      return {id,state:responseState(res.status,payload,expected),latency:Math.round(performance.now()-started),checkedAt:new Date().toISOString(),httpStatus:res.status};
    }catch{return {id,state:"unavailable",latency:null,checkedAt:new Date().toISOString()};}
  };
  // These are liveness/interface probes only, never a login, delivery or token issue.
  return Promise.all([
    fetchAuthHealth(signal).then(r=>({id:"auth",state:"reachable" as const,latency:r.latency,checkedAt:r.checkedAt.toISOString()})).catch(()=>({id:"auth",state:"unavailable" as const,latency:null,checkedAt:new Date().toISOString()})),
    probe("gateway","/functions/v1/api-gateway/health","alazab-auth-gateway"),
    probe("portal","/functions/v1/portal-jwt/health","alazab-portal-jwt"),
  ]);
}
export type SupportPolicyState="approved"|"blocked"|"unknown";
export function parseSupportState(value:unknown):SupportPolicyState {
  if (!value||typeof value!=="object") return "unknown";
  const p=value as {ok?:boolean;data?:{support_policy?:string}};
  return p.ok===true&&(p.data?.support_policy==="approved"||p.data?.support_policy==="blocked")?p.data.support_policy:"unknown";
}
export async function checkSupportPolicy(signal:AbortSignal,accessToken:string):Promise<SupportPolicyState> {
  try {
    const res=await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/api-gateway/v1/admin/operations`,{
      headers:{apikey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${accessToken}`},signal,cache:"no-store",redirect:"error"
    });
    return res.ok?parseSupportState(await res.json()):"unknown";
  }catch{return "unknown";}
}
