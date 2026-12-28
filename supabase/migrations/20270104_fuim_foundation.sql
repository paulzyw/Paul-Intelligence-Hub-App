-- ==============================================================================
-- Migration: 20270104_fuim_foundation.sql
-- Module: RevOS Feature Usage Intelligence & Monitoring (FUIM) — Phase 1 Schema
-- Confirmed Architectural Decisions:
--   1. Reporting Timezone: Pacific Time (America/Los_Angeles, PT)
--   2. Workspace Access Scope: PA-002 (super_admin-only in RevOS Console)
--   3. Feature Coverage: Dynamic sync against all public.feature_catalog rows
--      (currently 31 features including PIPE-006 Business Case Intelligence)
--   4. Customer vs Internal Isolation: Excludes internal roles (super_admin,
--      revos_admin, strategic_partner) & PA-001/PA-002 by default (toggleable)
--   5. Event Capture Model: Hybrid Server-Verified ('ACCESS','VIEW','EXECUTE',
--      'EXPORT','DENIED' across 'backend_edge','client_verified','db_trigger')
--   6. Deletion Governance: Supports super_admin password-reauthenticated
--      date-range purge via purge_revos_fuim_data() while protecting
--      revos_auth_audit_logs, feature_catalog, and role_feature_matrix
--   7. Historical Denominators: Daily entitlement snapshots + change history
--      triggers + pre-aggregated daily rollups in America/Los_Angeles PT
-- Standards: Post-May 2026 Supabase Data API explicit GRANTs, strict RLS,
--            zero anon access, zero cross-tenant bypass (AGENTS.md).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. GRANULAR FUIM PERMISSIONS IN public.role_permissions
-- ------------------------------------------------------------------------------
INSERT INTO public.role_permissions (role, permission_key, description)
VALUES
  ('super_admin', 'fuim.view', 'View RevOS Feature Usage Intelligence & Monitoring (FUIM) dashboard'),
  ('super_admin', 'fuim.export', 'Export FUIM feature adoption, heatmaps, and usage event audit logs'),
  ('super_admin', 'fuim.reconcile', 'Rebuild FUIM daily rollups and refresh daily entitlement snapshots'),
  ('super_admin', 'fuim.purge', 'Execute super_admin password-reauthenticated date-range purge on FUIM telemetry'),
  ('free_user', 'fuim.track_client', 'Emit authenticated server-verified client telemetry events'),
  ('paid_user', 'fuim.track_client', 'Emit authenticated server-verified client telemetry events'),
  ('super_paid_user', 'fuim.track_client', 'Emit authenticated server-verified client telemetry events'),
  ('enterprise_user', 'fuim.track_client', 'Emit authenticated server-verified client telemetry events'),
  ('strategic_partner', 'fuim.track_client', 'Emit authenticated server-verified client telemetry events'),
  ('revos_admin', 'fuim.track_client', 'Emit authenticated server-verified client telemetry events'),
  ('super_admin', 'fuim.track_client', 'Emit authenticated server-verified client telemetry events')
ON CONFLICT (role, permission_key) DO UPDATE SET
  description = EXCLUDED.description;

-- ------------------------------------------------------------------------------
-- 2. PRIMARY TELEMETRY LEDGER: public.feature_usage_events
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.feature_usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  pt_date DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'America/Los_Angeles')::date),
  pt_hour INTEGER NOT NULL DEFAULT EXTRACT(HOUR FROM (NOW() AT TIME ZONE 'America/Los_Angeles'))::integer
    CHECK (pt_hour >= 0 AND pt_hour <= 23),
  pt_dow INTEGER NOT NULL DEFAULT EXTRACT(DOW FROM (NOW() AT TIME ZONE 'America/Los_Angeles'))::integer
    CHECK (pt_dow >= 0 AND pt_dow <= 6),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,
  membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  user_role TEXT NOT NULL DEFAULT 'free_user',
  org_type TEXT NOT NULL DEFAULT 'Personal',
  feature_id TEXT NOT NULL REFERENCES public.feature_catalog(id) ON DELETE RESTRICT,
  feature_key TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('ACCESS', 'VIEW', 'EXECUTE', 'EXPORT', 'DENIED')),
  source_surface TEXT NOT NULL DEFAULT 'backend_edge'
    CHECK (source_surface IN ('backend_edge', 'client_verified', 'db_trigger')),
  execution_status TEXT NOT NULL DEFAULT 'success'
    CHECK (execution_status IN ('success', 'denied', 'failed')),
  denial_reason TEXT,
  action_name TEXT NOT NULL DEFAULT 'unknown',
  trace_id TEXT,
  resource_id TEXT,
  duration_ms INTEGER CHECK (duration_ms IS NULL OR duration_ms >= 0),
  ai_credits_used NUMERIC(18, 6) NOT NULL DEFAULT 0 CHECK (ai_credits_used >= 0),
  is_internal_actor BOOLEAN NOT NULL DEFAULT false,
  source_ref TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_feature_usage_events_source_ref
  ON public.feature_usage_events (source_ref)
  WHERE source_ref IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_fuim_events_pt_date_feature_type
  ON public.feature_usage_events (pt_date DESC, feature_id, event_type);

CREATE INDEX IF NOT EXISTS idx_fuim_events_feature_date
  ON public.feature_usage_events (feature_id, pt_date DESC);

CREATE INDEX IF NOT EXISTS idx_fuim_events_user_date
  ON public.feature_usage_events (user_id, pt_date DESC);

CREATE INDEX IF NOT EXISTS idx_fuim_events_org_date
  ON public.feature_usage_events (organization_id, pt_date DESC);

CREATE INDEX IF NOT EXISTS idx_fuim_events_role_date
  ON public.feature_usage_events (user_role, pt_date DESC);

CREATE INDEX IF NOT EXISTS idx_fuim_events_internal_date
  ON public.feature_usage_events (is_internal_actor, pt_date DESC);

CREATE INDEX IF NOT EXISTS idx_fuim_events_ts
  ON public.feature_usage_events (event_ts DESC);

-- Deterministic PT calendar stamping BEFORE INSERT
CREATE OR REPLACE FUNCTION public.sync_fuim_event_pt_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ts TIMESTAMPTZ := COALESCE(NEW.event_ts, NOW());
  v_pt_ts TIMESTAMP := v_ts AT TIME ZONE 'America/Los_Angeles';
  v_role TEXT := LOWER(COALESCE(NULLIF(TRIM(NEW.user_role), ''), 'free_user'));
  v_feat_key TEXT;
BEGIN
  NEW.event_ts := v_ts;
  NEW.pt_date := v_pt_ts::date;
  NEW.pt_hour := EXTRACT(HOUR FROM v_pt_ts)::integer;
  NEW.pt_dow := EXTRACT(DOW FROM v_pt_ts)::integer;
  NEW.user_role := v_role;
  NEW.org_type := CASE WHEN LOWER(COALESCE(NEW.org_type, '')) = 'enterprise' THEN 'Enterprise' ELSE 'Personal' END;

  IF NULLIF(TRIM(COALESCE(NEW.feature_key, '')), '') IS NULL THEN
    SELECT fc.feature_key INTO v_feat_key
    FROM public.feature_catalog fc
    WHERE fc.id = NEW.feature_id
    LIMIT 1;
    NEW.feature_key := COALESCE(v_feat_key, NEW.feature_id);
  END IF;

  NEW.is_internal_actor := (
    v_role IN ('super_admin', 'revos_admin', 'strategic_partner')
    OR NEW.feature_id IN ('PA-001', 'PA-002')
  );

  IF NEW.event_type = 'DENIED' THEN
    NEW.execution_status := 'denied';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_fuim_event_pt_fields() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_fuim_event_pt_fields() TO service_role;

DROP TRIGGER IF EXISTS trg_sync_fuim_event_pt_fields ON public.feature_usage_events;
CREATE TRIGGER trg_sync_fuim_event_pt_fields
  BEFORE INSERT ON public.feature_usage_events
  FOR EACH ROW EXECUTE FUNCTION public.sync_fuim_event_pt_fields();

-- Strict Post-May 2026 Grants & Zero-Anon RLS on feature_usage_events
REVOKE ALL ON TABLE public.feature_usage_events FROM anon;
GRANT SELECT ON TABLE public.feature_usage_events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.feature_usage_events TO service_role;

ALTER TABLE public.feature_usage_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view own feature usage events" ON public.feature_usage_events;
CREATE POLICY "Users view own feature usage events"
  ON public.feature_usage_events
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Service role full access on feature_usage_events" ON public.feature_usage_events;
CREATE POLICY "Service role full access on feature_usage_events"
  ON public.feature_usage_events
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 3. PRE-AGGREGATED DAILY ROLLUPS: public.fuim_daily_feature_rollups
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fuim_daily_feature_rollups (
  bucket_key TEXT PRIMARY KEY,
  usage_date DATE NOT NULL,
  feature_id TEXT NOT NULL REFERENCES public.feature_catalog(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,
  user_role TEXT NOT NULL DEFAULT 'free_user',
  org_type TEXT NOT NULL DEFAULT 'Personal',
  is_internal_scope BOOLEAN NOT NULL DEFAULT false,
  access_count INTEGER NOT NULL DEFAULT 0 CHECK (access_count >= 0),
  view_count INTEGER NOT NULL DEFAULT 0 CHECK (view_count >= 0),
  execute_count INTEGER NOT NULL DEFAULT 0 CHECK (execute_count >= 0),
  export_count INTEGER NOT NULL DEFAULT 0 CHECK (export_count >= 0),
  denied_count INTEGER NOT NULL DEFAULT 0 CHECK (denied_count >= 0),
  failed_count INTEGER NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  total_events INTEGER NOT NULL DEFAULT 0 CHECK (total_events >= 0),
  unique_users INTEGER NOT NULL DEFAULT 0 CHECK (unique_users >= 0),
  total_duration_ms BIGINT NOT NULL DEFAULT 0 CHECK (total_duration_ms >= 0),
  duration_samples INTEGER NOT NULL DEFAULT 0 CHECK (duration_samples >= 0),
  total_ai_credits NUMERIC(18, 6) NOT NULL DEFAULT 0 CHECK (total_ai_credits >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fuim_rollups_date_feature
  ON public.fuim_daily_feature_rollups (usage_date DESC, feature_id);

CREATE INDEX IF NOT EXISTS idx_fuim_rollups_org_date
  ON public.fuim_daily_feature_rollups (organization_id, usage_date DESC);

CREATE INDEX IF NOT EXISTS idx_fuim_rollups_role_date
  ON public.fuim_daily_feature_rollups (user_role, usage_date DESC);

CREATE INDEX IF NOT EXISTS idx_fuim_rollups_internal_date
  ON public.fuim_daily_feature_rollups (is_internal_scope, usage_date DESC);

REVOKE ALL ON TABLE public.fuim_daily_feature_rollups FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.fuim_daily_feature_rollups TO service_role;

ALTER TABLE public.fuim_daily_feature_rollups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on fuim_daily_feature_rollups" ON public.fuim_daily_feature_rollups;
CREATE POLICY "Service role full access on fuim_daily_feature_rollups"
  ON public.fuim_daily_feature_rollups
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 4. ENTITLEMENT DAILY SNAPSHOTS & CHANGE AUDIT HISTORY
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fuim_entitlement_daily_snapshots (
  snapshot_key TEXT PRIMARY KEY,
  snapshot_date DATE NOT NULL,
  feature_id TEXT NOT NULL REFERENCES public.feature_catalog(id) ON DELETE CASCADE,
  user_role TEXT NOT NULL,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  org_type TEXT NOT NULL DEFAULT 'Personal',
  is_internal_scope BOOLEAN NOT NULL DEFAULT false,
  active_users_count INTEGER NOT NULL DEFAULT 0 CHECK (active_users_count >= 0),
  entitled_users_count INTEGER NOT NULL DEFAULT 0 CHECK (entitled_users_count >= 0),
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fuim_ent_snap_date_feature
  ON public.fuim_entitlement_daily_snapshots (snapshot_date DESC, feature_id);

CREATE INDEX IF NOT EXISTS idx_fuim_ent_snap_org_date
  ON public.fuim_entitlement_daily_snapshots (organization_id, snapshot_date DESC);

REVOKE ALL ON TABLE public.fuim_entitlement_daily_snapshots FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.fuim_entitlement_daily_snapshots TO service_role;

ALTER TABLE public.fuim_entitlement_daily_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on fuim_entitlement_daily_snapshots" ON public.fuim_entitlement_daily_snapshots;
CREATE POLICY "Service role full access on fuim_entitlement_daily_snapshots"
  ON public.fuim_entitlement_daily_snapshots
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.fuim_entitlement_change_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  pt_date DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'America/Los_Angeles')::date),
  source_table TEXT NOT NULL CHECK (
    source_table IN ('role_feature_matrix', 'user_entitlements', 'organization_engine_entitlements')
  ),
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  role TEXT,
  target_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  feature_id TEXT,
  feature_key TEXT,
  old_is_enabled BOOLEAN,
  new_is_enabled BOOLEAN,
  details JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_fuim_ent_history_pt_date
  ON public.fuim_entitlement_change_history (pt_date DESC, source_table);

CREATE INDEX IF NOT EXISTS idx_fuim_ent_history_feature
  ON public.fuim_entitlement_change_history (feature_id, changed_at DESC);

REVOKE ALL ON TABLE public.fuim_entitlement_change_history FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.fuim_entitlement_change_history TO service_role;

ALTER TABLE public.fuim_entitlement_change_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on fuim_entitlement_change_history" ON public.fuim_entitlement_change_history;
CREATE POLICY "Service role full access on fuim_entitlement_change_history"
  ON public.fuim_entitlement_change_history
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Non-blocking Entitlement Change Audit Trigger Function
CREATE OR REPLACE FUNCTION public.trg_log_fuim_entitlement_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_pt_date DATE := (v_now AT TIME ZONE 'America/Los_Angeles')::date;
  v_actor UUID := auth.uid();
  v_role TEXT := NULL;
  v_target_user UUID := NULL;
  v_org_id UUID := NULL;
  v_feature_id TEXT := NULL;
  v_feature_key TEXT := NULL;
  v_old_enabled BOOLEAN := NULL;
  v_new_enabled BOOLEAN := NULL;
BEGIN
  IF TG_TABLE_NAME = 'role_feature_matrix' THEN
    IF TG_OP = 'UPDATE' AND OLD.is_enabled IS NOT DISTINCT FROM NEW.is_enabled THEN
      RETURN NEW;
    END IF;
    v_role := COALESCE(NEW.role, OLD.role);
    v_feature_id := COALESCE(NEW.feature_id, OLD.feature_id);
    v_old_enabled := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN OLD.is_enabled ELSE NULL END;
    v_new_enabled := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN NEW.is_enabled ELSE NULL END;
    SELECT fc.feature_key INTO v_feature_key FROM public.feature_catalog fc WHERE fc.id = v_feature_id LIMIT 1;

  ELSIF TG_TABLE_NAME = 'user_entitlements' THEN
    IF TG_OP = 'UPDATE' AND OLD.is_enabled IS NOT DISTINCT FROM NEW.is_enabled THEN
      RETURN NEW;
    END IF;
    v_target_user := COALESCE(NEW.user_id, OLD.user_id);
    v_actor := COALESCE(v_actor, NEW.granted_by, OLD.granted_by);
    v_feature_key := COALESCE(NEW.feature_key, OLD.feature_key);
    v_old_enabled := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN OLD.is_enabled ELSE NULL END;
    v_new_enabled := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN NEW.is_enabled ELSE NULL END;
    SELECT fc.id INTO v_feature_id
    FROM public.feature_catalog fc
    WHERE LOWER(fc.id) = LOWER(v_feature_key)
       OR LOWER(fc.feature_key) = LOWER(v_feature_key)
       OR ('feature.' || LOWER(fc.feature_key)) = LOWER(v_feature_key)
    LIMIT 1;

  ELSIF TG_TABLE_NAME = 'organization_engine_entitlements' THEN
    IF TG_OP = 'UPDATE' AND OLD.is_enabled IS NOT DISTINCT FROM NEW.is_enabled THEN
      RETURN NEW;
    END IF;
    v_org_id := COALESCE(NEW.organization_id, OLD.organization_id);
    v_actor := COALESCE(v_actor, NEW.granted_by, OLD.granted_by);
    v_feature_key := COALESCE(NEW.engine_key, OLD.engine_key);
    v_old_enabled := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN OLD.is_enabled ELSE NULL END;
    v_new_enabled := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN NEW.is_enabled ELSE NULL END;
    SELECT fc.id INTO v_feature_id
    FROM public.feature_catalog fc
    WHERE LOWER(fc.feature_key) = LOWER(v_feature_key) OR LOWER(fc.id) = LOWER(v_feature_key)
    LIMIT 1;
  ELSE
    RETURN COALESCE(NEW, OLD);
  END IF;

  INSERT INTO public.fuim_entitlement_change_history (
    changed_at, pt_date, source_table, actor_user_id, role, target_user_id,
    organization_id, feature_id, feature_key, old_is_enabled, new_is_enabled, details
  )
  VALUES (
    v_now,
    v_pt_date,
    TG_TABLE_NAME,
    v_actor,
    v_role,
    v_target_user,
    v_org_id,
    v_feature_id,
    v_feature_key,
    v_old_enabled,
    v_new_enabled,
    jsonb_build_object('op', TG_OP)
  );

  RETURN COALESCE(NEW, OLD);
EXCEPTION WHEN OTHERS THEN
  -- Non-blocking entitlement history audit: never disrupt EFME matrix edits
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.trg_log_fuim_entitlement_change() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trg_log_fuim_entitlement_change() TO service_role;

DROP TRIGGER IF EXISTS trg_fuim_audit_role_feature_matrix ON public.role_feature_matrix;
CREATE TRIGGER trg_fuim_audit_role_feature_matrix
  AFTER INSERT OR UPDATE OR DELETE ON public.role_feature_matrix
  FOR EACH ROW EXECUTE FUNCTION public.trg_log_fuim_entitlement_change();

DROP TRIGGER IF EXISTS trg_fuim_audit_user_entitlements ON public.user_entitlements;
CREATE TRIGGER trg_fuim_audit_user_entitlements
  AFTER INSERT OR UPDATE OR DELETE ON public.user_entitlements
  FOR EACH ROW EXECUTE FUNCTION public.trg_log_fuim_entitlement_change();

DROP TRIGGER IF EXISTS trg_fuim_audit_org_engine_entitlements ON public.organization_engine_entitlements;
CREATE TRIGGER trg_fuim_audit_org_engine_entitlements
  AFTER INSERT OR UPDATE OR DELETE ON public.organization_engine_entitlements
  FOR EACH ROW EXECUTE FUNCTION public.trg_log_fuim_entitlement_change();

-- ------------------------------------------------------------------------------
-- 5. ENTITLEMENT SNAPSHOT & ROLLUP MAINTENANCE RPCs (service_role only)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.capture_fuim_entitlement_daily_snapshot(
  p_snapshot_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_date DATE := COALESCE(p_snapshot_date, (NOW() AT TIME ZONE 'America/Los_Angeles')::date);
  v_rows INTEGER := 0;
BEGIN
  WITH active_users AS (
    SELECT
      rp.id AS user_id,
      LOWER(COALESCE(rp.role, 'free_user')) AS user_role,
      rp.org_id AS organization_id,
      COALESCE(o.org_type, rp.organization_type, 'Personal') AS org_type,
      COALESCE(o.status, 'active') AS org_status,
      om.id AS membership_id,
      om.status AS membership_status,
      os.status AS sub_status,
      os.expires_at AS sub_expires_at
    FROM public.revos_profiles rp
    LEFT JOIN public.organizations o ON o.id = rp.org_id
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    LEFT JOIN public.organization_subscriptions os
      ON os.organization_id = rp.org_id
    WHERE COALESCE(rp.is_active, true) = true
      AND COALESCE(rp.account_status, 'active') = 'active'
      AND rp.terminated_at IS NULL
      AND (rp.expiration_date IS NULL OR rp.expiration_date >= v_date)
      AND (rp.org_id IS NULL OR COALESCE(o.status, 'active') IN ('active', 'pending_setup'))
      AND (om.id IS NULL OR om.status = 'active')
      AND (os.id IS NULL OR (
        os.status NOT IN ('suspended', 'expired', 'canceled')
        AND (os.expires_at IS NULL OR os.expires_at >= (v_date::timestamp AT TIME ZONE 'America/Los_Angeles'))
      ))
  ),
  evaluated AS (
    SELECT
      fc.id AS feature_id,
      au.user_role,
      au.organization_id,
      au.org_type,
      au.user_id,
      (
        au.user_role IN ('super_admin', 'revos_admin', 'strategic_partner')
        OR fc.id IN ('PA-001', 'PA-002')
      ) AS is_internal_scope,
      (
        -- User override takes highest priority, else role_feature_matrix
        COALESCE(
          (
            SELECT ue.is_enabled
            FROM public.user_entitlements ue
            WHERE ue.user_id = au.user_id
              AND (
                ue.feature_key = fc.id
                OR ue.feature_key = fc.feature_key
                OR ue.feature_key = ('feature.' || fc.feature_key)
              )
            ORDER BY ue.updated_at DESC
            LIMIT 1
          ),
          rfm.is_enabled,
          false
        )
        -- Enterprise seat license guard for customer engines
        AND (
          au.org_type <> 'Enterprise'
          OR fc.id IN ('PA-001', 'PA-002')
          OR au.membership_id IS NULL
          OR EXISTS (
            SELECT 1 FROM public.membership_license_allocations mla
            WHERE mla.organization_id = au.organization_id
              AND mla.membership_id = au.membership_id
              AND mla.status = 'active'
          )
        )
        -- Organization engine entitlement guard for top-level engine features
        AND (
          fc.id IN ('PA-001', 'PA-002')
          OR au.organization_id IS NULL
          OR NOT EXISTS (
            SELECT 1 FROM public.organization_engine_entitlements oee
            WHERE oee.organization_id = au.organization_id
              AND oee.engine_key = CASE
                WHEN fc.id LIKE 'GTMOS-%' THEN 'gtmos'
                WHEN fc.id LIKE 'LEAD-%' THEN 'lead_qualification'
                WHEN fc.id LIKE 'PIPE-%' THEN 'pipeline_assessment'
                WHEN fc.id = 'REV-000' THEN 'revenue_intelligence'
                WHEN fc.id = 'T-VE-000' THEN 'value_engineering'
                ELSE fc.feature_key
              END
              AND oee.is_enabled = false
          )
        )
      ) AS is_entitled
    FROM active_users au
    CROSS JOIN public.feature_catalog fc
    LEFT JOIN public.role_feature_matrix rfm
      ON rfm.role = au.user_role AND rfm.feature_id = fc.id
  ),
  grouped AS (
    SELECT
      v_date::text || '|' || feature_id || '|' || user_role || '|' || COALESCE(organization_id::text, 'none') AS snapshot_key,
      v_date AS snapshot_date,
      feature_id,
      user_role,
      organization_id,
      MAX(org_type) AS org_type,
      BOOL_OR(is_internal_scope) AS is_internal_scope,
      COUNT(DISTINCT user_id)::integer AS active_users_count,
      COUNT(DISTINCT user_id) FILTER (WHERE is_entitled)::integer AS entitled_users_count
    FROM evaluated
    GROUP BY feature_id, user_role, organization_id
  )
  INSERT INTO public.fuim_entitlement_daily_snapshots (
    snapshot_key, snapshot_date, feature_id, user_role, organization_id,
    org_type, is_internal_scope, active_users_count, entitled_users_count, captured_at
  )
  SELECT
    g.snapshot_key,
    g.snapshot_date,
    g.feature_id,
    g.user_role,
    g.organization_id,
    g.org_type,
    g.is_internal_scope,
    g.active_users_count,
    g.entitled_users_count,
    NOW()
  FROM grouped g
  ON CONFLICT (snapshot_key) DO UPDATE SET
    org_type = EXCLUDED.org_type,
    is_internal_scope = EXCLUDED.is_internal_scope,
    active_users_count = EXCLUDED.active_users_count,
    entitled_users_count = EXCLUDED.entitled_users_count,
    captured_at = EXCLUDED.captured_at;

  GET DIAGNOSTICS v_rows = ROW_COUNT;

  RETURN jsonb_build_object(
    'status', 'ok',
    'snapshot_date_pt', v_date,
    'snapshots_upserted', v_rows
  );
END;
$$;

REVOKE ALL ON FUNCTION public.capture_fuim_entitlement_daily_snapshot(DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.capture_fuim_entitlement_daily_snapshot(DATE) TO service_role;

CREATE OR REPLACE FUNCTION public.refresh_fuim_daily_rollups(
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_start DATE := p_start_date;
  v_end DATE := COALESCE(p_end_date, (NOW() AT TIME ZONE 'America/Los_Angeles')::date);
  v_deleted INTEGER := 0;
  v_inserted INTEGER := 0;
BEGIN
  IF v_start IS NULL THEN
    SELECT COALESCE(MIN(pt_date), v_end) INTO v_start FROM public.feature_usage_events;
  END IF;

  IF v_start > v_end THEN
    RETURN jsonb_build_object('status', 'ok', 'start_date', v_start, 'end_date', v_end, 'rows_upserted', 0);
  END IF;

  DELETE FROM public.fuim_daily_feature_rollups r
  WHERE r.usage_date >= v_start AND r.usage_date <= v_end;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  INSERT INTO public.fuim_daily_feature_rollups (
    bucket_key,
    usage_date,
    feature_id,
    organization_id,
    organizational_unit_id,
    user_role,
    org_type,
    is_internal_scope,
    access_count,
    view_count,
    execute_count,
    export_count,
    denied_count,
    failed_count,
    total_events,
    unique_users,
    total_duration_ms,
    duration_samples,
    total_ai_credits,
    updated_at
  )
  SELECT
    e.pt_date::text || '|' || e.feature_id || '|' ||
      COALESCE(e.organization_id::text, 'none') || '|' ||
      COALESCE(e.organizational_unit_id::text, 'none') || '|' ||
      e.user_role AS bucket_key,
    e.pt_date AS usage_date,
    e.feature_id,
    e.organization_id,
    e.organizational_unit_id,
    e.user_role,
    MAX(e.org_type) AS org_type,
    BOOL_OR(e.is_internal_actor) AS is_internal_scope,
    COUNT(*) FILTER (WHERE e.event_type = 'ACCESS')::integer AS access_count,
    COUNT(*) FILTER (WHERE e.event_type = 'VIEW')::integer AS view_count,
    COUNT(*) FILTER (WHERE e.event_type = 'EXECUTE')::integer AS execute_count,
    COUNT(*) FILTER (WHERE e.event_type = 'EXPORT')::integer AS export_count,
    COUNT(*) FILTER (WHERE e.event_type = 'DENIED')::integer AS denied_count,
    COUNT(*) FILTER (WHERE e.execution_status = 'failed')::integer AS failed_count,
    COUNT(*)::integer AS total_events,
    COUNT(DISTINCT e.user_id) FILTER (WHERE e.user_id IS NOT NULL)::integer AS unique_users,
    COALESCE(SUM(COALESCE(e.duration_ms, 0)), 0)::bigint AS total_duration_ms,
    COUNT(*) FILTER (WHERE e.duration_ms IS NOT NULL)::integer AS duration_samples,
    COALESCE(SUM(COALESCE(e.ai_credits_used, 0)), 0)::numeric(18, 6) AS total_ai_credits,
    NOW() AS updated_at
  FROM public.feature_usage_events e
  WHERE e.pt_date >= v_start AND e.pt_date <= v_end
  GROUP BY e.pt_date, e.feature_id, e.organization_id, e.organizational_unit_id, e.user_role;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  RETURN jsonb_build_object(
    'status', 'ok',
    'start_date_pt', v_start,
    'end_date_pt', v_end,
    'rows_replaced', v_deleted,
    'rows_upserted', v_inserted
  );
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_fuim_daily_rollups(DATE, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_fuim_daily_rollups(DATE, DATE) TO service_role;

-- ------------------------------------------------------------------------------
-- 6. SERVER-SIDE EVENT RECORDING RPC (Non-blocking for Edge Functions)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_fuim_feature_event(
  p_user_id UUID,
  p_feature_identifier TEXT,
  p_event_type TEXT,
  p_source_surface TEXT DEFAULT 'backend_edge',
  p_execution_status TEXT DEFAULT 'success',
  p_denial_reason TEXT DEFAULT NULL,
  p_action_name TEXT DEFAULT 'unknown',
  p_organization_id UUID DEFAULT NULL,
  p_trace_id TEXT DEFAULT NULL,
  p_resource_id TEXT DEFAULT NULL,
  p_duration_ms INTEGER DEFAULT NULL,
  p_ai_credits_used NUMERIC DEFAULT 0,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_feat TEXT := LOWER(TRIM(COALESCE(p_feature_identifier, '')));
  v_clean_type TEXT := UPPER(TRIM(COALESCE(p_event_type, 'EXECUTE')));
  v_clean_surface TEXT := LOWER(TRIM(COALESCE(p_source_surface, 'backend_edge')));
  v_clean_status TEXT := LOWER(TRIM(COALESCE(p_execution_status, 'success')));
  v_cat RECORD;
  v_rp RECORD;
  v_org_id UUID := p_organization_id;
  v_membership_id UUID := NULL;
  v_unit_id UUID := NULL;
  v_org_type TEXT := 'Personal';
  v_role TEXT := 'free_user';
  v_event_id UUID;
  v_pt_date DATE;
  v_bucket_key TEXT;
  v_is_internal BOOLEAN := false;
BEGIN
  IF v_clean_feat = '' THEN
    RETURN jsonb_build_object('recorded', false, 'reason', 'empty_feature_identifier');
  END IF;

  IF v_clean_type NOT IN ('ACCESS', 'VIEW', 'EXECUTE', 'EXPORT', 'DENIED') THEN
    v_clean_type := 'EXECUTE';
  END IF;
  IF v_clean_surface NOT IN ('backend_edge', 'client_verified', 'db_trigger') THEN
    v_clean_surface := 'backend_edge';
  END IF;
  IF v_clean_status NOT IN ('success', 'denied', 'failed') THEN
    v_clean_status := CASE WHEN v_clean_type = 'DENIED' THEN 'denied' ELSE 'success' END;
  END IF;

  SELECT fc.id, fc.feature_key
  INTO v_cat
  FROM public.feature_catalog fc
  WHERE LOWER(fc.id) = v_clean_feat
     OR LOWER(fc.feature_key) = v_clean_feat
     OR ('feature.' || LOWER(fc.feature_key)) = v_clean_feat
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('recorded', false, 'reason', 'unknown_feature_identifier', 'feature', p_feature_identifier);
  END IF;

  IF p_user_id IS NOT NULL THEN
    SELECT rp.role, rp.org_id, rp.organization_type
    INTO v_rp
    FROM public.revos_profiles rp
    WHERE rp.id = p_user_id
    LIMIT 1;

    v_role := LOWER(COALESCE(v_rp.role, 'free_user'));
    IF v_org_id IS NULL THEN
      v_org_id := v_rp.org_id;
    END IF;
    v_org_type := COALESCE(v_rp.organization_type, 'Personal');
  END IF;

  IF v_org_id IS NOT NULL THEN
    SELECT o.org_type INTO v_org_type FROM public.organizations o WHERE o.id = v_org_id LIMIT 1;
    v_org_type := COALESCE(v_org_type, 'Personal');

    IF p_user_id IS NOT NULL THEN
      SELECT om.id, om.organizational_unit_id
      INTO v_membership_id, v_unit_id
      FROM public.organization_memberships om
      WHERE om.organization_id = v_org_id
        AND om.user_id = p_user_id
      ORDER BY CASE WHEN om.status = 'active' THEN 0 ELSE 1 END, om.created_at ASC
      LIMIT 1;
    END IF;
  END IF;

  v_is_internal := (v_role IN ('super_admin', 'revos_admin', 'strategic_partner') OR v_cat.id IN ('PA-001', 'PA-002'));

  INSERT INTO public.feature_usage_events (
    user_id, organization_id, organizational_unit_id, membership_id,
    user_role, org_type, feature_id, feature_key, event_type, source_surface,
    execution_status, denial_reason, action_name, trace_id, resource_id,
    duration_ms, ai_credits_used, is_internal_actor, metadata
  )
  VALUES (
    p_user_id,
    v_org_id,
    v_unit_id,
    v_membership_id,
    v_role,
    v_org_type,
    v_cat.id,
    v_cat.feature_key,
    v_clean_type,
    v_clean_surface,
    v_clean_status,
    NULLIF(TRIM(COALESCE(p_denial_reason, '')), ''),
    COALESCE(NULLIF(TRIM(COALESCE(p_action_name, '')), ''), 'unknown'),
    NULLIF(TRIM(COALESCE(p_trace_id, '')), ''),
    NULLIF(TRIM(COALESCE(p_resource_id, '')), ''),
    p_duration_ms,
    GREATEST(0, COALESCE(p_ai_credits_used, 0)),
    v_is_internal,
    COALESCE(p_metadata, '{}'::jsonb)
  )
  RETURNING id, pt_date INTO v_event_id, v_pt_date;

  -- Keep O(1) daily rollup hot on live events
  v_bucket_key := v_pt_date::text || '|' || v_cat.id || '|' ||
    COALESCE(v_org_id::text, 'none') || '|' ||
    COALESCE(v_unit_id::text, 'none') || '|' ||
    v_role;

  INSERT INTO public.fuim_daily_feature_rollups (
    bucket_key, usage_date, feature_id, organization_id, organizational_unit_id,
    user_role, org_type, is_internal_scope,
    access_count, view_count, execute_count, export_count, denied_count, failed_count,
    total_events, unique_users, total_duration_ms, duration_samples, total_ai_credits, updated_at
  )
  VALUES (
    v_bucket_key,
    v_pt_date,
    v_cat.id,
    v_org_id,
    v_unit_id,
    v_role,
    v_org_type,
    v_is_internal,
    CASE WHEN v_clean_type = 'ACCESS' THEN 1 ELSE 0 END,
    CASE WHEN v_clean_type = 'VIEW' THEN 1 ELSE 0 END,
    CASE WHEN v_clean_type = 'EXECUTE' THEN 1 ELSE 0 END,
    CASE WHEN v_clean_type = 'EXPORT' THEN 1 ELSE 0 END,
    CASE WHEN v_clean_type = 'DENIED' THEN 1 ELSE 0 END,
    CASE WHEN v_clean_status = 'failed' THEN 1 ELSE 0 END,
    1,
    CASE WHEN p_user_id IS NOT NULL THEN 1 ELSE 0 END,
    COALESCE(p_duration_ms, 0),
    CASE WHEN p_duration_ms IS NOT NULL THEN 1 ELSE 0 END,
    GREATEST(0, COALESCE(p_ai_credits_used, 0)),
    NOW()
  )
  ON CONFLICT (bucket_key) DO UPDATE SET
    access_count = fuim_daily_feature_rollups.access_count + EXCLUDED.access_count,
    view_count = fuim_daily_feature_rollups.view_count + EXCLUDED.view_count,
    execute_count = fuim_daily_feature_rollups.execute_count + EXCLUDED.execute_count,
    export_count = fuim_daily_feature_rollups.export_count + EXCLUDED.export_count,
    denied_count = fuim_daily_feature_rollups.denied_count + EXCLUDED.denied_count,
    failed_count = fuim_daily_feature_rollups.failed_count + EXCLUDED.failed_count,
    total_events = fuim_daily_feature_rollups.total_events + 1,
    unique_users = GREATEST(
      fuim_daily_feature_rollups.unique_users,
      (
        SELECT COUNT(DISTINCT e.user_id)::integer
        FROM public.feature_usage_events e
        WHERE e.pt_date = v_pt_date
          AND e.feature_id = v_cat.id
          AND e.organization_id IS NOT DISTINCT FROM v_org_id
          AND e.organizational_unit_id IS NOT DISTINCT FROM v_unit_id
          AND e.user_role = v_role
          AND e.user_id IS NOT NULL
      )
    ),
    total_duration_ms = fuim_daily_feature_rollups.total_duration_ms + EXCLUDED.total_duration_ms,
    duration_samples = fuim_daily_feature_rollups.duration_samples + EXCLUDED.duration_samples,
    total_ai_credits = fuim_daily_feature_rollups.total_ai_credits + EXCLUDED.total_ai_credits,
    updated_at = NOW();

  RETURN jsonb_build_object(
    'recorded', true,
    'event_id', v_event_id,
    'pt_date', v_pt_date,
    'feature_id', v_cat.id,
    'event_type', v_clean_type
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('recorded', false, 'reason', SQLERRM);
END;
$$;

REVOKE ALL ON FUNCTION public.record_fuim_feature_event(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT, TEXT, INTEGER, NUMERIC, JSONB
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_fuim_feature_event(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT, TEXT, INTEGER, NUMERIC, JSONB
) TO service_role;

-- ------------------------------------------------------------------------------
-- 7. INTERNAL HELPER: LATEST ENTITLED USERS DENOMINATOR RESOLVER (PT Date Aware)
-- ------------------------------------------------------------------------------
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

  IF v_snap_date IS NOT NULL THEN
    RETURN QUERY
    SELECT
      s.feature_id,
      COALESCE(SUM(s.entitled_users_count), 0)::integer AS entitled_users_count,
      COALESCE(SUM(s.active_users_count), 0)::integer AS active_users_count
    FROM public.fuim_entitlement_daily_snapshots s
    WHERE s.snapshot_date = v_snap_date
      AND (p_org_id IS NULL OR s.organization_id = p_org_id)
      AND (v_clean_role IS NULL OR s.user_role = v_clean_role)
      AND (p_include_internal OR s.is_internal_scope = false)
    GROUP BY s.feature_id;
    RETURN;
  END IF;

  -- Fallback if no snapshot exists yet
  RETURN QUERY
  SELECT
    fc.id AS feature_id,
    COUNT(DISTINCT rp.id) FILTER (
      WHERE COALESCE(rfm.is_enabled, false) = true
    )::integer AS entitled_users_count,
    COUNT(DISTINCT rp.id)::integer AS active_users_count
  FROM public.feature_catalog fc
  LEFT JOIN public.revos_profiles rp
    ON COALESCE(rp.is_active, true) = true
    AND COALESCE(rp.account_status, 'active') = 'active'
    AND (p_org_id IS NULL OR rp.org_id = p_org_id)
    AND (v_clean_role IS NULL OR LOWER(rp.role) = v_clean_role)
    AND (p_include_internal OR LOWER(COALESCE(rp.role, 'free_user')) NOT IN ('super_admin', 'revos_admin', 'strategic_partner'))
  LEFT JOIN public.role_feature_matrix rfm
    ON rfm.role = LOWER(COALESCE(rp.role, 'free_user'))
    AND rfm.feature_id = fc.id
  WHERE (p_include_internal OR fc.id NOT IN ('PA-001', 'PA-002'))
  GROUP BY fc.id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_fuim_entitled_users_map(DATE, UUID, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_fuim_entitled_users_map(DATE, UUID, TEXT, BOOLEAN) TO service_role;

-- ------------------------------------------------------------------------------
-- 8. FUIM DASHBOARD ANALYTICS RPCs (Pages FUIM-P01 to FUIM-P07, service_role only)
-- ------------------------------------------------------------------------------

-- 8A. FUIM-P01: Overview KPIs, Daily Trend, Top/Least Used Features, Categories, Denials
CREATE OR REPLACE FUNCTION public.get_fuim_overview(
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL,
  p_org_id UUID DEFAULT NULL,
  p_unit_id UUID DEFAULT NULL,
  p_role TEXT DEFAULT NULL,
  p_category TEXT DEFAULT NULL,
  p_include_internal BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_end DATE := COALESCE(p_end_date, (NOW() AT TIME ZONE 'America/Los_Angeles')::date);
  v_start DATE := COALESCE(p_start_date, v_end - 29);
  v_span INTEGER := GREATEST(1, (v_end - v_start + 1));
  v_prev_end DATE := v_start - 1;
  v_prev_start DATE := v_start - v_span;
  v_clean_role TEXT := NULLIF(LOWER(TRIM(COALESCE(p_role, ''))), '');
  v_clean_cat TEXT := NULLIF(TRIM(COALESCE(p_category, '')), '');

  v_total_events BIGINT := 0;
  v_prev_events BIGINT := 0;
  v_execute_events BIGINT := 0;
  v_denied_events BIGINT := 0;
  v_failed_events BIGINT := 0;
  v_active_users INTEGER := 0;
  v_prev_active_users INTEGER := 0;
  v_active_orgs INTEGER := 0;
  v_features_used INTEGER := 0;
  v_catalog_count INTEGER := 0;
  v_total_ai_credits NUMERIC(18, 4) := 0;
  v_avg_adoption NUMERIC(6, 2) := 0;
  v_daily_series JSONB := '[]'::jsonb;
  v_top_features JSONB := '[]'::jsonb;
  v_least_features JSONB := '[]'::jsonb;
  v_category_share JSONB := '[]'::jsonb;
  v_recent_denials JSONB := '[]'::jsonb;
BEGIN
  IF v_start > v_end THEN
    v_start := v_end;
  END IF;

  WITH filtered_events AS (
    SELECT e.*
    FROM public.feature_usage_events e
    JOIN public.feature_catalog fc ON fc.id = e.feature_id
    WHERE e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (v_clean_cat IS NULL OR fc.category = v_clean_cat)
      AND (p_include_internal OR e.is_internal_actor = false)
  )
  SELECT
    COUNT(*)::bigint,
    COUNT(*) FILTER (WHERE event_type = 'EXECUTE')::bigint,
    COUNT(*) FILTER (WHERE event_type = 'DENIED')::bigint,
    COUNT(*) FILTER (WHERE execution_status = 'failed')::bigint,
    COUNT(DISTINCT user_id) FILTER (WHERE user_id IS NOT NULL)::integer,
    COUNT(DISTINCT organization_id) FILTER (WHERE organization_id IS NOT NULL)::integer,
    COUNT(DISTINCT feature_id)::integer,
    COALESCE(SUM(ai_credits_used), 0)::numeric(18, 4)
  INTO
    v_total_events, v_execute_events, v_denied_events, v_failed_events,
    v_active_users, v_active_orgs, v_features_used, v_total_ai_credits
  FROM filtered_events;

  SELECT
    COUNT(*)::bigint,
    COUNT(DISTINCT e.user_id) FILTER (WHERE e.user_id IS NOT NULL)::integer
  INTO v_prev_events, v_prev_active_users
  FROM public.feature_usage_events e
  JOIN public.feature_catalog fc ON fc.id = e.feature_id
  WHERE e.pt_date >= v_prev_start AND e.pt_date <= v_prev_end
    AND (p_org_id IS NULL OR e.organization_id = p_org_id)
    AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
    AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
    AND (v_clean_cat IS NULL OR fc.category = v_clean_cat)
    AND (p_include_internal OR e.is_internal_actor = false);

  SELECT COUNT(*)::integer INTO v_catalog_count
  FROM public.feature_catalog fc
  WHERE (v_clean_cat IS NULL OR fc.category = v_clean_cat)
    AND (p_include_internal OR fc.id NOT IN ('PA-001', 'PA-002'));

  -- Average Feature Adoption Rate across eligible catalog features
  WITH per_feat AS (
    SELECT
      fc.id,
      COUNT(DISTINCT e.user_id) FILTER (WHERE e.event_type <> 'DENIED' AND e.user_id IS NOT NULL)::numeric AS used_users,
      COALESCE(em.entitled_users_count, 0)::numeric AS entitled_users
    FROM public.feature_catalog fc
    LEFT JOIN public.get_fuim_entitled_users_map(v_end, p_org_id, v_clean_role, p_include_internal) em
      ON em.feature_id = fc.id
    LEFT JOIN public.feature_usage_events e
      ON e.feature_id = fc.id
      AND e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (p_include_internal OR e.is_internal_actor = false)
    WHERE (v_clean_cat IS NULL OR fc.category = v_clean_cat)
      AND (p_include_internal OR fc.id NOT IN ('PA-001', 'PA-002'))
    GROUP BY fc.id, em.entitled_users_count
  )
  SELECT COALESCE(
    ROUND(AVG(CASE WHEN entitled_users > 0 THEN LEAST(100.0, (used_users / entitled_users) * 100.0) ELSE NULL END), 2),
    0
  ) INTO v_avg_adoption
  FROM per_feat;

  -- Daily Trend Series (inclusive calendar PT days)
  SELECT COALESCE(jsonb_agg(row_to_json(d) ORDER BY d.pt_date ASC), '[]'::jsonb)
  INTO v_daily_series
  FROM (
    SELECT
      gs::date AS pt_date,
      COALESCE(COUNT(e.id), 0)::integer AS total_events,
      COALESCE(COUNT(e.id) FILTER (WHERE e.event_type = 'EXECUTE'), 0)::integer AS execute_events,
      COALESCE(COUNT(e.id) FILTER (WHERE e.event_type IN ('ACCESS', 'VIEW')), 0)::integer AS view_access_events,
      COALESCE(COUNT(e.id) FILTER (WHERE e.event_type = 'EXPORT'), 0)::integer AS export_events,
      COALESCE(COUNT(e.id) FILTER (WHERE e.event_type = 'DENIED'), 0)::integer AS denied_events,
      COALESCE(COUNT(DISTINCT e.user_id) FILTER (WHERE e.user_id IS NOT NULL), 0)::integer AS unique_users
    FROM generate_series(v_start, v_end, interval '1 day') AS gs
    LEFT JOIN public.feature_usage_events e
      ON e.pt_date = gs::date
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (p_include_internal OR e.is_internal_actor = false)
      AND (v_clean_cat IS NULL OR EXISTS (
        SELECT 1 FROM public.feature_catalog fc WHERE fc.id = e.feature_id AND fc.category = v_clean_cat
      ))
    GROUP BY gs::date
  ) d;

  -- Top 10 Most Used Features & Bottom 10 Least Used Features
  WITH feature_stats AS (
    SELECT
      fc.id AS feature_id,
      fc.feature_key,
      fc.feature_name,
      fc.category,
      fc.display_order,
      COUNT(e.id)::integer AS total_events,
      COUNT(e.id) FILTER (WHERE e.event_type = 'EXECUTE')::integer AS execute_events,
      COUNT(e.id) FILTER (WHERE e.event_type = 'DENIED')::integer AS denied_events,
      COUNT(DISTINCT e.user_id) FILTER (WHERE e.event_type <> 'DENIED' AND e.user_id IS NOT NULL)::integer AS active_users,
      COALESCE(em.entitled_users_count, 0)::integer AS entitled_users,
      CASE
        WHEN COALESCE(em.entitled_users_count, 0) > 0 THEN
          ROUND(LEAST(100.0, (COUNT(DISTINCT e.user_id) FILTER (WHERE e.event_type <> 'DENIED' AND e.user_id IS NOT NULL)::numeric / em.entitled_users_count::numeric) * 100.0), 2)
        ELSE 0
      END AS adoption_rate_pct
    FROM public.feature_catalog fc
    LEFT JOIN public.get_fuim_entitled_users_map(v_end, p_org_id, v_clean_role, p_include_internal) em
      ON em.feature_id = fc.id
    LEFT JOIN public.feature_usage_events e
      ON e.feature_id = fc.id
      AND e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (p_include_internal OR e.is_internal_actor = false)
    WHERE (v_clean_cat IS NULL OR fc.category = v_clean_cat)
      AND (p_include_internal OR fc.id NOT IN ('PA-001', 'PA-002'))
    GROUP BY fc.id, fc.feature_key, fc.feature_name, fc.category, fc.display_order, em.entitled_users_count
  )
  SELECT
    COALESCE((SELECT jsonb_agg(row_to_json(t)) FROM (
      SELECT * FROM feature_stats ORDER BY total_events DESC, active_users DESC, display_order ASC LIMIT 10
    ) t), '[]'::jsonb),
    COALESCE((SELECT jsonb_agg(row_to_json(b)) FROM (
      SELECT * FROM feature_stats ORDER BY total_events ASC, adoption_rate_pct ASC, display_order ASC LIMIT 10
    ) b), '[]'::jsonb)
  INTO v_top_features, v_least_features;

  -- Category Usage Breakdown
  SELECT COALESCE(jsonb_agg(row_to_json(c) ORDER BY c.total_events DESC), '[]'::jsonb)
  INTO v_category_share
  FROM (
    SELECT
      fc.category,
      COUNT(DISTINCT fc.id)::integer AS catalog_features,
      COUNT(e.id)::integer AS total_events,
      COUNT(DISTINCT e.user_id) FILTER (WHERE e.user_id IS NOT NULL)::integer AS unique_users
    FROM public.feature_catalog fc
    LEFT JOIN public.feature_usage_events e
      ON e.feature_id = fc.id
      AND e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (p_include_internal OR e.is_internal_actor = false)
    WHERE (v_clean_cat IS NULL OR fc.category = v_clean_cat)
      AND (p_include_internal OR fc.id NOT IN ('PA-001', 'PA-002'))
    GROUP BY fc.category
  ) c;

  -- Recent Access Denials / Failures Watchlist (top 15)
  SELECT COALESCE(jsonb_agg(row_to_json(w)), '[]'::jsonb)
  INTO v_recent_denials
  FROM (
    SELECT
      e.id,
      e.event_ts,
      e.pt_date,
      e.feature_id,
      fc.feature_name,
      e.event_type,
      e.execution_status,
      e.denial_reason,
      e.action_name,
      e.user_id,
      COALESCE(p.email, e.user_id::text, 'Unknown') AS user_email,
      e.user_role,
      e.organization_id,
      COALESCE(o.name, 'Personal') AS organization_name
    FROM public.feature_usage_events e
    JOIN public.feature_catalog fc ON fc.id = e.feature_id
    LEFT JOIN public.profiles p ON p.id = e.user_id
    LEFT JOIN public.organizations o ON o.id = e.organization_id
    WHERE e.pt_date >= v_start AND e.pt_date <= v_end
      AND (e.event_type = 'DENIED' OR e.execution_status = 'failed')
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (v_clean_cat IS NULL OR fc.category = v_clean_cat)
      AND (p_include_internal OR e.is_internal_actor = false)
    ORDER BY e.event_ts DESC
    LIMIT 15
  ) w;

  RETURN jsonb_build_object(
    'window', jsonb_build_object(
      'start_date_pt', v_start,
      'end_date_pt', v_end,
      'prev_start_date_pt', v_prev_start,
      'prev_end_date_pt', v_prev_end,
      'timezone', 'America/Los_Angeles',
      'include_internal', p_include_internal
    ),
    'kpis', jsonb_build_object(
      'total_events', v_total_events,
      'prev_total_events', v_prev_events,
      'execute_events', v_execute_events,
      'denied_events', v_denied_events,
      'failed_events', v_failed_events,
      'denial_rate_pct', CASE WHEN v_total_events > 0 THEN ROUND((v_denied_events::numeric / v_total_events::numeric) * 100.0, 2) ELSE 0 END,
      'active_users', v_active_users,
      'prev_active_users', v_prev_active_users,
      'active_organizations', v_active_orgs,
      'features_used', v_features_used,
      'catalog_features_count', v_catalog_count,
      'avg_adoption_rate_pct', v_avg_adoption,
      'total_ai_credits', v_total_ai_credits
    ),
    'daily_trend', v_daily_series,
    'top_features', v_top_features,
    'least_used_features', v_least_features,
    'category_breakdown', v_category_share,
    'recent_anomalies', v_recent_denials
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_fuim_overview(DATE, DATE, UUID, UUID, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_fuim_overview(DATE, DATE, UUID, UUID, TEXT, TEXT, BOOLEAN) TO service_role;

-- 8B. FUIM-P02: All 31-Feature Catalog Performance, Adoption, Latency & Period Delta
CREATE OR REPLACE FUNCTION public.get_fuim_feature_analytics(
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL,
  p_org_id UUID DEFAULT NULL,
  p_unit_id UUID DEFAULT NULL,
  p_role TEXT DEFAULT NULL,
  p_category TEXT DEFAULT NULL,
  p_include_internal BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_end DATE := COALESCE(p_end_date, (NOW() AT TIME ZONE 'America/Los_Angeles')::date);
  v_start DATE := COALESCE(p_start_date, v_end - 29);
  v_span INTEGER := GREATEST(1, (v_end - v_start + 1));
  v_prev_end DATE := v_start - 1;
  v_prev_start DATE := v_start - v_span;
  v_clean_role TEXT := NULLIF(LOWER(TRIM(COALESCE(p_role, ''))), '');
  v_clean_cat TEXT := NULLIF(TRIM(COALESCE(p_category, '')), '');
  v_rows JSONB := '[]'::jsonb;
BEGIN
  IF v_start > v_end THEN v_start := v_end; END IF;

  WITH curr AS (
    SELECT
      e.feature_id,
      COUNT(*)::integer AS total_events,
      COUNT(*) FILTER (WHERE e.event_type = 'ACCESS')::integer AS access_count,
      COUNT(*) FILTER (WHERE e.event_type = 'VIEW')::integer AS view_count,
      COUNT(*) FILTER (WHERE e.event_type = 'EXECUTE')::integer AS execute_count,
      COUNT(*) FILTER (WHERE e.event_type = 'EXPORT')::integer AS export_count,
      COUNT(*) FILTER (WHERE e.event_type = 'DENIED')::integer AS denied_count,
      COUNT(*) FILTER (WHERE e.execution_status = 'failed')::integer AS failed_count,
      COUNT(DISTINCT e.user_id) FILTER (WHERE e.event_type <> 'DENIED' AND e.user_id IS NOT NULL)::integer AS active_users,
      COUNT(DISTINCT e.organization_id) FILTER (WHERE e.organization_id IS NOT NULL)::integer AS active_orgs,
      ROUND(AVG(e.duration_ms) FILTER (WHERE e.duration_ms IS NOT NULL), 1) AS avg_duration_ms,
      COALESCE(SUM(e.ai_credits_used), 0)::numeric(18, 4) AS ai_credits_used,
      MAX(e.event_ts) AS last_used_at
    FROM public.feature_usage_events e
    WHERE e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (p_include_internal OR e.is_internal_actor = false)
    GROUP BY e.feature_id
  ),
  prev AS (
    SELECT
      e.feature_id,
      COUNT(*)::integer AS prev_events
    FROM public.feature_usage_events e
    WHERE e.pt_date >= v_prev_start AND e.pt_date <= v_prev_end
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (p_include_internal OR e.is_internal_actor = false)
    GROUP BY e.feature_id
  )
  SELECT COALESCE(jsonb_agg(row_to_json(f) ORDER BY f.display_order ASC), '[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT
      fc.id AS feature_id,
      fc.feature_key,
      fc.feature_name,
      fc.category,
      fc.display_order,
      fc.description,
      (fc.id IN ('PA-001', 'PA-002')) AS is_internal_feature,
      COALESCE(c.total_events, 0) AS total_events,
      COALESCE(p.prev_events, 0) AS prev_events,
      COALESCE(c.access_count, 0) AS access_count,
      COALESCE(c.view_count, 0) AS view_count,
      COALESCE(c.execute_count, 0) AS execute_count,
      COALESCE(c.export_count, 0) AS export_count,
      COALESCE(c.denied_count, 0) AS denied_count,
      COALESCE(c.failed_count, 0) AS failed_count,
      COALESCE(c.active_users, 0) AS active_users,
      COALESCE(c.active_orgs, 0) AS active_orgs,
      COALESCE(em.entitled_users_count, 0) AS entitled_users,
      CASE
        WHEN COALESCE(em.entitled_users_count, 0) > 0 THEN
          ROUND(LEAST(100.0, (COALESCE(c.active_users, 0)::numeric / em.entitled_users_count::numeric) * 100.0), 2)
        ELSE 0
      END AS adoption_rate_pct,
      CASE
        WHEN COALESCE(p.prev_events, 0) > 0 THEN
          ROUND(((COALESCE(c.total_events, 0) - p.prev_events)::numeric / p.prev_events::numeric) * 100.0, 2)
        ELSE NULL
      END AS trend_delta_pct,
      c.avg_duration_ms,
      COALESCE(c.ai_credits_used, 0) AS ai_credits_used,
      c.last_used_at
    FROM public.feature_catalog fc
    LEFT JOIN curr c ON c.feature_id = fc.id
    LEFT JOIN prev p ON p.feature_id = fc.id
    LEFT JOIN public.get_fuim_entitled_users_map(v_end, p_org_id, v_clean_role, p_include_internal) em
      ON em.feature_id = fc.id
    WHERE (v_clean_cat IS NULL OR fc.category = v_clean_cat)
      AND (p_include_internal OR fc.id NOT IN ('PA-001', 'PA-002'))
  ) f;

  RETURN jsonb_build_object(
    'start_date_pt', v_start,
    'end_date_pt', v_end,
    'features_count', jsonb_array_length(v_rows),
    'features', v_rows
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_fuim_feature_analytics(DATE, DATE, UUID, UUID, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_fuim_feature_analytics(DATE, DATE, UUID, UUID, TEXT, TEXT, BOOLEAN) TO service_role;

-- 8C. FUIM-P03: Time-Series Heatmap (PT Date x Feature, PT Hour-of-Day, PT Day-of-Week)
CREATE OR REPLACE FUNCTION public.get_fuim_heatmap_matrix(
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL,
  p_org_id UUID DEFAULT NULL,
  p_unit_id UUID DEFAULT NULL,
  p_role TEXT DEFAULT NULL,
  p_category TEXT DEFAULT NULL,
  p_include_internal BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_end DATE := COALESCE(p_end_date, (NOW() AT TIME ZONE 'America/Los_Angeles')::date);
  v_start DATE := COALESCE(p_start_date, v_end - 29);
  v_clean_role TEXT := NULLIF(LOWER(TRIM(COALESCE(p_role, ''))), '');
  v_clean_cat TEXT := NULLIF(TRIM(COALESCE(p_category, '')), '');
  v_cells JSONB := '[]'::jsonb;
  v_hourly JSONB := '[]'::jsonb;
  v_dow JSONB := '[]'::jsonb;
  v_dates JSONB := '[]'::jsonb;
  v_features JSONB := '[]'::jsonb;
BEGIN
  IF v_start > v_end THEN v_start := v_end; END IF;

  -- Cap daily grid dates to max 90 days cleanly for UI performance if All Time is chosen
  IF (v_end - v_start) > 89 THEN
    v_start := v_end - 89;
  END IF;

  SELECT COALESCE(jsonb_agg(gs::date ORDER BY gs::date ASC), '[]'::jsonb)
  INTO v_dates
  FROM generate_series(v_start, v_end, interval '1 day') AS gs;

  SELECT COALESCE(jsonb_agg(row_to_json(fl) ORDER BY fl.display_order ASC), '[]'::jsonb)
  INTO v_features
  FROM (
    SELECT id AS feature_id, feature_key, feature_name, category, display_order
    FROM public.feature_catalog fc
    WHERE (v_clean_cat IS NULL OR fc.category = v_clean_cat)
      AND (p_include_internal OR fc.id NOT IN ('PA-001', 'PA-002'))
  ) fl;

  SELECT COALESCE(jsonb_agg(row_to_json(m)), '[]'::jsonb)
  INTO v_cells
  FROM (
    SELECT
      e.feature_id,
      e.pt_date,
      COUNT(*)::integer AS events_count,
      COUNT(DISTINCT e.user_id) FILTER (WHERE e.user_id IS NOT NULL)::integer AS unique_users
    FROM public.feature_usage_events e
    JOIN public.feature_catalog fc ON fc.id = e.feature_id
    WHERE e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (v_clean_cat IS NULL OR fc.category = v_clean_cat)
      AND (p_include_internal OR e.is_internal_actor = false)
    GROUP BY e.feature_id, e.pt_date
  ) m;

  SELECT COALESCE(jsonb_agg(row_to_json(h) ORDER BY h.pt_hour ASC), '[]'::jsonb)
  INTO v_hourly
  FROM (
    SELECT
      gs.hr AS pt_hour,
      COALESCE(COUNT(e.id), 0)::integer AS events_count,
      COALESCE(COUNT(DISTINCT e.user_id) FILTER (WHERE e.user_id IS NOT NULL), 0)::integer AS unique_users
    FROM generate_series(0, 23) AS gs(hr)
    LEFT JOIN public.feature_usage_events e
      ON e.pt_hour = gs.hr
      AND e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (p_include_internal OR e.is_internal_actor = false)
      AND (v_clean_cat IS NULL OR EXISTS (
        SELECT 1 FROM public.feature_catalog fc WHERE fc.id = e.feature_id AND fc.category = v_clean_cat
      ))
    GROUP BY gs.hr
  ) h;

  SELECT COALESCE(jsonb_agg(row_to_json(w) ORDER BY w.pt_dow ASC), '[]'::jsonb)
  INTO v_dow
  FROM (
    SELECT
      gs.dow AS pt_dow,
      COALESCE(COUNT(e.id), 0)::integer AS events_count,
      COALESCE(COUNT(DISTINCT e.user_id) FILTER (WHERE e.user_id IS NOT NULL), 0)::integer AS unique_users
    FROM generate_series(0, 6) AS gs(dow)
    LEFT JOIN public.feature_usage_events e
      ON e.pt_dow = gs.dow
      AND e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (p_include_internal OR e.is_internal_actor = false)
      AND (v_clean_cat IS NULL OR EXISTS (
        SELECT 1 FROM public.feature_catalog fc WHERE fc.id = e.feature_id AND fc.category = v_clean_cat
      ))
    GROUP BY gs.dow
  ) w;

  RETURN jsonb_build_object(
    'start_date_pt', v_start,
    'end_date_pt', v_end,
    'dates', v_dates,
    'features', v_features,
    'cells', v_cells,
    'hourly_pt', v_hourly,
    'day_of_week_pt', v_dow
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_fuim_heatmap_matrix(DATE, DATE, UUID, UUID, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_fuim_heatmap_matrix(DATE, DATE, UUID, UUID, TEXT, TEXT, BOOLEAN) TO service_role;

-- 8D. FUIM-P04: 7-Role Account Type Comparison & Matrix Gap Matrix
CREATE OR REPLACE FUNCTION public.get_fuim_account_tier_comparison(
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL,
  p_include_internal BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_end DATE := COALESCE(p_end_date, (NOW() AT TIME ZONE 'America/Los_Angeles')::date);
  v_start DATE := COALESCE(p_start_date, v_end - 29);
  v_roles JSONB := '[]'::jsonb;
  v_matrix JSONB := '[]'::jsonb;
BEGIN
  IF v_start > v_end THEN v_start := v_end; END IF;

  WITH role_order(role, display_order, is_internal) AS (
    VALUES
      ('free_user', 1, false),
      ('paid_user', 2, false),
      ('super_paid_user', 3, false),
      ('enterprise_user', 4, false),
      ('strategic_partner', 5, true),
      ('revos_admin', 6, true),
      ('super_admin', 7, true)
  ),
  role_users AS (
    SELECT
      LOWER(COALESCE(rp.role, 'free_user')) AS role,
      COUNT(DISTINCT rp.id)::integer AS registered_active_users
    FROM public.revos_profiles rp
    WHERE COALESCE(rp.is_active, true) = true
      AND COALESCE(rp.account_status, 'active') = 'active'
      AND rp.terminated_at IS NULL
    GROUP BY LOWER(COALESCE(rp.role, 'free_user'))
  ),
  role_matrix_counts AS (
    SELECT
      rfm.role,
      COUNT(*) FILTER (WHERE rfm.is_enabled)::integer AS entitled_features_count
    FROM public.role_feature_matrix rfm
    JOIN public.feature_catalog fc ON fc.id = rfm.feature_id
    WHERE (p_include_internal OR fc.id NOT IN ('PA-001', 'PA-002'))
    GROUP BY rfm.role
  ),
  role_usage AS (
    SELECT
      e.user_role AS role,
      COUNT(*)::integer AS total_events,
      COUNT(*) FILTER (WHERE e.event_type = 'EXECUTE')::integer AS execute_events,
      COUNT(*) FILTER (WHERE e.event_type = 'DENIED')::integer AS denied_events,
      COUNT(DISTINCT e.user_id) FILTER (WHERE e.event_type <> 'DENIED' AND e.user_id IS NOT NULL)::integer AS active_using_users,
      COUNT(DISTINCT e.feature_id) FILTER (WHERE e.event_type <> 'DENIED')::integer AS distinct_features_used,
      COALESCE(SUM(e.ai_credits_used), 0)::numeric(18, 4) AS total_ai_credits
    FROM public.feature_usage_events e
    WHERE e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_include_internal OR e.feature_id NOT IN ('PA-001', 'PA-002'))
    GROUP BY e.user_role
  )
  SELECT COALESCE(jsonb_agg(row_to_json(r) ORDER BY r.display_order ASC), '[]'::jsonb)
  INTO v_roles
  FROM (
    SELECT
      ro.role,
      ro.display_order,
      ro.is_internal,
      COALESCE(ru_cnt.registered_active_users, 0) AS total_accounts,
      COALESCE(rm.entitled_features_count, 0) AS matrix_enabled_features,
      COALESCE(us.distinct_features_used, 0) AS features_actually_used,
      COALESCE(us.active_using_users, 0) AS active_using_users,
      COALESCE(us.total_events, 0) AS total_events,
      COALESCE(us.execute_events, 0) AS execute_events,
      COALESCE(us.denied_events, 0) AS denied_events,
      COALESCE(us.total_ai_credits, 0) AS total_ai_credits,
      CASE
        WHEN COALESCE(ru_cnt.registered_active_users, 0) > 0 THEN
          ROUND(LEAST(100.0, (COALESCE(us.active_using_users, 0)::numeric / ru_cnt.registered_active_users::numeric) * 100.0), 2)
        ELSE 0
      END AS account_activation_pct,
      CASE
        WHEN COALESCE(rm.entitled_features_count, 0) > 0 THEN
          ROUND(LEAST(100.0, (COALESCE(us.distinct_features_used, 0)::numeric / rm.entitled_features_count::numeric) * 100.0), 2)
        ELSE 0
      END AS feature_breadth_pct
    FROM role_order ro
    LEFT JOIN role_users ru_cnt ON ru_cnt.role = ro.role
    LEFT JOIN role_matrix_counts rm ON rm.role = ro.role
    LEFT JOIN role_usage us ON us.role = ro.role
    WHERE (p_include_internal OR ro.is_internal = false)
  ) r;

  -- Role x Feature Matrix Comparison
  SELECT COALESCE(jsonb_agg(row_to_json(m) ORDER BY m.display_order ASC, m.role ASC), '[]'::jsonb)
  INTO v_matrix
  FROM (
    SELECT
      fc.id AS feature_id,
      fc.feature_key,
      fc.feature_name,
      fc.category,
      fc.display_order,
      rfm.role,
      rfm.is_enabled AS matrix_enabled,
      COALESCE(COUNT(e.id), 0)::integer AS events_count,
      COALESCE(COUNT(DISTINCT e.user_id) FILTER (WHERE e.event_type <> 'DENIED' AND e.user_id IS NOT NULL), 0)::integer AS unique_users
    FROM public.feature_catalog fc
    JOIN public.role_feature_matrix rfm ON rfm.feature_id = fc.id
    LEFT JOIN public.feature_usage_events e
      ON e.feature_id = fc.id
      AND e.user_role = rfm.role
      AND e.pt_date >= v_start AND e.pt_date <= v_end
    WHERE (p_include_internal OR (
      fc.id NOT IN ('PA-001', 'PA-002')
      AND rfm.role NOT IN ('super_admin', 'revos_admin', 'strategic_partner')
    ))
    GROUP BY fc.id, fc.feature_key, fc.feature_name, fc.category, fc.display_order, rfm.role, rfm.is_enabled
  ) m;

  RETURN jsonb_build_object(
    'start_date_pt', v_start,
    'end_date_pt', v_end,
    'roles', v_roles,
    'role_feature_matrix_usage', v_matrix
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_fuim_account_tier_comparison(DATE, DATE, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_fuim_account_tier_comparison(DATE, DATE, BOOLEAN) TO service_role;

-- 8E. FUIM-P05: Organization & UOAMS Organizational Unit Hierarchy Analytics
CREATE OR REPLACE FUNCTION public.get_fuim_org_usage_tree(
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL,
  p_org_id UUID DEFAULT NULL,
  p_org_type TEXT DEFAULT NULL,
  p_include_internal BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_end DATE := COALESCE(p_end_date, (NOW() AT TIME ZONE 'America/Los_Angeles')::date);
  v_start DATE := COALESCE(p_start_date, v_end - 29);
  v_clean_type TEXT := NULLIF(TRIM(COALESCE(p_org_type, '')), '');
  v_orgs JSONB := '[]'::jsonb;
  v_units JSONB := '[]'::jsonb;
BEGIN
  IF v_start > v_end THEN v_start := v_end; END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(od) ORDER BY od.total_events DESC, od.name ASC), '[]'::jsonb)
  INTO v_orgs
  FROM (
    SELECT
      o.id AS organization_id,
      o.name,
      o.org_type,
      o.status,
      COALESCE(os.plan_code, 'free') AS plan_code,
      COALESCE(os.purchased_licenses, 1) AS purchased_licenses,
      COALESCE(COUNT(DISTINCT om.user_id) FILTER (WHERE om.status = 'active'), 0)::integer AS active_members,
      COALESCE(COUNT(e.id), 0)::integer AS total_events,
      COALESCE(COUNT(e.id) FILTER (WHERE e.event_type = 'EXECUTE'), 0)::integer AS execute_events,
      COALESCE(COUNT(e.id) FILTER (WHERE e.event_type = 'DENIED'), 0)::integer AS denied_events,
      COALESCE(COUNT(DISTINCT e.user_id) FILTER (WHERE e.event_type <> 'DENIED' AND e.user_id IS NOT NULL), 0)::integer AS active_using_users,
      COALESCE(COUNT(DISTINCT e.feature_id) FILTER (WHERE e.event_type <> 'DENIED'), 0)::integer AS features_used_count,
      COALESCE(SUM(e.ai_credits_used), 0)::numeric(18, 4) AS total_ai_credits
    FROM public.organizations o
    LEFT JOIN public.organization_subscriptions os ON os.organization_id = o.id
    LEFT JOIN public.organization_memberships om ON om.organization_id = o.id
    LEFT JOIN public.feature_usage_events e
      ON e.organization_id = o.id
      AND e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_include_internal OR e.is_internal_actor = false)
    WHERE (p_org_id IS NULL OR o.id = p_org_id)
      AND (v_clean_type IS NULL OR v_clean_type = 'all' OR LOWER(o.org_type) = LOWER(v_clean_type))
    GROUP BY o.id, o.name, o.org_type, o.status, os.plan_code, os.purchased_licenses
  ) od;

  IF p_org_id IS NOT NULL THEN
    -- UOAMS Multi-Level Organizational Unit Tree (rollup including closure descendants)
    SELECT COALESCE(jsonb_agg(row_to_json(ut) ORDER BY ut.depth_from_root ASC, ut.name ASC), '[]'::jsonb)
    INTO v_units
    FROM (
      SELECT
        ou.id AS unit_id,
        ou.parent_unit_id,
        ou.name,
        ou.unit_type,
        ou.status,
        COALESCE((
          SELECT MAX(c_depth.depth)
          FROM public.organization_unit_closure c_depth
          WHERE c_depth.organization_id = p_org_id
            AND c_depth.descendant_unit_id = ou.id
        ), 0)::integer AS depth_from_root,
        COALESCE(COUNT(DISTINCT e.id), 0)::integer AS direct_events,
        COALESCE((
          SELECT COUNT(e2.id)::integer
          FROM public.organization_unit_closure cl
          JOIN public.feature_usage_events e2
            ON e2.organization_id = p_org_id
            AND e2.organizational_unit_id = cl.descendant_unit_id
            AND e2.pt_date >= v_start AND e2.pt_date <= v_end
            AND (p_include_internal OR e2.is_internal_actor = false)
          WHERE cl.organization_id = p_org_id
            AND cl.ancestor_unit_id = ou.id
        ), 0) AS subtree_events,
        COALESCE((
          SELECT COUNT(DISTINCT e2.user_id)::integer
          FROM public.organization_unit_closure cl
          JOIN public.feature_usage_events e2
            ON e2.organization_id = p_org_id
            AND e2.organizational_unit_id = cl.descendant_unit_id
            AND e2.pt_date >= v_start AND e2.pt_date <= v_end
            AND e2.user_id IS NOT NULL
            AND (p_include_internal OR e2.is_internal_actor = false)
          WHERE cl.organization_id = p_org_id
            AND cl.ancestor_unit_id = ou.id
        ), 0) AS subtree_active_users
      FROM public.organization_units ou
      LEFT JOIN public.feature_usage_events e
        ON e.organization_id = p_org_id
        AND e.organizational_unit_id = ou.id
        AND e.pt_date >= v_start AND e.pt_date <= v_end
        AND (p_include_internal OR e.is_internal_actor = false)
      WHERE ou.organization_id = p_org_id
      GROUP BY ou.id, ou.parent_unit_id, ou.name, ou.unit_type, ou.status
    ) ut;
  END IF;

  RETURN jsonb_build_object(
    'start_date_pt', v_start,
    'end_date_pt', v_end,
    'organizations', v_orgs,
    'organizational_units', v_units
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_fuim_org_usage_tree(DATE, DATE, UUID, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_fuim_org_usage_tree(DATE, DATE, UUID, TEXT, BOOLEAN) TO service_role;

-- 8F. FUIM-P06: User Activity Leaderboard & Per-User 31-Feature Profile Detail
CREATE OR REPLACE FUNCTION public.get_fuim_user_leaderboard(
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL,
  p_org_id UUID DEFAULT NULL,
  p_role TEXT DEFAULT NULL,
  p_search TEXT DEFAULT NULL,
  p_include_internal BOOLEAN DEFAULT false,
  p_limit INTEGER DEFAULT 50
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_end DATE := COALESCE(p_end_date, (NOW() AT TIME ZONE 'America/Los_Angeles')::date);
  v_start DATE := COALESCE(p_start_date, v_end - 29);
  v_clean_role TEXT := NULLIF(LOWER(TRIM(COALESCE(p_role, ''))), '');
  v_search TEXT := NULLIF(TRIM(COALESCE(p_search, '')), '');
  v_limit INTEGER := GREATEST(1, LEAST(200, COALESCE(p_limit, 50)));
  v_users JSONB := '[]'::jsonb;
BEGIN
  IF v_start > v_end THEN v_start := v_end; END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(u) ORDER BY u.total_events DESC, u.features_used_count DESC, u.email ASC), '[]'::jsonb)
  INTO v_users
  FROM (
    SELECT
      rp.id AS user_id,
      COALESCE(p.email, rp.id::text) AS email,
      COALESCE(p.full_name, '') AS full_name,
      LOWER(COALESCE(rp.role, 'free_user')) AS user_role,
      rp.org_id AS organization_id,
      COALESCE(o.name, 'Personal') AS organization_name,
      COALESCE(o.org_type, rp.organization_type, 'Personal') AS org_type,
      COUNT(e.id)::integer AS total_events,
      COUNT(e.id) FILTER (WHERE e.event_type = 'EXECUTE')::integer AS execute_events,
      COUNT(e.id) FILTER (WHERE e.event_type = 'DENIED')::integer AS denied_events,
      COUNT(DISTINCT e.feature_id) FILTER (WHERE e.event_type <> 'DENIED')::integer AS features_used_count,
      COALESCE(SUM(e.ai_credits_used), 0)::numeric(18, 4) AS ai_credits_used,
      MAX(e.event_ts) AS last_active_at
    FROM public.revos_profiles rp
    LEFT JOIN public.profiles p ON p.id = rp.id
    LEFT JOIN public.organizations o ON o.id = rp.org_id
    LEFT JOIN public.feature_usage_events e
      ON e.user_id = rp.id
      AND e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_include_internal OR e.is_internal_actor = false)
    WHERE COALESCE(rp.is_active, true) = true
      AND COALESCE(rp.account_status, 'active') = 'active'
      AND rp.terminated_at IS NULL
      AND (p_org_id IS NULL OR rp.org_id = p_org_id)
      AND (v_clean_role IS NULL OR LOWER(rp.role) = v_clean_role)
      AND (p_include_internal OR LOWER(COALESCE(rp.role, 'free_user')) NOT IN ('super_admin', 'revos_admin', 'strategic_partner'))
      AND (
        v_search IS NULL
        OR COALESCE(p.email, '') ILIKE '%' || v_search || '%'
        OR COALESCE(p.full_name, '') ILIKE '%' || v_search || '%'
        OR COALESCE(o.name, '') ILIKE '%' || v_search || '%'
      )
    GROUP BY rp.id, p.email, p.full_name, rp.role, rp.org_id, o.name, o.org_type, rp.organization_type
    LIMIT v_limit
  ) u;

  RETURN jsonb_build_object(
    'start_date_pt', v_start,
    'end_date_pt', v_end,
    'users', v_users
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_fuim_user_leaderboard(DATE, DATE, UUID, TEXT, TEXT, BOOLEAN, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_fuim_user_leaderboard(DATE, DATE, UUID, TEXT, TEXT, BOOLEAN, INTEGER) TO service_role;

CREATE OR REPLACE FUNCTION public.get_fuim_user_detail(
  p_user_id UUID,
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_end DATE := COALESCE(p_end_date, (NOW() AT TIME ZONE 'America/Los_Angeles')::date);
  v_start DATE := COALESCE(p_start_date, v_end - 29);
  v_profile RECORD;
  v_features JSONB := '[]'::jsonb;
  v_recent JSONB := '[]'::jsonb;
BEGIN
  IF v_start > v_end THEN v_start := v_end; END IF;

  SELECT
    rp.id,
    COALESCE(p.email, rp.id::text) AS email,
    COALESCE(p.full_name, '') AS full_name,
    LOWER(COALESCE(rp.role, 'free_user')) AS role,
    rp.org_id,
    COALESCE(o.name, 'Personal') AS organization_name,
    COALESCE(o.org_type, rp.organization_type, 'Personal') AS org_type,
    rp.account_status
  INTO v_profile
  FROM public.revos_profiles rp
  LEFT JOIN public.profiles p ON p.id = rp.id
  LEFT JOIN public.organizations o ON o.id = rp.org_id
  WHERE rp.id = p_user_id
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(fb) ORDER BY fb.display_order ASC), '[]'::jsonb)
  INTO v_features
  FROM (
    SELECT
      fc.id AS feature_id,
      fc.feature_key,
      fc.feature_name,
      fc.category,
      fc.display_order,
      COALESCE(
        (SELECT ue.is_enabled FROM public.user_entitlements ue
         WHERE ue.user_id = p_user_id
           AND (ue.feature_key = fc.id OR ue.feature_key = fc.feature_key OR ue.feature_key = 'feature.' || fc.feature_key)
         ORDER BY ue.updated_at DESC LIMIT 1),
        rfm.is_enabled,
        false
      ) AS is_entitled,
      COUNT(e.id)::integer AS total_events,
      COUNT(e.id) FILTER (WHERE e.event_type = 'EXECUTE')::integer AS execute_events,
      COUNT(e.id) FILTER (WHERE e.event_type = 'DENIED')::integer AS denied_events,
      MAX(e.event_ts) AS last_used_at
    FROM public.feature_catalog fc
    LEFT JOIN public.role_feature_matrix rfm ON rfm.role = v_profile.role AND rfm.feature_id = fc.id
    LEFT JOIN public.feature_usage_events e
      ON e.user_id = p_user_id
      AND e.feature_id = fc.id
      AND e.pt_date >= v_start AND e.pt_date <= v_end
    GROUP BY fc.id, fc.feature_key, fc.feature_name, fc.category, fc.display_order, rfm.is_enabled
  ) fb;

  SELECT COALESCE(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  INTO v_recent
  FROM (
    SELECT
      e.id, e.event_ts, e.pt_date, e.feature_id, fc.feature_name,
      e.event_type, e.source_surface, e.execution_status, e.denial_reason, e.action_name
    FROM public.feature_usage_events e
    JOIN public.feature_catalog fc ON fc.id = e.feature_id
    WHERE e.user_id = p_user_id
      AND e.pt_date >= v_start AND e.pt_date <= v_end
    ORDER BY e.event_ts DESC
    LIMIT 30
  ) r;

  RETURN jsonb_build_object(
    'found', true,
    'start_date_pt', v_start,
    'end_date_pt', v_end,
    'profile', row_to_json(v_profile),
    'features', v_features,
    'recent_events', v_recent
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_fuim_user_detail(UUID, DATE, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_fuim_user_detail(UUID, DATE, DATE) TO service_role;

-- 8G. FUIM-P07: Paginated Filtered Raw Event Ledger (Events & Export)
CREATE OR REPLACE FUNCTION public.get_fuim_event_ledger(
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL,
  p_org_id UUID DEFAULT NULL,
  p_user_id UUID DEFAULT NULL,
  p_feature_id TEXT DEFAULT NULL,
  p_event_type TEXT DEFAULT NULL,
  p_user_role TEXT DEFAULT NULL,
  p_execution_status TEXT DEFAULT NULL,
  p_search TEXT DEFAULT NULL,
  p_include_internal BOOLEAN DEFAULT false,
  p_page INTEGER DEFAULT 1,
  p_page_size INTEGER DEFAULT 25
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_end DATE := COALESCE(p_end_date, (NOW() AT TIME ZONE 'America/Los_Angeles')::date);
  v_start DATE := COALESCE(p_start_date, v_end - 29);
  v_feat TEXT := NULLIF(TRIM(COALESCE(p_feature_id, '')), '');
  v_type TEXT := NULLIF(UPPER(TRIM(COALESCE(p_event_type, ''))), '');
  v_role TEXT := NULLIF(LOWER(TRIM(COALESCE(p_user_role, ''))), '');
  v_status TEXT := NULLIF(LOWER(TRIM(COALESCE(p_execution_status, ''))), '');
  v_search TEXT := NULLIF(TRIM(COALESCE(p_search, '')), '');
  v_page INTEGER := GREATEST(1, COALESCE(p_page, 1));
  v_size INTEGER := GREATEST(1, LEAST(500, COALESCE(p_page_size, 25)));
  v_offset INTEGER := (v_page - 1) * v_size;
  v_total BIGINT := 0;
  v_items JSONB := '[]'::jsonb;
BEGIN
  IF v_start > v_end THEN v_start := v_end; END IF;

  SELECT COUNT(*)::bigint INTO v_total
  FROM public.feature_usage_events e
  JOIN public.feature_catalog fc ON fc.id = e.feature_id
  LEFT JOIN public.profiles p ON p.id = e.user_id
  LEFT JOIN public.organizations o ON o.id = e.organization_id
  WHERE e.pt_date >= v_start AND e.pt_date <= v_end
    AND (p_org_id IS NULL OR e.organization_id = p_org_id)
    AND (p_user_id IS NULL OR e.user_id = p_user_id)
    AND (v_feat IS NULL OR e.feature_id = v_feat)
    AND (v_type IS NULL OR e.event_type = v_type)
    AND (v_role IS NULL OR e.user_role = v_role)
    AND (v_status IS NULL OR e.execution_status = v_status)
    AND (p_include_internal OR e.is_internal_actor = false)
    AND (
      v_search IS NULL
      OR e.action_name ILIKE '%' || v_search || '%'
      OR fc.feature_name ILIKE '%' || v_search || '%'
      OR COALESCE(e.denial_reason, '') ILIKE '%' || v_search || '%'
      OR COALESCE(p.email, '') ILIKE '%' || v_search || '%'
      OR COALESCE(o.name, '') ILIKE '%' || v_search || '%'
      OR COALESCE(e.trace_id, '') ILIKE '%' || v_search || '%'
    );

  SELECT COALESCE(jsonb_agg(row_to_json(it)), '[]'::jsonb)
  INTO v_items
  FROM (
    SELECT
      e.id,
      e.event_ts,
      e.pt_date,
      e.pt_hour,
      e.feature_id,
      e.feature_key,
      fc.feature_name,
      fc.category,
      e.event_type,
      e.source_surface,
      e.execution_status,
      e.denial_reason,
      e.action_name,
      e.trace_id,
      e.resource_id,
      e.duration_ms,
      e.ai_credits_used,
      e.user_id,
      COALESCE(p.email, e.user_id::text, 'Unknown') AS user_email,
      e.user_role,
      e.organization_id,
      COALESCE(o.name, 'Personal') AS organization_name,
      e.org_type,
      e.organizational_unit_id,
      e.is_internal_actor,
      e.metadata
    FROM public.feature_usage_events e
    JOIN public.feature_catalog fc ON fc.id = e.feature_id
    LEFT JOIN public.profiles p ON p.id = e.user_id
    LEFT JOIN public.organizations o ON o.id = e.organization_id
    WHERE e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_user_id IS NULL OR e.user_id = p_user_id)
      AND (v_feat IS NULL OR e.feature_id = v_feat)
      AND (v_type IS NULL OR e.event_type = v_type)
      AND (v_role IS NULL OR e.user_role = v_role)
      AND (v_status IS NULL OR e.execution_status = v_status)
      AND (p_include_internal OR e.is_internal_actor = false)
      AND (
        v_search IS NULL
        OR e.action_name ILIKE '%' || v_search || '%'
        OR fc.feature_name ILIKE '%' || v_search || '%'
        OR COALESCE(e.denial_reason, '') ILIKE '%' || v_search || '%'
        OR COALESCE(p.email, '') ILIKE '%' || v_search || '%'
        OR COALESCE(o.name, '') ILIKE '%' || v_search || '%'
        OR COALESCE(e.trace_id, '') ILIKE '%' || v_search || '%'
      )
    ORDER BY e.event_ts DESC
    LIMIT v_size OFFSET v_offset
  ) it;

  RETURN jsonb_build_object(
    'start_date_pt', v_start,
    'end_date_pt', v_end,
    'page', v_page,
    'page_size', v_size,
    'total_count', v_total,
    'items', v_items
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_fuim_event_ledger(
  DATE, DATE, UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_fuim_event_ledger(
  DATE, DATE, UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER
) TO service_role;

-- ------------------------------------------------------------------------------
-- 9. DATE-RANGE HISTORICAL PURGE RPC FOR FUIM (Decision #7 Option B)
-- ------------------------------------------------------------------------------
-- Protected & NEVER touched by purge_revos_fuim_data:
--   - public.revos_auth_audit_logs (immutable security & purge audit log)
--   - public.feature_catalog, public.role_feature_matrix, public.user_entitlements
--   - public.organizations, public.revos_profiles, commercial engine records
--   - today's active public.fuim_entitlement_daily_snapshots (preserves live denom)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.purge_revos_fuim_data(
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
    'feature_usage_events',
    'fuim_daily_feature_rollups',
    'fuim_entitlement_daily_snapshots',
    'fuim_entitlement_change_history'
  ];
  v_requested TEXT[] := ARRAY[]::TEXT[];
  v_ds TEXT;
  v_pt_now_date DATE := (NOW() AT TIME ZONE 'America/Los_Angeles')::date;
  v_current_pt_month TEXT := to_char(NOW() AT TIME ZONE 'America/Los_Angeles', 'YYYY-MM');
  v_touches_current_month BOOLEAN := false;
  v_today_snapshot_preserved BOOLEAN := false;

  v_events_count BIGINT := 0;
  v_rollups_count BIGINT := 0;
  v_snapshots_count BIGINT := 0;
  v_history_count BIGINT := 0;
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
    RAISE EXCEPTION 'At least one FUIM dataset must be selected.'
      USING ERRCODE = '22023';
  END IF;

  FOREACH v_ds IN ARRAY p_datasets LOOP
    IF NOT (v_ds = ANY(v_allowed_datasets)) THEN
      RAISE EXCEPTION 'Dataset "%" is protected or invalid and cannot be purged.', COALESCE(v_ds, '')
        USING ERRCODE = '22023';
    END IF;
    IF NOT (v_ds = ANY(v_requested)) THEN
      v_requested := array_append(v_requested, v_ds);
    END IF;
  END LOOP;

  v_touches_current_month := (
    to_char(p_start_date, 'YYYY-MM') <= v_current_pt_month
    AND to_char(p_end_date, 'YYYY-MM') >= v_current_pt_month
  );

  IF 'fuim_entitlement_daily_snapshots' = ANY(v_requested)
     AND p_start_date <= v_pt_now_date
     AND p_end_date >= v_pt_now_date THEN
    v_today_snapshot_preserved := true;
  END IF;

  -- 1. public.feature_usage_events (pt_date)
  IF 'feature_usage_events' = ANY(v_requested) AND to_regclass('public.feature_usage_events') IS NOT NULL THEN
    IF p_dry_run THEN
      SELECT COUNT(*)::bigint INTO v_events_count
      FROM public.feature_usage_events
      WHERE pt_date >= p_start_date AND pt_date <= p_end_date;
    ELSE
      DELETE FROM public.feature_usage_events
      WHERE pt_date >= p_start_date AND pt_date <= p_end_date;
      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_events_count := v_row_count;
    END IF;
  END IF;

  -- 2. public.fuim_daily_feature_rollups (usage_date)
  IF 'fuim_daily_feature_rollups' = ANY(v_requested) AND to_regclass('public.fuim_daily_feature_rollups') IS NOT NULL THEN
    IF p_dry_run THEN
      SELECT COUNT(*)::bigint INTO v_rollups_count
      FROM public.fuim_daily_feature_rollups
      WHERE usage_date >= p_start_date AND usage_date <= p_end_date;
    ELSE
      DELETE FROM public.fuim_daily_feature_rollups
      WHERE usage_date >= p_start_date AND usage_date <= p_end_date;
      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_rollups_count := v_row_count;
    END IF;
  END IF;

  -- 3. public.fuim_entitlement_daily_snapshots (preserves today's PT denominator snapshot)
  IF 'fuim_entitlement_daily_snapshots' = ANY(v_requested) AND to_regclass('public.fuim_entitlement_daily_snapshots') IS NOT NULL THEN
    IF p_dry_run THEN
      SELECT COUNT(*)::bigint INTO v_snapshots_count
      FROM public.fuim_entitlement_daily_snapshots
      WHERE snapshot_date >= p_start_date
        AND snapshot_date <= p_end_date
        AND snapshot_date <> v_pt_now_date;
    ELSE
      DELETE FROM public.fuim_entitlement_daily_snapshots
      WHERE snapshot_date >= p_start_date
        AND snapshot_date <= p_end_date
        AND snapshot_date <> v_pt_now_date;
      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_snapshots_count := v_row_count;
    END IF;
  END IF;

  -- 4. public.fuim_entitlement_change_history (pt_date)
  IF 'fuim_entitlement_change_history' = ANY(v_requested) AND to_regclass('public.fuim_entitlement_change_history') IS NOT NULL THEN
    IF p_dry_run THEN
      SELECT COUNT(*)::bigint INTO v_history_count
      FROM public.fuim_entitlement_change_history
      WHERE pt_date >= p_start_date AND pt_date <= p_end_date;
    ELSE
      DELETE FROM public.fuim_entitlement_change_history
      WHERE pt_date >= p_start_date AND pt_date <= p_end_date;
      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_history_count := v_row_count;
    END IF;
  END IF;

  v_total_count := v_events_count + v_rollups_count + v_snapshots_count + v_history_count;

  -- Record immutable audit log in the same transaction on real purge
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
      'fuim_purge_data',
      jsonb_build_object(
        'start_date_pt', p_start_date,
        'end_date_pt', p_end_date,
        'datasets', v_requested,
        'touches_current_month', v_touches_current_month,
        'today_snapshot_preserved', v_today_snapshot_preserved,
        'deleted_counts', jsonb_build_object(
          'feature_usage_events', v_events_count,
          'fuim_daily_feature_rollups', v_rollups_count,
          'fuim_entitlement_daily_snapshots', v_snapshots_count,
          'fuim_entitlement_change_history', v_history_count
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
    'today_snapshot_preserved', v_today_snapshot_preserved,
    'datasets', v_requested,
    'counts', jsonb_build_object(
      'feature_usage_events', v_events_count,
      'fuim_daily_feature_rollups', v_rollups_count,
      'fuim_entitlement_daily_snapshots', v_snapshots_count,
      'fuim_entitlement_change_history', v_history_count
    ),
    'total_rows', v_total_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.purge_revos_fuim_data(DATE, DATE, TEXT[], BOOLEAN, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_revos_fuim_data(DATE, DATE, TEXT[], BOOLEAN, UUID) TO service_role;

-- ------------------------------------------------------------------------------
-- 10. SCHEDULE DAILY PT ENTITLEMENT SNAPSHOTS & ROLLUPS (pg_cron if active)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'revos-fuim-daily-entitlement-snapshot',
      '20 8 * * *',
      'SELECT public.capture_fuim_entitlement_daily_snapshot(NULL);'
    );
    PERFORM cron.schedule(
      'revos-fuim-daily-rollup-refresh',
      '30 8 * * *',
      'SELECT public.refresh_fuim_daily_rollups(((NOW() AT TIME ZONE ''America/Los_Angeles'')::date - 2), (NOW() AT TIME ZONE ''America/Los_Angeles'')::date);'
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;
