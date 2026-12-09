-- ==============================================================================
-- Migration: 20261215_monthly_ai_credits_and_entitlement_quantities.sql
-- Module: RevOS Monthly AI Token Metering, Monthly PST Reset & Entitlement Quantities
-- Purpose:
--   1. Adds organization-based monthly token accumulation fields on
--      public.organization_subscriptions:
--        - input_token_per_month (BIGINT)
--        - output_token_per_month (BIGINT)
--        - ai_credit_reset_month (TEXT 'YYYY-MM' in America/Los_Angeles PST)
--   2. Adds module quantity & retention/validity fields on public.revos_profiles
--      and public.organization_subscriptions:
--        - gtmos_campaigns_quantity
--        - leads_quantity
--        - pipeline_opportunities_quantity
--        - ve_business_case_quantity
--        - gtmos_campaigns_quantity_used
--        - leads_quantity_used
--        - pipeline_opportunities_quantity_used
--        - ve_business_case_quantity_used (nullable, left blank until VE engine exists)
--        - ai_credit_monthly_limit
--        - data_retention_days
--        - valid_days (Expiration Date - Registered Date, auto-synced via trigger)
--   3. Upgrades record_gemini_usage() to reset & accumulate monthly input/output
--      tokens per organization (PST calendar month boundary) and recalculate
--      org_ai_credits_used from ai_credit_definitions.
--   4. Adds reset_monthly_org_ai_credits() for 24:00 end-of-calendar-month PST resets.
--   5. Adds refresh_revos_engine_quantities_used() + live triggers & backfill.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ADD MONTHLY TOKEN & ENTITLEMENT QUANTITY FIELDS TO organization_subscriptions
-- ------------------------------------------------------------------------------
ALTER TABLE public.organization_subscriptions
  ADD COLUMN IF NOT EXISTS input_token_per_month BIGINT NOT NULL DEFAULT 0
    CHECK (input_token_per_month >= 0);

ALTER TABLE public.organization_subscriptions
  ADD COLUMN IF NOT EXISTS output_token_per_month BIGINT NOT NULL DEFAULT 0
    CHECK (output_token_per_month >= 0);

ALTER TABLE public.organization_subscriptions
  ADD COLUMN IF NOT EXISTS ai_credit_reset_month TEXT NOT NULL
    DEFAULT to_char((NOW() AT TIME ZONE 'America/Los_Angeles'), 'YYYY-MM');

ALTER TABLE public.organization_subscriptions
  ADD COLUMN IF NOT EXISTS gtmos_campaigns_quantity INTEGER NOT NULL DEFAULT 10
    CHECK (gtmos_campaigns_quantity >= 0);

ALTER TABLE public.organization_subscriptions
  ADD COLUMN IF NOT EXISTS leads_quantity INTEGER NOT NULL DEFAULT 50
    CHECK (leads_quantity >= 0);

ALTER TABLE public.organization_subscriptions
  ADD COLUMN IF NOT EXISTS pipeline_opportunities_quantity INTEGER NOT NULL DEFAULT 25
    CHECK (pipeline_opportunities_quantity >= 0);

ALTER TABLE public.organization_subscriptions
  ADD COLUMN IF NOT EXISTS ve_business_case_quantity INTEGER NOT NULL DEFAULT 10
    CHECK (ve_business_case_quantity >= 0);

ALTER TABLE public.organization_subscriptions
  ADD COLUMN IF NOT EXISTS gtmos_campaigns_quantity_used INTEGER NOT NULL DEFAULT 0
    CHECK (gtmos_campaigns_quantity_used >= 0);

ALTER TABLE public.organization_subscriptions
  ADD COLUMN IF NOT EXISTS leads_quantity_used INTEGER NOT NULL DEFAULT 0
    CHECK (leads_quantity_used >= 0);

ALTER TABLE public.organization_subscriptions
  ADD COLUMN IF NOT EXISTS pipeline_opportunities_quantity_used INTEGER NOT NULL DEFAULT 0
    CHECK (pipeline_opportunities_quantity_used >= 0);

ALTER TABLE public.organization_subscriptions
  ADD COLUMN IF NOT EXISTS ve_business_case_quantity_used INTEGER DEFAULT NULL
    CHECK (ve_business_case_quantity_used IS NULL OR ve_business_case_quantity_used >= 0);

-- Ensure every existing organization has an organization_subscriptions row
INSERT INTO public.organization_subscriptions (
  organization_id,
  plan_code,
  plan_name,
  status,
  purchased_licenses,
  retention_days,
  org_ai_credit_pool,
  org_ai_credits_used,
  input_token_per_month,
  output_token_per_month,
  ai_credit_reset_month
)
SELECT
  o.id,
  CASE WHEN o.org_type = 'Enterprise' THEN 'enterprise_standard' ELSE 'personal_free' END,
  CASE WHEN o.org_type = 'Enterprise' THEN 'Enterprise Standard' ELSE 'Personal Workspace' END,
  'active',
  CASE WHEN o.org_type = 'Enterprise' THEN 25 ELSE 1 END,
  COALESCE(o.retention_days, 7),
  CASE WHEN o.org_type = 'Enterprise' THEN 1000 ELSE 100 END,
  0,
  0,
  0,
  to_char((NOW() AT TIME ZONE 'America/Los_Angeles'), 'YYYY-MM')
FROM public.organizations o
WHERE NOT EXISTS (
  SELECT 1 FROM public.organization_subscriptions os
  WHERE os.organization_id = o.id
)
ON CONFLICT (organization_id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 2. ADD QUANTITY, RETENTION & valid_days FIELDS TO public.revos_profiles
-- ------------------------------------------------------------------------------
ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS ai_credit_monthly_limit NUMERIC(18, 4) NOT NULL DEFAULT 100
    CHECK (ai_credit_monthly_limit >= 0);

ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS gtmos_campaigns_quantity INTEGER NOT NULL DEFAULT 10
    CHECK (gtmos_campaigns_quantity >= 0);

ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS leads_quantity INTEGER NOT NULL DEFAULT 50
    CHECK (leads_quantity >= 0);

ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS pipeline_opportunities_quantity INTEGER NOT NULL DEFAULT 25
    CHECK (pipeline_opportunities_quantity >= 0);

ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS ve_business_case_quantity INTEGER NOT NULL DEFAULT 10
    CHECK (ve_business_case_quantity >= 0);

ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS gtmos_campaigns_quantity_used INTEGER NOT NULL DEFAULT 0
    CHECK (gtmos_campaigns_quantity_used >= 0);

ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS leads_quantity_used INTEGER NOT NULL DEFAULT 0
    CHECK (leads_quantity_used >= 0);

ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS pipeline_opportunities_quantity_used INTEGER NOT NULL DEFAULT 0
    CHECK (pipeline_opportunities_quantity_used >= 0);

ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS ve_business_case_quantity_used INTEGER DEFAULT NULL
    CHECK (ve_business_case_quantity_used IS NULL OR ve_business_case_quantity_used >= 0);

ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS data_retention_days INTEGER NOT NULL DEFAULT 7
    CHECK (data_retention_days >= 1 AND data_retention_days <= 3650);

ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS valid_days INTEGER;

-- Trigger to automatically maintain valid_days = (Expiration Date - Registered Date)
CREATE OR REPLACE FUNCTION public.sync_revos_profile_valid_days()
RETURNS TRIGGER AS $$
DECLARE
  v_registered_date DATE;
BEGIN
  v_registered_date := (COALESCE(NEW.created_at, NOW()) AT TIME ZONE 'America/Los_Angeles')::date;
  IF NEW.expiration_date IS NOT NULL THEN
    NEW.valid_days := (NEW.expiration_date - v_registered_date);
  ELSE
    NEW.valid_days := NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_sync_revos_profile_valid_days ON public.revos_profiles;
CREATE TRIGGER trg_sync_revos_profile_valid_days
  BEFORE INSERT OR UPDATE OF expiration_date, created_at ON public.revos_profiles
  FOR EACH ROW EXECUTE FUNCTION public.sync_revos_profile_valid_days();

-- Prevent client privilege escalation on the newly added entitlement columns
CREATE OR REPLACE FUNCTION public.prevent_client_privilege_escalation()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.role() = 'service_role'
     OR session_user IN ('postgres', 'supabase_admin')
     OR current_setting('revos.internal_sync', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'profiles' THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Unauthorized: role cannot be modified from client context.';
    END IF;
  ELSIF TG_TABLE_NAME = 'revos_profiles' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.account_status IS DISTINCT FROM OLD.account_status
       OR NEW.org_id IS DISTINCT FROM OLD.org_id
       OR NEW.organization_type IS DISTINCT FROM OLD.organization_type
       OR NEW.expiration_date IS DISTINCT FROM OLD.expiration_date
       OR NEW.api_usage_quota IS DISTINCT FROM OLD.api_usage_quota
       OR NEW.rpm_limit IS DISTINCT FROM OLD.rpm_limit
       OR NEW.rpd_limit IS DISTINCT FROM OLD.rpd_limit
       OR NEW.in_tpm_limit IS DISTINCT FROM OLD.in_tpm_limit
       OR NEW.out_tpm_limit IS DISTINCT FROM OLD.out_tpm_limit
       OR NEW.ai_credit_monthly_limit IS DISTINCT FROM OLD.ai_credit_monthly_limit
       OR NEW.gtmos_campaigns_quantity IS DISTINCT FROM OLD.gtmos_campaigns_quantity
       OR NEW.leads_quantity IS DISTINCT FROM OLD.leads_quantity
       OR NEW.pipeline_opportunities_quantity IS DISTINCT FROM OLD.pipeline_opportunities_quantity
       OR NEW.ve_business_case_quantity IS DISTINCT FROM OLD.ve_business_case_quantity
       OR NEW.gtmos_campaigns_quantity_used IS DISTINCT FROM OLD.gtmos_campaigns_quantity_used
       OR NEW.leads_quantity_used IS DISTINCT FROM OLD.leads_quantity_used
       OR NEW.pipeline_opportunities_quantity_used IS DISTINCT FROM OLD.pipeline_opportunities_quantity_used
       OR NEW.ve_business_case_quantity_used IS DISTINCT FROM OLD.ve_business_case_quantity_used
       OR NEW.data_retention_days IS DISTINCT FROM OLD.data_retention_days
       OR NEW.valid_days IS DISTINCT FROM OLD.valid_days THEN
      RAISE EXCEPTION 'Unauthorized: RevOS entitlements and lifecycle status are backend-controlled.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Backfill valid_days for all existing revos_profiles rows
UPDATE public.revos_profiles
SET valid_days = CASE
  WHEN expiration_date IS NOT NULL THEN
    (expiration_date - (COALESCE(created_at, NOW()) AT TIME ZONE 'America/Los_Angeles')::date)
  ELSE NULL
END;

-- ------------------------------------------------------------------------------
-- 3. UPGRADE record_gemini_usage() FOR MONTHLY TOKEN ACCUMULATION & PST RESET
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
  v_org_id UUID := p_org_id;
  v_membership_id UUID := p_membership_id;
  v_credits NUMERIC(14, 4) := 0;
  v_sub RECORD;
  v_new_in_month BIGINT := 0;
  v_new_out_month BIGINT := 0;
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
    created_at
  )
  VALUES (
    p_trace_id,
    p_user_id,
    v_org_id,
    v_membership_id,
    p_engine,
    COALESCE(NULLIF(TRIM(p_action), ''), 'unknown'),
    COALESCE(NULLIF(TRIM(p_model), ''), 'gemini-3.1-flash-lite'),
    COALESCE(p_request_status, 'success'),
    COALESCE(p_counts_toward_quota, true),
    p_http_status,
    v_in,
    v_cand,
    v_thoughts,
    v_out,
    v_cached,
    v_total,
    COALESCE(p_is_estimated, false),
    p_latency_ms,
    v_now
  );

  IF COALESCE(p_counts_toward_quota, true) THEN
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
          v_new_in_month := v_in;
          v_new_out_month := v_out;
        ELSE
          v_new_in_month := COALESCE(v_sub.input_token_per_month, 0) + v_in;
          v_new_out_month := COALESCE(v_sub.output_token_per_month, 0) + v_out;
        END IF;

        v_credits := public.compute_gemini_ai_credits(p_model, v_new_in_month, v_new_out_month);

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

-- ------------------------------------------------------------------------------
-- 4. MONTHLY PST CALENDAR RESET FUNCTION (24:00 END OF MONTH PST)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reset_monthly_org_ai_credits()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pt_month TEXT := to_char((NOW() AT TIME ZONE 'America/Los_Angeles'), 'YYYY-MM');
  v_count INTEGER := 0;
BEGIN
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
-- 5. REAL-USED ENGINE QUANTITIES CALCULATION, LIVE TRIGGERS & BACKFILL
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.compute_revos_pipeline_active_deals_count(
  p_org_id UUID DEFAULT NULL,
  p_user_id UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER := 0;
BEGIN
  IF p_org_id IS NULL AND p_user_id IS NULL THEN
    RETURN 0;
  END IF;

  IF to_regclass('public.pipeline_opportunities') IS NULL
     AND to_regclass('public.opportunities') IS NULL
     AND to_regclass('public.mql_leads') IS NULL THEN
    RETURN 0;
  END IF;

  WITH
  scoped_leads AS (
    SELECT l.id::text AS lead_id, l.status
    FROM public.mql_leads l
    WHERE (p_org_id IS NOT NULL AND l.org_id = p_org_id)
       OR (p_org_id IS NULL AND l.created_by = p_user_id)
  ),
  opp_col_leads AS (
    SELECT sl.lead_id
    FROM scoped_leads sl
    WHERE sl.status = 'Opportunity'
       OR EXISTS (
         SELECT 1
         FROM public.sql_opportunity_promotions sop
         WHERE sop.lead_id::text = sl.lead_id
       )
  ),
  clean_pipes AS (
    SELECT
      po.pipeline_id,
      po.opportunity_id::text AS opportunity_id,
      po.lead_id::text AS lead_id,
      po.source,
      po.source_system,
      po.metadata,
      po.pipeline_stage,
      po.lifecycle_status,
      po.created_at,
      EXISTS (
        SELECT 1 FROM public.pipeline_assessments pa
        WHERE pa.pipeline_id = po.pipeline_id
      ) AS has_assessment,
      (
        LOWER(COALESCE(po.source, '')) = 'created'
        OR COALESCE(po.source_system, '') = 'RevOS_Pipeline_Direct_Creation'
        OR COALESCE(po.metadata->>'creation_origin', '') = 'RevOS_Pipeline_Direct_Creation'
        OR (
          po.pipeline_id LIKE 'PIPE_DIRECT_%'
          AND NULLIF(TRIM(COALESCE(po.opportunity_id, '')), '') IS NULL
          AND NULLIF(TRIM(COALESCE(po.lead_id, '')), '') IS NULL
        )
      ) AS is_created_source
    FROM public.pipeline_opportunities po
    WHERE (
      (p_org_id IS NOT NULL AND po.org_id = p_org_id)
      OR (p_org_id IS NULL AND po.created_by = p_user_id)
    )
    AND (
      LOWER(COALESCE(po.source, '')) = 'created'
      OR COALESCE(po.source_system, '') = 'RevOS_Pipeline_Direct_Creation'
      OR COALESCE(po.metadata->>'creation_origin', '') = 'RevOS_Pipeline_Direct_Creation'
      OR NOT (
        COALESCE(po.opportunity_id, '') LIKE 'PIPE_DIRECT_%'
        OR COALESCE(po.lead_id, '') LIKE 'PIPE_DIRECT_%'
        OR po.pipeline_id LIKE 'PIPE_PIPEDIRE_%'
        OR (
          (COALESCE(po.opportunity_id, '') LIKE 'PIPE_%' OR COALESCE(po.lead_id, '') LIKE 'PIPE_%')
          AND TRIM(COALESCE(po.customer_name, '')) = 'Enterprise Customer'
          AND TRIM(COALESCE(po.opportunity_name, '')) = 'Enterprise Customer Opportunity'
          AND COALESCE(po.source_system, '') = 'RevOS_Opportunity_Qualification'
        )
      )
    )
  ),
  scoped_opps AS (
    SELECT
      o.id::text AS opp_id,
      COALESCE(
        NULLIF(TRIM(o.mql_reference_id::text), ''),
        (
          SELECT sop.lead_id::text
          FROM public.sql_opportunity_promotions sop
          WHERE sop.opportunity_id::text = o.id::text
          LIMIT 1
        )
      ) AS resolved_lead_id
    FROM public.opportunities o
    WHERE (p_org_id IS NOT NULL AND o.org_id = p_org_id)
       OR (p_org_id IS NULL AND o.created_by = p_user_id)
  ),
  opps_with_pipe AS (
    SELECT
      so.opp_id,
      so.resolved_lead_id,
      (so.resolved_lead_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM opp_col_leads ocl WHERE ocl.lead_id = so.resolved_lead_id
      )) AS is_in_opp_col,
      lp.pipeline_id AS linked_pipe_id,
      lp.pipeline_stage AS linked_stage,
      lp.lifecycle_status AS linked_lifecycle
    FROM scoped_opps so
    LEFT JOIN LATERAL (
      SELECT cp.pipeline_id, cp.pipeline_stage, cp.lifecycle_status
      FROM clean_pipes cp
      WHERE cp.opportunity_id = so.opp_id
         OR (so.resolved_lead_id IS NOT NULL AND cp.lead_id = so.resolved_lead_id)
      ORDER BY
        CASE WHEN cp.opportunity_id = so.opp_id THEN 0 ELSE 1 END,
        cp.has_assessment DESC,
        cp.created_at DESC
      LIMIT 1
    ) lp ON true
  ),
  included_opps AS (
    SELECT
      owp.opp_id,
      owp.resolved_lead_id,
      owp.linked_pipe_id,
      (
        COALESCE(owp.linked_lifecycle, '') IN ('CLOSED_WON', 'CLOSED_LOST')
        OR COALESCE(owp.linked_stage, '') IN ('Closed Won', 'Closed Lost')
      ) AS is_closed
    FROM opps_with_pipe owp
    WHERE (owp.is_in_opp_col OR owp.linked_pipe_id IS NOT NULL)
      AND NOT (
        COALESCE(owp.linked_lifecycle, '') NOT IN ('CLOSED_WON', 'CLOSED_LOST')
        AND COALESCE(owp.linked_stage, '') NOT IN (
          'Closed Won', 'Closed Lost', 'Proposal', 'Proposal & Negotiation', 'Evaluation', 'Negotiation', 'Commit'
        )
        AND NOT owp.is_in_opp_col
      )
  ),
  leads_fallback AS (
    SELECT
      ocl.lead_id,
      lp.pipeline_id AS linked_pipe_id,
      (
        COALESCE(lp.lifecycle_status, '') IN ('CLOSED_WON', 'CLOSED_LOST')
        OR COALESCE(lp.pipeline_stage, '') IN ('Closed Won', 'Closed Lost')
      ) AS is_closed
    FROM opp_col_leads ocl
    LEFT JOIN LATERAL (
      SELECT sop.opportunity_id::text AS promo_opp_id
      FROM public.sql_opportunity_promotions sop
      WHERE sop.lead_id::text = ocl.lead_id
      LIMIT 1
    ) promo ON true
    LEFT JOIN LATERAL (
      SELECT cp.pipeline_id, cp.pipeline_stage, cp.lifecycle_status
      FROM clean_pipes cp
      WHERE cp.opportunity_id = ocl.lead_id
         OR cp.lead_id = ocl.lead_id
         OR (promo.promo_opp_id IS NOT NULL AND cp.opportunity_id = promo.promo_opp_id)
      ORDER BY cp.has_assessment DESC, cp.created_at DESC
      LIMIT 1
    ) lp ON true
    WHERE NOT EXISTS (
      SELECT 1 FROM included_opps io
      WHERE io.resolved_lead_id = ocl.lead_id
         OR io.opp_id = ocl.lead_id
         OR (promo.promo_opp_id IS NOT NULL AND io.opp_id = promo.promo_opp_id)
    )
  ),
  direct_or_unmatched_pipes AS (
    SELECT
      cp.pipeline_id,
      (
        COALESCE(cp.lifecycle_status, '') IN ('CLOSED_WON', 'CLOSED_LOST')
        OR COALESCE(cp.pipeline_stage, '') IN ('Closed Won', 'Closed Lost')
      ) AS is_closed
    FROM clean_pipes cp
    WHERE NOT EXISTS (
      SELECT 1 FROM included_opps io
      WHERE io.linked_pipe_id = cp.pipeline_id
         OR (cp.opportunity_id IS NOT NULL AND io.opp_id = cp.opportunity_id)
         OR (cp.lead_id IS NOT NULL AND io.resolved_lead_id = cp.lead_id)
    )
    AND NOT EXISTS (
      SELECT 1 FROM leads_fallback lf
      WHERE lf.linked_pipe_id = cp.pipeline_id
         OR (cp.lead_id IS NOT NULL AND lf.lead_id = cp.lead_id)
         OR (cp.opportunity_id IS NOT NULL AND lf.lead_id = cp.opportunity_id)
    )
    AND (
      (
        cp.is_created_source
        AND (
          cp.has_assessment
          OR NOT EXISTS (
            SELECT 1 FROM public.pipeline_opportunity_handover_details ph
            WHERE ph.pipeline_id = cp.pipeline_id
          )
          OR EXISTS (
            SELECT 1 FROM public.pipeline_opportunity_handover_details ph
            WHERE ph.pipeline_id = cp.pipeline_id
              AND (
                ph.summary_status = 'READY'
                OR ph.initial_opportunity_context_summary ? 'summary_sections'
                OR (ph.padif_package->'initial_opportunity_context_summary') ? 'summary_sections'
                OR COALESCE(ph.summary_status, '') NOT IN ('NOT_GENERATED', 'GENERATING', 'FAILED')
              )
          )
        )
      )
      OR (
        NOT cp.is_created_source
        AND (
          COALESCE(cp.lifecycle_status, '') IN ('CLOSED_WON', 'CLOSED_LOST')
          OR COALESCE(cp.pipeline_stage, '') IN (
            'Closed Won', 'Closed Lost', 'Proposal', 'Proposal & Negotiation', 'Evaluation', 'Negotiation', 'Commit'
          )
          OR EXISTS (
            SELECT 1 FROM opp_col_leads ocl
            WHERE ocl.lead_id = COALESCE(
              NULLIF(TRIM(cp.lead_id), ''),
              (
                SELECT sop.lead_id::text
                FROM public.sql_opportunity_promotions sop
                WHERE sop.opportunity_id::text = cp.opportunity_id
                LIMIT 1
              )
            )
          )
        )
      )
    )
  )
  SELECT
    (SELECT COUNT(*) FROM included_opps WHERE NOT is_closed)
    + (SELECT COUNT(*) FROM leads_fallback WHERE NOT is_closed)
    + (SELECT COUNT(*) FROM direct_or_unmatched_pipes WHERE NOT is_closed)
  INTO v_count;

  RETURN COALESCE(v_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.compute_revos_pipeline_active_deals_count(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.compute_revos_pipeline_active_deals_count(UUID, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.refresh_revos_engine_quantities_used(
  p_org_id UUID DEFAULT NULL,
  p_user_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org RECORD;
  v_prof RECORD;
  v_gtmos INTEGER;
  v_leads INTEGER;
  v_pipe INTEGER;
  v_prev_sync TEXT := current_setting('revos.internal_sync', true);
BEGIN
  PERFORM set_config('revos.internal_sync', 'on', true);

  IF p_org_id IS NOT NULL THEN
    SELECT COUNT(*)::INTEGER INTO v_gtmos
    FROM public.revos_gtmos_strategies s
    WHERE s.org_id = p_org_id;

    SELECT COUNT(*)::INTEGER INTO v_leads
    FROM public.mql_leads l
    WHERE l.org_id = p_org_id;

    v_pipe := public.compute_revos_pipeline_active_deals_count(p_org_id, NULL);

    UPDATE public.organization_subscriptions
    SET
      gtmos_campaigns_quantity_used = COALESCE(v_gtmos, 0),
      leads_quantity_used = COALESCE(v_leads, 0),
      pipeline_opportunities_quantity_used = COALESCE(v_pipe, 0),
      ve_business_case_quantity_used = NULL,
      updated_at = NOW()
    WHERE organization_id = p_org_id;

    UPDATE public.revos_profiles
    SET
      gtmos_campaigns_quantity_used = COALESCE(v_gtmos, 0),
      leads_quantity_used = COALESCE(v_leads, 0),
      pipeline_opportunities_quantity_used = COALESCE(v_pipe, 0),
      ve_business_case_quantity_used = NULL,
      updated_at = NOW()
    WHERE org_id = p_org_id;
  ELSIF p_user_id IS NOT NULL THEN
    FOR v_prof IN
      SELECT rp.id, rp.org_id
      FROM public.revos_profiles rp
      WHERE rp.id = p_user_id
    LOOP
      IF v_prof.org_id IS NOT NULL THEN
        PERFORM public.refresh_revos_engine_quantities_used(v_prof.org_id, NULL);
      ELSE
        SELECT COUNT(*)::INTEGER INTO v_gtmos
        FROM public.revos_gtmos_strategies s
        WHERE s.creator_id = v_prof.id;

        SELECT COUNT(*)::INTEGER INTO v_leads
        FROM public.mql_leads l
        WHERE l.created_by = v_prof.id;

        v_pipe := public.compute_revos_pipeline_active_deals_count(NULL, v_prof.id);

        UPDATE public.revos_profiles
        SET
          gtmos_campaigns_quantity_used = COALESCE(v_gtmos, 0),
          leads_quantity_used = COALESCE(v_leads, 0),
          pipeline_opportunities_quantity_used = COALESCE(v_pipe, 0),
          ve_business_case_quantity_used = NULL,
          updated_at = NOW()
        WHERE id = v_prof.id;
      END IF;
    END LOOP;
  ELSE
    FOR v_org IN
      SELECT os.organization_id
      FROM public.organization_subscriptions os
    LOOP
      PERFORM public.refresh_revos_engine_quantities_used(v_org.organization_id, NULL);
    END LOOP;

    FOR v_prof IN
      SELECT rp.id
      FROM public.revos_profiles rp
      WHERE rp.org_id IS NULL
    LOOP
      PERFORM public.refresh_revos_engine_quantities_used(NULL, v_prof.id);
    END LOOP;
  END IF;

  PERFORM set_config('revos.internal_sync', COALESCE(v_prev_sync, ''), true);
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('revos.internal_sync', COALESCE(v_prev_sync, ''), true);
  RAISE;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_revos_engine_quantities_used(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_revos_engine_quantities_used(UUID, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.trg_sync_revos_engine_quantities_used()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row JSONB;
  v_old_row JSONB;
  v_org_id UUID;
  v_old_org_id UUID;
  v_user_id UUID;
  v_pipeline_id TEXT;
BEGIN
  v_row := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE '{}'::jsonb END;
  v_old_row := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE '{}'::jsonb END;

  v_org_id := NULLIF(COALESCE(v_row->>'org_id', v_old_row->>'org_id'), '')::uuid;
  v_old_org_id := NULLIF(v_old_row->>'org_id', '')::uuid;
  v_user_id := NULLIF(
    COALESCE(
      v_row->>'created_by',
      v_row->>'creator_id',
      v_old_row->>'created_by',
      v_old_row->>'creator_id'
    ),
    ''
  )::uuid;

  IF v_org_id IS NULL AND (v_row ? 'pipeline_id' OR v_old_row ? 'pipeline_id') THEN
    v_pipeline_id := COALESCE(v_row->>'pipeline_id', v_old_row->>'pipeline_id');
    IF v_pipeline_id IS NOT NULL THEN
      SELECT po.org_id, COALESCE(po.created_by, v_user_id)
      INTO v_org_id, v_user_id
      FROM public.pipeline_opportunities po
      WHERE po.pipeline_id = v_pipeline_id
      LIMIT 1;
    END IF;
  END IF;

  IF v_org_id IS NOT NULL THEN
    PERFORM public.refresh_revos_engine_quantities_used(v_org_id, NULL);
  ELSIF v_user_id IS NOT NULL THEN
    PERFORM public.refresh_revos_engine_quantities_used(NULL, v_user_id);
  END IF;

  IF v_old_org_id IS NOT NULL AND v_old_org_id IS DISTINCT FROM v_org_id THEN
    PERFORM public.refresh_revos_engine_quantities_used(v_old_org_id, NULL);
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.revos_gtmos_strategies') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_sync_gtmos_campaigns_used ON public.revos_gtmos_strategies;
    CREATE TRIGGER trg_sync_gtmos_campaigns_used
      AFTER INSERT OR UPDATE OR DELETE ON public.revos_gtmos_strategies
      FOR EACH ROW EXECUTE FUNCTION public.trg_sync_revos_engine_quantities_used();
  END IF;

  IF to_regclass('public.mql_leads') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_sync_leads_used ON public.mql_leads;
    CREATE TRIGGER trg_sync_leads_used
      AFTER INSERT OR UPDATE OR DELETE ON public.mql_leads
      FOR EACH ROW EXECUTE FUNCTION public.trg_sync_revos_engine_quantities_used();
  END IF;

  IF to_regclass('public.pipeline_opportunities') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_sync_pipeline_opps_used ON public.pipeline_opportunities;
    CREATE TRIGGER trg_sync_pipeline_opps_used
      AFTER INSERT OR UPDATE OR DELETE ON public.pipeline_opportunities
      FOR EACH ROW EXECUTE FUNCTION public.trg_sync_revos_engine_quantities_used();
  END IF;

  IF to_regclass('public.opportunities') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_sync_opps_used ON public.opportunities;
    CREATE TRIGGER trg_sync_opps_used
      AFTER INSERT OR UPDATE OR DELETE ON public.opportunities
      FOR EACH ROW EXECUTE FUNCTION public.trg_sync_revos_engine_quantities_used();
  END IF;

  IF to_regclass('public.sql_opportunity_promotions') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_sync_sql_promos_used ON public.sql_opportunity_promotions;
    CREATE TRIGGER trg_sync_sql_promos_used
      AFTER INSERT OR UPDATE OR DELETE ON public.sql_opportunity_promotions
      FOR EACH ROW EXECUTE FUNCTION public.trg_sync_revos_engine_quantities_used();
  END IF;

  IF to_regclass('public.pipeline_assessments') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_sync_pipeline_assess_used ON public.pipeline_assessments;
    CREATE TRIGGER trg_sync_pipeline_assess_used
      AFTER INSERT OR UPDATE OR DELETE ON public.pipeline_assessments
      FOR EACH ROW EXECUTE FUNCTION public.trg_sync_revos_engine_quantities_used();
  END IF;

  IF to_regclass('public.pipeline_opportunity_handover_details') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_sync_pipeline_handover_used ON public.pipeline_opportunity_handover_details;
    CREATE TRIGGER trg_sync_pipeline_handover_used
      AFTER INSERT OR UPDATE OR DELETE ON public.pipeline_opportunity_handover_details
      FOR EACH ROW EXECUTE FUNCTION public.trg_sync_revos_engine_quantities_used();
  END IF;
END $$;

-- Initial backfill across all existing organizations & profiles
SELECT public.refresh_revos_engine_quantities_used(NULL, NULL);
