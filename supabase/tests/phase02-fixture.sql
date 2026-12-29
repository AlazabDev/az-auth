-- Disposable PostgreSQL test fixture ONLY. Never run on a linked Supabase project.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS
$$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
GRANT USAGE ON SCHEMA auth TO anon,authenticated,service_role;
CREATE TYPE public.app_role AS ENUM ('platform_owner','platform_admin','read_only');
CREATE TABLE auth.users (id uuid PRIMARY KEY,email text,created_at timestamptz DEFAULT now(),last_sign_in_at timestamptz,email_confirmed_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.identities(user_id uuid,provider text);
CREATE TABLE auth.mfa_factors(user_id uuid,status text);
CREATE TABLE public.adp_user_roles(user_id uuid,role public.app_role,UNIQUE(user_id,role));
CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS
$$ SELECT EXISTS(SELECT 1 FROM public.adp_user_roles WHERE user_id=auth.uid() AND role IN ('platform_owner','platform_admin')) $$;
CREATE FUNCTION public.log_security_event(text,text,text,text,text,jsonb,text,text) RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE TABLE public.adp_user_mfa(user_id uuid,email_otp_required boolean,last_verified_at timestamptz,created_at timestamptz,updated_at timestamptz);
CREATE TABLE public.adp_portal_tokens(user_id uuid);
CREATE TABLE public.adp_security_events(actor_id uuid,category text);
CREATE TABLE public.app_secrets(id uuid,key text,value text,created_at timestamptz,updated_at timestamptz);
CREATE TABLE public.auth_providers(id int);
CREATE TABLE public.webhook_endpoints(id int);
CREATE TABLE public.sso_apps(id uuid,slug text,name_ar text,name_en text,description_ar text,description_en text,base_url text,redirect_url text,logo_url text,color text,allowed_roles text[],is_active boolean,is_default boolean,sort_order int,created_at timestamptz,updated_at timestamptz);
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['adp_user_mfa','adp_portal_tokens','adp_security_events','app_secrets','auth_providers','webhook_endpoints','sso_apps','adp_user_roles'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('GRANT ALL ON public.%I TO authenticated,anon,service_role',t);
  END LOOP;
END $$;
GRANT UPDATE(last_verified_at) ON public.adp_user_mfa TO authenticated;
GRANT SELECT(value) ON public.app_secrets TO authenticated;
CREATE POLICY "Admin read app_secrets" ON public.app_secrets FOR SELECT TO authenticated USING(public.is_admin());
CREATE POLICY "Admins can read security events" ON public.adp_security_events FOR SELECT TO authenticated USING(public.is_admin());
CREATE POLICY "Users can read own auth events" ON public.adp_security_events FOR SELECT TO authenticated USING(category='auth' AND actor_id=auth.uid());
CREATE POLICY "own portal tokens read" ON public.adp_portal_tokens FOR SELECT TO authenticated USING(user_id=auth.uid() OR public.is_admin());
CREATE POLICY "Users manage own mfa prefs" ON public.adp_user_mfa FOR SELECT TO authenticated USING(user_id=auth.uid() OR public.is_admin());
CREATE POLICY "Users insert own mfa prefs" ON public.adp_user_mfa FOR INSERT TO authenticated WITH CHECK(user_id=auth.uid());
CREATE POLICY "Users update own mfa prefs" ON public.adp_user_mfa FOR UPDATE TO authenticated USING(user_id=auth.uid());
CREATE POLICY "Public can view active apps" ON public.sso_apps FOR SELECT USING(is_active);
CREATE POLICY "Admins can view apps" ON public.sso_apps FOR SELECT TO authenticated USING(public.is_admin());
CREATE POLICY "Admins can insert apps" ON public.sso_apps FOR INSERT TO authenticated WITH CHECK(public.is_admin());
CREATE POLICY "Admins can update apps" ON public.sso_apps FOR UPDATE TO authenticated USING(public.is_admin()) WITH CHECK(public.is_admin());
CREATE POLICY "Admins can delete apps" ON public.sso_apps FOR DELETE TO authenticated USING(public.is_admin());
CREATE POLICY providers_admin ON public.auth_providers FOR ALL TO authenticated USING(public.is_admin()) WITH CHECK(public.is_admin());
CREATE POLICY webhooks_admin ON public.webhook_endpoints FOR ALL TO authenticated USING(public.is_admin()) WITH CHECK(public.is_admin());
INSERT INTO auth.users(id,email) VALUES ('00000000-0000-0000-0000-000000000001','admin@example.invalid'),('00000000-0000-0000-0000-000000000002','user@example.invalid');
INSERT INTO public.adp_user_roles VALUES ('00000000-0000-0000-0000-000000000001','platform_owner'),('00000000-0000-0000-0000-000000000002','read_only');
INSERT INTO auth.mfa_factors VALUES ('00000000-0000-0000-0000-000000000001','verified'),('00000000-0000-0000-0000-000000000002','unverified');
INSERT INTO public.adp_user_mfa(user_id) SELECT id FROM auth.users;
INSERT INTO public.adp_portal_tokens SELECT id FROM auth.users;
INSERT INTO public.adp_security_events SELECT id,'auth' FROM auth.users;
INSERT INTO public.sso_apps(id,slug,allowed_roles,is_active,sort_order) VALUES
 ('10000000-0000-0000-0000-000000000001','open','{}',true,1),
 ('10000000-0000-0000-0000-000000000002','restricted','{platform_owner}',true,2),
 ('10000000-0000-0000-0000-000000000003','inactive','{}',false,3);
INSERT INTO public.app_secrets(key,value) VALUES ('test','synthetic');
INSERT INTO public.auth_providers VALUES (1);
INSERT INTO public.webhook_endpoints VALUES (1);
