-- Disposable DB only; extends phase02 fixture to match verified hosted columns.
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid,aal text,not_after timestamptz);
ALTER TABLE public.adp_portal_tokens ADD COLUMN jti uuid UNIQUE, ADD COLUMN app_slug text,
 ADD COLUMN roles text[], ADD COLUMN issued_at timestamptz DEFAULT now(),
 ADD COLUMN expires_at timestamptz, ADD COLUMN refreshed_from uuid, ADD COLUMN revoked_at timestamptz;
INSERT INTO auth.sessions VALUES
 ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','aal2',NULL),
 ('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002','aal1',NULL),
 ('20000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001','aal2',NULL);
