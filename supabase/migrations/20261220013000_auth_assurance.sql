-- Forward-only hardening; requires existing AZ Auth schema. Do not reset production.
BEGIN;
REVOKE INSERT, UPDATE ON public.adp_user_mfa FROM authenticated, anon;
DROP POLICY IF EXISTS "Users insert own mfa prefs" ON public.adp_user_mfa;
DROP POLICY IF EXISTS "Users update own mfa prefs" ON public.adp_user_mfa;

-- AAL2 is required in addition to existing role/RLS checks.
CREATE POLICY sso_apps_mfa_insert ON public.sso_apps AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.jwt()->>'aal') = 'aal2');
CREATE POLICY sso_apps_mfa_update ON public.sso_apps AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((SELECT auth.jwt()->>'aal') = 'aal2') WITH CHECK ((SELECT auth.jwt()->>'aal') = 'aal2');
CREATE POLICY sso_apps_mfa_delete ON public.sso_apps AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((SELECT auth.jwt()->>'aal') = 'aal2');
CREATE POLICY sso_apps_mfa_read ON public.sso_apps AS RESTRICTIVE FOR SELECT TO authenticated
  USING (is_active OR (SELECT auth.jwt()->>'aal') = 'aal2');

-- Do not allow direct client writes to roles; use the audited RPC.
REVOKE INSERT, UPDATE, DELETE ON public.adp_user_roles FROM authenticated, anon;
CREATE OR REPLACE FUNCTION public.admin_set_user_role(_user_id uuid, _role public.app_role, _grant boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
BEGIN
  IF actor IS NULL OR coalesce(auth.jwt()->>'aal','') <> 'aal2' OR NOT coalesce(public.is_admin(), false) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  -- Serialize owner membership changes; prevent ordinary admins modifying owner accounts.
  PERFORM pg_catalog.pg_advisory_xact_lock(590129317);
  IF (_role = 'platform_owner' OR EXISTS (SELECT 1 FROM public.adp_user_roles WHERE user_id = _user_id AND role = 'platform_owner'))
     AND NOT EXISTS (SELECT 1 FROM public.adp_user_roles WHERE user_id = actor AND role = 'platform_owner') THEN
    RAISE EXCEPTION 'owner_required';
  END IF;
  IF _grant THEN
    INSERT INTO public.adp_user_roles(user_id,role) VALUES (_user_id,_role) ON CONFLICT (user_id,role) DO NOTHING;
  ELSE
    IF _role = 'platform_owner' AND (SELECT count(*) FROM public.adp_user_roles WHERE role='platform_owner') <= 1 THEN
      RAISE EXCEPTION 'last_owner_protected';
    END IF;
    DELETE FROM public.adp_user_roles WHERE user_id=_user_id AND role=_role;
  END IF;
  PERFORM public.log_security_event('auth', CASE WHEN _grant THEN 'role_granted' ELSE 'role_revoked' END, 'success',
    (SELECT email::text FROM auth.users WHERE id=actor), 'Role membership changed',
    jsonb_build_object('target_user',_user_id,'role',_role::text,'channel','admin-ui'), NULL,NULL);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_user_role(uuid, public.app_role, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(uuid, public.app_role, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_list_users(_search text DEFAULT NULL, _limit integer DEFAULT 200)
RETURNS TABLE(id uuid,email text,created_at timestamptz,last_sign_in_at timestamptz,email_confirmed_at timestamptz,
  banned_until timestamptz,providers text[],roles text[],mfa_enabled boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
BEGIN
  IF NOT coalesce(public.is_admin(),false) OR coalesce(auth.jwt()->>'aal','') <> 'aal2' THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  RETURN QUERY SELECT u.id,u.email::text,u.created_at,u.last_sign_in_at,u.email_confirmed_at,u.banned_until,
    coalesce((SELECT array_agg(DISTINCT i.provider) FROM auth.identities i WHERE i.user_id=u.id),ARRAY['email']::text[]),
    coalesce((SELECT array_agg(r.role::text ORDER BY r.role::text) FROM public.adp_user_roles r WHERE r.user_id=u.id),'{}'::text[]),
    EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=u.id AND f.status='verified')
  FROM auth.users u WHERE _search IS NULL OR _search='' OR u.email ILIKE '%'||_search||'%'
  ORDER BY u.created_at DESC LIMIT greatest(1,least(coalesce(_limit,200),1000));
END;
$$;
REVOKE ALL ON FUNCTION public.admin_list_users(text,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_users(text,integer) TO authenticated, service_role;
-- Existing administrative tables: retain existing policies, add restrictive MFA.
CREATE POLICY auth_providers_mfa ON public.auth_providers AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT auth.jwt()->>'aal') = 'aal2') WITH CHECK ((SELECT auth.jwt()->>'aal') = 'aal2');
DO $$
BEGIN
  IF to_regclass('public.app_secrets') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.app_secrets FROM PUBLIC, anon, authenticated';
  END IF;
  IF to_regclass('public.webhook_endpoints') IS NOT NULL THEN
    EXECUTE 'CREATE POLICY webhook_endpoints_mfa ON public.webhook_endpoints AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT auth.jwt()->>''aal'') = ''aal2'') WITH CHECK ((SELECT auth.jwt()->>''aal'') = ''aal2'')';
  END IF;
END;
$$;
COMMIT;
