-- Disposable fixture; never run against production.
ALTER TABLE auth.sessions ADD COLUMN created_at timestamptz DEFAULT now(), ADD COLUMN updated_at timestamptz DEFAULT now(), ADD COLUMN user_agent text;
ALTER TABLE public.adp_security_events ADD COLUMN event_type text, ADD COLUMN status text, ADD COLUMN description text, ADD COLUMN detail jsonb;
CREATE SCHEMA storage;
CREATE TABLE storage.buckets(id text PRIMARY KEY,file_size_limit bigint,allowed_mime_types text[]);
INSERT INTO storage.buckets VALUES ('profile-avatars',5242880,NULL),('unrelated',9999999,NULL);
-- Phase05 deliberately deleted session 001; reintroduce as real test sessions.
INSERT INTO auth.sessions(id,user_id,aal,not_after) VALUES ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','aal2',NULL);
