-- Ensure project co-owners (project_admins) have full manage permissions on areas and groups via RLS

DROP POLICY IF EXISTS "Project admins can manage areas." ON public.areas;
CREATE POLICY "Project admins can manage areas." ON public.areas
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.project_admins
      WHERE project_id = areas.project_id AND user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.project_admins
      WHERE project_id = areas.project_id AND user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Project admins can manage groups." ON public.groups;
CREATE POLICY "Project admins can manage groups." ON public.groups
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.project_admins
      WHERE project_id = groups.project_id AND user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.project_admins
      WHERE project_id = groups.project_id AND user_id = auth.uid()
    )
  );
