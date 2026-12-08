-- ==============================================================================
-- Migration: 20261211_uoam_phase2_entitlements_quotas.sql
-- Phase: UOAMS Phase 2 — Backend Entitlements, Subscriptions, Seat Licenses,
--        Platform-Global AI Credit Definitions & Org-Pooled AI Quotas
-- Purpose:
--   1. Creates public.organization_gemini_usage_buckets for O(1) Enterprise
--      org-pooled RPM / RPD / IN-TPM / OUT-TPM enforcement.
--   2. Enforces platform-global governance on public.ai_credit_definitions so
--      only active RevOS Admin / Super Admin accounts can configure credit rules,
--      while all authenticated orgs can read active platform definitions.
--   3. Adds compute_gemini_ai_credits() & atomic Enterprise seat-license
--      capacity guard trigger (enforce_membership_license_capacity).
--   4. Upgrades record_gemini_usage(), check_gemini_quota_access(), and
--      verify_revos_authorization() to enforce:
--        Account Status -> Org Lifecycle & Membership -> Org Subscription ->
--        Enterprise Seat License -> Org Engine Entitlement -> Role & User Override
--      plus Enterprise org-pooled AI quotas & AI credit pools.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ORGANIZATION-POOLED GEMINI USAGE BUCKETS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organization_gemini_usage_buckets (
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  window_type TEXT NOT NULL CHECK (window_type IN ('minute', 'day')),
  window_start TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  input_tokens BIGINT NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens BIGINT NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  total_tokens BIGINT NOT NULL DEFAULT 0 CHECK (total_tokens >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, window_type, window_start)
);

CREATE INDEX IF NOT EXISTS idx_org_gemini_usage_buckets_lookup
  ON public.organization_gemini_usage_buckets(organization_id, window_type, window_start DESC);

REVOKE ALL ON TABLE public.organization_gemini_usage_buckets FROM anon;
GRANT SELECT ON TABLE public.organization_gemini_usage_buckets TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.organization_gemini_usage_buckets TO service_role;
ALTER TABLE public.organization_gemini_usage_buckets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active org members view org gemini usage buckets" ON public.organization_gemini_usage_buckets;
CREATE POLICY "Active org members view org gemini usage buckets"
  ON public.organization_gemini_usage_buckets FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.organization_id = organization_gemini_usage_buckets.organization_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Service role full access on organization_gemini_usage_buckets" ON public.organization_gemini_usage_buckets;
CREATE POLICY "Service role full access on organization_gemini_usage_buckets"
  ON public.organization_gemini_usage_buckets FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 2. PLATFORM-GLOBAL AI CREDIT DEFINITIONS GOVERNANCE (RevOS Admin / Super Admin)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.ai_credit_definitions') IS NOT NULL THEN
    ALTER TABLE public.ai_credit_definitions
      ADD COLUMN IF NOT EXISTS is_platform_global BOOLEAN NOT NULL DEFAULT true;

    UPDATE public.ai_credit_definitions
    SET is_platform_global = true
    WHERE is_platform_global IS DISTINCT FROM true;

    REVOKE ALL ON TABLE public.ai_credit_definitions FROM anon;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_credit_definitions TO authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_credit_definitions TO service_role;
    ALTER TABLE public.ai_credit_definitions ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "Strict owner access on ai_credit_definitions" ON public.ai_credit_definitions;
    DROP POLICY IF EXISTS "Authenticated read platform global ai_credit_definitions" ON public.ai_credit_definitions;
    DROP POLICY IF EXISTS "Platform admins manage ai_credit_definitions" ON public.ai_credit_definitions;

    CREATE POLICY "Authenticated read platform global ai_credit_definitions"
      ON public.ai_credit_definitions FOR SELECT TO authenticated
      USING (is_platform_global = true OR created_by = auth.uid());

    CREATE POLICY "Platform admins manage ai_credit_definitions"
      ON public.ai_credit_definitions FOR ALL TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.revos_profiles rp
          WHERE rp.id = auth.uid()
            AND LOWER(rp.role) IN ('super_admin', 'revos_admin')
            AND rp.is_active = true
            AND rp.account_status = 'active'
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.revos_profiles rp
          WHERE rp.id = auth.uid()
            AND LOWER(rp.role) IN ('super_admin', 'revos_admin')
            AND rp.is_active = true
            AND rp.account_status = 'active'
        )
      );
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.compute_gemini_ai_credits(
  p_model TEXT,
  p_input_tokens BIGINT,
  p_output_tokens BIGINT
)
RETURNS NUMERIC(14, 4)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_def RECORD;
  v_in BIGINT := GREATEST(0, COALESCE(p_input_tokens, 0));
  v_out BIGINT := GREATEST(0, COALESCE(p_output_tokens, 0));
  v_cost NUMERIC := 0;
  v_credits NUMERIC := 0;
BEGIN
  IF v_in = 0 AND v_out = 0 THEN
    RETURN 0;
  END IF;

  IF to_regclass('public.ai_credit_definitions') IS NULL THEN
    RETURN 0;
  END IF;

  SELECT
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
    RETURN 0;
  END IF;

  IF COALESCE(v_def.one_unit_credit_equivalent, 0) > 0 THEN
    v_cost :=
      (v_in::NUMERIC * COALESCE(v_def.input_token_price_per_million, 0) / 1000000.0) +
      (v_out::NUMERIC * COALESCE(v_def.output_token_price_per_million, 0) / 1000000.0);
    v_credits := v_cost / v_def.one_unit_credit_equivalent;
  ELSIF COALESCE(v_def.credit_input_tokens, 0) > 0 OR COALESCE(v_def.credit_output_tokens, 0) > 0 THEN
    v_credits :=
      (CASE WHEN COALESCE(v_def.credit_input_tokens, 0) > 0 THEN v_in::NUMERIC / v_def.credit_input_tokens::NUMERIC ELSE 0 END) +
      (CASE WHEN COALESCE(v_def.credit_output_tokens, 0) > 0 THEN v_out::NUMERIC / v_def.credit_output_tokens::NUMERIC ELSE 0 END);
  END IF;

  RETURN ROUND(GREATEST(0, COALESCE(v_credits, 0)), 4);
END;
$$;

REVOKE ALL ON FUNCTION public.compute_gemini_ai_credits(TEXT, BIGINT, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.compute_gemini_ai_credits(TEXT, BIGINT, BIGINT) TO service_role;

-- ------------------------------------------------------------------------------
-- 3. ENTERPRISE SEAT LICENSE CAPACITY & INTEGRITY TRIGGER
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_membership_license_capacity()
RETURNS TRIGGER AS $$
DECLARE
  v_org_type TEXT;
  v_mem_org UUID;
  v_mem_status TEXT;
  v_purchased INTEGER := 0;
  v_active_count INTEGER := 0;
BEGIN
  SELECT org_type INTO v_org_type
  FROM public.organizations
  WHERE id = NEW.organization_id;

  IF v_org_type IS NULL THEN
    RAISE EXCEPTION 'ORGANIZATION_NOT_FOUND: target organization does not exist.';
  END IF;

  IF v_org_type <> 'Enterprise' THEN
    RAISE EXCEPTION 'PERSONAL_ORG_NO_SEAT_ALLOCATION: only Enterprise organizations support per-seat license allocation.';
  END IF;

  SELECT organization_id, status INTO v_mem_org, v_mem_status
  FROM public.organization_memberships
  WHERE id = NEW.membership_id;

  IF v_mem_org IS NULL OR v_mem_org <> NEW.organization_id THEN
    RAISE EXCEPTION 'CROSS_ORGANIZATION_OPERATION: membership does not belong to target organization.';
  END IF;

  IF NEW.status = 'active' THEN
    IF v_mem_status NOT IN ('active', 'invited') THEN
      RAISE EXCEPTION 'MEMBERSHIP_INACTIVE: cannot allocate an active license to a suspended, deactivated, or removed membership.';
    END IF;

    SELECT purchased_licenses INTO v_purchased
    FROM public.organization_subscriptions
    WHERE organization_id = NEW.organization_id
    FOR UPDATE;

    v_purchased := COALESCE(v_purchased, 0);

    SELECT COUNT(*) INTO v_active_count
    FROM public.membership_license_allocations mla
    WHERE mla.organization_id = NEW.organization_id
      AND mla.status = 'active'
      AND mla.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid);

    IF v_active_count >= v_purchased THEN
      RAISE EXCEPTION 'LICENSE_LIMIT_REACHED: all % purchased licenses are currently allocated.', v_purchased;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_enforce_membership_license_capacity ON public.membership_license_allocations;
CREATE TRIGGER trg_enforce_membership_license_capacity
  BEFORE INSERT OR UPDATE ON public.membership_license_allocations
  FOR EACH ROW EXECUTE FUNCTION public.enforce_membership_license_capacity();

-- Seed active seat licenses for any existing active memberships in Enterprise orgs (within purchased_licenses)
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT
      om.id AS membership_id,
      om.organization_id,
      o.owner_user_id
    FROM public.organization_memberships om
    JOIN public.organizations o ON o.id = om.organization_id
    WHERE o.org_type = 'Enterprise'
      AND om.status = 'active'
      AND NOT EXISTS (
        SELECT 1 FROM public.membership_license_allocations mla
        WHERE mla.organization_id = om.organization_id
          AND mla.membership_id = om.id
          AND mla.license_type = 'revos_seat'
      )
    ORDER BY
      CASE WHEN om.membership_role = 'owner' THEN 0 WHEN om.membership_role = 'admin' THEN 1 ELSE 2 END ASC,
      om.created_at ASC
  LOOP
    BEGIN
      INSERT INTO public.membership_license_allocations (
        organization_id, membership_id, license_type, status, allocated_by
      )
      VALUES (
        rec.organization_id, rec.membership_id, 'revos_seat', 'active', rec.owner_user_id
      )
      ON CONFLICT (organization_id, membership_id, license_type) DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      -- Stop cleanly if an existing Enterprise org has fewer purchased_licenses than members
      NULL;
    END;
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 4. UPGRADE record_gemini_usage() FOR ORG-POOLED METERING & AI CREDITS
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.record_gemini_usage(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, BOOLEAN, INTEGER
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
  v_in INTEGER := GREATEST(0, COALESCE(p_input_tokens, 0));
  v_cand INTEGER := GREATEST(0, COALESCE(p_candidates_tokens, 0));
  v_thoughts INTEGER := GREATEST(0, COALESCE(p_thoughts_tokens, 0));
  v_out INTEGER := GREATEST(0, COALESCE(p_output_tokens, v_cand + v_thoughts));
  v_cached INTEGER := GREATEST(0, COALESCE(p_cached_tokens, 0));
  v_total INTEGER := GREATEST(0, COALESCE(p_total_tokens, v_in + v_out));
  v_org_id UUID := p_org_id;
  v_membership_id UUID := p_membership_id;
  v_credits NUMERIC(14, 4) := 0;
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

      v_credits := public.compute_gemini_ai_credits(p_model, v_in, v_out);
      IF v_credits > 0 THEN
        UPDATE public.organization_subscriptions
        SET
          org_ai_credits_used = COALESCE(org_ai_credits_used, 0) + v_credits,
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
-- 5. UPGRADE check_gemini_quota_access() FOR ENTERPRISE ORG-POOLED AI QUOTAS
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.check_gemini_quota_access(UUID);

CREATE OR REPLACE FUNCTION public.check_gemini_quota_access(
  p_user_id UUID,
  p_organization_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_pt_today DATE := (v_now AT TIME ZONE 'America/Los_Angeles')::date;
  v_minute_start TIMESTAMPTZ := date_trunc('minute', v_now);
  v_next_minute TIMESTAMPTZ := v_minute_start + INTERVAL '1 minute';
  v_day_start TIMESTAMPTZ := (date_trunc('day', v_now AT TIME ZONE 'America/Los_Angeles') AT TIME ZONE 'America/Los_Angeles');
  v_next_reset TIMESTAMPTZ := (((date_trunc('day', v_now AT TIME ZONE 'America/Los_Angeles') + INTERVAL '1 day')::timestamp) AT TIME ZONE 'America/Los_Angeles');

  v_found BOOLEAN := false;
  v_is_active BOOLEAN := true;
  v_account_status TEXT := 'active';
  v_expiration_date DATE := NULL;
  v_profile_org_id UUID := NULL;
  v_organization_type TEXT := 'Personal';
  v_rpm_limit INTEGER := 15;
  v_rpd_limit INTEGER := 1500;
  v_in_tpm_limit BIGINT := 250000;
  v_out_tpm_limit BIGINT := 50000;

  v_org_id UUID := NULL;
  v_org RECORD;
  v_mem RECORD;
  v_sub RECORD;
  v_has_active_license BOOLEAN := true;
  v_credit_pool NUMERIC := 0;
  v_credits_used NUMERIC := 0;

  v_rpm INTEGER := 0;
  v_input_tpm BIGINT := 0;
  v_output_tpm BIGINT := 0;
  v_rpd INTEGER := 0;
  v_retry_seconds INTEGER := 0;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 401,
      'code', 'UNAUTHORIZED',
      'message', 'Valid authenticated user is required.'
    );
  END IF;

  SELECT
    true,
    COALESCE(rp.is_active, true),
    COALESCE(rp.account_status, 'active'),
    rp.expiration_date,
    rp.org_id,
    COALESCE(rp.organization_type, 'Personal'),
    GREATEST(0, COALESCE(rp.rpm_limit, 15)),
    GREATEST(0, COALESCE(rp.rpd_limit, 1500)),
    GREATEST(0, COALESCE(rp.in_tpm_limit, 250000)),
    GREATEST(0, COALESCE(rp.out_tpm_limit, 50000))
  INTO
    v_found,
    v_is_active,
    v_account_status,
    v_expiration_date,
    v_profile_org_id,
    v_organization_type,
    v_rpm_limit,
    v_rpd_limit,
    v_in_tpm_limit,
    v_out_tpm_limit
  FROM public.revos_profiles rp
  WHERE rp.id = p_user_id;

  IF v_found AND v_account_status = 'terminated' THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 403,
      'code', 'ACCOUNT_TERMINATED',
      'message', 'This account has been terminated.'
    );
  END IF;

  IF v_found AND v_account_status = 'suspended' THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 403,
      'code', 'ACCOUNT_SUSPENDED',
      'message', 'This account is suspended.'
    );
  END IF;

  IF v_found AND NOT v_is_active THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 403,
      'code', 'LICENSE_INACTIVE',
      'limit_type', 'license',
      'message', 'RevOS Gemini reasoning is disabled because RevOS License Active is unchecked for this account.'
    );
  END IF;

  IF v_found AND (v_account_status = 'expired' OR (v_expiration_date IS NOT NULL AND v_pt_today > v_expiration_date)) THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 403,
      'code', 'LICENSE_EXPIRED',
      'limit_type', 'expiration_date',
      'expiration_date', v_expiration_date,
      'message', format('Your RevOS license expired on %s. Renew your Expiration Date in RevOS Console to restore Gemini reasoning.', COALESCE(v_expiration_date::text, 'N/A'))
    );
  END IF;

  v_org_id := COALESCE(p_organization_id, v_profile_org_id);
  IF v_org_id IS NOT NULL THEN
    SELECT id, org_type, status INTO v_org
    FROM public.organizations
    WHERE id = v_org_id;

    IF FOUND THEN
      v_organization_type := COALESCE(v_org.org_type, v_organization_type, 'Personal');

      IF v_org.status <> 'active' THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'ORG_MEMBERSHIP_INACTIVE',
          'message', 'Your organization workspace is currently suspended, expired, or inactive.'
        );
      END IF;

      SELECT id, status INTO v_mem
      FROM public.organization_memberships
      WHERE organization_id = v_org_id
        AND user_id = p_user_id
      LIMIT 1;

      IF p_organization_id IS NOT NULL AND NOT FOUND THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'ORGANIZATION_ACCESS_DENIED',
          'message', 'You do not hold an active membership in this organization.'
        );
      END IF;

      IF FOUND AND v_mem.status <> 'active' THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'ORG_MEMBERSHIP_INACTIVE',
          'message', 'Your organization membership is not active.'
        );
      END IF;

      SELECT * INTO v_sub
      FROM public.organization_subscriptions
      WHERE organization_id = v_org_id
      LIMIT 1;

      IF FOUND THEN
        IF v_sub.status IN ('suspended', 'expired', 'canceled') OR (v_sub.expires_at IS NOT NULL AND v_sub.expires_at < v_now) THEN
          RETURN jsonb_build_object(
            'allowed', false,
            'http_status', 403,
            'code', 'SUBSCRIPTION_INACTIVE',
            'limit_type', 'subscription',
            'message', 'Your organization subscription is suspended or expired.'
          );
        END IF;
      END IF;

      IF v_organization_type = 'Enterprise' THEN
        IF v_mem.id IS NOT NULL THEN
          SELECT EXISTS (
            SELECT 1 FROM public.membership_license_allocations mla
            WHERE mla.organization_id = v_org_id
              AND mla.membership_id = v_mem.id
              AND mla.status = 'active'
          ) INTO v_has_active_license;

          IF NOT v_has_active_license THEN
            RETURN jsonb_build_object(
              'allowed', false,
              'http_status', 403,
              'code', 'LICENSE_REQUIRED',
              'limit_type', 'license',
              'message', 'An active organization seat license is required for Gemini reasoning.'
            );
          END IF;
        END IF;

        IF v_sub.id IS NOT NULL THEN
          v_rpm_limit := GREATEST(0, COALESCE(v_sub.org_rpm_limit, v_rpm_limit));
          v_rpd_limit := GREATEST(0, COALESCE(v_sub.org_rpd_limit, v_rpd_limit));
          v_in_tpm_limit := GREATEST(0, COALESCE(v_sub.org_in_tpm_limit, v_in_tpm_limit));
          v_out_tpm_limit := GREATEST(0, COALESCE(v_sub.org_out_tpm_limit, v_out_tpm_limit));
          v_credit_pool := COALESCE(v_sub.org_ai_credit_pool, 0);
          v_credits_used := COALESCE(v_sub.org_ai_credits_used, 0);

          IF v_credit_pool > 0 AND v_credits_used >= v_credit_pool THEN
            RETURN jsonb_build_object(
              'allowed', false,
              'http_status', 429,
              'code', 'QUOTA_EXCEEDED',
              'limit_type', 'ai_credit_pool',
              'used', v_credits_used,
              'limit', v_credit_pool,
              'message', format('Organization AI credit pool exhausted (%s / %s credits used). Contact your RevOS administrator to expand your pool.', v_credits_used, v_credit_pool)
            );
          END IF;
        END IF;
      END IF;
    END IF;
  END IF;

  IF v_organization_type = 'Enterprise' AND v_org_id IS NOT NULL THEN
    SELECT
      COALESCE(request_count, 0),
      COALESCE(input_tokens, 0),
      COALESCE(output_tokens, 0)
    INTO v_rpm, v_input_tpm, v_output_tpm
    FROM public.organization_gemini_usage_buckets
    WHERE organization_id = v_org_id
      AND window_type = 'minute'
      AND window_start = v_minute_start;

    SELECT COALESCE(request_count, 0)
    INTO v_rpd
    FROM public.organization_gemini_usage_buckets
    WHERE organization_id = v_org_id
      AND window_type = 'day'
      AND window_start = v_day_start;
  ELSE
    SELECT
      COALESCE(request_count, 0),
      COALESCE(input_tokens, 0),
      COALESCE(output_tokens, 0)
    INTO v_rpm, v_input_tpm, v_output_tpm
    FROM public.gemini_usage_buckets
    WHERE user_id = p_user_id
      AND window_type = 'minute'
      AND window_start = v_minute_start;

    SELECT COALESCE(request_count, 0)
    INTO v_rpd
    FROM public.gemini_usage_buckets
    WHERE user_id = p_user_id
      AND window_type = 'day'
      AND window_start = v_day_start;
  END IF;

  v_rpm := COALESCE(v_rpm, 0);
  v_input_tpm := COALESCE(v_input_tpm, 0);
  v_output_tpm := COALESCE(v_output_tpm, 0);
  v_rpd := COALESCE(v_rpd, 0);

  IF v_rpm >= v_rpm_limit THEN
    v_retry_seconds := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_next_minute - v_now)))::INTEGER);
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 429,
      'code', 'QUOTA_EXCEEDED',
      'limit_type', 'rpm',
      'scope', CASE WHEN v_organization_type = 'Enterprise' THEN 'organization_pool' ELSE 'personal' END,
      'used', v_rpm,
      'limit', v_rpm_limit,
      'reset_at', v_next_minute,
      'retry_after_seconds', v_retry_seconds,
      'message', format('RPM limit reached (%s / %s requests per minute). Gemini reasoning will be available after the minute reset in %ss.', v_rpm, v_rpm_limit, v_retry_seconds)
    );
  END IF;

  IF v_rpd >= v_rpd_limit THEN
    v_retry_seconds := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_next_reset - v_now)))::INTEGER);
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 429,
      'code', 'QUOTA_EXCEEDED',
      'limit_type', 'rpd',
      'scope', CASE WHEN v_organization_type = 'Enterprise' THEN 'organization_pool' ELSE 'personal' END,
      'used', v_rpd,
      'limit', v_rpd_limit,
      'reset_at', v_next_reset,
      'retry_after_seconds', v_retry_seconds,
      'message', format('Daily RPD limit reached (%s / %s requests today). Gemini reasoning will resume after the 00:00 PT reset.', v_rpd, v_rpd_limit)
    );
  END IF;

  IF v_input_tpm >= v_in_tpm_limit THEN
    v_retry_seconds := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_next_minute - v_now)))::INTEGER);
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 429,
      'code', 'QUOTA_EXCEEDED',
      'limit_type', 'in_tpm',
      'scope', CASE WHEN v_organization_type = 'Enterprise' THEN 'organization_pool' ELSE 'personal' END,
      'used', v_input_tpm,
      'limit', v_in_tpm_limit,
      'reset_at', v_next_minute,
      'retry_after_seconds', v_retry_seconds,
      'message', format('IN-TPM limit reached (%s / %s input tokens this minute). Gemini reasoning will be available after the minute reset in %ss.', v_input_tpm, v_in_tpm_limit, v_retry_seconds)
    );
  END IF;

  IF v_output_tpm >= v_out_tpm_limit THEN
    v_retry_seconds := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_next_minute - v_now)))::INTEGER);
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 429,
      'code', 'QUOTA_EXCEEDED',
      'limit_type', 'out_tpm',
      'scope', CASE WHEN v_organization_type = 'Enterprise' THEN 'organization_pool' ELSE 'personal' END,
      'used', v_output_tpm,
      'limit', v_out_tpm_limit,
      'reset_at', v_next_minute,
      'retry_after_seconds', v_retry_seconds,
      'message', format('OUT-TPM limit reached (%s / %s output tokens this minute). Gemini reasoning will be available after the minute reset in %ss.', v_output_tpm, v_out_tpm_limit, v_retry_seconds)
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'http_status', 200,
    'org_id', v_org_id,
    'organization_type', v_organization_type,
    'scope', CASE WHEN v_organization_type = 'Enterprise' THEN 'organization_pool' ELSE 'personal' END,
    'rpm_used', v_rpm,
    'rpm_limit', v_rpm_limit,
    'rpd_used', v_rpd,
    'rpd_limit', v_rpd_limit,
    'in_tpm_used', v_input_tpm,
    'in_tpm_limit', v_in_tpm_limit,
    'out_tpm_used', v_output_tpm,
    'out_tpm_limit', v_out_tpm_limit,
    'ai_credits_used', v_credits_used,
    'ai_credit_pool', v_credit_pool
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_gemini_quota_access(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_gemini_quota_access(UUID, UUID) TO service_role;

-- ------------------------------------------------------------------------------
-- 6. UPGRADE verify_revos_authorization() WITH ORG SUBSCRIPTION, ENGINE
--    ENTITLEMENT & ENTERPRISE SEAT LICENSE VERIFICATION
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.verify_revos_authorization(UUID, TEXT);

CREATE OR REPLACE FUNCTION public.verify_revos_authorization(
  p_user_id UUID,
  p_feature_key TEXT,
  p_organization_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_pt_today DATE := (v_now AT TIME ZONE 'America/Los_Angeles')::date;
  v_clean_feature TEXT := LOWER(TRIM(COALESCE(p_feature_key, '')));
  v_permission_key TEXT := CASE
    WHEN v_clean_feature LIKE 'feature.%' THEN v_clean_feature
    ELSE 'feature.' || v_clean_feature
  END;
  v_is_engine_feature BOOLEAN := v_clean_feature IN (
    'gtmos',
    'lead_qualification',
    'pipeline_assessment',
    'revenue_intelligence'
  );

  v_profile_role TEXT;
  v_revos RECORD;
  v_org_id UUID;
  v_org_status TEXT;
  v_org_type TEXT;
  v_membership_id UUID;
  v_membership_status TEXT;
  v_unit_id UUID;
  v_sub RECORD;
  v_engine_enabled BOOLEAN;
  v_has_active_license BOOLEAN := true;
  v_entitlement_enabled BOOLEAN;
  v_has_role_perm BOOLEAN := false;
  v_org_role_keys TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'authorized', false,
      'http_status', 401,
      'code', 'UNAUTHORIZED',
      'message', 'Valid authenticated user is required.'
    );
  END IF;

  SELECT role::text INTO v_profile_role
  FROM public.profiles
  WHERE id = p_user_id;

  SELECT * INTO v_revos
  FROM public.revos_profiles
  WHERE id = p_user_id;

  -- 1. Account Status Verification
  IF FOUND THEN
    IF v_revos.terminated_at IS NOT NULL OR v_revos.account_status = 'terminated' THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ACCOUNT_TERMINATED',
        'message', 'This account has been terminated and can no longer access RevOS.'
      );
    END IF;

    IF v_revos.account_status = 'suspended' THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ACCOUNT_SUSPENDED',
        'message', 'This account is suspended. Contact a RevOS administrator to restore access.'
      );
    END IF;

    IF v_revos.is_active = false THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'LICENSE_INACTIVE',
        'limit_type', 'license',
        'message', 'RevOS License Active is disabled for this account.'
      );
    END IF;

    IF v_revos.account_status = 'expired' OR (v_revos.expiration_date IS NOT NULL AND v_pt_today > v_revos.expiration_date) THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'LICENSE_EXPIRED',
        'limit_type', 'expiration_date',
        'expiration_date', v_revos.expiration_date,
        'message', format('Your RevOS account expired on %s.', COALESCE(v_revos.expiration_date::text, 'N/A'))
      );
    END IF;
  END IF;

  -- 2. Resolve Organization & Membership Context
  v_org_id := p_organization_id;
  IF v_org_id IS NULL THEN
    v_org_id := v_revos.org_id;
  END IF;
  IF v_org_id IS NULL THEN
    SELECT om.organization_id INTO v_org_id
    FROM public.organization_memberships om
    WHERE om.user_id = p_user_id AND om.status = 'active'
    ORDER BY om.created_at ASC
    LIMIT 1;
  END IF;

  IF v_org_id IS NOT NULL THEN
    SELECT o.status, o.org_type
    INTO v_org_status, v_org_type
    FROM public.organizations o
    WHERE o.id = v_org_id;

    IF NOT FOUND THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ORGANIZATION_ACCESS_DENIED',
        'message', 'Target organization does not exist.'
      );
    END IF;

    SELECT om.id, om.status, om.organizational_unit_id
    INTO v_membership_id, v_membership_status, v_unit_id
    FROM public.organization_memberships om
    WHERE om.organization_id = v_org_id AND om.user_id = p_user_id
    LIMIT 1;

    IF p_organization_id IS NOT NULL AND v_membership_id IS NULL THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ORGANIZATION_ACCESS_DENIED',
        'message', 'You do not belong to the requested organization.'
      );
    END IF;

    IF v_org_status IN ('suspended', 'expired', 'closed', 'terminated') THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ORG_MEMBERSHIP_INACTIVE',
        'message', 'Your organization workspace is currently suspended, expired, or inactive.'
      );
    END IF;

    IF v_org_status = 'pending_setup' AND v_is_engine_feature THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ORGANIZATION_PENDING_SETUP',
        'message', 'Organization setup must be completed before running business engines.'
      );
    END IF;

    IF v_membership_status IS NOT NULL AND v_membership_status NOT IN ('active', 'invited') THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ORG_MEMBERSHIP_INACTIVE',
        'message', 'Your organization membership is suspended, deactivated, or removed.'
      );
    END IF;

    IF v_is_engine_feature AND v_membership_status = 'invited' THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ORG_MEMBERSHIP_INACTIVE',
        'message', 'Please activate your organization membership before accessing engines.'
      );
    END IF;

    IF v_membership_id IS NOT NULL THEN
      SELECT COALESCE(ARRAY_AGG(r.role_key), ARRAY[]::TEXT[])
      INTO v_org_role_keys
      FROM public.membership_role_assignments mra
      JOIN public.organization_roles r ON r.id = mra.role_id
      WHERE mra.membership_id = v_membership_id;
    END IF;

    -- 2b. Subscription, Engine Entitlement & Enterprise Seat License Check
    IF v_is_engine_feature THEN
      SELECT * INTO v_sub
      FROM public.organization_subscriptions os
      WHERE os.organization_id = v_org_id
      LIMIT 1;

      IF FOUND THEN
        IF v_sub.status IN ('suspended', 'expired', 'canceled')
           OR (v_sub.expires_at IS NOT NULL AND v_sub.expires_at < v_now) THEN
          RETURN jsonb_build_object(
            'authorized', false,
            'http_status', 403,
            'code', 'SUBSCRIPTION_INACTIVE',
            'message', 'Your organization subscription is suspended or expired.'
          );
        END IF;
      END IF;

      SELECT oee.is_enabled INTO v_engine_enabled
      FROM public.organization_engine_entitlements oee
      WHERE oee.organization_id = v_org_id
        AND oee.engine_key = v_clean_feature
      LIMIT 1;

      IF v_engine_enabled IS NOT NULL AND v_engine_enabled = false THEN
        RETURN jsonb_build_object(
          'authorized', false,
          'http_status', 403,
          'code', 'ENGINE_ENTITLEMENT_DENIED',
          'feature', v_clean_feature,
          'message', format('The "%s" engine is not enabled for this organization subscription.', v_clean_feature)
        );
      END IF;

      IF COALESCE(v_org_type, 'Personal') = 'Enterprise' AND v_membership_id IS NOT NULL THEN
        SELECT EXISTS (
          SELECT 1 FROM public.membership_license_allocations mla
          WHERE mla.organization_id = v_org_id
            AND mla.membership_id = v_membership_id
            AND mla.status = 'active'
        ) INTO v_has_active_license;

        IF NOT v_has_active_license THEN
          RETURN jsonb_build_object(
            'authorized', false,
            'http_status', 403,
            'code', 'LICENSE_REQUIRED',
            'feature', v_clean_feature,
            'message', 'An active seat license allocation is required to access this engine in your Enterprise organization.'
          );
        END IF;
      END IF;
    END IF;
  END IF;

  -- 3. Assigned Platform Role Verification
  v_profile_role := LOWER(COALESCE(v_revos.role, v_profile_role, 'free_user'));
  IF v_profile_role = 'guest' THEN
    RETURN jsonb_build_object(
      'authorized', false,
      'http_status', 403,
      'code', 'ROLE_UNAUTHORIZED',
      'role', v_profile_role,
      'message', 'Authenticated commercial role is required to access RevOS capabilities.'
    );
  END IF;

  -- 4. Per-User Feature Entitlement Verification (explicit user override takes precedence)
  IF v_clean_feature <> '' THEN
    SELECT ue.is_enabled INTO v_entitlement_enabled
    FROM public.user_entitlements ue
    WHERE ue.user_id = p_user_id
      AND ue.feature_key IN (v_clean_feature, v_permission_key)
    LIMIT 1;

    IF v_entitlement_enabled IS NOT NULL THEN
      IF v_entitlement_enabled = false THEN
        RETURN jsonb_build_object(
          'authorized', false,
          'http_status', 403,
          'code', 'FEATURE_ENTITLEMENT_DENIED',
          'feature', v_clean_feature,
          'role', v_profile_role,
          'message', format('Access to "%s" is disabled in your account entitlements.', v_clean_feature)
        );
      END IF;
    ELSE
      SELECT EXISTS (
        SELECT 1 FROM public.role_permissions rp
        WHERE rp.role = v_profile_role
          AND rp.permission_key IN (v_permission_key, v_clean_feature)
      ) INTO v_has_role_perm;

      IF NOT v_has_role_perm THEN
        RETURN jsonb_build_object(
          'authorized', false,
          'http_status', 403,
          'code', 'FEATURE_ENTITLEMENT_DENIED',
          'feature', v_clean_feature,
          'role', v_profile_role,
          'message', format('Your assigned role ("%s") does not include entitlement for "%s".', v_profile_role, v_clean_feature)
        );
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'authorized', true,
    'http_status', 200,
    'user_id', p_user_id,
    'role', v_profile_role,
    'org_id', v_org_id,
    'membership_id', v_membership_id,
    'organizational_unit_id', v_unit_id,
    'organization_type', COALESCE(v_org_type, v_revos.organization_type, 'Personal'),
    'org_roles', COALESCE(v_org_role_keys, ARRAY[]::TEXT[]),
    'license_allocated', v_has_active_license,
    'account_status', COALESCE(v_revos.account_status, 'active'),
    'feature', v_clean_feature
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_revos_authorization(UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_revos_authorization(UUID, TEXT, UUID) TO service_role;
