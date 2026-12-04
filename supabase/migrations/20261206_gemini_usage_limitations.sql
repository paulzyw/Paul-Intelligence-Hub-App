-- ==============================================================================
-- Migration: 20261206_gemini_usage_limitations.sql
-- Module: RevOS Per-Account Gemini Usage Limitations & License Governance
-- Purpose:
--   1. Ensures public.revos_profiles carries per-account limitation columns:
--        rpm_limit, rpd_limit, in_tpm_limit, out_tpm_limit,
--        organization_type ('Personal' | 'Enterprise'), expiration_date (DATE).
--   2. Enforces strict authenticated per-user read access & super_admin governance
--      on public.revos_profiles (users cannot self-edit their own quotas).
--   3. Provides atomic server-side RPC check_gemini_quota_access(p_user_id) for
--      the 4 authenticated RevOS Edge Functions:
--        - Active status requires BOTH is_active = true AND within expiration_date.
--        - Usage must be strictly within RPM, RPD, IN-TPM, and OUT-TPM limits;
--          otherwise Gemini reasoning is blocked until minute / daily PT reset.
--   4. Extends get_my_gemini_usage_summary() with the account's limits & status.
-- ==============================================================================

-- 0. Ensure profiles has optional full_name column used by RevOS Console
DO $$
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL THEN
    ALTER TABLE public.profiles
      ADD COLUMN IF NOT EXISTS full_name TEXT;
  END IF;
END $$;

-- 1. Create or upgrade public.revos_profiles with per-account limitation fields
CREATE TABLE IF NOT EXISTS public.revos_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id UUID,
  role TEXT NOT NULL DEFAULT 'free_user',
  is_active BOOLEAN NOT NULL DEFAULT true,
  api_usage_quota INTEGER NOT NULL DEFAULT 100,
  rpm_limit INTEGER NOT NULL DEFAULT 15 CHECK (rpm_limit >= 0),
  rpd_limit INTEGER NOT NULL DEFAULT 1500 CHECK (rpd_limit >= 0),
  in_tpm_limit INTEGER NOT NULL DEFAULT 250000 CHECK (in_tpm_limit >= 0),
  out_tpm_limit INTEGER NOT NULL DEFAULT 50000 CHECK (out_tpm_limit >= 0),
  organization_type TEXT NOT NULL DEFAULT 'Personal' CHECK (organization_type IN ('Personal', 'Enterprise')),
  expiration_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS rpm_limit INTEGER NOT NULL DEFAULT 15;
ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS rpd_limit INTEGER NOT NULL DEFAULT 1500;
ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS in_tpm_limit INTEGER NOT NULL DEFAULT 250000;
ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS out_tpm_limit INTEGER NOT NULL DEFAULT 50000;
ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS organization_type TEXT NOT NULL DEFAULT 'Personal';
ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS expiration_date DATE;
ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'revos_profiles_organization_type_check'
  ) THEN
    ALTER TABLE public.revos_profiles
      ADD CONSTRAINT revos_profiles_organization_type_check
      CHECK (organization_type IN ('Personal', 'Enterprise'));
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- Backfill revos_profiles for any existing auth/profile users missing a row
DO $$
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL THEN
    INSERT INTO public.revos_profiles (
      id,
      role,
      is_active,
      api_usage_quota,
      rpm_limit,
      rpd_limit,
      in_tpm_limit,
      out_tpm_limit,
      organization_type,
      created_at
    )
    SELECT
      p.id,
      p.role::text,
      true,
      CASE WHEN p.role::text = 'super_admin' THEN 5000 ELSE 100 END,
      15,
      1500,
      250000,
      50000,
      'Personal',
      COALESCE(p.created_at, NOW())
    FROM public.profiles p
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;

-- 2. Strict Per-User & Super Admin Governance RLS on public.revos_profiles
REVOKE ALL ON TABLE public.revos_profiles FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.revos_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.revos_profiles TO service_role;

ALTER TABLE public.revos_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on revos_profiles" ON public.revos_profiles;
CREATE POLICY "Service role full access on revos_profiles"
  ON public.revos_profiles
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Users can view own revos_profile" ON public.revos_profiles;
CREATE POLICY "Users can view own revos_profile"
  ON public.revos_profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid());

DROP POLICY IF EXISTS "Users can insert own initial revos_profile" ON public.revos_profiles;
CREATE POLICY "Users can insert own initial revos_profile"
  ON public.revos_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "Super admins can manage all revos_profiles" ON public.revos_profiles;
CREATE POLICY "Super admins can manage all revos_profiles"
  ON public.revos_profiles
  FOR ALL
  TO authenticated
  USING (public.is_super_admin() = true)
  WITH CHECK (public.is_super_admin() = true);

-- Keep signup trigger provisioning synchronized with revos_profiles
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_role TEXT := COALESCE(NEW.raw_user_meta_data->>'role', 'free_user');
  v_full_name TEXT := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), '');
BEGIN
  INSERT INTO public.profiles (id, email, role, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    v_role::public.user_role,
    v_full_name
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.revos_profiles (
    id,
    role,
    is_active,
    api_usage_quota,
    rpm_limit,
    rpd_limit,
    in_tpm_limit,
    out_tpm_limit,
    organization_type
  )
  VALUES (
    NEW.id,
    v_role,
    true,
    CASE WHEN v_role = 'super_admin' THEN 5000 ELSE 100 END,
    15,
    1500,
    250000,
    50000,
    'Personal'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 3. Server-Side Quota & License Enforcement RPC (service_role only)
CREATE OR REPLACE FUNCTION public.check_gemini_quota_access(
  p_user_id UUID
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
  v_expiration_date DATE := NULL;
  v_organization_type TEXT := 'Personal';
  v_rpm_limit INTEGER := 15;
  v_rpd_limit INTEGER := 1500;
  v_in_tpm_limit INTEGER := 250000;
  v_out_tpm_limit INTEGER := 50000;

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
    rp.expiration_date,
    COALESCE(rp.organization_type, 'Personal'),
    GREATEST(0, COALESCE(rp.rpm_limit, 15)),
    GREATEST(0, COALESCE(rp.rpd_limit, 1500)),
    GREATEST(0, COALESCE(rp.in_tpm_limit, 250000)),
    GREATEST(0, COALESCE(rp.out_tpm_limit, 50000))
  INTO
    v_found,
    v_is_active,
    v_expiration_date,
    v_organization_type,
    v_rpm_limit,
    v_rpd_limit,
    v_in_tpm_limit,
    v_out_tpm_limit
  FROM public.revos_profiles rp
  WHERE rp.id = p_user_id;

  -- Check Condition 1: RevOS License Active checkbox
  IF v_found AND NOT v_is_active THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 403,
      'code', 'LICENSE_INACTIVE',
      'limit_type', 'license',
      'message', 'RevOS Gemini reasoning is disabled because RevOS License Active is unchecked for this account.'
    );
  END IF;

  -- Check Condition 2: Within Expiration Date
  IF v_found AND v_expiration_date IS NOT NULL AND v_pt_today > v_expiration_date THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 403,
      'code', 'LICENSE_EXPIRED',
      'limit_type', 'expiration_date',
      'expiration_date', v_expiration_date,
      'message', format('Your RevOS license expired on %s. Renew your Expiration Date in RevOS Console to restore Gemini reasoning.', v_expiration_date::text)
    );
  END IF;

  SELECT
    COALESCE(request_count, 0),
    COALESCE(input_tokens, 0),
    COALESCE(output_tokens, 0)
  INTO v_rpm, v_input_tpm, v_output_tpm
  FROM public.gemini_usage_buckets
  WHERE user_id = p_user_id
    AND window_type = 'minute'
    AND window_start = v_minute_start;

  SELECT
    COALESCE(request_count, 0)
  INTO v_rpd
  FROM public.gemini_usage_buckets
  WHERE user_id = p_user_id
    AND window_type = 'day'
    AND window_start = v_day_start;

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
    'rpm', v_rpm,
    'rpd', v_rpd,
    'input_tpm', v_input_tpm,
    'output_tpm', v_output_tpm,
    'limits', jsonb_build_object(
      'rpm_limit', v_rpm_limit,
      'rpd_limit', v_rpd_limit,
      'in_tpm_limit', v_in_tpm_limit,
      'out_tpm_limit', v_out_tpm_limit
    ),
    'license', jsonb_build_object(
      'is_active', v_is_active,
      'expiration_date', v_expiration_date,
      'organization_type', v_organization_type
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_gemini_quota_access(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_gemini_quota_access(UUID) TO service_role;

-- 4. Update Dashboard Summary RPC to include configured limits & account status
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
  v_input_tpm BIGINT := 0;
  v_output_tpm BIGINT := 0;
  v_rpd INTEGER := 0;
  v_daily_input BIGINT := 0;
  v_daily_output BIGINT := 0;
  v_peak_rpm INTEGER := 0;
  v_peak_in_tpm BIGINT := 0;
  v_peak_out_tpm BIGINT := 0;
  v_is_active BOOLEAN := true;
  v_expiration_date DATE := NULL;
  v_organization_type TEXT := 'Personal';
  v_rpm_limit INTEGER := 15;
  v_rpd_limit INTEGER := 1500;
  v_in_tpm_limit INTEGER := 250000;
  v_out_tpm_limit INTEGER := 50000;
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
    GREATEST(0, COALESCE(in_tpm_limit, 250000)),
    GREATEST(0, COALESCE(out_tpm_limit, 50000))
  INTO
    v_is_active,
    v_expiration_date,
    v_organization_type,
    v_rpm_limit,
    v_rpd_limit,
    v_in_tpm_limit,
    v_out_tpm_limit
  FROM public.revos_profiles
  WHERE id = v_user_id;

  v_account_active := COALESCE(v_is_active, true) AND (v_expiration_date IS NULL OR v_pt_today <= v_expiration_date);

  SELECT
    COALESCE(request_count, 0),
    COALESCE(input_tokens, 0),
    COALESCE(output_tokens, 0)
  INTO v_rpm, v_input_tpm, v_output_tpm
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

  SELECT
    COALESCE(MAX(request_count), 0),
    COALESCE(MAX(input_tokens), 0),
    COALESCE(MAX(output_tokens), 0)
  INTO v_peak_rpm, v_peak_in_tpm, v_peak_out_tpm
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
    'input_tpm', COALESCE(v_input_tpm, 0),
    'output_tpm', COALESCE(v_output_tpm, 0),
    'rpd', COALESCE(v_rpd, 0),
    'daily_input_tokens', COALESCE(v_daily_input, 0),
    'daily_output_tokens', COALESCE(v_daily_output, 0),
    'peak_rpm_today', COALESCE(v_peak_rpm, 0),
    'peak_input_tpm_today', COALESCE(v_peak_in_tpm, 0),
    'peak_output_tpm_today', COALESCE(v_peak_out_tpm, 0),
    'rpm_limit', COALESCE(v_rpm_limit, 15),
    'rpd_limit', COALESCE(v_rpd_limit, 1500),
    'in_tpm_limit', COALESCE(v_in_tpm_limit, 250000),
    'out_tpm_limit', COALESCE(v_out_tpm_limit, 50000),
    'organization_type', COALESCE(v_organization_type, 'Personal'),
    'expiration_date', v_expiration_date,
    'is_active', COALESCE(v_is_active, true),
    'account_active', v_account_active
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_gemini_usage_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_gemini_usage_summary() TO authenticated, service_role;
