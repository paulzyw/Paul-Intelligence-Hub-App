-- =============================================================================
-- RevOS EFME Monitoring — Carry Forward Configured DB & Storage Quotas
-- =============================================================================
-- Ensures scheduled and manual snapshots preserve the latest super_admin-saved
-- configured_db_quota_bytes / configured_storage_quota_bytes from
-- public.storage_usage_snapshots instead of resetting to 512 MB / 1 GB defaults.
-- Keeps the exact 3-parameter signature and service_role-only grants intact.
-- Safe to run multiple times (idempotent CREATE OR REPLACE).
-- =============================================================================

CREATE OR REPLACE FUNCTION public.collect_revos_storage_snapshot(
  p_capture_source TEXT DEFAULT 'manual',
  p_db_quota_bytes BIGINT DEFAULT NULL,
  p_storage_quota_bytes BIGINT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_pt_date DATE := (v_now AT TIME ZONE 'America/Los_Angeles')::date;
  v_source TEXT := CASE WHEN LOWER(TRIM(COALESCE(p_capture_source, ''))) = 'scheduled' THEN 'scheduled' ELSE 'manual' END;
  v_prev_db_quota BIGINT;
  v_prev_storage_quota BIGINT;
  v_db_quota BIGINT;
  v_storage_quota BIGINT;
  v_total_db_bytes BIGINT := 0;
  v_public_bytes BIGINT := 0;
  v_total_bucket_bytes BIGINT := 0;
  v_total_bucket_objects INTEGER := 0;
  v_tables_json JSONB := '[]'::jsonb;
  v_buckets_json JSONB := '[]'::jsonb;
  v_snapshot_id UUID;
  v_org RECORD;
  v_tbl_name TEXT;
  v_tbl_list TEXT[] := ARRAY[
    'revos_gtmos_strategies',
    'mql_campaigns',
    'mql_leads',
    'opportunities',
    'pipeline_opportunities',
    'pipeline_assessments',
    'pipeline_evidence',
    'ri_analysis_runs',
    've_projects',
    've_evidence',
    've_business_cases',
    'gemini_usage_logs',
    'resource_consumption_events',
    'revos_profiles',
    'organization_subscriptions'
  ];
  v_avg_bytes NUMERIC := 0;
  v_org_rows BIGINT := 0;
  v_est_db BIGINT := 0;
  v_rec_total BIGINT := 0;
  v_gtmos_bytes BIGINT := 0;
  v_leads_bytes BIGINT := 0;
  v_pipe_bytes BIGINT := 0;
  v_ri_bytes BIGINT := 0;
  v_ve_bytes BIGINT := 0;
  v_tel_bytes BIGINT := 0;
  v_ve_storage_bytes BIGINT := 0;
  v_ve_storage_objs INTEGER := 0;
  v_orgs_processed INTEGER := 0;
BEGIN
  -- Inherit most recently configured quota benchmarks when caller passes NULL
  SELECT s.configured_db_quota_bytes, s.configured_storage_quota_bytes
  INTO v_prev_db_quota, v_prev_storage_quota
  FROM public.storage_usage_snapshots s
  ORDER BY s.snapshot_date DESC
  LIMIT 1;

  v_db_quota := COALESCE(NULLIF(p_db_quota_bytes, 0), NULLIF(v_prev_db_quota, 0), 536870912);
  v_storage_quota := COALESCE(NULLIF(p_storage_quota_bytes, 0), NULLIF(v_prev_storage_quota, 0), 1073741824);

  v_total_db_bytes := COALESCE(pg_database_size(current_database()), 0);

  SELECT COALESCE(SUM(pg_total_relation_size(c.oid)), 0)::bigint
  INTO v_public_bytes
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind IN ('r', 'p', 'm');

  SELECT COALESCE(
    jsonb_agg(t.row_json ORDER BY (t.row_json->>'total_bytes')::bigint DESC),
    '[]'::jsonb
  )
  INTO v_tables_json
  FROM (
    SELECT jsonb_build_object(
      'table_name', c.relname,
      'row_estimate', GREATEST(0, COALESCE(s.n_live_tup, c.reltuples::bigint, 0)),
      'total_bytes', pg_total_relation_size(c.oid),
      'table_bytes', pg_relation_size(c.oid),
      'index_bytes', pg_indexes_size(c.oid),
      'toast_bytes', GREATEST(0, pg_total_relation_size(c.oid) - pg_relation_size(c.oid) - pg_indexes_size(c.oid))
    ) AS row_json
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
    ORDER BY pg_total_relation_size(c.oid) DESC
    LIMIT 35
  ) t;

  BEGIN
    IF to_regclass('storage.objects') IS NOT NULL THEN
      SELECT
        COALESCE(SUM(COALESCE((so.metadata->>'size')::bigint, 0)), 0)::bigint,
        COUNT(*)::integer
      INTO v_total_bucket_bytes, v_total_bucket_objects
      FROM storage.objects so;

      SELECT COALESCE(
        jsonb_agg(b.bucket_json ORDER BY (b.bucket_json->>'total_bytes')::bigint DESC),
        '[]'::jsonb
      )
      INTO v_buckets_json
      FROM (
        SELECT jsonb_build_object(
          'bucket_id', COALESCE(so.bucket_id, 'default'),
          'object_count', COUNT(*)::integer,
          'total_bytes', COALESCE(SUM(COALESCE((so.metadata->>'size')::bigint, 0)), 0)::bigint
        ) AS bucket_json
        FROM storage.objects so
        GROUP BY COALESCE(so.bucket_id, 'default')
      ) b;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_total_bucket_bytes := 0;
    v_total_bucket_objects := 0;
    v_buckets_json := '[]'::jsonb;
  END;

  INSERT INTO public.storage_usage_snapshots (
    snapshot_date,
    captured_at,
    capture_source,
    total_database_bytes,
    public_schema_bytes,
    total_storage_bucket_bytes,
    total_storage_objects,
    configured_db_quota_bytes,
    configured_storage_quota_bytes,
    table_breakdown,
    bucket_breakdown
  )
  VALUES (
    v_pt_date,
    v_now,
    v_source,
    v_total_db_bytes,
    v_public_bytes,
    v_total_bucket_bytes,
    v_total_bucket_objects,
    v_db_quota,
    v_storage_quota,
    v_tables_json,
    v_buckets_json
  )
  ON CONFLICT (snapshot_date) DO UPDATE SET
    captured_at = EXCLUDED.captured_at,
    capture_source = EXCLUDED.capture_source,
    total_database_bytes = EXCLUDED.total_database_bytes,
    public_schema_bytes = EXCLUDED.public_schema_bytes,
    total_storage_bucket_bytes = EXCLUDED.total_storage_bucket_bytes,
    total_storage_objects = EXCLUDED.total_storage_objects,
    configured_db_quota_bytes = CASE WHEN p_db_quota_bytes IS NOT NULL THEN EXCLUDED.configured_db_quota_bytes ELSE public.storage_usage_snapshots.configured_db_quota_bytes END,
    configured_storage_quota_bytes = CASE WHEN p_storage_quota_bytes IS NOT NULL THEN EXCLUDED.configured_storage_quota_bytes ELSE public.storage_usage_snapshots.configured_storage_quota_bytes END,
    table_breakdown = EXCLUDED.table_breakdown,
    bucket_breakdown = EXCLUDED.bucket_breakdown
  RETURNING id INTO v_snapshot_id;

  FOR v_org IN
    SELECT o.id
    FROM public.organizations o
  LOOP
    v_est_db := 0;
    v_rec_total := 0;
    v_gtmos_bytes := 0;
    v_leads_bytes := 0;
    v_pipe_bytes := 0;
    v_ri_bytes := 0;
    v_ve_bytes := 0;
    v_tel_bytes := 0;
    v_ve_storage_bytes := 0;
    v_ve_storage_objs := 0;

    FOREACH v_tbl_name IN ARRAY v_tbl_list LOOP
      IF to_regclass('public.' || v_tbl_name) IS NULL THEN
        CONTINUE;
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns ic
        WHERE ic.table_schema = 'public'
          AND ic.table_name = v_tbl_name
          AND ic.column_name = 'org_id'
      ) AND NOT EXISTS (
        SELECT 1
        FROM information_schema.columns ic
        WHERE ic.table_schema = 'public'
          AND ic.table_name = v_tbl_name
          AND ic.column_name = 'organization_id'
      ) THEN
        CONTINUE;
      END IF;

      SELECT
        CASE
          WHEN GREATEST(COALESCE(s.n_live_tup, 0), 0) > 0
            THEN pg_total_relation_size(c.oid)::numeric / GREATEST(s.n_live_tup, 1)
          ELSE 1024::numeric
        END
      INTO v_avg_bytes
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
      WHERE n.nspname = 'public'
        AND c.relname = v_tbl_name
      LIMIT 1;

      IF EXISTS (
        SELECT 1 FROM information_schema.columns ic
        WHERE ic.table_schema = 'public' AND ic.table_name = v_tbl_name AND ic.column_name = 'org_id'
      ) THEN
        EXECUTE format('SELECT COUNT(*)::bigint FROM public.%I WHERE org_id = $1', v_tbl_name)
          INTO v_org_rows USING v_org.id;
      ELSE
        EXECUTE format('SELECT COUNT(*)::bigint FROM public.%I WHERE organization_id = $1', v_tbl_name)
          INTO v_org_rows USING v_org.id;
      END IF;

      v_org_rows := COALESCE(v_org_rows, 0);
      v_rec_total := v_rec_total + v_org_rows;

      IF v_tbl_name = 'revos_gtmos_strategies' THEN
        v_gtmos_bytes := v_gtmos_bytes + ROUND(v_org_rows * COALESCE(v_avg_bytes, 1024))::bigint;
      ELSIF v_tbl_name IN ('mql_campaigns', 'mql_leads', 'opportunities') THEN
        v_leads_bytes := v_leads_bytes + ROUND(v_org_rows * COALESCE(v_avg_bytes, 1024))::bigint;
      ELSIF v_tbl_name IN ('pipeline_opportunities', 'pipeline_assessments', 'pipeline_evidence') THEN
        v_pipe_bytes := v_pipe_bytes + ROUND(v_org_rows * COALESCE(v_avg_bytes, 1024))::bigint;
      ELSIF v_tbl_name = 'ri_analysis_runs' THEN
        v_ri_bytes := v_ri_bytes + ROUND(v_org_rows * COALESCE(v_avg_bytes, 1024))::bigint;
      ELSIF v_tbl_name IN ('ve_projects', 've_evidence', 've_business_cases') THEN
        v_ve_bytes := v_ve_bytes + ROUND(v_org_rows * COALESCE(v_avg_bytes, 1024))::bigint;
      ELSE
        v_tel_bytes := v_tel_bytes + ROUND(v_org_rows * COALESCE(v_avg_bytes, 1024))::bigint;
      END IF;
    END LOOP;

    v_est_db := v_gtmos_bytes + v_leads_bytes + v_pipe_bytes + v_ri_bytes + v_ve_bytes + v_tel_bytes;

    IF to_regclass('public.ve_evidence') IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 've_evidence' AND column_name = 'file_size_bytes'
      )
      AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 've_evidence' AND column_name = 'org_id'
      ) THEN
      SELECT
        COALESCE(SUM(COALESCE(ve.file_size_bytes, 0)), 0)::bigint,
        COUNT(*) FILTER (WHERE COALESCE(ve.file_size_bytes, 0) > 0)::integer
      INTO v_ve_storage_bytes, v_ve_storage_objs
      FROM public.ve_evidence ve
      WHERE ve.org_id = v_org.id;
    END IF;

    INSERT INTO public.org_storage_snapshots (
      snapshot_id,
      snapshot_date,
      organization_id,
      estimated_db_bytes,
      storage_object_bytes,
      storage_object_count,
      total_footprint_bytes,
      total_records_count,
      module_breakdown
    )
    VALUES (
      v_snapshot_id,
      v_pt_date,
      v_org.id,
      v_est_db,
      v_ve_storage_bytes,
      v_ve_storage_objs,
      v_est_db + v_ve_storage_bytes,
      v_rec_total,
      jsonb_build_object(
        'gtmos_bytes', v_gtmos_bytes,
        'leads_bytes', v_leads_bytes,
        'pipeline_bytes', v_pipe_bytes,
        'ri_bytes', v_ri_bytes,
        've_bytes', v_ve_bytes,
        'telemetry_bytes', v_tel_bytes,
        've_storage_bytes', v_ve_storage_bytes
      )
    )
    ON CONFLICT (snapshot_date, organization_id) DO UPDATE SET
      snapshot_id = EXCLUDED.snapshot_id,
      estimated_db_bytes = EXCLUDED.estimated_db_bytes,
      storage_object_bytes = EXCLUDED.storage_object_bytes,
      storage_object_count = EXCLUDED.storage_object_count,
      total_footprint_bytes = EXCLUDED.total_footprint_bytes,
      total_records_count = EXCLUDED.total_records_count,
      module_breakdown = EXCLUDED.module_breakdown;

    v_orgs_processed := v_orgs_processed + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'status', 'ok',
    'snapshot_id', v_snapshot_id,
    'snapshot_date', v_pt_date,
    'capture_source', v_source,
    'total_database_bytes', v_total_db_bytes,
    'public_schema_bytes', v_public_bytes,
    'total_storage_bucket_bytes', v_total_bucket_bytes,
    'total_storage_objects', v_total_bucket_objects,
    'configured_db_quota_bytes', v_db_quota,
    'configured_storage_quota_bytes', v_storage_quota,
    'organizations_processed', v_orgs_processed
  );
END;
$$;

REVOKE ALL ON FUNCTION public.collect_revos_storage_snapshot(TEXT, BIGINT, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.collect_revos_storage_snapshot(TEXT, BIGINT, BIGINT) TO service_role;
