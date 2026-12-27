-- ==============================================================================
-- Migration: 20270101_efme_monitoring_foundation.sql
-- Module: RevOS EFME Consumption & Usage Intelligence Dashboard (Phase 1)
-- Decisions Confirmed:
--   - Zero Double-Recording: Reuses existing columns on revos_profiles and
--     organization_subscriptions (ai_credit_monthly_limit, *_quantity,
--     *_quantity_used, data_retention_days, input_token_per_month,
--     output_token_per_month, ai_credit_reset_month, org_ai_credits_used).
--   - Conflict 1 (6 Tabs): Supports Overview, AI Credits, Resource Consumption,
--     Organization Usage, Database Storage, and Transactions & Audit.
--   - Conflict 2 (Option A): Preserves live EFME quota enforcement rules intact
--     and adds non-blocking resource_consumption_events timeline logging.
--   - Conflict 3 (Option A): Preserves check_gemini_quota_access() and the exact
--     18-parameter record_gemini_usage() contract for all 5 AI Edge Functions;
--     extends gemini_usage_logs with immutable per-call cost/credit snapshots
--     and archives closing PT months into ai_credit_period_summaries before reset.
--   - Conflict 4: RevOS Console (PA-002, strictly super_admin-only) access.
-- Standards: Post-May 2026 Supabase Data API explicit GRANTs, strict RLS,
--            zero anon access, zero cross-tenant bypass.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. SEED GRANULAR MONITORING PERMISSIONS INTO public.role_permissions
-- ------------------------------------------------------------------------------
INSERT INTO public.role_permissions (role, permission_key, description)
VALUES
  ('super_admin', 'monitoring.view', 'View RevOS EFME Entitlement Monitoring intelligence dashboard'),
  ('super_admin', 'monitoring.export', 'Export entitlement consumption, transaction, and audit datasets'),
  ('super_admin', 'monitoring.reconcile', 'Execute EFME/UOAMS reconciliation checks and discrepancy remediation'),
  ('super_admin', 'monitoring.capture_storage', 'Trigger on-demand database and storage footprint telemetry snapshots')
ON CONFLICT (role, permission_key) DO UPDATE SET
  description = EXCLUDED.description;

-- ------------------------------------------------------------------------------
-- 2. EXTEND public.gemini_usage_logs WITH IMMUTABLE PER-CALL COST/CREDIT SNAPSHOTS
-- ------------------------------------------------------------------------------
ALTER TABLE public.gemini_usage_logs
  ADD COLUMN IF NOT EXISTS pricing_definition_id UUID REFERENCES public.ai_credit_definitions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS pricing_model_matched TEXT,
  ADD COLUMN IF NOT EXISTS input_price_per_million_snapshot NUMERIC(14, 4),
  ADD COLUMN IF NOT EXISTS output_price_per_million_snapshot NUMERIC(14, 4),
  ADD COLUMN IF NOT EXISTS unit_credit_equivalent_snapshot NUMERIC(20, 10),
  ADD COLUMN IF NOT EXISTS input_cost_usd NUMERIC(18, 8) NOT NULL DEFAULT 0 CHECK (input_cost_usd >= 0),
  ADD COLUMN IF NOT EXISTS output_cost_usd NUMERIC(18, 8) NOT NULL DEFAULT 0 CHECK (output_cost_usd >= 0),
  ADD COLUMN IF NOT EXISTS total_cost_usd NUMERIC(18, 8) NOT NULL DEFAULT 0 CHECK (total_cost_usd >= 0),
  ADD COLUMN IF NOT EXISTS credits_consumed NUMERIC(18, 6) NOT NULL DEFAULT 0 CHECK (credits_consumed >= 0),
  ADD COLUMN IF NOT EXISTS reservation_status TEXT NOT NULL DEFAULT 'post_settled';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.gemini_usage_logs'::regclass
      AND conname = 'gemini_usage_logs_reservation_status_check'
  ) THEN
    ALTER TABLE public.gemini_usage_logs
      ADD CONSTRAINT gemini_usage_logs_reservation_status_check
      CHECK (reservation_status IN ('post_settled', 'blocked_no_charge', 'error_unbilled'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_gemini_usage_logs_org_created
  ON public.gemini_usage_logs (org_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gemini_usage_logs_status_created
  ON public.gemini_usage_logs (request_status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gemini_usage_logs_model_created
  ON public.gemini_usage_logs (model, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gemini_usage_logs_engine_created
  ON public.gemini_usage_logs (engine, created_at DESC);

-- ------------------------------------------------------------------------------
-- 3. HELPER: PER-CALL PRICING & CREDIT SNAPSHOT RESOLVER (service_role only)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_gemini_call_pricing_snapshot(
  p_model TEXT,
  p_input_tokens BIGINT,
  p_output_tokens BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_def RECORD;
  v_in BIGINT := GREATEST(0, COALESCE(p_input_tokens, 0));
  v_out BIGINT := GREATEST(0, COALESCE(p_output_tokens, 0));
  v_in_cost NUMERIC(18, 8) := 0;
  v_out_cost NUMERIC(18, 8) := 0;
  v_total_cost NUMERIC(18, 8) := 0;
  v_credits NUMERIC(18, 6) := 0;
BEGIN
  IF to_regclass('public.ai_credit_definitions') IS NULL THEN
    RETURN jsonb_build_object(
      'pricing_definition_id', NULL,
      'pricing_model_matched', NULL,
      'input_price_per_million', 0,
      'output_price_per_million', 0,
      'unit_credit_equivalent', 0,
      'input_cost_usd', 0,
      'output_cost_usd', 0,
      'total_cost_usd', 0,
      'credits_consumed', 0
    );
  END IF;

  SELECT
    d.id,
    d.ai_model,
    d.input_token_price_per_million,
    d.output_token_price_per_million,
    d.credit_input_tokens,
    d.credit_output_tokens,
    d.one_unit_credit_equivalent
  INTO v_def
  FROM public.ai_credit_definitions d
  LEFT JOIN public.revos_profiles rp ON rp.id = d.created_by
  WHERE LOWER(TRIM(d.ai_model)) = LOWER(TRIM(COALESCE(p_model, 'gemini-3.1-flash-lite')))
  ORDER BY
    CASE WHEN LOWER(COALESCE(rp.role, '')) IN ('super_admin', 'revos_admin') THEN 0 ELSE 1 END ASC,
    d.updated_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    SELECT
      d.id,
      d.ai_model,
      d.input_token_price_per_million,
      d.output_token_price_per_million,
      d.credit_input_tokens,
      d.credit_output_tokens,
      d.one_unit_credit_equivalent
    INTO v_def
    FROM public.ai_credit_definitions d
    LEFT JOIN public.revos_profiles rp ON rp.id = d.created_by
    ORDER BY
      CASE WHEN LOWER(COALESCE(rp.role, '')) IN ('super_admin', 'revos_admin') THEN 0 ELSE 1 END ASC,
      d.updated_at DESC
    LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'pricing_definition_id', NULL,
      'pricing_model_matched', NULL,
      'input_price_per_million', 0,
      'output_price_per_million', 0,
      'unit_credit_equivalent', 0,
      'input_cost_usd', 0,
      'output_cost_usd', 0,
      'total_cost_usd', 0,
      'credits_consumed', 0
    );
  END IF;

  v_in_cost := ROUND((v_in::NUMERIC * COALESCE(v_def.input_token_price_per_million, 0) / 1000000.0), 8);
  v_out_cost := ROUND((v_out::NUMERIC * COALESCE(v_def.output_token_price_per_million, 0) / 1000000.0), 8);
  v_total_cost := ROUND(v_in_cost + v_out_cost, 8);

  IF (v_in > 0 OR v_out > 0) THEN
    IF COALESCE(v_def.one_unit_credit_equivalent, 0) > 0 THEN
      v_credits := ROUND((v_total_cost / v_def.one_unit_credit_equivalent), 6);
    ELSIF COALESCE(v_def.credit_input_tokens, 0) > 0 OR COALESCE(v_def.credit_output_tokens, 0) > 0 THEN
      v_credits := ROUND(
        (CASE WHEN COALESCE(v_def.credit_input_tokens, 0) > 0 THEN v_in::NUMERIC / v_def.credit_input_tokens::NUMERIC ELSE 0 END) +
        (CASE WHEN COALESCE(v_def.credit_output_tokens, 0) > 0 THEN v_out::NUMERIC / v_def.credit_output_tokens::NUMERIC ELSE 0 END),
        6
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'pricing_definition_id', v_def.id,
    'pricing_model_matched', v_def.ai_model,
    'input_price_per_million', COALESCE(v_def.input_token_price_per_million, 0),
    'output_price_per_million', COALESCE(v_def.output_token_price_per_million, 0),
    'unit_credit_equivalent', COALESCE(v_def.one_unit_credit_equivalent, 0),
    'input_cost_usd', GREATEST(0, v_in_cost),
    'output_cost_usd', GREATEST(0, v_out_cost),
    'total_cost_usd', GREATEST(0, v_total_cost),
    'credits_consumed', GREATEST(0, v_credits)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_gemini_call_pricing_snapshot(TEXT, BIGINT, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_gemini_call_pricing_snapshot(TEXT, BIGINT, BIGINT) TO service_role;

-- ------------------------------------------------------------------------------
-- 4. MONTHLY ARCHIVE TABLE BEFORE PT RESET: public.ai_credit_period_summaries
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_credit_period_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  period_month TEXT NOT NULL CHECK (period_month ~ '^\d{4}-\d{2}$'),
  org_name_snapshot TEXT,
  org_type_snapshot TEXT,
  plan_code_snapshot TEXT,
  purchased_licenses_snapshot INTEGER NOT NULL DEFAULT 1,
  ai_credit_limit_snapshot NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (ai_credit_limit_snapshot >= 0),
  ai_credits_consumed_snapshot NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (ai_credits_consumed_snapshot >= 0),
  input_tokens_snapshot BIGINT NOT NULL DEFAULT 0 CHECK (input_tokens_snapshot >= 0),
  output_tokens_snapshot BIGINT NOT NULL DEFAULT 0 CHECK (output_tokens_snapshot >= 0),
  total_requests_snapshot INTEGER NOT NULL DEFAULT 0 CHECK (total_requests_snapshot >= 0),
  total_cost_usd_snapshot NUMERIC(18, 8) NOT NULL DEFAULT 0 CHECK (total_cost_usd_snapshot >= 0),
  archived_reason TEXT NOT NULL DEFAULT 'pt_month_rollover'
    CHECK (archived_reason IN ('pt_month_rollover', 'manual_snapshot', 'backfill')),
  archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ai_credit_period_summary_org_month UNIQUE (organization_id, period_month)
);

CREATE INDEX IF NOT EXISTS idx_ai_credit_period_summaries_month
  ON public.ai_credit_period_summaries (period_month DESC, organization_id);

REVOKE ALL ON TABLE public.ai_credit_period_summaries FROM anon;
GRANT SELECT ON TABLE public.ai_credit_period_summaries TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_credit_period_summaries TO service_role;

ALTER TABLE public.ai_credit_period_summaries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active org members read own ai credit period summaries" ON public.ai_credit_period_summaries;
CREATE POLICY "Active org members read own ai credit period summaries"
  ON public.ai_credit_period_summaries
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.organization_memberships om
      WHERE om.organization_id = ai_credit_period_summaries.organization_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Service role full access on ai_credit_period_summaries" ON public.ai_credit_period_summaries;
CREATE POLICY "Service role full access on ai_credit_period_summaries"
  ON public.ai_credit_period_summaries
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Helper: Archive a closing PT month from organization_subscriptions + gemini_usage_logs
CREATE OR REPLACE FUNCTION public.archive_ai_credit_period_summary(
  p_organization_id UUID,
  p_period_month TEXT,
  p_reason TEXT DEFAULT 'pt_month_rollover'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org RECORD;
  v_sub RECORD;
  v_req_count INTEGER := 0;
  v_total_cost NUMERIC(18, 8) := 0;
  v_log_credits NUMERIC(18, 4) := 0;
BEGIN
  IF p_organization_id IS NULL OR NULLIF(TRIM(COALESCE(p_period_month, '')), '') IS NULL THEN
    RETURN;
  END IF;
  IF p_period_month !~ '^\d{4}-\d{2}$' THEN
    RETURN;
  END IF;

  SELECT id, name, org_type INTO v_org
  FROM public.organizations
  WHERE id = p_organization_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT * INTO v_sub
  FROM public.organization_subscriptions
  WHERE organization_id = p_organization_id;

  SELECT
    COUNT(*)::INTEGER,
    COALESCE(SUM(COALESCE(l.total_cost_usd, 0)), 0),
    COALESCE(SUM(COALESCE(l.credits_consumed, 0)), 0)
  INTO v_req_count, v_total_cost, v_log_credits
  FROM public.gemini_usage_logs l
  WHERE l.org_id = p_organization_id
    AND COALESCE(l.counts_toward_quota, true) = true
    AND to_char((l.created_at AT TIME ZONE 'America/Los_Angeles'), 'YYYY-MM') = p_period_month;

  INSERT INTO public.ai_credit_period_summaries (
    organization_id,
    period_month,
    org_name_snapshot,
    org_type_snapshot,
    plan_code_snapshot,
    purchased_licenses_snapshot,
    ai_credit_limit_snapshot,
    ai_credits_consumed_snapshot,
    input_tokens_snapshot,
    output_tokens_snapshot,
    total_requests_snapshot,
    total_cost_usd_snapshot,
    archived_reason,
    archived_at,
    updated_at
  )
  VALUES (
    p_organization_id,
    p_period_month,
    v_org.name,
    v_org.org_type,
    v_sub.plan_code,
    COALESCE(v_sub.purchased_licenses, 1),
    COALESCE(v_sub.org_ai_credit_pool, 0),
    GREATEST(COALESCE(v_sub.org_ai_credits_used, 0), v_log_credits),
    COALESCE(v_sub.input_token_per_month, 0),
    COALESCE(v_sub.output_token_per_month, 0),
    COALESCE(v_req_count, 0),
    COALESCE(v_total_cost, 0),
    COALESCE(NULLIF(TRIM(p_reason), ''), 'pt_month_rollover'),
    NOW(),
    NOW()
  )
  ON CONFLICT (organization_id, period_month) DO UPDATE SET
    org_name_snapshot = EXCLUDED.org_name_snapshot,
    org_type_snapshot = EXCLUDED.org_type_snapshot,
    plan_code_snapshot = COALESCE(EXCLUDED.plan_code_snapshot, public.ai_credit_period_summaries.plan_code_snapshot),
    purchased_licenses_snapshot = EXCLUDED.purchased_licenses_snapshot,
    ai_credit_limit_snapshot = EXCLUDED.ai_credit_limit_snapshot,
    ai_credits_consumed_snapshot = GREATEST(public.ai_credit_period_summaries.ai_credits_consumed_snapshot, EXCLUDED.ai_credits_consumed_snapshot),
    input_tokens_snapshot = GREATEST(public.ai_credit_period_summaries.input_tokens_snapshot, EXCLUDED.input_tokens_snapshot),
    output_tokens_snapshot = GREATEST(public.ai_credit_period_summaries.output_tokens_snapshot, EXCLUDED.output_tokens_snapshot),
    total_requests_snapshot = GREATEST(public.ai_credit_period_summaries.total_requests_snapshot, EXCLUDED.total_requests_snapshot),
    total_cost_usd_snapshot = GREATEST(public.ai_credit_period_summaries.total_cost_usd_snapshot, EXCLUDED.total_cost_usd_snapshot),
    archived_reason = EXCLUDED.archived_reason,
    updated_at = NOW();
END;
$$;

REVOKE ALL ON FUNCTION public.archive_ai_credit_period_summary(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.archive_ai_credit_period_summary(UUID, TEXT, TEXT) TO service_role;

-- ------------------------------------------------------------------------------
-- 5. UPGRADE record_gemini_usage() & reset_monthly_org_ai_credits()
--    (Preserves exact 18-param signature so all 5 AI Edge Functions stay untouched)
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.record_gemini_usage(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, BOOLEAN, INTEGER, UUID, UUID
);

CREATE OR REPLACE FUNCTION public.record_gemini_usage(
  p_user_id UUID,
  p_engine TEXT,
  p_action TEXT DEFAULT 'unknown',
  p_model TEXT DEFAULT 'gemini-3.1-flash-lite',
  p_trace_id TEXT DEFAULT NULL,
  p_request_status TEXT DEFAULT 'success',
  p_counts_toward_quota BOOLEAN DEFAULT true,
  p_http_status INTEGER DEFAULT 200,
  p_input_tokens INTEGER DEFAULT 0,
  p_candidates_tokens INTEGER DEFAULT 0,
  p_thoughts_tokens INTEGER DEFAULT 0,
  p_output_tokens INTEGER DEFAULT 0,
  p_cached_tokens INTEGER DEFAULT 0,
  p_total_tokens INTEGER DEFAULT 0,
  p_is_estimated BOOLEAN DEFAULT false,
  p_latency_ms INTEGER DEFAULT NULL,
  p_org_id UUID DEFAULT NULL,
  p_membership_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_minute_start TIMESTAMPTZ := date_trunc('minute', v_now);
  v_day_start TIMESTAMPTZ := (date_trunc('day', v_now AT TIME ZONE 'America/Los_Angeles') AT TIME ZONE 'America/Los_Angeles');
  v_pt_month TEXT := to_char((v_now AT TIME ZONE 'America/Los_Angeles'), 'YYYY-MM');
  v_in INTEGER := GREATEST(0, COALESCE(p_input_tokens, 0));
  v_cand INTEGER := GREATEST(0, COALESCE(p_candidates_tokens, 0));
  v_thoughts INTEGER := GREATEST(0, COALESCE(p_thoughts_tokens, 0));
  v_out INTEGER := GREATEST(0, COALESCE(p_output_tokens, v_cand + v_thoughts));
  v_cached INTEGER := GREATEST(0, COALESCE(p_cached_tokens, 0));
  v_total INTEGER := GREATEST(0, COALESCE(p_total_tokens, v_in + v_out));
  v_model_clean TEXT := COALESCE(NULLIF(TRIM(p_model), ''), 'gemini-3.1-flash-lite');
  v_status_clean TEXT := COALESCE(NULLIF(TRIM(p_request_status), ''), 'success');
  v_counts BOOLEAN := COALESCE(p_counts_toward_quota, true);
  v_org_id UUID := p_org_id;
  v_membership_id UUID := p_membership_id;
  v_credits NUMERIC(14, 4) := 0;
  v_sub RECORD;
  v_new_in_month BIGINT := 0;
  v_new_out_month BIGINT := 0;
  v_pricing JSONB := '{}'::jsonb;
  v_reservation_status TEXT := 'post_settled';
BEGIN
  IF p_user_id IS NULL THEN
    RETURN;
  END IF;

  IF v_org_id IS NULL THEN
    SELECT rp.org_id INTO v_org_id
    FROM public.revos_profiles rp
    WHERE rp.id = p_user_id;
  END IF;

  IF v_org_id IS NOT NULL AND v_membership_id IS NULL THEN
    SELECT om.id INTO v_membership_id
    FROM public.organization_memberships om
    WHERE om.organization_id = v_org_id
      AND om.user_id = p_user_id
      AND om.status = 'active'
    ORDER BY om.created_at ASC
    LIMIT 1;
  END IF;

  IF v_status_clean = 'blocked_by_quota' THEN
    v_reservation_status := 'blocked_no_charge';
  ELSIF NOT v_counts THEN
    v_reservation_status := 'error_unbilled';
  ELSE
    v_reservation_status := 'post_settled';
  END IF;

  IF v_counts AND v_status_clean <> 'blocked_by_quota' THEN
    v_pricing := public.resolve_gemini_call_pricing_snapshot(v_model_clean, v_in, v_out);
  ELSE
    v_pricing := jsonb_build_object(
      'pricing_definition_id', NULL,
      'pricing_model_matched', NULL,
      'input_price_per_million', 0,
      'output_price_per_million', 0,
      'unit_credit_equivalent', 0,
      'input_cost_usd', 0,
      'output_cost_usd', 0,
      'total_cost_usd', 0,
      'credits_consumed', 0
    );
  END IF;

  INSERT INTO public.gemini_usage_logs (
    trace_id,
    user_id,
    org_id,
    membership_id,
    engine,
    action,
    model,
    request_status,
    counts_toward_quota,
    http_status,
    input_tokens,
    candidates_tokens,
    thoughts_tokens,
    output_tokens,
    cached_tokens,
    total_tokens,
    is_estimated,
    latency_ms,
    pricing_definition_id,
    pricing_model_matched,
    input_price_per_million_snapshot,
    output_price_per_million_snapshot,
    unit_credit_equivalent_snapshot,
    input_cost_usd,
    output_cost_usd,
    total_cost_usd,
    credits_consumed,
    reservation_status,
    created_at
  )
  VALUES (
    p_trace_id,
    p_user_id,
    v_org_id,
    v_membership_id,
    p_engine,
    COALESCE(NULLIF(TRIM(p_action), ''), 'unknown'),
    v_model_clean,
    v_status_clean,
    v_counts,
    p_http_status,
    v_in,
    v_cand,
    v_thoughts,
    v_out,
    v_cached,
    v_total,
    COALESCE(p_is_estimated, false),
    p_latency_ms,
    NULLIF(v_pricing->>'pricing_definition_id', '')::uuid,
    NULLIF(v_pricing->>'pricing_model_matched', ''),
    CASE WHEN v_pricing ? 'input_price_per_million' THEN (v_pricing->>'input_price_per_million')::numeric ELSE NULL END,
    CASE WHEN v_pricing ? 'output_price_per_million' THEN (v_pricing->>'output_price_per_million')::numeric ELSE NULL END,
    CASE WHEN v_pricing ? 'unit_credit_equivalent' THEN (v_pricing->>'unit_credit_equivalent')::numeric ELSE NULL END,
    COALESCE((v_pricing->>'input_cost_usd')::numeric, 0),
    COALESCE((v_pricing->>'output_cost_usd')::numeric, 0),
    COALESCE((v_pricing->>'total_cost_usd')::numeric, 0),
    COALESCE((v_pricing->>'credits_consumed')::numeric, 0),
    v_reservation_status,
    v_now
  );

  IF v_counts THEN
    INSERT INTO public.gemini_usage_buckets (
      user_id,
      org_id,
      window_type,
      window_start,
      request_count,
      input_tokens,
      output_tokens,
      total_tokens,
      updated_at
    )
    VALUES
      (p_user_id, v_org_id, 'minute', v_minute_start, 1, v_in, v_out, v_total, v_now),
      (p_user_id, v_org_id, 'day', v_day_start, 1, v_in, v_out, v_total, v_now)
    ON CONFLICT (user_id, window_type, window_start)
    DO UPDATE SET
      org_id = COALESCE(EXCLUDED.org_id, public.gemini_usage_buckets.org_id),
      request_count = public.gemini_usage_buckets.request_count + 1,
      input_tokens = public.gemini_usage_buckets.input_tokens + EXCLUDED.input_tokens,
      output_tokens = public.gemini_usage_buckets.output_tokens + EXCLUDED.output_tokens,
      total_tokens = public.gemini_usage_buckets.total_tokens + EXCLUDED.total_tokens,
      updated_at = v_now;

    IF v_org_id IS NOT NULL THEN
      INSERT INTO public.organization_gemini_usage_buckets (
        organization_id,
        window_type,
        window_start,
        request_count,
        input_tokens,
        output_tokens,
        total_tokens,
        updated_at
      )
      VALUES
        (v_org_id, 'minute', v_minute_start, 1, v_in, v_out, v_total, v_now),
        (v_org_id, 'day', v_day_start, 1, v_in, v_out, v_total, v_now)
      ON CONFLICT (organization_id, window_type, window_start)
      DO UPDATE SET
        request_count = public.organization_gemini_usage_buckets.request_count + 1,
        input_tokens = public.organization_gemini_usage_buckets.input_tokens + EXCLUDED.input_tokens,
        output_tokens = public.organization_gemini_usage_buckets.output_tokens + EXCLUDED.output_tokens,
        total_tokens = public.organization_gemini_usage_buckets.total_tokens + EXCLUDED.total_tokens,
        updated_at = v_now;

      SELECT
        os.input_token_per_month,
        os.output_token_per_month,
        os.ai_credit_reset_month
      INTO v_sub
      FROM public.organization_subscriptions os
      WHERE os.organization_id = v_org_id
      FOR UPDATE;

      IF FOUND THEN
        IF v_sub.ai_credit_reset_month IS DISTINCT FROM v_pt_month THEN
          IF v_sub.ai_credit_reset_month IS NOT NULL THEN
            PERFORM public.archive_ai_credit_period_summary(
              v_org_id,
              v_sub.ai_credit_reset_month,
              'pt_month_rollover'
            );
          END IF;
          v_new_in_month := v_in;
          v_new_out_month := v_out;
        ELSE
          v_new_in_month := COALESCE(v_sub.input_token_per_month, 0) + v_in;
          v_new_out_month := COALESCE(v_sub.output_token_per_month, 0) + v_out;
        END IF;

        v_credits := public.compute_gemini_ai_credits(v_model_clean, v_new_in_month, v_new_out_month);

        UPDATE public.organization_subscriptions
        SET
          input_token_per_month = v_new_in_month,
          output_token_per_month = v_new_out_month,
          ai_credit_reset_month = v_pt_month,
          org_ai_credits_used = v_credits,
          updated_at = v_now
        WHERE organization_id = v_org_id;
      END IF;
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.record_gemini_usage(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, BOOLEAN, INTEGER, UUID, UUID
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.record_gemini_usage(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, BOOLEAN, INTEGER, UUID, UUID
) TO service_role;

CREATE OR REPLACE FUNCTION public.reset_monthly_org_ai_credits()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pt_month TEXT := to_char((NOW() AT TIME ZONE 'America/Los_Angeles'), 'YYYY-MM');
  v_count INTEGER := 0;
  v_rec RECORD;
BEGIN
  FOR v_rec IN
    SELECT organization_id, ai_credit_reset_month
    FROM public.organization_subscriptions
    WHERE ai_credit_reset_month IS DISTINCT FROM v_pt_month
  LOOP
    IF v_rec.ai_credit_reset_month IS NOT NULL THEN
      PERFORM public.archive_ai_credit_period_summary(
        v_rec.organization_id,
        v_rec.ai_credit_reset_month,
        'pt_month_rollover'
      );
    END IF;
  END LOOP;

  UPDATE public.organization_subscriptions
  SET
    input_token_per_month = 0,
    output_token_per_month = 0,
    org_ai_credits_used = 0,
    ai_credit_reset_month = v_pt_month,
    updated_at = NOW()
  WHERE ai_credit_reset_month IS DISTINCT FROM v_pt_month;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.reset_monthly_org_ai_credits() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_monthly_org_ai_credits() TO service_role;

-- ------------------------------------------------------------------------------
-- 6. RPC: BACKFILL gemini_usage_logs SNAPSHOTS & HISTORICAL PERIOD SUMMARIES
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.backfill_gemini_usage_snapshots(
  p_limit INTEGER DEFAULT 50000
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row RECORD;
  v_pricing JSONB;
  v_res_status TEXT;
  v_updated INTEGER := 0;
  v_archived INTEGER := 0;
  v_cur_pt_month TEXT := to_char((NOW() AT TIME ZONE 'America/Los_Angeles'), 'YYYY-MM');
  v_hist RECORD;
BEGIN
  FOR v_row IN
    SELECT
      l.id,
      l.model,
      l.input_tokens,
      l.output_tokens,
      l.request_status,
      l.counts_toward_quota
    FROM public.gemini_usage_logs l
    WHERE (
        l.request_status = 'blocked_by_quota'
        AND l.reservation_status IS DISTINCT FROM 'blocked_no_charge'
      )
      OR (
        COALESCE(l.counts_toward_quota, true) = false
        AND l.request_status <> 'blocked_by_quota'
        AND l.reservation_status IS DISTINCT FROM 'error_unbilled'
      )
      OR (
        COALESCE(l.counts_toward_quota, true) = true
        AND l.request_status <> 'blocked_by_quota'
        AND (
          l.pricing_model_matched IS NULL
          OR ((l.input_tokens > 0 OR l.output_tokens > 0) AND l.credits_consumed = 0 AND l.total_cost_usd = 0)
        )
      )
    ORDER BY l.created_at DESC
    LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 50000), 100000))
  LOOP
    IF v_row.request_status = 'blocked_by_quota' THEN
      v_res_status := 'blocked_no_charge';
      v_pricing := '{}'::jsonb;
    ELSIF NOT COALESCE(v_row.counts_toward_quota, true) THEN
      v_res_status := 'error_unbilled';
      v_pricing := '{}'::jsonb;
    ELSE
      v_res_status := 'post_settled';
      v_pricing := public.resolve_gemini_call_pricing_snapshot(v_row.model, v_row.input_tokens, v_row.output_tokens);
    END IF;

    UPDATE public.gemini_usage_logs
    SET
      pricing_definition_id = NULLIF(v_pricing->>'pricing_definition_id', '')::uuid,
      pricing_model_matched = NULLIF(v_pricing->>'pricing_model_matched', ''),
      input_price_per_million_snapshot = CASE WHEN v_pricing ? 'input_price_per_million' THEN (v_pricing->>'input_price_per_million')::numeric ELSE NULL END,
      output_price_per_million_snapshot = CASE WHEN v_pricing ? 'output_price_per_million' THEN (v_pricing->>'output_price_per_million')::numeric ELSE NULL END,
      unit_credit_equivalent_snapshot = CASE WHEN v_pricing ? 'unit_credit_equivalent' THEN (v_pricing->>'unit_credit_equivalent')::numeric ELSE NULL END,
      input_cost_usd = COALESCE((v_pricing->>'input_cost_usd')::numeric, 0),
      output_cost_usd = COALESCE((v_pricing->>'output_cost_usd')::numeric, 0),
      total_cost_usd = COALESCE((v_pricing->>'total_cost_usd')::numeric, 0),
      credits_consumed = COALESCE((v_pricing->>'credits_consumed')::numeric, 0),
      reservation_status = v_res_status
    WHERE id = v_row.id;

    v_updated := v_updated + 1;
  END LOOP;

  -- Backfill prior PT month archives from historical gemini_usage_logs
  FOR v_hist IN
    SELECT
      l.org_id AS organization_id,
      to_char((l.created_at AT TIME ZONE 'America/Los_Angeles'), 'YYYY-MM') AS period_month,
      o.name AS org_name,
      o.org_type,
      os.plan_code,
      COALESCE(os.purchased_licenses, 1) AS purchased_licenses,
      COALESCE(os.org_ai_credit_pool, 0) AS ai_credit_limit,
      ROUND(COALESCE(SUM(COALESCE(l.credits_consumed, 0)), 0), 4) AS credits_sum,
      COALESCE(SUM(l.input_tokens), 0)::bigint AS in_sum,
      COALESCE(SUM(l.output_tokens), 0)::bigint AS out_sum,
      COUNT(*)::integer AS req_cnt,
      ROUND(COALESCE(SUM(COALESCE(l.total_cost_usd, 0)), 0), 8) AS cost_sum
    FROM public.gemini_usage_logs l
    JOIN public.organizations o ON o.id = l.org_id
    LEFT JOIN public.organization_subscriptions os ON os.organization_id = o.id
    WHERE l.org_id IS NOT NULL
      AND COALESCE(l.counts_toward_quota, true) = true
      AND to_char((l.created_at AT TIME ZONE 'America/Los_Angeles'), 'YYYY-MM') < v_cur_pt_month
    GROUP BY
      l.org_id,
      to_char((l.created_at AT TIME ZONE 'America/Los_Angeles'), 'YYYY-MM'),
      o.name,
      o.org_type,
      os.plan_code,
      os.purchased_licenses,
      os.org_ai_credit_pool
  LOOP
    INSERT INTO public.ai_credit_period_summaries (
      organization_id,
      period_month,
      org_name_snapshot,
      org_type_snapshot,
      plan_code_snapshot,
      purchased_licenses_snapshot,
      ai_credit_limit_snapshot,
      ai_credits_consumed_snapshot,
      input_tokens_snapshot,
      output_tokens_snapshot,
      total_requests_snapshot,
      total_cost_usd_snapshot,
      archived_reason,
      archived_at,
      updated_at
    )
    VALUES (
      v_hist.organization_id,
      v_hist.period_month,
      v_hist.org_name,
      v_hist.org_type,
      v_hist.plan_code,
      v_hist.purchased_licenses,
      v_hist.ai_credit_limit,
      v_hist.credits_sum,
      v_hist.in_sum,
      v_hist.out_sum,
      v_hist.req_cnt,
      v_hist.cost_sum,
      'backfill',
      NOW(),
      NOW()
    )
    ON CONFLICT (organization_id, period_month) DO NOTHING;

    v_archived := v_archived + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'status', 'ok',
    'logs_backfilled', v_updated,
    'historical_periods_checked', v_archived
  );
END;
$$;

REVOKE ALL ON FUNCTION public.backfill_gemini_usage_snapshots(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.backfill_gemini_usage_snapshots(INTEGER) TO service_role;

SELECT public.backfill_gemini_usage_snapshots(50000);

-- ------------------------------------------------------------------------------
-- 7. RESOURCE CONSUMPTION TIMELINE LEDGER: public.resource_consumption_events
--    (Conflict 2 Option A: Preserves live EFME quota counters & gates untouched)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.resource_consumption_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  resource_type TEXT NOT NULL CHECK (
    resource_type IN ('gtmos_campaign', 'lead_record', 'pipeline_opportunity', 've_business_case')
  ),
  source_table TEXT NOT NULL,
  source_record_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (
    event_type IN ('created', 'status_changed', 'archived', 'restored', 'deleted')
  ),
  quantity_delta INTEGER NOT NULL DEFAULT 1,
  record_label TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_resource_consumption_backfill_created
  ON public.resource_consumption_events (resource_type, source_record_id)
  WHERE event_type = 'created';

CREATE INDEX IF NOT EXISTS idx_resource_consumption_events_org_time
  ON public.resource_consumption_events (org_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_resource_consumption_events_type_time
  ON public.resource_consumption_events (resource_type, occurred_at DESC);

REVOKE ALL ON TABLE public.resource_consumption_events FROM anon;
GRANT SELECT ON TABLE public.resource_consumption_events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.resource_consumption_events TO service_role;

ALTER TABLE public.resource_consumption_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Scoped users read own or org resource consumption events" ON public.resource_consumption_events;
CREATE POLICY "Scoped users read own or org resource consumption events"
  ON public.resource_consumption_events
  FOR SELECT
  TO authenticated
  USING (
    (
      org_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.organization_memberships om
        WHERE om.organization_id = resource_consumption_events.org_id
          AND om.user_id = auth.uid()
          AND om.status = 'active'
      )
    )
    OR (org_id IS NULL AND user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Service role full access on resource_consumption_events" ON public.resource_consumption_events;
CREATE POLICY "Service role full access on resource_consumption_events"
  ON public.resource_consumption_events
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.trg_log_revos_resource_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row JSONB;
  v_old_row JSONB;
  v_resource_type TEXT;
  v_event_type TEXT;
  v_delta INTEGER := 1;
  v_raw_org TEXT;
  v_raw_user TEXT;
  v_raw_mem TEXT;
  v_org_id UUID;
  v_user_id UUID;
  v_membership_id UUID;
  v_record_id TEXT;
  v_label TEXT;
  v_old_status TEXT;
  v_new_status TEXT;
  v_old_stage TEXT;
  v_new_stage TEXT;
  v_old_lifecycle TEXT;
  v_new_lifecycle TEXT;
BEGIN
  v_resource_type := CASE TG_TABLE_NAME
    WHEN 'revos_gtmos_strategies' THEN 'gtmos_campaign'
    WHEN 'mql_leads' THEN 'lead_record'
    WHEN 'pipeline_opportunities' THEN 'pipeline_opportunity'
    WHEN 've_business_cases' THEN 've_business_case'
    ELSE NULL
  END;

  IF v_resource_type IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  v_row := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE '{}'::jsonb END;
  v_old_row := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE '{}'::jsonb END;

  IF TG_OP = 'INSERT' THEN
    v_event_type := 'created';
    v_delta := 1;
  ELSIF TG_OP = 'DELETE' THEN
    v_event_type := 'deleted';
    v_delta := -1;
  ELSE
    v_old_status := COALESCE(v_old_row->>'status', v_old_row->>'business_case_status', '');
    v_new_status := COALESCE(v_row->>'status', v_row->>'business_case_status', '');
    v_old_stage := COALESCE(v_old_row->>'pipeline_stage', '');
    v_new_stage := COALESCE(v_row->>'pipeline_stage', '');
    v_old_lifecycle := COALESCE(v_old_row->>'lifecycle_status', '');
    v_new_lifecycle := COALESCE(v_row->>'lifecycle_status', '');

    IF v_old_status IS NOT DISTINCT FROM v_new_status
       AND v_old_stage IS NOT DISTINCT FROM v_new_stage
       AND v_old_lifecycle IS NOT DISTINCT FROM v_new_lifecycle THEN
      RETURN NEW;
    END IF;

    IF LOWER(v_new_status) = 'archived' AND LOWER(v_old_status) <> 'archived' THEN
      v_event_type := 'archived';
      v_delta := 0;
    ELSIF LOWER(v_old_status) = 'archived' AND LOWER(v_new_status) <> 'archived' THEN
      v_event_type := 'restored';
      v_delta := 0;
    ELSE
      v_event_type := 'status_changed';
      v_delta := 0;
    END IF;
  END IF;

  v_raw_org := NULLIF(TRIM(COALESCE(v_row->>'org_id', v_old_row->>'org_id', '')), '');
  v_raw_user := NULLIF(TRIM(COALESCE(v_row->>'created_by', v_row->>'creator_id', v_old_row->>'created_by', v_old_row->>'creator_id', '')), '');
  v_raw_mem := NULLIF(TRIM(COALESCE(v_row->>'owner_membership_id', v_old_row->>'owner_membership_id', '')), '');

  v_org_id := CASE WHEN v_raw_org ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN v_raw_org::uuid ELSE NULL END;
  v_user_id := CASE WHEN v_raw_user ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN v_raw_user::uuid ELSE NULL END;
  v_membership_id := CASE WHEN v_raw_mem ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN v_raw_mem::uuid ELSE NULL END;

  v_record_id := COALESCE(
    NULLIF(TRIM(COALESCE(v_row->>'id', v_old_row->>'id', '')), ''),
    NULLIF(TRIM(COALESCE(v_row->>'pipeline_id', v_old_row->>'pipeline_id', '')), ''),
    gen_random_uuid()::text
  );

  v_label := NULLIF(TRIM(COALESCE(
    v_row->>'title',
    v_row->>'company_name',
    v_row->>'opportunity_name',
    v_row->>'business_case_name',
    v_row->>'name',
    v_old_row->>'title',
    v_old_row->>'company_name',
    v_old_row->>'opportunity_name',
    v_old_row->>'business_case_name',
    v_old_row->>'name',
    ''
  )), '');

  IF v_event_type = 'created' THEN
    INSERT INTO public.resource_consumption_events (
      org_id, user_id, membership_id, resource_type, source_table, source_record_id,
      event_type, quantity_delta, record_label, metadata, occurred_at
    )
    VALUES (
      v_org_id,
      v_user_id,
      v_membership_id,
      v_resource_type,
      TG_TABLE_NAME,
      v_record_id,
      v_event_type,
      v_delta,
      v_label,
      jsonb_strip_nulls(jsonb_build_object(
        'status', NULLIF(COALESCE(v_row->>'status', v_row->>'business_case_status'), ''),
        'lifecycle_status', NULLIF(v_row->>'lifecycle_status', ''),
        'pipeline_stage', NULLIF(v_row->>'pipeline_stage', '')
      )),
      NOW()
    )
    ON CONFLICT (resource_type, source_record_id) WHERE event_type = 'created' DO NOTHING;
  ELSE
    INSERT INTO public.resource_consumption_events (
      org_id, user_id, membership_id, resource_type, source_table, source_record_id,
      event_type, quantity_delta, record_label, metadata, occurred_at
    )
    VALUES (
      v_org_id,
      v_user_id,
      v_membership_id,
      v_resource_type,
      TG_TABLE_NAME,
      v_record_id,
      v_event_type,
      v_delta,
      v_label,
      jsonb_strip_nulls(jsonb_build_object(
        'old_status', NULLIF(v_old_status, ''),
        'new_status', NULLIF(v_new_status, ''),
        'old_lifecycle', NULLIF(v_old_lifecycle, ''),
        'new_lifecycle', NULLIF(v_new_lifecycle, ''),
        'old_stage', NULLIF(v_old_stage, ''),
        'new_stage', NULLIF(v_new_stage, '')
      )),
      NOW()
    );
  END IF;

  RETURN COALESCE(NEW, OLD);
EXCEPTION WHEN OTHERS THEN
  -- Non-blocking timeline telemetry: never disrupt core RevOS entity mutations
  RETURN COALESCE(NEW, OLD);
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.revos_gtmos_strategies') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_z_log_gtmos_resource_event ON public.revos_gtmos_strategies;
    CREATE TRIGGER trg_z_log_gtmos_resource_event
      AFTER INSERT OR UPDATE OR DELETE ON public.revos_gtmos_strategies
      FOR EACH ROW EXECUTE FUNCTION public.trg_log_revos_resource_event();

    INSERT INTO public.resource_consumption_events (
      org_id, user_id, membership_id, resource_type, source_table, source_record_id,
      event_type, quantity_delta, record_label, metadata, occurred_at
    )
    SELECT
      s.org_id,
      CASE WHEN (to_jsonb(s)->>'creator_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           THEN (to_jsonb(s)->>'creator_id')::uuid ELSE NULL END,
      s.owner_membership_id,
      'gtmos_campaign',
      'revos_gtmos_strategies',
      s.id::text,
      'created',
      1,
      NULLIF(TRIM(COALESCE(to_jsonb(s)->>'title', to_jsonb(s)->>'name', '')), ''),
      jsonb_build_object('backfilled', true),
      COALESCE(s.created_at, NOW())
    FROM public.revos_gtmos_strategies s
    ON CONFLICT (resource_type, source_record_id) WHERE event_type = 'created' DO NOTHING;
  END IF;

  IF to_regclass('public.mql_leads') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_z_log_leads_resource_event ON public.mql_leads;
    CREATE TRIGGER trg_z_log_leads_resource_event
      AFTER INSERT OR UPDATE OR DELETE ON public.mql_leads
      FOR EACH ROW EXECUTE FUNCTION public.trg_log_revos_resource_event();

    INSERT INTO public.resource_consumption_events (
      org_id, user_id, membership_id, resource_type, source_table, source_record_id,
      event_type, quantity_delta, record_label, metadata, occurred_at
    )
    SELECT
      l.org_id,
      l.created_by,
      l.owner_membership_id,
      'lead_record',
      'mql_leads',
      l.id::text,
      'created',
      1,
      NULLIF(TRIM(COALESCE(to_jsonb(l)->>'company_name', to_jsonb(l)->>'name', '')), ''),
      jsonb_strip_nulls(jsonb_build_object('status', to_jsonb(l)->>'status', 'backfilled', true)),
      COALESCE(l.created_at, NOW())
    FROM public.mql_leads l
    ON CONFLICT (resource_type, source_record_id) WHERE event_type = 'created' DO NOTHING;
  END IF;

  IF to_regclass('public.pipeline_opportunities') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_z_log_pipeline_resource_event ON public.pipeline_opportunities;
    CREATE TRIGGER trg_z_log_pipeline_resource_event
      AFTER INSERT OR UPDATE OR DELETE ON public.pipeline_opportunities
      FOR EACH ROW EXECUTE FUNCTION public.trg_log_revos_resource_event();

    INSERT INTO public.resource_consumption_events (
      org_id, user_id, membership_id, resource_type, source_table, source_record_id,
      event_type, quantity_delta, record_label, metadata, occurred_at
    )
    SELECT
      po.org_id,
      CASE WHEN (to_jsonb(po)->>'created_by') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           THEN (to_jsonb(po)->>'created_by')::uuid ELSE NULL END,
      po.owner_membership_id,
      'pipeline_opportunity',
      'pipeline_opportunities',
      po.id::text,
      'created',
      1,
      NULLIF(TRIM(COALESCE(po.opportunity_name, po.customer_name, '')), ''),
      jsonb_strip_nulls(jsonb_build_object(
        'lifecycle_status', po.lifecycle_status,
        'pipeline_stage', po.pipeline_stage,
        'backfilled', true
      )),
      COALESCE(po.created_at, NOW())
    FROM public.pipeline_opportunities po
    ON CONFLICT (resource_type, source_record_id) WHERE event_type = 'created' DO NOTHING;
  END IF;

  IF to_regclass('public.ve_business_cases') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_z_log_ve_bc_resource_event ON public.ve_business_cases;
    CREATE TRIGGER trg_z_log_ve_bc_resource_event
      AFTER INSERT OR UPDATE OR DELETE ON public.ve_business_cases
      FOR EACH ROW EXECUTE FUNCTION public.trg_log_revos_resource_event();

    INSERT INTO public.resource_consumption_events (
      org_id, user_id, membership_id, resource_type, source_table, source_record_id,
      event_type, quantity_delta, record_label, metadata, occurred_at
    )
    SELECT
      bc.org_id,
      bc.created_by,
      NULL::uuid,
      've_business_case',
      've_business_cases',
      bc.id::text,
      'created',
      1,
      bc.business_case_name,
      jsonb_strip_nulls(jsonb_build_object(
        'business_case_status', bc.business_case_status,
        'backfilled', true
      )),
      COALESCE(bc.created_at, NOW())
    FROM public.ve_business_cases bc
    ON CONFLICT (resource_type, source_record_id) WHERE event_type = 'created' DO NOTHING;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 8. DATABASE & STORAGE TELEMETRY SNAPSHOTS + COLLECTION RPC
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.storage_usage_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  snapshot_date DATE NOT NULL,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  capture_source TEXT NOT NULL DEFAULT 'scheduled' CHECK (capture_source IN ('scheduled', 'manual')),
  total_database_bytes BIGINT NOT NULL DEFAULT 0 CHECK (total_database_bytes >= 0),
  public_schema_bytes BIGINT NOT NULL DEFAULT 0 CHECK (public_schema_bytes >= 0),
  total_storage_bucket_bytes BIGINT NOT NULL DEFAULT 0 CHECK (total_storage_bucket_bytes >= 0),
  total_storage_objects INTEGER NOT NULL DEFAULT 0 CHECK (total_storage_objects >= 0),
  configured_db_quota_bytes BIGINT NOT NULL DEFAULT 536870912 CHECK (configured_db_quota_bytes >= 0),
  configured_storage_quota_bytes BIGINT NOT NULL DEFAULT 1073741824 CHECK (configured_storage_quota_bytes >= 0),
  table_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb,
  bucket_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb,
  CONSTRAINT uq_storage_usage_snapshot_date UNIQUE (snapshot_date)
);

CREATE TABLE IF NOT EXISTS public.org_storage_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  snapshot_id UUID NOT NULL REFERENCES public.storage_usage_snapshots(id) ON DELETE CASCADE,
  snapshot_date DATE NOT NULL,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  estimated_db_bytes BIGINT NOT NULL DEFAULT 0 CHECK (estimated_db_bytes >= 0),
  storage_object_bytes BIGINT NOT NULL DEFAULT 0 CHECK (storage_object_bytes >= 0),
  storage_object_count INTEGER NOT NULL DEFAULT 0 CHECK (storage_object_count >= 0),
  total_footprint_bytes BIGINT NOT NULL DEFAULT 0 CHECK (total_footprint_bytes >= 0),
  total_records_count BIGINT NOT NULL DEFAULT 0 CHECK (total_records_count >= 0),
  module_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_org_storage_snapshot_date_org UNIQUE (snapshot_date, organization_id)
);

CREATE INDEX IF NOT EXISTS idx_storage_usage_snapshots_date
  ON public.storage_usage_snapshots (snapshot_date DESC);

CREATE INDEX IF NOT EXISTS idx_org_storage_snapshots_org_date
  ON public.org_storage_snapshots (organization_id, snapshot_date DESC);

REVOKE ALL ON TABLE public.storage_usage_snapshots FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.storage_usage_snapshots TO service_role;
ALTER TABLE public.storage_usage_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on storage_usage_snapshots" ON public.storage_usage_snapshots;
CREATE POLICY "Service role full access on storage_usage_snapshots"
  ON public.storage_usage_snapshots
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON TABLE public.org_storage_snapshots FROM anon;
GRANT SELECT ON TABLE public.org_storage_snapshots TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.org_storage_snapshots TO service_role;
ALTER TABLE public.org_storage_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active org members read own org storage snapshots" ON public.org_storage_snapshots;
CREATE POLICY "Active org members read own org storage snapshots"
  ON public.org_storage_snapshots
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.organization_memberships om
      WHERE om.organization_id = org_storage_snapshots.organization_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Service role full access on org_storage_snapshots" ON public.org_storage_snapshots;
CREATE POLICY "Service role full access on org_storage_snapshots"
  ON public.org_storage_snapshots
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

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
  v_db_quota BIGINT := COALESCE(NULLIF(p_db_quota_bytes, 0), 536870912);
  v_storage_quota BIGINT := COALESCE(NULLIF(p_storage_quota_bytes, 0), 1073741824);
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

    FOREACH v_tbl_name IN ARRAY v_tbl_list
    LOOP
      IF to_regclass('public.' || v_tbl_name) IS NOT NULL THEN
        SELECT
          CASE
            WHEN GREATEST(COALESCE(s.n_live_tup, 0), COALESCE(c.reltuples::bigint, 0)) > 0
            THEN (pg_total_relation_size(c.oid)::numeric / GREATEST(COALESCE(s.n_live_tup, 0), COALESCE(c.reltuples::bigint, 0))::numeric)
            ELSE 0
          END
        INTO v_avg_bytes
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
        WHERE n.nspname = 'public'
          AND c.relname = v_tbl_name
        LIMIT 1;

        v_org_rows := 0;
        BEGIN
          IF v_tbl_name IN ('organization_subscriptions') THEN
            EXECUTE format('SELECT COUNT(*)::bigint FROM public.%I WHERE organization_id = $1', v_tbl_name)
            INTO v_org_rows
            USING v_org.id;
          ELSE
            EXECUTE format('SELECT COUNT(*)::bigint FROM public.%I WHERE org_id = $1', v_tbl_name)
            INTO v_org_rows
            USING v_org.id;
          END IF;
        EXCEPTION WHEN OTHERS THEN
          v_org_rows := 0;
        END;

        v_rec_total := v_rec_total + COALESCE(v_org_rows, 0);
        v_est_db := v_est_db + ROUND(COALESCE(v_org_rows, 0) * COALESCE(v_avg_bytes, 0))::bigint;

        IF v_tbl_name = 'revos_gtmos_strategies' THEN
          v_gtmos_bytes := v_gtmos_bytes + ROUND(COALESCE(v_org_rows, 0) * COALESCE(v_avg_bytes, 0))::bigint;
        ELSIF v_tbl_name IN ('mql_campaigns', 'mql_leads', 'opportunities') THEN
          v_leads_bytes := v_leads_bytes + ROUND(COALESCE(v_org_rows, 0) * COALESCE(v_avg_bytes, 0))::bigint;
        ELSIF v_tbl_name IN ('pipeline_opportunities', 'pipeline_assessments', 'pipeline_evidence') THEN
          v_pipe_bytes := v_pipe_bytes + ROUND(COALESCE(v_org_rows, 0) * COALESCE(v_avg_bytes, 0))::bigint;
        ELSIF v_tbl_name = 'ri_analysis_runs' THEN
          v_ri_bytes := v_ri_bytes + ROUND(COALESCE(v_org_rows, 0) * COALESCE(v_avg_bytes, 0))::bigint;
        ELSIF v_tbl_name IN ('ve_projects', 've_evidence', 've_business_cases') THEN
          v_ve_bytes := v_ve_bytes + ROUND(COALESCE(v_org_rows, 0) * COALESCE(v_avg_bytes, 0))::bigint;
        ELSE
          v_tel_bytes := v_tel_bytes + ROUND(COALESCE(v_org_rows, 0) * COALESCE(v_avg_bytes, 0))::bigint;
        END IF;
      END IF;
    END LOOP;

    IF to_regclass('public.ve_evidence') IS NOT NULL THEN
      SELECT
        COALESCE(SUM(COALESCE(ve.file_size_bytes, 0)), 0)::bigint,
        COUNT(*) FILTER (WHERE NULLIF(TRIM(COALESCE(ve.storage_path, '')), '') IS NOT NULL)::integer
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
      module_breakdown,
      captured_at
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
        'revenue_intelligence_bytes', v_ri_bytes,
        'value_engineering_bytes', v_ve_bytes,
        'telemetry_governance_bytes', v_tel_bytes
      ),
      v_now
    )
    ON CONFLICT (snapshot_date, organization_id) DO UPDATE SET
      snapshot_id = EXCLUDED.snapshot_id,
      estimated_db_bytes = EXCLUDED.estimated_db_bytes,
      storage_object_bytes = EXCLUDED.storage_object_bytes,
      storage_object_count = EXCLUDED.storage_object_count,
      total_footprint_bytes = EXCLUDED.total_footprint_bytes,
      total_records_count = EXCLUDED.total_records_count,
      module_breakdown = EXCLUDED.module_breakdown,
      captured_at = EXCLUDED.captured_at;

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
    'organizations_processed', v_orgs_processed
  );
END;
$$;

REVOKE ALL ON FUNCTION public.collect_revos_storage_snapshot(TEXT, BIGINT, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.collect_revos_storage_snapshot(TEXT, BIGINT, BIGINT) TO service_role;

SELECT public.collect_revos_storage_snapshot('scheduled', NULL, NULL);

-- ------------------------------------------------------------------------------
-- 9. EFME RECONCILIATION AUDIT LOGS & AUDIT RPC
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.entitlement_reconciliation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  check_category TEXT NOT NULL CHECK (
    check_category IN (
      'quantity_sync_drift',
      'ai_credit_sync_drift',
      'matrix_allowance_mismatch',
      'seat_allocation_overflow',
      'quota_threshold_alert',
      'retention_policy_check'
    )
  ),
  severity TEXT NOT NULL DEFAULT 'warning' CHECK (severity IN ('info', 'warning', 'critical')),
  discrepancy_type TEXT NOT NULL,
  expected_value TEXT,
  actual_value TEXT,
  auto_remediated BOOLEAN NOT NULL DEFAULT false,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_entitlement_reconciliation_run
  ON public.entitlement_reconciliation_logs (run_id, detected_at DESC);

CREATE INDEX IF NOT EXISTS idx_entitlement_reconciliation_org
  ON public.entitlement_reconciliation_logs (organization_id, detected_at DESC);

REVOKE ALL ON TABLE public.entitlement_reconciliation_logs FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.entitlement_reconciliation_logs TO service_role;

ALTER TABLE public.entitlement_reconciliation_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on entitlement_reconciliation_logs" ON public.entitlement_reconciliation_logs;
CREATE POLICY "Service role full access on entitlement_reconciliation_logs"
  ON public.entitlement_reconciliation_logs
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.run_efme_reconciliation_audit(
  p_auto_remediate BOOLEAN DEFAULT false,
  p_triggered_by UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_run_id UUID := gen_random_uuid();
  v_pt_month TEXT := to_char((NOW() AT TIME ZONE 'America/Los_Angeles'), 'YYYY-MM');
  v_org RECORD;
  v_gtmos_live INTEGER := 0;
  v_leads_live INTEGER := 0;
  v_pipe_live INTEGER := 0;
  v_ve_live INTEGER := 0;
  v_col_counts JSONB;
  v_active_seats INTEGER := 0;
  v_log_credits NUMERIC(14, 4) := 0;
  v_findings_count INTEGER := 0;
  v_critical_count INTEGER := 0;
  v_warning_count INTEGER := 0;
  v_remediated_count INTEGER := 0;
  v_pct NUMERIC := 0;
  v_matrix_defaults JSONB;
  v_owner_role TEXT;
BEGIN
  IF p_auto_remediate THEN
    PERFORM public.refresh_revos_engine_quantities_used(NULL, NULL);
  END IF;

  FOR v_org IN
    SELECT
      o.id AS organization_id,
      o.name AS organization_name,
      o.org_type,
      os.purchased_licenses,
      os.org_ai_credit_pool,
      os.org_ai_credits_used,
      os.ai_credit_reset_month,
      os.gtmos_campaigns_quantity,
      os.gtmos_campaigns_quantity_used,
      os.leads_quantity,
      os.leads_quantity_used,
      os.pipeline_opportunities_quantity,
      os.pipeline_opportunities_quantity_used,
      os.ve_business_case_quantity,
      os.ve_business_case_quantity_used
    FROM public.organizations o
    JOIN public.organization_subscriptions os ON os.organization_id = o.id
  LOOP
    -- 1. Live Entity Counts vs Stored *_quantity_used Check
    v_gtmos_live := 0;
    IF to_regclass('public.revos_gtmos_strategies') IS NOT NULL THEN
      SELECT COUNT(*)::INTEGER INTO v_gtmos_live
      FROM public.revos_gtmos_strategies s
      WHERE s.org_id = v_org.organization_id;
    END IF;

    v_col_counts := public.compute_revos_lead_canvas_column_counts(v_org.organization_id, NULL);
    v_leads_live := COALESCE((v_col_counts->>'max_count')::INTEGER, 0);
    v_pipe_live := COALESCE((v_col_counts->>'active_deals_count')::INTEGER, 0);

    v_ve_live := 0;
    IF to_regclass('public.ve_business_cases') IS NOT NULL THEN
      SELECT COUNT(*)::INTEGER INTO v_ve_live
      FROM public.ve_business_cases bc
      WHERE bc.org_id = v_org.organization_id;
    END IF;

    IF v_gtmos_live <> COALESCE(v_org.gtmos_campaigns_quantity_used, 0)
       OR v_leads_live <> COALESCE(v_org.leads_quantity_used, 0)
       OR v_pipe_live <> COALESCE(v_org.pipeline_opportunities_quantity_used, 0)
       OR v_ve_live <> COALESCE(v_org.ve_business_case_quantity_used, 0) THEN
      INSERT INTO public.entitlement_reconciliation_logs (
        run_id, organization_id, check_category, severity, discrepancy_type,
        expected_value, actual_value, auto_remediated, details,
        resolved_at
      )
      VALUES (
        v_run_id,
        v_org.organization_id,
        'quantity_sync_drift',
        'warning',
        'SUBSCRIPTION_USED_COUNTER_DRIFT',
        format('gtmos=%s,leads=%s,pipe=%s,ve=%s', v_gtmos_live, v_leads_live, v_pipe_live, v_ve_live),
        format('gtmos=%s,leads=%s,pipe=%s,ve=%s',
          COALESCE(v_org.gtmos_campaigns_quantity_used, 0),
          COALESCE(v_org.leads_quantity_used, 0),
          COALESCE(v_org.pipeline_opportunities_quantity_used, 0),
          COALESCE(v_org.ve_business_case_quantity_used, 0)
        ),
        p_auto_remediate,
        jsonb_build_object('organization_name', v_org.organization_name),
        CASE WHEN p_auto_remediate THEN NOW() ELSE NULL END
      );
      v_findings_count := v_findings_count + 1;
      v_warning_count := v_warning_count + 1;
      IF p_auto_remediate THEN v_remediated_count := v_remediated_count + 1; END IF;
    END IF;

    -- 2. Enterprise Seat Allocation Overflow Check
    IF v_org.org_type = 'Enterprise' THEN
      SELECT COUNT(*)::INTEGER INTO v_active_seats
      FROM public.membership_license_allocations mla
      WHERE mla.organization_id = v_org.organization_id
        AND mla.status = 'active';

      IF v_active_seats > COALESCE(v_org.purchased_licenses, 1) THEN
        INSERT INTO public.entitlement_reconciliation_logs (
          run_id, organization_id, check_category, severity, discrepancy_type,
          expected_value, actual_value, auto_remediated, details
        )
        VALUES (
          v_run_id,
          v_org.organization_id,
          'seat_allocation_overflow',
          'critical',
          'ACTIVE_SEATS_EXCEED_PURCHASED_LICENSES',
          COALESCE(v_org.purchased_licenses, 1)::text,
          v_active_seats::text,
          false,
          jsonb_build_object('organization_name', v_org.organization_name)
        );
        v_findings_count := v_findings_count + 1;
        v_critical_count := v_critical_count + 1;
      END IF;
    END IF;

    -- 3. AI Credit Stale Month or Log Drift Check
    SELECT COALESCE(SUM(COALESCE(l.credits_consumed, 0)), 0)
    INTO v_log_credits
    FROM public.gemini_usage_logs l
    WHERE l.org_id = v_org.organization_id
      AND COALESCE(l.counts_toward_quota, true) = true
      AND to_char((l.created_at AT TIME ZONE 'America/Los_Angeles'), 'YYYY-MM') = v_pt_month;

    IF v_org.ai_credit_reset_month IS DISTINCT FROM v_pt_month AND COALESCE(v_org.org_ai_credits_used, 0) > 0 THEN
      INSERT INTO public.entitlement_reconciliation_logs (
        run_id, organization_id, check_category, severity, discrepancy_type,
        expected_value, actual_value, auto_remediated, details, resolved_at
      )
      VALUES (
        v_run_id,
        v_org.organization_id,
        'ai_credit_sync_drift',
        'warning',
        'STALE_PT_RESET_MONTH',
        v_pt_month,
        COALESCE(v_org.ai_credit_reset_month, 'NULL'),
        p_auto_remediate,
        jsonb_build_object('organization_name', v_org.organization_name),
        CASE WHEN p_auto_remediate THEN NOW() ELSE NULL END
      );
      v_findings_count := v_findings_count + 1;
      v_warning_count := v_warning_count + 1;
      IF p_auto_remediate THEN
        PERFORM public.reset_monthly_org_ai_credits();
        v_remediated_count := v_remediated_count + 1;
      END IF;
    END IF;

    -- 4. AI Credit High Utilization Threshold Alert (>= 80%)
    IF COALESCE(v_org.org_ai_credit_pool, 0) > 0 THEN
      v_pct := ROUND((COALESCE(v_org.org_ai_credits_used, 0) / v_org.org_ai_credit_pool) * 100.0, 2);
      IF v_pct >= 80 THEN
        INSERT INTO public.entitlement_reconciliation_logs (
          run_id, organization_id, check_category, severity, discrepancy_type,
          expected_value, actual_value, auto_remediated, details
        )
        VALUES (
          v_run_id,
          v_org.organization_id,
          'quota_threshold_alert',
          CASE WHEN v_pct >= 100 THEN 'critical' ELSE 'warning' END,
          CASE WHEN v_pct >= 100 THEN 'AI_CREDIT_POOL_EXHAUSTED' ELSE 'AI_CREDIT_POOL_NEAR_LIMIT' END,
          v_org.org_ai_credit_pool::text,
          format('%s (%s%%)', COALESCE(v_org.org_ai_credits_used, 0), v_pct),
          false,
          jsonb_build_object('organization_name', v_org.organization_name, 'utilization_pct', v_pct)
        );
        v_findings_count := v_findings_count + 1;
        IF v_pct >= 100 THEN
          v_critical_count := v_critical_count + 1;
        ELSE
          v_warning_count := v_warning_count + 1;
        END IF;
      END IF;
    END IF;

    -- 5. EFME role_entitlement_matrix Baseline vs Subscription Check (non-blocking info when custom override exists)
    IF v_org.org_type = 'Enterprise' THEN
      v_matrix_defaults := public.get_role_entitlement_defaults('enterprise_user', COALESCE(v_org.purchased_licenses, 1));
    ELSE
      SELECT rp.role INTO v_owner_role
      FROM public.organizations o2
      JOIN public.revos_profiles rp ON rp.id = o2.owner_user_id
      WHERE o2.id = v_org.organization_id
      LIMIT 1;
      v_matrix_defaults := public.get_role_entitlement_defaults(COALESCE(v_owner_role, 'free_user'), 1);
    END IF;

    IF v_matrix_defaults IS NOT NULL
       AND (
         COALESCE(v_org.org_ai_credit_pool, 0) <> COALESCE((v_matrix_defaults->>'monthly_ai_credits')::numeric, 0)
         OR COALESCE(v_org.gtmos_campaigns_quantity, 0) <> COALESCE((v_matrix_defaults->>'gtmos_campaigns_quantity')::integer, 0)
         OR COALESCE(v_org.leads_quantity, 0) <> COALESCE((v_matrix_defaults->>'leads_quantity')::integer, 0)
         OR COALESCE(v_org.pipeline_opportunities_quantity, 0) <> COALESCE((v_matrix_defaults->>'pipeline_opportunities_quantity')::integer, 0)
         OR COALESCE(v_org.ve_business_case_quantity, 0) <> COALESCE((v_matrix_defaults->>'ve_business_case_quantity')::integer, 0)
       ) THEN
      INSERT INTO public.entitlement_reconciliation_logs (
        run_id, organization_id, check_category, severity, discrepancy_type,
        expected_value, actual_value, auto_remediated, details
      )
      VALUES (
        v_run_id,
        v_org.organization_id,
        'matrix_allowance_mismatch',
        'info',
        'CUSTOM_OVERRIDE_OR_MATRIX_DRIFT',
        format('credits=%s,gtmos=%s,leads=%s,pipe=%s,ve=%s',
          v_matrix_defaults->>'monthly_ai_credits',
          v_matrix_defaults->>'gtmos_campaigns_quantity',
          v_matrix_defaults->>'leads_quantity',
          v_matrix_defaults->>'pipeline_opportunities_quantity',
          v_matrix_defaults->>'ve_business_case_quantity'
        ),
        format('credits=%s,gtmos=%s,leads=%s,pipe=%s,ve=%s',
          COALESCE(v_org.org_ai_credit_pool, 0),
          COALESCE(v_org.gtmos_campaigns_quantity, 0),
          COALESCE(v_org.leads_quantity, 0),
          COALESCE(v_org.pipeline_opportunities_quantity, 0),
          COALESCE(v_org.ve_business_case_quantity, 0)
        ),
        false,
        jsonb_build_object(
          'organization_name', v_org.organization_name,
          'org_type', v_org.org_type,
          'role_compared', CASE WHEN v_org.org_type = 'Enterprise' THEN 'enterprise_user' ELSE COALESCE(v_owner_role, 'free_user') END
        )
      );
      v_findings_count := v_findings_count + 1;
    END IF;
  END LOOP;

  IF to_regclass('public.revos_auth_audit_logs') IS NOT NULL THEN
    INSERT INTO public.revos_auth_audit_logs (actor_user_id, target_user_id, action, details)
    VALUES (
      p_triggered_by,
      NULL,
      'efme_reconciliation_audit',
      jsonb_build_object(
        'run_id', v_run_id,
        'auto_remediate', p_auto_remediate,
        'findings_count', v_findings_count,
        'critical_count', v_critical_count,
        'warning_count', v_warning_count,
        'remediated_count', v_remediated_count
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'status', 'ok',
    'run_id', v_run_id,
    'pt_month', v_pt_month,
    'auto_remediate', p_auto_remediate,
    'findings_count', v_findings_count,
    'critical_count', v_critical_count,
    'warning_count', v_warning_count,
    'remediated_count', v_remediated_count,
    'executed_at', NOW()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.run_efme_reconciliation_audit(BOOLEAN, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_efme_reconciliation_audit(BOOLEAN, UUID) TO service_role;

-- ------------------------------------------------------------------------------
-- 10. SCHEDULE DAILY STORAGE SNAPSHOTS & MONTHLY PT ROLLOVER (pg_cron if active)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'revos-daily-storage-snapshot',
      '15 3 * * *',
      'SELECT public.collect_revos_storage_snapshot(''scheduled'', NULL, NULL);'
    );
    PERFORM cron.schedule(
      'revos-monthly-ai-credit-reset-pt',
      '1 8 * * *',
      'SELECT public.reset_monthly_org_ai_credits();'
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;
