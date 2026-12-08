DROP POLICY IF EXISTS "Allow public read projects" ON public.projects;
DROP POLICY IF EXISTS "Authenticated read projects" ON public.projects;

CREATE POLICY projects_read_published
ON public.projects
FOR SELECT
TO anon, authenticated
USING (is_published IS TRUE);

CREATE POLICY projects_admin_read_all
ON public.projects
FOR SELECT
TO authenticated
USING (public.is_admin());