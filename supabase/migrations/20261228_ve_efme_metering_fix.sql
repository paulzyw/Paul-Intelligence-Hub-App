-- ============================================================================
-- Migration: Value Engineering EFME Gemini Usage Metering Fix
-- Purpose: Allow 'value_engineering' and 'value-engineering' engines inside
--          public.gemini_usage_logs so VE quota & telemetry RPC calls succeed.
-- ============================================================================

DO $$
DECLARE
  v_constraint_name text;
BEGIN
  FOR v_constraint_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.gemini_usage_logs'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%engine%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.gemini_usage_logs DROP CONSTRAINT IF EXISTS %I',
      v_constraint_name
    );
  END LOOP;
END $$;

ALTER TABLE public.gemini_usage_logs
  ADD CONSTRAINT gemini_usage_logs_engine_check
  CHECK (
    engine IN (
      'gtmos-api',
      'lead-qualification',
      'pipeline-assessment',
      'revenue-intelligence',
      'value-engineering',
      'value_engineering'
    )
  );
