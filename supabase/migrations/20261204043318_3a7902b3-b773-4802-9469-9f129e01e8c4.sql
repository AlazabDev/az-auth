DROP POLICY IF EXISTS adp_settings_read_admin ON public.adp_settings;

DROP POLICY IF EXISTS "Admin manage finishing_levels" ON public.finishing_levels;
DROP POLICY IF EXISTS finishing_levels_select_active ON public.finishing_levels;
CREATE POLICY finishing_levels_select_active_or_admin ON public.finishing_levels
FOR SELECT TO authenticated
USING (is_active IS TRUE OR is_admin());
CREATE POLICY finishing_levels_admin_insert ON public.finishing_levels
FOR INSERT TO authenticated
WITH CHECK (is_admin());
CREATE POLICY finishing_levels_admin_update ON public.finishing_levels
FOR UPDATE TO authenticated
USING (is_admin())
WITH CHECK (is_admin());
CREATE POLICY finishing_levels_admin_delete ON public.finishing_levels
FOR DELETE TO authenticated
USING (is_admin());

DROP POLICY IF EXISTS "Admin manage quotation_categories" ON public.quotation_categories;
DROP POLICY IF EXISTS quotation_categories_select_active ON public.quotation_categories;
CREATE POLICY quotation_categories_select_active_or_admin ON public.quotation_categories
FOR SELECT TO authenticated
USING (is_active IS TRUE OR is_admin());
CREATE POLICY quotation_categories_admin_insert ON public.quotation_categories
FOR INSERT TO authenticated
WITH CHECK (is_admin());
CREATE POLICY quotation_categories_admin_update ON public.quotation_categories
FOR UPDATE TO authenticated
USING (is_admin())
WITH CHECK (is_admin());
CREATE POLICY quotation_categories_admin_delete ON public.quotation_categories
FOR DELETE TO authenticated
USING (is_admin());

DROP POLICY IF EXISTS "Admin manage quotation_items" ON public.quotation_items;
DROP POLICY IF EXISTS quotation_items_select_active ON public.quotation_items;
CREATE POLICY quotation_items_select_active_or_admin ON public.quotation_items
FOR SELECT TO authenticated
USING (is_active IS TRUE OR is_admin());
CREATE POLICY quotation_items_admin_insert ON public.quotation_items
FOR INSERT TO authenticated
WITH CHECK (is_admin());
CREATE POLICY quotation_items_admin_update ON public.quotation_items
FOR UPDATE TO authenticated
USING (is_admin())
WITH CHECK (is_admin());
CREATE POLICY quotation_items_admin_delete ON public.quotation_items
FOR DELETE TO authenticated
USING (is_admin());

DROP POLICY IF EXISTS project_images_read_published_projects ON public.project_images;
DROP POLICY IF EXISTS project_images_read_admin_all ON public.project_images;
CREATE POLICY project_images_read_published_anon ON public.project_images
FOR SELECT TO anon
USING (
  EXISTS (
    SELECT 1
    FROM public.projects p
    WHERE p.id = project_images.project_id
      AND p.is_published IS TRUE
  )
);
CREATE POLICY project_images_read_published_or_admin ON public.project_images
FOR SELECT TO authenticated
USING (
  is_admin()
  OR EXISTS (
    SELECT 1
    FROM public.projects p
    WHERE p.id = project_images.project_id
      AND p.is_published IS TRUE
  )
);