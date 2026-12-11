-- ==============================================================================
-- REVOS DYNAMIC FEATURE ACCESS CONTROL MATRIX MIGRATION
-- Migration: 20261219_dynamic_feature_matrix.sql
--
-- Features:
--   1. Creates public.feature_catalog (30 features across 4 categories)
--   2. Creates public.role_feature_matrix (30 features x 7 commercial roles)
--   3. Seeds all 30 features and 210 canonical matrix cells with confirmed adjustments:
--      - PIPE-002 (TOWS & Actions): 0 for Free, 1 for Paid+
--      - REV-000 (Revenue Intelligence): 0 for Free & Paid, 1 for Super Paid+
--      - PA-001 (Admin Panel): 1 for RevOS Admin & Super Admin, 0 otherwise
--      - PA-002 (RevOS Console): 1 ONLY for Super Admin, 0 otherwise
--      - T-VE-000 (Value Engineering): 1 for all 7 roles
--   4. Upgrades verify_revos_authorization() with dual-key resolution
--      (accepts Matrix ID e.g. 'GTMOS-001' or semantic key e.g. 'gtmos.ai_auto_enrich')
--   5. Implements strict RLS, revokes anon, and grants least-privilege permissions
-- ==============================================================================

-- 1. FEATURE CATALOG TABLE
CREATE TABLE IF NOT EXISTS public.feature_catalog (
  id TEXT PRIMARY KEY,                       -- Matrix Code (e.g., GTMOS-000, GTMOS-001, PIPE-002)
  feature_key TEXT NOT NULL UNIQUE,          -- Semantic key (e.g., gtmos, gtmos.ai_auto_enrich, pipe.tows_actions)
  feature_name TEXT NOT NULL,                -- User-facing display name
  category TEXT NOT NULL,                    -- 'Functional Engine' | 'Advanced Engine' | 'Advanced Feature' | 'Platform Admin'
  display_order INT NOT NULL DEFAULT 0,      -- 1 to 30 display ordering
  description TEXT,                          -- Operational summary
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. DYNAMIC ROLE FEATURE MATRIX TABLE
CREATE TABLE IF NOT EXISTS public.role_feature_matrix (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role TEXT NOT NULL,                        -- RevOS role: free_user, paid_user, super_paid_user, enterprise_user, strategic_partner, revos_admin, super_admin
  feature_id TEXT NOT NULL REFERENCES public.feature_catalog(id) ON DELETE CASCADE,
  is_enabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_role_feature_matrix UNIQUE (role, feature_id)
);

CREATE INDEX IF NOT EXISTS idx_feature_catalog_key ON public.feature_catalog(feature_key);
CREATE INDEX IF NOT EXISTS idx_feature_catalog_category ON public.feature_catalog(category);
CREATE INDEX IF NOT EXISTS idx_role_feature_matrix_lookup ON public.role_feature_matrix(role, feature_id, is_enabled);

-- 3. SEED 30 FEATURES INTO public.feature_catalog
INSERT INTO public.feature_catalog (id, feature_key, feature_name, category, display_order, description)
VALUES
  -- Functional Engines (1-3)
  ('GTMOS-000', 'gtmos', 'GTMOS Engine', 'Functional Engine', 1, 'Core Go-To-Market Operating System engine for strategic alignment and revenue architecture'),
  ('LEAD-000', 'lead_qualification', 'Lead Qualification Engine', 'Functional Engine', 2, 'Core qualification engine evaluating MQL, SQL, and OQ signals'),
  ('PIPE-000', 'pipeline_assessment', 'Pipeline Assessment Engine', 'Functional Engine', 3, 'Core pipeline winability and deal assessment framework'),

  -- Advanced Engines (4, 28)
  ('REV-000', 'revenue_intelligence', 'Revenue Intelligence Engine', 'Advanced Engine', 4, 'Executive multi-pipeline synthetic insights and deal trajectory modeling'),
  ('T-VE-000', 'value_engineering', 'Value Engineering', 'Advanced Engine', 28, 'Commercial business case simulation and ROI value realization engine'),

  -- Advanced Features - GTMOS (5-18)
  ('GTMOS-001', 'gtmos.ai_auto_enrich', 'AI Auto-Enrich Category', 'Advanced Feature', 5, 'AI auto-enrichment across operational onboarding category steps 2-9'),
  ('GTMOS-002', 'gtmos.generate_target_accounts', 'Generate Target Accounts', 'Advanced Feature', 6, 'Autonomous synthesis of target enterprise accounts and firmographic criteria'),
  ('GTMOS-003', 'gtmos.regenerate_icp', 'Dynamically Regenerate ICP', 'Advanced Feature', 7, 'Dynamic re-generation of Ideal Customer Profile pillars with real-time reasoning'),
  ('GTMOS-004', 'gtmos.regenerate_persona', 'Dynamically Regenerate Persona', 'Advanced Feature', 8, 'Dynamic re-generation of targeted decision-maker personas and pain point matrices'),
  ('GTMOS-005', 'gtmos.regenerate_value_proposition', 'Dynamically Regenerate Value Proposition', 'Advanced Feature', 9, 'Dynamic re-synthesis of differential value propositions and ROI claims'),
  ('GTMOS-006', 'gtmos.generate_messaging', 'Dynamically Generate Messaging', 'Advanced Feature', 10, 'Automated synthesis of strategic corporate and product messaging frameworks'),
  ('GTMOS-007', 'gtmos.generate_sales_channel', 'Dynamically Generate Sales & Channel Strategy', 'Advanced Feature', 11, 'Synthesis of direct sales motions and partner channel distribution architecture'),
  ('GTMOS-008', 'gtmos.generate_marketing_strategy', 'Dynamically Generate Marketing Strategy', 'Advanced Feature', 12, 'Synthesis of multi-channel demand generation programs and campaign motions'),
  ('GTMOS-009', 'gtmos.generate_enablement_plan', 'Dynamically Generate Enablement Plan', 'Advanced Feature', 13, 'Automated generation of commercial enablement blueprints and battlecards'),
  ('GTMOS-010', 'gtmos.generate_sales_pitch', 'Dynamically Generate Sales Pitch', 'Advanced Feature', 14, 'Dynamic interactive playground sales pitch generator tailored to buyer personas'),
  ('GTMOS-011', 'gtmos.simulation', 'GTM Simulation', 'Advanced Feature', 15, 'Monte Carlo stochastic scenario simulation engine (10,000 trials) for GTM risk evaluation'),
  ('GTMOS-012', 'gtmos.advisor', 'AI Advisor for Market Penetration', 'Advanced Feature', 16, 'Interactive AI strategic advisor detailing penetration tactics, tradeoffs, and mitigations'),
  ('GTMOS-013', 'gtmos.executive_dashboard', 'Executive Dashboard', 'Advanced Feature', 17, 'High-level executive strategy overview and cross-pillar KPI tracking'),
  ('GTMOS-014', 'gtmos.report', 'GTM Report', 'Advanced Feature', 18, 'Publication-grade PDF export and comprehensive executive strategy report generation'),

  -- Advanced Features - Lead Qualification (19-22)
  ('LEAD-001', 'lead.mql_signal_audits', 'MQL Detailed Question-Level AI Signal Audits', 'Advanced Feature', 19, 'In-depth question-level signal reasoning, gap detection, and evidence audits for MQL'),
  ('LEAD-002', 'lead.sql_signal_audits', 'SQL Detailed Question-Level AI Signal Audits', 'Advanced Feature', 20, 'In-depth question-level signal reasoning, gap detection, and evidence audits for SQL'),
  ('LEAD-003', 'lead.oq_signal_audits', 'OQ Detailed Question-Level AI Signal Audits', 'Advanced Feature', 21, 'In-depth question-level signal reasoning, gap detection, and evidence audits for Opportunity Qualification'),
  ('LEAD-004', 'lead.executive_insights', 'Qualification Intelligence - Executive Insights', 'Advanced Feature', 22, 'Synthesized cross-lead qualification intelligence and commercial velocity insights'),

  -- Advanced Features - Pipeline Assessment (23-27)
  ('PIPE-001', 'pipe.swot', 'SWOT Intelligence', 'Advanced Feature', 23, 'Active 16-factor SWOT intelligence matrix derived from verified customer evidence'),
  ('PIPE-002', 'pipe.tows_actions', 'TOWS & Actions', 'Advanced Feature', 24, 'Evidence-grounded TOWS strategic pairing matrix and prescriptive action blueprints'),
  ('PIPE-003', 'pipe.winning_strategy', 'Winning Strategy', 'Advanced Feature', 25, 'Opportunity-specific synthesized winning playbooks grounded in PADF causal chains'),
  ('PIPE-004', 'pipe.signal_audits', 'Detailed Question-Level AI Signal Audits', 'Advanced Feature', 26, 'Granular question-by-question evidence validation and PADF dimension health audits'),
  ('PIPE-005', 'pipe.revenue_intelligence_insights', 'Revenue Intelligence Insights', 'Advanced Feature', 27, 'Pipeline-level synthesized risk, acceleration, and win probability recommendations'),

  -- Platform Admin (29-30)
  ('PA-001', 'platform.admin_panel', 'Admin Panel', 'Platform Admin', 29, 'Platform operations administration panel (/admin)'),
  ('PA-002', 'platform.revos_console', 'RevOS Console', 'Platform Admin', 30, 'Enterprise identity governance, role authority, and entitlement management console (/product/revos/console)')
ON CONFLICT (id) DO UPDATE SET
  feature_key = EXCLUDED.feature_key,
  feature_name = EXCLUDED.feature_name,
  category = EXCLUDED.category,
  display_order = EXCLUDED.display_order,
  description = EXCLUDED.description,
  updated_at = NOW();

-- 4. SEED 210 CELLS INTO public.role_feature_matrix
-- Role columns:
-- Free | Paid | Super Paid | Enterprise | Strategic Partner | RevOS Admin | Super Admin
DO $$
DECLARE
  v_features RECORD;
  v_free BOOLEAN;
  v_paid BOOLEAN;
  v_super_paid BOOLEAN;
  v_enterprise BOOLEAN;
  v_strategic_partner BOOLEAN;
  v_revos_admin BOOLEAN;
  v_super_admin BOOLEAN;
BEGIN
  FOR v_features IN SELECT id FROM public.feature_catalog ORDER BY display_order ASC LOOP
    -- Default all to false
    v_free := false;
    v_paid := false;
    v_super_paid := false;
    v_enterprise := false;
    v_strategic_partner := false;
    v_revos_admin := false;
    v_super_admin := false;

    CASE v_features.id
      -- 1. Functional Engines + Value Engineering: 1, 1, 1, 1, 1, 1, 1
      WHEN 'GTMOS-000', 'LEAD-000', 'PIPE-000', 'T-VE-000' THEN
        v_free := true; v_paid := true; v_super_paid := true; v_enterprise := true;
        v_strategic_partner := true; v_revos_admin := true; v_super_admin := true;

      -- 4. Revenue Intelligence: 0, 0, 1, 1, 1, 1, 1 (Point 2 confirmed)
      WHEN 'REV-000' THEN
        v_free := false; v_paid := false; v_super_paid := true; v_enterprise := true;
        v_strategic_partner := true; v_revos_admin := true; v_super_admin := true;

      -- 28. Value Engineering: 1, 1, 1, 1, 1, 1, 1
      WHEN 'T-VE-000' THEN
        v_free := true; v_paid := true; v_super_paid := true; v_enterprise := true;
        v_strategic_partner := true; v_revos_admin := true; v_super_admin := true;

      -- Advanced Features unlocking at Paid+: 0, 1, 1, 1, 1, 1, 1
      -- GTMOS-001 through GTMOS-010, PIPE-001, PIPE-002 (Point 1 confirmed 0 for Free)
      WHEN 'GTMOS-001', 'GTMOS-002', 'GTMOS-003', 'GTMOS-004', 'GTMOS-005',
           'GTMOS-006', 'GTMOS-007', 'GTMOS-008', 'GTMOS-009', 'GTMOS-010',
           'PIPE-001', 'PIPE-002' THEN
        v_free := false; v_paid := true; v_super_paid := true; v_enterprise := true;
        v_strategic_partner := true; v_revos_admin := true; v_super_admin := true;

      -- Advanced Features unlocking at Super Paid+: 0, 0, 1, 1, 1, 1, 1
      -- GTMOS-011 through GTMOS-014, LEAD-001 through LEAD-004, PIPE-003, PIPE-004, PIPE-005
      WHEN 'GTMOS-011', 'GTMOS-012', 'GTMOS-013', 'GTMOS-014',
           'LEAD-001', 'LEAD-002', 'LEAD-003', 'LEAD-004',
           'PIPE-003', 'PIPE-004', 'PIPE-005' THEN
        v_free := false; v_paid := false; v_super_paid := true; v_enterprise := true;
        v_strategic_partner := true; v_revos_admin := true; v_super_admin := true;

      -- Platform Admin - Admin Panel (PA-001): 0, 0, 0, 0, 0, 1, 1 (Point 3 confirmed)
      WHEN 'PA-001' THEN
        v_free := false; v_paid := false; v_super_paid := false; v_enterprise := false;
        v_strategic_partner := false; v_revos_admin := true; v_super_admin := true;

      -- Platform Admin - RevOS Console (PA-002): 0, 0, 0, 0, 0, 0, 1 (Point 3 confirmed: Super Admin ONLY)
      WHEN 'PA-002' THEN
        v_free := false; v_paid := false; v_super_paid := false; v_enterprise := false;
        v_strategic_partner := false; v_revos_admin := false; v_super_admin := true;

      ELSE
        NULL;
    END CASE;

    -- Upsert for each role
    INSERT INTO public.role_feature_matrix (role, feature_id, is_enabled)
    VALUES
      ('free_user', v_features.id, v_free),
      ('paid_user', v_features.id, v_paid),
      ('super_paid_user', v_features.id, v_super_paid),
      ('enterprise_user', v_features.id, v_enterprise),
      ('strategic_partner', v_features.id, v_strategic_partner),
      ('revos_admin', v_features.id, v_revos_admin),
      ('super_admin', v_features.id, v_super_admin)
    ON CONFLICT (role, feature_id) DO UPDATE SET
      is_enabled = EXCLUDED.is_enabled,
      updated_at = NOW();
  END LOOP;
END $$;

-- 5. UPGRADE verify_revos_authorization() WITH DUAL-KEY AND MATRIX SUPPORT
CREATE OR REPLACE FUNCTION public.verify_revos_authorization(
  p_user_id UUID,
  p_feature_key TEXT,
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
  v_clean_feature TEXT := LOWER(TRIM(COALESCE(p_feature_key, '')));
  v_permission_key TEXT := CASE
    WHEN v_clean_feature LIKE 'feature.%' THEN v_clean_feature
    ELSE 'feature.' || v_clean_feature
  END;

  -- Catalog lookup variables
  v_cat_id TEXT := NULL;
  v_cat_key TEXT := NULL;
  v_cat_name TEXT := NULL;
  v_cat_category TEXT := NULL;

  v_is_engine_feature BOOLEAN := false;

  v_profile_role TEXT;
  v_revos RECORD;
  v_org_id UUID;
  v_org_status TEXT;
  v_org_type TEXT;
  v_membership_id UUID;
  v_membership_status TEXT;
  v_unit_id UUID;
  v_sub RECORD;
  v_engine_enabled BOOLEAN;
  v_has_active_license BOOLEAN := true;
  v_entitlement_enabled BOOLEAN;
  v_has_role_perm BOOLEAN := false;
  v_org_role_keys TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'authorized', false,
      'http_status', 401,
      'code', 'UNAUTHORIZED',
      'message', 'Valid authenticated user is required.'
    );
  END IF;

  -- Resolve catalog feature if defined (supports both Matrix ID and semantic key)
  SELECT id, feature_key, feature_name, category
  INTO v_cat_id, v_cat_key, v_cat_name, v_cat_category
  FROM public.feature_catalog
  WHERE LOWER(id) = v_clean_feature
     OR LOWER(feature_key) = v_clean_feature
     OR LOWER('feature.' || feature_key) = v_clean_feature
     OR LOWER(feature_key) = REPLACE(v_clean_feature, 'feature.', '')
  LIMIT 1;

  v_is_engine_feature := v_clean_feature IN (
    'gtmos',
    'lead_qualification',
    'pipeline_assessment',
    'revenue_intelligence',
    'value_engineering'
  ) OR (v_cat_key IN ('gtmos', 'lead_qualification', 'pipeline_assessment', 'revenue_intelligence', 'value_engineering'));

  SELECT role::text INTO v_profile_role
  FROM public.profiles
  WHERE id = p_user_id;

  SELECT * INTO v_revos
  FROM public.revos_profiles
  WHERE id = p_user_id;

  -- 1. Account Status Verification
  IF FOUND THEN
    IF v_revos.terminated_at IS NOT NULL OR v_revos.account_status = 'terminated' THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ACCOUNT_TERMINATED',
        'message', 'This account has been terminated and can no longer access RevOS.'
      );
    END IF;

    IF v_revos.account_status = 'suspended' THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ACCOUNT_SUSPENDED',
        'message', 'This account is suspended. Contact a RevOS administrator to restore access.'
      );
    END IF;

    IF v_revos.is_active = false THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'LICENSE_INACTIVE',
        'limit_type', 'license',
        'message', 'RevOS License Active is disabled for this account.'
      );
    END IF;

    IF v_revos.account_status = 'expired' OR (v_revos.expiration_date IS NOT NULL AND v_pt_today > v_revos.expiration_date) THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'LICENSE_EXPIRED',
        'limit_type', 'expiration_date',
        'expiration_date', v_revos.expiration_date,
        'message', format('Your RevOS account expired on %s.', COALESCE(v_revos.expiration_date::text, 'N/A'))
      );
    END IF;
  END IF;

  -- 2. Resolve Organization & Membership Context
  v_org_id := p_organization_id;
  IF v_org_id IS NULL THEN
    v_org_id := v_revos.org_id;
  END IF;
  IF v_org_id IS NULL THEN
    SELECT om.organization_id INTO v_org_id
    FROM public.organization_memberships om
    WHERE om.user_id = p_user_id AND om.status = 'active'
    ORDER BY om.created_at ASC
    LIMIT 1;
  END IF;

  IF v_org_id IS NOT NULL THEN
    SELECT o.status, o.org_type
    INTO v_org_status, v_org_type
    FROM public.organizations o
    WHERE o.id = v_org_id;

    IF NOT FOUND THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ORGANIZATION_ACCESS_DENIED',
        'message', 'Target organization does not exist.'
      );
    END IF;

    SELECT om.id, om.status, om.organizational_unit_id
    INTO v_membership_id, v_membership_status, v_unit_id
    FROM public.organization_memberships om
    WHERE om.organization_id = v_org_id AND om.user_id = p_user_id
    LIMIT 1;

    IF p_organization_id IS NOT NULL AND v_membership_id IS NULL THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ORGANIZATION_ACCESS_DENIED',
        'message', 'You do not belong to the requested organization.'
      );
    END IF;

    IF v_org_status IN ('suspended', 'expired', 'closed', 'terminated') THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ORG_MEMBERSHIP_INACTIVE',
        'message', 'Your organization workspace is currently suspended, expired, or inactive.'
      );
    END IF;

    IF v_org_status = 'pending_setup' AND v_is_engine_feature THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ORGANIZATION_PENDING_SETUP',
        'message', 'Organization setup must be completed before running business engines.'
      );
    END IF;

    IF v_membership_status IS NOT NULL AND v_membership_status NOT IN ('active', 'invited') THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ORG_MEMBERSHIP_INACTIVE',
        'message', 'Your organization membership is suspended, deactivated, or removed.'
      );
    END IF;

    IF v_is_engine_feature AND v_membership_status = 'invited' THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ORG_MEMBERSHIP_INACTIVE',
        'message', 'Please activate your organization membership before accessing engines.'
      );
    END IF;

    IF v_membership_id IS NOT NULL THEN
      SELECT COALESCE(ARRAY_AGG(r.role_key), ARRAY[]::TEXT[])
      INTO v_org_role_keys
      FROM public.membership_role_assignments mra
      JOIN public.organization_roles r ON r.id = mra.role_id
      WHERE mra.membership_id = v_membership_id;
    END IF;

    -- 2b. Subscription, Engine Entitlement & Enterprise Seat License Check
    IF v_is_engine_feature THEN
      SELECT * INTO v_sub
      FROM public.organization_subscriptions os
      WHERE os.organization_id = v_org_id
      LIMIT 1;

      IF FOUND THEN
        IF v_sub.status IN ('suspended', 'expired', 'canceled')
           OR (v_sub.expires_at IS NOT NULL AND v_sub.expires_at < v_now) THEN
          RETURN jsonb_build_object(
            'authorized', false,
            'http_status', 403,
            'code', 'SUBSCRIPTION_INACTIVE',
            'message', 'Your organization subscription is suspended or expired.'
          );
        END IF;
      END IF;

      SELECT oee.is_enabled INTO v_engine_enabled
      FROM public.organization_engine_entitlements oee
      WHERE oee.organization_id = v_org_id
        AND oee.engine_key = COALESCE(v_cat_key, v_clean_feature)
      LIMIT 1;

      IF v_engine_enabled IS NOT NULL AND v_engine_enabled = false THEN
        RETURN jsonb_build_object(
          'authorized', false,
          'http_status', 403,
          'code', 'ENGINE_ENTITLEMENT_DENIED',
          'feature', COALESCE(v_cat_key, v_clean_feature),
          'message', format('The "%s" engine is not enabled for this organization subscription.', COALESCE(v_cat_key, v_clean_feature))
        );
      END IF;

      IF COALESCE(v_org_type, 'Personal') = 'Enterprise' AND v_membership_id IS NOT NULL THEN
        SELECT EXISTS (
          SELECT 1 FROM public.membership_license_allocations mla
          WHERE mla.organization_id = v_org_id
            AND mla.membership_id = v_membership_id
            AND mla.status = 'active'
        ) INTO v_has_active_license;

        IF NOT v_has_active_license THEN
          RETURN jsonb_build_object(
            'authorized', false,
            'http_status', 403,
            'code', 'LICENSE_REQUIRED',
            'feature', COALESCE(v_cat_key, v_clean_feature),
            'message', 'An active seat license allocation is required to access this engine in your Enterprise organization.'
          );
        END IF;
      END IF;
    END IF;
  END IF;

  -- 3. Assigned Platform Role Verification
  v_profile_role := LOWER(COALESCE(v_revos.role, v_profile_role, 'free_user'));
  IF v_profile_role = 'guest' THEN
    RETURN jsonb_build_object(
      'authorized', false,
      'http_status', 403,
      'code', 'ROLE_UNAUTHORIZED',
      'role', v_profile_role,
      'message', 'Authenticated commercial role is required to access RevOS capabilities.'
    );
  END IF;

  -- 4. Per-User Feature Entitlement Verification (explicit user override takes precedence)
  IF v_clean_feature <> '' THEN
    SELECT ue.is_enabled INTO v_entitlement_enabled
    FROM public.user_entitlements ue
    WHERE ue.user_id = p_user_id
      AND (
        ue.feature_key = v_clean_feature
        OR ue.feature_key = v_permission_key
        OR (v_cat_id IS NOT NULL AND ue.feature_key = v_cat_id)
        OR (v_cat_key IS NOT NULL AND (ue.feature_key = v_cat_key OR ue.feature_key = 'feature.' || v_cat_key))
      )
    ORDER BY ue.updated_at DESC
    LIMIT 1;

    IF v_entitlement_enabled IS NOT NULL THEN
      IF v_entitlement_enabled = false THEN
        RETURN jsonb_build_object(
          'authorized', false,
          'http_status', 403,
          'code', 'FEATURE_ENTITLEMENT_DENIED',
          'feature_id', COALESCE(v_cat_id, v_clean_feature),
          'feature_key', COALESCE(v_cat_key, v_clean_feature),
          'role', v_profile_role,
          'message', format('Access to "%s" is disabled in your account entitlements.', COALESCE(v_cat_name, v_clean_feature))
        );
      END IF;
    ELSE
      -- Check public.role_feature_matrix first if catalog item was resolved
      IF v_cat_id IS NOT NULL THEN
        SELECT rfm.is_enabled INTO v_has_role_perm
        FROM public.role_feature_matrix rfm
        WHERE rfm.role = v_profile_role
          AND rfm.feature_id = v_cat_id
        LIMIT 1;
      END IF;

      -- If not resolved in role_feature_matrix, fallback to legacy public.role_permissions
      IF v_has_role_perm IS NULL OR v_cat_id IS NULL THEN
        SELECT EXISTS (
          SELECT 1 FROM public.role_permissions rp
          WHERE rp.role = v_profile_role
            AND rp.permission_key IN (v_permission_key, v_clean_feature)
        ) INTO v_has_role_perm;
      END IF;

      IF NOT v_has_role_perm THEN
        RETURN jsonb_build_object(
          'authorized', false,
          'http_status', 403,
          'code', 'FEATURE_ENTITLEMENT_DENIED',
          'feature_id', COALESCE(v_cat_id, v_clean_feature),
          'feature_key', COALESCE(v_cat_key, v_clean_feature),
          'role', v_profile_role,
          'message', format('Your assigned role ("%s") does not include entitlement for "%s".', v_profile_role, COALESCE(v_cat_name, v_clean_feature))
        );
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'authorized', true,
    'http_status', 200,
    'user_id', p_user_id,
    'role', v_profile_role,
    'org_id', v_org_id,
    'membership_id', v_membership_id,
    'organizational_unit_id', v_unit_id,
    'organization_type', COALESCE(v_org_type, v_revos.organization_type, 'Personal'),
    'org_roles', COALESCE(v_org_role_keys, ARRAY[]::TEXT[]),
    'license_allocated', v_has_active_license,
    'account_status', COALESCE(v_revos.account_status, 'active'),
    'feature_id', v_cat_id,
    'feature_key', COALESCE(v_cat_key, v_clean_feature)
  );
END;
$$;

-- 6. SECURITY GRANTS & RLS POLICIES (AGENTS.md Compliance)
REVOKE ALL ON TABLE public.feature_catalog FROM anon;
REVOKE ALL ON TABLE public.role_feature_matrix FROM anon;

GRANT SELECT ON TABLE public.feature_catalog TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.feature_catalog TO service_role;

GRANT SELECT ON TABLE public.role_feature_matrix TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.role_feature_matrix TO service_role;

ALTER TABLE public.feature_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_feature_matrix ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view feature catalog" ON public.feature_catalog;
CREATE POLICY "Authenticated users can view feature catalog"
  ON public.feature_catalog
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Authenticated users can view role feature matrix" ON public.role_feature_matrix;
CREATE POLICY "Authenticated users can view role feature matrix"
  ON public.role_feature_matrix
  FOR SELECT
  TO authenticated
  USING (true);

REVOKE ALL ON FUNCTION public.verify_revos_authorization(UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_revos_authorization(UUID, TEXT, UUID) TO service_role;
