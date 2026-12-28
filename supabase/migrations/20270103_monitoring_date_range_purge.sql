-- =============================================================================
-- RevOS EFME Monitoring — Date-Range Historical Data Purge RPC
-- =============================================================================
-- Creates a service_role-only, atomic PostgreSQL RPC enabling super_admin
-- (verified via Edge Function with fresh password re-authentication) to preview
-- or delete historical monitoring records across the 5 allowed monitoring tables
-- for a custom Pacific Time (America/Los_Angeles) date range.
--
-- Protected & NEVER deleted by this RPC:
--   - public.revos_auth_audit_logs (immutable security/governance ledger)
--   - public.gemini_usage_buckets / public.organization_gemini_usage_buckets
--   - organizations, subscriptions, memberships, profiles, rate cards, matrices
--   - commercial engine records (campaigns, leads, opportunities, business cases)
--   - the latest public.storage_usage_snapshots row (preserves custom quotas)
--
-- Safe to run multiple times (idempotent CREATE OR REPLACE).
-- =============================================================================

CREATE OR REPLACE FUNCTION public.purge_revos_monitoring_data(
  p_start_date DATE,
  p_end_date DATE,
  p_datasets TEXT[],
  p_dry_run BOOLEAN DEFAULT true,
  p_actor_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_allowed_datasets CONSTANT TEXT[] := ARRAY[
    'gemini_usage_logs',
    'resource_consumption_events',
    'storage_usage_snapshots',
    'entitlement_reconciliation_logs',
    'ai_credit_period_summaries'
  ];
  v_requested TEXT[] := ARRAY[]::TEXT[];
  v_ds TEXT;
  v_start_ts TIMESTAMPTZ;
  v_end_excl_ts TIMESTAMPTZ;
  v_pt_now_date DATE := (NOW() AT TIME ZONE 'America/Los_Angeles')::date;
  v_current_pt_month TEXT := to_char(NOW() AT TIME ZONE 'America/Los_Angeles', 'YYYY-MM');
  v_touches_current_month BOOLEAN := false;
  v_latest_snapshot_id UUID := NULL;
  v_latest_snapshot_date DATE := NULL;
  v_latest_snapshot_in_range BOOLEAN := false;

  v_gemini_count BIGINT := 0;
  v_resource_count BIGINT := 0;
  v_storage_count BIGINT := 0;
  v_org_storage_cascade_count BIGINT := 0;
  v_recon_count BIGINT := 0;
  v_summary_count BIGINT := 0;
  v_covered_months TEXT[] := ARRAY[]::TEXT[];
  v_total_count BIGINT := 0;
  v_row_count BIGINT := 0;
BEGIN
  IF p_start_date IS NULL OR p_end_date IS NULL THEN
    RAISE EXCEPTION 'Both p_start_date and p_end_date are required.'
      USING ERRCODE = '22023';
  END IF;

  IF p_start_date > p_end_date THEN
    RAISE EXCEPTION 'p_start_date (%) cannot be after p_end_date (%).', p_start_date, p_end_date
      USING ERRCODE = '22023';
  END IF;

  IF p_datasets IS NULL OR COALESCE(array_length(p_datasets, 1), 0) = 0 THEN
    RAISE EXCEPTION 'At least one monitoring dataset must be selected.'
      USING ERRCODE = '22023';
  END IF;

  -- Strictly validate and deduplicate requested datasets against allowlist
  FOREACH v_ds IN ARRAY p_datasets LOOP
    IF NOT (v_ds = ANY(v_allowed_datasets)) THEN
      RAISE EXCEPTION 'Dataset "%" is protected or invalid and cannot be purged.', COALESCE(v_ds, '')
        USING ERRCODE = '22023';
    END IF;
    IF NOT (v_ds = ANY(v_requested)) THEN
      v_requested := array_append(v_requested, v_ds);
    END IF;
  END LOOP;

  -- Convert inclusive PT calendar dates into exact half-open UTC boundaries (DST-safe)
  v_start_ts := (p_start_date::timestamp AT TIME ZONE 'America/Los_Angeles');
  v_end_excl_ts := ((p_end_date + 1)::timestamp AT TIME ZONE 'America/Los_Angeles');
  v_touches_current_month := (
    to_char(p_start_date, 'YYYY-MM') <= v_current_pt_month
    AND to_char(p_end_date, 'YYYY-MM') >= v_current_pt_month
  );

  -- Compute fully covered calendar months for monthly summary archives (YYYY-MM)
  SELECT COALESCE(array_agg(m_str ORDER BY m_str), ARRAY[]::TEXT[])
  INTO v_covered_months
  FROM (
    SELECT to_char(gs, 'YYYY-MM') AS m_str
    FROM generate_series(
      date_trunc('month', p_start_date)::date,
      date_trunc('month', p_end_date)::date,
      interval '1 month'
    ) AS gs
    WHERE p_start_date <= gs::date
      AND p_end_date >= (gs + interval '1 month - 1 day')::date
  ) sub;

  -- Preserve the newest storage snapshot so configured DB/Storage quotas survive purge
  IF 'storage_usage_snapshots' = ANY(v_requested) AND to_regclass('public.storage_usage_snapshots') IS NOT NULL THEN
    SELECT s.id, s.snapshot_date
    INTO v_latest_snapshot_id, v_latest_snapshot_date
    FROM public.storage_usage_snapshots s
    ORDER BY s.snapshot_date DESC
    LIMIT 1;

    IF v_latest_snapshot_date IS NOT NULL
      AND v_latest_snapshot_date >= p_start_date
      AND v_latest_snapshot_date <= p_end_date THEN
      v_latest_snapshot_in_range := true;
    END IF;
  END IF;

  -- 1. public.gemini_usage_logs (created_at)
  IF 'gemini_usage_logs' = ANY(v_requested) AND to_regclass('public.gemini_usage_logs') IS NOT NULL THEN
    IF p_dry_run THEN
      SELECT COUNT(*)::bigint INTO v_gemini_count
      FROM public.gemini_usage_logs
      WHERE created_at >= v_start_ts AND created_at < v_end_excl_ts;
    ELSE
      DELETE FROM public.gemini_usage_logs
      WHERE created_at >= v_start_ts AND created_at < v_end_excl_ts;
      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_gemini_count := v_row_count;
    END IF;
  END IF;

  -- 2. public.resource_consumption_events (occurred_at)
  IF 'resource_consumption_events' = ANY(v_requested) AND to_regclass('public.resource_consumption_events') IS NOT NULL THEN
    IF p_dry_run THEN
      SELECT COUNT(*)::bigint INTO v_resource_count
      FROM public.resource_consumption_events
      WHERE occurred_at >= v_start_ts AND occurred_at < v_end_excl_ts;
    ELSE
      DELETE FROM public.resource_consumption_events
      WHERE occurred_at >= v_start_ts AND occurred_at < v_end_excl_ts;
      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_resource_count := v_row_count;
    END IF;
  END IF;

  -- 3. public.storage_usage_snapshots (snapshot_date, preserving newest row; cascades org_storage_snapshots)
  IF 'storage_usage_snapshots' = ANY(v_requested) AND to_regclass('public.storage_usage_snapshots') IS NOT NULL THEN
    IF p_dry_run THEN
      SELECT COUNT(*)::bigint INTO v_storage_count
      FROM public.storage_usage_snapshots s
      WHERE s.snapshot_date >= p_start_date
        AND s.snapshot_date <= p_end_date
        AND (v_latest_snapshot_id IS NULL OR s.id <> v_latest_snapshot_id);

      IF to_regclass('public.org_storage_snapshots') IS NOT NULL THEN
        SELECT COUNT(*)::bigint INTO v_org_storage_cascade_count
        FROM public.org_storage_snapshots o
        JOIN public.storage_usage_snapshots s ON s.id = o.snapshot_id
        WHERE s.snapshot_date >= p_start_date
          AND s.snapshot_date <= p_end_date
          AND (v_latest_snapshot_id IS NULL OR s.id <> v_latest_snapshot_id);
      END IF;
    ELSE
      IF to_regclass('public.org_storage_snapshots') IS NOT NULL THEN
        SELECT COUNT(*)::bigint INTO v_org_storage_cascade_count
        FROM public.org_storage_snapshots o
        JOIN public.storage_usage_snapshots s ON s.id = o.snapshot_id
        WHERE s.snapshot_date >= p_start_date
          AND s.snapshot_date <= p_end_date
          AND (v_latest_snapshot_id IS NULL OR s.id <> v_latest_snapshot_id);
      END IF;

      DELETE FROM public.storage_usage_snapshots s
      WHERE s.snapshot_date >= p_start_date
        AND s.snapshot_date <= p_end_date
        AND (v_latest_snapshot_id IS NULL OR s.id <> v_latest_snapshot_id);
      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_storage_count := v_row_count;
    END IF;
  END IF;

  -- 4. public.entitlement_reconciliation_logs (detected_at)
  IF 'entitlement_reconciliation_logs' = ANY(v_requested) AND to_regclass('public.entitlement_reconciliation_logs') IS NOT NULL THEN
    IF p_dry_run THEN
      SELECT COUNT(*)::bigint INTO v_recon_count
      FROM public.entitlement_reconciliation_logs
      WHERE detected_at >= v_start_ts AND detected_at < v_end_excl_ts;
    ELSE
      DELETE FROM public.entitlement_reconciliation_logs
      WHERE detected_at >= v_start_ts AND detected_at < v_end_excl_ts;
      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_recon_count := v_row_count;
    END IF;
  END IF;

  -- 5. public.ai_credit_period_summaries (fully covered calendar months only)
  IF 'ai_credit_period_summaries' = ANY(v_requested)
    AND to_regclass('public.ai_credit_period_summaries') IS NOT NULL
    AND COALESCE(array_length(v_covered_months, 1), 0) > 0 THEN
    IF p_dry_run THEN
      SELECT COUNT(*)::bigint INTO v_summary_count
      FROM public.ai_credit_period_summaries
      WHERE period_month = ANY(v_covered_months);
    ELSE
      DELETE FROM public.ai_credit_period_summaries
      WHERE period_month = ANY(v_covered_months);
      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_summary_count := v_row_count;
    END IF;
  END IF;

  v_total_count := v_gemini_count + v_resource_count + v_storage_count + v_recon_count + v_summary_count;

  -- Record immutable audit log atomically inside the same transaction for real purges
  IF NOT p_dry_run AND to_regclass('public.revos_auth_audit_logs') IS NOT NULL THEN
    INSERT INTO public.revos_auth_audit_logs (
      actor_user_id,
      target_user_id,
      action,
      details
    )
    VALUES (
      p_actor_user_id,
      NULL,
      'monitoring_purge_data',
      jsonb_build_object(
        'start_date_pt', p_start_date,
        'end_date_pt', p_end_date,
        'datasets', v_requested,
        'touches_current_month', v_touches_current_month,
        'covered_summary_months', v_covered_months,
        'preserved_latest_snapshot_date', CASE WHEN v_latest_snapshot_in_range THEN v_latest_snapshot_date ELSE NULL END,
        'deleted_counts', jsonb_build_object(
          'gemini_usage_logs', v_gemini_count,
          'resource_consumption_events', v_resource_count,
          'storage_usage_snapshots', v_storage_count,
          'org_storage_snapshots_cascaded', v_org_storage_cascade_count,
          'entitlement_reconciliation_logs', v_recon_count,
          'ai_credit_period_summaries', v_summary_count
        ),
        'total_deleted', v_total_count
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'dry_run', p_dry_run,
    'start_date_pt', p_start_date,
    'end_date_pt', p_end_date,
    'pt_today', v_pt_now_date,
    'current_pt_month', v_current_pt_month,
    'touches_current_month', v_touches_current_month,
    'datasets', v_requested,
    'covered_summary_months', v_covered_months,
    'latest_snapshot_preserved', v_latest_snapshot_in_range,
    'latest_snapshot_date', CASE WHEN v_latest_snapshot_in_range THEN v_latest_snapshot_date ELSE NULL END,
    'counts', jsonb_build_object(
      'gemini_usage_logs', v_gemini_count,
      'resource_consumption_events', v_resource_count,
      'storage_usage_snapshots', v_storage_count,
      'org_storage_snapshots_cascaded', v_org_storage_cascade_count,
      'entitlement_reconciliation_logs', v_recon_count,
      'ai_credit_period_summaries', v_summary_count
    ),
    'total_rows', v_total_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.purge_revos_monitoring_data(DATE, DATE, TEXT[], BOOLEAN, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_revos_monitoring_data(DATE, DATE, TEXT[], BOOLEAN, UUID) TO service_role;
