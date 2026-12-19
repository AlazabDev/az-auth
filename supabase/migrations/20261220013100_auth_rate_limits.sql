BEGIN;
CREATE TABLE public.az_auth_rate_buckets (
  bucket text NOT NULL,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL CHECK (hits > 0),
  PRIMARY KEY (bucket, window_start)
);
ALTER TABLE public.az_auth_rate_buckets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.az_auth_rate_buckets FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.az_auth_rate_buckets TO service_role;
CREATE INDEX az_auth_rate_buckets_expiry_idx ON public.az_auth_rate_buckets(window_start);
CREATE FUNCTION public.az_auth_take_rate_slot(p_bucket text, p_limit integer, p_window_seconds integer)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  slot timestamptz;
  count_hits integer;
BEGIN
  IF p_bucket !~ '^[0-9a-f]{64}$' OR p_limit NOT BETWEEN 1 AND 1000 OR p_window_seconds NOT BETWEEN 10 AND 3600 THEN
    RAISE EXCEPTION 'invalid_rate_parameters';
  END IF;
  slot := to_timestamp(floor(extract(epoch FROM clock_timestamp()) / p_window_seconds) * p_window_seconds);
  INSERT INTO public.az_auth_rate_buckets(bucket,window_start,hits) VALUES(p_bucket,slot,1)
  ON CONFLICT(bucket,window_start) DO UPDATE SET hits=public.az_auth_rate_buckets.hits+1
    WHERE public.az_auth_rate_buckets.hits < p_limit
  RETURNING hits INTO count_hits;
  RETURN count_hits IS NOT NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.az_auth_take_rate_slot(text,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.az_auth_take_rate_slot(text,integer,integer) TO service_role;
COMMIT;
