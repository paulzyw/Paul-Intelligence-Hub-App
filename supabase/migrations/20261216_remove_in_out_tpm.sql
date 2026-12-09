-- ==============================================================================
-- Migration: 20261216_remove_in_out_tpm.sql
-- Module: Remove IN-TPM and OUT-TPM Database Fields & Quota Checks
-- Purpose:
--   1. Updates prevent_client_privilege_escalation(), handle_new_user(),
--      check_gemini_quota_access(), and get_my_gemini_usage_summary() so they no
--      longer reference IN-TPM / OUT-TPM limit columns.
--   2. Drops in_tpm_limit & out_tpm_limit from public.revos_profiles,
--      org_in_tpm_limit & org_out_tpm_limit from public.organization_subscriptions,
--      and default_personal_in_tpm_limit & default_personal_out_tpm_limit from
--      public.platform_entitlement_settings.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. UPDATE prevent_client_privilege_escalation() WITHOUT in_tpm_limit / out_tpm_limit
-- ------------------------------------------------------------------------------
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

-- ------------------------------------------------------------------------------
-- 2. UPDATE handle_new_user() WITHOUT in_tpm_limit / out_tpm_limit
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_full_name TEXT := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), '');
  v_org_id UUID;
BEGIN
  -- Always assign free_user on database signup trigger; backend Edge Function / admin promotes privileged accounts
  INSERT INTO public.profiles (id, email, role, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    'free_user'::public.user_role,
    v_full_name
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.organizations (name, org_type, status, owner_user_id)
  VALUES (
    COALESCE(v_full_name, split_part(COALESCE(NEW.email, 'Personal'), '@', 1)) || ' Workspace',
    'Personal',
    'active',
    NEW.id
  )
  RETURNING id INTO v_org_id;

  INSERT INTO public.organization_memberships (organization_id, user_id, membership_role, status)
  VALUES (v_org_id, NEW.id, 'owner', 'active')
  ON CONFLICT (organization_id, user_id) DO NOTHING;

  INSERT INTO public.revos_profiles (
    id,
    org_id,
    role,
    is_active,
    account_status,
    api_usage_quota,
    rpm_limit,
    rpd_limit,
    organization_type
  )
  VALUES (
    NEW.id,
    v_org_id,
    'free_user',
    true,
    'active',
    100,
    15,
    1500,
    'Personal'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------------------------
-- 3. UPDATE check_gemini_quota_access() WITHOUT IN-TPM / OUT-TPM
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.check_gemini_quota_access(UUID, UUID);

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
  v_pt_month TEXT := to_char((v_now AT TIME ZONE 'America/Los_Angeles'), 'YYYY-MM');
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
  v_profile_credit_limit NUMERIC := 100;

  v_org_id UUID := NULL;
  v_org RECORD;
  v_mem RECORD;
  v_sub RECORD;
  v_has_active_license BOOLEAN := true;
  v_credit_pool NUMERIC := 0;
  v_credits_used NUMERIC := 0;

  v_rpm INTEGER := 0;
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
    GREATEST(0, COALESCE(rp.ai_credit_monthly_limit, 100))
  INTO
    v_found,
    v_is_active,
    v_account_status,
    v_expiration_date,
    v_profile_org_id,
    v_organization_type,
    v_rpm_limit,
    v_rpd_limit,
    v_profile_credit_limit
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
          v_credit_pool := COALESCE(v_sub.org_ai_credit_pool, 0);
          v_credits_used := CASE
            WHEN v_sub.ai_credit_reset_month IS NOT NULL AND v_sub.ai_credit_reset_month <> v_pt_month THEN 0
            ELSE COALESCE(v_sub.org_ai_credits_used, 0)
          END;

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
    SELECT COALESCE(request_count, 0)
    INTO v_rpm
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
    SELECT COALESCE(request_count, 0)
    INTO v_rpm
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
    'ai_credits_used', v_credits_used,
    'ai_credit_pool', COALESCE(NULLIF(v_credit_pool, 0), v_profile_credit_limit)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_gemini_quota_access(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_gemini_quota_access(UUID, UUID) TO service_role;

-- ------------------------------------------------------------------------------
-- 4. UPDATE get_my_gemini_usage_summary() WITHOUT IN-TPM / OUT-TPM
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_gemini_usage_summary()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_now TIMESTAMPTZ := NOW();
  v_pt_today DATE := (v_now AT TIME ZONE 'America/Los_Angeles')::date;
  v_minute_start TIMESTAMPTZ := date_trunc('minute', v_now);
  v_day_start TIMESTAMPTZ := (date_trunc('day', v_now AT TIME ZONE 'America/Los_Angeles') AT TIME ZONE 'America/Los_Angeles');
  v_next_reset TIMESTAMPTZ := (((date_trunc('day', v_now AT TIME ZONE 'America/Los_Angeles') + INTERVAL '1 day')::timestamp) AT TIME ZONE 'America/Los_Angeles');
  v_rpm INTEGER := 0;
  v_rpd INTEGER := 0;
  v_daily_input BIGINT := 0;
  v_daily_output BIGINT := 0;
  v_peak_rpm INTEGER := 0;
  v_is_active BOOLEAN := true;
  v_expiration_date DATE := NULL;
  v_organization_type TEXT := 'Personal';
  v_rpm_limit INTEGER := 15;
  v_rpd_limit INTEGER := 1500;
  v_ai_credit_monthly_limit NUMERIC := 100;
  v_account_active BOOLEAN := true;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('authenticated', false);
  END IF;

  SELECT
    COALESCE(is_active, true),
    expiration_date,
    COALESCE(organization_type, 'Personal'),
    GREATEST(0, COALESCE(rpm_limit, 15)),
    GREATEST(0, COALESCE(rpd_limit, 1500)),
    GREATEST(0, COALESCE(ai_credit_monthly_limit, 100))
  INTO
    v_is_active,
    v_expiration_date,
    v_organization_type,
    v_rpm_limit,
    v_rpd_limit,
    v_ai_credit_monthly_limit
  FROM public.revos_profiles
  WHERE id = v_user_id;

  v_account_active := COALESCE(v_is_active, true) AND (v_expiration_date IS NULL OR v_pt_today <= v_expiration_date);

  SELECT COALESCE(request_count, 0)
  INTO v_rpm
  FROM public.gemini_usage_buckets
  WHERE user_id = v_user_id
    AND window_type = 'minute'
    AND window_start = v_minute_start;

  SELECT
    COALESCE(request_count, 0),
    COALESCE(input_tokens, 0),
    COALESCE(output_tokens, 0)
  INTO v_rpd, v_daily_input, v_daily_output
  FROM public.gemini_usage_buckets
  WHERE user_id = v_user_id
    AND window_type = 'day'
    AND window_start = v_day_start;

  SELECT COALESCE(MAX(request_count), 0)
  INTO v_peak_rpm
  FROM public.gemini_usage_buckets
  WHERE user_id = v_user_id
    AND window_type = 'minute'
    AND window_start >= v_day_start;

  RETURN jsonb_build_object(
    'authenticated', true,
    'user_id', v_user_id,
    'current_minute_start', v_minute_start,
    'pt_day_start', v_day_start,
    'next_pt_reset_at', v_next_reset,
    'rpm', COALESCE(v_rpm, 0),
    'rpd', COALESCE(v_rpd, 0),
    'daily_input_tokens', COALESCE(v_daily_input, 0),
    'daily_output_tokens', COALESCE(v_daily_output, 0),
    'peak_rpm_today', COALESCE(v_peak_rpm, 0),
    'rpm_limit', COALESCE(v_rpm_limit, 15),
    'rpd_limit', COALESCE(v_rpd_limit, 1500),
    'ai_credit_monthly_limit', COALESCE(v_ai_credit_monthly_limit, 100),
    'organization_type', COALESCE(v_organization_type, 'Personal'),
    'expiration_date', v_expiration_date,
    'is_active', COALESCE(v_is_active, true),
    'account_active', v_account_active
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_gemini_usage_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_gemini_usage_summary() TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 5. DROP IN-TPM & OUT-TPM COLUMNS FROM DATABASE TABLES
-- ------------------------------------------------------------------------------
ALTER TABLE public.revos_profiles
  DROP COLUMN IF EXISTS in_tpm_limit,
  DROP COLUMN IF EXISTS out_tpm_limit;

ALTER TABLE public.organization_subscriptions
  DROP COLUMN IF EXISTS org_in_tpm_limit,
  DROP COLUMN IF EXISTS org_out_tpm_limit;

ALTER TABLE public.platform_entitlement_settings
  DROP COLUMN IF EXISTS default_personal_in_tpm_limit,
  DROP COLUMN IF EXISTS default_personal_out_tpm_limit;
