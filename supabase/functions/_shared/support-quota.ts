import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
import {rateBucket} from './rate-limit.ts';
export function supportQuota(kind:string) {
  return async () => {
    const url=Deno.env.get('SUPABASE_URL');
    const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if(!url||!key) throw new Error('missing configuration');
    const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await db.rpc('az_auth_take_rate_slot',{p_bucket:await rateBucket('azauth-contract:'+kind),p_limit:120,p_window_seconds:60});
    if(error) throw new Error('quota unavailable');
    return data===true;
  };
}
