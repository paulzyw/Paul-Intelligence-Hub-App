-- ==============================================================================
-- Migration: 20261130_pipeline_dashboard_kpi_metrics.sql
-- Purpose: Persist Pipeline Assessment Dashboard executive KPI metrics per user
--          and scope, including average active deal size (`average_active_deal_size`).
-- Standards:
--   - Post-May 2026 Supabase Data API explicit GRANTs
--   - RevOS Strict Per-User Data Isolation Protocol (no anon access, no role bypass)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.pipeline_dashboard_kpi_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  scope_key TEXT NOT NULL DEFAULT 'full_portfolio',
  active_pipeline_value NUMERIC NOT NULL DEFAULT 0,
  active_deal_count INTEGER NOT NULL DEFAULT 0,
  average_active_deal_size NUMERIC NOT NULL DEFAULT 0,
  risk_adjusted_forecast NUMERIC NOT NULL DEFAULT 0,
  avg_risk_adjusted_winability NUMERIC DEFAULT 0,
  closed_won_revenue NUMERIC NOT NULL DEFAULT 0,
  closed_won_count INTEGER NOT NULL DEFAULT 0,
  closed_total_count INTEGER NOT NULL DEFAULT 0,
  applied_filters JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_pipeline_dashboard_kpi_metrics_owner_scope UNIQUE (created_by, scope_key)
);

CREATE INDEX IF NOT EXISTS idx_pipe_dash_kpi_created_by
  ON public.pipeline_dashboard_kpi_metrics(created_by);

CREATE INDEX IF NOT EXISTS idx_pipe_dash_kpi_scope_key
  ON public.pipeline_dashboard_kpi_metrics(created_by, scope_key);

-- Revoke anonymous access & grant explicit privileges per RevOS strict isolation standard
REVOKE ALL ON TABLE public.pipeline_dashboard_kpi_metrics FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pipeline_dashboard_kpi_metrics TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pipeline_dashboard_kpi_metrics TO service_role;

ALTER TABLE public.pipeline_dashboard_kpi_metrics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Strict owner access on pipeline_dashboard_kpi_metrics"
  ON public.pipeline_dashboard_kpi_metrics;
CREATE POLICY "Strict owner access on pipeline_dashboard_kpi_metrics"
  ON public.pipeline_dashboard_kpi_metrics
  FOR ALL TO authenticated
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "Service role full access on pipeline_dashboard_kpi_metrics"
  ON public.pipeline_dashboard_kpi_metrics;
CREATE POLICY "Service role full access on pipeline_dashboard_kpi_metrics"
  ON public.pipeline_dashboard_kpi_metrics
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);
