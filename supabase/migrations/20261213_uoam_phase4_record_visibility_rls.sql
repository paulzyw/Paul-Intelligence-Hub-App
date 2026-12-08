-- ==============================================================================
-- Migration: 20261213_uoam_phase4_record_visibility_rls.sql
-- Phase 4: Hierarchical Business Record Visibility, Ownership Reassignment,
--          Explicit Project/Opportunity Sharing & Per-Organization RLS Cutover
-- Dependencies:
--   - 20261210_uoam_phase1_foundation.sql
--   - 20261211_uoam_phase2_entitlements_quotas.sql
--   - 20261212_uoam_phase3_hierarchy_membership.sql
--
-- Design Guarantees:
--   1. Zero Anonymous Access: anon revoked on all private RevOS business & UOAM tables.
--   2. Zero Cross-Organization Access & Zero Super Admin Bypass:
--      No user (including super_admin / revos_admin) may read or mutate records
--      in an organization unless holding an ACTIVE organization_memberships row
--      in that exact organization.
--   3. Locked V1 Permission & Visibility Matrix:
--      - org_owner / org_admin: full organization visibility, edit, delete, reassign, share.
--      - dept_admin: unit subtree visibility (organization_unit_closure), reassign, share,
--        edit/delete owned + explicitly 'edit'-shared records.
--      - manager: READ-ONLY reporting subtree visibility (membership_reporting_closure),
--        can reassign owner_membership_id within subtree, CANNOT edit or delete
--        subordinate records unless explicitly granted 'edit' in record_access_shares.
--      - member: own records (owner_membership_id) + explicitly shared records
--        ('view' or 'edit' in record_access_shares).
--   4. Child Tables inherit authorization from parent root record via non-recursive
--      SECURITY DEFINER functions (preventing PostgreSQL RLS recursion).
--   5. Reassignment updates owner_membership_id & organizational_unit_id while
--      preserving historical created_by / creator_id untouched.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ALIGN REMAINING BUSINESS / STANDALONE TABLES WITH UOAM OWNERSHIP COLUMNS
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'mql_sql_promotions',
    'sql_opportunity_promotions',
    'opportunity_promotions',
    'qualification_executive_insights',
    'ri_actions',
    'pipeline_dashboard_kpi_metrics',
    'pipeline_revenue_intelligence_reports'
  ]
  LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      EXECUTE format(
        'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL;',
        v_tbl
      );
      EXECUTE format(
        'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS owner_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL;',
        v_tbl
      );
      EXECUTE format(
        'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL;',
        v_tbl
      );
      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS %I ON public.%I(org_id, owner_membership_id);',
        'idx_' || v_tbl || '_org_owner',
        v_tbl
      );
    END IF;
  END LOOP;
END $$;

-- Helpful indexes for Phase 4 visibility & sharing lookups
CREATE INDEX IF NOT EXISTS idx_record_access_shares_resource
  ON public.record_access_shares(organization_id, resource_type, resource_id, target_membership_id);

CREATE INDEX IF NOT EXISTS idx_revos_gtmos_strategies_unit
  ON public.revos_gtmos_strategies(org_id, organizational_unit_id);

CREATE INDEX IF NOT EXISTS idx_mql_campaigns_unit
  ON public.mql_campaigns(org_id, organizational_unit_id);

CREATE INDEX IF NOT EXISTS idx_mql_leads_unit
  ON public.mql_leads(org_id, organizational_unit_id);

CREATE INDEX IF NOT EXISTS idx_opportunities_unit
  ON public.opportunities(org_id, organizational_unit_id);

CREATE INDEX IF NOT EXISTS idx_pipeline_opportunities_unit
  ON public.pipeline_opportunities(org_id, organizational_unit_id);

CREATE INDEX IF NOT EXISTS idx_ri_analysis_runs_unit
  ON public.ri_analysis_runs(org_id, organizational_unit_id);

-- Upgrade sync_revos_record_org_defaults() so user_id text columns & child defaults also resolve cleanly
CREATE OR REPLACE FUNCTION public.sync_revos_record_org_defaults()
RETURNS TRIGGER AS $$
DECLARE
  v_user_id UUID;
  v_org_id UUID;
  v_membership_id UUID;
  v_unit_id UUID;
  v_row JSONB;
  v_raw_uid TEXT;
BEGIN
  v_row := to_jsonb(NEW);
  v_raw_uid := NULLIF(TRIM(COALESCE(
    v_row->>'created_by',
    v_row->>'creator_id',
    CASE WHEN (v_row->>'user_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         THEN v_row->>'user_id' ELSE NULL END,
    ''
  )), '');

  v_user_id := COALESCE(v_raw_uid::uuid, auth.uid());

  IF NEW.org_id IS NULL AND v_row ? 'organization_id' AND NULLIF(v_row->>'organization_id', '') IS NOT NULL THEN
    NEW.org_id := (v_row->>'organization_id')::uuid;
  END IF;

  IF NEW.org_id IS NULL AND v_user_id IS NOT NULL THEN
    SELECT rp.org_id INTO v_org_id
    FROM public.revos_profiles rp
    WHERE rp.id = v_user_id;
    NEW.org_id := v_org_id;
  END IF;

  IF NEW.org_id IS NOT NULL AND v_user_id IS NOT NULL AND (NEW.owner_membership_id IS NULL OR NEW.organizational_unit_id IS NULL) THEN
    SELECT om.id, om.organizational_unit_id
    INTO v_membership_id, v_unit_id
    FROM public.organization_memberships om
    WHERE om.organization_id = NEW.org_id
      AND om.user_id = v_user_id
      AND om.status = 'active'
    ORDER BY om.created_at ASC
    LIMIT 1;

    IF NEW.owner_membership_id IS NULL THEN
      NEW.owner_membership_id := v_membership_id;
    END IF;
    IF NEW.organizational_unit_id IS NULL THEN
      NEW.organizational_unit_id := v_unit_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DO $$
DECLARE
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'mql_sql_promotions',
    'sql_opportunity_promotions',
    'opportunity_promotions',
    'qualification_executive_insights',
    'ri_actions',
    'pipeline_dashboard_kpi_metrics',
    'pipeline_revenue_intelligence_reports'
  ]
  LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_sync_org_defaults_%I ON public.%I;', v_tbl, v_tbl);
      EXECUTE format(
        'CREATE TRIGGER trg_sync_org_defaults_%I BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sync_revos_record_org_defaults();',
        v_tbl, v_tbl
      );
    END IF;
  END LOOP;
END $$;

-- Backfill org_id & owner_membership_id & unit on newly extended standalone tables
DO $$
BEGIN
  IF to_regclass('public.mql_sql_promotions') IS NOT NULL THEN
    UPDATE public.mql_sql_promotions t
    SET
      org_id = COALESCE(t.org_id, rp.org_id),
      owner_membership_id = COALESCE(t.owner_membership_id, om.id),
      organizational_unit_id = COALESCE(t.organizational_unit_id, om.organizational_unit_id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE t.created_by = rp.id
      AND (t.org_id IS NULL OR t.owner_membership_id IS NULL);
  END IF;

  IF to_regclass('public.sql_opportunity_promotions') IS NOT NULL THEN
    UPDATE public.sql_opportunity_promotions t
    SET
      org_id = COALESCE(t.org_id, rp.org_id),
      owner_membership_id = COALESCE(t.owner_membership_id, om.id),
      organizational_unit_id = COALESCE(t.organizational_unit_id, om.organizational_unit_id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE t.created_by = rp.id
      AND (t.org_id IS NULL OR t.owner_membership_id IS NULL);
  END IF;

  IF to_regclass('public.opportunity_promotions') IS NOT NULL THEN
    UPDATE public.opportunity_promotions t
    SET
      org_id = COALESCE(t.org_id, rp.org_id),
      owner_membership_id = COALESCE(t.owner_membership_id, om.id),
      organizational_unit_id = COALESCE(t.organizational_unit_id, om.organizational_unit_id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE t.created_by = rp.id
      AND (t.org_id IS NULL OR t.owner_membership_id IS NULL);
  END IF;

  IF to_regclass('public.qualification_executive_insights') IS NOT NULL THEN
    UPDATE public.qualification_executive_insights t
    SET
      org_id = COALESCE(t.org_id, rp.org_id),
      owner_membership_id = COALESCE(t.owner_membership_id, om.id),
      organizational_unit_id = COALESCE(t.organizational_unit_id, om.organizational_unit_id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE t.created_by = rp.id
      AND (t.org_id IS NULL OR t.owner_membership_id IS NULL);
  END IF;

  IF to_regclass('public.ri_actions') IS NOT NULL THEN
    UPDATE public.ri_actions t
    SET
      org_id = COALESCE(t.org_id, r.org_id),
      owner_membership_id = COALESCE(t.owner_membership_id, r.owner_membership_id),
      organizational_unit_id = COALESCE(t.organizational_unit_id, r.organizational_unit_id)
    FROM public.ri_analysis_runs r
    WHERE t.run_id = r.id
      AND (t.org_id IS NULL OR t.owner_membership_id IS NULL OR t.organizational_unit_id IS NULL);

    UPDATE public.ri_actions t
    SET
      org_id = COALESCE(t.org_id, rp.org_id),
      owner_membership_id = COALESCE(t.owner_membership_id, om.id),
      organizational_unit_id = COALESCE(t.organizational_unit_id, om.organizational_unit_id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE t.created_by = rp.id
      AND (t.org_id IS NULL OR t.owner_membership_id IS NULL);
  END IF;

  IF to_regclass('public.pipeline_dashboard_kpi_metrics') IS NOT NULL THEN
    UPDATE public.pipeline_dashboard_kpi_metrics t
    SET
      org_id = COALESCE(t.org_id, rp.org_id),
      owner_membership_id = COALESCE(t.owner_membership_id, om.id),
      organizational_unit_id = COALESCE(t.organizational_unit_id, om.organizational_unit_id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE t.created_by = rp.id
      AND (t.org_id IS NULL OR t.owner_membership_id IS NULL);
  END IF;

  IF to_regclass('public.pipeline_revenue_intelligence_reports') IS NOT NULL THEN
    UPDATE public.pipeline_revenue_intelligence_reports t
    SET
      org_id = COALESCE(t.org_id, rp.org_id),
      owner_membership_id = COALESCE(t.owner_membership_id, om.id),
      organizational_unit_id = COALESCE(t.organizational_unit_id, om.organizational_unit_id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE t.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND t.user_id::uuid = rp.id
      AND (t.org_id IS NULL OR t.owner_membership_id IS NULL);
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 2. NON-RECURSIVE SECURITY DEFINER AUTHORIZATION FUNCTIONS
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.uoam_user_has_permission(
  p_organization_id UUID,
  p_user_id UUID,
  p_permission_key TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mem_id UUID;
  v_legacy_role TEXT;
  v_has_perm BOOLEAN := false;
BEGIN
  IF p_organization_id IS NULL OR p_user_id IS NULL OR COALESCE(TRIM(p_permission_key), '') = '' THEN
    RETURN false;
  END IF;

  -- Active organization & active membership mandatory (no super_admin bypass)
  SELECT om.id, om.membership_role
  INTO v_mem_id, v_legacy_role
  FROM public.organizations o
  JOIN public.organization_memberships om
    ON om.organization_id = o.id
  WHERE o.id = p_organization_id
    AND o.status = 'active'
    AND om.user_id = p_user_id
    AND om.status = 'active'
  LIMIT 1;

  IF v_mem_id IS NULL THEN
    RETURN false;
  END IF;

  -- Check explicitly assigned role(s) first
  IF EXISTS (
    SELECT 1
    FROM public.membership_role_assignments mra
    WHERE mra.organization_id = p_organization_id
      AND mra.membership_id = v_mem_id
  ) THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.membership_role_assignments mra
      JOIN public.organization_role_permissions orp
        ON orp.role_id = mra.role_id
      JOIN public.permissions p
        ON p.id = orp.permission_id
      WHERE mra.organization_id = p_organization_id
        AND mra.membership_id = v_mem_id
        AND p.permission_key = p_permission_key
    ) INTO v_has_perm;

    RETURN COALESCE(v_has_perm, false);
  END IF;

  -- Fallback via legacy membership_role -> system role template
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_roles r
    JOIN public.organization_role_permissions orp
      ON orp.role_id = r.id
    JOIN public.permissions p
      ON p.id = orp.permission_id
    WHERE r.organization_id IS NULL
      AND r.role_key = CASE
        WHEN v_legacy_role = 'owner' THEN 'org_owner'
        WHEN v_legacy_role = 'admin' THEN 'org_admin'
        ELSE 'member'
      END
      AND p.permission_key = p_permission_key
  ) INTO v_has_perm;

  RETURN COALESCE(v_has_perm, false);
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_user_has_permission(UUID, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.uoam_user_has_permission(UUID, UUID, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.uoam_can_insert_in_org(
  p_organization_id UUID,
  p_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_organization_id IS NULL OR p_user_id IS NULL THEN
    RETURN false;
  END IF;

  RETURN public.uoam_user_has_permission(p_organization_id, p_user_id, 'revenue_record.create');
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_can_insert_in_org(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.uoam_can_insert_in_org(UUID, UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.uoam_can_access_record(
  p_org_id UUID,
  p_owner_membership_id UUID,
  p_record_unit_id UUID,
  p_created_by UUID,
  p_resource_type TEXT,
  p_resource_id UUID,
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
  v_mem_id UUID;
  v_mem_unit_id UUID;
  v_legacy_role TEXT;
  v_role_keys TEXT[];
  v_is_org_wide BOOLEAN := false;
  v_is_dept_admin BOOLEAN := false;
  v_is_manager BOOLEAN := false;
  v_is_owner BOOLEAN := false;
  v_share_level TEXT := NULL;
  v_effective_record_unit_id UUID := p_record_unit_id;
  v_in_unit_subtree BOOLEAN := false;
  v_is_reporting_descendant BOOLEAN := false;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN false;
  END IF;

  IF v_mode NOT IN ('view', 'edit', 'delete') THEN
    RETURN false;
  END IF;

  -- Legacy / unscoped fallback when org_id is NULL: strict creator-only isolation, zero cross-user access
  IF p_org_id IS NULL THEN
    RETURN (p_created_by IS NOT NULL AND p_created_by = v_user_id);
  END IF;

  -- Active organization & active membership mandatory (no cross-org, no super_admin bypass)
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

  -- Resolve V1 role keys assigned to caller in this organization
  SELECT ARRAY_AGG(r.role_key)
  INTO v_role_keys
  FROM public.membership_role_assignments mra
  JOIN public.organization_roles r
    ON r.id = mra.role_id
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

  -- Authoritative owner check:
  -- Once owner_membership_id is stamped/reassigned, ownership tracks owner_membership_id
  -- while historical created_by stays preserved for audit lineage.
  v_is_owner := (
    (p_owner_membership_id IS NOT NULL AND p_owner_membership_id = v_mem_id)
    OR (p_owner_membership_id IS NULL AND p_created_by IS NOT NULL AND p_created_by = v_user_id)
  );

  -- Explicit record share lookup (strictly within same organization & targeting caller's membership)
  IF p_resource_id IS NOT NULL AND COALESCE(TRIM(p_resource_type), '') <> '' THEN
    SELECT ras.access_level
    INTO v_share_level
    FROM public.record_access_shares ras
    WHERE ras.organization_id = p_org_id
      AND ras.resource_type = p_resource_type
      AND ras.resource_id = p_resource_id
      AND ras.target_membership_id = v_mem_id
    LIMIT 1;
  END IF;

  -- 1. Owner permissions
  IF v_is_owner THEN
    IF v_mode = 'view' THEN
      RETURN true;
    ELSIF v_mode = 'edit' THEN
      RETURN (
        public.uoam_user_has_permission(p_org_id, v_user_id, 'revenue_record.update_owned')
        OR public.uoam_user_has_permission(p_org_id, v_user_id, 'revenue_record.update_all')
      );
    ELSIF v_mode = 'delete' THEN
      RETURN (
        public.uoam_user_has_permission(p_org_id, v_user_id, 'revenue_record.delete_owned')
        OR public.uoam_user_has_permission(p_org_id, v_user_id, 'revenue_record.delete_all')
      );
    END IF;
  END IF;

  -- 2. Organization Owner / Organization Admin: org-wide access
  IF v_is_org_wide THEN
    IF v_mode = 'view' THEN
      RETURN public.uoam_user_has_permission(p_org_id, v_user_id, 'revenue_record.view');
    ELSIF v_mode = 'edit' THEN
      RETURN public.uoam_user_has_permission(p_org_id, v_user_id, 'revenue_record.update_all');
    ELSIF v_mode = 'delete' THEN
      RETURN public.uoam_user_has_permission(p_org_id, v_user_id, 'revenue_record.delete_all');
    END IF;
  END IF;

  -- 3. Explicit Share check for edit/view (non-owners can NEVER delete unless org-wide delete_all)
  IF v_mode = 'edit' AND v_share_level = 'edit' THEN
    RETURN true;
  END IF;

  IF v_mode = 'view' AND v_share_level IN ('view', 'edit') THEN
    RETURN true;
  END IF;

  IF v_mode <> 'view' THEN
    -- For dept_admin, manager (without 'edit' share), and member (without 'edit' share):
    -- Read-only descendant / peer visibility NEVER confers edit or delete rights.
    RETURN false;
  END IF;

  -- 4. Department Admin subtree view visibility
  IF v_is_dept_admin THEN
    IF v_effective_record_unit_id IS NULL AND p_owner_membership_id IS NOT NULL THEN
      SELECT om_own.organizational_unit_id
      INTO v_effective_record_unit_id
      FROM public.organization_memberships om_own
      WHERE om_own.id = p_owner_membership_id
        AND om_own.organization_id = p_org_id;
    END IF;

    IF v_effective_record_unit_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.organization_units ou
        JOIN public.organization_unit_closure ouc
          ON ouc.organization_id = p_org_id
         AND ouc.ancestor_unit_id = ou.id
        WHERE ou.organization_id = p_org_id
          AND ou.status = 'active'
          AND (ou.manager_membership_id = v_mem_id OR ou.id = v_mem_unit_id)
          AND ouc.descendant_unit_id = v_effective_record_unit_id
      ) INTO v_in_unit_subtree;

      IF v_in_unit_subtree THEN
        RETURN true;
      END IF;
    END IF;
  END IF;

  -- 5. Manager read-only reporting descendant visibility (strictly within reporting closure)
  IF v_is_manager OR v_is_dept_admin THEN
    IF p_owner_membership_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.membership_reporting_closure mrc
        WHERE mrc.organization_id = p_org_id
          AND mrc.ancestor_membership_id = v_mem_id
          AND mrc.descendant_membership_id = p_owner_membership_id
          AND mrc.depth >= 1
      ) INTO v_is_reporting_descendant;

      IF v_is_reporting_descendant THEN
        RETURN true;
      END IF;
    END IF;
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_can_access_record(UUID, UUID, UUID, UUID, TEXT, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.uoam_can_access_record(UUID, UUID, UUID, UUID, TEXT, UUID, TEXT) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 3. PARENT-LOOKUP WRAPPER HELPERS FOR CHILD TABLES (NON-RECURSIVE)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.uoam_can_access_mql_campaign(
  p_campaign_id UUID,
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
  IF p_campaign_id IS NULL THEN RETURN false; END IF;
  SELECT id, org_id, owner_membership_id, organizational_unit_id, created_by
  INTO v_row
  FROM public.mql_campaigns
  WHERE id = p_campaign_id;
  IF NOT FOUND THEN RETURN false; END IF;
  RETURN public.uoam_can_access_record(
    v_row.org_id, v_row.owner_membership_id, v_row.organizational_unit_id,
    v_row.created_by, 'mql_campaign', v_row.id, p_access_mode
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.uoam_can_access_mql_lead(
  p_lead_id UUID,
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
  IF p_lead_id IS NULL THEN RETURN false; END IF;
  SELECT id, campaign_id, org_id, owner_membership_id, organizational_unit_id, created_by
  INTO v_row
  FROM public.mql_leads
  WHERE id = p_lead_id;
  IF NOT FOUND THEN RETURN false; END IF;

  IF public.uoam_can_access_record(
    v_row.org_id, v_row.owner_membership_id, v_row.organizational_unit_id,
    v_row.created_by, 'mql_lead', v_row.id, p_access_mode
  ) THEN
    RETURN true;
  END IF;

  -- If parent campaign was explicitly shared in record_access_shares, inherit campaign share cleanly
  IF v_row.campaign_id IS NOT NULL AND v_row.org_id IS NOT NULL THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.record_access_shares ras
      JOIN public.organization_memberships om
        ON om.id = ras.target_membership_id
       AND om.organization_id = ras.organization_id
      WHERE ras.organization_id = v_row.org_id
        AND ras.resource_type = 'mql_campaign'
        AND ras.resource_id = v_row.campaign_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
        AND (
          (p_access_mode = 'view' AND ras.access_level IN ('view', 'edit'))
          OR (p_access_mode = 'edit' AND ras.access_level = 'edit')
        )
    );
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.uoam_can_access_opportunity(
  p_opportunity_id UUID,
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
  IF p_opportunity_id IS NULL THEN RETURN false; END IF;
  SELECT id, org_id, owner_membership_id, organizational_unit_id, created_by
  INTO v_row
  FROM public.opportunities
  WHERE id = p_opportunity_id;
  IF NOT FOUND THEN RETURN false; END IF;
  RETURN public.uoam_can_access_record(
    v_row.org_id, v_row.owner_membership_id, v_row.organizational_unit_id,
    v_row.created_by, 'opportunity', v_row.id, p_access_mode
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.uoam_can_access_sql_assessment(
  p_assessment_id UUID,
  p_access_mode TEXT DEFAULT 'view'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_opp_id UUID;
BEGIN
  IF p_assessment_id IS NULL THEN RETURN false; END IF;
  SELECT opportunity_id INTO v_opp_id
  FROM public.sql_assessments
  WHERE id = p_assessment_id;
  IF v_opp_id IS NULL THEN RETURN false; END IF;
  RETURN public.uoam_can_access_opportunity(v_opp_id, p_access_mode);
END;
$$;

CREATE OR REPLACE FUNCTION public.uoam_can_access_oq_session(
  p_session_id UUID,
  p_access_mode TEXT DEFAULT 'view'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_opp_id UUID;
BEGIN
  IF p_session_id IS NULL THEN RETURN false; END IF;
  SELECT opportunity_id INTO v_opp_id
  FROM public.opportunity_qualification_sessions
  WHERE id = p_session_id;
  IF v_opp_id IS NULL THEN RETURN false; END IF;
  RETURN public.uoam_can_access_opportunity(v_opp_id, p_access_mode);
END;
$$;

CREATE OR REPLACE FUNCTION public.uoam_can_access_pipeline(
  p_pipeline_id TEXT,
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
  IF COALESCE(TRIM(p_pipeline_id), '') = '' THEN RETURN false; END IF;
  SELECT id, org_id, owner_membership_id, organizational_unit_id, created_by
  INTO v_row
  FROM public.pipeline_opportunities
  WHERE pipeline_id = p_pipeline_id;
  IF NOT FOUND THEN RETURN false; END IF;
  RETURN public.uoam_can_access_record(
    v_row.org_id, v_row.owner_membership_id, v_row.organizational_unit_id,
    v_row.created_by, 'pipeline_opportunity', v_row.id, p_access_mode
  );
END;
$$;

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
  IF p_run_id IS NULL THEN RETURN false; END IF;
  SELECT id, org_id, owner_membership_id, organizational_unit_id, created_by
  INTO v_row
  FROM public.ri_analysis_runs
  WHERE id = p_run_id;
  IF NOT FOUND THEN RETURN false; END IF;
  RETURN public.uoam_can_access_record(
    v_row.org_id, v_row.owner_membership_id, v_row.organizational_unit_id,
    v_row.created_by, 'ri_analysis_run', v_row.id, p_access_mode
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.uoam_can_access_ri_action(
  p_action_uid TEXT,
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
  IF COALESCE(TRIM(p_action_uid), '') = '' THEN RETURN false; END IF;
  SELECT id, run_id, org_id, owner_membership_id, organizational_unit_id, created_by
  INTO v_row
  FROM public.ri_actions
  WHERE action_uid = p_action_uid;
  IF NOT FOUND THEN RETURN false; END IF;

  IF v_row.run_id IS NOT NULL AND public.uoam_can_access_ri_run(v_row.run_id, p_access_mode) THEN
    RETURN true;
  END IF;

  RETURN public.uoam_can_access_record(
    v_row.org_id, v_row.owner_membership_id, v_row.organizational_unit_id,
    v_row.created_by, 'ri_action', v_row.id, p_access_mode
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.uoam_can_access_ri_insight(
  p_insight_uid TEXT,
  p_access_mode TEXT DEFAULT 'view'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_run_id UUID;
BEGIN
  IF COALESCE(TRIM(p_insight_uid), '') = '' THEN RETURN false; END IF;
  SELECT run_id INTO v_run_id
  FROM public.ri_insights
  WHERE insight_uid = p_insight_uid;
  IF v_run_id IS NULL THEN RETURN false; END IF;
  RETURN public.uoam_can_access_ri_run(v_run_id, p_access_mode);
END;
$$;

CREATE OR REPLACE FUNCTION public.uoam_can_view_share_row(
  p_organization_id UUID,
  p_resource_type TEXT,
  p_resource_id UUID,
  p_target_membership_id UUID,
  p_granted_by_membership_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_caller_mem_id UUID;
BEGIN
  IF v_user_id IS NULL OR p_organization_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT om.id INTO v_caller_mem_id
  FROM public.organizations o
  JOIN public.organization_memberships om ON om.organization_id = o.id
  WHERE o.id = p_organization_id
    AND o.status = 'active'
    AND om.user_id = v_user_id
    AND om.status = 'active'
  LIMIT 1;

  IF v_caller_mem_id IS NULL THEN
    RETURN false;
  END IF;

  IF v_caller_mem_id = p_target_membership_id OR v_caller_mem_id = p_granted_by_membership_id THEN
    RETURN true;
  END IF;

  IF public.uoam_user_has_permission(p_organization_id, v_user_id, 'revenue_record.update_all') THEN
    RETURN true;
  END IF;

  IF p_resource_type = 'gtmos_strategy' THEN
    RETURN EXISTS (
      SELECT 1 FROM public.revos_gtmos_strategies r
      WHERE r.id = p_resource_id AND r.org_id = p_organization_id
        AND public.uoam_can_access_record(r.org_id, r.owner_membership_id, r.organizational_unit_id, r.creator_id, 'gtmos_strategy', r.id, 'view')
    );
  ELSIF p_resource_type = 'mql_campaign' THEN
    RETURN public.uoam_can_access_mql_campaign(p_resource_id, 'view');
  ELSIF p_resource_type = 'mql_lead' THEN
    RETURN public.uoam_can_access_mql_lead(p_resource_id, 'view');
  ELSIF p_resource_type = 'opportunity' THEN
    RETURN public.uoam_can_access_opportunity(p_resource_id, 'view');
  ELSIF p_resource_type = 'pipeline_opportunity' THEN
    RETURN EXISTS (
      SELECT 1 FROM public.pipeline_opportunities po
      WHERE po.id = p_resource_id AND po.org_id = p_organization_id
        AND public.uoam_can_access_record(po.org_id, po.owner_membership_id, po.organizational_unit_id, po.created_by, 'pipeline_opportunity', po.id, 'view')
    );
  ELSIF p_resource_type = 'ri_analysis_run' THEN
    RETURN public.uoam_can_access_ri_run(p_resource_id, 'view');
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.uoam_can_manage_share_row(
  p_organization_id UUID,
  p_resource_type TEXT,
  p_resource_id UUID,
  p_target_membership_id UUID,
  p_access_level TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_caller_mem_id UUID;
  v_target_active BOOLEAN := false;
  v_owner_mem_id UUID;
  v_created_by UUID;
  v_has_update_all BOOLEAN := false;
BEGIN
  IF v_user_id IS NULL OR p_organization_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT om.id INTO v_caller_mem_id
  FROM public.organizations o
  JOIN public.organization_memberships om ON om.organization_id = o.id
  WHERE o.id = p_organization_id
    AND o.status = 'active'
    AND om.user_id = v_user_id
    AND om.status = 'active'
  LIMIT 1;

  IF v_caller_mem_id IS NULL THEN
    RETURN false;
  END IF;

  -- Target must be an active member in the SAME organization
  SELECT EXISTS (
    SELECT 1 FROM public.organization_memberships tm
    WHERE tm.id = p_target_membership_id
      AND tm.organization_id = p_organization_id
      AND tm.status = 'active'
  ) INTO v_target_active;

  IF NOT v_target_active THEN
    RETURN false;
  END IF;

  v_has_update_all := public.uoam_user_has_permission(p_organization_id, v_user_id, 'revenue_record.update_all');

  IF p_resource_type = 'gtmos_strategy' THEN
    SELECT r.owner_membership_id, r.creator_id INTO v_owner_mem_id, v_created_by
    FROM public.revos_gtmos_strategies r WHERE r.id = p_resource_id AND r.org_id = p_organization_id;
  ELSIF p_resource_type = 'mql_campaign' THEN
    SELECT r.owner_membership_id, r.created_by INTO v_owner_mem_id, v_created_by
    FROM public.mql_campaigns r WHERE r.id = p_resource_id AND r.org_id = p_organization_id;
  ELSIF p_resource_type = 'mql_lead' THEN
    SELECT r.owner_membership_id, r.created_by INTO v_owner_mem_id, v_created_by
    FROM public.mql_leads r WHERE r.id = p_resource_id AND r.org_id = p_organization_id;
  ELSIF p_resource_type = 'opportunity' THEN
    SELECT r.owner_membership_id, r.created_by INTO v_owner_mem_id, v_created_by
    FROM public.opportunities r WHERE r.id = p_resource_id AND r.org_id = p_organization_id;
  ELSIF p_resource_type = 'pipeline_opportunity' THEN
    SELECT r.owner_membership_id, r.created_by INTO v_owner_mem_id, v_created_by
    FROM public.pipeline_opportunities r WHERE r.id = p_resource_id AND r.org_id = p_organization_id;
  ELSIF p_resource_type = 'ri_analysis_run' THEN
    SELECT r.owner_membership_id, r.created_by INTO v_owner_mem_id, v_created_by
    FROM public.ri_analysis_runs r WHERE r.id = p_resource_id AND r.org_id = p_organization_id;
  ELSE
    RETURN false;
  END IF;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Record owner or Org Owner/Admin can grant 'view' or 'edit'.
  -- Read-only Managers CANNOT self-escalate by granting 'edit' on subordinate records.
  IF (v_owner_mem_id IS NOT NULL AND v_owner_mem_id = v_caller_mem_id)
     OR (v_owner_mem_id IS NULL AND v_created_by = v_user_id)
     OR v_has_update_all THEN
    RETURN public.uoam_user_has_permission(p_organization_id, v_user_id, 'revenue_record.share');
  END IF;

  -- Ancestor/unit admin with 'view' access can share 'view' only (never escalate to 'edit')
  IF p_access_level = 'view' THEN
    RETURN public.uoam_can_access_record(p_organization_id, v_owner_mem_id, NULL, v_created_by, p_resource_type, p_resource_id, 'view')
       AND public.uoam_user_has_permission(p_organization_id, v_user_id, 'revenue_record.share');
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_can_access_mql_campaign(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.uoam_can_access_mql_lead(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.uoam_can_access_opportunity(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.uoam_can_access_sql_assessment(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.uoam_can_access_oq_session(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.uoam_can_access_pipeline(TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.uoam_can_access_ri_run(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.uoam_can_access_ri_action(TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.uoam_can_access_ri_insight(TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.uoam_can_view_share_row(UUID, TEXT, UUID, UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.uoam_can_manage_share_row(UUID, TEXT, UUID, UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.uoam_can_access_mql_campaign(UUID, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.uoam_can_access_mql_lead(UUID, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.uoam_can_access_opportunity(UUID, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.uoam_can_access_sql_assessment(UUID, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.uoam_can_access_oq_session(UUID, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.uoam_can_access_pipeline(TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.uoam_can_access_ri_run(UUID, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.uoam_can_access_ri_action(TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.uoam_can_access_ri_insight(TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.uoam_can_view_share_row(UUID, TEXT, UUID, UUID, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.uoam_can_manage_share_row(UUID, TEXT, UUID, UUID, TEXT) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 4. DIRECT UPDATE PROTECTION GUARD (PREVENT CROSS-ORG / UNAUTHORIZED OWNERSHIP TAMPERING)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.uoam_guard_record_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_can_reassign BOOLEAN := false;
BEGIN
  -- Service role / backend RPCs (v_user_id IS NULL) are trusted
  IF v_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Never allow moving records across organizations via direct client update
  IF OLD.org_id IS DISTINCT FROM NEW.org_id THEN
    RAISE EXCEPTION 'Forbidden: organization ownership (org_id) cannot be altered directly.';
  END IF;

  -- Direct ownership transfer requires active revenue_record.reassign permission
  IF OLD.owner_membership_id IS DISTINCT FROM NEW.owner_membership_id AND OLD.org_id IS NOT NULL THEN
    v_can_reassign := public.uoam_user_has_permission(OLD.org_id, v_user_id, 'revenue_record.reassign');
    IF NOT v_can_reassign THEN
      RAISE EXCEPTION 'Forbidden: revenue_record.reassign permission is required to reassign ownership.';
    END IF;
    -- Target new owner must be an active member in the same organization
    IF NEW.owner_membership_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.organization_memberships nm
      WHERE nm.id = NEW.owner_membership_id
        AND nm.organization_id = OLD.org_id
        AND nm.status = 'active'
    ) THEN
      RAISE EXCEPTION 'Forbidden: new owner must be an active member of the same organization.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DO $$
DECLARE
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'revos_gtmos_strategies',
    'mql_campaigns',
    'mql_leads',
    'opportunities',
    'pipeline_opportunities',
    'ri_analysis_runs'
  ]
  LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_uoam_guard_update_%I ON public.%I;', v_tbl, v_tbl);
      EXECUTE format(
        'CREATE TRIGGER trg_uoam_guard_update_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.uoam_guard_record_update();',
        v_tbl, v_tbl
      );
    END IF;
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 5. REPLACE PHASE 0 OWNER-ONLY RLS WITH PER-ORG + HIERARCHICAL + SHARE RLS
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_tables TEXT[] := ARRAY[
    'revos_gtmos_strategies',
    'mql_campaigns',
    'mql_leads',
    'mql_evidence_assessments',
    'mql_qualification_results',
    'mql_sql_promotions',
    'opportunities',
    'sql_assessments',
    'sql_evidence_records',
    'sql_dimension_results',
    'sql_reasoning_sessions',
    'sql_recommendations',
    'sql_opportunity_promotions',
    'opportunity_form_records',
    'opportunity_sql_handover_details',
    'opportunity_qualification_sessions',
    'opportunity_qualification_evidence',
    'opportunity_qualification_results',
    'opportunity_promotions',
    'opportunity_qualification_history',
    'qualification_executive_insights',
    'pipeline_opportunities',
    'pipeline_form_records',
    'pipeline_opportunity_handover_details',
    'pipeline_inheritance',
    'pipeline_evidence',
    'pipeline_evidence_relationships',
    'pipeline_assessments',
    'pipeline_padf_results',
    'pipeline_swot_results',
    'pipeline_risks',
    'pipeline_strategies',
    'pipeline_actions',
    'pipeline_assessment_snapshots',
    'pipeline_revenue_intelligence_reports',
    'pipeline_dashboard_kpi_metrics',
    'ri_analysis_runs',
    'ri_data_maturity_snapshots',
    'ri_insights',
    'ri_recommendations',
    'ri_actions',
    'ri_action_outcomes',
    'ri_user_feedback'
  ];
  v_tbl TEXT;
  v_pol RECORD;
BEGIN
  FOREACH v_tbl IN ARRAY v_tables LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', v_tbl);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated;', v_tbl);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role;', v_tbl);
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', v_tbl);

      FOR v_pol IN
        SELECT policyname
        FROM pg_policies
        WHERE schemaname = 'public' AND tablename = v_tbl
      LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', v_pol.policyname, v_tbl);
      END LOOP;

      EXECUTE format(
        'CREATE POLICY "Service role full access" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
        v_tbl
      );
    END IF;
  END LOOP;
END $$;

-- Explicit record_access_shares RLS (active org scope; read-only managers cannot grant 'edit')
REVOKE ALL ON TABLE public.record_access_shares FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.record_access_shares TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.record_access_shares TO service_role;
ALTER TABLE public.record_access_shares ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members view shares targeting them or their org" ON public.record_access_shares;
DROP POLICY IF EXISTS "UOAM select record_access_shares" ON public.record_access_shares;
DROP POLICY IF EXISTS "UOAM insert record_access_shares" ON public.record_access_shares;
DROP POLICY IF EXISTS "UOAM update record_access_shares" ON public.record_access_shares;
DROP POLICY IF EXISTS "UOAM delete record_access_shares" ON public.record_access_shares;

CREATE POLICY "UOAM select record_access_shares"
  ON public.record_access_shares FOR SELECT TO authenticated
  USING (
    public.uoam_can_view_share_row(
      organization_id, resource_type, resource_id, target_membership_id, granted_by_membership_id
    )
  );

CREATE POLICY "UOAM insert record_access_shares"
  ON public.record_access_shares FOR INSERT TO authenticated
  WITH CHECK (
    public.uoam_can_manage_share_row(
      organization_id, resource_type, resource_id, target_membership_id, access_level
    )
  );

CREATE POLICY "UOAM update record_access_shares"
  ON public.record_access_shares FOR UPDATE TO authenticated
  USING (
    public.uoam_can_manage_share_row(
      organization_id, resource_type, resource_id, target_membership_id, access_level
    )
  )
  WITH CHECK (
    public.uoam_can_manage_share_row(
      organization_id, resource_type, resource_id, target_membership_id, access_level
    )
  );

CREATE POLICY "UOAM delete record_access_shares"
  ON public.record_access_shares FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.id = record_access_shares.target_membership_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
    OR public.uoam_can_manage_share_row(
      organization_id, resource_type, resource_id, target_membership_id, 'view'
    )
  );

-- 5A. GTMOS Strategies
DO $$
BEGIN
  IF to_regclass('public.revos_gtmos_strategies') IS NOT NULL THEN
    CREATE POLICY "UOAM select revos_gtmos_strategies"
      ON public.revos_gtmos_strategies FOR SELECT TO authenticated
      USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, creator_id, 'gtmos_strategy', id, 'view'));

    CREATE POLICY "UOAM insert revos_gtmos_strategies"
      ON public.revos_gtmos_strategies FOR INSERT TO authenticated
      WITH CHECK (
        creator_id = auth.uid()
        AND org_id IS NOT NULL
        AND public.uoam_can_insert_in_org(org_id, auth.uid())
      );

    CREATE POLICY "UOAM update revos_gtmos_strategies"
      ON public.revos_gtmos_strategies FOR UPDATE TO authenticated
      USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, creator_id, 'gtmos_strategy', id, 'edit'))
      WITH CHECK (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, creator_id, 'gtmos_strategy', id, 'edit'));

    CREATE POLICY "UOAM delete revos_gtmos_strategies"
      ON public.revos_gtmos_strategies FOR DELETE TO authenticated
      USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, creator_id, 'gtmos_strategy', id, 'delete'));
  END IF;
END $$;

-- 5B. MQL Campaigns, Leads & Child Tables
CREATE POLICY "UOAM select mql_campaigns"
  ON public.mql_campaigns FOR SELECT TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'mql_campaign', id, 'view'));

CREATE POLICY "UOAM insert mql_campaigns"
  ON public.mql_campaigns FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND org_id IS NOT NULL AND public.uoam_can_insert_in_org(org_id, auth.uid()));

CREATE POLICY "UOAM update mql_campaigns"
  ON public.mql_campaigns FOR UPDATE TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'mql_campaign', id, 'edit'))
  WITH CHECK (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'mql_campaign', id, 'edit'));

CREATE POLICY "UOAM delete mql_campaigns"
  ON public.mql_campaigns FOR DELETE TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'mql_campaign', id, 'delete'));

CREATE POLICY "UOAM select mql_leads"
  ON public.mql_leads FOR SELECT TO authenticated
  USING (public.uoam_can_access_mql_lead(id, 'view'));

CREATE POLICY "UOAM insert mql_leads"
  ON public.mql_leads FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND org_id IS NOT NULL AND public.uoam_can_insert_in_org(org_id, auth.uid()));

CREATE POLICY "UOAM update mql_leads"
  ON public.mql_leads FOR UPDATE TO authenticated
  USING (public.uoam_can_access_mql_lead(id, 'edit'))
  WITH CHECK (public.uoam_can_access_mql_lead(id, 'edit'));

CREATE POLICY "UOAM delete mql_leads"
  ON public.mql_leads FOR DELETE TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'mql_lead', id, 'delete'));

CREATE POLICY "UOAM select mql_evidence_assessments"
  ON public.mql_evidence_assessments FOR SELECT TO authenticated
  USING (public.uoam_can_access_mql_lead(lead_id, 'view'));

CREATE POLICY "UOAM mutate mql_evidence_assessments"
  ON public.mql_evidence_assessments FOR ALL TO authenticated
  USING (public.uoam_can_access_mql_lead(lead_id, 'edit'))
  WITH CHECK (public.uoam_can_access_mql_lead(lead_id, 'edit'));

CREATE POLICY "UOAM select mql_qualification_results"
  ON public.mql_qualification_results FOR SELECT TO authenticated
  USING (public.uoam_can_access_mql_lead(lead_id, 'view'));

CREATE POLICY "UOAM mutate mql_qualification_results"
  ON public.mql_qualification_results FOR ALL TO authenticated
  USING (public.uoam_can_access_mql_lead(lead_id, 'edit'))
  WITH CHECK (public.uoam_can_access_mql_lead(lead_id, 'edit'));

DO $$
BEGIN
  IF to_regclass('public.mql_sql_promotions') IS NOT NULL THEN
    CREATE POLICY "UOAM select mql_sql_promotions"
      ON public.mql_sql_promotions FOR SELECT TO authenticated
      USING (
        public.uoam_can_access_record(
          org_id,
          owner_membership_id,
          organizational_unit_id,
          created_by,
          'mql_lead',
          CASE
            WHEN lead_id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            THEN lead_id::text::uuid ELSE NULL::uuid
          END,
          'view'
        )
        OR (
          lead_id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          AND public.uoam_can_access_mql_lead(lead_id::text::uuid, 'view')
        )
        OR (
          opportunity_id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          AND public.uoam_can_access_opportunity(opportunity_id::text::uuid, 'view')
        )
      );

    CREATE POLICY "UOAM insert mql_sql_promotions"
      ON public.mql_sql_promotions FOR INSERT TO authenticated
      WITH CHECK (created_by = auth.uid() AND org_id IS NOT NULL AND public.uoam_can_insert_in_org(org_id, auth.uid()));

    CREATE POLICY "UOAM update mql_sql_promotions"
      ON public.mql_sql_promotions FOR UPDATE TO authenticated
      USING (
        public.uoam_can_access_record(
          org_id,
          owner_membership_id,
          organizational_unit_id,
          created_by,
          'mql_lead',
          CASE
            WHEN lead_id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            THEN lead_id::text::uuid ELSE NULL::uuid
          END,
          'edit'
        )
      )
      WITH CHECK (
        public.uoam_can_access_record(
          org_id,
          owner_membership_id,
          organizational_unit_id,
          created_by,
          'mql_lead',
          CASE
            WHEN lead_id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            THEN lead_id::text::uuid ELSE NULL::uuid
          END,
          'edit'
        )
      );

    CREATE POLICY "UOAM delete mql_sql_promotions"
      ON public.mql_sql_promotions FOR DELETE TO authenticated
      USING (
        public.uoam_can_access_record(
          org_id,
          owner_membership_id,
          organizational_unit_id,
          created_by,
          'mql_lead',
          CASE
            WHEN lead_id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            THEN lead_id::text::uuid ELSE NULL::uuid
          END,
          'delete'
        )
      );
  END IF;
END $$;

-- 5C. Opportunities, SQL Qualification, Opportunity Qualification & Child Tables
CREATE POLICY "UOAM select opportunities"
  ON public.opportunities FOR SELECT TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'opportunity', id, 'view'));

CREATE POLICY "UOAM insert opportunities"
  ON public.opportunities FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND org_id IS NOT NULL AND public.uoam_can_insert_in_org(org_id, auth.uid()));

CREATE POLICY "UOAM update opportunities"
  ON public.opportunities FOR UPDATE TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'opportunity', id, 'edit'))
  WITH CHECK (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'opportunity', id, 'edit'));

CREATE POLICY "UOAM delete opportunities"
  ON public.opportunities FOR DELETE TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'opportunity', id, 'delete'));

CREATE POLICY "UOAM select sql_assessments"
  ON public.sql_assessments FOR SELECT TO authenticated
  USING (public.uoam_can_access_opportunity(opportunity_id, 'view'));

CREATE POLICY "UOAM mutate sql_assessments"
  ON public.sql_assessments FOR ALL TO authenticated
  USING (public.uoam_can_access_opportunity(opportunity_id, 'edit'))
  WITH CHECK (public.uoam_can_access_opportunity(opportunity_id, 'edit'));

CREATE POLICY "UOAM select sql_evidence_records"
  ON public.sql_evidence_records FOR SELECT TO authenticated
  USING (public.uoam_can_access_sql_assessment(assessment_id, 'view'));

CREATE POLICY "UOAM mutate sql_evidence_records"
  ON public.sql_evidence_records FOR ALL TO authenticated
  USING (public.uoam_can_access_sql_assessment(assessment_id, 'edit'))
  WITH CHECK (public.uoam_can_access_sql_assessment(assessment_id, 'edit'));

CREATE POLICY "UOAM select sql_dimension_results"
  ON public.sql_dimension_results FOR SELECT TO authenticated
  USING (public.uoam_can_access_sql_assessment(assessment_id, 'view'));

CREATE POLICY "UOAM mutate sql_dimension_results"
  ON public.sql_dimension_results FOR ALL TO authenticated
  USING (public.uoam_can_access_sql_assessment(assessment_id, 'edit'))
  WITH CHECK (public.uoam_can_access_sql_assessment(assessment_id, 'edit'));

CREATE POLICY "UOAM select sql_reasoning_sessions"
  ON public.sql_reasoning_sessions FOR SELECT TO authenticated
  USING (public.uoam_can_access_sql_assessment(assessment_id, 'view'));

CREATE POLICY "UOAM mutate sql_reasoning_sessions"
  ON public.sql_reasoning_sessions FOR ALL TO authenticated
  USING (public.uoam_can_access_sql_assessment(assessment_id, 'edit'))
  WITH CHECK (public.uoam_can_access_sql_assessment(assessment_id, 'edit'));

CREATE POLICY "UOAM select sql_recommendations"
  ON public.sql_recommendations FOR SELECT TO authenticated
  USING (public.uoam_can_access_sql_assessment(assessment_id, 'view'));

CREATE POLICY "UOAM mutate sql_recommendations"
  ON public.sql_recommendations FOR ALL TO authenticated
  USING (public.uoam_can_access_sql_assessment(assessment_id, 'edit'))
  WITH CHECK (public.uoam_can_access_sql_assessment(assessment_id, 'edit'));

CREATE POLICY "UOAM select sql_opportunity_promotions"
  ON public.sql_opportunity_promotions FOR SELECT TO authenticated
  USING (
    public.uoam_can_access_record(
      org_id,
      owner_membership_id,
      organizational_unit_id,
      created_by,
      'opportunity',
      CASE
        WHEN opportunity_id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN opportunity_id::text::uuid ELSE NULL::uuid
      END,
      'view'
    )
    OR (
      opportunity_id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND public.uoam_can_access_opportunity(opportunity_id::text::uuid, 'view')
    )
  );

CREATE POLICY "UOAM insert sql_opportunity_promotions"
  ON public.sql_opportunity_promotions FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND org_id IS NOT NULL AND public.uoam_can_insert_in_org(org_id, auth.uid()));

CREATE POLICY "UOAM update sql_opportunity_promotions"
  ON public.sql_opportunity_promotions FOR UPDATE TO authenticated
  USING (
    public.uoam_can_access_record(
      org_id,
      owner_membership_id,
      organizational_unit_id,
      created_by,
      'opportunity',
      CASE
        WHEN opportunity_id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN opportunity_id::text::uuid ELSE NULL::uuid
      END,
      'edit'
    )
  )
  WITH CHECK (
    public.uoam_can_access_record(
      org_id,
      owner_membership_id,
      organizational_unit_id,
      created_by,
      'opportunity',
      CASE
        WHEN opportunity_id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN opportunity_id::text::uuid ELSE NULL::uuid
      END,
      'edit'
    )
  );

CREATE POLICY "UOAM delete sql_opportunity_promotions"
  ON public.sql_opportunity_promotions FOR DELETE TO authenticated
  USING (
    public.uoam_can_access_record(
      org_id,
      owner_membership_id,
      organizational_unit_id,
      created_by,
      'opportunity',
      CASE
        WHEN opportunity_id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN opportunity_id::text::uuid ELSE NULL::uuid
      END,
      'delete'
    )
  );

CREATE POLICY "UOAM select opportunity_form_records"
  ON public.opportunity_form_records FOR SELECT TO authenticated
  USING (public.uoam_can_access_opportunity(opportunity_id, 'view'));

CREATE POLICY "UOAM mutate opportunity_form_records"
  ON public.opportunity_form_records FOR ALL TO authenticated
  USING (public.uoam_can_access_opportunity(opportunity_id, 'edit'))
  WITH CHECK (public.uoam_can_access_opportunity(opportunity_id, 'edit'));

CREATE POLICY "UOAM select opportunity_sql_handover_details"
  ON public.opportunity_sql_handover_details FOR SELECT TO authenticated
  USING (public.uoam_can_access_opportunity(opportunity_id, 'view'));

CREATE POLICY "UOAM mutate opportunity_sql_handover_details"
  ON public.opportunity_sql_handover_details FOR ALL TO authenticated
  USING (public.uoam_can_access_opportunity(opportunity_id, 'edit'))
  WITH CHECK (public.uoam_can_access_opportunity(opportunity_id, 'edit'));

CREATE POLICY "UOAM select opportunity_qualification_sessions"
  ON public.opportunity_qualification_sessions FOR SELECT TO authenticated
  USING (public.uoam_can_access_opportunity(opportunity_id, 'view'));

CREATE POLICY "UOAM mutate opportunity_qualification_sessions"
  ON public.opportunity_qualification_sessions FOR ALL TO authenticated
  USING (public.uoam_can_access_opportunity(opportunity_id, 'edit'))
  WITH CHECK (public.uoam_can_access_opportunity(opportunity_id, 'edit'));

CREATE POLICY "UOAM select opportunity_qualification_evidence"
  ON public.opportunity_qualification_evidence FOR SELECT TO authenticated
  USING (public.uoam_can_access_oq_session(session_id, 'view'));

CREATE POLICY "UOAM mutate opportunity_qualification_evidence"
  ON public.opportunity_qualification_evidence FOR ALL TO authenticated
  USING (public.uoam_can_access_oq_session(session_id, 'edit'))
  WITH CHECK (public.uoam_can_access_oq_session(session_id, 'edit'));

CREATE POLICY "UOAM select opportunity_qualification_results"
  ON public.opportunity_qualification_results FOR SELECT TO authenticated
  USING (public.uoam_can_access_oq_session(session_id, 'view'));

CREATE POLICY "UOAM mutate opportunity_qualification_results"
  ON public.opportunity_qualification_results FOR ALL TO authenticated
  USING (public.uoam_can_access_oq_session(session_id, 'edit'))
  WITH CHECK (public.uoam_can_access_oq_session(session_id, 'edit'));

CREATE POLICY "UOAM select opportunity_promotions"
  ON public.opportunity_promotions FOR SELECT TO authenticated
  USING (
    public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'opportunity', opportunity_id, 'view')
    OR (opportunity_id IS NOT NULL AND public.uoam_can_access_opportunity(opportunity_id, 'view'))
  );

CREATE POLICY "UOAM insert opportunity_promotions"
  ON public.opportunity_promotions FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND org_id IS NOT NULL AND public.uoam_can_insert_in_org(org_id, auth.uid()));

CREATE POLICY "UOAM update opportunity_promotions"
  ON public.opportunity_promotions FOR UPDATE TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'opportunity', opportunity_id, 'edit'))
  WITH CHECK (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'opportunity', opportunity_id, 'edit'));

CREATE POLICY "UOAM delete opportunity_promotions"
  ON public.opportunity_promotions FOR DELETE TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'opportunity', opportunity_id, 'delete'));

CREATE POLICY "UOAM select opportunity_qualification_history"
  ON public.opportunity_qualification_history FOR SELECT TO authenticated
  USING (public.uoam_can_access_opportunity(opportunity_id, 'view'));

CREATE POLICY "UOAM mutate opportunity_qualification_history"
  ON public.opportunity_qualification_history FOR ALL TO authenticated
  USING (public.uoam_can_access_opportunity(opportunity_id, 'edit'))
  WITH CHECK (public.uoam_can_access_opportunity(opportunity_id, 'edit'));

CREATE POLICY "UOAM select qualification_executive_insights"
  ON public.qualification_executive_insights FOR SELECT TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'qualification_executive_insight', id, 'view'));

CREATE POLICY "UOAM insert qualification_executive_insights"
  ON public.qualification_executive_insights FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND org_id IS NOT NULL AND public.uoam_can_insert_in_org(org_id, auth.uid()));

CREATE POLICY "UOAM update qualification_executive_insights"
  ON public.qualification_executive_insights FOR UPDATE TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'qualification_executive_insight', id, 'edit'))
  WITH CHECK (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'qualification_executive_insight', id, 'edit'));

CREATE POLICY "UOAM delete qualification_executive_insights"
  ON public.qualification_executive_insights FOR DELETE TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'qualification_executive_insight', id, 'delete'));

-- 5D. Pipeline Assessment Root & Child Tables
CREATE POLICY "UOAM select pipeline_opportunities"
  ON public.pipeline_opportunities FOR SELECT TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'pipeline_opportunity', id, 'view'));

CREATE POLICY "UOAM insert pipeline_opportunities"
  ON public.pipeline_opportunities FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND org_id IS NOT NULL AND public.uoam_can_insert_in_org(org_id, auth.uid()));

CREATE POLICY "UOAM update pipeline_opportunities"
  ON public.pipeline_opportunities FOR UPDATE TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'pipeline_opportunity', id, 'edit'))
  WITH CHECK (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'pipeline_opportunity', id, 'edit'));

CREATE POLICY "UOAM delete pipeline_opportunities"
  ON public.pipeline_opportunities FOR DELETE TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'pipeline_opportunity', id, 'delete'));

CREATE POLICY "UOAM select pipeline_form_records"
  ON public.pipeline_form_records FOR SELECT TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'view'));

CREATE POLICY "UOAM mutate pipeline_form_records"
  ON public.pipeline_form_records FOR ALL TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'edit'))
  WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, 'edit'));

CREATE POLICY "UOAM select pipeline_opportunity_handover_details"
  ON public.pipeline_opportunity_handover_details FOR SELECT TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'view'));

CREATE POLICY "UOAM mutate pipeline_opportunity_handover_details"
  ON public.pipeline_opportunity_handover_details FOR ALL TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'edit'))
  WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, 'edit'));

CREATE POLICY "UOAM select pipeline_inheritance"
  ON public.pipeline_inheritance FOR SELECT TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'view'));

CREATE POLICY "UOAM mutate pipeline_inheritance"
  ON public.pipeline_inheritance FOR ALL TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'edit'))
  WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, 'edit'));

CREATE POLICY "UOAM select pipeline_evidence"
  ON public.pipeline_evidence FOR SELECT TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'view'));

CREATE POLICY "UOAM mutate pipeline_evidence"
  ON public.pipeline_evidence FOR ALL TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'edit'))
  WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, 'edit'));

CREATE POLICY "UOAM select pipeline_evidence_relationships"
  ON public.pipeline_evidence_relationships FOR SELECT TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'view'));

CREATE POLICY "UOAM mutate pipeline_evidence_relationships"
  ON public.pipeline_evidence_relationships FOR ALL TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'edit'))
  WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, 'edit'));

CREATE POLICY "UOAM select pipeline_assessments"
  ON public.pipeline_assessments FOR SELECT TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'view'));

CREATE POLICY "UOAM mutate pipeline_assessments"
  ON public.pipeline_assessments FOR ALL TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'edit'))
  WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, 'edit'));

CREATE POLICY "UOAM select pipeline_padf_results"
  ON public.pipeline_padf_results FOR SELECT TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'view'));

CREATE POLICY "UOAM mutate pipeline_padf_results"
  ON public.pipeline_padf_results FOR ALL TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'edit'))
  WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, 'edit'));

CREATE POLICY "UOAM select pipeline_swot_results"
  ON public.pipeline_swot_results FOR SELECT TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'view'));

CREATE POLICY "UOAM mutate pipeline_swot_results"
  ON public.pipeline_swot_results FOR ALL TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'edit'))
  WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, 'edit'));

CREATE POLICY "UOAM select pipeline_risks"
  ON public.pipeline_risks FOR SELECT TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'view'));

CREATE POLICY "UOAM mutate pipeline_risks"
  ON public.pipeline_risks FOR ALL TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'edit'))
  WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, 'edit'));

CREATE POLICY "UOAM select pipeline_strategies"
  ON public.pipeline_strategies FOR SELECT TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'view'));

CREATE POLICY "UOAM mutate pipeline_strategies"
  ON public.pipeline_strategies FOR ALL TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'edit'))
  WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, 'edit'));

CREATE POLICY "UOAM select pipeline_actions"
  ON public.pipeline_actions FOR SELECT TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'view'));

CREATE POLICY "UOAM mutate pipeline_actions"
  ON public.pipeline_actions FOR ALL TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'edit'))
  WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, 'edit'));

CREATE POLICY "UOAM select pipeline_assessment_snapshots"
  ON public.pipeline_assessment_snapshots FOR SELECT TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'view'));

CREATE POLICY "UOAM mutate pipeline_assessment_snapshots"
  ON public.pipeline_assessment_snapshots FOR ALL TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'edit'))
  WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, 'edit'));

DO $$
BEGIN
  IF to_regclass('public.pipeline_dashboard_kpi_metrics') IS NOT NULL THEN
    CREATE POLICY "UOAM select pipeline_dashboard_kpi_metrics"
      ON public.pipeline_dashboard_kpi_metrics FOR SELECT TO authenticated
      USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'pipeline_dashboard_kpi', id, 'view'));

    CREATE POLICY "UOAM insert pipeline_dashboard_kpi_metrics"
      ON public.pipeline_dashboard_kpi_metrics FOR INSERT TO authenticated
      WITH CHECK (created_by = auth.uid() AND org_id IS NOT NULL AND public.uoam_can_insert_in_org(org_id, auth.uid()));

    CREATE POLICY "UOAM update pipeline_dashboard_kpi_metrics"
      ON public.pipeline_dashboard_kpi_metrics FOR UPDATE TO authenticated
      USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'pipeline_dashboard_kpi', id, 'edit'))
      WITH CHECK (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'pipeline_dashboard_kpi', id, 'edit'));

    CREATE POLICY "UOAM delete pipeline_dashboard_kpi_metrics"
      ON public.pipeline_dashboard_kpi_metrics FOR DELETE TO authenticated
      USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'pipeline_dashboard_kpi', id, 'delete'));
  END IF;
END $$;

CREATE POLICY "UOAM select pipeline_revenue_intelligence_reports"
  ON public.pipeline_revenue_intelligence_reports FOR SELECT TO authenticated
  USING (
    public.uoam_can_access_record(
      org_id,
      owner_membership_id,
      organizational_unit_id,
      CASE WHEN user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN user_id::uuid ELSE NULL END,
      'pipeline_ri_report',
      CASE WHEN report_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN report_id::uuid ELSE NULL::uuid END,
      'view'
    )
  );

CREATE POLICY "UOAM insert pipeline_revenue_intelligence_reports"
  ON public.pipeline_revenue_intelligence_reports FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()::text
    AND org_id IS NOT NULL
    AND public.uoam_can_insert_in_org(org_id, auth.uid())
  );

CREATE POLICY "UOAM update pipeline_revenue_intelligence_reports"
  ON public.pipeline_revenue_intelligence_reports FOR UPDATE TO authenticated
  USING (
    public.uoam_can_access_record(
      org_id,
      owner_membership_id,
      organizational_unit_id,
      CASE WHEN user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN user_id::uuid ELSE NULL END,
      'pipeline_ri_report',
      CASE WHEN report_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN report_id::uuid ELSE NULL::uuid END,
      'edit'
    )
  )
  WITH CHECK (
    public.uoam_can_access_record(
      org_id,
      owner_membership_id,
      organizational_unit_id,
      CASE WHEN user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN user_id::uuid ELSE NULL END,
      'pipeline_ri_report',
      CASE WHEN report_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN report_id::uuid ELSE NULL::uuid END,
      'edit'
    )
  );

CREATE POLICY "UOAM delete pipeline_revenue_intelligence_reports"
  ON public.pipeline_revenue_intelligence_reports FOR DELETE TO authenticated
  USING (
    public.uoam_can_access_record(
      org_id,
      owner_membership_id,
      organizational_unit_id,
      CASE WHEN user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN user_id::uuid ELSE NULL END,
      'pipeline_ri_report',
      CASE WHEN report_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN report_id::uuid ELSE NULL::uuid END,
      'delete'
    )
  );

-- 5E. Revenue Intelligence Layer Tables
CREATE POLICY "UOAM select ri_analysis_runs"
  ON public.ri_analysis_runs FOR SELECT TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'ri_analysis_run', id, 'view'));

CREATE POLICY "UOAM insert ri_analysis_runs"
  ON public.ri_analysis_runs FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND org_id IS NOT NULL AND public.uoam_can_insert_in_org(org_id, auth.uid()));

CREATE POLICY "UOAM update ri_analysis_runs"
  ON public.ri_analysis_runs FOR UPDATE TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'ri_analysis_run', id, 'edit'))
  WITH CHECK (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'ri_analysis_run', id, 'edit'));

CREATE POLICY "UOAM delete ri_analysis_runs"
  ON public.ri_analysis_runs FOR DELETE TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'ri_analysis_run', id, 'delete'));

CREATE POLICY "UOAM select ri_data_maturity_snapshots"
  ON public.ri_data_maturity_snapshots FOR SELECT TO authenticated
  USING (public.uoam_can_access_ri_run(run_id, 'view'));

CREATE POLICY "UOAM mutate ri_data_maturity_snapshots"
  ON public.ri_data_maturity_snapshots FOR ALL TO authenticated
  USING (public.uoam_can_access_ri_run(run_id, 'edit'))
  WITH CHECK (public.uoam_can_access_ri_run(run_id, 'edit'));

CREATE POLICY "UOAM select ri_insights"
  ON public.ri_insights FOR SELECT TO authenticated
  USING (public.uoam_can_access_ri_run(run_id, 'view'));

CREATE POLICY "UOAM mutate ri_insights"
  ON public.ri_insights FOR ALL TO authenticated
  USING (public.uoam_can_access_ri_run(run_id, 'edit'))
  WITH CHECK (public.uoam_can_access_ri_run(run_id, 'edit'));

CREATE POLICY "UOAM select ri_recommendations"
  ON public.ri_recommendations FOR SELECT TO authenticated
  USING (public.uoam_can_access_ri_run(run_id, 'view'));

CREATE POLICY "UOAM mutate ri_recommendations"
  ON public.ri_recommendations FOR ALL TO authenticated
  USING (public.uoam_can_access_ri_run(run_id, 'edit'))
  WITH CHECK (public.uoam_can_access_ri_run(run_id, 'edit'));

CREATE POLICY "UOAM select ri_actions"
  ON public.ri_actions FOR SELECT TO authenticated
  USING (
    (run_id IS NOT NULL AND public.uoam_can_access_ri_run(run_id, 'view'))
    OR public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'ri_action', id, 'view')
  );

CREATE POLICY "UOAM insert ri_actions"
  ON public.ri_actions FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND org_id IS NOT NULL AND public.uoam_can_insert_in_org(org_id, auth.uid()));

CREATE POLICY "UOAM update ri_actions"
  ON public.ri_actions FOR UPDATE TO authenticated
  USING (
    (run_id IS NOT NULL AND public.uoam_can_access_ri_run(run_id, 'edit'))
    OR public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'ri_action', id, 'edit')
  )
  WITH CHECK (
    (run_id IS NOT NULL AND public.uoam_can_access_ri_run(run_id, 'edit'))
    OR public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'ri_action', id, 'edit')
  );

CREATE POLICY "UOAM delete ri_actions"
  ON public.ri_actions FOR DELETE TO authenticated
  USING (public.uoam_can_access_record(org_id, owner_membership_id, organizational_unit_id, created_by, 'ri_action', id, 'delete'));

CREATE POLICY "UOAM select ri_action_outcomes"
  ON public.ri_action_outcomes FOR SELECT TO authenticated
  USING (public.uoam_can_access_ri_action(action_uid, 'view'));

CREATE POLICY "UOAM mutate ri_action_outcomes"
  ON public.ri_action_outcomes FOR ALL TO authenticated
  USING (public.uoam_can_access_ri_action(action_uid, 'edit'))
  WITH CHECK (public.uoam_can_access_ri_action(action_uid, 'edit'));

CREATE POLICY "UOAM select ri_user_feedback"
  ON public.ri_user_feedback FOR SELECT TO authenticated
  USING (public.uoam_can_access_ri_insight(insight_uid, 'view'));

CREATE POLICY "UOAM mutate ri_user_feedback"
  ON public.ri_user_feedback FOR ALL TO authenticated
  USING (created_by = auth.uid() AND public.uoam_can_access_ri_insight(insight_uid, 'view'))
  WITH CHECK (created_by = auth.uid() AND public.uoam_can_access_ri_insight(insight_uid, 'view'));

-- ------------------------------------------------------------------------------
-- 6. TRANSACTIONAL RPCs FOR SHARING & OWNERSHIP REASSIGNMENT (SERVICE_ROLE ONLY)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.uoam_share_record(
  p_organization_id UUID,
  p_resource_type TEXT,
  p_resource_id UUID,
  p_target_membership_id UUID,
  p_access_level TEXT,
  p_granted_by_membership_id UUID
)
RETURNS public.record_access_shares
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.record_access_shares;
  v_exists BOOLEAN := false;
BEGIN
  IF p_access_level NOT IN ('view', 'edit') THEN
    RAISE EXCEPTION 'Invalid access_level "%". Must be view or edit.', p_access_level;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_memberships om
    WHERE om.id = p_target_membership_id
      AND om.organization_id = p_organization_id
      AND om.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Target membership must be an active member of the same organization.';
  END IF;

  IF p_resource_type = 'gtmos_strategy' THEN
    SELECT EXISTS (SELECT 1 FROM public.revos_gtmos_strategies WHERE id = p_resource_id AND org_id = p_organization_id) INTO v_exists;
  ELSIF p_resource_type = 'mql_campaign' THEN
    SELECT EXISTS (SELECT 1 FROM public.mql_campaigns WHERE id = p_resource_id AND org_id = p_organization_id) INTO v_exists;
  ELSIF p_resource_type = 'mql_lead' THEN
    SELECT EXISTS (SELECT 1 FROM public.mql_leads WHERE id = p_resource_id AND org_id = p_organization_id) INTO v_exists;
  ELSIF p_resource_type = 'opportunity' THEN
    SELECT EXISTS (SELECT 1 FROM public.opportunities WHERE id = p_resource_id AND org_id = p_organization_id) INTO v_exists;
  ELSIF p_resource_type = 'pipeline_opportunity' THEN
    SELECT EXISTS (SELECT 1 FROM public.pipeline_opportunities WHERE id = p_resource_id AND org_id = p_organization_id) INTO v_exists;
  ELSIF p_resource_type = 'ri_analysis_run' THEN
    SELECT EXISTS (SELECT 1 FROM public.ri_analysis_runs WHERE id = p_resource_id AND org_id = p_organization_id) INTO v_exists;
  ELSE
    RAISE EXCEPTION 'Unsupported share resource_type: %', p_resource_type;
  END IF;

  IF NOT v_exists THEN
    RAISE EXCEPTION 'Resource % (%) not found inside organization %.', p_resource_type, p_resource_id, p_organization_id;
  END IF;

  INSERT INTO public.record_access_shares (
    organization_id, resource_type, resource_id, target_membership_id, access_level, granted_by_membership_id, created_at, updated_at
  )
  VALUES (
    p_organization_id, p_resource_type, p_resource_id, p_target_membership_id, p_access_level, p_granted_by_membership_id, NOW(), NOW()
  )
  ON CONFLICT (organization_id, resource_type, resource_id, target_membership_id)
  DO UPDATE SET
    access_level = EXCLUDED.access_level,
    granted_by_membership_id = EXCLUDED.granted_by_membership_id,
    updated_at = NOW()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_share_record(UUID, TEXT, UUID, UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.uoam_share_record(UUID, TEXT, UUID, UUID, TEXT, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.uoam_revoke_record_share(
  p_organization_id UUID,
  p_resource_type TEXT,
  p_resource_id UUID,
  p_target_membership_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted INTEGER := 0;
BEGIN
  DELETE FROM public.record_access_shares
  WHERE organization_id = p_organization_id
    AND resource_type = p_resource_type
    AND resource_id = p_resource_id
    AND target_membership_id = p_target_membership_id;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_revoke_record_share(UUID, TEXT, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.uoam_revoke_record_share(UUID, TEXT, UUID, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.uoam_reassign_record_owner(
  p_organization_id UUID,
  p_resource_type TEXT,
  p_resource_id UUID,
  p_new_owner_membership_id UUID,
  p_actor_membership_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_unit_id UUID;
  v_prev_owner UUID;
  v_pipe_text_id TEXT;
BEGIN
  SELECT om.organizational_unit_id
  INTO v_new_unit_id
  FROM public.organization_memberships om
  WHERE om.id = p_new_owner_membership_id
    AND om.organization_id = p_organization_id
    AND om.status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target owner membership % must be active inside organization %.', p_new_owner_membership_id, p_organization_id;
  END IF;

  -- Preserve historical created_by / creator_id untouched on every resource type
  IF p_resource_type = 'gtmos_strategy' THEN
    SELECT owner_membership_id INTO v_prev_owner FROM public.revos_gtmos_strategies WHERE id = p_resource_id AND org_id = p_organization_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'GTMOS strategy not found in organization.'; END IF;
    UPDATE public.revos_gtmos_strategies
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE id = p_resource_id AND org_id = p_organization_id;

  ELSIF p_resource_type = 'mql_campaign' THEN
    SELECT owner_membership_id INTO v_prev_owner FROM public.mql_campaigns WHERE id = p_resource_id AND org_id = p_organization_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'MQL campaign not found in organization.'; END IF;
    UPDATE public.mql_campaigns
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE id = p_resource_id AND org_id = p_organization_id;

  ELSIF p_resource_type = 'mql_lead' THEN
    SELECT owner_membership_id INTO v_prev_owner FROM public.mql_leads WHERE id = p_resource_id AND org_id = p_organization_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'MQL lead not found in organization.'; END IF;
    UPDATE public.mql_leads
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE id = p_resource_id AND org_id = p_organization_id;

  ELSIF p_resource_type = 'opportunity' THEN
    SELECT owner_membership_id INTO v_prev_owner FROM public.opportunities WHERE id = p_resource_id AND org_id = p_organization_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Opportunity not found in organization.'; END IF;
    UPDATE public.opportunities
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE id = p_resource_id AND org_id = p_organization_id;

  ELSIF p_resource_type = 'pipeline_opportunity' THEN
    SELECT owner_membership_id, pipeline_id INTO v_prev_owner, v_pipe_text_id
    FROM public.pipeline_opportunities WHERE id = p_resource_id AND org_id = p_organization_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Pipeline opportunity not found in organization.'; END IF;

    UPDATE public.pipeline_opportunities
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE id = p_resource_id AND org_id = p_organization_id;

    UPDATE public.pipeline_form_records
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE pipeline_id = v_pipe_text_id AND (org_id = p_organization_id OR org_id IS NULL);

    UPDATE public.pipeline_opportunity_handover_details
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE pipeline_id = v_pipe_text_id AND (org_id = p_organization_id OR org_id IS NULL);

  ELSIF p_resource_type = 'ri_analysis_run' THEN
    SELECT owner_membership_id INTO v_prev_owner FROM public.ri_analysis_runs WHERE id = p_resource_id AND org_id = p_organization_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'RI analysis run not found in organization.'; END IF;
    UPDATE public.ri_analysis_runs
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE id = p_resource_id AND org_id = p_organization_id;

  ELSE
    RAISE EXCEPTION 'Unsupported reassign resource_type: %', p_resource_type;
  END IF;

  RETURN jsonb_build_object(
    'resource_type', p_resource_type,
    'resource_id', p_resource_id,
    'previous_owner_membership_id', v_prev_owner,
    'new_owner_membership_id', p_new_owner_membership_id,
    'organizational_unit_id', v_new_unit_id,
    'actor_membership_id', p_actor_membership_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_reassign_record_owner(UUID, TEXT, UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.uoam_reassign_record_owner(UUID, TEXT, UUID, UUID, UUID) TO service_role;
