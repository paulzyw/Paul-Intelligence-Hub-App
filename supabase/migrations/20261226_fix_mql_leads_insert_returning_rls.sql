-- ==============================================================================
-- Migration: 20261226_fix_mql_leads_insert_returning_rls.sql
-- Purpose:
--   Fixes PostgreSQL error:
--     "new row violates row-level security policy for table \"mql_leads\""
--   on `INSERT INTO public.mql_leads ... RETURNING *` (used by Supabase JS
--   `.insert(...).select(...)` in Lead Qualification archive import & lead creation).
--
-- Root Cause:
--   In 20261213_uoam_phase4_record_visibility_rls.sql, `"UOAM select mql_leads"`
--   invokes `public.uoam_can_access_mql_lead(id, 'view')`, a `STABLE` function
--   that runs `SELECT ... FROM public.mql_leads WHERE id = p_lead_id`.
--   During `INSERT ... RETURNING *`, PostgreSQL evaluates the `SELECT` RLS
--   policy under the statement's pre-insert MVCC snapshot (`curcid`), where
--   the newly inserted row (`cmin = curcid`) is not yet visible, causing
--   `IF NOT FOUND THEN RETURN false;` to reject the `RETURNING *` row.
--
-- Fix:
--   Add `public.uoam_can_access_mql_lead_row(...)` accepting row columns directly
--   (zero self-query on `public.mql_leads`, matching `mql_campaigns` and
--   `uoam_can_access_ri_run_row`) and bind `"UOAM select mql_leads"` and
--   `"UOAM update mql_leads"` to it while keeping `uoam_can_access_mql_lead(UUID, TEXT)`
--   intact for child tables and RPCs.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.uoam_can_access_mql_lead_row(
  p_org_id UUID,
  p_owner_membership_id UUID,
  p_organizational_unit_id UUID,
  p_created_by UUID,
  p_campaign_id UUID,
  p_lead_id UUID,
  p_access_mode TEXT DEFAULT 'view'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_lead_id IS NULL THEN
    RETURN false;
  END IF;

  IF public.uoam_can_access_record(
    p_org_id,
    p_owner_membership_id,
    p_organizational_unit_id,
    p_created_by,
    'mql_lead',
    p_lead_id,
    p_access_mode
  ) THEN
    RETURN true;
  END IF;

  -- Inherit explicit campaign shares cleanly when org_id and campaign_id are present
  IF p_campaign_id IS NOT NULL AND p_org_id IS NOT NULL THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.record_access_shares ras
      JOIN public.organization_memberships om
        ON om.id = ras.target_membership_id
       AND om.organization_id = ras.organization_id
      WHERE ras.organization_id = p_org_id
        AND ras.resource_type = 'mql_campaign'
        AND ras.resource_id = p_campaign_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
        AND (
          (LOWER(COALESCE(p_access_mode, 'view')) = 'view' AND ras.access_level IN ('view', 'edit'))
          OR (LOWER(COALESCE(p_access_mode, 'view')) = 'edit' AND ras.access_level = 'edit')
        )
    );
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_can_access_mql_lead_row(UUID, UUID, UUID, UUID, UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.uoam_can_access_mql_lead_row(UUID, UUID, UUID, UUID, UUID, UUID, TEXT) TO authenticated, service_role;

DROP POLICY IF EXISTS "UOAM select mql_leads" ON public.mql_leads;
CREATE POLICY "UOAM select mql_leads"
  ON public.mql_leads FOR SELECT TO authenticated
  USING (
    public.uoam_can_access_mql_lead_row(
      org_id,
      owner_membership_id,
      organizational_unit_id,
      created_by,
      campaign_id,
      id,
      'view'
    )
  );

DROP POLICY IF EXISTS "UOAM update mql_leads" ON public.mql_leads;
CREATE POLICY "UOAM update mql_leads"
  ON public.mql_leads FOR UPDATE TO authenticated
  USING (
    public.uoam_can_access_mql_lead_row(
      org_id,
      owner_membership_id,
      organizational_unit_id,
      created_by,
      campaign_id,
      id,
      'edit'
    )
  )
  WITH CHECK (
    public.uoam_can_access_mql_lead_row(
      org_id,
      owner_membership_id,
      organizational_unit_id,
      created_by,
      campaign_id,
      id,
      'edit'
    )
  );
