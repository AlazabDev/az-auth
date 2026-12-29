// Only approve a pinned agent configuration when the provider itself enforces
// signed access, minimal retention and bounded input. Never log the config.
export function approvedSupportProvider(value:unknown):boolean {
  if (!value || typeof value!=='object') return false;
  const cfg=value as {platform_settings?:{auth?:{enable_auth?:boolean},privacy?:{record_voice?:boolean,retention_days?:number}},conversation_config?:{conversation?:{max_duration_seconds?:number,file_input?:{enabled?:boolean}}}};
  const settings=cfg.platform_settings;
  const conversation=cfg.conversation_config?.conversation;
  return settings?.auth?.enable_auth===true &&
    settings?.privacy?.record_voice===false &&
    settings?.privacy?.retention_days===0 &&
    typeof conversation?.max_duration_seconds==='number' &&
    conversation.max_duration_seconds>0 && conversation.max_duration_seconds<=300 &&
    conversation?.file_input?.enabled===false;
}
