-- ==============================================================================
-- Migration: 20261230_pipeline_business_case_intelligence_integration.sql
-- Module: RevOS Value Engineering -> Pipeline Assessment Integration (Phase 1)
-- Scope:
--   1. Customer ID alignment indexes/column on public.ve_projects and
--      public.pipeline_opportunities for deterministic customer matching.
--   2. public.pipeline_business_case_integrations for project-scoped BCI config,
--      linked VE business case/version/calculation run, extracted intelligence,
--      and staleness metadata.
--   3. public.pipeline_business_case_snapshots for immutable per-assessment
--      historical preservation and provenance lineage.
--   4. Additive BCI provenance columns on public.pipeline_assessments.
--   5. Strict zero-anon grants and UOAMS uoam_can_access_pipeline() RLS policies.
--   6. EFME registration of PIPE-006 (pipe.business_case_intelligence) across
--      public.feature_catalog and public.role_feature_matrix.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. CUSTOMER ID ALIGNMENT (VE <-> PIPELINE ASSESSMENT)
-- ------------------------------------------------------------------------------
ALTER TABLE public.ve_projects
  ADD COLUMN IF NOT EXISTS customer_id TEXT;

CREATE INDEX IF NOT EXISTS idx_ve_projects_org_customer_id
  ON public.ve_projects(org_id, customer_id)
  WHERE customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_pipe_opps_org_customer_id
  ON public.pipeline_opportunities(org_id, customer_id)
  WHERE customer_id IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. PROJECT-SCOPED BUSINESS CASE INTEGRATION STATE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pipeline_business_case_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  pipeline_id TEXT NOT NULL UNIQUE REFERENCES public.pipeline_opportunities(pipeline_id) ON DELETE CASCADE,
  is_enabled BOOLEAN NOT NULL DEFAULT false,

  ve_project_id UUID REFERENCES public.ve_projects(id) ON DELETE SET NULL,
  ve_business_case_id UUID REFERENCES public.ve_business_cases(id) ON DELETE SET NULL,
  ve_business_case_version_id UUID REFERENCES public.ve_business_case_versions(id) ON DELETE SET NULL,
  ve_business_case_version_number INTEGER CHECK (ve_business_case_version_number IS NULL OR ve_business_case_version_number >= 1),
  ve_calculation_run_id UUID REFERENCES public.ve_financial_calculation_runs(id) ON DELETE SET NULL,

  business_case_name TEXT,
  business_case_status TEXT,
  customer_match_method TEXT CHECK (
    customer_match_method IS NULL
    OR customer_match_method IN ('opportunity_link', 'customer_id', 'customer_name_normalized')
  ),
  source_fingerprint TEXT,
  extracted_intelligence JSONB NOT NULL DEFAULT '{}'::jsonb,
  extraction_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

  is_stale BOOLEAN NOT NULL DEFAULT false,
  stale_reason TEXT,
  extracted_at TIMESTAMPTZ,
  last_ai_reasoning_run_id TEXT,

  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pipe_bci_org_pipeline
  ON public.pipeline_business_case_integrations(org_id, pipeline_id);
CREATE INDEX IF NOT EXISTS idx_pipe_bci_ve_project
  ON public.pipeline_business_case_integrations(ve_project_id)
  WHERE ve_project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pipe_bci_ve_business_case
  ON public.pipeline_business_case_integrations(ve_business_case_id)
  WHERE ve_business_case_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_pipeline_bci_integration_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_parent_org_id UUID;
BEGIN
  SELECT po.org_id INTO v_parent_org_id
  FROM public.pipeline_opportunities po
  WHERE po.pipeline_id = NEW.pipeline_id;

  IF v_parent_org_id IS NULL THEN
    RAISE EXCEPTION 'Cannot persist Business Case Integration without a valid parent pipeline_opportunities org_id (pipeline_id=%)', NEW.pipeline_id;
  END IF;

  NEW.org_id := v_parent_org_id;

  IF TG_OP = 'INSERT' THEN
    NEW.created_by := COALESCE(auth.uid(), NEW.created_by);
    NEW.updated_by := COALESCE(auth.uid(), NEW.updated_by, NEW.created_by);
    NEW.created_at := COALESCE(NEW.created_at, NOW());
    NEW.updated_at := NOW();
  ELSE
    NEW.created_by := OLD.created_by;
    NEW.created_at := OLD.created_at;
    NEW.updated_by := COALESCE(auth.uid(), NEW.updated_by, OLD.updated_by);
    NEW.updated_at := NOW();
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_pipeline_bci_integration_fields() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sync_pipeline_bci_integration_fields() TO authenticated, service_role;

DROP TRIGGER IF EXISTS trg_sync_pipeline_bci_integration_fields ON public.pipeline_business_case_integrations;
CREATE TRIGGER trg_sync_pipeline_bci_integration_fields
  BEFORE INSERT OR UPDATE ON public.pipeline_business_case_integrations
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_pipeline_bci_integration_fields();

-- ------------------------------------------------------------------------------
-- 3. IMMUTABLE HISTORICAL BUSINESS CASE INTELLIGENCE SNAPSHOTS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pipeline_business_case_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  pipeline_id TEXT NOT NULL REFERENCES public.pipeline_opportunities(pipeline_id) ON DELETE CASCADE,
  assessment_id TEXT UNIQUE REFERENCES public.pipeline_assessments(assessment_id) ON DELETE CASCADE,
  integration_id UUID REFERENCES public.pipeline_business_case_integrations(id) ON DELETE SET NULL,

  ve_project_id UUID REFERENCES public.ve_projects(id) ON DELETE SET NULL,
  ve_business_case_id UUID REFERENCES public.ve_business_cases(id) ON DELETE SET NULL,
  ve_business_case_version_id UUID REFERENCES public.ve_business_case_versions(id) ON DELETE SET NULL,
  ve_business_case_version_number INTEGER CHECK (ve_business_case_version_number IS NULL OR ve_business_case_version_number >= 1),
  ve_calculation_run_id UUID REFERENCES public.ve_financial_calculation_runs(id) ON DELETE SET NULL,

  business_case_name TEXT,
  business_case_status TEXT,
  reasoning_mode TEXT NOT NULL DEFAULT 'business_case_enhanced' CHECK (
    reasoning_mode IN ('standard', 'business_case_enhanced')
  ),
  prompt_module_version TEXT NOT NULL DEFAULT 'bci-prompt-v1.0',
  source_fingerprint TEXT,

  intelligence_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  bva_findings JSONB NOT NULL DEFAULT '[]'::jsonb,
  provenance_summary JSONB NOT NULL DEFAULT '{}'::jsonb,

  captured_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pipe_bci_snapshots_pipeline
  ON public.pipeline_business_case_snapshots(pipeline_id, captured_at DESC);
CREATE INDEX IF NOT EXISTS idx_pipe_bci_snapshots_assessment
  ON public.pipeline_business_case_snapshots(assessment_id)
  WHERE assessment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pipe_bci_snapshots_bc
  ON public.pipeline_business_case_snapshots(ve_business_case_id)
  WHERE ve_business_case_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_pipeline_bci_snapshot_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_parent_org_id UUID;
BEGIN
  SELECT po.org_id INTO v_parent_org_id
  FROM public.pipeline_opportunities po
  WHERE po.pipeline_id = NEW.pipeline_id;

  IF v_parent_org_id IS NULL THEN
    RAISE EXCEPTION 'Cannot persist Business Case Snapshot without a valid parent pipeline_opportunities org_id (pipeline_id=%)', NEW.pipeline_id;
  END IF;

  NEW.org_id := v_parent_org_id;
  NEW.captured_by := COALESCE(auth.uid(), NEW.captured_by);
  NEW.captured_at := COALESCE(NEW.captured_at, NOW());
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_pipeline_bci_snapshot_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'pipeline_business_case_snapshots records are historically immutable and cannot be updated once captured.';
END;
$$;

REVOKE ALL ON FUNCTION public.sync_pipeline_bci_snapshot_fields() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prevent_pipeline_bci_snapshot_mutation() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sync_pipeline_bci_snapshot_fields() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.prevent_pipeline_bci_snapshot_mutation() TO authenticated, service_role;

DROP TRIGGER IF EXISTS trg_sync_pipeline_bci_snapshot_fields ON public.pipeline_business_case_snapshots;
CREATE TRIGGER trg_sync_pipeline_bci_snapshot_fields
  BEFORE INSERT ON public.pipeline_business_case_snapshots
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_pipeline_bci_snapshot_fields();

DROP TRIGGER IF EXISTS trg_prevent_pipeline_bci_snapshot_mutation ON public.pipeline_business_case_snapshots;
CREATE TRIGGER trg_prevent_pipeline_bci_snapshot_mutation
  BEFORE UPDATE ON public.pipeline_business_case_snapshots
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_pipeline_bci_snapshot_mutation();

-- ------------------------------------------------------------------------------
-- 4. ADDITIVE PROVENANCE COLUMNS ON public.pipeline_assessments
-- ------------------------------------------------------------------------------
ALTER TABLE public.pipeline_assessments
  ADD COLUMN IF NOT EXISTS reasoning_mode TEXT NOT NULL DEFAULT 'standard',
  ADD COLUMN IF NOT EXISTS business_case_used BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ve_business_case_id UUID REFERENCES public.ve_business_cases(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS ve_business_case_version_id UUID REFERENCES public.ve_business_case_versions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS ve_calculation_run_id UUID REFERENCES public.ve_financial_calculation_runs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS business_case_snapshot_id UUID REFERENCES public.pipeline_business_case_snapshots(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS business_case_provenance JSONB NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'pipeline_assessments'
      AND c.conname = 'pipeline_assessments_reasoning_mode_check'
  ) THEN
    ALTER TABLE public.pipeline_assessments
      ADD CONSTRAINT pipeline_assessments_reasoning_mode_check
      CHECK (reasoning_mode IN ('standard', 'business_case_enhanced'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_pipe_assess_bci_mode
  ON public.pipeline_assessments(pipeline_id, reasoning_mode, business_case_used);

-- ------------------------------------------------------------------------------
-- 5. STRICT GRANTS & UOAMS ROW LEVEL SECURITY (ZERO ANON / ZERO CROSS-ORG BYPASS)
-- ------------------------------------------------------------------------------
REVOKE ALL ON TABLE public.pipeline_business_case_integrations FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pipeline_business_case_integrations TO authenticated, service_role;
ALTER TABLE public.pipeline_business_case_integrations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "UOAM select pipeline_business_case_integrations" ON public.pipeline_business_case_integrations;
CREATE POLICY "UOAM select pipeline_business_case_integrations"
  ON public.pipeline_business_case_integrations
  FOR SELECT TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'view'));

DROP POLICY IF EXISTS "UOAM mutate pipeline_business_case_integrations" ON public.pipeline_business_case_integrations;
CREATE POLICY "UOAM mutate pipeline_business_case_integrations"
  ON public.pipeline_business_case_integrations
  FOR ALL TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'edit'))
  WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, 'edit'));

REVOKE ALL ON TABLE public.pipeline_business_case_snapshots FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pipeline_business_case_snapshots TO authenticated, service_role;
ALTER TABLE public.pipeline_business_case_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "UOAM select pipeline_business_case_snapshots" ON public.pipeline_business_case_snapshots;
CREATE POLICY "UOAM select pipeline_business_case_snapshots"
  ON public.pipeline_business_case_snapshots
  FOR SELECT TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'view'));

DROP POLICY IF EXISTS "UOAM mutate pipeline_business_case_snapshots" ON public.pipeline_business_case_snapshots;
DROP POLICY IF EXISTS "UOAM insert pipeline_business_case_snapshots" ON public.pipeline_business_case_snapshots;
CREATE POLICY "UOAM insert pipeline_business_case_snapshots"
  ON public.pipeline_business_case_snapshots
  FOR INSERT TO authenticated
  WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, 'edit'));

-- ------------------------------------------------------------------------------
-- 6. EFME REGISTRATION: PIPE-006 (pipe.business_case_intelligence)
--    Access enabled for all commercial roles except free_user:
--      free_user = false; paid_user+ = true
-- ------------------------------------------------------------------------------
UPDATE public.feature_catalog
SET display_order = CASE id
  WHEN 'T-VE-000' THEN 29
  WHEN 'PA-001' THEN 30
  WHEN 'PA-002' THEN 31
  ELSE display_order
END,
updated_at = NOW()
WHERE id IN ('T-VE-000', 'PA-001', 'PA-002');

INSERT INTO public.feature_catalog (id, feature_key, feature_name, category, display_order, description)
VALUES (
  'PIPE-006',
  'pipe.business_case_intelligence',
  'Business Case Intelligence',
  'Advanced Feature',
  28,
  'Integration of Value Engineering Business Case Intelligence into Pipeline Assessment reasoning, SWOT/TOWS, and Winning Strategy'
)
ON CONFLICT (id) DO UPDATE SET
  feature_key = EXCLUDED.feature_key,
  feature_name = EXCLUDED.feature_name,
  category = EXCLUDED.category,
  display_order = EXCLUDED.display_order,
  description = EXCLUDED.description,
  updated_at = NOW();

INSERT INTO public.role_feature_matrix (role, feature_id, is_enabled)
VALUES
  ('free_user', 'PIPE-006', false),
  ('paid_user', 'PIPE-006', true),
  ('super_paid_user', 'PIPE-006', true),
  ('enterprise_user', 'PIPE-006', true),
  ('strategic_partner', 'PIPE-006', true),
  ('revos_admin', 'PIPE-006', true),
  ('super_admin', 'PIPE-006', true)
ON CONFLICT (role, feature_id) DO UPDATE SET
  is_enabled = EXCLUDED.is_enabled,
  updated_at = NOW();
