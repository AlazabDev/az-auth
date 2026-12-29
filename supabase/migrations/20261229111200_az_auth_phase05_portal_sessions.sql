BEGIN;
-- Existing unbound portal tokens are deliberately not backfilled: a fresh
-- central AAL2 sign-in is necessary to establish their session provenance.
ALTER TABLE public.adp_portal_tokens ADD COLUMN IF NOT EXISTS auth_session_id uuid;
ALTER TABLE public.adp_portal_tokens ADD COLUMN IF NOT EXISTS application_id uuid;
-- Registry writes are restricted to trusted server paths, not Data API clients.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.adp_portal_tokens FROM PUBLIC,anon,authenticated;
CREATE INDEX IF NOT EXISTS adp_portal_tokens_session_idx
  ON public.adp_portal_tokens(auth_session_id, app_slug) WHERE revoked_at IS NULL;

-- Service-only narrow bridge to the protected Auth schema. Never grant this
-- to browser roles. Caller has already validated the exact JWT via Auth.
CREATE OR REPLACE FUNCTION public.az_auth_portal_session_active(p_user uuid, p_session uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT EXISTS (
   SELECT 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id
   WHERE s.id=p_session AND s.user_id=p_user AND s.aal::text='aal2'
   AND (s.not_after IS NULL OR s.not_after>now())
   AND (u.banned_until IS NULL OR u.banned_until<=now())
 );
$$;
REVOKE ALL ON FUNCTION public.az_auth_portal_session_active(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.az_auth_portal_session_active(uuid,uuid) TO service_role;

-- Atomic single-use rotation, bound to the same central session, subject and
-- application. Expired previous JTIs may be rotated once with live AAL2.
CREATE OR REPLACE FUNCTION public.az_auth_register_portal_token(
 p_jti uuid,p_user uuid,p_session uuid,p_app uuid,p_slug text,p_roles text[],
 p_expires timestamptz,p_previous uuid DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
BEGIN
 IF NOT public.az_auth_portal_session_active(p_user,p_session)
    OR p_expires<=now() OR p_expires>now()+interval '15 minutes'
    OR NOT EXISTS (SELECT 1 FROM public.sso_apps a WHERE a.id=p_app AND a.slug=p_slug AND a.is_active)
 THEN RETURN false; END IF;
 IF p_previous IS NOT NULL THEN
   UPDATE public.adp_portal_tokens SET revoked_at=now()
   WHERE jti=p_previous AND user_id=p_user AND auth_session_id=p_session
     AND application_id=p_app AND app_slug=p_slug AND revoked_at IS NULL;
   IF NOT FOUND THEN RETURN false; END IF;
 END IF;
 INSERT INTO public.adp_portal_tokens(jti,user_id,auth_session_id,application_id,app_slug,roles,expires_at,refreshed_from)
 VALUES(p_jti,p_user,p_session,p_app,p_slug,p_roles,p_expires,p_previous);
 RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.az_auth_register_portal_token(uuid,uuid,uuid,uuid,text,text[],timestamptz,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.az_auth_register_portal_token(uuid,uuid,uuid,uuid,text,text[],timestamptz,uuid) TO service_role;
COMMIT;
