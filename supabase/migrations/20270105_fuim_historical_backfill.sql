-- ==============================================================================
-- Migration: 20270105_fuim_historical_backfill.sql
-- Module: RevOS Feature Usage Intelligence & Monitoring (FUIM) — Backfill & Seed
-- Dependencies: Requires 20270104_fuim_foundation.sql
-- Purpose:
--   1. Idempotently backfills historical telemetry into public.feature_usage_events
--      using deterministic source_ref keys (zero duplicates on re-run):
--        - public.gemini_usage_logs -> mapped via (engine, action) across 31 features
--        - public.resource_consumption_events -> mapped via resource_type
--        - public.revos_auth_audit_logs -> mapped to PA-002 / PA-001 admin governance
--        - public.organization_audit_events -> mapped for engine record actions
--   2. Populates public.fuim_daily_feature_rollups across all backfilled PT dates.
--   3. Captures today's public.fuim_entitlement_daily_snapshots and seeds
--      pre-launch fallback snapshots for historical dates with usage events.
-- Standards: Non-destructive, fully idempotent, orphan-FK guarded.
-- ==============================================================================

-- 1. BACKFILL FROM public.gemini_usage_logs
DO $$
BEGIN
  IF to_regclass('public.gemini_usage_logs') IS NOT NULL
     AND to_regclass('public.feature_usage_events') IS NOT NULL THEN
    WITH mapped_gemini AS (
      SELECT
        l.id,
        l.created_at AS event_ts,
        u.id AS safe_user_id,
        o.id AS safe_org_id,
        om.organizational_unit_id AS safe_unit_id,
        om.id AS safe_membership_id,
        LOWER(COALESCE(rp.role, 'free_user')) AS user_role,
        COALESCE(o.org_type, rp.organization_type, 'Personal') AS org_type,
        CASE
          WHEN l.engine = 'gtmos-api' THEN
            CASE l.action
              WHEN 'enrich' THEN 'GTMOS-001'
              WHEN 'generate-target-accounts' THEN 'GTMOS-002'
              WHEN 'generate-icp' THEN 'GTMOS-003'
              WHEN 'generate-buyer-persona' THEN 'GTMOS-004'
              WHEN 'generate-value-prop' THEN 'GTMOS-005'
              WHEN 'generate-messaging' THEN 'GTMOS-006'
              WHEN 'generate-sales-channel' THEN 'GTMOS-007'
              WHEN 'generate-marketing-demand' THEN 'GTMOS-008'
              WHEN 'generate-enablement-execution' THEN 'GTMOS-009'
              WHEN 'generate-pitch' THEN 'GTMOS-010'
              WHEN 'generate-simulation-heuristics' THEN 'GTMOS-011'
              WHEN 'simulate-recommendations' THEN 'GTMOS-012'
              WHEN 'generate-executive-dashboard' THEN 'GTMOS-013'
              ELSE 'GTMOS-000'
            END
          WHEN l.engine = 'lead-qualification' THEN
            CASE l.action
              WHEN 'generate-qualification-intelligence' THEN 'LEAD-004'
              ELSE 'LEAD-000'
            END
          WHEN l.engine = 'pipeline-assessment' THEN
            CASE l.action
              WHEN 'save-revenue-intelligence' THEN 'PIPE-005'
              WHEN 'generate-revenue-intelligence' THEN 'PIPE-005'
              WHEN 'extract-business-case-intelligence' THEN 'PIPE-006'
              WHEN 'refresh-business-case-intelligence' THEN 'PIPE-006'
              WHEN 'save-business-case-selection' THEN 'PIPE-006'
              ELSE 'PIPE-000'
            END
          WHEN l.engine = 'revenue-intelligence' THEN 'REV-000'
          WHEN l.engine IN ('value-engineering', 'value_engineering') THEN 'T-VE-000'
          ELSE 'GTMOS-000'
        END AS resolved_feature_id,
        CASE WHEN l.request_status = 'blocked_by_quota' THEN 'DENIED' ELSE 'EXECUTE' END AS event_type,
        CASE
          WHEN l.request_status = 'blocked_by_quota' THEN 'denied'
          WHEN l.request_status = 'success' THEN 'success'
          ELSE 'failed'
        END AS execution_status,
        CASE
          WHEN l.request_status = 'blocked_by_quota' THEN 'AI quota or rate limit exceeded (blocked_by_quota)'
          WHEN l.request_status <> 'success' THEN l.request_status
          ELSE NULL
        END AS denial_reason,
        COALESCE(NULLIF(TRIM(l.action), ''), 'unknown') AS action_name,
        l.trace_id,
        l.latency_ms,
        COALESCE(l.credits_consumed, 0) AS ai_credits_used,
        jsonb_strip_nulls(jsonb_build_object(
          'backfill_source', 'gemini_usage_logs',
          'engine', l.engine,
          'model', l.model,
          'http_status', l.http_status
        )) AS metadata
      FROM public.gemini_usage_logs l
      LEFT JOIN auth.users u ON u.id = l.user_id
      LEFT JOIN public.revos_profiles rp ON rp.id = u.id
      LEFT JOIN public.organizations o ON o.id = COALESCE(l.org_id, rp.org_id)
      LEFT JOIN public.organization_memberships om ON om.id = l.membership_id AND om.organization_id = o.id
    )
    INSERT INTO public.feature_usage_events (
      event_ts,
      user_id,
      organization_id,
      organizational_unit_id,
      membership_id,
      user_role,
      org_type,
      feature_id,
      feature_key,
      event_type,
      source_surface,
      execution_status,
      denial_reason,
      action_name,
      trace_id,
      duration_ms,
      ai_credits_used,
      source_ref,
      metadata
    )
    SELECT
      mg.event_ts,
      mg.safe_user_id,
      mg.safe_org_id,
      mg.safe_unit_id,
      mg.safe_membership_id,
      mg.user_role,
      mg.org_type,
      fc.id,
      fc.feature_key,
      mg.event_type,
      'backend_edge',
      mg.execution_status,
      mg.denial_reason,
      mg.action_name,
      mg.trace_id,
      mg.latency_ms,
      mg.ai_credits_used,
      'gemini:' || mg.id::text,
      mg.metadata
    FROM mapped_gemini mg
    JOIN public.feature_catalog fc ON fc.id = mg.resolved_feature_id
    ON CONFLICT (source_ref) WHERE source_ref IS NOT NULL DO NOTHING;
  END IF;
END $$;

-- 2. BACKFILL FROM public.resource_consumption_events
DO $$
BEGIN
  IF to_regclass('public.resource_consumption_events') IS NOT NULL
     AND to_regclass('public.feature_usage_events') IS NOT NULL THEN
    WITH mapped_rce AS (
      SELECT
        rce.id,
        rce.occurred_at AS event_ts,
        u.id AS safe_user_id,
        o.id AS safe_org_id,
        om.organizational_unit_id AS safe_unit_id,
        om.id AS safe_membership_id,
        LOWER(COALESCE(rp.role, 'free_user')) AS user_role,
        COALESCE(o.org_type, rp.organization_type, 'Personal') AS org_type,
        CASE rce.resource_type
          WHEN 'gtmos_campaign' THEN 'GTMOS-000'
          WHEN 'lead_record' THEN 'LEAD-000'
          WHEN 'pipeline_opportunity' THEN 'PIPE-000'
          WHEN 've_business_case' THEN 'T-VE-000'
          ELSE NULL
        END AS resolved_feature_id,
        'resource_' || rce.event_type AS action_name,
        rce.source_record_id AS resource_id,
        jsonb_strip_nulls(jsonb_build_object(
          'backfill_source', 'resource_consumption_events',
          'resource_type', rce.resource_type,
          'source_table', rce.source_table,
          'record_label', rce.record_label
        )) AS metadata
      FROM public.resource_consumption_events rce
      LEFT JOIN auth.users u ON u.id = rce.user_id
      LEFT JOIN public.revos_profiles rp ON rp.id = u.id
      LEFT JOIN public.organizations o ON o.id = COALESCE(rce.org_id, rp.org_id)
      LEFT JOIN public.organization_memberships om ON om.id = rce.membership_id AND om.organization_id = o.id
    )
    INSERT INTO public.feature_usage_events (
      event_ts,
      user_id,
      organization_id,
      organizational_unit_id,
      membership_id,
      user_role,
      org_type,
      feature_id,
      feature_key,
      event_type,
      source_surface,
      execution_status,
      action_name,
      resource_id,
      source_ref,
      metadata
    )
    SELECT
      mr.event_ts,
      mr.safe_user_id,
      mr.safe_org_id,
      mr.safe_unit_id,
      mr.safe_membership_id,
      mr.user_role,
      mr.org_type,
      fc.id,
      fc.feature_key,
      'EXECUTE',
      'db_trigger',
      'success',
      mr.action_name,
      mr.resource_id,
      'resource:' || mr.id::text,
      mr.metadata
    FROM mapped_rce mr
    JOIN public.feature_catalog fc ON fc.id = mr.resolved_feature_id
    ON CONFLICT (source_ref) WHERE source_ref IS NOT NULL DO NOTHING;
  END IF;
END $$;

-- 3. BACKFILL INTERNAL ADMIN GOVERNANCE FROM public.revos_auth_audit_logs (PA-002)
DO $$
BEGIN
  IF to_regclass('public.revos_auth_audit_logs') IS NOT NULL
     AND to_regclass('public.feature_usage_events') IS NOT NULL THEN
    INSERT INTO public.feature_usage_events (
      event_ts,
      user_id,
      organization_id,
      user_role,
      org_type,
      feature_id,
      feature_key,
      event_type,
      source_surface,
      execution_status,
      action_name,
      source_ref,
      metadata
    )
    SELECT
      al.created_at,
      u.id,
      o.id,
      LOWER(COALESCE(rp.role, 'super_admin')),
      COALESCE(o.org_type, rp.organization_type, 'Personal'),
      fc.id,
      fc.feature_key,
      'EXECUTE',
      'backend_edge',
      'success',
      COALESCE(NULLIF(TRIM(al.action), ''), 'governance_action'),
      'auth_audit:' || al.id::text,
      jsonb_build_object('backfill_source', 'revos_auth_audit_logs')
    FROM public.revos_auth_audit_logs al
    JOIN auth.users u ON u.id = al.actor_user_id
    LEFT JOIN public.revos_profiles rp ON rp.id = u.id
    LEFT JOIN public.organizations o ON o.id = rp.org_id
    JOIN public.feature_catalog fc ON fc.id = 'PA-002'
    WHERE al.actor_user_id IS NOT NULL
    ON CONFLICT (source_ref) WHERE source_ref IS NOT NULL DO NOTHING;
  END IF;
END $$;

-- 4. BACKFILL ENGINE COLLABORATION EVENTS FROM public.organization_audit_events
DO $$
BEGIN
  IF to_regclass('public.organization_audit_events') IS NOT NULL
     AND to_regclass('public.feature_usage_events') IS NOT NULL THEN
    WITH mapped_org_audit AS (
      SELECT
        oae.id,
        oae.created_at AS event_ts,
        u.id AS safe_user_id,
        o.id AS safe_org_id,
        om.organizational_unit_id AS safe_unit_id,
        om.id AS safe_membership_id,
        LOWER(COALESCE(rp.role, 'enterprise_user')) AS user_role,
        COALESCE(o.org_type, 'Enterprise') AS org_type,
        CASE
          WHEN LOWER(oae.resource_type) LIKE '%gtmos%' THEN 'GTMOS-000'
          WHEN LOWER(oae.resource_type) LIKE '%lead%' OR LOWER(oae.resource_type) LIKE '%mql%' OR LOWER(oae.resource_type) LIKE '%sql%' THEN 'LEAD-000'
          WHEN LOWER(oae.resource_type) LIKE '%pipeline%' OR LOWER(oae.resource_type) LIKE '%opportunity%' THEN 'PIPE-000'
          WHEN LOWER(oae.resource_type) LIKE '%revenue_intelligence%' THEN 'REV-000'
          WHEN LOWER(oae.resource_type) LIKE '%ve_%' OR LOWER(oae.resource_type) LIKE '%business_case%' THEN 'T-VE-000'
          ELSE NULL
        END AS resolved_feature_id,
        oae.event_type AS action_name,
        oae.resource_id
      FROM public.organization_audit_events oae
      LEFT JOIN auth.users u ON u.id = oae.actor_user_id
      LEFT JOIN public.revos_profiles rp ON rp.id = u.id
      JOIN public.organizations o ON o.id = oae.organization_id
      LEFT JOIN public.organization_memberships om ON om.id = oae.actor_membership_id AND om.organization_id = o.id
    )
    INSERT INTO public.feature_usage_events (
      event_ts,
      user_id,
      organization_id,
      organizational_unit_id,
      membership_id,
      user_role,
      org_type,
      feature_id,
      feature_key,
      event_type,
      source_surface,
      execution_status,
      action_name,
      resource_id,
      source_ref,
      metadata
    )
    SELECT
      moa.event_ts,
      moa.safe_user_id,
      moa.safe_org_id,
      moa.safe_unit_id,
      moa.safe_membership_id,
      moa.user_role,
      moa.org_type,
      fc.id,
      fc.feature_key,
      'EXECUTE',
      'backend_edge',
      'success',
      moa.action_name,
      moa.resource_id,
      'org_audit:' || moa.id::text,
      jsonb_build_object('backfill_source', 'organization_audit_events')
    FROM mapped_org_audit moa
    JOIN public.feature_catalog fc ON fc.id = moa.resolved_feature_id
    ON CONFLICT (source_ref) WHERE source_ref IS NOT NULL DO NOTHING;
  END IF;
END $$;

-- 5. REBUILD DAILY FEATURE ROLLUPS & CAPTURE INITIAL ENTITLEMENT SNAPSHOTS
SELECT public.refresh_fuim_daily_rollups(NULL, NULL);
SELECT public.capture_fuim_entitlement_daily_snapshot(NULL);

-- Seed pre-launch denominator snapshots for historical PT event dates (if absent)
-- so Adoption Rate % works cleanly across historical backfill windows.
DO $$
DECLARE
  v_today_pt DATE := (NOW() AT TIME ZONE 'America/Los_Angeles')::date;
BEGIN
  INSERT INTO public.fuim_entitlement_daily_snapshots (
    snapshot_key,
    snapshot_date,
    feature_id,
    user_role,
    organization_id,
    org_type,
    is_internal_scope,
    active_users_count,
    entitled_users_count,
    captured_at
  )
  SELECT
    d.pt_date::text || '|' || s.feature_id || '|' || s.user_role || '|' || COALESCE(s.organization_id::text, 'none'),
    d.pt_date,
    s.feature_id,
    s.user_role,
    s.organization_id,
    s.org_type,
    s.is_internal_scope,
    s.active_users_count,
    s.entitled_users_count,
    NOW()
  FROM (
    SELECT DISTINCT pt_date
    FROM public.feature_usage_events
    WHERE pt_date < v_today_pt
  ) d
  CROSS JOIN (
    SELECT *
    FROM public.fuim_entitlement_daily_snapshots
    WHERE snapshot_date = v_today_pt
  ) s
  ON CONFLICT (snapshot_key) DO NOTHING;
END $$;
