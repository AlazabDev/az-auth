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
  IF NOT coalesce(public.is_admin(), false)
     OR coalesce(auth.jwt()->>'aal', '') <> 'aal2' THEN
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

REVOKE ALL ON FUNCTION public.admin_list_users(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_users(text, integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_table_columns(_table text)
RETURNS TABLE(
  column_name text,
  data_type text,
  is_nullable boolean,
  column_default text,
  is_primary_key boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_catalog'
AS $function$
BEGIN
  IF NOT coalesce(public.is_admin(), false)
     OR coalesce(auth.jwt()->>'aal', '') <> 'aal2' THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  RETURN QUERY
  SELECT
    a.attname::text,
    format_type(a.atttypid, a.atttypmod)::text,
    NOT a.attnotnull,
    pg_get_expr(d.adbin, d.adrelid)::text,
    COALESCE(pk.is_pk, false)
  FROM pg_attribute a
  JOIN pg_class c ON c.oid = a.attrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
  LEFT JOIN LATERAL (
    SELECT true AS is_pk FROM pg_index i
    WHERE i.indrelid = c.oid AND i.indisprimary AND a.attnum = ANY(i.indkey)
  ) pk ON true
  WHERE n.nspname = 'public'
    AND c.relname = _table
    AND c.relkind = 'r'
    AND a.attnum > 0
    AND NOT a.attisdropped
  ORDER BY a.attnum;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_table_columns(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_table_columns(text) TO authenticated, service_role;