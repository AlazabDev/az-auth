DO $$ BEGIN
 IF has_function_privilege('anon','public.az_auth_my_sessions()','EXECUTE')
 OR has_function_privilege('anon','public.az_auth_report_activity(text,text)','EXECUTE')
 OR has_function_privilege('anon','public.az_auth_revoke_session(uuid)','EXECUTE') THEN RAISE EXCEPTION 'anonymous execute'; END IF;
 IF (SELECT file_size_limit FROM storage.buckets WHERE id='profile-avatars')<>2097152
 OR (SELECT file_size_limit FROM storage.buckets WHERE id='unrelated')<>9999999 THEN RAISE EXCEPTION 'storage rule mismatch'; END IF;
END $$;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claims','{"aal":"aal2","session_id":"20000000-0000-0000-0000-000000000001"}',false);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.az_auth_my_sessions())<>2 THEN RAISE EXCEPTION 'incorrect sessions'; END IF;
 IF public.az_auth_revoke_session('20000000-0000-0000-0000-000000000002') THEN RAISE EXCEPTION 'foreign session revoked'; END IF;
 IF public.az_auth_revoke_session('20000000-0000-0000-0000-000000000001') THEN RAISE EXCEPTION 'current session revoked'; END IF;
 IF NOT public.az_auth_revoke_session('20000000-0000-0000-0000-000000000003') THEN RAISE EXCEPTION 'own session not revoked'; END IF;
 IF NOT public.az_auth_report_activity('login','success') THEN RAISE EXCEPTION 'report failed'; END IF;
END $$;
SELECT set_config('request.jwt.claims','{"aal":"aal1","session_id":"20000000-0000-0000-0000-000000000001"}',false);
DO $$ BEGIN
 BEGIN
  PERFORM public.az_auth_my_sessions();
  RAISE EXCEPTION 'aal1 accepted';
 EXCEPTION WHEN others THEN IF SQLERRM<>'not_authorized' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.adp_security_events WHERE actor_id='00000000-0000-0000-0000-000000000001' AND event_type='client_reported_login' AND detail->>'source'='client_reported') THEN RAISE EXCEPTION 'untrusted source not labeled'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.adp_security_events WHERE event_type='session_revoked' AND detail->>'source'='server_verified') THEN RAISE EXCEPTION 'trusted event absent'; END IF;
 IF NOT EXISTS (SELECT 1 FROM auth.sessions WHERE id='20000000-0000-0000-0000-000000000002') THEN RAISE EXCEPTION 'cross-user deletion'; END IF;
END $$;
