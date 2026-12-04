-- ==============================================================================
-- Migration: 20261205_gemini_usage_metering.sql
-- Module: RevOS Gemini Operational Usage Metering (Phase 1: Counting & Rollups)
-- Purpose:
--   1. Creates append-only consumption ledger (public.gemini_usage_logs) and
--      O(1) windowed bucket counters (public.gemini_usage_buckets) across the 4
--      authenticated RevOS engines (gtmos-api, lead-qualification,
--      pipeline-assessment, revenue-intelligence).
--   2. Aligns daily request (RPD) window boundaries with Google AI Studio's
--      midnight reset in America/Los_Angeles (PT).
--   3. Prepares schema & atomic RPC (record_gemini_usage) so Phase 2 usage
--      limitation enforcement can plug in cleanly without schema rework.
--   4. Enforces strict per-user multi-tenant isolation (AGENTS.md):
--        - REVOKE ALL FROM anon
--        - Users can only SELECT their own usage rows (user_id = auth.uid())
--        - Only service_role (Edge Functions) may write consumption records.
-- ==============================================================================

-- 1. Table: public.gemini_usage_logs (Immutable per-SDK-call audit ledger)
CREATE TABLE IF NOT EXISTS public.gemini_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trace_id TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  engine TEXT NOT NULL CHECK (
    engine IN (
      'gtmos-api',
      'lead-qualification',
      'pipeline-assessment',
      'revenue-intelligence'
    )
  ),
  action TEXT NOT NULL DEFAULT 'unknown',
  model TEXT NOT NULL DEFAULT 'gemini-3.1-flash-lite',
  request_status TEXT NOT NULL DEFAULT 'success' CHECK (
    request_status IN (
      'success',
      'rate_limited_429',
      'timeout',
      'upstream_error',
      'blocked_by_quota'
    )
  ),
  counts_toward_quota BOOLEAN NOT NULL DEFAULT true,
  http_status INTEGER,
  input_tokens INTEGER NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  candidates_tokens INTEGER NOT NULL DEFAULT 0 CHECK (candidates_tokens >= 0),
  thoughts_tokens INTEGER NOT NULL DEFAULT 0 CHECK (thoughts_tokens >= 0),
  output_tokens INTEGER NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  cached_tokens INTEGER NOT NULL DEFAULT 0 CHECK (cached_tokens >= 0),
  total_tokens INTEGER NOT NULL DEFAULT 0 CHECK (total_tokens >= 0),
  is_estimated BOOLEAN NOT NULL DEFAULT false,
  latency_ms INTEGER CHECK (latency_ms IS NULL OR latency_ms >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gemini_usage_logs_user_created
  ON public.gemini_usage_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gemini_usage_logs_user_engine
  ON public.gemini_usage_logs (user_id, engine, created_at DESC);

-- 2. Table: public.gemini_usage_buckets (Fast O(1) minute & PT-day rollups)
CREATE TABLE IF NOT EXISTS public.gemini_usage_buckets (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  window_type TEXT NOT NULL CHECK (window_type IN ('minute', 'day')),
  window_start TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  input_tokens BIGINT NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens BIGINT NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  total_tokens BIGINT NOT NULL DEFAULT 0 CHECK (total_tokens >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, window_type, window_start)
);

CREATE INDEX IF NOT EXISTS idx_gemini_usage_buckets_lookup
  ON public.gemini_usage_buckets (user_id, window_type, window_start DESC);

-- 3. Strict Per-User Isolation & Data API Grants
REVOKE ALL ON TABLE public.gemini_usage_logs FROM anon;
REVOKE ALL ON TABLE public.gemini_usage_buckets FROM anon;

GRANT SELECT ON TABLE public.gemini_usage_logs TO authenticated;
GRANT SELECT ON TABLE public.gemini_usage_buckets TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.gemini_usage_logs TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.gemini_usage_buckets TO service_role;

ALTER TABLE public.gemini_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gemini_usage_buckets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own gemini usage logs" ON public.gemini_usage_logs;
CREATE POLICY "Users can view own gemini usage logs"
  ON public.gemini_usage_logs
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can view own gemini usage buckets" ON public.gemini_usage_buckets;
CREATE POLICY "Users can view own gemini usage buckets"
  ON public.gemini_usage_buckets
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- 4. Atomic Server-Side Recording RPC (service_role only)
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
  p_latency_ms INTEGER DEFAULT NULL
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
BEGIN
  IF p_user_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.gemini_usage_logs (
    trace_id,
    user_id,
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
      window_type,
      window_start,
      request_count,
      input_tokens,
      output_tokens,
      total_tokens,
      updated_at
    )
    VALUES
      (p_user_id, 'minute', v_minute_start, 1, v_in, v_out, v_total, v_now),
      (p_user_id, 'day', v_day_start, 1, v_in, v_out, v_total, v_now)
    ON CONFLICT (user_id, window_type, window_start)
    DO UPDATE SET
      request_count = public.gemini_usage_buckets.request_count + 1,
      input_tokens = public.gemini_usage_buckets.input_tokens + EXCLUDED.input_tokens,
      output_tokens = public.gemini_usage_buckets.output_tokens + EXCLUDED.output_tokens,
      total_tokens = public.gemini_usage_buckets.total_tokens + EXCLUDED.total_tokens,
      updated_at = v_now;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.record_gemini_usage(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, BOOLEAN, INTEGER
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.record_gemini_usage(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, BOOLEAN, INTEGER
) TO service_role;

-- 5. Strict Authenticated Read Summary RPC (auth.uid()-scoped)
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
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('authenticated', false);
  END IF;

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
    'peak_output_tpm_today', COALESCE(v_peak_out_tpm, 0)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_gemini_usage_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_gemini_usage_summary() TO authenticated, service_role;
