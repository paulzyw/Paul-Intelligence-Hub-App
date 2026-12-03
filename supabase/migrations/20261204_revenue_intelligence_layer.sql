-- ==============================================================================
-- Migration: 20261204_revenue_intelligence_layer.sql
-- Module: RevOS Revenue Intelligence Layer (Phase 5 & Phase 7 v2.1)
-- Purpose:
--   1. Creates dedicated persistent tables for the cross-engine Revenue
--      Intelligence Layer:
--        - public.ri_analysis_runs
--        - public.ri_data_maturity_snapshots
--        - public.ri_insights
--        - public.ri_recommendations
--        - public.ri_actions
--        - public.ri_action_outcomes
--        - public.ri_user_feedback
--   2. Enforces strict per-user multi-tenant data isolation (AGENTS.md):
--        - REVOKE ALL FROM anon on every ri_* table (zero anonymous access)
--        - GRANT SELECT, INSERT, UPDATE, DELETE TO authenticated, service_role
--        - Strict created_by = auth.uid() RLS (no workspace_default, no NULL
--          ownership fallback, zero super_admin or executive cross-user bypass)
--        - ON DELETE CASCADE on child tables so intentional user deletion of a
--          saved analysis run removes all associated snapshots/insights/recs.
--   3. Preserves all existing GTMOS, Lead Qualification, Pipeline Assessment,
--      and pipeline_revenue_intelligence_reports tables completely untouched.
-- ==============================================================================

-- 1. Table: public.ri_analysis_runs
-- Stores user-saved cross-engine Revenue Intelligence analysis runs.
CREATE TABLE IF NOT EXISTS public.ri_analysis_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  analysis_id TEXT NOT NULL UNIQUE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  analysis_title TEXT NOT NULL DEFAULT 'Cross-Engine Revenue Intelligence Run',
  analysis_scope TEXT NOT NULL DEFAULT 'full'
    CHECK (analysis_scope IN ('full', 'selected_domain')),
  selected_domains JSONB NOT NULL DEFAULT '["strategic","qualification","pipeline","outcomes","cross_engine"]'::jsonb,
  time_period TEXT NOT NULL DEFAULT 'Last 90 Days',
  date_from TIMESTAMPTZ,
  date_to TIMESTAMPTZ,
  filters JSONB NOT NULL DEFAULT '{}'::jsonb,
  execution_status TEXT NOT NULL DEFAULT 'completed'
    CHECK (execution_status IN ('completed', 'partially_completed', 'insufficient_data', 'failed')),
  overall_maturity_score NUMERIC NOT NULL DEFAULT 0,
  overall_maturity_level TEXT NOT NULL DEFAULT 'Initial'
    CHECK (overall_maturity_level IN ('Initial', 'Developing', 'Established', 'Mature')),
  analytical_readiness_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  executive_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  kpi_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  domain_summaries JSONB NOT NULL DEFAULT '{}'::jsonb,
  maturity_interpretation JSONB NOT NULL DEFAULT '{}'::jsonb,
  methodology_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  data_limitations JSONB NOT NULL DEFAULT '[]'::jsonb,
  follow_up_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  validation_report JSONB NOT NULL DEFAULT '{}'::jsonb,
  evidence_registry JSONB NOT NULL DEFAULT '[]'::jsonb,
  prompt_architecture_version TEXT NOT NULL DEFAULT 'RI_PA_2.0',
  reasoning_strategy_version TEXT NOT NULL DEFAULT 'RI_RS_2.0',
  master_prompt_version TEXT NOT NULL DEFAULT 'RI_MASTER_2.0',
  schema_version TEXT NOT NULL DEFAULT '2.0',
  model_identifier TEXT NOT NULL DEFAULT 'gemini-3.1-flash-lite',
  is_saved BOOLEAN NOT NULL DEFAULT true,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ri_analysis_runs_owner_saved
  ON public.ri_analysis_runs (created_by, saved_at DESC);
CREATE INDEX IF NOT EXISTS idx_ri_analysis_runs_analysis_id
  ON public.ri_analysis_runs (analysis_id);

-- 2. Table: public.ri_data_maturity_snapshots
-- Persists the 7-dimension Data Maturity evaluation & 5-state Analytical Readiness per run.
CREATE TABLE IF NOT EXISTS public.ri_data_maturity_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  snapshot_id TEXT NOT NULL UNIQUE,
  run_id UUID NOT NULL REFERENCES public.ri_analysis_runs(id) ON DELETE CASCADE,
  analysis_id TEXT NOT NULL REFERENCES public.ri_analysis_runs(analysis_id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  overall_maturity_score NUMERIC NOT NULL DEFAULT 0,
  overall_maturity_level TEXT NOT NULL DEFAULT 'Initial'
    CHECK (overall_maturity_level IN ('Initial', 'Developing', 'Established', 'Mature')),
  dimension_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  domain_maturity JSONB NOT NULL DEFAULT '{}'::jsonb,
  domain_readiness JSONB NOT NULL DEFAULT '{}'::jsonb,
  sample_representativeness JSONB NOT NULL DEFAULT '{}'::jsonb,
  readiness_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  maturity_version TEXT NOT NULL DEFAULT '2.0',
  evaluated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ri_maturity_owner
  ON public.ri_data_maturity_snapshots (created_by, evaluated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ri_maturity_run_id
  ON public.ri_data_maturity_snapshots (run_id);

-- 3. Table: public.ri_insights
-- Persists validated structured insights produced by Gemini under Phase 9 Output Contract v2.0.
CREATE TABLE IF NOT EXISTS public.ri_insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  insight_uid TEXT NOT NULL UNIQUE,
  insight_code TEXT NOT NULL,
  run_id UUID NOT NULL REFERENCES public.ri_analysis_runs(id) ON DELETE CASCADE,
  analysis_id TEXT NOT NULL REFERENCES public.ri_analysis_runs(analysis_id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  domain TEXT NOT NULL
    CHECK (domain IN ('summary', 'strategic', 'qualification', 'pipeline', 'outcomes', 'cross_engine')),
  insight_category TEXT NOT NULL DEFAULT 'cross_engine_finding',
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  why_this_matters TEXT NOT NULL DEFAULT '',
  business_impact TEXT NOT NULL DEFAULT '',
  supporting_findings JSONB NOT NULL DEFAULT '[]'::jsonb,
  possible_explanations JSONB NOT NULL DEFAULT '[]'::jsonb,
  counter_evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  data_limitations JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  affected_records JSONB NOT NULL DEFAULT '[]'::jsonb,
  confidence TEXT NOT NULL DEFAULT 'Moderate'
    CHECK (confidence IN ('High', 'Moderate', 'Low', 'Insufficient Data')),
  support_level TEXT NOT NULL DEFAULT 'mixed'
    CHECK (support_level IN ('strong', 'mixed', 'limited')),
  maturity_context TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ri_insights_owner_domain
  ON public.ri_insights (created_by, domain, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ri_insights_run_id
  ON public.ri_insights (run_id);

-- 4. Table: public.ri_recommendations
-- Persists recommendations linked to saved runs/insights with human decision workflow.
CREATE TABLE IF NOT EXISTS public.ri_recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recommendation_uid TEXT NOT NULL UNIQUE,
  recommendation_code TEXT NOT NULL,
  run_id UUID NOT NULL REFERENCES public.ri_analysis_runs(id) ON DELETE CASCADE,
  analysis_id TEXT NOT NULL REFERENCES public.ri_analysis_runs(analysis_id) ON DELETE CASCADE,
  insight_uid TEXT REFERENCES public.ri_insights(insight_uid) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  title TEXT NOT NULL,
  recommendation_text TEXT NOT NULL,
  original_recommendation_text TEXT NOT NULL,
  modified_text TEXT,
  target_domain TEXT NOT NULL DEFAULT 'Pipeline Assessment'
    CHECK (target_domain IN ('GTMOS', 'Lead Qualification', 'Pipeline Assessment', 'Process / Leadership', 'Cross-Engine')),
  priority TEXT NOT NULL DEFAULT 'Medium'
    CHECK (priority IN ('Critical', 'High', 'Medium', 'Low')),
  rationale TEXT NOT NULL DEFAULT '',
  expected_impact TEXT NOT NULL DEFAULT '',
  evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  decision_status TEXT NOT NULL DEFAULT 'Proposed'
    CHECK (decision_status IN ('Proposed', 'Accepted', 'Modified', 'Rejected')),
  decision_notes TEXT,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ri_recs_owner_status
  ON public.ri_recommendations (created_by, decision_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ri_recs_run_id
  ON public.ri_recommendations (run_id);

-- 5. Table: public.ri_actions
-- Persists operational execution actions created from recommendations (or standalone by user).
CREATE TABLE IF NOT EXISTS public.ri_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action_uid TEXT NOT NULL UNIQUE,
  run_id UUID REFERENCES public.ri_analysis_runs(id) ON DELETE CASCADE,
  analysis_id TEXT REFERENCES public.ri_analysis_runs(analysis_id) ON DELETE CASCADE,
  recommendation_uid TEXT REFERENCES public.ri_recommendations(recommendation_uid) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  target_domain TEXT NOT NULL DEFAULT 'Pipeline Assessment'
    CHECK (target_domain IN ('GTMOS', 'Lead Qualification', 'Pipeline Assessment', 'Process / Leadership', 'Cross-Engine')),
  owner TEXT NOT NULL DEFAULT 'Revenue Leader',
  due_date DATE,
  priority TEXT NOT NULL DEFAULT 'High'
    CHECK (priority IN ('Critical', 'High', 'Medium', 'Low')),
  status TEXT NOT NULL DEFAULT 'Not Started'
    CHECK (status IN ('Not Started', 'In Progress', 'Blocked', 'Completed', 'Cancelled')),
  status_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  completion_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ri_actions_owner_status
  ON public.ri_actions (created_by, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ri_actions_rec_uid
  ON public.ri_actions (recommendation_uid);

-- 6. Table: public.ri_action_outcomes
-- Persists observed outcomes after executing Revenue Intelligence actions (learning loop).
CREATE TABLE IF NOT EXISTS public.ri_action_outcomes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  outcome_uid TEXT NOT NULL UNIQUE,
  action_uid TEXT NOT NULL REFERENCES public.ri_actions(action_uid) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  outcome_classification TEXT NOT NULL DEFAULT 'Mixed'
    CHECK (outcome_classification IN ('Positive', 'Neutral', 'Negative', 'Mixed', 'Inconclusive')),
  observed_result TEXT NOT NULL,
  observed_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ri_action_outcomes_owner
  ON public.ri_action_outcomes (created_by, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_ri_action_outcomes_action
  ON public.ri_action_outcomes (action_uid);

-- 7. Table: public.ri_user_feedback
-- Persists explicit human validation feedback on individual insights.
CREATE TABLE IF NOT EXISTS public.ri_user_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feedback_uid TEXT NOT NULL UNIQUE,
  insight_uid TEXT NOT NULL REFERENCES public.ri_insights(insight_uid) ON DELETE CASCADE,
  analysis_id TEXT NOT NULL REFERENCES public.ri_analysis_runs(analysis_id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  feedback_type TEXT NOT NULL
    CHECK (feedback_type IN ('Useful', 'Not Useful', 'Challenge Finding')),
  comment TEXT,
  context_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_ri_feedback_owner_insight UNIQUE (created_by, insight_uid)
);

CREATE INDEX IF NOT EXISTS idx_ri_feedback_owner
  ON public.ri_user_feedback (created_by, created_at DESC);

-- ==============================================================================
-- Strict Per-User Multi-Tenant Security Grants & Row Level Security (RLS)
-- Zero anon access, zero role bypass, strict owner-only access (auth.uid()).
-- Explicit top-level statements ensure static SQL linters verify RLS cleanly.
-- ==============================================================================

-- Grants & RLS enablement: public.ri_analysis_runs
REVOKE ALL ON TABLE public.ri_analysis_runs FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ri_analysis_runs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ri_analysis_runs TO service_role;
ALTER TABLE public.ri_analysis_runs ENABLE ROW LEVEL SECURITY;

-- Grants & RLS enablement: public.ri_data_maturity_snapshots
REVOKE ALL ON TABLE public.ri_data_maturity_snapshots FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ri_data_maturity_snapshots TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ri_data_maturity_snapshots TO service_role;
ALTER TABLE public.ri_data_maturity_snapshots ENABLE ROW LEVEL SECURITY;

-- Grants & RLS enablement: public.ri_insights
REVOKE ALL ON TABLE public.ri_insights FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ri_insights TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ri_insights TO service_role;
ALTER TABLE public.ri_insights ENABLE ROW LEVEL SECURITY;

-- Grants & RLS enablement: public.ri_recommendations
REVOKE ALL ON TABLE public.ri_recommendations FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ri_recommendations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ri_recommendations TO service_role;
ALTER TABLE public.ri_recommendations ENABLE ROW LEVEL SECURITY;

-- Grants & RLS enablement: public.ri_actions
REVOKE ALL ON TABLE public.ri_actions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ri_actions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ri_actions TO service_role;
ALTER TABLE public.ri_actions ENABLE ROW LEVEL SECURITY;

-- Grants & RLS enablement: public.ri_action_outcomes
REVOKE ALL ON TABLE public.ri_action_outcomes FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ri_action_outcomes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ri_action_outcomes TO service_role;
ALTER TABLE public.ri_action_outcomes ENABLE ROW LEVEL SECURITY;

-- Grants & RLS enablement: public.ri_user_feedback
REVOKE ALL ON TABLE public.ri_user_feedback FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ri_user_feedback TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ri_user_feedback TO service_role;
ALTER TABLE public.ri_user_feedback ENABLE ROW LEVEL SECURITY;

-- Service role policies (for Edge Function execution)
CREATE POLICY "Service role full access on ri_analysis_runs"
  ON public.ri_analysis_runs FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access on ri_data_maturity_snapshots"
  ON public.ri_data_maturity_snapshots FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access on ri_insights"
  ON public.ri_insights FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access on ri_recommendations"
  ON public.ri_recommendations FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access on ri_actions"
  ON public.ri_actions FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access on ri_action_outcomes"
  ON public.ri_action_outcomes FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access on ri_user_feedback"
  ON public.ri_user_feedback FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Strict owner-only policies (authenticated role)
CREATE POLICY "Strict owner access on ri_analysis_runs"
  ON public.ri_analysis_runs
  FOR ALL TO authenticated
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

CREATE POLICY "Strict owner access on ri_data_maturity_snapshots"
  ON public.ri_data_maturity_snapshots
  FOR ALL TO authenticated
  USING (
    created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.ri_analysis_runs r
      WHERE r.id = ri_data_maturity_snapshots.run_id
        AND r.created_by = auth.uid()
    )
  )
  WITH CHECK (
    created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.ri_analysis_runs r
      WHERE r.id = ri_data_maturity_snapshots.run_id
        AND r.created_by = auth.uid()
    )
  );

CREATE POLICY "Strict owner access on ri_insights"
  ON public.ri_insights
  FOR ALL TO authenticated
  USING (
    created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.ri_analysis_runs r
      WHERE r.id = ri_insights.run_id
        AND r.created_by = auth.uid()
    )
  )
  WITH CHECK (
    created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.ri_analysis_runs r
      WHERE r.id = ri_insights.run_id
        AND r.created_by = auth.uid()
    )
  );

CREATE POLICY "Strict owner access on ri_recommendations"
  ON public.ri_recommendations
  FOR ALL TO authenticated
  USING (
    created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.ri_analysis_runs r
      WHERE r.id = ri_recommendations.run_id
        AND r.created_by = auth.uid()
    )
  )
  WITH CHECK (
    created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.ri_analysis_runs r
      WHERE r.id = ri_recommendations.run_id
        AND r.created_by = auth.uid()
    )
  );

CREATE POLICY "Strict owner access on ri_actions"
  ON public.ri_actions
  FOR ALL TO authenticated
  USING (
    created_by = auth.uid()
    AND (
      run_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.ri_analysis_runs r
        WHERE r.id = ri_actions.run_id
          AND r.created_by = auth.uid()
      )
    )
  )
  WITH CHECK (
    created_by = auth.uid()
    AND (
      run_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.ri_analysis_runs r
        WHERE r.id = ri_actions.run_id
          AND r.created_by = auth.uid()
      )
    )
  );

CREATE POLICY "Strict owner access on ri_action_outcomes"
  ON public.ri_action_outcomes
  FOR ALL TO authenticated
  USING (
    created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.ri_actions a
      WHERE a.action_uid = ri_action_outcomes.action_uid
        AND a.created_by = auth.uid()
    )
  )
  WITH CHECK (
    created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.ri_actions a
      WHERE a.action_uid = ri_action_outcomes.action_uid
        AND a.created_by = auth.uid()
    )
  );

CREATE POLICY "Strict owner access on ri_user_feedback"
  ON public.ri_user_feedback
  FOR ALL TO authenticated
  USING (
    created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.ri_insights i
      WHERE i.insight_uid = ri_user_feedback.insight_uid
        AND i.created_by = auth.uid()
    )
  )
  WITH CHECK (
    created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.ri_insights i
      WHERE i.insight_uid = ri_user_feedback.insight_uid
        AND i.created_by = auth.uid()
    )
  );
