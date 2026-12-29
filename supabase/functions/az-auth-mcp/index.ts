import {supportHandler} from '../_shared/support-contract.ts';
import {supportQuota} from '../_shared/support-quota.ts';
Deno.serve(supportHandler('mcp',Deno.env.get('MCP_SECRET_TOKEN'),supportQuota('mcp')));
