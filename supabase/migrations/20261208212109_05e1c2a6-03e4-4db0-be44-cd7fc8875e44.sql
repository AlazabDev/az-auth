DROP POLICY IF EXISTS projects_read_published ON public.projects;
DROP POLICY IF EXISTS projects_admin_read_all ON public.projects;

CREATE POLICY projects_read_published_anon
ON public.projects
FOR SELECT
TO anon
USING (is_published IS TRUE);

CREATE POLICY projects_read_authenticated
ON public.projects
FOR SELECT
TO authenticated
USING (is_published IS TRUE OR public.is_admin());