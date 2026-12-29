-- Forward-only AZ Auth hardening; review in staging before deploying.
BEGIN;
-- Restate guards because the deployed schema and migration history differ.
DROP POLICY IF EXISTS sso_apps_mfa_insert ON public.sso_apps;
DROP POLICY IF EXISTS sso_apps_mfa_update ON public.sso_apps;
DROP POLICY IF EXISTS sso_apps_mfa_delete ON public.sso_apps;
DROP POLICY IF EXISTS sso_apps_mfa_read ON public.sso_apps;
CREATE POLICY sso_apps_mfa_insert ON public.sso_apps AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.jwt()->>'aal') = 'aal2');
CREATE POLICY sso_apps_mfa_update ON public.sso_apps AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((SELECT auth.jwt()->>'aal') = 'aal2') WITH CHECK ((SELECT auth.jwt()->>'aal') = 'aal2');
CREATE POLICY sso_apps_mfa_delete ON public.sso_apps AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((SELECT auth.jwt()->>'aal') = 'aal2');
CREATE POLICY sso_apps_mfa_read ON public.sso_apps AS RESTRICTIVE FOR SELECT TO authenticated
  USING (is_active OR ((SELECT auth.jwt()->>'aal') = 'aal2' AND public.is_admin()));

DROP POLICY IF EXISTS auth_providers_mfa ON public.auth_providers;
CREATE POLICY auth_providers_mfa ON public.auth_providers AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT auth.jwt()->>'aal') = 'aal2') WITH CHECK ((SELECT auth.jwt()->>'aal') = 'aal2');
DO $$
BEGIN
  IF to_regclass('public.webhook_endpoints') IS NOT NULL THEN
    DROP POLICY IF EXISTS webhook_endpoints_mfa ON public.webhook_endpoints;
    CREATE POLICY webhook_endpoints_mfa ON public.webhook_endpoints AS RESTRICTIVE FOR ALL TO authenticated
      USING ((SELECT auth.jwt()->>'aal') = 'aal2') WITH CHECK ((SELECT auth.jwt()->>'aal') = 'aal2');
  END IF;
  IF to_regclass('public.app_secrets') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Admin read app_secrets" ON public.app_secrets;
    REVOKE ALL ON public.app_secrets FROM PUBLIC, anon, authenticated;
    REVOKE ALL (id, key, value, created_at, updated_at) ON public.app_secrets FROM PUBLIC, anon, authenticated;
    -- Service-role consumers remain untouched.
  END IF;
END;
$$;

DROP POLICY IF EXISTS "Users insert own mfa prefs" ON public.adp_user_mfa;
DROP POLICY IF EXISTS "Users update own mfa prefs" ON public.adp_user_mfa;
REVOKE INSERT, UPDATE, DELETE ON public.adp_user_mfa FROM anon, authenticated;
REVOKE INSERT (user_id, email_otp_required, last_verified_at, created_at, updated_at),
       UPDATE (user_id, email_otp_required, last_verified_at, created_at, updated_at)
  ON public.adp_user_mfa FROM anon, authenticated;
DROP POLICY IF EXISTS "Users manage own mfa prefs" ON public.adp_user_mfa;
CREATE POLICY "Users manage own mfa prefs" ON public.adp_user_mfa FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (public.is_admin() AND (SELECT auth.jwt()->>'aal') = 'aal2'));

DROP POLICY IF EXISTS "own portal tokens read" ON public.adp_portal_tokens;
CREATE POLICY "own portal tokens read" ON public.adp_portal_tokens FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (public.is_admin() AND (SELECT auth.jwt()->>'aal') = 'aal2'));

DROP POLICY IF EXISTS "Admins can read security events" ON public.adp_security_events;
CREATE POLICY "Admins can read security events" ON public.adp_security_events FOR SELECT TO authenticated
  USING (public.is_admin() AND (SELECT auth.jwt()->>'aal') = 'aal2');

-- Public discovery remains metadata-only. Signed-in callers get the exact permitted
-- app rows through this RPC; only a verified administrator sees inactive apps.
REVOKE SELECT ON public.sso_apps FROM PUBLIC, anon, authenticated;
REVOKE SELECT (allowed_roles, redirect_url, created_at, updated_at) ON public.sso_apps FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, slug, name_ar, name_en, description_ar, description_en, base_url,
  logo_url, color, is_active, is_default, sort_order) ON public.sso_apps TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.az_auth_list_apps()
RETURNS SETOF public.sso_apps
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT (CASE WHEN public.is_admin() AND coalesce(auth.jwt()->>'aal','') = 'aal2'
    THEN a
    ELSE pg_catalog.jsonb_populate_record(NULL::public.sso_apps,
      pg_catalog.to_jsonb(a) - ARRAY['redirect_url','allowed_roles','created_at','updated_at']
        || '{"allowed_roles":[]}'::jsonb)
  END).* FROM public.sso_apps a
  WHERE auth.uid() IS NOT NULL AND (
    (public.is_admin() AND coalesce(auth.jwt()->>'aal','') = 'aal2')
    OR (a.is_active AND (
      coalesce(cardinality(a.allowed_roles),0)=0 OR public.is_admin()
      OR EXISTS (SELECT 1 FROM public.adp_user_roles r
                 WHERE r.user_id=auth.uid() AND r.role::text=ANY(a.allowed_roles))
    ))
  )
  ORDER BY a.sort_order;
$$;
REVOKE ALL ON FUNCTION public.az_auth_list_apps() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.az_auth_list_apps() TO authenticated;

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

CREATE OR REPLACE FUNCTION public.admin_list_tables()
RETURNS TABLE(
  table_name text,
  columns_count integer,
  rls_enabled boolean,
  policies_count integer,
  row_estimate bigint,
  total_size text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT coalesce(public.is_admin(), false) OR coalesce(auth.jwt()->>'aal','') <> 'aal2' THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  RETURN QUERY
  SELECT
    c.relname::text,
    (SELECT count(*)::int FROM pg_attribute a
       WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped),
    c.relrowsecurity,
    (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid),
    GREATEST(c.reltuples, 0)::bigint,
    pg_size_pretty(pg_total_relation_size(c.oid))::text
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'
  ORDER BY c.relname;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_tables() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_tables() TO authenticated, service_role;


COMMIT;
