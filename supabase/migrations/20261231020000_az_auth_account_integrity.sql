-- Forward-only. Applies after the assurance, rate-limit and portal migrations.
BEGIN;
-- Browser activity is not a trusted server security event. Only the signed-in
-- subject can report it; caller cannot supply actor, message, IP or raw detail.
CREATE OR REPLACE FUNCTION public.az_auth_report_activity(p_event text,p_status text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_user uuid:=auth.uid();
  v_session text:=auth.jwt()->>'session_id';
BEGIN
  IF v_user IS NULL OR v_session IS NULL OR NOT EXISTS(
    SELECT 1 FROM auth.sessions s WHERE s.id::text=v_session AND s.user_id=v_user
    AND (s.not_after IS NULL OR s.not_after>now())
  ) THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF p_event IS NULL OR p_event NOT IN ('login','logout','failed_login','otp_requested','otp_verified','password_reset','provider_used','mfa_enabled','mfa_disabled','session_revoked')
    OR p_status IS NULL OR p_status NOT IN ('success','failure') THEN RAISE EXCEPTION 'invalid_activity'; END IF;
  IF NOT public.az_auth_take_rate_slot(pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to('client-activity:'||v_user::text,'UTF8')),'hex'),30,60)
  THEN RETURN false; END IF;
  INSERT INTO public.adp_security_events(category,event_type,status,actor_id,description,detail)
  VALUES('auth','client_reported_'||p_event,p_status,v_user,'Client-reported activity (not independent verification)',jsonb_build_object('source','client_reported'));
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.az_auth_report_activity(text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.az_auth_report_activity(text,text) TO authenticated;

-- Session inventory: narrow projection, never include refresh secret, IP or tokens.
CREATE OR REPLACE FUNCTION public.az_auth_my_sessions()
RETURNS TABLE(id uuid,created_at timestamptz,updated_at timestamptz,user_agent text,assurance text,current_device boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_session text:=auth.jwt()->>'session_id';
BEGIN
 IF v_user IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT EXISTS(
   SELECT 1 FROM auth.sessions s WHERE s.id::text=v_session AND s.user_id=v_user AND s.aal::text='aal2'
   AND (s.not_after IS NULL OR s.not_after>now())
 ) THEN RAISE EXCEPTION 'not_authorized'; END IF;
 RETURN QUERY SELECT s.id,s.created_at,s.updated_at,left(s.user_agent,400),s.aal::text,s.id::text=v_session
 FROM auth.sessions s WHERE s.user_id=v_user AND (s.not_after IS NULL OR s.not_after>now())
 ORDER BY s.updated_at DESC NULLS LAST LIMIT 100;
END $$;
REVOKE ALL ON FUNCTION public.az_auth_my_sessions() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.az_auth_my_sessions() TO authenticated;

-- Revoke exactly one non-current session. The hosted refresh-token FK cascades
-- on session deletion; already-issued native JWTs may last until expiry.
CREATE OR REPLACE FUNCTION public.az_auth_revoke_session(p_session uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_session text:=auth.jwt()->>'session_id';
BEGIN
 IF v_user IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT EXISTS(
   SELECT 1 FROM auth.sessions s WHERE s.id::text=v_session AND s.user_id=v_user AND s.aal::text='aal2'
   AND (s.not_after IS NULL OR s.not_after>now())
 ) THEN RAISE EXCEPTION 'not_authorized'; END IF;
 IF p_session IS NULL OR p_session::text=v_session THEN RETURN false; END IF;
 DELETE FROM auth.sessions s WHERE s.id=p_session AND s.user_id=v_user;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.adp_portal_tokens SET revoked_at=now() WHERE user_id=v_user AND auth_session_id=p_session AND revoked_at IS NULL;
 INSERT INTO public.adp_security_events(category,event_type,status,actor_id,description,detail)
 VALUES('auth','session_revoked','success',v_user,'Central session revoked',jsonb_build_object('source','server_verified'));
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.az_auth_revoke_session(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.az_auth_revoke_session(uuid) TO authenticated;
-- Tighten avatar upload constraints without deleting existing objects.
UPDATE storage.buckets SET file_size_limit=2097152, allowed_mime_types=ARRAY['image/jpeg','image/png','image/webp']
WHERE id='profile-avatars';
COMMIT;
