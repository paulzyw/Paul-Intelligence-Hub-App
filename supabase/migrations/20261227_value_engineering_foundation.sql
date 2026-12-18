-- ==============================================================================
-- Migration: 20261227_value_engineering_foundation.sql
-- Module: RevOS Value Engineering Engine (Phase 2 — Database Schema, UOAMS/RLS,
--         Storage & Entitlement Quota Enforcement)
-- References:
--   - RevOS Value Engineering Technical Design Specification v1.0
--   - RevOS Value Engineering Implementation Master Prompt v1.0
--   - UOAMS Phase 1–4 & Quota Migrations (20261210–20261226)
-- Design Guarantees:
--   1. Zero Anonymous Access: anon revoked on all ve_* tables & functions.
--   2. Strict Organization Isolation & Hierarchy Visibility (UOAMS):
--      Zero cross-organization access and zero super_admin bypass on customer/VE records.
--   3. Reusable Platform Integration: reuses organizations, organization_memberships,
--      organization_units, record_access_shares, organization_subscriptions,
--      permissions, verify_revos_authorization(), and check_gemini_quota_access().
--   4. Immutable Audit & Version History: calculation runs (once completed) and
--      approved business case versions are protected against silent mutation.
--   5. ENT-005 Quota Enforcement: ve_business_case_quantity_used counts ALL
--      public.ve_business_cases rows under the organization (active + archived).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. EXTEND UOAMS PERMISSIONS & RECORD ACCESS SHARES FOR VALUE ENGINEERING
-- ------------------------------------------------------------------------------
INSERT INTO public.permissions (permission_key, category, description)
VALUES (
  'engine.value_engineering.access',
  'engines',
  'Access Value Engineering engine'
)
ON CONFLICT (permission_key) DO NOTHING;

-- Grant engine.value_engineering.access to all V1 system roles (templates)
INSERT INTO public.organization_role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.organization_roles r
JOIN public.permissions p ON p.permission_key = 'engine.value_engineering.access'
WHERE r.organization_id IS NULL
  AND r.role_key IN ('org_owner', 'org_admin', 'dept_admin', 'manager', 'member')
ON CONFLICT DO NOTHING;

-- Also grant engine.value_engineering.access to any custom org roles that already hold engine permissions
INSERT INTO public.organization_role_permissions (role_id, permission_id)
SELECT DISTINCT orp.role_id, p_ve.id
FROM public.organization_role_permissions orp
JOIN public.permissions p_existing ON p_existing.id = orp.permission_id
JOIN public.permissions p_ve ON p_ve.permission_key = 'engine.value_engineering.access'
WHERE p_existing.permission_key LIKE 'engine.%.access'
ON CONFLICT DO NOTHING;

-- Extend record_access_shares.resource_type CHECK constraint to include 've_project'
DO $$
DECLARE
  v_con RECORD;
BEGIN
  IF to_regclass('public.record_access_shares') IS NOT NULL THEN
    FOR v_con IN
      SELECT c.conname
      FROM pg_constraint c
      JOIN pg_class t ON c.conrelid = t.oid
      JOIN pg_namespace n ON t.relnamespace = n.oid
      WHERE n.nspname = 'public'
        AND t.relname = 'record_access_shares'
        AND c.contype = 'c'
        AND pg_get_constraintdef(c.oid) ILIKE '%resource_type%'
    LOOP
      EXECUTE format(
        'ALTER TABLE public.record_access_shares DROP CONSTRAINT IF EXISTS %I;',
        v_con.conname
      );
    END LOOP;

    ALTER TABLE public.record_access_shares
      ADD CONSTRAINT record_access_shares_resource_type_check
      CHECK (
        resource_type IN (
          'gtmos_strategy',
          'mql_campaign',
          'mql_lead',
          'opportunity',
          'pipeline_opportunity',
          'ri_analysis_run',
          've_project'
        )
      );
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 2. CORE VE PROJECT & CONTEXT SNAPSHOT TABLES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ve_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  project_name TEXT NOT NULL,
  customer_organization_name TEXT NOT NULL,
  customer_organization_reference TEXT,
  project_description TEXT NOT NULL DEFAULT '',
  project_objective TEXT NOT NULL DEFAULT '',
  customer_background TEXT NOT NULL DEFAULT '',

  primary_opportunity_id UUID,
  primary_opportunity_source TEXT CHECK (
    primary_opportunity_source IS NULL
    OR primary_opportunity_source IN ('opportunities', 'pipeline_opportunities')
  ),
  opportunity_context JSONB NOT NULL DEFAULT '{}'::jsonb,

  -- Foundational 3D Classification IDs (aligned with /src/config/value-engineering)
  customer_business_segment_id TEXT NOT NULL DEFAULT 'not_yet_determined',
  secondary_segment_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  solution_engagement_motion_id TEXT NOT NULL DEFAULT 'not_yet_determined',
  customer_growth_motion_id TEXT NOT NULL DEFAULT 'not_yet_determined',
  primary_solution_category_id TEXT NOT NULL DEFAULT 'not_yet_determined',
  secondary_solution_category_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  classification_status TEXT NOT NULL DEFAULT 'incomplete' CHECK (
    classification_status IN ('incomplete', 'partial', 'ai_suggested', 'confirmed')
  ),
  classification_source TEXT NOT NULL DEFAULT 'manual' CHECK (
    classification_source IN ('manual', 'opportunity_prefill', 'ai_suggested', 'hybrid')
  ),
  configuration_version TEXT NOT NULL DEFAULT '1.0.0',

  current_phase TEXT NOT NULL DEFAULT 'PHASE_1' CHECK (
    current_phase IN ('PHASE_1', 'PHASE_2', 'PHASE_3', 'PHASE_4')
  ),
  workflow_status TEXT NOT NULL DEFAULT 'in_progress' CHECK (
    workflow_status IN ('draft', 'in_progress', 'ready_for_review', 'completed', 'archived')
  ),
  project_health TEXT NOT NULL DEFAULT 'on_track' CHECK (
    project_health IN ('on_track', 'attention_required', 'blocked', 'completed')
  ),
  current_context_version_id UUID,

  archived_at TIMESTAMPTZ,
  archived_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_projects_org_owner ON public.ve_projects(org_id, owner_membership_id);
CREATE INDEX IF NOT EXISTS idx_ve_projects_org_unit ON public.ve_projects(org_id, organizational_unit_id);
CREATE INDEX IF NOT EXISTS idx_ve_projects_created_by ON public.ve_projects(created_by);
CREATE INDEX IF NOT EXISTS idx_ve_projects_primary_opp ON public.ve_projects(primary_opportunity_id);
CREATE INDEX IF NOT EXISTS idx_ve_projects_archived ON public.ve_projects(org_id, archived_at);

CREATE TABLE IF NOT EXISTS public.ve_project_context_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL CHECK (version_number >= 1),
  context_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  classification_config_versions JSONB NOT NULL DEFAULT '{}'::jsonb,
  intelligence_config_versions JSONB NOT NULL DEFAULT '{}'::jsonb,
  completeness_status TEXT NOT NULL DEFAULT 'incomplete' CHECK (
    completeness_status IN ('incomplete', 'partial', 'complete', 'requires_review')
  ),
  changed_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  change_summary TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ve_context_snapshot_version UNIQUE (ve_project_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_ve_context_snapshots_project
  ON public.ve_project_context_snapshots(ve_project_id, version_number DESC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_ve_projects_current_context_version'
  ) THEN
    ALTER TABLE public.ve_projects
      ADD CONSTRAINT fk_ve_projects_current_context_version
      FOREIGN KEY (current_context_version_id)
      REFERENCES public.ve_project_context_snapshots(id)
      ON DELETE SET NULL;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 3. SOLUTION DEFINITION & CAPABILITY MAPPING TABLES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ve_solution_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  solution_name TEXT NOT NULL,
  vendor_name TEXT NOT NULL DEFAULT '',
  solution_description TEXT NOT NULL DEFAULT '',
  solution_category_id TEXT NOT NULL DEFAULT 'not_yet_determined',
  solution_form TEXT NOT NULL DEFAULT '',
  deployment_model TEXT NOT NULL DEFAULT '',
  expected_operational_improvements JSONB NOT NULL DEFAULT '[]'::jsonb,
  expected_business_benefits JSONB NOT NULL DEFAULT '[]'::jsonb,
  expected_business_value JSONB NOT NULL DEFAULT '{}'::jsonb,
  profile_status TEXT NOT NULL DEFAULT 'draft' CHECK (
    profile_status IN ('draft', 'in_review', 'confirmed', 'requires_review')
  ),
  version_number INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ve_solution_profile_project UNIQUE (ve_project_id)
);

CREATE INDEX IF NOT EXISTS idx_ve_solution_profiles_org_proj
  ON public.ve_solution_profiles(org_id, ve_project_id);

CREATE TABLE IF NOT EXISTS public.ve_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  evidence_name TEXT NOT NULL,
  evidence_description TEXT NOT NULL DEFAULT '',
  evidence_type TEXT NOT NULL DEFAULT 'customer_reported' CHECK (
    evidence_type IN (
      'verified_evidence',
      'customer_reported',
      'user_confirmed',
      'documented_solution_capability',
      'user_assumption',
      'external_benchmark',
      'ai_hypothesis',
      'unknown_unvalidated'
    )
  ),
  source_type TEXT NOT NULL DEFAULT 'manual_entry',
  source_reference TEXT,
  storage_path TEXT,
  original_file_name TEXT,
  mime_type TEXT,
  file_size_bytes BIGINT CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
  validation_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (
    validation_status IN ('unreviewed', 'requires_verification', 'validated', 'rejected', 'superseded')
  ),
  confidence_level TEXT NOT NULL DEFAULT 'unvalidated' CHECK (
    confidence_level IN ('high', 'medium', 'low', 'unvalidated')
  ),
  confidence_rationale TEXT NOT NULL DEFAULT '',
  workshop_id UUID,
  evidence_date DATE,
  entered_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  validated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  validated_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_evidence_org_proj ON public.ve_evidence(org_id, ve_project_id);
CREATE INDEX IF NOT EXISTS idx_ve_evidence_type_status ON public.ve_evidence(ve_project_id, evidence_type, validation_status);

CREATE TABLE IF NOT EXISTS public.ve_solution_capabilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  solution_profile_id UUID NOT NULL REFERENCES public.ve_solution_profiles(id) ON DELETE CASCADE,
  capability_name TEXT NOT NULL,
  capability_description TEXT NOT NULL DEFAULT '',
  functional_mechanism TEXT NOT NULL DEFAULT '',
  affected_business_process TEXT NOT NULL DEFAULT '',
  expected_operational_improvement TEXT NOT NULL DEFAULT '',
  validation_status TEXT NOT NULL DEFAULT 'user_provided' CHECK (
    validation_status IN (
      'user_provided',
      'documented',
      'customer_confirmed',
      'requires_verification',
      'not_supported',
      'excluded'
    )
  ),
  source_type TEXT NOT NULL DEFAULT 'user_provided',
  evidence_record_id UUID REFERENCES public.ve_evidence(id) ON DELETE SET NULL,
  ai_confidence TEXT DEFAULT 'unvalidated',
  reasoning_run_id UUID,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_solution_capabilities_proj
  ON public.ve_solution_capabilities(ve_project_id, solution_profile_id);

-- ------------------------------------------------------------------------------
-- 4. WORKFLOW STEPS, WORKSHOPS, QUESTIONS, RESPONSES & REPORTS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ve_workflow_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  step_number INTEGER NOT NULL CHECK (step_number >= 1 AND step_number <= 14),
  workflow_step_id TEXT NOT NULL,
  workflow_phase_id TEXT NOT NULL,
  step_name TEXT NOT NULL,
  workflow_status TEXT NOT NULL DEFAULT 'not_started' CHECK (
    workflow_status IN (
      'not_started',
      'in_progress',
      'ai_analysis_available',
      'requires_review',
      'requires_additional_evidence',
      'ready',
      'completed',
      'revisit_required',
      'not_applicable'
    )
  ),
  completion_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_reviewed_at TIMESTAMPTZ,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ve_workflow_step_proj UNIQUE (ve_project_id, workflow_step_id)
);

CREATE INDEX IF NOT EXISTS idx_ve_workflow_steps_proj
  ON public.ve_workflow_steps(ve_project_id, step_number);

CREATE TABLE IF NOT EXISTS public.ve_workshops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  workshop_type TEXT NOT NULL CHECK (
    workshop_type IN ('WS-01', 'WS-02', 'WS-03', 'WS-04', 'WS-05', 'WS-06')
  ),
  workshop_name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (
    status IN ('not_started', 'in_progress', 'requires_review', 'completed')
  ),
  questionnaire_completion NUMERIC NOT NULL DEFAULT 0 CHECK (
    questionnaire_completion >= 0 AND questionnaire_completion <= 100
  ),
  evidence_completeness TEXT NOT NULL DEFAULT 'insufficient',
  critical_gap_count INTEGER NOT NULL DEFAULT 0,
  analytical_readiness TEXT NOT NULL DEFAULT 'not_ready',
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ve_workshop_proj_type UNIQUE (ve_project_id, workshop_type)
);

CREATE INDEX IF NOT EXISTS idx_ve_workshops_proj ON public.ve_workshops(ve_project_id, workshop_type);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_ve_evidence_workshop_id'
  ) THEN
    ALTER TABLE public.ve_evidence
      ADD CONSTRAINT fk_ve_evidence_workshop_id
      FOREIGN KEY (workshop_id) REFERENCES public.ve_workshops(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.ve_workshop_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  workshop_id UUID NOT NULL REFERENCES public.ve_workshops(id) ON DELETE CASCADE,
  question_code TEXT,
  question_text TEXT NOT NULL,
  question_description TEXT NOT NULL DEFAULT '',
  question_type TEXT NOT NULL DEFAULT 'text',
  question_level TEXT NOT NULL DEFAULT 'standard' CHECK (
    question_level IN ('standard', 'contextual', 'ai_follow_up')
  ),
  source_config_id TEXT,
  source_config_version TEXT,
  generated_by_reasoning_run_id UUID,
  is_required BOOLEAN NOT NULL DEFAULT false,
  display_order INTEGER NOT NULL DEFAULT 0,
  question_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'answered', 'dismissed', 'archived')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_workshop_questions_ws
  ON public.ve_workshop_questions(workshop_id, display_order);

CREATE TABLE IF NOT EXISTS public.ve_workshop_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  workshop_id UUID NOT NULL REFERENCES public.ve_workshops(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.ve_workshop_questions(id) ON DELETE CASCADE,
  response_text TEXT,
  response_value JSONB,
  response_status TEXT NOT NULL DEFAULT 'draft' CHECK (
    response_status IN ('draft', 'submitted', 'confirmed', 'requires_clarification')
  ),
  entered_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ve_workshop_response UNIQUE (workshop_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_ve_workshop_responses_ws
  ON public.ve_workshop_responses(workshop_id, question_id);

CREATE TABLE IF NOT EXISTS public.ve_workshop_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  workshop_id UUID NOT NULL REFERENCES public.ve_workshops(id) ON DELETE CASCADE,
  reasoning_run_id UUID,
  report_version INTEGER NOT NULL DEFAULT 1,
  report_content JSONB NOT NULL DEFAULT '{}'::jsonb,
  review_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (
    review_status IN ('pending_review', 'accepted', 'edited', 'rejected', 'superseded')
  ),
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ve_workshop_report_ver UNIQUE (workshop_id, report_version)
);

CREATE TABLE IF NOT EXISTS public.ve_evidence_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  evidence_id UUID NOT NULL REFERENCES public.ve_evidence(id) ON DELETE CASCADE,
  related_object_type TEXT NOT NULL CHECK (
    related_object_type IN (
      'workshop_response',
      'solution_capability',
      'business_problem',
      'root_cause',
      'business_impact',
      'value_driver',
      'value_hypothesis',
      'kpi_baseline',
      'assumption',
      'benefit_stream',
      'cost_stream',
      'realization_measurement'
    )
  ),
  related_object_id UUID NOT NULL,
  relationship_type TEXT NOT NULL DEFAULT 'supports' CHECK (
    relationship_type IN ('supports', 'contradicts', 'quantifies', 'validates', 'contextualizes')
  ),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ve_evidence_link UNIQUE (evidence_id, related_object_type, related_object_id, relationship_type)
);

CREATE INDEX IF NOT EXISTS idx_ve_evidence_links_proj_obj
  ON public.ve_evidence_links(ve_project_id, related_object_type, related_object_id);

-- ------------------------------------------------------------------------------
-- 5. ANALYTICAL, DIMENSION, VALUE DRIVER TREE, KPI & ASSUMPTION TABLES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ve_dimension_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  dimension_id TEXT NOT NULL,
  relevant_subdimension_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  relevance_level TEXT NOT NULL DEFAULT 'medium' CHECK (
    relevance_level IN ('high', 'medium', 'low', 'excluded')
  ),
  priority_level TEXT NOT NULL DEFAULT 'medium' CHECK (
    priority_level IN ('high', 'medium', 'low')
  ),
  assessment_status TEXT NOT NULL DEFAULT 'not_assessed' CHECK (
    assessment_status IN (
      'not_assessed',
      'recommended',
      'selected',
      'under_investigation',
      'evidence_available',
      'analyzed',
      'validated',
      'excluded'
    )
  ),
  assessment_summary TEXT NOT NULL DEFAULT '',
  reasoning_run_id UUID,
  framework_version TEXT NOT NULL DEFAULT '1.0.0',
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ve_dimension_assessment UNIQUE (ve_project_id, dimension_id)
);

CREATE TABLE IF NOT EXISTS public.ve_business_problems (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  problem_name TEXT NOT NULL,
  problem_description TEXT NOT NULL DEFAULT '',
  affected_business_process TEXT NOT NULL DEFAULT '',
  dimension_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('critical', 'high', 'medium', 'low')),
  source_workshop_id UUID REFERENCES public.ve_workshops(id) ON DELETE SET NULL,
  confidence_level TEXT NOT NULL DEFAULT 'unvalidated' CHECK (
    confidence_level IN ('high', 'medium', 'low', 'unvalidated')
  ),
  validation_status TEXT NOT NULL DEFAULT 'ai_proposed' CHECK (
    validation_status IN ('ai_proposed', 'identified', 'customer_reported', 'evidence_available', 'confirmed', 'rejected')
  ),
  reasoning_run_id UUID,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_business_problems_proj ON public.ve_business_problems(ve_project_id);

CREATE TABLE IF NOT EXISTS public.ve_root_causes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  business_problem_id UUID NOT NULL REFERENCES public.ve_business_problems(id) ON DELETE CASCADE,
  root_cause_name TEXT NOT NULL,
  root_cause_description TEXT NOT NULL DEFAULT '',
  cause_category TEXT NOT NULL DEFAULT 'process',
  supporting_evidence_summary TEXT NOT NULL DEFAULT '',
  contradictory_evidence_summary TEXT NOT NULL DEFAULT '',
  confidence_level TEXT NOT NULL DEFAULT 'unvalidated' CHECK (
    confidence_level IN ('high', 'medium', 'low', 'unvalidated')
  ),
  validation_status TEXT NOT NULL DEFAULT 'ai_proposed' CHECK (
    validation_status IN ('ai_proposed', 'under_investigation', 'confirmed', 'rejected', 'superseded')
  ),
  reasoning_run_id UUID,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_root_causes_proj_prob ON public.ve_root_causes(ve_project_id, business_problem_id);

CREATE TABLE IF NOT EXISTS public.ve_business_impacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  business_problem_id UUID NOT NULL REFERENCES public.ve_business_problems(id) ON DELETE CASCADE,
  root_cause_id UUID REFERENCES public.ve_root_causes(id) ON DELETE SET NULL,
  impact_name TEXT NOT NULL,
  impact_description TEXT NOT NULL DEFAULT '',
  impact_type TEXT NOT NULL CHECK (
    impact_type IN ('operational', 'financial', 'customer', 'risk', 'strategic', 'environmental')
  ),
  related_dimension_id TEXT,
  related_kpi_id TEXT,
  impact_value JSONB NOT NULL DEFAULT '{}'::jsonb,
  confidence_level TEXT NOT NULL DEFAULT 'unvalidated' CHECK (
    confidence_level IN ('high', 'medium', 'low', 'unvalidated')
  ),
  validation_status TEXT NOT NULL DEFAULT 'ai_proposed' CHECK (
    validation_status IN ('ai_proposed', 'under_review', 'confirmed', 'rejected')
  ),
  reasoning_run_id UUID,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_business_impacts_proj ON public.ve_business_impacts(ve_project_id, business_problem_id);

CREATE TABLE IF NOT EXISTS public.ve_value_drivers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  value_driver_code TEXT NOT NULL,
  value_driver_name TEXT NOT NULL,
  value_driver_description TEXT NOT NULL DEFAULT '',
  driver_family_id TEXT,
  parent_value_driver_id UUID REFERENCES public.ve_value_drivers(id) ON DELETE SET NULL,
  related_dimension_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  driver_category TEXT,
  calculation_method_id TEXT,
  validation_status TEXT NOT NULL DEFAULT 'ai_proposed' CHECK (
    validation_status IN ('ai_proposed', 'under_review', 'confirmed', 'rejected')
  ),
  reasoning_run_id UUID,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_value_drivers_proj ON public.ve_value_drivers(ve_project_id, value_driver_code);

CREATE TABLE IF NOT EXISTS public.ve_solution_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  business_problem_id UUID REFERENCES public.ve_business_problems(id) ON DELETE CASCADE,
  root_cause_id UUID REFERENCES public.ve_root_causes(id) ON DELETE SET NULL,
  solution_capability_id UUID NOT NULL REFERENCES public.ve_solution_capabilities(id) ON DELETE CASCADE,
  operational_improvement TEXT NOT NULL DEFAULT '',
  value_driver_id UUID REFERENCES public.ve_value_drivers(id) ON DELETE SET NULL,
  expected_benefit_summary TEXT NOT NULL DEFAULT '',
  mapping_status TEXT NOT NULL DEFAULT 'proposed' CHECK (
    mapping_status IN (
      'proposed',
      'directly_addressed',
      'partially_addressed',
      'indirectly_influenced',
      'not_addressed',
      'requires_validation',
      'rejected'
    )
  ),
  reasoning_run_id UUID,
  user_confirmed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  confirmed_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_solution_mappings_proj ON public.ve_solution_mappings(ve_project_id, solution_capability_id);

CREATE TABLE IF NOT EXISTS public.ve_value_driver_relationships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  source_object_type TEXT NOT NULL CHECK (
    source_object_type IN (
      'business_problem',
      'root_cause',
      'solution_capability',
      'operational_improvement',
      'value_driver',
      'benefit_stream'
    )
  ),
  source_object_id UUID NOT NULL,
  target_object_type TEXT NOT NULL CHECK (
    target_object_type IN (
      'root_cause',
      'solution_capability',
      'operational_improvement',
      'value_driver',
      'benefit_stream',
      'non_financial_benefit'
    )
  ),
  target_object_id UUID NOT NULL,
  relationship_type TEXT NOT NULL DEFAULT 'drives',
  relationship_status TEXT NOT NULL DEFAULT 'proposed' CHECK (
    relationship_status IN ('proposed', 'confirmed', 'requires_validation', 'rejected')
  ),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ve_vd_relationship UNIQUE (
    ve_project_id,
    source_object_type,
    source_object_id,
    target_object_type,
    target_object_id
  )
);

CREATE INDEX IF NOT EXISTS idx_ve_vd_relationships_proj ON public.ve_value_driver_relationships(ve_project_id);

CREATE TABLE IF NOT EXISTS public.ve_value_hypotheses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  hypothesis_title TEXT NOT NULL,
  hypothesis_statement TEXT NOT NULL DEFAULT '',
  business_problem_id UUID REFERENCES public.ve_business_problems(id) ON DELETE SET NULL,
  root_cause_id UUID REFERENCES public.ve_root_causes(id) ON DELETE SET NULL,
  solution_capability_id UUID REFERENCES public.ve_solution_capabilities(id) ON DELETE SET NULL,
  value_driver_id UUID REFERENCES public.ve_value_drivers(id) ON DELETE SET NULL,
  related_kpi_id TEXT,
  expected_improvement JSONB NOT NULL DEFAULT '{}'::jsonb,
  required_assumptions JSONB NOT NULL DEFAULT '[]'::jsonb,
  confidence_level TEXT NOT NULL DEFAULT 'unvalidated' CHECK (
    confidence_level IN ('high', 'medium', 'low', 'unvalidated')
  ),
  validation_status TEXT NOT NULL DEFAULT 'ai_proposed' CHECK (
    validation_status IN ('ai_proposed', 'under_review', 'confirmed', 'rejected')
  ),
  review_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (
    review_status IN ('pending_review', 'accepted', 'edited', 'rejected')
  ),
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  reasoning_run_id UUID,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_value_hypotheses_proj ON public.ve_value_hypotheses(ve_project_id);

CREATE TABLE IF NOT EXISTS public.ve_baselines_kpis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  kpi_code TEXT,
  kpi_name TEXT NOT NULL,
  definition TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT 'count',
  measurement_period TEXT NOT NULL DEFAULT 'annual',
  directionality TEXT NOT NULL DEFAULT 'increase_is_better' CHECK (
    directionality IN ('increase_is_better', 'decrease_is_better', 'target_range', 'context_dependent')
  ),
  baseline_value NUMERIC,
  target_value NUMERIC,
  actual_value NUMERIC,
  currency_code TEXT,
  evidence_record_id UUID REFERENCES public.ve_evidence(id) ON DELETE SET NULL,
  validation_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (
    validation_status IN ('unreviewed', 'requires_verification', 'validated', 'rejected')
  ),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_baselines_kpis_proj ON public.ve_baselines_kpis(ve_project_id);

CREATE TABLE IF NOT EXISTS public.ve_assumptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  assumption_name TEXT NOT NULL,
  assumption_description TEXT NOT NULL DEFAULT '',
  assumption_category TEXT NOT NULL DEFAULT 'operational',
  assumption_value JSONB NOT NULL DEFAULT '{}'::jsonb,
  unit TEXT,
  applicable_period TEXT,
  rationale TEXT NOT NULL DEFAULT '',
  evidence_record_id UUID REFERENCES public.ve_evidence(id) ON DELETE SET NULL,
  confidence_level TEXT NOT NULL DEFAULT 'unvalidated' CHECK (
    confidence_level IN ('high', 'medium', 'low', 'unvalidated')
  ),
  validation_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (
    validation_status IN ('unreviewed', 'requires_verification', 'validated', 'rejected')
  ),
  sensitivity_importance TEXT NOT NULL DEFAULT 'medium' CHECK (
    sensitivity_importance IN ('high', 'medium', 'low')
  ),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_assumptions_proj ON public.ve_assumptions(ve_project_id);

-- ------------------------------------------------------------------------------
-- 6. DETERMINISTIC FINANCIAL MODELING & IMMUTABLE CALCULATION RUNS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ve_financial_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  model_name TEXT NOT NULL,
  reporting_currency TEXT NOT NULL DEFAULT 'USD',
  analysis_period_count INTEGER NOT NULL DEFAULT 3 CHECK (analysis_period_count >= 1 AND analysis_period_count <= 120),
  analysis_period_unit TEXT NOT NULL DEFAULT 'year' CHECK (analysis_period_unit IN ('year', 'month')),
  annual_discount_rate NUMERIC NOT NULL DEFAULT 0.095 CHECK (annual_discount_rate >= 0 AND annual_discount_rate <= 1),
  cash_flow_timing TEXT NOT NULL DEFAULT 'end_of_period' CHECK (cash_flow_timing IN ('end_of_period', 'start_of_period')),
  price_basis TEXT NOT NULL DEFAULT 'constant_price',
  tax_basis TEXT NOT NULL DEFAULT 'pre_tax',
  model_status TEXT NOT NULL DEFAULT 'draft' CHECK (
    model_status IN ('draft', 'ready', 'calculated', 'stale', 'approved')
  ),
  current_version INTEGER NOT NULL DEFAULT 1,
  latest_calculation_run_id UUID,
  financial_config_version TEXT NOT NULL DEFAULT '1.0.0',
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ve_financial_model_project UNIQUE (ve_project_id)
);

CREATE TABLE IF NOT EXISTS public.ve_benefit_streams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  financial_model_id UUID NOT NULL REFERENCES public.ve_financial_models(id) ON DELETE CASCADE,
  benefit_name TEXT NOT NULL,
  benefit_description TEXT NOT NULL DEFAULT '',
  benefit_type TEXT NOT NULL CHECK (
    benefit_type IN ('BT-01', 'BT-02', 'BT-03', 'BT-04', 'BT-05', 'BT-06', 'BT-07', 'BT-08', 'BT-09', 'BT-10', 'BT-11')
  ),
  value_driver_id UUID REFERENCES public.ve_value_drivers(id) ON DELETE SET NULL,
  hypothesis_id UUID REFERENCES public.ve_value_hypotheses(id) ON DELETE SET NULL,
  calculation_method_id TEXT NOT NULL,
  calculation_inputs JSONB NOT NULL DEFAULT '{}'::jsonb,
  full_run_rate_value NUMERIC NOT NULL DEFAULT 0,
  currency_code TEXT NOT NULL DEFAULT 'USD',
  start_period INTEGER NOT NULL DEFAULT 1 CHECK (start_period >= 0),
  duration_periods INTEGER CHECK (duration_periods IS NULL OR duration_periods >= 1),
  recurrence_type TEXT NOT NULL DEFAULT 'recurring' CHECK (
    recurrence_type IN ('one_time', 'recurring', 'milestone')
  ),
  ramp_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  dependency_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  assumption_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  overlap_group_id UUID,
  overlap_status TEXT NOT NULL DEFAULT 'none' CHECK (
    overlap_status IN ('none', 'potential_overlap', 'reconciled', 'excluded')
  ),
  validation_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (
    validation_status IN ('unreviewed', 'requires_verification', 'validated', 'excluded')
  ),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_benefit_streams_model ON public.ve_benefit_streams(financial_model_id, is_active);

CREATE TABLE IF NOT EXISTS public.ve_cost_streams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  financial_model_id UUID NOT NULL REFERENCES public.ve_financial_models(id) ON DELETE CASCADE,
  cost_name TEXT NOT NULL,
  cost_description TEXT NOT NULL DEFAULT '',
  cost_category TEXT NOT NULL CHECK (cost_category IN ('initial_investment', 'recurring_cost')),
  cost_type TEXT NOT NULL,
  amount NUMERIC NOT NULL DEFAULT 0 CHECK (amount >= 0),
  currency_code TEXT NOT NULL DEFAULT 'USD',
  start_period INTEGER NOT NULL DEFAULT 0 CHECK (start_period >= 0),
  duration_periods INTEGER CHECK (duration_periods IS NULL OR duration_periods >= 1),
  recurrence_type TEXT NOT NULL DEFAULT 'one_time' CHECK (recurrence_type IN ('one_time', 'recurring')),
  cost_attribution TEXT NOT NULL DEFAULT 'vendor_and_implementation',
  assumption_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  validation_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (
    validation_status IN ('unreviewed', 'requires_verification', 'validated', 'excluded')
  ),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_cost_streams_model ON public.ve_cost_streams(financial_model_id, is_active);

CREATE TABLE IF NOT EXISTS public.ve_financial_scenarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  financial_model_id UUID NOT NULL REFERENCES public.ve_financial_models(id) ON DELETE CASCADE,
  scenario_name TEXT NOT NULL,
  scenario_type TEXT NOT NULL CHECK (scenario_type IN ('conservative', 'base', 'upside')),
  scenario_assumptions JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ve_financial_scenario_type UNIQUE (financial_model_id, scenario_type)
);

CREATE TABLE IF NOT EXISTS public.ve_financial_calculation_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  financial_model_id UUID NOT NULL REFERENCES public.ve_financial_models(id) ON DELETE CASCADE,
  run_number INTEGER NOT NULL CHECK (run_number >= 1),
  model_version INTEGER NOT NULL DEFAULT 1,
  calculation_engine_version TEXT NOT NULL DEFAULT '1.0.0',
  financial_config_version TEXT NOT NULL DEFAULT '1.0.0',
  input_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  cash_flow_results JSONB NOT NULL DEFAULT '[]'::jsonb,
  metric_results JSONB NOT NULL DEFAULT '{}'::jsonb,
  scenario_results JSONB NOT NULL DEFAULT '{}'::jsonb,
  sensitivity_results JSONB NOT NULL DEFAULT '[]'::jsonb,
  validation_results JSONB NOT NULL DEFAULT '{}'::jsonb,
  calculation_status TEXT NOT NULL DEFAULT 'completed' CHECK (
    calculation_status IN ('pending', 'completed', 'completed_with_warnings', 'failed', 'stale')
  ),
  calculated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ve_calc_run_number UNIQUE (financial_model_id, run_number)
);

CREATE INDEX IF NOT EXISTS idx_ve_calc_runs_model ON public.ve_financial_calculation_runs(financial_model_id, run_number DESC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_ve_financial_models_latest_run'
  ) THEN
    ALTER TABLE public.ve_financial_models
      ADD CONSTRAINT fk_ve_financial_models_latest_run
      FOREIGN KEY (latest_calculation_run_id)
      REFERENCES public.ve_financial_calculation_runs(id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.ve_financial_sensitivities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  financial_model_id UUID NOT NULL REFERENCES public.ve_financial_models(id) ON DELETE CASCADE,
  calculation_run_id UUID NOT NULL REFERENCES public.ve_financial_calculation_runs(id) ON DELETE CASCADE,
  variable_code TEXT NOT NULL,
  variable_name TEXT NOT NULL,
  test_values JSONB NOT NULL DEFAULT '[]'::jsonb,
  result_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 7. BUSINESS CASES, EXECUTIVE COMMUNICATION & VALUE REALIZATION TABLES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ve_business_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  business_case_name TEXT NOT NULL,
  business_case_status TEXT NOT NULL DEFAULT 'draft' CHECK (
    business_case_status IN ('draft', 'in_review', 'approved', 'outdated', 'archived')
  ),
  current_version INTEGER NOT NULL DEFAULT 1,
  selected_calculation_run_id UUID REFERENCES public.ve_financial_calculation_runs(id) ON DELETE RESTRICT,
  output_template_version TEXT NOT NULL DEFAULT '1.0.0',
  executive_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  business_case_content JSONB NOT NULL DEFAULT '{}'::jsonb,
  generated_by_reasoning_run_id UUID,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  archived_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_business_cases_org_proj ON public.ve_business_cases(org_id, ve_project_id);
CREATE INDEX IF NOT EXISTS idx_ve_business_cases_created_by ON public.ve_business_cases(created_by);

CREATE TABLE IF NOT EXISTS public.ve_business_case_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  business_case_id UUID NOT NULL REFERENCES public.ve_business_cases(id) ON DELETE RESTRICT,
  version_number INTEGER NOT NULL CHECK (version_number >= 1),
  content_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  selected_calculation_run_id UUID REFERENCES public.ve_financial_calculation_runs(id) ON DELETE RESTRICT,
  source_analysis_versions JSONB NOT NULL DEFAULT '{}'::jsonb,
  configuration_versions JSONB NOT NULL DEFAULT '{}'::jsonb,
  version_status TEXT NOT NULL DEFAULT 'draft' CHECK (
    version_status IN ('draft', 'approved', 'superseded', 'archived')
  ),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ve_bc_version UNIQUE (business_case_id, version_number)
);

CREATE TABLE IF NOT EXISTS public.ve_executive_communications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  business_case_id UUID REFERENCES public.ve_business_cases(id) ON DELETE SET NULL,
  calculation_run_id UUID REFERENCES public.ve_financial_calculation_runs(id) ON DELETE SET NULL,
  target_audience TEXT NOT NULL CHECK (
    target_audience IN ('CEO', 'CFO', 'COO', 'CIO_CTO', 'BUSINESS_UNIT_LEADER', 'OTHER')
  ),
  communication_objective TEXT NOT NULL DEFAULT '',
  narrative_content JSONB NOT NULL DEFAULT '{}'::jsonb,
  reasoning_run_id UUID,
  version_number INTEGER NOT NULL DEFAULT 1,
  review_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (
    review_status IN ('pending_review', 'accepted', 'edited', 'rejected')
  ),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ve_realization_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  business_case_id UUID REFERENCES public.ve_business_cases(id) ON DELETE SET NULL,
  plan_name TEXT NOT NULL,
  plan_status TEXT NOT NULL DEFAULT 'draft' CHECK (
    plan_status IN ('draft', 'active', 'in_execution', 'completed', 'archived')
  ),
  plan_content JSONB NOT NULL DEFAULT '{}'::jsonb,
  version_number INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ve_realization_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  realization_plan_id UUID NOT NULL REFERENCES public.ve_realization_plans(id) ON DELETE CASCADE,
  activity_name TEXT NOT NULL,
  activity_description TEXT NOT NULL DEFAULT '',
  related_value_driver_id UUID REFERENCES public.ve_value_drivers(id) ON DELETE SET NULL,
  related_benefit_stream_id UUID REFERENCES public.ve_benefit_streams(id) ON DELETE SET NULL,
  related_solution_capability_id UUID REFERENCES public.ve_solution_capabilities(id) ON DELETE SET NULL,
  process_change_summary TEXT NOT NULL DEFAULT '',
  owner_name TEXT NOT NULL DEFAULT '',
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  start_date DATE,
  due_date DATE,
  expected_realization_date DATE,
  milestone BOOLEAN NOT NULL DEFAULT false,
  activity_status TEXT NOT NULL DEFAULT 'planned' CHECK (
    activity_status IN ('planned', 'in_progress', 'at_risk', 'completed', 'blocked')
  ),
  measurement_frequency TEXT NOT NULL DEFAULT 'monthly',
  dependencies JSONB NOT NULL DEFAULT '[]'::jsonb,
  risks JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ve_realization_measurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  realization_activity_id UUID REFERENCES public.ve_realization_activities(id) ON DELETE CASCADE,
  benefit_stream_id UUID REFERENCES public.ve_benefit_streams(id) ON DELETE SET NULL,
  kpi_baseline_id UUID REFERENCES public.ve_baselines_kpis(id) ON DELETE SET NULL,
  measurement_date DATE NOT NULL DEFAULT CURRENT_DATE,
  measurement_period TEXT NOT NULL,
  target_value NUMERIC,
  actual_value NUMERIC,
  currency_code TEXT,
  measurement_evidence_id UUID REFERENCES public.ve_evidence(id) ON DELETE SET NULL,
  measurement_notes TEXT NOT NULL DEFAULT '',
  recorded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 8. AI REASONING AUDIT & CHANGE IMPACT FLAGS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ve_ai_reasoning_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  reasoning_component_id TEXT NOT NULL,
  model_provider TEXT NOT NULL DEFAULT 'google_gemini',
  model_identifier TEXT NOT NULL DEFAULT 'gemini-3.1-flash-lite',
  prompt_version TEXT NOT NULL DEFAULT '1.0',
  output_schema_version TEXT NOT NULL DEFAULT '1.0',
  context_version_id UUID REFERENCES public.ve_project_context_snapshots(id) ON DELETE SET NULL,
  configuration_versions JSONB NOT NULL DEFAULT '{}'::jsonb,
  evidence_reference_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  input_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_payload JSONB,
  output_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    output_status IN ('pending', 'completed', 'failed', 'validation_failed')
  ),
  review_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (
    review_status IN ('pending_review', 'accepted', 'edited', 'rejected', 'superseded')
  ),
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  token_usage JSONB NOT NULL DEFAULT '{}'::jsonb,
  ai_credit_usage NUMERIC,
  initiated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  error_details JSONB
);

CREATE INDEX IF NOT EXISTS idx_ve_ai_reasoning_runs_proj
  ON public.ve_ai_reasoning_runs(ve_project_id, reasoning_component_id, started_at DESC);

CREATE TABLE IF NOT EXISTS public.ve_impact_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ve_project_id UUID NOT NULL REFERENCES public.ve_projects(id) ON DELETE CASCADE,
  source_object_type TEXT NOT NULL,
  source_object_id UUID NOT NULL,
  change_type TEXT NOT NULL,
  change_summary TEXT NOT NULL,
  affected_object_type TEXT NOT NULL,
  affected_object_id UUID,
  severity TEXT NOT NULL DEFAULT 'review_required' CHECK (
    severity IN ('info', 'review_required', 'critical')
  ),
  flag_status TEXT NOT NULL DEFAULT 'open' CHECK (
    flag_status IN ('open', 'acknowledged', 'resolved', 'dismissed')
  ),
  resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ve_impact_flags_proj_status
  ON public.ve_impact_flags(ve_project_id, flag_status);

-- ------------------------------------------------------------------------------
-- 9. IMMUTABILITY & INTEGRITY TRIGGERS
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ve_guard_immutable_records()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_TABLE_NAME = 've_financial_calculation_runs' THEN
    IF OLD.calculation_status IN ('completed', 'completed_with_warnings', 'stale') THEN
      -- Allow only marking a historical run as 'stale' without modifying snapshots/results
      IF NEW.calculation_status = 'stale'
         AND NEW.input_snapshot IS NOT DISTINCT FROM OLD.input_snapshot
         AND NEW.cash_flow_results IS NOT DISTINCT FROM OLD.cash_flow_results
         AND NEW.metric_results IS NOT DISTINCT FROM OLD.metric_results
         AND NEW.scenario_results IS NOT DISTINCT FROM OLD.scenario_results
         AND NEW.sensitivity_results IS NOT DISTINCT FROM OLD.sensitivity_results THEN
        RETURN NEW;
      END IF;
      RAISE EXCEPTION 'VE_VERSION_CONFLICT: Completed calculation runs are immutable; create a new run instead.';
    END IF;
  ELSIF TG_TABLE_NAME = 've_business_case_versions' THEN
    IF OLD.version_status = 'approved' THEN
      -- Allow transitioning status from approved -> superseded/archived without modifying snapshot content
      IF NEW.version_status IN ('superseded', 'archived')
         AND NEW.content_snapshot IS NOT DISTINCT FROM OLD.content_snapshot
         AND NEW.selected_calculation_run_id IS NOT DISTINCT FROM OLD.selected_calculation_run_id THEN
        RETURN NEW;
      END IF;
      RAISE EXCEPTION 'VE_VERSION_CONFLICT: Approved business case versions are immutable; create a new version instead.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ve_guard_immutable_calc_runs ON public.ve_financial_calculation_runs;
CREATE TRIGGER trg_ve_guard_immutable_calc_runs
  BEFORE UPDATE ON public.ve_financial_calculation_runs
  FOR EACH ROW EXECUTE FUNCTION public.ve_guard_immutable_records();

DROP TRIGGER IF EXISTS trg_ve_guard_immutable_bc_versions ON public.ve_business_case_versions;
CREATE TRIGGER trg_ve_guard_immutable_bc_versions
  BEFORE UPDATE ON public.ve_business_case_versions
  FOR EACH ROW EXECUTE FUNCTION public.ve_guard_immutable_records();

-- Sync org_id / owner_membership_id / unit & protect ve_projects direct updates via UOAMS helpers
DROP TRIGGER IF EXISTS trg_sync_org_defaults_ve_projects ON public.ve_projects;
CREATE TRIGGER trg_sync_org_defaults_ve_projects
  BEFORE INSERT ON public.ve_projects
  FOR EACH ROW EXECUTE FUNCTION public.sync_revos_record_org_defaults();

DROP TRIGGER IF EXISTS trg_uoam_guard_update_ve_projects ON public.ve_projects;
CREATE TRIGGER trg_uoam_guard_update_ve_projects
  BEFORE UPDATE ON public.ve_projects
  FOR EACH ROW EXECUTE FUNCTION public.uoam_guard_record_update();

-- ------------------------------------------------------------------------------
-- 10. UOAMS ACCESS HELPERS & PER-TENANT ROW-LEVEL SECURITY (ALL 35 TABLES)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.uoam_can_access_ve_project(
  p_project_id UUID,
  p_access_mode TEXT DEFAULT 'view'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row RECORD;
BEGIN
  IF p_project_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT id, org_id, owner_membership_id, organizational_unit_id, created_by
  INTO v_row
  FROM public.ve_projects
  WHERE id = p_project_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  RETURN public.uoam_can_access_record(
    v_row.org_id,
    v_row.owner_membership_id,
    v_row.organizational_unit_id,
    v_row.created_by,
    've_project',
    v_row.id,
    p_access_mode
  );
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_can_access_ve_project(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.uoam_can_access_ve_project(UUID, TEXT) TO authenticated, service_role;

-- Upgrade share & reassign helpers cleanly to include 've_project' while preserving all existing resource types
CREATE OR REPLACE FUNCTION public.uoam_can_view_share_row(
  p_organization_id UUID,
  p_resource_type TEXT,
  p_resource_id UUID,
  p_target_membership_id UUID,
  p_granted_by_membership_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_caller_mem_id UUID;
BEGIN
  IF v_user_id IS NULL OR p_organization_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT om.id INTO v_caller_mem_id
  FROM public.organizations o
  JOIN public.organization_memberships om ON om.organization_id = o.id
  WHERE o.id = p_organization_id
    AND o.status = 'active'
    AND om.user_id = v_user_id
    AND om.status = 'active'
  LIMIT 1;

  IF v_caller_mem_id IS NULL THEN
    RETURN false;
  END IF;

  IF v_caller_mem_id = p_target_membership_id OR v_caller_mem_id = p_granted_by_membership_id THEN
    RETURN true;
  END IF;

  IF public.uoam_user_has_permission(p_organization_id, v_user_id, 'revenue_record.update_all') THEN
    RETURN true;
  END IF;

  IF p_resource_type = 'gtmos_strategy' THEN
    RETURN EXISTS (
      SELECT 1 FROM public.revos_gtmos_strategies r
      WHERE r.id = p_resource_id AND r.org_id = p_organization_id
        AND public.uoam_can_access_record(r.org_id, r.owner_membership_id, r.organizational_unit_id, r.creator_id, 'gtmos_strategy', r.id, 'view')
    );
  ELSIF p_resource_type = 'mql_campaign' THEN
    RETURN public.uoam_can_access_mql_campaign(p_resource_id, 'view');
  ELSIF p_resource_type = 'mql_lead' THEN
    RETURN public.uoam_can_access_mql_lead(p_resource_id, 'view');
  ELSIF p_resource_type = 'opportunity' THEN
    RETURN public.uoam_can_access_opportunity(p_resource_id, 'view');
  ELSIF p_resource_type = 'pipeline_opportunity' THEN
    RETURN EXISTS (
      SELECT 1 FROM public.pipeline_opportunities po
      WHERE po.id = p_resource_id AND po.org_id = p_organization_id
        AND public.uoam_can_access_record(po.org_id, po.owner_membership_id, po.organizational_unit_id, po.created_by, 'pipeline_opportunity', po.id, 'view')
    );
  ELSIF p_resource_type = 'ri_analysis_run' THEN
    RETURN public.uoam_can_access_ri_run(p_resource_id, 'view');
  ELSIF p_resource_type = 've_project' THEN
    RETURN EXISTS (
      SELECT 1 FROM public.ve_projects vp
      WHERE vp.id = p_resource_id AND vp.org_id = p_organization_id
        AND public.uoam_can_access_ve_project(vp.id, 'view')
    );
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.uoam_can_manage_share_row(
  p_organization_id UUID,
  p_resource_type TEXT,
  p_resource_id UUID,
  p_target_membership_id UUID,
  p_access_level TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_caller_mem_id UUID;
  v_target_active BOOLEAN := false;
  v_owner_mem_id UUID;
  v_created_by UUID;
  v_has_update_all BOOLEAN := false;
BEGIN
  IF v_user_id IS NULL OR p_organization_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT om.id INTO v_caller_mem_id
  FROM public.organizations o
  JOIN public.organization_memberships om ON om.organization_id = o.id
  WHERE o.id = p_organization_id
    AND o.status = 'active'
    AND om.user_id = v_user_id
    AND om.status = 'active'
  LIMIT 1;

  IF v_caller_mem_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.organization_memberships tm
    WHERE tm.id = p_target_membership_id
      AND tm.organization_id = p_organization_id
      AND tm.status = 'active'
  ) INTO v_target_active;

  IF NOT v_target_active THEN
    RETURN false;
  END IF;

  v_has_update_all := public.uoam_user_has_permission(p_organization_id, v_user_id, 'revenue_record.update_all');

  IF p_resource_type = 'gtmos_strategy' THEN
    SELECT r.owner_membership_id, r.creator_id INTO v_owner_mem_id, v_created_by
    FROM public.revos_gtmos_strategies r WHERE r.id = p_resource_id AND r.org_id = p_organization_id;
  ELSIF p_resource_type = 'mql_campaign' THEN
    SELECT r.owner_membership_id, r.created_by INTO v_owner_mem_id, v_created_by
    FROM public.mql_campaigns r WHERE r.id = p_resource_id AND r.org_id = p_organization_id;
  ELSIF p_resource_type = 'mql_lead' THEN
    SELECT r.owner_membership_id, r.created_by INTO v_owner_mem_id, v_created_by
    FROM public.mql_leads r WHERE r.id = p_resource_id AND r.org_id = p_organization_id;
  ELSIF p_resource_type = 'opportunity' THEN
    SELECT r.owner_membership_id, r.created_by INTO v_owner_mem_id, v_created_by
    FROM public.opportunities r WHERE r.id = p_resource_id AND r.org_id = p_organization_id;
  ELSIF p_resource_type = 'pipeline_opportunity' THEN
    SELECT r.owner_membership_id, r.created_by INTO v_owner_mem_id, v_created_by
    FROM public.pipeline_opportunities r WHERE r.id = p_resource_id AND r.org_id = p_organization_id;
  ELSIF p_resource_type = 'ri_analysis_run' THEN
    SELECT r.owner_membership_id, r.created_by INTO v_owner_mem_id, v_created_by
    FROM public.ri_analysis_runs r WHERE r.id = p_resource_id AND r.org_id = p_organization_id;
  ELSIF p_resource_type = 've_project' THEN
    SELECT r.owner_membership_id, r.created_by INTO v_owner_mem_id, v_created_by
    FROM public.ve_projects r WHERE r.id = p_resource_id AND r.org_id = p_organization_id;
  ELSE
    RETURN false;
  END IF;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF (v_owner_mem_id IS NOT NULL AND v_owner_mem_id = v_caller_mem_id)
     OR (v_owner_mem_id IS NULL AND v_created_by = v_user_id)
     OR v_has_update_all THEN
    RETURN public.uoam_user_has_permission(p_organization_id, v_user_id, 'revenue_record.share');
  END IF;

  IF p_access_level = 'view' THEN
    RETURN public.uoam_can_access_record(p_organization_id, v_owner_mem_id, NULL, v_created_by, p_resource_type, p_resource_id, 'view')
       AND public.uoam_user_has_permission(p_organization_id, v_user_id, 'revenue_record.share');
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.uoam_share_record(
  p_organization_id UUID,
  p_resource_type TEXT,
  p_resource_id UUID,
  p_target_membership_id UUID,
  p_access_level TEXT,
  p_granted_by_membership_id UUID
)
RETURNS public.record_access_shares
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.record_access_shares;
  v_exists BOOLEAN := false;
BEGIN
  IF p_access_level NOT IN ('view', 'edit') THEN
    RAISE EXCEPTION 'Invalid access_level "%". Must be view or edit.', p_access_level;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_memberships om
    WHERE om.id = p_target_membership_id
      AND om.organization_id = p_organization_id
      AND om.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Target membership must be an active member of the same organization.';
  END IF;

  IF p_resource_type = 'gtmos_strategy' THEN
    SELECT EXISTS (SELECT 1 FROM public.revos_gtmos_strategies WHERE id = p_resource_id AND org_id = p_organization_id) INTO v_exists;
  ELSIF p_resource_type = 'mql_campaign' THEN
    SELECT EXISTS (SELECT 1 FROM public.mql_campaigns WHERE id = p_resource_id AND org_id = p_organization_id) INTO v_exists;
  ELSIF p_resource_type = 'mql_lead' THEN
    SELECT EXISTS (SELECT 1 FROM public.mql_leads WHERE id = p_resource_id AND org_id = p_organization_id) INTO v_exists;
  ELSIF p_resource_type = 'opportunity' THEN
    SELECT EXISTS (SELECT 1 FROM public.opportunities WHERE id = p_resource_id AND org_id = p_organization_id) INTO v_exists;
  ELSIF p_resource_type = 'pipeline_opportunity' THEN
    SELECT EXISTS (SELECT 1 FROM public.pipeline_opportunities WHERE id = p_resource_id AND org_id = p_organization_id) INTO v_exists;
  ELSIF p_resource_type = 'ri_analysis_run' THEN
    SELECT EXISTS (SELECT 1 FROM public.ri_analysis_runs WHERE id = p_resource_id AND org_id = p_organization_id) INTO v_exists;
  ELSIF p_resource_type = 've_project' THEN
    SELECT EXISTS (SELECT 1 FROM public.ve_projects WHERE id = p_resource_id AND org_id = p_organization_id) INTO v_exists;
  ELSE
    RAISE EXCEPTION 'Unsupported share resource_type: %', p_resource_type;
  END IF;

  IF NOT v_exists THEN
    RAISE EXCEPTION 'Resource % (%) not found inside organization %.', p_resource_type, p_resource_id, p_organization_id;
  END IF;

  INSERT INTO public.record_access_shares (
    organization_id, resource_type, resource_id, target_membership_id, access_level, granted_by_membership_id, created_at, updated_at
  )
  VALUES (
    p_organization_id, p_resource_type, p_resource_id, p_target_membership_id, p_access_level, p_granted_by_membership_id, NOW(), NOW()
  )
  ON CONFLICT (organization_id, resource_type, resource_id, target_membership_id)
  DO UPDATE SET
    access_level = EXCLUDED.access_level,
    granted_by_membership_id = EXCLUDED.granted_by_membership_id,
    updated_at = NOW()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.uoam_reassign_record_owner(
  p_organization_id UUID,
  p_resource_type TEXT,
  p_resource_id UUID,
  p_new_owner_membership_id UUID,
  p_actor_membership_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_unit_id UUID;
  v_prev_owner UUID;
  v_pipe_text_id TEXT;
BEGIN
  SELECT om.organizational_unit_id
  INTO v_new_unit_id
  FROM public.organization_memberships om
  WHERE om.id = p_new_owner_membership_id
    AND om.organization_id = p_organization_id
    AND om.status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target owner membership % must be active inside organization %.', p_new_owner_membership_id, p_organization_id;
  END IF;

  IF p_resource_type = 'gtmos_strategy' THEN
    SELECT owner_membership_id INTO v_prev_owner FROM public.revos_gtmos_strategies WHERE id = p_resource_id AND org_id = p_organization_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'GTMOS strategy not found in organization.'; END IF;
    UPDATE public.revos_gtmos_strategies
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE id = p_resource_id AND org_id = p_organization_id;

  ELSIF p_resource_type = 'mql_campaign' THEN
    SELECT owner_membership_id INTO v_prev_owner FROM public.mql_campaigns WHERE id = p_resource_id AND org_id = p_organization_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'MQL campaign not found in organization.'; END IF;
    UPDATE public.mql_campaigns
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE id = p_resource_id AND org_id = p_organization_id;

  ELSIF p_resource_type = 'mql_lead' THEN
    SELECT owner_membership_id INTO v_prev_owner FROM public.mql_leads WHERE id = p_resource_id AND org_id = p_organization_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'MQL lead not found in organization.'; END IF;
    UPDATE public.mql_leads
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE id = p_resource_id AND org_id = p_organization_id;

  ELSIF p_resource_type = 'opportunity' THEN
    SELECT owner_membership_id INTO v_prev_owner FROM public.opportunities WHERE id = p_resource_id AND org_id = p_organization_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Opportunity not found in organization.'; END IF;
    UPDATE public.opportunities
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE id = p_resource_id AND org_id = p_organization_id;

  ELSIF p_resource_type = 'pipeline_opportunity' THEN
    SELECT owner_membership_id, pipeline_id INTO v_prev_owner, v_pipe_text_id
    FROM public.pipeline_opportunities WHERE id = p_resource_id AND org_id = p_organization_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Pipeline opportunity not found in organization.'; END IF;

    UPDATE public.pipeline_opportunities
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE id = p_resource_id AND org_id = p_organization_id;

    UPDATE public.pipeline_form_records
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE pipeline_id = v_pipe_text_id AND (org_id = p_organization_id OR org_id IS NULL);

    UPDATE public.pipeline_opportunity_handover_details
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE pipeline_id = v_pipe_text_id AND (org_id = p_organization_id OR org_id IS NULL);

  ELSIF p_resource_type = 'ri_analysis_run' THEN
    SELECT owner_membership_id INTO v_prev_owner FROM public.ri_analysis_runs WHERE id = p_resource_id AND org_id = p_organization_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'RI analysis run not found in organization.'; END IF;
    UPDATE public.ri_analysis_runs
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE id = p_resource_id AND org_id = p_organization_id;

  ELSIF p_resource_type = 've_project' THEN
    SELECT owner_membership_id INTO v_prev_owner FROM public.ve_projects WHERE id = p_resource_id AND org_id = p_organization_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'VE project not found in organization.'; END IF;
    UPDATE public.ve_projects
    SET owner_membership_id = p_new_owner_membership_id, organizational_unit_id = v_new_unit_id, updated_at = NOW()
    WHERE id = p_resource_id AND org_id = p_organization_id;

  ELSE
    RAISE EXCEPTION 'Unsupported reassign resource_type: %', p_resource_type;
  END IF;

  RETURN jsonb_build_object(
    'resource_type', p_resource_type,
    'resource_id', p_resource_id,
    'previous_owner_membership_id', v_prev_owner,
    'new_owner_membership_id', p_new_owner_membership_id,
    'organizational_unit_id', v_new_unit_id,
    'actor_membership_id', p_actor_membership_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_can_view_share_row(UUID, TEXT, UUID, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.uoam_can_view_share_row(UUID, TEXT, UUID, UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.uoam_can_manage_share_row(UUID, TEXT, UUID, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.uoam_can_manage_share_row(UUID, TEXT, UUID, UUID, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.uoam_share_record(UUID, TEXT, UUID, UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.uoam_share_record(UUID, TEXT, UUID, UUID, TEXT, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.uoam_reassign_record_owner(UUID, TEXT, UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.uoam_reassign_record_owner(UUID, TEXT, UUID, UUID, UUID) TO service_role;

-- Apply strict privileges + RLS across ALL 35 Value Engineering tables
DO $$
DECLARE
  v_ve_tables TEXT[] := ARRAY[
    've_projects',
    've_project_context_snapshots',
    've_solution_profiles',
    've_solution_capabilities',
    've_solution_mappings',
    've_workflow_steps',
    've_workshops',
    've_workshop_questions',
    've_workshop_responses',
    've_workshop_reports',
    've_evidence',
    've_evidence_links',
    've_dimension_assessments',
    've_business_problems',
    've_root_causes',
    've_business_impacts',
    've_value_drivers',
    've_value_driver_relationships',
    've_value_hypotheses',
    've_baselines_kpis',
    've_assumptions',
    've_financial_models',
    've_benefit_streams',
    've_cost_streams',
    've_financial_scenarios',
    've_financial_calculation_runs',
    've_financial_sensitivities',
    've_business_cases',
    've_business_case_versions',
    've_executive_communications',
    've_realization_plans',
    've_realization_activities',
    've_realization_measurements',
    've_ai_reasoning_runs',
    've_impact_flags'
  ];
  v_tbl TEXT;
  v_pol RECORD;
BEGIN
  FOREACH v_tbl IN ARRAY v_ve_tables LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', v_tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated;', v_tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role;', v_tbl);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', v_tbl);

    FOR v_pol IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public' AND tablename = v_tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', v_pol.policyname, v_tbl);
    END LOOP;

    EXECUTE format(
      'CREATE POLICY "Service role full access" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
      v_tbl
    );

    IF v_tbl = 've_projects' THEN
      EXECUTE '
        CREATE POLICY "UOAM select ve_projects"
          ON public.ve_projects FOR SELECT TO authenticated
          USING (
            public.uoam_can_access_record(
              org_id, owner_membership_id, organizational_unit_id, created_by, ''ve_project'', id, ''view''
            )
          );
      ';
      EXECUTE '
        CREATE POLICY "UOAM insert ve_projects"
          ON public.ve_projects FOR INSERT TO authenticated
          WITH CHECK (
            created_by = auth.uid()
            AND org_id IS NOT NULL
            AND public.uoam_can_insert_in_org(org_id, auth.uid())
          );
      ';
      EXECUTE '
        CREATE POLICY "UOAM update ve_projects"
          ON public.ve_projects FOR UPDATE TO authenticated
          USING (
            public.uoam_can_access_record(
              org_id, owner_membership_id, organizational_unit_id, created_by, ''ve_project'', id, ''edit''
            )
          )
          WITH CHECK (
            public.uoam_can_access_record(
              org_id, owner_membership_id, organizational_unit_id, created_by, ''ve_project'', id, ''edit''
            )
          );
      ';
      EXECUTE '
        CREATE POLICY "UOAM delete ve_projects"
          ON public.ve_projects FOR DELETE TO authenticated
          USING (
            public.uoam_can_access_record(
              org_id, owner_membership_id, organizational_unit_id, created_by, ''ve_project'', id, ''delete''
            )
          );
      ';
    ELSE
      EXECUTE format('
        CREATE POLICY %I
          ON public.%I FOR SELECT TO authenticated
          USING (public.uoam_can_access_ve_project(ve_project_id, ''view''));
      ', 'UOAM select ' || v_tbl, v_tbl);

      EXECUTE format('
        CREATE POLICY %I
          ON public.%I FOR ALL TO authenticated
          USING (public.uoam_can_access_ve_project(ve_project_id, ''edit''))
          WITH CHECK (
            public.uoam_can_access_ve_project(ve_project_id, ''edit'')
            AND EXISTS (
              SELECT 1 FROM public.ve_projects vp
              WHERE vp.id = ve_project_id AND vp.org_id = org_id
            )
          );
      ', 'UOAM mutate ' || v_tbl, v_tbl);
    END IF;
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 11. PRIVATE STORAGE BUCKET 've-evidence' & ORGANIZATION-ISOLATED POLICIES
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  've-evidence',
  've-evidence',
  false,
  20971520, -- 20MB max per evidence document
  ARRAY[
    'application/pdf',
    'text/plain',
    'text/csv',
    'application/json',
    'image/png',
    'image/jpeg',
    'image/webp',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "VE evidence authenticated select" ON storage.objects;
CREATE POLICY "VE evidence authenticated select"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 've-evidence'
    AND split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND split_part(name, '/', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.uoam_can_access_ve_project(split_part(name, '/', 2)::uuid, 'view')
    AND EXISTS (
      SELECT 1 FROM public.ve_projects vp
      WHERE vp.id = split_part(name, '/', 2)::uuid
        AND vp.org_id = split_part(name, '/', 1)::uuid
    )
  );

DROP POLICY IF EXISTS "VE evidence authenticated insert" ON storage.objects;
CREATE POLICY "VE evidence authenticated insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 've-evidence'
    AND split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND split_part(name, '/', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.uoam_can_access_ve_project(split_part(name, '/', 2)::uuid, 'edit')
    AND EXISTS (
      SELECT 1 FROM public.ve_projects vp
      WHERE vp.id = split_part(name, '/', 2)::uuid
        AND vp.org_id = split_part(name, '/', 1)::uuid
    )
  );

DROP POLICY IF EXISTS "VE evidence authenticated update" ON storage.objects;
CREATE POLICY "VE evidence authenticated update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 've-evidence'
    AND split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND split_part(name, '/', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.uoam_can_access_ve_project(split_part(name, '/', 2)::uuid, 'edit')
  )
  WITH CHECK (
    bucket_id = 've-evidence'
    AND split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND split_part(name, '/', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.uoam_can_access_ve_project(split_part(name, '/', 2)::uuid, 'edit')
  );

DROP POLICY IF EXISTS "VE evidence authenticated delete" ON storage.objects;
CREATE POLICY "VE evidence authenticated delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 've-evidence'
    AND split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND split_part(name, '/', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.uoam_can_access_ve_project(split_part(name, '/', 2)::uuid, 'edit')
  );

-- ------------------------------------------------------------------------------
-- 12. ENT-005 QUOTA INTEGRATION: ve_business_case_quantity_used (ACTIVE + ARCHIVED)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.refresh_revos_engine_quantities_used(
  p_org_id UUID DEFAULT NULL,
  p_user_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org RECORD;
  v_prof RECORD;
  v_gtmos INTEGER := 0;
  v_col_counts JSONB;
  v_leads_peak INTEGER := 0;
  v_pipe INTEGER := 0;
  v_ve_cases INTEGER := 0;
  v_prev_sync TEXT := current_setting('revos.internal_sync', true);
BEGIN
  PERFORM set_config('revos.internal_sync', 'on', true);

  IF p_org_id IS NOT NULL THEN
    SELECT COUNT(*)::INTEGER INTO v_gtmos
    FROM public.revos_gtmos_strategies s
    WHERE s.org_id = p_org_id;

    v_col_counts := public.compute_revos_lead_canvas_column_counts(p_org_id, NULL);
    v_leads_peak := COALESCE((v_col_counts->>'max_count')::INTEGER, 0);
    v_pipe := COALESCE((v_col_counts->>'active_deals_count')::INTEGER, 0);

    IF to_regclass('public.ve_business_cases') IS NOT NULL THEN
      SELECT COUNT(*)::INTEGER INTO v_ve_cases
      FROM public.ve_business_cases bc
      WHERE bc.org_id = p_org_id;
    END IF;

    UPDATE public.organization_subscriptions
    SET
      gtmos_campaigns_quantity_used = COALESCE(v_gtmos, 0),
      leads_quantity_used = COALESCE(v_leads_peak, 0),
      pipeline_opportunities_quantity_used = COALESCE(v_pipe, 0),
      ve_business_case_quantity_used = COALESCE(v_ve_cases, 0),
      updated_at = NOW()
    WHERE organization_id = p_org_id;

    UPDATE public.revos_profiles
    SET
      gtmos_campaigns_quantity_used = COALESCE(v_gtmos, 0),
      leads_quantity_used = COALESCE(v_leads_peak, 0),
      pipeline_opportunities_quantity_used = COALESCE(v_pipe, 0),
      ve_business_case_quantity_used = COALESCE(v_ve_cases, 0),
      updated_at = NOW()
    WHERE org_id = p_org_id;

  ELSIF p_user_id IS NOT NULL THEN
    FOR v_prof IN
      SELECT rp.id, rp.org_id
      FROM public.revos_profiles rp
      WHERE rp.id = p_user_id
    LOOP
      IF v_prof.org_id IS NOT NULL THEN
        PERFORM public.refresh_revos_engine_quantities_used(v_prof.org_id, NULL);
      ELSE
        SELECT COUNT(*)::INTEGER INTO v_gtmos
        FROM public.revos_gtmos_strategies s
        WHERE s.creator_id = v_prof.id;

        v_col_counts := public.compute_revos_lead_canvas_column_counts(NULL, v_prof.id);
        v_leads_peak := COALESCE((v_col_counts->>'max_count')::INTEGER, 0);
        v_pipe := COALESCE((v_col_counts->>'active_deals_count')::INTEGER, 0);

        IF to_regclass('public.ve_business_cases') IS NOT NULL THEN
          SELECT COUNT(*)::INTEGER INTO v_ve_cases
          FROM public.ve_business_cases bc
          WHERE bc.org_id IS NULL AND bc.created_by = v_prof.id;
        END IF;

        UPDATE public.revos_profiles
        SET
          gtmos_campaigns_quantity_used = COALESCE(v_gtmos, 0),
          leads_quantity_used = COALESCE(v_leads_peak, 0),
          pipeline_opportunities_quantity_used = COALESCE(v_pipe, 0),
          ve_business_case_quantity_used = COALESCE(v_ve_cases, 0),
          updated_at = NOW()
        WHERE id = v_prof.id;
      END IF;
    END LOOP;
  ELSE
    FOR v_org IN
      SELECT os.organization_id
      FROM public.organization_subscriptions os
    LOOP
      PERFORM public.refresh_revos_engine_quantities_used(v_org.organization_id, NULL);
    END LOOP;

    FOR v_prof IN
      SELECT rp.id
      FROM public.revos_profiles rp
      WHERE rp.org_id IS NULL
    LOOP
      PERFORM public.refresh_revos_engine_quantities_used(NULL, v_prof.id);
    END LOOP;
  END IF;

  PERFORM set_config('revos.internal_sync', COALESCE(v_prev_sync, ''), true);
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('revos.internal_sync', COALESCE(v_prev_sync, ''), true);
  RAISE;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_revos_engine_quantities_used(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_revos_engine_quantities_used(UUID, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.check_revos_quantity_quota(
  p_user_id UUID,
  p_resource_key TEXT,
  p_org_id UUID DEFAULT NULL,
  p_delta INTEGER DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_pt_today DATE := (v_now AT TIME ZONE 'America/Los_Angeles')::date;
  v_key TEXT := LOWER(TRIM(COALESCE(p_resource_key, '')));
  v_delta INTEGER := GREATEST(0, COALESCE(p_delta, 1));

  v_revos RECORD;
  v_org RECORD;
  v_sub RECORD;
  v_org_id UUID := p_org_id;
  v_org_type TEXT := 'Personal';
  v_limit INTEGER := 0;
  v_used INTEGER := 0;
  v_label TEXT := 'Records';

  v_lead_limit INTEGER := 5;
  v_pipe_limit INTEGER := 2;
  v_cols JSONB;
  v_lead_count INTEGER := 0;
  v_mql_count INTEGER := 0;
  v_sql_count INTEGER := 0;
  v_opp_count INTEGER := 0;
  v_max_count INTEGER := 0;
  v_pipe_used INTEGER := 0;
BEGIN
  IF p_user_id IS NULL AND p_org_id IS NULL THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 401,
      'code', 'UNAUTHORIZED',
      'message', 'Authenticated user or workspace is required.'
    );
  END IF;

  IF p_user_id IS NOT NULL THEN
    SELECT * INTO v_revos
    FROM public.revos_profiles
    WHERE id = p_user_id;

    IF FOUND THEN
      IF v_revos.account_status = 'terminated' THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'ACCOUNT_TERMINATED',
          'message', 'This account has been terminated.'
        );
      END IF;
      IF v_revos.account_status = 'suspended' THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'ACCOUNT_SUSPENDED',
          'message', 'This account is suspended.'
        );
      END IF;
      IF COALESCE(v_revos.is_active, true) = false THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'LICENSE_INACTIVE',
          'message', 'RevOS License Active is disabled for this account.'
        );
      END IF;
      IF v_revos.account_status = 'expired' OR (v_revos.expiration_date IS NOT NULL AND v_pt_today > v_revos.expiration_date) THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'LICENSE_EXPIRED',
          'message', format('Your RevOS account expired on %s.', COALESCE(v_revos.expiration_date::text, 'N/A'))
        );
      END IF;
    END IF;
  END IF;

  IF v_org_id IS NULL AND v_revos.org_id IS NOT NULL THEN
    v_org_id := v_revos.org_id;
  END IF;

  IF v_org_id IS NOT NULL THEN
    SELECT id, org_type, status INTO v_org
    FROM public.organizations
    WHERE id = v_org_id;

    IF FOUND THEN
      v_org_type := COALESCE(v_org.org_type, v_revos.organization_type, 'Personal');
      IF v_org.status <> 'active' THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'ORG_MEMBERSHIP_INACTIVE',
          'message', 'Your workspace is currently suspended, expired, or inactive.'
        );
      END IF;

      SELECT * INTO v_sub
      FROM public.organization_subscriptions
      WHERE organization_id = v_org_id
      LIMIT 1;

      IF FOUND AND (
        v_sub.status IN ('suspended', 'expired', 'canceled')
        OR (v_sub.expires_at IS NOT NULL AND v_pt_today > v_sub.expires_at)
      ) THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'SUBSCRIPTION_INACTIVE',
          'message', 'Your workspace subscription is suspended or expired.'
        );
      END IF;
    END IF;
  END IF;

  IF v_org_type = 'Enterprise' AND v_sub.id IS NOT NULL THEN
    v_lead_limit := GREATEST(0, COALESCE(v_sub.leads_quantity, v_revos.leads_quantity, 5));
    v_pipe_limit := GREATEST(0, COALESCE(v_sub.pipeline_opportunities_quantity, v_revos.pipeline_opportunities_quantity, 2));
  ELSE
    v_lead_limit := GREATEST(0, COALESCE(v_revos.leads_quantity, v_sub.leads_quantity, 5));
    v_pipe_limit := GREATEST(0, COALESCE(v_revos.pipeline_opportunities_quantity, v_sub.pipeline_opportunities_quantity, 2));
  END IF;

  v_cols := public.compute_revos_lead_canvas_column_counts(v_org_id, p_user_id);
  v_lead_count := COALESCE((v_cols->>'lead_count')::INTEGER, 0);
  v_mql_count := COALESCE((v_cols->>'mql_count')::INTEGER, 0);
  v_sql_count := COALESCE((v_cols->>'sql_count')::INTEGER, 0);
  v_opp_count := COALESCE((v_cols->>'opportunity_count')::INTEGER, 0);
  v_max_count := COALESCE((v_cols->>'max_count')::INTEGER, 0);
  v_pipe_used := COALESCE((v_cols->>'active_deals_count')::INTEGER, 0);

  -- 1. GTMOS Campaigns
  IF v_key IN ('gtmos', 'gtmos_campaign', 'gtmos_campaigns', 'gtmos_campaigns_quantity') THEN
    v_label := 'GTMOS Campaigns';
    IF v_org_type = 'Enterprise' AND v_sub.id IS NOT NULL THEN
      v_limit := GREATEST(0, COALESCE(v_sub.gtmos_campaigns_quantity, v_revos.gtmos_campaigns_quantity, 1));
    ELSE
      v_limit := GREATEST(0, COALESCE(v_revos.gtmos_campaigns_quantity, v_sub.gtmos_campaigns_quantity, 1));
    END IF;

    IF to_regclass('public.revos_gtmos_strategies') IS NOT NULL THEN
      SELECT COUNT(*)::INTEGER INTO v_used
      FROM public.revos_gtmos_strategies s
      WHERE (v_org_id IS NOT NULL AND s.org_id = v_org_id)
         OR (v_org_id IS NULL AND p_user_id IS NOT NULL AND s.creator_id = p_user_id);
    END IF;

    IF (COALESCE(v_used, 0) + v_delta) > v_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'QUANTITY_QUOTA_EXCEEDED',
        'resource_key', v_key,
        'used', v_used,
        'limit', v_limit,
        'message', format('GTMOS Campaigns entitlement limit reached (%s / %s used). Upgrade your plan or expand entitlements in RevOS Console.', v_used, v_limit)
      );
    END IF;

    RETURN jsonb_build_object(
      'allowed', true,
      'http_status', 200,
      'resource_key', v_key,
      'used', v_used,
      'limit', v_limit,
      'remaining', GREATEST(0, v_limit - v_used)
    );

  -- 2. Lead Canvas — Lead Column
  ELSIF v_key IN ('lead', 'leads', 'mql_lead', 'leads_quantity', 'lead_column', 'leads_canvas') THEN
    v_limit := v_lead_limit;
    v_used := v_lead_count;
    IF (v_lead_count + v_delta) > v_lead_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'QUANTITY_QUOTA_EXCEEDED',
        'resource_key', 'lead_column',
        'stage', 'lead',
        'used', v_lead_count,
        'limit', v_lead_limit,
        'lead_count', v_lead_count,
        'mql_count', v_mql_count,
        'sql_count', v_sql_count,
        'opportunity_count', v_opp_count,
        'max_count', v_max_count,
        'message', format('Lead intake capacity reached (%s / %s in Lead column). Upgrade your plan or archive/delete inactive leads to create space for new leads.', v_lead_count, v_lead_limit)
      );
    END IF;

  -- 3. Lead Canvas — MQL Column
  ELSIF v_key IN ('mql', 'mql_column', 'mql_handover', 'sales_handover') THEN
    v_limit := v_lead_limit;
    v_used := v_mql_count;
    IF (v_mql_count + v_delta) > v_lead_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'QUANTITY_QUOTA_EXCEEDED',
        'resource_key', 'mql_column',
        'stage', 'mql',
        'used', v_mql_count,
        'limit', v_lead_limit,
        'lead_count', v_lead_count,
        'mql_count', v_mql_count,
        'sql_count', v_sql_count,
        'opportunity_count', v_opp_count,
        'max_count', v_max_count,
        'message', format('MQL Sales Handover quota reached (%s / %s in MQL column). Upgrade your plan or archive existing MQLs to transmit this handover.', v_mql_count, v_lead_limit)
      );
    END IF;

  -- 4. Lead Canvas — SQL Column
  ELSIF v_key IN ('sql', 'sql_column', 'sql_promotion', 'promote_to_sql') THEN
    v_limit := v_lead_limit;
    v_used := v_sql_count;
    IF (v_sql_count + v_delta) > v_lead_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'QUANTITY_QUOTA_EXCEEDED',
        'resource_key', 'sql_column',
        'stage', 'sql',
        'used', v_sql_count,
        'limit', v_lead_limit,
        'lead_count', v_lead_count,
        'mql_count', v_mql_count,
        'sql_count', v_sql_count,
        'opportunity_count', v_opp_count,
        'max_count', v_max_count,
        'message', format('SQL capacity reached (%s / %s in SQL column). Upgrade your plan or archive converted/stale SQLs to allocate space for promotion.', v_sql_count, v_lead_limit)
      );
    END IF;

  -- 5. Lead Canvas — Opportunity Column & Dual Pipeline Gate
  ELSIF v_key IN ('opp_column', 'opportunity_column', 'promote_to_opportunity', 'sql_opportunity_promotion') THEN
    IF (v_opp_count + v_delta) > v_lead_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'QUANTITY_QUOTA_EXCEEDED',
        'resource_key', 'opportunity_column',
        'stage', 'opportunity',
        'used', v_opp_count,
        'limit', v_lead_limit,
        'lead_count', v_lead_count,
        'mql_count', v_mql_count,
        'sql_count', v_sql_count,
        'opportunity_count', v_opp_count,
        'max_count', v_max_count,
        'active_deals_count', v_pipe_used,
        'pipeline_limit', v_pipe_limit,
        'message', format('Opportunity stage capacity reached (%s / %s in Opportunity column). Upgrade your plan or archive existing opportunities to promote.', v_opp_count, v_lead_limit)
      );
    END IF;

    IF (v_pipe_used + v_delta) > v_pipe_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'PIPELINE_DEALS_QUOTA_EXCEEDED',
        'resource_key', 'pipeline_opportunities_quantity',
        'stage', 'pipeline',
        'used', v_pipe_used,
        'limit', v_pipe_limit,
        'lead_count', v_lead_count,
        'mql_count', v_mql_count,
        'sql_count', v_sql_count,
        'opportunity_count', v_opp_count,
        'max_count', v_max_count,
        'active_deals_count', v_pipe_used,
        'pipeline_limit', v_pipe_limit,
        'message', format('Pipeline deal portfolio full (%s / %s active deals). Upgrade your plan or mark existing deals as Closed Won/Lost in Pipeline Canvas to release deal capacity.', v_pipe_used, v_pipe_limit)
      );
    END IF;

    v_limit := v_lead_limit;
    v_used := v_opp_count;

  -- 6. Pipeline Opportunities
  ELSIF v_key IN ('pipeline', 'opportunity', 'pipeline_opportunity', 'pipeline_opportunities', 'pipeline_opportunities_quantity') THEN
    v_limit := v_pipe_limit;
    v_used := v_pipe_used;
    IF (v_pipe_used + v_delta) > v_pipe_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'QUANTITY_QUOTA_EXCEEDED',
        'resource_key', 'pipeline_opportunities_quantity',
        'used', v_pipe_used,
        'limit', v_pipe_limit,
        'message', format('Pipeline deal portfolio reached (%s / %s active deals). Upgrade your plan or close existing deals to create space.', v_pipe_used, v_pipe_limit)
      );
    END IF;

  -- 7. Value Engineering Business Cases (ENT-005: counts ALL business cases under org, active + archived)
  ELSIF v_key IN ('ve', 've_case', 've_business_case', 've_business_case_quantity') THEN
    IF v_org_type = 'Enterprise' AND v_sub.id IS NOT NULL THEN
      v_limit := GREATEST(0, COALESCE(v_sub.ve_business_case_quantity, v_revos.ve_business_case_quantity, 1));
    ELSE
      v_limit := GREATEST(0, COALESCE(v_revos.ve_business_case_quantity, v_sub.ve_business_case_quantity, 1));
    END IF;

    IF to_regclass('public.ve_business_cases') IS NOT NULL THEN
      SELECT COUNT(*)::INTEGER INTO v_used
      FROM public.ve_business_cases bc
      WHERE (v_org_id IS NOT NULL AND bc.org_id = v_org_id)
         OR (v_org_id IS NULL AND p_user_id IS NOT NULL AND bc.created_by = p_user_id);
    ELSE
      v_used := COALESCE(v_sub.ve_business_case_quantity_used, v_revos.ve_business_case_quantity_used, 0);
    END IF;

    IF (COALESCE(v_used, 0) + v_delta) > v_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'QUANTITY_QUOTA_EXCEEDED',
        'resource_key', 've_business_case_quantity',
        'used', v_used,
        'limit', v_limit,
        'message', format('Value Engineering Business Case quota reached (%s / %s business cases used under organization, including archived). Upgrade your plan in RevOS Console.', v_used, v_limit)
      );
    END IF;

  ELSE
    RETURN jsonb_build_object(
      'allowed', true,
      'http_status', 200,
      'used', 0,
      'limit', NULL
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'http_status', 200,
    'resource_key', v_key,
    'used', v_used,
    'limit', v_limit,
    'remaining', GREATEST(0, v_limit - v_used),
    'lead_count', v_lead_count,
    'mql_count', v_mql_count,
    'sql_count', v_sql_count,
    'opportunity_count', v_opp_count,
    'max_count', v_max_count,
    'active_deals_count', v_pipe_used,
    'pipeline_limit', v_pipe_limit
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_revos_quantity_quota(UUID, TEXT, UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_revos_quantity_quota(UUID, TEXT, UUID, INTEGER) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enforce_revos_entity_quantity_quota()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row JSONB;
  v_org_id UUID;
  v_user_id UUID;
  v_resource_key TEXT;
  v_check JSONB;
  v_lead_already_counted BOOLEAN := false;
BEGIN
  IF current_setting('revos.internal_sync', true) = 'on' THEN
    RETURN NEW;
  END IF;

  v_row := to_jsonb(NEW);
  v_org_id := CASE
    WHEN COALESCE(TRIM(v_row->>'org_id'), '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN (v_row->>'org_id')::uuid
    ELSE NULL
  END;
  v_user_id := CASE
    WHEN COALESCE(TRIM(COALESCE(v_row->>'created_by', v_row->>'creator_id', '')), '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN COALESCE(v_row->>'created_by', v_row->>'creator_id')::uuid
    ELSE NULL
  END;
  IF v_user_id IS NULL THEN
    v_user_id := auth.uid();
  END IF;

  IF v_user_id IS NULL AND v_org_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- 1. GTMOS Strategies
  IF TG_TABLE_NAME = 'revos_gtmos_strategies' THEN
    v_resource_key := 'gtmos_campaigns_quantity';

  -- 2. Lead Column (mql_leads INSERT) or Opportunity Transition (mql_leads UPDATE)
  ELSIF TG_TABLE_NAME = 'mql_leads' THEN
    IF TG_OP = 'INSERT' THEN
      v_resource_key := 'lead_column';
    ELSIF TG_OP = 'UPDATE' THEN
      IF COALESCE(NEW.status, '') = 'Opportunity' AND COALESCE(OLD.status, '') IS DISTINCT FROM 'Opportunity' THEN
        v_resource_key := 'opportunity_column';
      ELSIF COALESCE(NEW.status, '') = 'SQL' AND COALESCE(OLD.status, '') IS DISTINCT FROM 'SQL' THEN
        v_resource_key := 'sql_column';
      ELSE
        RETURN NEW;
      END IF;
    END IF;

  -- 3. MQL Handover
  ELSIF TG_TABLE_NAME = 'mql_qualification_results' THEN
    IF (NEW.recommendations->'handover_ticket'->>'is_handed_over' = 'true'
        OR COALESCE(NEW.recommendations->>'is_handed_over', 'false') = 'true')
       AND (OLD IS NULL
            OR NOT (OLD.recommendations->'handover_ticket'->>'is_handed_over' = 'true'
                    OR COALESCE(OLD.recommendations->>'is_handed_over', 'false') = 'true')) THEN
      v_resource_key := 'mql_column';
    ELSE
      RETURN NEW;
    END IF;

  -- 4. SQL Promotion
  ELSIF TG_TABLE_NAME = 'mql_sql_promotions' THEN
    IF COALESCE(NEW.status, 'Promoted') = 'Promoted'
       AND (OLD IS NULL OR COALESCE(OLD.status, '') IS DISTINCT FROM 'Promoted') THEN
      v_resource_key := 'sql_column';
    ELSE
      RETURN NEW;
    END IF;

  -- 5. Opportunity Promotion
  ELSIF TG_TABLE_NAME = 'sql_opportunity_promotions' THEN
    IF COALESCE(NEW.status, 'Promoted') = 'Promoted'
       AND (OLD IS NULL OR COALESCE(OLD.status, '') IS DISTINCT FROM 'Promoted') THEN
      v_resource_key := 'opportunity_column';
    ELSE
      RETURN NEW;
    END IF;

  -- 6. Direct Pipeline Opportunities
  ELSIF TG_TABLE_NAME = 'pipeline_opportunities' THEN
    IF COALESCE(NEW.lifecycle_status, '') IN ('CLOSED_WON', 'CLOSED_LOST')
       OR COALESCE(NEW.pipeline_stage, '') IN ('Closed Won', 'Closed Lost') THEN
      RETURN NEW;
    END IF;

    IF NULLIF(TRIM(COALESCE(NEW.lead_id, '')), '') IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.mql_leads l
        WHERE l.id::text = NEW.lead_id AND l.status = 'Opportunity'
      ) OR EXISTS (
        SELECT 1 FROM public.sql_opportunity_promotions sop
        WHERE sop.lead_id::text = NEW.lead_id
      ) INTO v_lead_already_counted;
      IF v_lead_already_counted THEN
        RETURN NEW;
      END IF;
    END IF;

    IF NULLIF(TRIM(COALESCE(NEW.opportunity_id, '')), '') IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.sql_opportunity_promotions sop
        WHERE sop.opportunity_id::text = NEW.opportunity_id
      ) INTO v_lead_already_counted;
      IF v_lead_already_counted THEN
        RETURN NEW;
      END IF;
    END IF;

    v_resource_key := 'pipeline_opportunities_quantity';

  -- 7. Value Engineering Business Cases (ENT-005)
  ELSIF TG_TABLE_NAME = 've_business_cases' THEN
    v_resource_key := 've_business_case_quantity';

  ELSE
    RETURN NEW;
  END IF;

  v_check := public.check_revos_quantity_quota(v_user_id, v_resource_key, v_org_id, 1);

  IF COALESCE((v_check->>'allowed')::boolean, true) = false THEN
    RAISE EXCEPTION '% (code: %)', COALESCE(v_check->>'message', 'Entitlement quantity quota exceeded'), COALESCE(v_check->>'code', 'QUANTITY_QUOTA_EXCEEDED')
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_zz_enforce_quantity_quota_ve_business_cases ON public.ve_business_cases;
CREATE TRIGGER trg_zz_enforce_quantity_quota_ve_business_cases
  BEFORE INSERT ON public.ve_business_cases
  FOR EACH ROW EXECUTE FUNCTION public.enforce_revos_entity_quantity_quota();

DROP TRIGGER IF EXISTS trg_sync_ve_business_cases_used ON public.ve_business_cases;
CREATE TRIGGER trg_sync_ve_business_cases_used
  AFTER INSERT OR UPDATE OR DELETE ON public.ve_business_cases
  FOR EACH ROW EXECUTE FUNCTION public.trg_sync_revos_engine_quantities_used();

-- Initial backfill of ve_business_case_quantity_used across all organizations and personal profiles
DO $$
BEGIN
  IF to_regclass('public.organization_subscriptions') IS NOT NULL THEN
    PERFORM public.refresh_revos_engine_quantities_used(NULL, NULL);
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 've backfill warning: %', SQLERRM;
END $$;
