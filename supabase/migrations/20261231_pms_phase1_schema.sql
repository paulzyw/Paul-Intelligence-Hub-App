-- ==============================================================================
-- REVOS PRICING MANAGEMENT SYSTEM (PMS) - PHASE 1 DATABASE FOUNDATION
-- Migration: 20261231_pms_phase1_schema.sql
--
-- Scope (DOC-01, DOC-02, DOC-03, DOC-06, DOC-10 & AGENTS.md):
--   1. Governance settings & stable commercial plans (pms_governance_settings, pms_account_plans)
--   2. Versioned pricing lifecycle tables (pms_pricing_versions, pms_plan_version_configs,
--      pms_pricing_offers, pms_enterprise_pricing_configs)
--   3. Benefit, Feature, Entitlement & UOAMS presentation tables
--      (pms_plan_benefit_profiles, pms_feature_categories, pms_plan_feature_presentations,
--      pms_plan_entitlement_presentations, pms_enterprise_capability_presentations)
--   4. Public content, publication, reconciliation & append-only audit tables
--      (pms_pricing_page_contents, pms_pricing_publications,
--      pms_pricing_reconciliation_logs, pms_audit_events)
--   5. Granular PMS permissions seeded into public.role_permissions
--   6. Commercial invariant constraints, lifecycle state-machine triggers,
--      immutability triggers, Post-May 2026 explicit GRANTs, and strict RLS
--      (zero anon access, backend service_role write authority)
--   7. Authoritative DB validation helper & idempotent initial draft seed RPC
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 0. SHARED UTILITY TRIGGER FUNCTION FOR updated_at
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pms_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

-- ------------------------------------------------------------------------------
-- 1. SEED GRANULAR PMS PERMISSIONS INTO EXISTING public.role_permissions
-- ------------------------------------------------------------------------------
INSERT INTO public.role_permissions (role, permission_key, description)
VALUES
  ('super_admin', 'pms.view', 'View PMS configuration and pricing workspace'),
  ('super_admin', 'pms.create_version', 'Create or clone draft pricing versions'),
  ('super_admin', 'pms.edit_draft', 'Modify draft pricing configurations and offers'),
  ('super_admin', 'pms.validate', 'Execute PMS commercial and source-system validation'),
  ('super_admin', 'pms.approve', 'Approve validated pricing versions for publication'),
  ('super_admin', 'pms.publish', 'Publish or schedule approved pricing versions'),
  ('super_admin', 'pms.withdraw', 'Withdraw active public pricing publications'),
  ('super_admin', 'pms.view_history', 'View historical pricing versions and comparisons'),
  ('super_admin', 'pms.view_audit', 'View immutable PMS administrative audit logs'),
  ('super_admin', 'pms.manage_content', 'Manage public pricing page copy, FAQs, and notices'),
  ('super_admin', 'pms.reconcile', 'Execute EFME, Feature Catalog, and UOAMS reconciliation'),
  ('super_admin', 'pms.manage_settings', 'Manage PMS governance policy settings')
ON CONFLICT (role, permission_key) DO UPDATE SET
  description = EXCLUDED.description;

-- ------------------------------------------------------------------------------
-- 2. GOVERNANCE SETTINGS (SINGLETON)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pms_governance_settings (
  setting_key TEXT PRIMARY KEY DEFAULT 'global_pms_policy'
    CHECK (setting_key = 'global_pms_policy'),
  require_maker_checker BOOLEAN NOT NULL DEFAULT false,
  default_currency_code CHAR(3) NOT NULL DEFAULT 'USD'
    CHECK (default_currency_code ~ '^[A-Z]{3}$'),
  allow_live_efme_matrix_sync BOOLEAN NOT NULL DEFAULT true,
  hide_internal_rate_limits BOOLEAN NOT NULL DEFAULT true,
  public_cache_ttl_seconds INTEGER NOT NULL DEFAULT 60
    CHECK (public_cache_ttl_seconds >= 0 AND public_cache_ttl_seconds <= 3600),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.pms_governance_settings (
  setting_key,
  require_maker_checker,
  default_currency_code,
  allow_live_efme_matrix_sync,
  hide_internal_rate_limits,
  public_cache_ttl_seconds
)
VALUES ('global_pms_policy', false, 'USD', true, true, 60)
ON CONFLICT (setting_key) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 3. STABLE COMMERCIAL ACCOUNT PLANS (4 CUSTOMER-FACING TIERS)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pms_account_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_code TEXT NOT NULL UNIQUE
    CHECK (plan_code IN ('FREE', 'PAID', 'SUPER_PAID', 'ENTERPRISE')),
  internal_plan_name TEXT NOT NULL,
  efme_role_key TEXT NOT NULL UNIQUE
    CHECK (efme_role_key IN ('free_user', 'paid_user', 'super_paid_user', 'enterprise_user')),
  account_category TEXT NOT NULL
    CHECK (account_category IN ('Free', 'Paid', 'Super Paid', 'Enterprise')),
  is_customer_facing BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL CHECK (display_order >= 1),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 4. VERSIONED PRICING LIFECYCLE ROOT TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pms_pricing_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version_code TEXT NOT NULL UNIQUE CHECK (length(trim(version_code)) > 0),
  version_name TEXT NOT NULL CHECK (length(trim(version_name)) > 0),
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN (
      'DRAFT',
      'VALIDATED',
      'APPROVED',
      'SCHEDULED',
      'PUBLISHED',
      'SUPERSEDED',
      'WITHDRAWN',
      'ARCHIVED'
    )),
  validation_status TEXT NOT NULL DEFAULT 'NOT_RUN'
    CHECK (validation_status IN ('NOT_RUN', 'PASSED', 'FAILED', 'STALE')),
  validation_error_count INTEGER NOT NULL DEFAULT 0 CHECK (validation_error_count >= 0),
  validation_warning_count INTEGER NOT NULL DEFAULT 0 CHECK (validation_warning_count >= 0),
  validation_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_validated_at TIMESTAMPTZ,
  reconciliation_status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (reconciliation_status IN ('PENDING', 'RECONCILED', 'DISCREPANCIES', 'FAILED')),
  last_reconciled_at TIMESTAMPTZ,
  currency_code CHAR(3) NOT NULL DEFAULT 'USD' CHECK (currency_code ~ '^[A-Z]{3}$'),
  effective_from TIMESTAMPTZ,
  effective_until TIMESTAMPTZ,
  scheduled_publish_at TIMESTAMPTZ,
  change_summary TEXT,
  source_version_id UUID REFERENCES public.pms_pricing_versions(id) ON DELETE SET NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  published_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ,
  withdrawn_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  withdrawn_at TIMESTAMPTZ,
  withdrawal_reason TEXT,
  content_hash TEXT,
  revision_number INTEGER NOT NULL DEFAULT 1 CHECK (revision_number >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_pms_version_effective_window CHECK (
    effective_until IS NULL OR effective_from IS NULL OR effective_until > effective_from
  )
);

CREATE INDEX IF NOT EXISTS idx_pms_versions_status_dates
  ON public.pms_pricing_versions (status, effective_from, effective_until);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pms_single_published_version
  ON public.pms_pricing_versions ((1))
  WHERE status = 'PUBLISHED';

-- ------------------------------------------------------------------------------
-- 5. VERSION-SPECIFIC PLAN PRESENTATION CONFIGURATIONS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pms_plan_version_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pricing_version_id UUID NOT NULL REFERENCES public.pms_pricing_versions(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.pms_account_plans(id) ON DELETE RESTRICT,
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  short_description TEXT,
  long_description TEXT,
  target_customer_description TEXT,
  value_proposition TEXT,
  display_badge TEXT,
  highlighted BOOLEAN NOT NULL DEFAULT false,
  display_order INTEGER NOT NULL CHECK (display_order >= 1),
  validity_days INTEGER CHECK (validity_days IS NULL OR validity_days >= 1),
  cta_label TEXT NOT NULL DEFAULT 'Get Started',
  cta_route TEXT NOT NULL DEFAULT '',
  is_visible BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_pms_plan_version_config UNIQUE (pricing_version_id, plan_id)
);

CREATE INDEX IF NOT EXISTS idx_pms_plan_version_configs_ver_plan
  ON public.pms_plan_version_configs (pricing_version_id, plan_id);

-- ------------------------------------------------------------------------------
-- 6. COMMERCIAL PRICING OFFERS (MONETARY, BILLING INTERVAL & RENEWAL MODES)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pms_pricing_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pricing_version_id UUID NOT NULL REFERENCES public.pms_pricing_versions(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.pms_account_plans(id) ON DELETE RESTRICT,
  offer_code TEXT NOT NULL CHECK (offer_code IN (
    'FREE_ACCESS',
    'PAID_MONTHLY',
    'PAID_ANNUAL_AUTO',
    'PAID_ANNUAL_MANUAL',
    'SUPER_PAID_MONTHLY',
    'SUPER_PAID_ANNUAL_AUTO',
    'SUPER_PAID_ANNUAL_MANUAL',
    'ENTERPRISE_PER_SEAT'
  )),
  offer_name TEXT NOT NULL CHECK (length(trim(offer_name)) > 0),
  billing_model TEXT NOT NULL CHECK (billing_model IN (
    'FREE',
    'SUBSCRIPTION',
    'PREPAID_TERM',
    'OFFLINE_CONTRACT'
  )),
  billing_interval TEXT NOT NULL CHECK (billing_interval IN ('MONTHLY', 'ANNUAL', 'NONE')),
  term_months INTEGER CHECK (term_months IS NULL OR term_months >= 1),
  renewal_mode TEXT NOT NULL CHECK (renewal_mode IN ('AUTO', 'MANUAL', 'NOT_APPLICABLE')),
  price_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (price_amount >= 0),
  currency_code CHAR(3) NOT NULL DEFAULT 'USD' CHECK (currency_code ~ '^[A-Z]{3}$'),
  price_unit TEXT NOT NULL CHECK (price_unit IN ('ACCOUNT', 'SEAT', 'NONE')),
  price_reference_period TEXT NOT NULL CHECK (price_reference_period IN ('MONTH', 'YEAR', 'TERM', 'NONE')),
  reference_monthly_price NUMERIC(12,2) CHECK (reference_monthly_price IS NULL OR reference_monthly_price >= 0),
  discount_percentage NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (discount_percentage >= 0 AND discount_percentage <= 100),
  renewal_price_amount NUMERIC(12,2) CHECK (renewal_price_amount IS NULL OR renewal_price_amount >= 0),
  renewal_currency_code CHAR(3) CHECK (renewal_currency_code IS NULL OR renewal_currency_code ~ '^[A-Z]{3}$'),
  renewal_price_policy TEXT NOT NULL DEFAULT 'SAME_AS_INITIAL'
    CHECK (renewal_price_policy IN ('SAME_AS_INITIAL', 'CURRENT_PUBLISHED_PRICE', 'FIXED_RENEWAL_PRICE', 'NOT_APPLICABLE')),
  is_online_checkout_allowed BOOLEAN NOT NULL DEFAULT false,
  is_available BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 1 CHECK (display_order >= 1),
  commercial_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_pms_offer_version_code UNIQUE (pricing_version_id, offer_code),
  -- Invariant: Free offer is strictly $0, no renewal, no online checkout
  CONSTRAINT chk_pms_offer_free_invariant CHECK (
    billing_model <> 'FREE' OR (
      price_amount = 0
      AND billing_interval = 'NONE'
      AND renewal_mode = 'NOT_APPLICABLE'
      AND price_unit = 'NONE'
      AND is_online_checkout_allowed = false
      AND renewal_price_policy = 'NOT_APPLICABLE'
    )
  ),
  -- Invariant: Monthly subscription is monthly, auto-renew, per-account
  CONSTRAINT chk_pms_offer_subscription_invariant CHECK (
    billing_model <> 'SUBSCRIPTION' OR (
      billing_interval = 'MONTHLY'
      AND renewal_mode = 'AUTO'
      AND price_unit = 'ACCOUNT'
    )
  ),
  -- Invariant: Annual prepaid is 12 months, per-account, explicit auto or manual renewal
  CONSTRAINT chk_pms_offer_prepaid_invariant CHECK (
    billing_model <> 'PREPAID_TERM' OR (
      billing_interval = 'ANNUAL'
      AND term_months = 12
      AND renewal_mode IN ('AUTO', 'MANUAL')
      AND price_unit = 'ACCOUNT'
    )
  ),
  -- Invariant: Enterprise offline contract is per-seat, no online checkout, no auto renewal at offer level
  CONSTRAINT chk_pms_offer_enterprise_invariant CHECK (
    billing_model <> 'OFFLINE_CONTRACT' OR (
      price_unit = 'SEAT'
      AND renewal_mode = 'NOT_APPLICABLE'
      AND is_online_checkout_allowed = false
      AND renewal_price_policy = 'NOT_APPLICABLE'
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_pms_offers_ver_plan_code
  ON public.pms_pricing_offers (pricing_version_id, plan_id, offer_code);

-- ------------------------------------------------------------------------------
-- 7. ENTERPRISE PER-SEAT PRICING CONFIGURATION
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pms_enterprise_pricing_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pricing_version_id UUID NOT NULL REFERENCES public.pms_pricing_versions(id) ON DELETE CASCADE,
  price_offer_id UUID NOT NULL UNIQUE REFERENCES public.pms_pricing_offers(id) ON DELETE CASCADE,
  indicative_price_per_seat NUMERIC(12,2) NOT NULL CHECK (indicative_price_per_seat >= 0),
  currency_code CHAR(3) NOT NULL DEFAULT 'USD' CHECK (currency_code ~ '^[A-Z]{3}$'),
  reference_period TEXT NOT NULL DEFAULT 'MONTH' CHECK (reference_period IN ('MONTH', 'YEAR')),
  minimum_term_months INTEGER NOT NULL DEFAULT 24 CHECK (minimum_term_months >= 1),
  prepaid_required BOOLEAN NOT NULL DEFAULT true,
  minimum_seats INTEGER NOT NULL DEFAULT 5 CHECK (minimum_seats >= 1),
  default_seats INTEGER NOT NULL DEFAULT 10 CHECK (default_seats >= 1),
  maximum_display_seats INTEGER CHECK (maximum_display_seats IS NULL OR maximum_display_seats >= minimum_seats),
  show_calculator BOOLEAN NOT NULL DEFAULT true,
  pricing_disclaimer TEXT,
  contact_sales_label TEXT NOT NULL DEFAULT 'Contact RevOS Sales',
  contact_sales_route TEXT NOT NULL DEFAULT '/about/contact',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_pms_enterprise_cfg_version UNIQUE (pricing_version_id),
  CONSTRAINT chk_pms_enterprise_seat_bounds CHECK (
    default_seats >= minimum_seats
    AND (maximum_display_seats IS NULL OR default_seats <= maximum_display_seats)
  )
);

-- ------------------------------------------------------------------------------
-- 8. PLAN BENEFIT PROFILES & PUBLIC FEATURE / ENTITLEMENT / UOAMS PRESENTATIONS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pms_plan_benefit_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pricing_version_id UUID NOT NULL REFERENCES public.pms_pricing_versions(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.pms_account_plans(id) ON DELETE RESTRICT,
  benefit_code TEXT NOT NULL CHECK (length(trim(benefit_code)) > 0),
  benefit_title TEXT NOT NULL CHECK (length(trim(benefit_title)) > 0),
  benefit_description TEXT NOT NULL,
  benefit_category TEXT NOT NULL CHECK (benefit_category IN (
    'CORE_CAPABILITY',
    'ADVANCED_CAPABILITY',
    'AI_INTELLIGENCE',
    'USAGE_ALLOWANCE',
    'ORGANIZATIONAL_CAPABILITY',
    'SERVICE_AND_SUPPORT',
    'ACCOUNT_VALIDITY'
  )),
  source_system TEXT NOT NULL DEFAULT 'EFME'
    CHECK (source_system IN ('EFME', 'UOAMS', 'FEATURE_CATALOG', 'PMS')),
  source_reference TEXT,
  display_order INTEGER NOT NULL DEFAULT 1 CHECK (display_order >= 1),
  is_visible BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_pms_plan_benefit_code UNIQUE (pricing_version_id, plan_id, benefit_code)
);

CREATE INDEX IF NOT EXISTS idx_pms_plan_benefits_ver_plan
  ON public.pms_plan_benefit_profiles (pricing_version_id, plan_id);

CREATE TABLE IF NOT EXISTS public.pms_feature_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pricing_version_id UUID NOT NULL REFERENCES public.pms_pricing_versions(id) ON DELETE CASCADE,
  category_code TEXT NOT NULL CHECK (length(trim(category_code)) > 0),
  category_name TEXT NOT NULL CHECK (length(trim(category_name)) > 0),
  category_description TEXT,
  display_order INTEGER NOT NULL DEFAULT 1 CHECK (display_order >= 1),
  is_visible BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_pms_feature_category_code UNIQUE (pricing_version_id, category_code)
);

CREATE TABLE IF NOT EXISTS public.pms_plan_feature_presentations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pricing_version_id UUID NOT NULL REFERENCES public.pms_pricing_versions(id) ON DELETE CASCADE,
  feature_id TEXT NOT NULL REFERENCES public.feature_catalog(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.pms_feature_categories(id) ON DELETE RESTRICT,
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  short_description TEXT,
  detailed_description TEXT,
  display_order INTEGER NOT NULL DEFAULT 1 CHECK (display_order >= 1),
  is_customer_facing BOOLEAN NOT NULL DEFAULT true,
  is_visible BOOLEAN NOT NULL DEFAULT true,
  source_verified BOOLEAN NOT NULL DEFAULT false,
  last_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_pms_feature_presentation UNIQUE (pricing_version_id, feature_id),
  -- Hard guard: internal Platform Admin capabilities (PA-001, PA-002) can NEVER be customer-facing or publicly visible
  CONSTRAINT chk_pms_exclude_internal_admin_features CHECK (
    feature_id NOT IN ('PA-001', 'PA-002')
    OR (is_customer_facing = false AND is_visible = false)
  )
);

CREATE INDEX IF NOT EXISTS idx_pms_feature_presentations_ver_feat
  ON public.pms_plan_feature_presentations (pricing_version_id, feature_id);

CREATE TABLE IF NOT EXISTS public.pms_plan_entitlement_presentations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pricing_version_id UUID NOT NULL REFERENCES public.pms_pricing_versions(id) ON DELETE CASCADE,
  entitlement_id TEXT NOT NULL REFERENCES public.entitlement_catalog(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.pms_feature_categories(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  short_description TEXT,
  unit_display_label TEXT,
  period_label TEXT,
  enterprise_scaling_note TEXT,
  display_order INTEGER NOT NULL DEFAULT 1 CHECK (display_order >= 1),
  is_internal_only BOOLEAN NOT NULL DEFAULT false,
  is_visible BOOLEAN NOT NULL DEFAULT true,
  source_verified BOOLEAN NOT NULL DEFAULT false,
  last_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_pms_entitlement_presentation UNIQUE (pricing_version_id, entitlement_id),
  -- Hard guard: internal rate-limit keys (ENT-008 RPM, ENT-009 RPD) remain internal unless explicitly unflagged by policy
  CONSTRAINT chk_pms_entitlement_internal_only_hidden CHECK (
    is_internal_only = false OR is_visible = false
  )
);

CREATE INDEX IF NOT EXISTS idx_pms_entitlement_presentations_ver_ent
  ON public.pms_plan_entitlement_presentations (pricing_version_id, entitlement_id);

CREATE TABLE IF NOT EXISTS public.pms_enterprise_capability_presentations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pricing_version_id UUID NOT NULL REFERENCES public.pms_pricing_versions(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.pms_account_plans(id) ON DELETE RESTRICT,
  capability_code TEXT NOT NULL CHECK (length(trim(capability_code)) > 0),
  capability_name TEXT NOT NULL CHECK (length(trim(capability_name)) > 0),
  capability_description TEXT,
  uoams_reference TEXT NOT NULL CHECK (length(trim(uoams_reference)) > 0),
  implementation_status TEXT NOT NULL DEFAULT 'NOT_VERIFIED'
    CHECK (implementation_status IN ('NOT_VERIFIED', 'IN_DEVELOPMENT', 'IMPLEMENTED', 'VERIFIED', 'DEPRECATED')),
  source_verified BOOLEAN NOT NULL DEFAULT false,
  verified_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  display_order INTEGER NOT NULL DEFAULT 1 CHECK (display_order >= 1),
  is_visible BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_pms_enterprise_cap_code UNIQUE (pricing_version_id, capability_code),
  -- Unverified capabilities cannot be marked publicly visible
  CONSTRAINT chk_pms_verified_uoams_before_visible CHECK (
    is_visible = false OR (implementation_status = 'VERIFIED' AND source_verified = true)
  )
);

CREATE INDEX IF NOT EXISTS idx_pms_org_cap_ver_status
  ON public.pms_enterprise_capability_presentations (pricing_version_id, plan_id, implementation_status);

-- ------------------------------------------------------------------------------
-- 9. PUBLIC PRICING CONTENT (HERO COPY, FAQs, NOTICES & DISCLAIMERS)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pms_pricing_page_contents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pricing_version_id UUID NOT NULL REFERENCES public.pms_pricing_versions(id) ON DELETE CASCADE,
  content_key TEXT NOT NULL CHECK (length(trim(content_key)) > 0),
  content_type TEXT NOT NULL DEFAULT 'TEXT' CHECK (content_type IN ('TEXT', 'FAQ_LIST', 'JSON')),
  content_title TEXT,
  content_body JSONB NOT NULL DEFAULT '{}'::jsonb,
  display_location TEXT NOT NULL DEFAULT 'GENERAL',
  display_order INTEGER NOT NULL DEFAULT 1 CHECK (display_order >= 1),
  is_visible BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_pms_content_version_key UNIQUE (pricing_version_id, content_key)
);

CREATE INDEX IF NOT EXISTS idx_pms_page_contents_ver
  ON public.pms_pricing_page_contents (pricing_version_id, display_location, display_order);

-- ------------------------------------------------------------------------------
-- 10. PUBLICATIONS, RECONCILIATION LOGS & APPEND-ONLY AUDIT TRAIL
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pms_pricing_publications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pricing_version_id UUID NOT NULL REFERENCES public.pms_pricing_versions(id) ON DELETE RESTRICT,
  publication_status TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK (publication_status IN ('ACTIVE', 'SUPERSEDED', 'WITHDRAWN')),
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  content_hash TEXT NOT NULL,
  superseded_at TIMESTAMPTZ,
  superseded_by_publication_id UUID REFERENCES public.pms_pricing_publications(id) ON DELETE SET NULL,
  withdrawn_at TIMESTAMPTZ,
  withdrawn_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  withdrawal_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pms_publications_status_time
  ON public.pms_pricing_publications (publication_status, published_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pms_single_active_publication
  ON public.pms_pricing_publications ((1))
  WHERE publication_status = 'ACTIVE';

CREATE TABLE IF NOT EXISTS public.pms_pricing_reconciliation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pricing_version_id UUID NOT NULL REFERENCES public.pms_pricing_versions(id) ON DELETE CASCADE,
  triggered_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  source_system TEXT NOT NULL CHECK (source_system IN ('EFME', 'FEATURE_CATALOG', 'UOAMS', 'ALL')),
  status TEXT NOT NULL CHECK (status IN ('RECONCILED', 'DISCREPANCIES', 'FAILED')),
  checked_count INTEGER NOT NULL DEFAULT 0 CHECK (checked_count >= 0),
  discrepancy_count INTEGER NOT NULL DEFAULT 0 CHECK (discrepancy_count >= 0),
  findings JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pms_reconciliation_ver_time
  ON public.pms_pricing_reconciliation_logs (pricing_version_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.pms_audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pricing_version_id UUID REFERENCES public.pms_pricing_versions(id) ON DELETE SET NULL,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_role TEXT,
  action_type TEXT NOT NULL CHECK (length(trim(action_type)) > 0),
  entity_type TEXT NOT NULL CHECK (length(trim(entity_type)) > 0),
  entity_id TEXT,
  result TEXT NOT NULL DEFAULT 'SUCCESS' CHECK (result IN ('SUCCESS', 'DENIED', 'FAILED')),
  reason TEXT,
  old_values JSONB,
  new_values JSONB,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pms_audit_ver_time
  ON public.pms_audit_events (pricing_version_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pms_audit_actor_time
  ON public.pms_audit_events (actor_user_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 11. LIFECYCLE STATE MACHINE, IMMUTABILITY & APPEND-ONLY AUDIT TRIGGERS
-- ------------------------------------------------------------------------------

-- 11a. updated_at triggers on mutable PMS tables
DO $$
DECLARE
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'pms_governance_settings',
    'pms_account_plans',
    'pms_pricing_versions',
    'pms_plan_version_configs',
    'pms_pricing_offers',
    'pms_enterprise_pricing_configs',
    'pms_plan_benefit_profiles',
    'pms_feature_categories',
    'pms_plan_feature_presentations',
    'pms_plan_entitlement_presentations',
    'pms_enterprise_capability_presentations',
    'pms_pricing_page_contents',
    'pms_pricing_publications'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_pms_updated_at ON public.%I;', v_tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_pms_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.pms_set_updated_at();',
      v_tbl
    );
  END LOOP;
END $$;

-- 11b. Version lifecycle state machine & published immutability on pms_pricing_versions
CREATE OR REPLACE FUNCTION public.pms_enforce_version_lifecycle_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_transition_allowed BOOLEAN := false;
BEGIN
  IF OLD.status IN ('PUBLISHED', 'SUPERSEDED', 'WITHDRAWN', 'ARCHIVED') THEN
    -- Core immutable identity/commercial attributes cannot change once published
    IF NEW.version_code IS DISTINCT FROM OLD.version_code
       OR NEW.version_name IS DISTINCT FROM OLD.version_name
       OR NEW.currency_code IS DISTINCT FROM OLD.currency_code
       OR NEW.source_version_id IS DISTINCT FROM OLD.source_version_id
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at THEN
      RAISE EXCEPTION 'Forbidden: published or historical PMS pricing version (%) is immutable.', OLD.version_code;
    END IF;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    v_transition_allowed := CASE OLD.status
      WHEN 'DRAFT' THEN NEW.status IN ('VALIDATED', 'ARCHIVED')
      WHEN 'VALIDATED' THEN NEW.status IN ('DRAFT', 'APPROVED', 'ARCHIVED')
      WHEN 'APPROVED' THEN NEW.status IN ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED')
      WHEN 'SCHEDULED' THEN NEW.status IN ('DRAFT', 'PUBLISHED', 'WITHDRAWN')
      WHEN 'PUBLISHED' THEN NEW.status IN ('SUPERSEDED', 'WITHDRAWN')
      WHEN 'SUPERSEDED' THEN NEW.status IN ('ARCHIVED')
      WHEN 'WITHDRAWN' THEN NEW.status IN ('ARCHIVED')
      WHEN 'ARCHIVED' THEN false
      ELSE false
    END;

    IF NOT v_transition_allowed THEN
      RAISE EXCEPTION 'Invalid PMS version status transition from % to %.', OLD.status, NEW.status;
    END IF;

    IF NEW.status = 'DRAFT' THEN
      -- Reverting to DRAFT clears stale validation/approval stamps
      NEW.validation_status := 'STALE';
      NEW.approved_by := NULL;
      NEW.approved_at := NULL;
      NEW.scheduled_publish_at := NULL;
    END IF;
  END IF;

  IF OLD.status = 'DRAFT' AND (
    NEW.currency_code IS DISTINCT FROM OLD.currency_code
    OR NEW.effective_from IS DISTINCT FROM OLD.effective_from
    OR NEW.effective_until IS DISTINCT FROM OLD.effective_until
  ) THEN
    NEW.revision_number := OLD.revision_number + 1;
    IF OLD.validation_status = 'PASSED' THEN
      NEW.validation_status := 'STALE';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pms_version_lifecycle ON public.pms_pricing_versions;
CREATE TRIGGER trg_pms_version_lifecycle
  BEFORE UPDATE ON public.pms_pricing_versions
  FOR EACH ROW
  EXECUTE FUNCTION public.pms_enforce_version_lifecycle_transition();

CREATE OR REPLACE FUNCTION public.pms_prevent_non_draft_version_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.status <> 'DRAFT' THEN
    RAISE EXCEPTION 'Forbidden: only DRAFT PMS pricing versions can be deleted (status=%).', OLD.status;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_pms_prevent_non_draft_delete ON public.pms_pricing_versions;
CREATE TRIGGER trg_pms_prevent_non_draft_delete
  BEFORE DELETE ON public.pms_pricing_versions
  FOR EACH ROW
  EXECUTE FUNCTION public.pms_prevent_non_draft_version_delete();

-- 11c. Immutability trigger on all version-scoped child tables
CREATE OR REPLACE FUNCTION public.pms_enforce_immutable_version_children()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_version_id UUID;
  v_version_status TEXT;
BEGIN
  v_version_id := COALESCE(NEW.pricing_version_id, OLD.pricing_version_id);

  IF v_version_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- Allow cascading deletes ONLY when the parent draft version itself is being deleted
  IF TG_OP = 'DELETE' THEN
    SELECT status INTO v_version_status
    FROM public.pms_pricing_versions
    WHERE id = v_version_id;
    IF NOT FOUND THEN
      RETURN OLD;
    END IF;
  ELSE
    SELECT status INTO v_version_status
    FROM public.pms_pricing_versions
    WHERE id = v_version_id;
  END IF;

  IF v_version_status IN ('APPROVED', 'SCHEDULED', 'PUBLISHED', 'SUPERSEDED', 'WITHDRAWN', 'ARCHIVED') THEN
    RAISE EXCEPTION 'Forbidden: pricing version (%) in status "%" is locked and immutable. Create a new DRAFT version instead.', v_version_id, v_version_status;
  END IF;

  IF v_version_status = 'VALIDATED' THEN
    UPDATE public.pms_pricing_versions
    SET
      status = 'DRAFT',
      validation_status = 'STALE',
      revision_number = revision_number + 1
    WHERE id = v_version_id;
  ELSIF v_version_status = 'DRAFT'
     AND COALESCE(current_setting('pms.seeding_draft', true), '') <> 'true' THEN
    UPDATE public.pms_pricing_versions
    SET
      validation_status = CASE WHEN validation_status = 'PASSED' THEN 'STALE' ELSE validation_status END,
      revision_number = revision_number + 1
    WHERE id = v_version_id;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DO $$
DECLARE
  v_child_tbl TEXT;
BEGIN
  FOREACH v_child_tbl IN ARRAY ARRAY[
    'pms_plan_version_configs',
    'pms_pricing_offers',
    'pms_enterprise_pricing_configs',
    'pms_plan_benefit_profiles',
    'pms_feature_categories',
    'pms_plan_feature_presentations',
    'pms_plan_entitlement_presentations',
    'pms_enterprise_capability_presentations',
    'pms_pricing_page_contents'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_pms_immutable_children ON public.%I;', v_child_tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_pms_immutable_children BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.pms_enforce_immutable_version_children();',
      v_child_tbl
    );
  END LOOP;
END $$;

-- 11d. Append-only enforcement on pms_audit_events
CREATE OR REPLACE FUNCTION public.pms_enforce_append_only_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Forbidden: pms_audit_events records are append-only and cannot be modified or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_pms_audit_append_only ON public.pms_audit_events;
CREATE TRIGGER trg_pms_audit_append_only
  BEFORE UPDATE OR DELETE ON public.pms_audit_events
  FOR EACH ROW
  EXECUTE FUNCTION public.pms_enforce_append_only_audit();

-- ------------------------------------------------------------------------------
-- 12. POST-MAY 2026 LEAST-PRIVILEGE GRANTS & STRICT RLS (ZERO ANON ACCESS)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pms_caller_is_authorized(p_permission_key TEXT DEFAULT 'pms.view')
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
  v_status TEXT;
  v_active BOOLEAN;
  v_exp DATE;
  v_terminated TIMESTAMPTZ;
  v_pt_today DATE := (NOW() AT TIME ZONE 'America/Los_Angeles')::date;
  v_override BOOLEAN;
  v_has_perm BOOLEAN := false;
BEGIN
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  SELECT rp.role, rp.account_status, rp.is_active, rp.expiration_date, rp.terminated_at
  INTO v_role, v_status, v_active, v_exp, v_terminated
  FROM public.revos_profiles rp
  WHERE rp.id = v_uid;

  IF NOT FOUND THEN
    RETURN public.is_super_admin() = true;
  END IF;

  IF v_terminated IS NOT NULL
     OR v_status IN ('suspended', 'terminated', 'expired')
     OR v_active = false
     OR (v_exp IS NOT NULL AND v_pt_today > v_exp) THEN
    RETURN false;
  END IF;

  v_role := LOWER(COALESCE(v_role, ''));
  IF v_role <> 'super_admin' THEN
    -- Also verify PA-002 Console access or explicit PMS permission
    SELECT ue.is_enabled INTO v_override
    FROM public.user_entitlements ue
    WHERE ue.user_id = v_uid
      AND ue.feature_key = p_permission_key
    LIMIT 1;

    IF v_override IS NOT NULL THEN
      RETURN v_override;
    END IF;

    SELECT EXISTS (
      SELECT 1
      FROM public.role_permissions rperm
      WHERE rperm.role = v_role
        AND rperm.permission_key = p_permission_key
    ) INTO v_has_perm;

    RETURN v_has_perm;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.pms_caller_is_authorized(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pms_caller_is_authorized(TEXT) TO authenticated, service_role;

DO $$
DECLARE
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'pms_governance_settings',
    'pms_account_plans',
    'pms_pricing_versions',
    'pms_plan_version_configs',
    'pms_pricing_offers',
    'pms_enterprise_pricing_configs',
    'pms_plan_benefit_profiles',
    'pms_feature_categories',
    'pms_plan_feature_presentations',
    'pms_plan_entitlement_presentations',
    'pms_enterprise_capability_presentations',
    'pms_pricing_page_contents',
    'pms_pricing_publications',
    'pms_pricing_reconciliation_logs',
    'pms_audit_events'
  ]
  LOOP
    -- Zero anon access; authenticated gets read-only SELECT gated by admin RLS; service_role controls all mutations
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated;', v_tbl);
    EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated;', v_tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role;', v_tbl);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', v_tbl);

    EXECUTE format('DROP POLICY IF EXISTS "PMS authorized admin read %s" ON public.%I;', v_tbl, v_tbl);
    IF v_tbl = 'pms_audit_events' THEN
      EXECUTE format(
        'CREATE POLICY "PMS authorized admin read %s" ON public.%I FOR SELECT TO authenticated USING (public.pms_caller_is_authorized(''pms.view_audit'') = true);',
        v_tbl,
        v_tbl
      );
    ELSE
      EXECUTE format(
        'CREATE POLICY "PMS authorized admin read %s" ON public.%I FOR SELECT TO authenticated USING (public.pms_caller_is_authorized(''pms.view'') = true);',
        v_tbl,
        v_tbl
      );
    END IF;

    EXECUTE format('DROP POLICY IF EXISTS "Service role full access %s" ON public.%I;', v_tbl, v_tbl);
    EXECUTE format(
      'CREATE POLICY "Service role full access %s" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
      v_tbl,
      v_tbl
    );
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 13. DATABASE-LEVEL VERSION COMPLETENESS & INVARIANT VALIDATION HELPER
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pms_validate_pricing_version_db(
  p_pricing_version_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_version RECORD;
  v_errors TEXT[] := ARRAY[]::TEXT[];
  v_warnings TEXT[] := ARRAY[]::TEXT[];
  v_plan_count INTEGER := 0;
  v_free_validity INTEGER;
  v_paid_offers INTEGER := 0;
  v_super_paid_offers INTEGER := 0;
  v_ent_cfg_count INTEGER := 0;
  v_internal_exposed INTEGER := 0;
BEGIN
  SELECT * INTO v_version
  FROM public.pms_pricing_versions
  WHERE id = p_pricing_version_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'valid', false,
      'errors', jsonb_build_array('Pricing version not found.'),
      'warnings', '[]'::jsonb
    );
  END IF;

  -- Check all 4 plans are configured and visible
  SELECT COUNT(*) INTO v_plan_count
  FROM public.pms_plan_version_configs pvc
  JOIN public.pms_account_plans p ON p.id = pvc.plan_id
  WHERE pvc.pricing_version_id = p_pricing_version_id
    AND p.plan_code IN ('FREE', 'PAID', 'SUPER_PAID', 'ENTERPRISE')
    AND pvc.is_visible = true;

  IF v_plan_count < 4 THEN
    v_errors := array_append(v_errors, 'All four customer-facing plans (FREE, PAID, SUPER_PAID, ENTERPRISE) must be configured and visible.');
  END IF;

  -- Check Free 7-day validity rule
  SELECT pvc.validity_days INTO v_free_validity
  FROM public.pms_plan_version_configs pvc
  JOIN public.pms_account_plans p ON p.id = pvc.plan_id
  WHERE pvc.pricing_version_id = p_pricing_version_id
    AND p.plan_code = 'FREE'
  LIMIT 1;

  IF COALESCE(v_free_validity, 0) <> 7 THEN
    v_errors := array_append(v_errors, 'Free plan validity_days must be exactly 7 days per confirmed RevOS product policy.');
  END IF;

  -- Check 3 Paid offers
  SELECT COUNT(*) INTO v_paid_offers
  FROM public.pms_pricing_offers o
  WHERE o.pricing_version_id = p_pricing_version_id
    AND o.offer_code IN ('PAID_MONTHLY', 'PAID_ANNUAL_AUTO', 'PAID_ANNUAL_MANUAL')
    AND o.is_available = true;

  IF v_paid_offers <> 3 THEN
    v_errors := array_append(v_errors, 'Paid (Professional) plan must have all 3 active offers: PAID_MONTHLY, PAID_ANNUAL_AUTO, and PAID_ANNUAL_MANUAL.');
  END IF;

  -- Check 3 Super Paid offers
  SELECT COUNT(*) INTO v_super_paid_offers
  FROM public.pms_pricing_offers o
  WHERE o.pricing_version_id = p_pricing_version_id
    AND o.offer_code IN ('SUPER_PAID_MONTHLY', 'SUPER_PAID_ANNUAL_AUTO', 'SUPER_PAID_ANNUAL_MANUAL')
    AND o.is_available = true;

  IF v_super_paid_offers <> 3 THEN
    v_errors := array_append(v_errors, 'Super Paid (Elite) plan must have all 3 active offers: SUPER_PAID_MONTHLY, SUPER_PAID_ANNUAL_AUTO, and SUPER_PAID_ANNUAL_MANUAL.');
  END IF;

  -- Check Enterprise config
  SELECT COUNT(*) INTO v_ent_cfg_count
  FROM public.pms_enterprise_pricing_configs ec
  WHERE ec.pricing_version_id = p_pricing_version_id;

  IF v_ent_cfg_count <> 1 THEN
    v_errors := array_append(v_errors, 'Enterprise per-seat indicative pricing configuration must be present.');
  END IF;

  -- Check internal admin features never leaked
  SELECT COUNT(*) INTO v_internal_exposed
  FROM public.pms_plan_feature_presentations fp
  WHERE fp.pricing_version_id = p_pricing_version_id
    AND fp.feature_id IN ('PA-001', 'PA-002')
    AND (fp.is_customer_facing = true OR fp.is_visible = true);

  IF v_internal_exposed > 0 THEN
    v_errors := array_append(v_errors, 'Internal Platform Admin features (PA-001, PA-002) must never be customer-facing or visible.');
  END IF;

  -- Warning if no customer-facing feature presentations configured yet
  IF NOT EXISTS (
    SELECT 1 FROM public.pms_plan_feature_presentations
    WHERE pricing_version_id = p_pricing_version_id AND is_visible = true
  ) THEN
    v_warnings := array_append(v_warnings, 'No visible customer-facing feature presentation rows are configured for this version.');
  END IF;

  RETURN jsonb_build_object(
    'valid', COALESCE(array_length(v_errors, 1), 0) = 0,
    'error_count', COALESCE(array_length(v_errors, 1), 0),
    'warning_count', COALESCE(array_length(v_warnings, 1), 0),
    'errors', to_jsonb(v_errors),
    'warnings', to_jsonb(v_warnings)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.pms_validate_pricing_version_db(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pms_validate_pricing_version_db(UUID) TO service_role;

-- ------------------------------------------------------------------------------
-- 14. INITIAL DRAFT SEED RPC (IDEMPOTENT, CONFIRMED USD LAUNCH COMMERCIAL MODEL)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.seed_pms_initial_draft(
  p_actor_user_id UUID DEFAULT NULL,
  p_version_code TEXT DEFAULT 'PMS-1.0'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_id UUID;
  v_version_id UUID;
  v_free_plan_id UUID;
  v_paid_plan_id UUID;
  v_super_plan_id UUID;
  v_ent_plan_id UUID;
  v_ent_offer_id UUID;
  v_cat_core UUID;
  v_cat_gtmos UUID;
  v_cat_lead UUID;
  v_cat_pipe UUID;
  v_cat_ri UUID;
  v_cat_ve UUID;
  v_cat_usage UUID;
  v_cat_org UUID;
BEGIN
  -- Return existing version immediately if version_code already seeded
  SELECT id INTO v_existing_id
  FROM public.pms_pricing_versions
  WHERE version_code = p_version_code
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RETURN v_existing_id;
  END IF;

  PERFORM set_config('pms.seeding_draft', 'true', true);

  -- 1. Seed 4 stable commercial account plans
  INSERT INTO public.pms_account_plans (plan_code, internal_plan_name, efme_role_key, account_category, is_customer_facing, display_order)
  VALUES
    ('FREE', 'Free User', 'free_user', 'Free', true, 1),
    ('PAID', 'Paid User', 'paid_user', 'Paid', true, 2),
    ('SUPER_PAID', 'Super Paid User', 'super_paid_user', 'Super Paid', true, 3),
    ('ENTERPRISE', 'Enterprise User', 'enterprise_user', 'Enterprise', true, 4)
  ON CONFLICT (plan_code) DO UPDATE SET
    internal_plan_name = EXCLUDED.internal_plan_name,
    efme_role_key = EXCLUDED.efme_role_key,
    account_category = EXCLUDED.account_category,
    display_order = EXCLUDED.display_order;

  SELECT id INTO v_free_plan_id FROM public.pms_account_plans WHERE plan_code = 'FREE';
  SELECT id INTO v_paid_plan_id FROM public.pms_account_plans WHERE plan_code = 'PAID';
  SELECT id INTO v_super_plan_id FROM public.pms_account_plans WHERE plan_code = 'SUPER_PAID';
  SELECT id INTO v_ent_plan_id FROM public.pms_account_plans WHERE plan_code = 'ENTERPRISE';

  -- 2. Create initial DRAFT pricing version
  INSERT INTO public.pms_pricing_versions (
    version_code,
    version_name,
    status,
    validation_status,
    reconciliation_status,
    currency_code,
    change_summary,
    created_by,
    updated_by
  )
  VALUES (
    p_version_code,
    'RevOS Commercial Launch Baseline v1.0',
    'DRAFT',
    'NOT_RUN',
    'PENDING',
    'USD',
    'Initial USD pricing baseline: Free (7-day), Professional ($49.99/mo, $555/yr), Elite ($69.99/mo, $777/yr), Enterprise ($399/seat/mo, 24-mo min prepaid).',
    p_actor_user_id,
    p_actor_user_id
  )
  RETURNING id INTO v_version_id;

  -- 3. Seed version-specific plan presentations (Professional & Elite public naming)
  INSERT INTO public.pms_plan_version_configs (
    pricing_version_id,
    plan_id,
    display_name,
    short_description,
    long_description,
    target_customer_description,
    value_proposition,
    display_badge,
    highlighted,
    display_order,
    validity_days,
    cta_label,
    cta_route,
    is_visible
  )
  VALUES
    (
      v_version_id,
      v_free_plan_id,
      'Free',
      'Explore RevOS core engines with a 7-day introductory workspace.',
      'Experience structured Go-To-Market planning, lead qualification, pipeline assessment, and value engineering workflows with no payment required.',
      'Individual evaluators exploring RevOS structured revenue methodologies.',
      'Validate RevOS structured workflows across core engines risk-free for 7 days.',
      '7-Day Trial',
      false,
      1,
      7,
      'Start Free',
      '/auth?mode=signup',
      true
    ),
    (
      v_version_id,
      v_paid_plan_id,
      'Professional',
      'Expanded AI workflows and commercial execution capacity for individual revenue professionals.',
      'Unlock operational GTMOS AI synthesis, SWOT & TOWS pipeline intelligence, Business Case Intelligence, and increased campaign, lead, and pipeline quotas.',
      'Account executives, founders, and sales professionals managing active commercial pipelines.',
      'Accelerate daily GTM execution and opportunity winability with AI-assisted playbooks.',
      NULL,
      false,
      2,
      NULL,
      'Choose Professional',
      '',
      true
    ),
    (
      v_version_id,
      v_super_plan_id,
      'Elite',
      'Full Revenue Intelligence, Monte Carlo simulation, and strategic AI diagnostics.',
      'Built for senior commercial leaders requiring Revenue Intelligence, GTM Simulation, AI Market Penetration Advisor, Executive Dashboards, and question-level AI signal audits.',
      'Revenue leaders, strategic sellers, and high-velocity GTM operators.',
      'Maximize forecast confidence and win probability with executive intelligence and full AI signal audits.',
      'Most Popular',
      true,
      3,
      NULL,
      'Choose Elite',
      '',
      true
    ),
    (
      v_version_id,
      v_ent_plan_id,
      'Enterprise',
      'Organization-wide deployment with centralized governance, hierarchy visibility, and seat-scaled pools.',
      'Deploy RevOS across multi-team commercial organizations with UOAMS hierarchy, organizational roles, pooled AI credits, seat-scaled allowances, and dedicated sales agreements.',
      'Multi-team B2B revenue organizations requiring centralized governance and hierarchical visibility.',
      'Unify commercial teams on one governed operating system with 21-day post-expiration retention and enterprise controls.',
      'Custom Scale',
      false,
      4,
      NULL,
      'Contact Sales',
      '/about/contact',
      true
    );

  -- 4. Seed all 8 pricing offers (Free + 3 Paid + 3 Super Paid + Enterprise per-seat)
  INSERT INTO public.pms_pricing_offers (
    pricing_version_id,
    plan_id,
    offer_code,
    offer_name,
    billing_model,
    billing_interval,
    term_months,
    renewal_mode,
    price_amount,
    currency_code,
    price_unit,
    price_reference_period,
    reference_monthly_price,
    discount_percentage,
    renewal_price_amount,
    renewal_currency_code,
    renewal_price_policy,
    is_online_checkout_allowed,
    is_available,
    display_order
  )
  VALUES
    (
      v_version_id, v_free_plan_id, 'FREE_ACCESS', 'Free Access (7 Days)',
      'FREE', 'NONE', NULL, 'NOT_APPLICABLE',
      0.00, 'USD', 'NONE', 'NONE', NULL, 0.00, NULL, NULL, 'NOT_APPLICABLE',
      false, true, 1
    ),
    (
      v_version_id, v_paid_plan_id, 'PAID_MONTHLY', 'Professional Monthly Subscription',
      'SUBSCRIPTION', 'MONTHLY', 1, 'AUTO',
      49.99, 'USD', 'ACCOUNT', 'MONTH', 49.99, 0.00, 49.99, 'USD', 'SAME_AS_INITIAL',
      true, true, 2
    ),
    (
      v_version_id, v_paid_plan_id, 'PAID_ANNUAL_AUTO', 'Professional 12-Month Prepaid (Auto-Renew)',
      'PREPAID_TERM', 'ANNUAL', 12, 'AUTO',
      555.00, 'USD', 'ACCOUNT', 'TERM', 49.99, 7.50, 555.00, 'USD', 'SAME_AS_INITIAL',
      true, true, 3
    ),
    (
      v_version_id, v_paid_plan_id, 'PAID_ANNUAL_MANUAL', 'Professional 12-Month Prepaid (Manual Renewal)',
      'PREPAID_TERM', 'ANNUAL', 12, 'MANUAL',
      555.00, 'USD', 'ACCOUNT', 'TERM', 49.99, 7.50, NULL, NULL, 'CURRENT_PUBLISHED_PRICE',
      true, true, 4
    ),
    (
      v_version_id, v_super_plan_id, 'SUPER_PAID_MONTHLY', 'Elite Monthly Subscription',
      'SUBSCRIPTION', 'MONTHLY', 1, 'AUTO',
      69.99, 'USD', 'ACCOUNT', 'MONTH', 69.99, 0.00, 69.99, 'USD', 'SAME_AS_INITIAL',
      true, true, 5
    ),
    (
      v_version_id, v_super_plan_id, 'SUPER_PAID_ANNUAL_AUTO', 'Elite 12-Month Prepaid (Auto-Renew)',
      'PREPAID_TERM', 'ANNUAL', 12, 'AUTO',
      777.00, 'USD', 'ACCOUNT', 'TERM', 69.99, 7.50, 777.00, 'USD', 'SAME_AS_INITIAL',
      true, true, 6
    ),
    (
      v_version_id, v_super_plan_id, 'SUPER_PAID_ANNUAL_MANUAL', 'Elite 12-Month Prepaid (Manual Renewal)',
      'PREPAID_TERM', 'ANNUAL', 12, 'MANUAL',
      777.00, 'USD', 'ACCOUNT', 'TERM', 69.99, 7.50, NULL, NULL, 'CURRENT_PUBLISHED_PRICE',
      true, true, 7
    ),
    (
      v_version_id, v_ent_plan_id, 'ENTERPRISE_PER_SEAT', 'Enterprise Per-Seat Indicative Pricing',
      'OFFLINE_CONTRACT', 'MONTHLY', 24, 'NOT_APPLICABLE',
      399.00, 'USD', 'SEAT', 'MONTH', 399.00, 0.00, NULL, NULL, 'NOT_APPLICABLE',
      false, true, 8
    );

  SELECT id INTO v_ent_offer_id
  FROM public.pms_pricing_offers
  WHERE pricing_version_id = v_version_id AND offer_code = 'ENTERPRISE_PER_SEAT';

  -- 5. Seed Enterprise per-seat indicative config ($399/seat/month, min 24 months prepaid)
  INSERT INTO public.pms_enterprise_pricing_configs (
    pricing_version_id,
    price_offer_id,
    indicative_price_per_seat,
    currency_code,
    reference_period,
    minimum_term_months,
    prepaid_required,
    minimum_seats,
    default_seats,
    maximum_display_seats,
    show_calculator,
    pricing_disclaimer,
    contact_sales_label,
    contact_sales_route
  )
  VALUES (
    v_version_id,
    v_ent_offer_id,
    399.00,
    'USD',
    'MONTH',
    24,
    true,
    5,
    10,
    250,
    true,
    'Indicative per-seat rate of $399 USD/seat/month with a minimum 24-month prepaid agreement. Final Enterprise contract pricing and volume terms are agreed offline with RevOS Sales.',
    'Contact Sales',
    '/about/contact'
  );

  -- 6. Seed 8 comparison matrix categories
  INSERT INTO public.pms_feature_categories (pricing_version_id, category_code, category_name, category_description, display_order)
  VALUES
    (v_version_id, 'CORE_ENGINES', 'Core Revenue Engines', 'Foundational structured engines powering GTM, qualification, pipeline assessment, and value engineering.', 1),
    (v_version_id, 'GTMOS_ADV', 'GTMOS Advanced Capabilities', 'AI synthesis, ICP/persona regeneration, GTM simulation, advisor, and executive reporting.', 2),
    (v_version_id, 'LEAD_INT', 'Lead Qualification Intelligence', 'Question-level AI signal audits across MQL, SQL, and OQ stages plus executive insights.', 3),
    (v_version_id, 'PIPE_INT', 'Pipeline Assessment Intelligence', 'SWOT/TOWS strategic diagnostics, winning strategy playbooks, signal audits, and business case integration.', 4),
    (v_version_id, 'REV_INT', 'Revenue Intelligence', 'Multi-pipeline executive trajectory modeling and cross-portfolio intelligence.', 5),
    (v_version_id, 'VALUE_ENG', 'Value Engineering', 'Commercial business-case modeling and ROI realization.', 6),
    (v_version_id, 'USAGE_ALLOWANCES', 'Usage & Account Allowances', 'EFME-governed AI credit allowances, entity quotas, seat licensing, and validity rules.', 7),
    (v_version_id, 'ENTERPRISE_ORG', 'Enterprise Organizational Capabilities', 'Verified UOAMS multi-user organization, hierarchy, and governance capabilities.', 8);

  SELECT id INTO v_cat_core FROM public.pms_feature_categories WHERE pricing_version_id = v_version_id AND category_code = 'CORE_ENGINES';
  SELECT id INTO v_cat_gtmos FROM public.pms_feature_categories WHERE pricing_version_id = v_version_id AND category_code = 'GTMOS_ADV';
  SELECT id INTO v_cat_lead FROM public.pms_feature_categories WHERE pricing_version_id = v_version_id AND category_code = 'LEAD_INT';
  SELECT id INTO v_cat_pipe FROM public.pms_feature_categories WHERE pricing_version_id = v_version_id AND category_code = 'PIPE_INT';
  SELECT id INTO v_cat_ri FROM public.pms_feature_categories WHERE pricing_version_id = v_version_id AND category_code = 'REV_INT';
  SELECT id INTO v_cat_ve FROM public.pms_feature_categories WHERE pricing_version_id = v_version_id AND category_code = 'VALUE_ENG';
  SELECT id INTO v_cat_usage FROM public.pms_feature_categories WHERE pricing_version_id = v_version_id AND category_code = 'USAGE_ALLOWANCES';
  SELECT id INTO v_cat_org FROM public.pms_feature_categories WHERE pricing_version_id = v_version_id AND category_code = 'ENTERPRISE_ORG';

  -- 7. Seed feature presentations dynamically from live public.feature_catalog (excluding PA-001/PA-002 from public display)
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
  SELECT
    v_version_id,
    fc.id,
    CASE
      WHEN fc.id IN ('GTMOS-000', 'LEAD-000', 'PIPE-000') THEN v_cat_core
      WHEN fc.id = 'REV-000' THEN v_cat_ri
      WHEN fc.id = 'T-VE-000' THEN v_cat_ve
      WHEN fc.id LIKE 'GTMOS-%' THEN v_cat_gtmos
      WHEN fc.id LIKE 'LEAD-%' THEN v_cat_lead
      WHEN fc.id LIKE 'PIPE-%' THEN v_cat_pipe
      ELSE v_cat_core
    END,
    fc.feature_name,
    fc.description,
    fc.description,
    fc.display_order,
    CASE WHEN fc.id IN ('PA-001', 'PA-002') THEN false ELSE true END,
    CASE WHEN fc.id IN ('PA-001', 'PA-002') THEN false ELSE true END,
    true,
    NOW()
  FROM public.feature_catalog fc
  ORDER BY fc.display_order ASC;

  -- 8. Seed entitlement presentations dynamically from live public.entitlement_catalog (hiding internal RPM/RPD rate limits)
  INSERT INTO public.pms_plan_entitlement_presentations (
    pricing_version_id,
    entitlement_id,
    category_id,
    display_name,
    short_description,
    unit_display_label,
    period_label,
    enterprise_scaling_note,
    display_order,
    is_internal_only,
    is_visible,
    source_verified,
    last_verified_at
  )
  SELECT
    v_version_id,
    ec.id,
    v_cat_usage,
    ec.entitlement_name,
    ec.description,
    ec.unit_label,
    CASE
      WHEN ec.id = 'ENT-001' THEN 'Monthly reset (PT)'
      WHEN ec.id = 'ENT-007' THEN 'Post-expiration retention'
      WHEN ec.id = 'ENT-010' THEN 'Account validity period'
      ELSE 'Plan allowance'
    END,
    CASE
      WHEN ec.seat_scalable = true THEN 'Scales linearly per purchased Enterprise seat'
      ELSE NULL
    END,
    ec.display_order,
    CASE WHEN ec.id IN ('ENT-008', 'ENT-009') THEN true ELSE false END,
    CASE WHEN ec.id IN ('ENT-008', 'ENT-009') THEN false ELSE true END,
    true,
    NOW()
  FROM public.entitlement_catalog ec
  ORDER BY ec.display_order ASC;

  -- 9. Seed verified Enterprise organizational capabilities from live UOAMS implementation
  INSERT INTO public.pms_enterprise_capability_presentations (
    pricing_version_id,
    plan_id,
    capability_code,
    capability_name,
    capability_description,
    uoams_reference,
    implementation_status,
    source_verified,
    verified_by,
    verified_at,
    display_order,
    is_visible
  )
  VALUES
    (
      v_version_id, v_ent_plan_id, 'UOAMS_ORG_UNITS',
      'Organizational Unit Hierarchy',
      'Structure divisions, regions, departments, and teams with ancestor/descendant visibility closures.',
      'public.organization_units / public.organization_unit_closure',
      'VERIFIED', true, p_actor_user_id, NOW(), 1, true
    ),
    (
      v_version_id, v_ent_plan_id, 'UOAMS_REPORTING_HIERARCHY',
      'Reporting Line Governance & Manager Rollups',
      'Independent manager-subordinate reporting hierarchy with descendant visibility and deal reassignment.',
      'public.membership_reporting_relationships / public.membership_reporting_closure',
      'VERIFIED', true, p_actor_user_id, NOW(), 2, true
    ),
    (
      v_version_id, v_ent_plan_id, 'UOAMS_ORG_ROLES',
      'Organization-Level Roles & Permissions',
      'Centralized org role templates (Owner, Org Admin, Dept Admin, Manager, Member) with scoped permissions.',
      'public.organization_roles / public.organization_role_permissions',
      'VERIFIED', true, p_actor_user_id, NOW(), 3, true
    ),
    (
      v_version_id, v_ent_plan_id, 'UOAMS_SEAT_POOLING',
      'Centralized Seat License Allocation & Pooled AI Credits',
      'Manage purchased Enterprise seat licenses and seat-scaled shared organization AI credit and quota pools.',
      'public.membership_license_allocations / public.organization_subscriptions',
      'VERIFIED', true, p_actor_user_id, NOW(), 4, true
    ),
    (
      v_version_id, v_ent_plan_id, 'UOAMS_RECORD_SHARING',
      'Controlled Record Sharing & Cross-Tenant Isolation',
      'Explicit view/edit record sharing across collaborators with strict per-organization tenant isolation.',
      'public.record_access_shares / public.uoam_can_access_pipeline',
      'VERIFIED', true, p_actor_user_id, NOW(), 5, true
    );

  -- 10. Seed plan-level benefit highlights for cards
  INSERT INTO public.pms_plan_benefit_profiles (
    pricing_version_id, plan_id, benefit_code, benefit_title, benefit_description,
    benefit_category, source_system, source_reference, display_order
  )
  VALUES
    (v_version_id, v_free_plan_id, 'FREE_CORE', 'Core Revenue Engines', 'Access GTMOS, Lead Qualification, Pipeline Assessment, and Value Engineering foundations.', 'CORE_CAPABILITY', 'EFME', 'GTMOS-000,LEAD-000,PIPE-000,T-VE-000', 1),
    (v_version_id, v_free_plan_id, 'FREE_VALIDITY', '7-Day Evaluation Access', '7-day account validity with 7-day post-expiration workspace retention.', 'ACCOUNT_VALIDITY', 'EFME', 'ENT-010,ENT-007', 2),
    (v_version_id, v_paid_plan_id, 'PAID_AI_WORKFLOWS', 'GTMOS & Pipeline AI Enrichment', 'Full GTMOS AI enrichment, ICP/persona regeneration, SWOT & TOWS intelligence, and Business Case integration.', 'ADVANCED_CAPABILITY', 'EFME', 'GTMOS-001..010,PIPE-001,PIPE-002,PIPE-006', 1),
    (v_version_id, v_paid_plan_id, 'PAID_QUOTAS', 'Expanded Commercial Capacity', 'Higher monthly AI credits, 10 GTMOS campaigns, 50 leads, and 20 pipeline opportunities.', 'USAGE_ALLOWANCE', 'EFME', 'ENT-001..005', 2),
    (v_version_id, v_super_plan_id, 'ELITE_INTELLIGENCE', 'Revenue Intelligence & Executive Suite', 'Unlock Revenue Intelligence Engine, GTM Monte Carlo Simulation, AI Advisor, Executive Dashboard & PDF Reports.', 'AI_INTELLIGENCE', 'EFME', 'REV-000,GTMOS-011..014', 1),
    (v_version_id, v_super_plan_id, 'ELITE_SIGNAL_AUDITS', 'Question-Level AI Signal Audits', 'Granular MQL, SQL, OQ, and Pipeline signal audits plus Winning Strategy playbooks.', 'ADVANCED_CAPABILITY', 'EFME', 'LEAD-001..004,PIPE-003..005', 2),
    (v_version_id, v_ent_plan_id, 'ENT_UOAMS', 'Enterprise Hierarchy & Governance', 'Multi-unit organization hierarchy, reporting visibility, seat allocation, and pooled AI credits.', 'ORGANIZATIONAL_CAPABILITY', 'UOAMS', 'UOAMS_ORG_UNITS,UOAMS_SEAT_POOLING', 1),
    (v_version_id, v_ent_plan_id, 'ENT_SCALE', 'Seat-Scaled Allowances & 21-Day Retention', 'Highest per-seat allowances across all engines plus 21-day post-expiration data retention.', 'USAGE_ALLOWANCE', 'EFME', 'ENT-001..007', 2);

  -- 11. Seed public pricing page content blocks (Hero, Annual/Renewal explanations, FAQs, Legal notices)
  INSERT INTO public.pms_pricing_page_contents (
    pricing_version_id, content_key, content_type, content_title, content_body, display_location, display_order
  )
  VALUES
    (
      v_version_id,
      'PRICING_PAGE_HEADLINE',
      'TEXT',
      'Pricing Page Headline',
      jsonb_build_object('text', 'Transparent Revenue Operating System Pricing'),
      'HERO',
      1
    ),
    (
      v_version_id,
      'PRICING_PAGE_SUBHEADLINE',
      'TEXT',
      'Pricing Page Subheadline',
      jsonb_build_object('text', 'Choose the plan and renewal arrangement tailored to your revenue execution stage—from 7-day exploration to multi-team Enterprise governance.'),
      'HERO',
      2
    ),
    (
      v_version_id,
      'ANNUAL_DISCOUNT_EXPLANATION',
      'TEXT',
      'Annual Prepaid Savings',
      jsonb_build_object('text', 'Save 7.5% compared to 12 monthly payments when paying upfront for a 12-month term. Choose automatic renewal or manual renewal with zero unexpected auto-charges.'),
      'BILLING_SELECTOR',
      3
    ),
    (
      v_version_id,
      'SUBSCRIPTION_RENEWAL_EXPLANATION',
      'TEXT',
      'Automatic vs. Manual Renewal',
      jsonb_build_object('text', 'Monthly subscriptions and 12-month automatic-renewal prepaid plans renew automatically unless canceled prior to renewal. 12-month manual-renewal prepaid plans expire cleanly at term end unless you renew.'),
      'BILLING_SELECTOR',
      4
    ),
    (
      v_version_id,
      'ENTERPRISE_PRICING_DISCLAIMER',
      'TEXT',
      'Enterprise Commercial Terms',
      jsonb_build_object('text', 'Enterprise pricing is indicative per seat per month with a minimum 24-month prepaid commitment. Final pricing, seat schedules, and contract terms are executed offline with RevOS Sales.'),
      'ENTERPRISE_SECTION',
      5
    ),
    (
      v_version_id,
      'PRICING_TERMS_NOTICE',
      'TEXT',
      'Merchant of Record & Terms Notice',
      jsonb_build_object('text', 'All online orders are conducted by Paddle.com as Merchant of Record. Paid plans and usage entitlements are governed by the RevOS Terms of Service and Refund & Cancellation Policy.'),
      'LEGAL_NOTICE',
      6
    ),
    (
      v_version_id,
      'PRICING_FAQ',
      'FAQ_LIST',
      'Frequently Asked Questions',
      jsonb_build_array(
        jsonb_build_object(
          'question', 'What is the difference between Professional (Paid) and Elite (Super Paid)?',
          'answer', 'Professional unlocks AI enrichment, ICP/persona regeneration, SWOT/TOWS, and Business Case Intelligence. Elite adds Revenue Intelligence, Monte Carlo GTM Simulation, AI Market Penetration Advisor, Executive Dashboards, GTM Reports, and full question-level AI signal audits.'
        ),
        jsonb_build_object(
          'question', 'What happens when my 7-day Free account expires?',
          'answer', 'Free accounts include 7 days of full evaluation access across core engines. After expiration, your workspace data is retained for 7 days under our post-expiration retention policy so you can upgrade seamlessly.'
        ),
        jsonb_build_object(
          'question', 'Do annual automatic and manual prepaid plans include the exact same features?',
          'answer', 'Yes. Billing arrangement and renewal mode do not change your feature eligibility or usage allowances—only how you pay and renew.'
        ),
        jsonb_build_object(
          'question', 'How does Enterprise per-seat pricing work?',
          'answer', 'Enterprise accounts are configured at an indicative rate of $399 USD per seat/month with a minimum 24-month prepaid term and scale AI credits and quotas across your organization. Contact RevOS Sales to finalize your agreement.'
        )
      ),
      'FAQ_SECTION',
      7
    );

  -- 12. Record initial draft creation in audit tables
  INSERT INTO public.pms_audit_events (
    pricing_version_id,
    actor_user_id,
    actor_role,
    action_type,
    entity_type,
    entity_id,
    result,
    reason,
    new_values
  )
  VALUES (
    v_version_id,
    p_actor_user_id,
    'system',
    'SEED_INITIAL_DRAFT',
    'pms_pricing_versions',
    v_version_id::text,
    'SUCCESS',
    'Seeded initial PMS commercial draft version',
    jsonb_build_object('version_code', p_version_code, 'currency_code', 'USD', 'status', 'DRAFT')
  );

  PERFORM set_config('pms.seeding_draft', 'false', true);

  RETURN v_version_id;
END;
$$;

REVOKE ALL ON FUNCTION public.seed_pms_initial_draft(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_pms_initial_draft(UUID, TEXT) TO service_role;

-- Execute idempotent seed on initial migration application
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.pms_pricing_versions LIMIT 1) THEN
    PERFORM public.seed_pms_initial_draft(NULL, 'PMS-1.0');
  END IF;
END $$;
