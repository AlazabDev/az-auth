import {supportHandler} from '../_shared/support-contract.ts';
import {supportQuota} from '../_shared/support-quota.ts';
Deno.serve(supportHandler('webhook',Deno.env.get('ELEVENLABS_WEBHOOK_SECRET'),supportQuota('webhook')));
