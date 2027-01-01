-- ==============================================================================
-- Migration: 20270112_pipeline_ci_company_solution_swot.sql
-- Module: RevOS Pipeline Assessment — Competitive Intelligence Enhancement (PIPE-007)
-- Scope:
--   1. Add 3 lightweight opportunity-scoped tables:
--      - public.pipeline_ci_our_company_profiles (CI-P09)
--      - public.pipeline_ci_our_solution_profiles (CI-P10)
--      - public.pipeline_ci_competitive_swots (CI-P11, isolated from pipeline_swot_results)
--   2. Additive columns & constraints on existing CI tables:
--      - pipeline_ci_comparison_criteria.comparison_level ('company' | 'solution')
--        and composite uniqueness (pipeline_id, comparison_level, dimension_key)
--      - Safe non-destructive re-tagging of unedited legacy industry_expertise & service_support
--      - pipeline_ci_evidence.subject_type ('competitor'|'our_company'|'our_solution'|'comparison'|'swot'|'general')
--      - pipeline_ci_workspaces.ambiguous_discovery_flags (JSONB)
--      - pipeline_ci_snapshots.{our_company_profile_snapshot, our_solution_profile_snapshot, competitive_swot_snapshot}
--   3. Attach sync_pipeline_ci_record_fields() triggers, zero-anon grants, and UOAM RLS policies.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. OUR COMPANY PROFILE (OPPORTUNITY-SCOPED, CI-P09)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pipeline_ci_our_company_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,
  pipeline_id TEXT NOT NULL UNIQUE REFERENCES public.pipeline_opportunities(pipeline_id) ON DELETE CASCADE,

  company_name TEXT,
  official_website TEXT,
  company_overview TEXT,
  known_aliases JSONB NOT NULL DEFAULT '[]'::jsonb,

  -- 10 structured company dimensions + synthesized company intelligence
  profile_dimensions JSONB NOT NULL DEFAULT '{}'::jsonb,
  key_capabilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  potential_company_strengths JSONB NOT NULL DEFAULT '[]'::jsonb,
  potential_company_limitations JSONB NOT NULL DEFAULT '[]'::jsonb,
  opportunity_relevance JSONB NOT NULL DEFAULT '[]'::jsonb,
  validation_requirements JSONB NOT NULL DEFAULT '[]'::jsonb,

  overall_completeness TEXT NOT NULL DEFAULT 'Insufficient' CHECK (
    overall_completeness IN ('Comprehensive', 'Substantial', 'Partial', 'Limited', 'Insufficient')
  ),
  overall_confidence SMALLINT CHECK (overall_confidence IS NULL OR (overall_confidence BETWEEN 1 AND 5)),
  generation_status TEXT NOT NULL DEFAULT 'Not Generated' CHECK (
    generation_status IN ('Not Generated', 'Generating', 'Generated', 'Partial', 'Failed')
  ),
  review_status TEXT NOT NULL DEFAULT 'Not Started' CHECK (
    review_status IN (
      'Not Started',
      'Initial Information Entered',
      'AI Generated',
      'User Reviewed',
      'User Approved',
      'Requires Review'
    )
  ),

  pending_ai_draft JSONB,
  draft_generated_at TIMESTAMPTZ,
  evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  user_edits JSONB NOT NULL DEFAULT '{}'::jsonb,
  prompt_version TEXT,
  model_used TEXT,
  generated_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pipe_ci_our_company_org_owner
  ON public.pipeline_ci_our_company_profiles(org_id, owner_membership_id);

-- ------------------------------------------------------------------------------
-- 2. OUR SOLUTION PROFILE (OPPORTUNITY-SCOPED, CI-P10)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pipeline_ci_our_solution_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,
  pipeline_id TEXT NOT NULL UNIQUE REFERENCES public.pipeline_opportunities(pipeline_id) ON DELETE CASCADE,

  solution_name TEXT,
  solution_category TEXT,
  solution_category_code TEXT,
  solution_description TEXT,
  target_industry_segment TEXT,
  target_industry_id TEXT,
  known_aliases JSONB NOT NULL DEFAULT '[]'::jsonb,

  -- 12 structured solution dimensions + synthesized solution intelligence
  profile_dimensions JSONB NOT NULL DEFAULT '{}'::jsonb,
  customer_requirement_coverage JSONB NOT NULL DEFAULT '[]'::jsonb,
  business_value_proposition JSONB NOT NULL DEFAULT '[]'::jsonb,
  potential_differentiators JSONB NOT NULL DEFAULT '[]'::jsonb,
  known_limitations JSONB NOT NULL DEFAULT '[]'::jsonb,
  integration_dependencies JSONB NOT NULL DEFAULT '[]'::jsonb,
  validation_requirements JSONB NOT NULL DEFAULT '[]'::jsonb,

  overall_completeness TEXT NOT NULL DEFAULT 'Insufficient' CHECK (
    overall_completeness IN ('Comprehensive', 'Substantial', 'Partial', 'Limited', 'Insufficient')
  ),
  overall_confidence SMALLINT CHECK (overall_confidence IS NULL OR (overall_confidence BETWEEN 1 AND 5)),
  generation_status TEXT NOT NULL DEFAULT 'Not Generated' CHECK (
    generation_status IN ('Not Generated', 'Generating', 'Generated', 'Partial', 'Failed')
  ),
  review_status TEXT NOT NULL DEFAULT 'Not Started' CHECK (
    review_status IN (
      'Not Started',
      'Initial Information Entered',
      'AI Generated',
      'User Reviewed',
      'User Approved',
      'Requires Review'
    )
  ),

  pending_ai_draft JSONB,
  draft_generated_at TIMESTAMPTZ,
  evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  user_edits JSONB NOT NULL DEFAULT '{}'::jsonb,
  prompt_version TEXT,
  model_used TEXT,
  generated_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pipe_ci_our_solution_org_owner
  ON public.pipeline_ci_our_solution_profiles(org_id, owner_membership_id);

-- ------------------------------------------------------------------------------
-- 3. COMPETITIVE SWOT (OPPORTUNITY-SCOPED, TAB 5 ONLY, ISOLATED FROM pipeline_swot_results)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pipeline_ci_competitive_swots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,
  pipeline_id TEXT NOT NULL UNIQUE REFERENCES public.pipeline_opportunities(pipeline_id) ON DELETE CASCADE,

  version_number INTEGER NOT NULL DEFAULT 1 CHECK (version_number >= 1),
  analysis_completeness TEXT NOT NULL DEFAULT 'Partial' CHECK (
    analysis_completeness IN ('Comprehensive', 'Substantial', 'Partial', 'Limited', 'Insufficient')
  ),
  swot_findings JSONB NOT NULL DEFAULT '{"strengths":[],"weaknesses":[],"opportunities":[],"threats":[]}'::jsonb,
  strategic_response_mapping JSONB NOT NULL DEFAULT '{"SO":[],"WO":[],"ST":[],"WT":[]}'::jsonb,
  priority_findings JSONB NOT NULL DEFAULT '[]'::jsonb,
  critical_information_gaps JSONB NOT NULL DEFAULT '[]'::jsonb,
  overall_competitive_assessment TEXT,
  analytical_limitations JSONB NOT NULL DEFAULT '[]'::jsonb,
  user_edits JSONB NOT NULL DEFAULT '{}'::jsonb,

  ai_status TEXT NOT NULL DEFAULT 'Not Generated' CHECK (
    ai_status IN ('Not Generated', 'Generating', 'Generated', 'Partial', 'Failed')
  ),
  review_status TEXT NOT NULL DEFAULT 'AI Generated' CHECK (
    review_status IN ('AI Generated', 'User Reviewed', 'User Approved', 'Requires Review')
  ),
  staleness_status TEXT NOT NULL DEFAULT 'Current' CHECK (
    staleness_status IN ('Current', 'Requires Update')
  ),
  stale_reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  pending_ai_draft JSONB,
  draft_generated_at TIMESTAMPTZ,
  evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_fingerprint TEXT,
  prompt_version TEXT,
  model_used TEXT,
  generated_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pipe_ci_competitive_swots_org_owner
  ON public.pipeline_ci_competitive_swots(org_id, owner_membership_id);

-- ------------------------------------------------------------------------------
-- 4. ADDITIVE EXTENSIONS ON EXISTING CI TABLES
-- ------------------------------------------------------------------------------
-- 4A. Comparison criteria separation: Company-Level vs Solution-Level
ALTER TABLE public.pipeline_ci_comparison_criteria
  ADD COLUMN IF NOT EXISTS comparison_level TEXT NOT NULL DEFAULT 'solution' CHECK (
    comparison_level IN ('company', 'solution')
  );

ALTER TABLE public.pipeline_ci_comparison_criteria
  DROP CONSTRAINT IF EXISTS uq_pipe_ci_criteria_pipeline_key;

ALTER TABLE public.pipeline_ci_comparison_criteria
  DROP CONSTRAINT IF EXISTS uq_pipe_ci_criteria_pipeline_level_key;

ALTER TABLE public.pipeline_ci_comparison_criteria
  ADD CONSTRAINT uq_pipe_ci_criteria_pipeline_level_key
  UNIQUE (pipeline_id, comparison_level, dimension_key);

CREATE INDEX IF NOT EXISTS idx_pipe_ci_criteria_level
  ON public.pipeline_ci_comparison_criteria(pipeline_id, comparison_level, display_order);

-- Safely re-tag unedited legacy industry_expertise and service_support rows to 'company'
-- only when they were system defaults (is_custom = false) and have no conflicting 'company' row.
UPDATE public.pipeline_ci_comparison_criteria AS c
SET comparison_level = 'company',
    updated_at = NOW()
WHERE c.is_custom = false
  AND c.comparison_level = 'solution'
  AND c.dimension_key IN ('industry_expertise', 'service_support')
  AND NOT EXISTS (
    SELECT 1
    FROM public.pipeline_ci_comparison_criteria AS dup
    WHERE dup.pipeline_id = c.pipeline_id
      AND dup.comparison_level = 'company'
      AND dup.dimension_key = c.dimension_key
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.pipeline_ci_comparison_scores AS s
    WHERE s.criterion_id = c.id
      AND s.review_status = 'User Approved'
  );

-- 4B. Evidence subject_type taxonomy
ALTER TABLE public.pipeline_ci_evidence
  ADD COLUMN IF NOT EXISTS subject_type TEXT NOT NULL DEFAULT 'general' CHECK (
    subject_type IN ('competitor', 'our_company', 'our_solution', 'comparison', 'swot', 'general')
  );

CREATE INDEX IF NOT EXISTS idx_pipe_ci_evidence_subject_type
  ON public.pipeline_ci_evidence(pipeline_id, subject_type, created_at DESC);

-- 4C. Ambiguous own-entity discovery flags on CI workspace
ALTER TABLE public.pipeline_ci_workspaces
  ADD COLUMN IF NOT EXISTS ambiguous_discovery_flags JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 4D. Immutable historical CI snapshot extensions
ALTER TABLE public.pipeline_ci_snapshots
  ADD COLUMN IF NOT EXISTS our_company_profile_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS our_solution_profile_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS competitive_swot_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb;

-- ------------------------------------------------------------------------------
-- 5. ATTACH PARENT-DERIVED OWNERSHIP TRIGGERS & ZERO-ANON UOAM RLS POLICIES
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'pipeline_ci_our_company_profiles',
    'pipeline_ci_our_solution_profiles',
    'pipeline_ci_competitive_swots'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_sync_pipeline_ci_fields_%I ON public.%I;', v_tbl, v_tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_sync_pipeline_ci_fields_%I BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sync_pipeline_ci_record_fields();',
      v_tbl, v_tbl
    );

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
