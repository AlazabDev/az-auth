CREATE OR REPLACE FUNCTION public.admin_list_users(_search text DEFAULT NULL::text, _limit integer DEFAULT 200)
RETURNS TABLE(
  id uuid,
  email text,
  created_at timestamp with time zone,
  last_sign_in_at timestamp with time zone,
  email_confirmed_at timestamp with time zone,
  banned_until timestamp with time zone,
  providers text[],
  roles text[],
  mfa_enabled boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  RETURN QUERY
  SELECT u.id,
         u.email::text,
         u.created_at,
         u.last_sign_in_at,
         u.email_confirmed_at,
         u.banned_until,
         COALESCE((SELECT array_agg(DISTINCT i.provider) FROM auth.identities i WHERE i.user_id = u.id), ARRAY['email']::text[]),
         COALESCE((SELECT array_agg(r.role::text ORDER BY r.role::text) FROM public.adp_user_roles r WHERE r.user_id = u.id), '{}'::text[]),
         true
  FROM auth.users u
  WHERE _search IS NULL OR _search = '' OR u.email ILIKE '%' || _search || '%'
  ORDER BY u.created_at DESC
  LIMIT GREATEST(1, LEAST(COALESCE(_limit, 200), 1000));
END;
$function$;