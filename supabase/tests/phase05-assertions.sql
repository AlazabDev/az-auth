DO $$
BEGIN
 IF has_table_privilege('authenticated','public.adp_portal_tokens','UPDATE') OR has_table_privilege('anon','public.adp_portal_tokens','TRUNCATE') THEN
  RAISE EXCEPTION 'browser registry mutation grant';
 END IF;
 IF has_function_privilege('authenticated','public.az_auth_portal_session_active(uuid,uuid)','EXECUTE')
 OR has_function_privilege('anon','public.az_auth_register_portal_token(uuid,uuid,uuid,uuid,text,text[],timestamptz,uuid)','EXECUTE') THEN
  RAISE EXCEPTION 'browser role can call service-only RPC';
 END IF;
END $$;
SET ROLE service_role;
DO $$
DECLARE
 u uuid := '00000000-0000-0000-0000-000000000001';
 s uuid := '20000000-0000-0000-0000-000000000001';
 other_s uuid := '20000000-0000-0000-0000-000000000003';
 app uuid := '10000000-0000-0000-0000-000000000001';
 a uuid := '30000000-0000-0000-0000-000000000001';
 b uuid := '30000000-0000-0000-0000-000000000002';
BEGIN
 IF NOT public.az_auth_portal_session_active(u,s) THEN RAISE EXCEPTION 'valid session denied'; END IF;
 IF public.az_auth_portal_session_active(u,'20000000-0000-0000-0000-000000000002') THEN RAISE EXCEPTION 'foreign session accepted'; END IF;
 IF public.az_auth_portal_session_active('00000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002') THEN RAISE EXCEPTION 'AAL1 accepted'; END IF;
 IF NOT public.az_auth_register_portal_token(a,u,s,app,'open',ARRAY['platform_owner'],now()+interval '10 minutes',NULL) THEN RAISE EXCEPTION 'issue failed'; END IF;
 IF public.az_auth_register_portal_token(b,u,other_s,app,'open',ARRAY['platform_owner'],now()+interval '10 minutes',a) THEN RAISE EXCEPTION 'foreign session rotation accepted'; END IF;
 IF NOT public.az_auth_register_portal_token(b,u,s,app,'open',ARRAY['platform_owner'],now()+interval '10 minutes',a) THEN RAISE EXCEPTION 'rotation failed'; END IF;
 IF public.az_auth_register_portal_token(gen_random_uuid(),u,s,app,'open',ARRAY['platform_owner'],now()+interval '10 minutes',a) THEN RAISE EXCEPTION 'replay accepted'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.adp_portal_tokens WHERE jti=a AND revoked_at IS NOT NULL) THEN RAISE EXCEPTION 'previous token still active'; END IF;
 IF public.az_auth_register_portal_token(gen_random_uuid(),u,s,app,'wrong',ARRAY['platform_owner'],now()+interval '10 minutes',NULL) THEN RAISE EXCEPTION 'wrong audience registered'; END IF;
END $$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id='20000000-0000-0000-0000-000000000001';
SET ROLE service_role;
DO $$ BEGIN
 IF public.az_auth_portal_session_active('00000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001') THEN RAISE EXCEPTION 'deleted session accepted'; END IF;
END $$;
RESET ROLE;
