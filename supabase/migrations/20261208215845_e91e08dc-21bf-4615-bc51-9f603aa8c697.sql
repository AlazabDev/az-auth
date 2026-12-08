CREATE OR REPLACE FUNCTION public.is_approval_member(_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT _user_id IS NOT NULL
    AND (auth.role() = 'service_role' OR _user_id = auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.approval_memberships m
      WHERE m.user_id = _user_id
        AND m.active = true
    );
$function$;

REVOKE ALL ON FUNCTION public.is_approval_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_approval_member(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.has_approval_role(_user_id uuid, _roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT _user_id IS NOT NULL
    AND (auth.role() = 'service_role' OR _user_id = auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.approval_memberships m
      WHERE m.user_id = _user_id
        AND m.active = true
        AND m.role = ANY(_roles)
    );
$function$;

REVOKE ALL ON FUNCTION public.has_approval_role(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_approval_role(uuid, text[]) TO authenticated, service_role;

DROP POLICY IF EXISTS "Users insert own mfa prefs" ON public.adp_user_mfa;
CREATE POLICY "Users insert own mfa prefs"
  ON public.adp_user_mfa FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND email_otp_required IS TRUE);

DROP POLICY IF EXISTS "Users update own mfa prefs" ON public.adp_user_mfa;
CREATE POLICY "Users update own mfa prefs"
  ON public.adp_user_mfa FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND email_otp_required IS TRUE);

REVOKE UPDATE ON TABLE public.adp_user_mfa FROM authenticated;
GRANT UPDATE (last_verified_at) ON TABLE public.adp_user_mfa TO authenticated;

DROP POLICY IF EXISTS profile_avatars_public_read ON storage.objects;
CREATE POLICY profile_avatars_owner_read
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'profile-avatars'
    AND owner_id = (SELECT auth.uid()::text)
  );