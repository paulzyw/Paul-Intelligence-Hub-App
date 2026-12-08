-- ==============================================================================
-- Migration: 20261214_uoam_phase6_scope_isolation.sql
-- Phase 6: Engine-by-Engine Scope Isolation, Controlled Access Verification RPC,
--          & Revenue Intelligence Scope-Ceiling Anti-Leak Enforcement
-- Dependencies:
--   - 20261210_uoam_phase1_foundation.sql
--   - 20261211_uoam_phase2_entitlements_quotas.sql
--   - 20261212_uoam_phase3_hierarchy_membership.sql
--   - 20261213_uoam_phase4_record_visibility_rls.sql
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. REVENUE INTELLIGENCE RUN SCOPE STAMPING (ANTI-LEAK LAYER)
-- ------------------------------------------------------------------------------
ALTER TABLE public.ri_analysis_runs
  ADD COLUMN IF NOT EXISTS scope_type TEXT NOT NULL DEFAULT 'personal',
  ADD COLUMN IF NOT EXISTS scope_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS scope_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'ri_analysis_runs_scope_type_check'
  ) THEN
    ALTER TABLE public.ri_analysis_runs
      ADD CONSTRAINT ri_analysis_runs_scope_type_check
      CHECK (scope_type IN ('personal', 'reporting_subtree', 'unit_subtree', 'organization'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_ri_analysis_runs_scope
  ON public.ri_analysis_runs(org_id, scope_type, scope_unit_id, scope_membership_id);

UPDATE public.ri_analysis_runs r
SET
  scope_membership_id = COALESCE(r.scope_membership_id, r.owner_membership_id),
  scope_unit_id = COALESCE(r.scope_unit_id, r.organizational_unit_id)
WHERE r.scope_membership_id IS NULL
   OR r.scope_unit_id IS NULL;

-- ------------------------------------------------------------------------------
-- 2. SCOPE-CEILING ACCESS CHECK FOR REVENUE INTELLIGENCE RUNS
--    Guarantees lower-scope users (member, manager, dept_admin) can NEVER read
--    an executive's organization-wide or broader-scope RI run unless explicitly shared.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.uoam_can_access_ri_run_row(
  p_org_id UUID,
  p_owner_membership_id UUID,
  p_record_unit_id UUID,
  p_created_by UUID,
  p_run_id UUID,
  p_scope_type TEXT,
  p_scope_unit_id UUID,
  p_scope_membership_id UUID,
  p_access_mode TEXT DEFAULT 'view'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_mode TEXT := LOWER(COALESCE(p_access_mode, 'view'));
  v_scope TEXT := LOWER(COALESCE(NULLIF(TRIM(p_scope_type), ''), 'personal'));
  v_mem_id UUID;
  v_mem_unit_id UUID;
  v_legacy_role TEXT;
  v_role_keys TEXT[];
  v_is_org_wide BOOLEAN := false;
  v_is_dept_admin BOOLEAN := false;
  v_is_manager BOOLEAN := false;
  v_is_owner BOOLEAN := false;
  v_share_level TEXT := NULL;
  v_target_unit_id UUID := COALESCE(p_scope_unit_id, p_record_unit_id);
  v_target_mem_id UUID := COALESCE(p_scope_membership_id, p_owner_membership_id);
  v_in_unit_subtree BOOLEAN := false;
  v_is_reporting_desc BOOLEAN := false;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN false;
  END IF;

  -- First enforce Phase 4 base record & permission matrix (including active org membership & no super_admin bypass)
  IF NOT public.uoam_can_access_record(
    p_org_id,
    p_owner_membership_id,
    p_record_unit_id,
    p_created_by,
    'ri_analysis_run',
    p_run_id,
    v_mode
  ) THEN
    RETURN false;
  END IF;

  IF p_org_id IS NULL THEN
    RETURN (p_created_by IS NOT NULL AND p_created_by = v_user_id);
  END IF;

  SELECT om.id, om.organizational_unit_id, om.membership_role
  INTO v_mem_id, v_mem_unit_id, v_legacy_role
  FROM public.organizations o
  JOIN public.organization_memberships om
    ON om.organization_id = o.id
  WHERE o.id = p_org_id
    AND o.status = 'active'
    AND om.user_id = v_user_id
    AND om.status = 'active'
  LIMIT 1;

  IF v_mem_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT ARRAY_AGG(r.role_key)
  INTO v_role_keys
  FROM public.membership_role_assignments mra
  JOIN public.organization_roles r ON r.id = mra.role_id
  WHERE mra.organization_id = p_org_id
    AND mra.membership_id = v_mem_id;

  IF v_role_keys IS NULL OR array_length(v_role_keys, 1) IS NULL THEN
    v_role_keys := ARRAY[
      CASE
        WHEN v_legacy_role = 'owner' THEN 'org_owner'
        WHEN v_legacy_role = 'admin' THEN 'org_admin'
        ELSE 'member'
      END
    ];
  END IF;

  v_is_org_wide := ('org_owner' = ANY(v_role_keys) OR 'org_admin' = ANY(v_role_keys));
  v_is_dept_admin := ('dept_admin' = ANY(v_role_keys));
  v_is_manager := ('manager' = ANY(v_role_keys));

  -- Org-wide owners/admins can view/access all org RI runs subject to uoam_can_access_record
  IF v_is_org_wide THEN
    RETURN true;
  END IF;

  -- Explicit record_access_shares overrides scope ceiling strictly for explicitly shared targets
  IF p_run_id IS NOT NULL THEN
    SELECT ras.access_level
    INTO v_share_level
    FROM public.record_access_shares ras
    WHERE ras.organization_id = p_org_id
      AND ras.resource_type = 'ri_analysis_run'
      AND ras.resource_id = p_run_id
      AND ras.target_membership_id = v_mem_id
    LIMIT 1;

    IF (v_mode = 'view' AND v_share_level IN ('view', 'edit'))
       OR (v_mode = 'edit' AND v_share_level = 'edit') THEN
      RETURN true;
    END IF;
  END IF;

  -- Non-org-wide users can NEVER read/access an 'organization'-scoped executive RI run
  IF v_scope = 'organization' THEN
    RETURN false;
  END IF;

  -- 'unit_subtree' runs require dept_admin (cannot be read by lower-scope manager or member)
  IF v_scope = 'unit_subtree' THEN
    IF NOT v_is_dept_admin THEN
      RETURN false;
    END IF;

    IF v_target_unit_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.organization_units ou
        JOIN public.organization_unit_closure ouc
          ON ouc.organization_id = p_org_id
         AND ouc.ancestor_unit_id = ou.id
        WHERE ou.organization_id = p_org_id
          AND ou.status = 'active'
          AND (ou.manager_membership_id = v_mem_id OR ou.id = v_mem_unit_id)
          AND ouc.descendant_unit_id = v_target_unit_id
      ) INTO v_in_unit_subtree;

      RETURN v_in_unit_subtree;
    END IF;

    v_is_owner := (p_owner_membership_id IS NOT NULL AND p_owner_membership_id = v_mem_id);
    RETURN v_is_owner;
  END IF;

  -- 'reporting_subtree' runs require manager or dept_admin covering the scope membership
  IF v_scope = 'reporting_subtree' THEN
    IF NOT (v_is_manager OR v_is_dept_admin) THEN
      RETURN false;
    END IF;

    v_is_owner := (v_target_mem_id IS NOT NULL AND v_target_mem_id = v_mem_id);
    IF v_is_owner THEN
      RETURN true;
    END IF;

    IF v_target_mem_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.membership_reporting_closure mrc
        WHERE mrc.organization_id = p_org_id
          AND mrc.ancestor_membership_id = v_mem_id
          AND mrc.descendant_membership_id = v_target_mem_id
      ) INTO v_is_reporting_desc;

      IF v_is_reporting_desc THEN
        RETURN true;
      END IF;
    END IF;

    IF v_is_dept_admin AND v_target_unit_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.organization_units ou
        JOIN public.organization_unit_closure ouc
          ON ouc.organization_id = p_org_id
         AND ouc.ancestor_unit_id = ou.id
        WHERE ou.organization_id = p_org_id
          AND ou.status = 'active'
          AND (ou.manager_membership_id = v_mem_id OR ou.id = v_mem_unit_id)
          AND ouc.descendant_unit_id = v_target_unit_id
      ) INTO v_in_unit_subtree;

      RETURN v_in_unit_subtree;
    END IF;

    RETURN false;
  END IF;

  -- 'personal' runs follow uoam_can_access_record (already verified above)
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_can_access_ri_run_row(UUID, UUID, UUID, UUID, UUID, TEXT, UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.uoam_can_access_ri_run_row(UUID, UUID, UUID, UUID, UUID, TEXT, UUID, UUID, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.uoam_can_access_ri_run(
  p_run_id UUID,
  p_access_mode TEXT DEFAULT 'view'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row RECORD;
BEGIN
  IF p_run_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT id, org_id, owner_membership_id, organizational_unit_id, created_by,
         scope_type, scope_unit_id, scope_membership_id
  INTO v_row
  FROM public.ri_analysis_runs
  WHERE id = p_run_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  RETURN public.uoam_can_access_ri_run_row(
    v_row.org_id,
    v_row.owner_membership_id,
    v_row.organizational_unit_id,
    v_row.created_by,
    v_row.id,
    v_row.scope_type,
    v_row.scope_unit_id,
    v_row.scope_membership_id,
    p_access_mode
  );
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_can_access_ri_run(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.uoam_can_access_ri_run(UUID, TEXT) TO authenticated, service_role;

-- Update ri_analysis_runs policies to use uoam_can_access_ri_run_row
DROP POLICY IF EXISTS "UOAM select ri_analysis_runs" ON public.ri_analysis_runs;
CREATE POLICY "UOAM select ri_analysis_runs"
  ON public.ri_analysis_runs FOR SELECT TO authenticated
  USING (
    public.uoam_can_access_ri_run_row(
      org_id, owner_membership_id, organizational_unit_id, created_by, id,
      scope_type, scope_unit_id, scope_membership_id, 'view'
    )
  );

DROP POLICY IF EXISTS "UOAM update ri_analysis_runs" ON public.ri_analysis_runs;
CREATE POLICY "UOAM update ri_analysis_runs"
  ON public.ri_analysis_runs FOR UPDATE TO authenticated
  USING (
    public.uoam_can_access_ri_run_row(
      org_id, owner_membership_id, organizational_unit_id, created_by, id,
      scope_type, scope_unit_id, scope_membership_id, 'edit'
    )
  )
  WITH CHECK (
    public.uoam_can_access_ri_run_row(
      org_id, owner_membership_id, organizational_unit_id, created_by, id,
      scope_type, scope_unit_id, scope_membership_id, 'edit'
    )
  );

DROP POLICY IF EXISTS "UOAM delete ri_analysis_runs" ON public.ri_analysis_runs;
CREATE POLICY "UOAM delete ri_analysis_runs"
  ON public.ri_analysis_runs FOR DELETE TO authenticated
  USING (
    public.uoam_can_access_ri_run_row(
      org_id, owner_membership_id, organizational_unit_id, created_by, id,
      scope_type, scope_unit_id, scope_membership_id, 'delete'
    )
  );

-- ------------------------------------------------------------------------------
-- 3. UNIFIED ENGINE ACCESS VALIDATION RPC: can_access_revos_record
--    Used by Pipeline Assessment, Lead Qualification, GTMOS, and RI engines/UI
--    to validate reads vs edits vs deletes consistently against DB truth.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_access_revos_record(
  p_resource_type TEXT,
  p_resource_id UUID,
  p_access_mode TEXT DEFAULT 'view',
  p_organization_id UUID DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_type TEXT := LOWER(COALESCE(TRIM(p_resource_type), ''));
  v_mode TEXT := LOWER(COALESCE(NULLIF(TRIM(p_access_mode), ''), 'view'));
  v_row RECORD;
BEGIN
  IF auth.uid() IS NULL OR p_resource_id IS NULL THEN
    RETURN false;
  END IF;

  IF v_mode NOT IN ('view', 'edit', 'delete') THEN
    RETURN false;
  END IF;

  IF v_type = 'gtmos_strategy' THEN
    SELECT id, org_id, owner_membership_id, organizational_unit_id, creator_id AS created_by
    INTO v_row
    FROM public.revos_gtmos_strategies
    WHERE id = p_resource_id;

    IF NOT FOUND THEN RETURN false; END IF;
    IF p_organization_id IS NOT NULL AND v_row.org_id IS DISTINCT FROM p_organization_id THEN
      RETURN false;
    END IF;
    RETURN public.uoam_can_access_record(
      v_row.org_id, v_row.owner_membership_id, v_row.organizational_unit_id,
      v_row.created_by, 'gtmos_strategy', v_row.id, v_mode
    );

  ELSIF v_type = 'mql_campaign' THEN
    SELECT id, org_id, owner_membership_id, organizational_unit_id, created_by
    INTO v_row
    FROM public.mql_campaigns
    WHERE id = p_resource_id;

    IF NOT FOUND THEN RETURN false; END IF;
    IF p_organization_id IS NOT NULL AND v_row.org_id IS DISTINCT FROM p_organization_id THEN
      RETURN false;
    END IF;
    RETURN public.uoam_can_access_record(
      v_row.org_id, v_row.owner_membership_id, v_row.organizational_unit_id,
      v_row.created_by, 'mql_campaign', v_row.id, v_mode
    );

  ELSIF v_type = 'mql_lead' THEN
    SELECT id, org_id
    INTO v_row
    FROM public.mql_leads
    WHERE id = p_resource_id;

    IF NOT FOUND THEN RETURN false; END IF;
    IF p_organization_id IS NOT NULL AND v_row.org_id IS DISTINCT FROM p_organization_id THEN
      RETURN false;
    END IF;
    RETURN public.uoam_can_access_mql_lead(v_row.id, v_mode);

  ELSIF v_type = 'opportunity' THEN
    SELECT id, org_id
    INTO v_row
    FROM public.opportunities
    WHERE id = p_resource_id;

    IF NOT FOUND THEN RETURN false; END IF;
    IF p_organization_id IS NOT NULL AND v_row.org_id IS DISTINCT FROM p_organization_id THEN
      RETURN false;
    END IF;
    RETURN public.uoam_can_access_opportunity(v_row.id, v_mode);

  ELSIF v_type = 'pipeline_opportunity' THEN
    SELECT id, org_id, owner_membership_id, organizational_unit_id, created_by
    INTO v_row
    FROM public.pipeline_opportunities
    WHERE id = p_resource_id;

    IF NOT FOUND THEN RETURN false; END IF;
    IF p_organization_id IS NOT NULL AND v_row.org_id IS DISTINCT FROM p_organization_id THEN
      RETURN false;
    END IF;
    RETURN public.uoam_can_access_record(
      v_row.org_id, v_row.owner_membership_id, v_row.organizational_unit_id,
      v_row.created_by, 'pipeline_opportunity', v_row.id, v_mode
    );

  ELSIF v_type = 'ri_analysis_run' THEN
    SELECT id, org_id
    INTO v_row
    FROM public.ri_analysis_runs
    WHERE id = p_resource_id;

    IF NOT FOUND THEN RETURN false; END IF;
    IF p_organization_id IS NOT NULL AND v_row.org_id IS DISTINCT FROM p_organization_id THEN
      RETURN false;
    END IF;
    RETURN public.uoam_can_access_ri_run(v_row.id, v_mode);
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.can_access_revos_record(TEXT, UUID, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_revos_record(TEXT, UUID, TEXT, UUID) TO authenticated, service_role;
