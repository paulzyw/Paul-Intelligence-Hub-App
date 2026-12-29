-- ==============================================================================
-- Migration: 20270106_pipeline_competitive_intelligence.sql
-- Module: RevOS Pipeline Assessment — Competitive Intelligence & Battlecard (WP1)
-- Scope:
--   1. Normalized UOAM-isolated CI workspace & analytical tables:
--      - public.pipeline_ci_workspaces
--      - public.pipeline_ci_competitors
--      - public.pipeline_ci_evidence
--      - public.pipeline_ci_comparison_criteria
--      - public.pipeline_ci_comparison_scores
--      - public.pipeline_ci_battlecards
--      - public.pipeline_ci_win_strategies
--      - public.pipeline_ci_snapshots (immutable per-assessment historical snapshot)
--   2. Extensions on public.pipeline_assessments:
--      - competitive_intelligence_used, ci_snapshot_id, ci_provenance
--      - Expanded reasoning_mode CHECK constraint for coexistence with BCI (PIPE-006)
--   3. Strict zero-anon grants and UOAM uoam_can_access_pipeline() RLS policies.
--   4. EFME registration of PIPE-007 (pipe.competitive_intelligence) across
--      public.feature_catalog, public.role_feature_matrix, and active
--      public.pms_plan_feature_presentations (display_order: 29; Paid+ access).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. COMPETITIVE INTELLIGENCE WORKSPACES (OPPORTUNITY-SCOPED CONFIGURATION)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pipeline_ci_workspaces (
  pipeline_id TEXT PRIMARY KEY REFERENCES public.pipeline_opportunities(pipeline_id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,

  use_competitive_intelligence BOOLEAN NOT NULL DEFAULT false,
  overall_status TEXT NOT NULL DEFAULT 'Not Started' CHECK (
    overall_status IN ('Not Started', 'In Progress', 'Ready', 'Requires Update', 'Failed')
  ),
  source_fingerprint TEXT,
  last_ai_run_id TEXT,
  deactivated_at TIMESTAMPTZ,
  deactivated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pipe_ci_workspaces_org_owner
  ON public.pipeline_ci_workspaces(org_id, owner_membership_id);

-- ------------------------------------------------------------------------------
-- 2. COMPETITOR LANDSCAPE & 10-DIMENSION PROFILES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pipeline_ci_competitors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,
  pipeline_id TEXT NOT NULL REFERENCES public.pipeline_opportunities(pipeline_id) ON DELETE CASCADE,

  competitor_name TEXT NOT NULL CHECK (length(trim(competitor_name)) > 0),
  competitor_type TEXT NOT NULL CHECK (
    competitor_type IN (
      'Direct Competitor',
      'Indirect / Substitute Solution',
      'Incumbent Vendor',
      'Status Quo / No Decision',
      'Internal / Build-in-House Alternative',
      'Emerging / Disruptive Entrant'
    )
  ),
  threat_tier TEXT NOT NULL DEFAULT 'Monitor' CHECK (
    threat_tier IN ('Primary', 'Secondary', 'Emerging', 'Monitor')
  ),
  likelihood_score INTEGER CHECK (likelihood_score IS NULL OR (likelihood_score BETWEEN 1 AND 5)),
  impact_score INTEGER CHECK (impact_score IS NULL OR (impact_score BETWEEN 1 AND 5)),
  threat_priority_score INTEGER GENERATED ALWAYS AS (
    CASE
      WHEN likelihood_score IS NOT NULL AND impact_score IS NOT NULL
      THEN likelihood_score * impact_score
      ELSE NULL
    END
  ) STORED CHECK (threat_priority_score IS NULL OR (threat_priority_score BETWEEN 1 AND 25)),

  is_confirmed BOOLEAN NOT NULL DEFAULT false,
  review_status TEXT NOT NULL DEFAULT 'AI Generated' CHECK (
    review_status IN ('AI Generated', 'User Reviewed', 'User Approved', 'Requires Review')
  ),
  staleness_status TEXT NOT NULL DEFAULT 'Current' CHECK (
    staleness_status IN ('Current', 'Requires Update')
  ),
  ai_generation_status TEXT NOT NULL DEFAULT 'Not Generated' CHECK (
    ai_generation_status IN ('Not Generated', 'Generating', 'Generated', 'Partial', 'Failed')
  ),
  stale_reasons TEXT[] NOT NULL DEFAULT '{}'::text[],

  -- 10 Stage 1 Profile Dimensions + structured synthesis
  dimensions_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT,
  source_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  prompt_version TEXT,
  model_used TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,

  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pipe_ci_comp_pipeline_name
  ON public.pipeline_ci_competitors(pipeline_id, LOWER(TRIM(competitor_name)));
CREATE INDEX IF NOT EXISTS idx_pipe_ci_competitors_pipeline
  ON public.pipeline_ci_competitors(pipeline_id, display_order, created_at);
CREATE INDEX IF NOT EXISTS idx_pipe_ci_competitors_org_owner
  ON public.pipeline_ci_competitors(org_id, owner_membership_id);

-- ------------------------------------------------------------------------------
-- 3. COMPETITIVE EVIDENCE LEDGER (METADATA, URL/DOC REFS, CREDIBILITY & VALIDATION)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pipeline_ci_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,
  pipeline_id TEXT NOT NULL REFERENCES public.pipeline_opportunities(pipeline_id) ON DELETE CASCADE,
  competitor_id UUID REFERENCES public.pipeline_ci_competitors(id) ON DELETE CASCADE,
  dimension_key TEXT,

  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  excerpt TEXT NOT NULL CHECK (length(trim(excerpt)) > 0),
  evidence_tier TEXT NOT NULL DEFAULT 'E3' CHECK (
    evidence_tier IN ('E1', 'E2', 'E3', 'E4', 'E5')
  ),
  source_type TEXT NOT NULL DEFAULT 'Field Observation',
  source_reference TEXT,
  evidence_date DATE,
  credibility_rating INTEGER NOT NULL DEFAULT 3 CHECK (credibility_rating BETWEEN 1 AND 5),
  validation_status TEXT NOT NULL DEFAULT 'Unverified' CHECK (
    validation_status IN ('Verified', 'Unverified', 'Contradicted')
  ),
  customer_confirmed BOOLEAN NOT NULL DEFAULT false,
  provenance_type TEXT NOT NULL DEFAULT 'User Input' CHECK (
    provenance_type IN ('User Input', 'AI Extracted', 'System Imported')
  ),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pipe_ci_evidence_pipeline
  ON public.pipeline_ci_evidence(pipeline_id, competitor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pipe_ci_evidence_org_owner
  ON public.pipeline_ci_evidence(org_id, owner_membership_id);

-- ------------------------------------------------------------------------------
-- 4. COMPETITIVE COMPARISON CRITERIA (WEIGHTS & CUSTOMER PRIORITIES)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pipeline_ci_comparison_criteria (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,
  pipeline_id TEXT NOT NULL REFERENCES public.pipeline_opportunities(pipeline_id) ON DELETE CASCADE,

  dimension_key TEXT NOT NULL CHECK (length(trim(dimension_key)) > 0),
  dimension_name TEXT NOT NULL CHECK (length(trim(dimension_name)) > 0),
  weight_pct NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (weight_pct >= 0 AND weight_pct <= 100),
  customer_priority_level TEXT NOT NULL DEFAULT 'Medium' CHECK (
    customer_priority_level IN ('Critical', 'High', 'Medium', 'Low')
  ),
  is_custom BOOLEAN NOT NULL DEFAULT false,
  display_order INTEGER NOT NULL DEFAULT 0,
  description TEXT,

  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_pipe_ci_criteria_pipeline_key UNIQUE (pipeline_id, dimension_key)
);

CREATE INDEX IF NOT EXISTS idx_pipe_ci_criteria_pipeline
  ON public.pipeline_ci_comparison_criteria(pipeline_id, display_order);
CREATE INDEX IF NOT EXISTS idx_pipe_ci_criteria_org_owner
  ON public.pipeline_ci_comparison_criteria(org_id, owner_membership_id);

-- ------------------------------------------------------------------------------
-- 5. COMPETITIVE COMPARISON SCORES (OURS VS COMPETITORS; UNKNOWN != 0; N/A EXCLUDED)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pipeline_ci_comparison_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,
  pipeline_id TEXT NOT NULL REFERENCES public.pipeline_opportunities(pipeline_id) ON DELETE CASCADE,
  criterion_id UUID NOT NULL REFERENCES public.pipeline_ci_comparison_criteria(id) ON DELETE CASCADE,
  competitor_id UUID REFERENCES public.pipeline_ci_competitors(id) ON DELETE CASCADE,
  is_our_solution BOOLEAN NOT NULL DEFAULT false,

  score_value INTEGER CHECK (score_value IS NULL OR (score_value BETWEEN 1 AND 5)),
  score_state TEXT NOT NULL DEFAULT 'Unknown' CHECK (
    score_state IN ('Scored', 'Unknown', 'N/A')
  ),
  rationale TEXT,
  evidence_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
  confidence_score INTEGER NOT NULL DEFAULT 3 CHECK (confidence_score BETWEEN 1 AND 5),
  review_status TEXT NOT NULL DEFAULT 'AI Generated' CHECK (
    review_status IN ('AI Generated', 'User Reviewed', 'User Approved', 'Requires Review')
  ),
  staleness_status TEXT NOT NULL DEFAULT 'Current' CHECK (
    staleness_status IN ('Current', 'Requires Update')
  ),
  stale_reasons TEXT[] NOT NULL DEFAULT '{}'::text[],
  prompt_version TEXT,
  model_used TEXT,

  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_pipe_ci_score_target CHECK (
    (is_our_solution = true AND competitor_id IS NULL)
    OR (is_our_solution = false AND competitor_id IS NOT NULL)
  ),
  CONSTRAINT chk_pipe_ci_score_state_value CHECK (
    (score_state = 'Scored' AND score_value IS NOT NULL)
    OR (score_state IN ('Unknown', 'N/A') AND score_value IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pipe_ci_score_ours
  ON public.pipeline_ci_comparison_scores(pipeline_id, criterion_id)
  WHERE is_our_solution = true;
CREATE UNIQUE INDEX IF NOT EXISTS uq_pipe_ci_score_competitor
  ON public.pipeline_ci_comparison_scores(pipeline_id, criterion_id, competitor_id)
  WHERE is_our_solution = false AND competitor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pipe_ci_scores_pipeline
  ON public.pipeline_ci_comparison_scores(pipeline_id, criterion_id);
CREATE INDEX IF NOT EXISTS idx_pipe_ci_scores_org_owner
  ON public.pipeline_ci_comparison_scores(org_id, owner_membership_id);

-- ------------------------------------------------------------------------------
-- 6A. SALES BATTLECARDS (PER COMPETITOR)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pipeline_ci_battlecards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,
  pipeline_id TEXT NOT NULL REFERENCES public.pipeline_opportunities(pipeline_id) ON DELETE CASCADE,
  competitor_id UUID NOT NULL REFERENCES public.pipeline_ci_competitors(id) ON DELETE CASCADE,

  version_number INTEGER NOT NULL DEFAULT 1 CHECK (version_number >= 1),
  ai_status TEXT NOT NULL DEFAULT 'Not Generated' CHECK (
    ai_status IN ('Not Generated', 'Generating', 'Generated', 'Partial', 'Failed')
  ),
  review_status TEXT NOT NULL DEFAULT 'AI Generated' CHECK (
    review_status IN ('AI Generated', 'User Reviewed', 'User Approved', 'Requires Review')
  ),
  staleness_status TEXT NOT NULL DEFAULT 'Current' CHECK (
    staleness_status IN ('Current', 'Requires Update')
  ),
  stale_reasons TEXT[] NOT NULL DEFAULT '{}'::text[],
  prompt_version TEXT,
  model_used TEXT,

  battlecard_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  user_edits JSONB NOT NULL DEFAULT '{}'::jsonb,
  evidence_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
  source_fingerprint TEXT,
  generated_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_pipe_ci_battlecard_pipeline_competitor UNIQUE (pipeline_id, competitor_id)
);

CREATE INDEX IF NOT EXISTS idx_pipe_ci_battlecards_pipeline
  ON public.pipeline_ci_battlecards(pipeline_id, competitor_id);
CREATE INDEX IF NOT EXISTS idx_pipe_ci_battlecards_org_owner
  ON public.pipeline_ci_battlecards(org_id, owner_membership_id);

-- ------------------------------------------------------------------------------
-- 6B. COMPETITIVE WIN STRATEGY (OPPORTUNITY-LEVEL CONSOLIDATED PLAYBOOK)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pipeline_ci_win_strategies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,
  pipeline_id TEXT NOT NULL UNIQUE REFERENCES public.pipeline_opportunities(pipeline_id) ON DELETE CASCADE,

  version_number INTEGER NOT NULL DEFAULT 1 CHECK (version_number >= 1),
  ai_status TEXT NOT NULL DEFAULT 'Not Generated' CHECK (
    ai_status IN ('Not Generated', 'Generating', 'Generated', 'Partial', 'Failed')
  ),
  review_status TEXT NOT NULL DEFAULT 'AI Generated' CHECK (
    review_status IN ('AI Generated', 'User Reviewed', 'User Approved', 'Requires Review')
  ),
  staleness_status TEXT NOT NULL DEFAULT 'Current' CHECK (
    staleness_status IN ('Current', 'Requires Update')
  ),
  stale_reasons TEXT[] NOT NULL DEFAULT '{}'::text[],
  prompt_version TEXT,
  model_used TEXT,

  win_strategy_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  user_edits JSONB NOT NULL DEFAULT '{}'::jsonb,
  evidence_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
  source_fingerprint TEXT,
  generated_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pipe_ci_win_strategies_org_owner
  ON public.pipeline_ci_win_strategies(org_id, owner_membership_id);

-- ------------------------------------------------------------------------------
-- 7. IMMUTABLE PER-ASSESSMENT COMPETITIVE INTELLIGENCE SNAPSHOTS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pipeline_ci_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,
  pipeline_id TEXT NOT NULL REFERENCES public.pipeline_opportunities(pipeline_id) ON DELETE CASCADE,
  assessment_id TEXT UNIQUE REFERENCES public.pipeline_assessments(assessment_id) ON DELETE CASCADE,

  workspace_status TEXT NOT NULL DEFAULT 'Ready',
  use_competitive_intelligence BOOLEAN NOT NULL DEFAULT true,
  has_stale_inputs BOOLEAN NOT NULL DEFAULT false,
  has_partial_inputs BOOLEAN NOT NULL DEFAULT false,
  prompt_module_version TEXT NOT NULL DEFAULT 'pa-ci-integration-v1.0',
  source_fingerprint TEXT,

  competitors_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  comparisons_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  battlecards_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  win_strategy_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  ci_findings JSONB NOT NULL DEFAULT '{}'::jsonb,
  provenance_summary JSONB NOT NULL DEFAULT '{}'::jsonb,

  captured_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pipe_ci_snapshots_pipeline
  ON public.pipeline_ci_snapshots(pipeline_id, captured_at DESC);
CREATE INDEX IF NOT EXISTS idx_pipe_ci_snapshots_assessment
  ON public.pipeline_ci_snapshots(assessment_id)
  WHERE assessment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pipe_ci_snapshots_org_owner
  ON public.pipeline_ci_snapshots(org_id, owner_membership_id);

-- ------------------------------------------------------------------------------
-- 8. UOAM PARENT-DERIVED OWNERSHIP & IMMUTABILITY TRIGGERS
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_pipeline_ci_record_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_parent RECORD;
BEGIN
  SELECT po.org_id, po.owner_membership_id, po.organizational_unit_id
  INTO v_parent
  FROM public.pipeline_opportunities po
  WHERE po.pipeline_id = NEW.pipeline_id;

  IF v_parent.org_id IS NULL THEN
    RAISE EXCEPTION 'Cannot persist Competitive Intelligence record without a valid parent pipeline_opportunities org_id (pipeline_id=%)', NEW.pipeline_id;
  END IF;

  NEW.org_id := v_parent.org_id;
  NEW.owner_membership_id := COALESCE(NEW.owner_membership_id, v_parent.owner_membership_id);
  NEW.organizational_unit_id := COALESCE(NEW.organizational_unit_id, v_parent.organizational_unit_id);

  IF TG_TABLE_NAME = 'pipeline_ci_snapshots' THEN
    NEW.captured_by := COALESCE(auth.uid(), NEW.captured_by);
    NEW.captured_at := COALESCE(NEW.captured_at, NOW());
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.created_by := COALESCE(auth.uid(), NEW.created_by);
    NEW.updated_by := COALESCE(auth.uid(), NEW.updated_by, NEW.created_by);
    NEW.created_at := COALESCE(NEW.created_at, NOW());
    NEW.updated_at := NOW();
  ELSE
    NEW.created_by := OLD.created_by;
    NEW.created_at := OLD.created_at;
    NEW.owner_membership_id := COALESCE(OLD.owner_membership_id, NEW.owner_membership_id);
    NEW.organizational_unit_id := COALESCE(OLD.organizational_unit_id, NEW.organizational_unit_id);
    NEW.updated_by := COALESCE(auth.uid(), NEW.updated_by, OLD.updated_by);
    NEW.updated_at := NOW();
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_pipeline_ci_snapshot_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'pipeline_ci_snapshots records are historically immutable and cannot be updated once captured.';
END;
$$;

REVOKE ALL ON FUNCTION public.sync_pipeline_ci_record_fields() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prevent_pipeline_ci_snapshot_mutation() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sync_pipeline_ci_record_fields() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.prevent_pipeline_ci_snapshot_mutation() TO authenticated, service_role;

DO $$
DECLARE
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'pipeline_ci_workspaces',
    'pipeline_ci_competitors',
    'pipeline_ci_evidence',
    'pipeline_ci_comparison_criteria',
    'pipeline_ci_comparison_scores',
    'pipeline_ci_battlecards',
    'pipeline_ci_win_strategies'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_sync_pipeline_ci_fields_%I ON public.%I;', v_tbl, v_tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_sync_pipeline_ci_fields_%I BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sync_pipeline_ci_record_fields();',
      v_tbl, v_tbl
    );
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS trg_sync_pipeline_ci_snapshot_fields ON public.pipeline_ci_snapshots;
CREATE TRIGGER trg_sync_pipeline_ci_snapshot_fields
  BEFORE INSERT ON public.pipeline_ci_snapshots
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_pipeline_ci_record_fields();

DROP TRIGGER IF EXISTS trg_prevent_pipeline_ci_snapshot_mutation ON public.pipeline_ci_snapshots;
CREATE TRIGGER trg_prevent_pipeline_ci_snapshot_mutation
  BEFORE UPDATE ON public.pipeline_ci_snapshots
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_pipeline_ci_snapshot_mutation();

-- ------------------------------------------------------------------------------
-- 9. EXTENSIONS TO public.pipeline_assessments (OPTION 1A: BCI + CI COEXISTENCE)
-- ------------------------------------------------------------------------------
ALTER TABLE public.pipeline_assessments
  ADD COLUMN IF NOT EXISTS competitive_intelligence_used BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ci_snapshot_id UUID REFERENCES public.pipeline_ci_snapshots(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS ci_provenance JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.pipeline_assessments
  DROP CONSTRAINT IF EXISTS pipeline_assessments_reasoning_mode_check;

ALTER TABLE public.pipeline_assessments
  ADD CONSTRAINT pipeline_assessments_reasoning_mode_check
  CHECK (
    reasoning_mode IN (
      'standard',
      'business_case_enhanced',
      'competitive_enhanced',
      'bci_and_competitive_enhanced'
    )
  );

CREATE INDEX IF NOT EXISTS idx_pipe_assess_ci_mode
  ON public.pipeline_assessments(pipeline_id, reasoning_mode, competitive_intelligence_used);

-- ------------------------------------------------------------------------------
-- 10. STRICT ZERO-ANON GRANTS & UOAMS ROW LEVEL SECURITY
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'pipeline_ci_workspaces',
    'pipeline_ci_competitors',
    'pipeline_ci_evidence',
    'pipeline_ci_comparison_criteria',
    'pipeline_ci_comparison_scores',
    'pipeline_ci_battlecards',
    'pipeline_ci_win_strategies'
  ]
  LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon;', v_tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated, service_role;', v_tbl);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', v_tbl);

    EXECUTE format('DROP POLICY IF EXISTS "UOAM select %I" ON public.%I;', v_tbl, v_tbl);
    EXECUTE format(
      'CREATE POLICY "UOAM select %I" ON public.%I FOR SELECT TO authenticated USING (public.uoam_can_access_pipeline(pipeline_id, ''view''));',
      v_tbl, v_tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS "UOAM insert %I" ON public.%I;', v_tbl, v_tbl);
    EXECUTE format(
      'CREATE POLICY "UOAM insert %I" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, ''edit''));',
      v_tbl, v_tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS "UOAM update %I" ON public.%I;', v_tbl, v_tbl);
    EXECUTE format(
      'CREATE POLICY "UOAM update %I" ON public.%I FOR UPDATE TO authenticated USING (public.uoam_can_access_pipeline(pipeline_id, ''edit'')) WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, ''edit''));',
      v_tbl, v_tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS "UOAM delete %I" ON public.%I;', v_tbl, v_tbl);
    EXECUTE format(
      'CREATE POLICY "UOAM delete %I" ON public.%I FOR DELETE TO authenticated USING (public.uoam_can_access_pipeline(pipeline_id, ''delete''));',
      v_tbl, v_tbl
    );
  END LOOP;
END $$;

-- Immutable snapshots: view & insert only for authenticated (updates forbidden via trigger)
REVOKE ALL ON TABLE public.pipeline_ci_snapshots FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pipeline_ci_snapshots TO authenticated, service_role;
ALTER TABLE public.pipeline_ci_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "UOAM select pipeline_ci_snapshots" ON public.pipeline_ci_snapshots;
CREATE POLICY "UOAM select pipeline_ci_snapshots"
  ON public.pipeline_ci_snapshots
  FOR SELECT TO authenticated
  USING (public.uoam_can_access_pipeline(pipeline_id, 'view'));

DROP POLICY IF EXISTS "UOAM insert pipeline_ci_snapshots" ON public.pipeline_ci_snapshots;
CREATE POLICY "UOAM insert pipeline_ci_snapshots"
  ON public.pipeline_ci_snapshots
  FOR INSERT TO authenticated
  WITH CHECK (public.uoam_can_access_pipeline(pipeline_id, 'edit'));

-- ------------------------------------------------------------------------------
-- 11. EFME REGISTRATION: PIPE-007 (pipe.competitive_intelligence) — 32 FEATURES
--     display_order: 29 (T-VE-000 -> 30, PA-001 -> 31, PA-002 -> 32)
--     Access: free_user = false; paid_user+ = true
-- ------------------------------------------------------------------------------
UPDATE public.feature_catalog
SET display_order = CASE id
  WHEN 'T-VE-000' THEN 30
  WHEN 'PA-001' THEN 31
  WHEN 'PA-002' THEN 32
  ELSE display_order
END,
updated_at = NOW()
WHERE id IN ('T-VE-000', 'PA-001', 'PA-002');

INSERT INTO public.feature_catalog (id, feature_key, feature_name, category, display_order, description)
VALUES (
  'PIPE-007',
  'pipe.competitive_intelligence',
  'Competitive Intelligence & Battlecard',
  'Advanced Feature',
  29,
  'Embedded competitive landscape discovery, 10-dimension competitor profiles, weighted comparison matrix, sales battlecards, and competitive win strategy integrated into Pipeline Assessment'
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
  ('free_user', 'PIPE-007', false),
  ('paid_user', 'PIPE-007', true),
  ('super_paid_user', 'PIPE-007', true),
  ('enterprise_user', 'PIPE-007', true),
  ('strategic_partner', 'PIPE-007', true),
  ('revos_admin', 'PIPE-007', true),
  ('super_admin', 'PIPE-007', true)
ON CONFLICT (role, feature_id) DO UPDATE SET
  is_enabled = EXCLUDED.is_enabled,
  updated_at = NOW();

-- Sync editable (DRAFT / VALIDATED) PMS feature presentations dynamically when PMS tables exist.
-- Locked/published versions (PUBLISHED, APPROVED, SCHEDULED, SUPERSEDED, WITHDRAWN, ARCHIVED)
-- are intentionally immutable per pms_enforce_immutable_version_children().
DO $$
DECLARE
  v_ver RECORD;
  v_cat_pipe UUID;
BEGIN
  IF to_regclass('public.pms_plan_feature_presentations') IS NOT NULL
     AND to_regclass('public.pms_feature_categories') IS NOT NULL
     AND to_regclass('public.pms_pricing_versions') IS NOT NULL THEN
    -- Shift T-VE-000 display_order only on editable (DRAFT / VALIDATED) pricing versions
    UPDATE public.pms_plan_feature_presentations
    SET display_order = 30, updated_at = NOW()
    WHERE feature_id = 'T-VE-000'
      AND display_order = 29
      AND pricing_version_id IN (
        SELECT id FROM public.pms_pricing_versions WHERE status IN ('DRAFT', 'VALIDATED')
      );

    FOR v_ver IN
      SELECT id
      FROM public.pms_pricing_versions
      WHERE status IN ('DRAFT', 'VALIDATED')
    LOOP
      SELECT id INTO v_cat_pipe
      FROM public.pms_feature_categories
      WHERE pricing_version_id = v_ver.id
        AND category_code = 'PIPE_INT'
      LIMIT 1;

      IF v_cat_pipe IS NOT NULL THEN
        INSERT INTO public.pms_plan_feature_presentations (
          pricing_version_id,
          feature_id,
          category_id,
          display_name,
          short_description,
          detailed_description,
          display_order,
          is_customer_facing,
          is_visible,
          source_verified,
          last_verified_at
        )
        VALUES (
          v_ver.id,
          'PIPE-007',
          v_cat_pipe,
          'Competitive Intelligence & Battlecard',
          'Embedded competitive landscape discovery, 10-dimension competitor profiles, weighted comparison matrix, sales battlecards, and competitive win strategy integrated into Pipeline Assessment',
          'Embedded competitive landscape discovery, 10-dimension competitor profiles, weighted comparison matrix, sales battlecards, and competitive win strategy integrated into Pipeline Assessment',
          29,
          true,
          true,
          true,
          NOW()
        )
        ON CONFLICT (pricing_version_id, feature_id) DO UPDATE SET
          display_order = EXCLUDED.display_order,
          source_verified = true,
          last_verified_at = NOW(),
          updated_at = NOW();
      END IF;
    END LOOP;
  END IF;
END $$;
