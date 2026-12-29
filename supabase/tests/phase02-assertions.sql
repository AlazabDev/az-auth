-- Run after fixture + migration against disposable database only.
SET ROLE anon;
DO $$ BEGIN
  IF (SELECT count(slug) FROM public.sso_apps) <> 2 THEN RAISE EXCEPTION 'public discovery'; END IF;
  IF has_function_privilege(current_user,'public.az_auth_list_apps()','EXECUTE') THEN RAISE EXCEPTION 'anonymous RPC'; END IF;
  IF has_column_privilege(current_user,'public.sso_apps','allowed_roles','SELECT') THEN RAISE EXCEPTION 'anonymous private column'; END IF;
END $$;
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
SELECT set_config('request.jwt.claims','{"aal":"aal1"}',false);
DO $$ BEGIN
  IF (SELECT count(*) FROM public.adp_security_events) <> 1 THEN RAISE EXCEPTION 'aal1 audit scope'; END IF;
  IF (SELECT count(*) FROM public.adp_portal_tokens) <> 1 THEN RAISE EXCEPTION 'aal1 token scope'; END IF;
  IF (SELECT count(*) FROM public.adp_user_mfa) <> 1 THEN RAISE EXCEPTION 'aal1 mfa scope'; END IF;
  IF has_column_privilege(current_user,'public.app_secrets','value','SELECT') THEN RAISE EXCEPTION 'secret grant'; END IF;
  IF has_column_privilege(current_user,'public.adp_user_mfa','last_verified_at','UPDATE') THEN RAISE EXCEPTION 'mfa timestamp write'; END IF;
  IF (SELECT count(*) FROM public.az_auth_list_apps()) <> 2 THEN RAISE EXCEPTION 'aal1 registry scope'; END IF;
  IF EXISTS (SELECT 1 FROM public.az_auth_list_apps() WHERE cardinality(allowed_roles)>0 OR redirect_url IS NOT NULL) THEN RAISE EXCEPTION 'aal1 registry metadata'; END IF;
  IF (SELECT count(*) FROM public.auth_providers) <> 0 OR (SELECT count(*) FROM public.webhook_endpoints) <> 0 THEN RAISE EXCEPTION 'aal1 provider scope'; END IF;
  BEGIN PERFORM public.admin_list_tables(); RAISE EXCEPTION 'unexpected_allow'; EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'not authorized' THEN RAISE; END IF; END;
  BEGIN PERFORM public.admin_list_users(); RAISE EXCEPTION 'unexpected_allow'; EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'not_authorized' THEN RAISE; END IF; END;
  BEGIN INSERT INTO public.sso_apps(slug) VALUES ('denied'); RAISE EXCEPTION 'unexpected_allow'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claims','{"aal":"aal2"}',false);
DO $$ BEGIN
  IF (SELECT count(*) FROM public.adp_security_events) <> 2 THEN RAISE EXCEPTION 'aal2 audit scope'; END IF;
  IF (SELECT count(*) FROM public.adp_portal_tokens) <> 2 THEN RAISE EXCEPTION 'aal2 token scope'; END IF;
  IF (SELECT count(*) FROM public.adp_user_mfa) <> 2 THEN RAISE EXCEPTION 'aal2 mfa scope'; END IF;
  IF (SELECT count(*) FROM public.az_auth_list_apps()) <> 3 THEN RAISE EXCEPTION 'aal2 registry scope'; END IF;
  IF (SELECT count(*) FROM public.auth_providers) <> 1 OR (SELECT count(*) FROM public.webhook_endpoints) <> 1 THEN RAISE EXCEPTION 'aal2 provider scope'; END IF;
  IF (SELECT count(*) FROM public.admin_list_users() WHERE mfa_enabled) <> 1 THEN RAISE EXCEPTION 'false mfa flags'; END IF;
  IF (SELECT count(*) FROM public.admin_list_tables()) = 0 THEN RAISE EXCEPTION 'aal2 catalog unavailable'; END IF;
  IF has_column_privilege(current_user,'public.app_secrets','value','SELECT') THEN RAISE EXCEPTION 'secret grant'; END IF;
  UPDATE public.sso_apps SET is_default=true WHERE slug='open';
  IF NOT FOUND THEN RAISE EXCEPTION 'verified admin update unavailable'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
DO $$ BEGIN
  IF (SELECT count(*) FROM public.az_auth_list_apps()) <> 1 THEN RAISE EXCEPTION 'ordinary RBAC scope'; END IF;
  IF (SELECT count(*) FROM public.adp_security_events) <> 1 THEN RAISE EXCEPTION 'ordinary audit scope'; END IF;
  BEGIN PERFORM public.admin_list_users(); RAISE EXCEPTION 'unexpected_allow'; EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'not_authorized' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
SET ROLE service_role;
DO $$ BEGIN
  IF (SELECT value FROM public.app_secrets WHERE key='test') <> 'synthetic' THEN RAISE EXCEPTION 'service secret broken'; END IF;
END $$;
RESET ROLE;
