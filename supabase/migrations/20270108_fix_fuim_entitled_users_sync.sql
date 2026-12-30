-- ==============================================================================
-- Migration: 20270108_fix_fuim_entitled_users_sync.sql
-- Purpose:
--   1. Ensures public.get_fuim_entitled_users_map() never returns 0 entitled
--      users for newly registered catalog features (e.g., PIPE-007) that are
--      not yet present in the latest fuim_entitlement_daily_snapshots row.
--      Snapshotted features retain their exact snapshot counts, while any
--      missing catalog feature is computed live from active users & EFME rules.
--   2. Refreshes today's Pacific Time entitlement snapshot so PIPE-007 and all
--      current catalog features are immediately synced in
--      public.fuim_entitlement_daily_snapshots.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.get_fuim_entitled_users_map(
  p_end_date DATE DEFAULT NULL,
  p_org_id UUID DEFAULT NULL,
  p_role TEXT DEFAULT NULL,
  p_include_internal BOOLEAN DEFAULT false
)
RETURNS TABLE (
  feature_id TEXT,
  entitled_users_count INTEGER,
  active_users_count INTEGER
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_date DATE := COALESCE(p_end_date, (NOW() AT TIME ZONE 'America/Los_Angeles')::date);
  v_snap_date DATE;
  v_clean_role TEXT := NULLIF(LOWER(TRIM(COALESCE(p_role, ''))), '');
BEGIN
  SELECT MAX(s.snapshot_date) INTO v_snap_date
  FROM public.fuim_entitlement_daily_snapshots s
  WHERE s.snapshot_date <= v_target_date;

  RETURN QUERY
  WITH snap_counts AS (
    SELECT
      s.feature_id,
      COALESCE(SUM(s.entitled_users_count), 0)::integer AS entitled_users_count,
      COALESCE(SUM(s.active_users_count), 0)::integer AS active_users_count
    FROM public.fuim_entitlement_daily_snapshots s
    WHERE v_snap_date IS NOT NULL
      AND s.snapshot_date = v_snap_date
      AND (p_org_id IS NULL OR s.organization_id = p_org_id)
      AND (v_clean_role IS NULL OR s.user_role = v_clean_role)
      AND (p_include_internal OR s.is_internal_scope = false)
    GROUP BY s.feature_id
  ),
  missing_features AS (
    SELECT fc.id, fc.feature_key
    FROM public.feature_catalog fc
    WHERE (p_include_internal OR fc.id NOT IN ('PA-001', 'PA-002'))
      AND NOT EXISTS (
        SELECT 1
        FROM public.fuim_entitlement_daily_snapshots s_any
        WHERE v_snap_date IS NOT NULL
          AND s_any.snapshot_date = v_snap_date
          AND s_any.feature_id = fc.id
      )
  ),
  live_active_users AS (
    SELECT
      rp.id AS user_id,
      LOWER(COALESCE(rp.role, 'free_user')) AS user_role,
      rp.org_id AS organization_id,
      COALESCE(o.org_type, rp.organization_type, 'Personal') AS org_type,
      om.id AS membership_id
    FROM public.revos_profiles rp
    LEFT JOIN public.organizations o ON o.id = rp.org_id
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    LEFT JOIN public.organization_subscriptions os
      ON os.organization_id = rp.org_id
    WHERE COALESCE(rp.is_active, true) = true
      AND COALESCE(rp.account_status, 'active') = 'active'
      AND rp.terminated_at IS NULL
      AND (rp.expiration_date IS NULL OR rp.expiration_date >= v_target_date)
      AND (rp.org_id IS NULL OR COALESCE(o.status, 'active') IN ('active', 'pending_setup'))
      AND (om.id IS NULL OR om.status = 'active')
      AND (os.id IS NULL OR (
        os.status NOT IN ('suspended', 'expired', 'canceled')
        AND (os.expires_at IS NULL OR os.expires_at >= (v_target_date::timestamp AT TIME ZONE 'America/Los_Angeles'))
      ))
      AND (p_org_id IS NULL OR rp.org_id = p_org_id)
      AND (v_clean_role IS NULL OR LOWER(COALESCE(rp.role, 'free_user')) = v_clean_role)
      AND (
        p_include_internal
        OR LOWER(COALESCE(rp.role, 'free_user')) NOT IN ('super_admin', 'revos_admin', 'strategic_partner')
      )
  ),
  live_counts AS (
    SELECT
      mf.id AS feature_id,
      COUNT(DISTINCT au.user_id) FILTER (
        WHERE au.user_id IS NOT NULL
          AND COALESCE(
            (
              SELECT ue.is_enabled
              FROM public.user_entitlements ue
              WHERE ue.user_id = au.user_id
                AND (
                  ue.feature_key = mf.id
                  OR ue.feature_key = mf.feature_key
                  OR ue.feature_key = ('feature.' || mf.feature_key)
                )
              ORDER BY ue.updated_at DESC
              LIMIT 1
            ),
            rfm.is_enabled,
            false
          )
          AND (
            au.org_type <> 'Enterprise'
            OR mf.id IN ('PA-001', 'PA-002')
            OR au.membership_id IS NULL
            OR EXISTS (
              SELECT 1 FROM public.membership_license_allocations mla
              WHERE mla.organization_id = au.organization_id
                AND mla.membership_id = au.membership_id
                AND mla.status = 'active'
            )
          )
          AND (
            mf.id IN ('PA-001', 'PA-002')
            OR au.organization_id IS NULL
            OR NOT EXISTS (
              SELECT 1 FROM public.organization_engine_entitlements oee
              WHERE oee.organization_id = au.organization_id
                AND oee.engine_key = CASE
                  WHEN mf.id LIKE 'GTMOS-%' THEN 'gtmos'
                  WHEN mf.id LIKE 'LEAD-%' THEN 'lead_qualification'
                  WHEN mf.id LIKE 'PIPE-%' THEN 'pipeline_assessment'
                  WHEN mf.id = 'REV-000' THEN 'revenue_intelligence'
                  WHEN mf.id = 'T-VE-000' THEN 'value_engineering'
                  ELSE mf.feature_key
                END
                AND oee.is_enabled = false
            )
          )
      )::integer AS entitled_users_count,
      COUNT(DISTINCT au.user_id)::integer AS active_users_count
    FROM missing_features mf
    LEFT JOIN live_active_users au ON TRUE
    LEFT JOIN public.role_feature_matrix rfm
      ON rfm.role = au.user_role AND rfm.feature_id = mf.id
    GROUP BY mf.id
  )
  SELECT sc.feature_id, sc.entitled_users_count, sc.active_users_count
  FROM snap_counts sc
  UNION ALL
  SELECT lc.feature_id, lc.entitled_users_count, lc.active_users_count
  FROM live_counts lc;
END;
$$;

REVOKE ALL ON FUNCTION public.get_fuim_entitled_users_map(DATE, UUID, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_fuim_entitled_users_map(DATE, UUID, TEXT, BOOLEAN) TO service_role;

-- Immediately capture/refresh today's PT entitlement snapshot so newly added
-- features (including PIPE-007) are synced in fuim_entitlement_daily_snapshots.
SELECT public.capture_fuim_entitlement_daily_snapshot(NULL);
