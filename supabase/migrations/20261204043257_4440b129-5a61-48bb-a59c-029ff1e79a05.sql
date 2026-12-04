DROP POLICY IF EXISTS plans_select_authenticated ON public.plans;
DROP POLICY IF EXISTS plans_select_public ON public.plans;
CREATE POLICY plans_select_active_public ON public.plans
FOR SELECT TO anon, authenticated
USING (is_active IS TRUE);

DROP POLICY IF EXISTS "Authenticated read finishing_levels" ON public.finishing_levels;
CREATE POLICY finishing_levels_select_active ON public.finishing_levels
FOR SELECT TO authenticated
USING (is_active IS TRUE);

DROP POLICY IF EXISTS "Authenticated read quotation_items" ON public.quotation_items;
CREATE POLICY quotation_items_select_active ON public.quotation_items
FOR SELECT TO authenticated
USING (is_active IS TRUE);

DROP POLICY IF EXISTS "Authenticated read quotation_categories" ON public.quotation_categories;
CREATE POLICY quotation_categories_select_active ON public.quotation_categories
FOR SELECT TO authenticated
USING (is_active IS TRUE);

DROP POLICY IF EXISTS "Authenticated users can read expense categories" ON public.expense_categories;
CREATE POLICY expense_categories_select_active ON public.expense_categories
FOR SELECT TO authenticated
USING (is_active IS TRUE);

DROP POLICY IF EXISTS adp_settings_read ON public.adp_settings;
CREATE POLICY adp_settings_read_admin ON public.adp_settings
FOR SELECT TO authenticated
USING (is_admin());

DROP POLICY IF EXISTS "Project images are viewable by everyone" ON public.project_images;
CREATE POLICY project_images_read_published_projects ON public.project_images
FOR SELECT TO anon, authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.projects p
    WHERE p.id = project_images.project_id
      AND p.is_published IS TRUE
  )
);
CREATE POLICY project_images_read_admin_all ON public.project_images
FOR SELECT TO authenticated
USING (is_admin());

DROP POLICY IF EXISTS project_files_authenticated_read ON public.project_files;
CREATE POLICY project_files_read_owner_or_admin ON public.project_files
FOR SELECT TO authenticated
USING (uploaded_by = (SELECT auth.uid()) OR is_admin());

DROP POLICY IF EXISTS project_files_storage_read ON storage.objects;
CREATE POLICY project_files_storage_read_owner_or_admin ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'project-files'
  AND (
    owner_id = (SELECT auth.uid()::text)
    OR (SELECT public.is_admin())
  )
);