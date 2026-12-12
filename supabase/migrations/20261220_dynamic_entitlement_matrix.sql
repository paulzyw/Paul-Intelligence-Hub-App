-- ==============================================================================
-- REVOS DYNAMIC ENTITLEMENT ACCESS CONTROL MATRIX & QUOTA ENFORCEMENT MIGRATION
-- Migration: 20261220_dynamic_entitlement_matrix.sql
--
-- Features:
--   1. Creates public.entitlement_catalog (10 canonical entitlements ENT-001..ENT-010)
--   2. Creates public.role_entitlement_matrix (10 items x 7 commercial roles)
--   3. Seeds all 10 entitlements & 70 matrix cells per confirmed matrix:
--        - ENT-001..ENT-005 seat-scalable for Enterprise (x Purchased Seats)
--        - ENT-006 User Seats (base = 1; Enterprise scales via Purchased Seats)
--        - ENT-007 Data Retention Days After Expiration (7; 21 for Enterprise)
--        - ENT-008 RPM (1 | 3 | 6 | 6 | 6 | 15 | 15)
--        - ENT-009 RPD (20 | 50 | 50 | 50 | 50 | 500 | 500)
--        - ENT-010 Valid Period (fixed_days=7 for Free; purchased_period for Paid/Super Paid/Enterprise; configurable for Strategic Partner/Admins)
--   4. Adds valid_period_mode & valid_days to public.organization_subscriptions + sync trigger
--   5. Upgrades handle_new_user() & adds get_role_entitlement_defaults()
--   6. Upgrades check_gemini_quota_access() to hard-block Monthly AI Credits,
--      RPM, RPD, and Expiration for BOTH Personal and Enterprise across ALL 7 roles
--   7. Adds check_revos_quantity_quota() RPC & BEFORE INSERT/UPDATE DB guard triggers
--      on revos_gtmos_strategies, mql_leads, and pipeline_opportunities
--   8. Applies Post-May 2026 least-privilege GRANTs & strict RLS (zero anon access)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ENTITLEMENT CATALOG TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.entitlement_catalog (
  id TEXT PRIMARY KEY,                       -- 'ENT-001' .. 'ENT-010'
  entitlement_key TEXT NOT NULL UNIQUE,      -- 'monthly_ai_credits', 'gtmos_campaigns_quantity', etc.
  entitlement_name TEXT NOT NULL,            -- User-facing display label
  category TEXT NOT NULL,                    -- 'AI Credits' | 'Engine Quantities' | 'Seats & Retention' | 'Rate Limits' | 'Subscription Period'
  value_type TEXT NOT NULL DEFAULT 'integer' CHECK (value_type IN ('numeric', 'integer', 'period')),
  seat_scalable BOOLEAN NOT NULL DEFAULT false,
  unit_label TEXT,
  display_order INT NOT NULL DEFAULT 0,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 2. DYNAMIC ROLE ENTITLEMENT MATRIX TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.role_entitlement_matrix (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role TEXT NOT NULL CHECK (
    role IN (
      'free_user',
      'paid_user',
      'super_paid_user',
      'enterprise_user',
      'strategic_partner',
      'revos_admin',
      'super_admin'
    )
  ),
  entitlement_id TEXT NOT NULL REFERENCES public.entitlement_catalog(id) ON DELETE CASCADE,
  numeric_value NUMERIC(18, 4),
  period_mode TEXT CHECK (period_mode IS NULL OR period_mode IN ('fixed_days', 'purchased_period', 'configurable')),
  period_days INTEGER CHECK (period_days IS NULL OR period_days >= 1),
  period_label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_role_entitlement_matrix UNIQUE (role, entitlement_id)
);

CREATE INDEX IF NOT EXISTS idx_entitlement_catalog_key
  ON public.entitlement_catalog(entitlement_key);
CREATE INDEX IF NOT EXISTS idx_role_entitlement_matrix_lookup
  ON public.role_entitlement_matrix(role, entitlement_id);

-- ------------------------------------------------------------------------------
-- 3. SEED 10 ENTITLEMENT DEFINITIONS INTO public.entitlement_catalog
-- ------------------------------------------------------------------------------
INSERT INTO public.entitlement_catalog (
  id,
  entitlement_key,
  entitlement_name,
  category,
  value_type,
  seat_scalable,
  unit_label,
  display_order,
  description
)
VALUES
  ('ENT-001', 'monthly_ai_credits', 'Monthly AI Credits', 'AI Credits', 'numeric', true, 'credits/mo', 1, 'Monthly AI Credit allowance (scales per purchased seat for Enterprise organizations)'),
  ('ENT-002', 'gtmos_campaigns_quantity', 'GTMOS Campaigns Quantity', 'Engine Quantities', 'integer', true, 'campaigns', 2, 'Maximum GTMOS strategy campaigns allowed (scales per purchased seat for Enterprise)'),
  ('ENT-003', 'leads_quantity', 'Leads Quantity (MQL/SQL/OQ)', 'Engine Quantities', 'integer', true, 'leads', 3, 'Maximum qualified lead records across MQL, SQL, and OQ stages (scales per seat for Enterprise)'),
  ('ENT-004', 'pipeline_opportunities_quantity', 'Pipeline Opportunities Quantity', 'Engine Quantities', 'integer', true, 'opportunities', 4, 'Maximum active pipeline opportunities allowed (scales per purchased seat for Enterprise)'),
  ('ENT-005', 've_business_case_quantity', 'VE-Business Case Quantity', 'Engine Quantities', 'integer', true, 'cases', 5, 'Maximum Value Engineering business cases allowed (scales per purchased seat for Enterprise)'),
  ('ENT-006', 'user_seats', 'User Seats', 'Seats & Retention', 'integer', false, 'seats', 6, 'Default provisioned user seats / licenses (1 per account; Enterprise multiplier base)'),
  ('ENT-007', 'data_retention_days', 'Data Retention Days After Expiration', 'Seats & Retention', 'integer', false, 'days', 7, 'Grace period in days before expired workspace data is purged (flat, non-seat-scaled)'),
  ('ENT-008', 'rpm_limit', 'RPM', 'Rate Limits', 'integer', false, 'req/min', 8, 'Requests per minute rate limit across Gemini intelligence calls (flat)'),
  ('ENT-009', 'rpd_limit', 'RPD', 'Rate Limits', 'integer', false, 'req/day', 9, 'Requests per day rate limit across Gemini intelligence calls (flat)'),
  ('ENT-010', 'valid_period', 'Valid Period', 'Subscription Period', 'period', false, 'validity', 10, 'Initial subscription validity rule (Free: fixed 7 days; Paid/Super Paid/Enterprise: Purchased Period; Strategic Partner/Admins: Configurable)')
ON CONFLICT (id) DO UPDATE SET
  entitlement_key = EXCLUDED.entitlement_key,
  entitlement_name = EXCLUDED.entitlement_name,
  category = EXCLUDED.category,
  value_type = EXCLUDED.value_type,
  seat_scalable = EXCLUDED.seat_scalable,
  unit_label = EXCLUDED.unit_label,
  display_order = EXCLUDED.display_order,
  description = EXCLUDED.description,
  updated_at = NOW();

-- ------------------------------------------------------------------------------
-- 4. SEED 70 CANONICAL CELLS INTO public.role_entitlement_matrix
-- ------------------------------------------------------------------------------
INSERT INTO public.role_entitlement_matrix (
  role,
  entitlement_id,
  numeric_value,
  period_mode,
  period_days,
  period_label
)
VALUES
  -- ENT-001 Monthly AI Credits: 100 | 500 | 1000 | 1500 | 1000 | 1000 | 1000
  ('free_user', 'ENT-001', 100, NULL, NULL, NULL),
  ('paid_user', 'ENT-001', 500, NULL, NULL, NULL),
  ('super_paid_user', 'ENT-001', 1000, NULL, NULL, NULL),
  ('enterprise_user', 'ENT-001', 1500, NULL, NULL, NULL),
  ('strategic_partner', 'ENT-001', 1000, NULL, NULL, NULL),
  ('revos_admin', 'ENT-001', 1000, NULL, NULL, NULL),
  ('super_admin', 'ENT-001', 1000, NULL, NULL, NULL),

  -- ENT-002 GTMOS Campaigns Quantity: 1 | 10 | 20 | 30 | 20 | 20 | 20
  ('free_user', 'ENT-002', 1, NULL, NULL, NULL),
  ('paid_user', 'ENT-002', 10, NULL, NULL, NULL),
  ('super_paid_user', 'ENT-002', 20, NULL, NULL, NULL),
  ('enterprise_user', 'ENT-002', 30, NULL, NULL, NULL),
  ('strategic_partner', 'ENT-002', 20, NULL, NULL, NULL),
  ('revos_admin', 'ENT-002', 20, NULL, NULL, NULL),
  ('super_admin', 'ENT-002', 20, NULL, NULL, NULL),

  -- ENT-003 Leads Quantity (MQL/SQL/OQ): 5 | 50 | 100 | 200 | 100 | 100 | 100
  ('free_user', 'ENT-003', 5, NULL, NULL, NULL),
  ('paid_user', 'ENT-003', 50, NULL, NULL, NULL),
  ('super_paid_user', 'ENT-003', 100, NULL, NULL, NULL),
  ('enterprise_user', 'ENT-003', 200, NULL, NULL, NULL),
  ('strategic_partner', 'ENT-003', 100, NULL, NULL, NULL),
  ('revos_admin', 'ENT-003', 100, NULL, NULL, NULL),
  ('super_admin', 'ENT-003', 100, NULL, NULL, NULL),

  -- ENT-004 Pipeline Opportunities Quantity: 2 | 20 | 50 | 100 | 50 | 50 | 50
  ('free_user', 'ENT-004', 2, NULL, NULL, NULL),
  ('paid_user', 'ENT-004', 20, NULL, NULL, NULL),
  ('super_paid_user', 'ENT-004', 50, NULL, NULL, NULL),
  ('enterprise_user', 'ENT-004', 100, NULL, NULL, NULL),
  ('strategic_partner', 'ENT-004', 50, NULL, NULL, NULL),
  ('revos_admin', 'ENT-004', 50, NULL, NULL, NULL),
  ('super_admin', 'ENT-004', 50, NULL, NULL, NULL),

  -- ENT-005 VE-Business Case Quantity: 1 | 5 | 20 | 30 | 20 | 20 | 20
  ('free_user', 'ENT-005', 1, NULL, NULL, NULL),
  ('paid_user', 'ENT-005', 5, NULL, NULL, NULL),
  ('super_paid_user', 'ENT-005', 20, NULL, NULL, NULL),
  ('enterprise_user', 'ENT-005', 30, NULL, NULL, NULL),
  ('strategic_partner', 'ENT-005', 20, NULL, NULL, NULL),
  ('revos_admin', 'ENT-005', 20, NULL, NULL, NULL),
  ('super_admin', 'ENT-005', 20, NULL, NULL, NULL),

  -- ENT-006 User Seats: 1 | 1 | 1 | 1 | 1 | 1 | 1
  ('free_user', 'ENT-006', 1, NULL, NULL, NULL),
  ('paid_user', 'ENT-006', 1, NULL, NULL, NULL),
  ('super_paid_user', 'ENT-006', 1, NULL, NULL, NULL),
  ('enterprise_user', 'ENT-006', 1, NULL, NULL, NULL),
  ('strategic_partner', 'ENT-006', 1, NULL, NULL, NULL),
  ('revos_admin', 'ENT-006', 1, NULL, NULL, NULL),
  ('super_admin', 'ENT-006', 1, NULL, NULL, NULL),

  -- ENT-007 Data Retention Days After Expiration: 7 | 7 | 7 | 21 | 7 | 7 | 7
  ('free_user', 'ENT-007', 7, NULL, NULL, NULL),
  ('paid_user', 'ENT-007', 7, NULL, NULL, NULL),
  ('super_paid_user', 'ENT-007', 7, NULL, NULL, NULL),
  ('enterprise_user', 'ENT-007', 21, NULL, NULL, NULL),
  ('strategic_partner', 'ENT-007', 7, NULL, NULL, NULL),
  ('revos_admin', 'ENT-007', 7, NULL, NULL, NULL),
  ('super_admin', 'ENT-007', 7, NULL, NULL, NULL),

  -- ENT-008 RPM: 1 | 3 | 6 | 6 | 6 | 15 | 15
  ('free_user', 'ENT-008', 1, NULL, NULL, NULL),
  ('paid_user', 'ENT-008', 3, NULL, NULL, NULL),
  ('super_paid_user', 'ENT-008', 6, NULL, NULL, NULL),
  ('enterprise_user', 'ENT-008', 6, NULL, NULL, NULL),
  ('strategic_partner', 'ENT-008', 6, NULL, NULL, NULL),
  ('revos_admin', 'ENT-008', 15, NULL, NULL, NULL),
  ('super_admin', 'ENT-008', 15, NULL, NULL, NULL),

  -- ENT-009 RPD: 20 | 50 | 50 | 50 | 50 | 500 | 500
  ('free_user', 'ENT-009', 20, NULL, NULL, NULL),
  ('paid_user', 'ENT-009', 50, NULL, NULL, NULL),
  ('super_paid_user', 'ENT-009', 50, NULL, NULL, NULL),
  ('enterprise_user', 'ENT-009', 50, NULL, NULL, NULL),
  ('strategic_partner', 'ENT-009', 50, NULL, NULL, NULL),
  ('revos_admin', 'ENT-009', 500, NULL, NULL, NULL),
  ('super_admin', 'ENT-009', 500, NULL, NULL, NULL),

  -- ENT-010 Valid Period
  ('free_user', 'ENT-010', NULL, 'fixed_days', 7, 'One Week'),
  ('paid_user', 'ENT-010', NULL, 'purchased_period', NULL, 'Purchased Period'),
  ('super_paid_user', 'ENT-010', NULL, 'purchased_period', NULL, 'Purchased Period'),
  ('enterprise_user', 'ENT-010', NULL, 'purchased_period', NULL, 'Purchased Period'),
  ('strategic_partner', 'ENT-010', NULL, 'configurable', NULL, 'Configurable'),
  ('revos_admin', 'ENT-010', NULL, 'configurable', NULL, 'Configurable'),
  ('super_admin', 'ENT-010', NULL, 'configurable', NULL, 'Configurable')
ON CONFLICT (role, entitlement_id) DO UPDATE SET
  numeric_value = EXCLUDED.numeric_value,
  period_mode = EXCLUDED.period_mode,
  period_days = EXCLUDED.period_days,
  period_label = EXCLUDED.period_label,
  updated_at = NOW();

-- Security & RLS for catalog & matrix tables (Post-May 2026 GRANT compliance)
REVOKE ALL ON TABLE public.entitlement_catalog FROM anon;
REVOKE ALL ON TABLE public.role_entitlement_matrix FROM anon;

GRANT SELECT ON TABLE public.entitlement_catalog TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.entitlement_catalog TO service_role;

GRANT SELECT ON TABLE public.role_entitlement_matrix TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.role_entitlement_matrix TO service_role;

ALTER TABLE public.entitlement_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_entitlement_matrix ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view entitlement catalog" ON public.entitlement_catalog;
CREATE POLICY "Authenticated users can view entitlement catalog"
  ON public.entitlement_catalog
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Service role manages entitlement catalog" ON public.entitlement_catalog;
CREATE POLICY "Service role manages entitlement catalog"
  ON public.entitlement_catalog
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated users can view role entitlement matrix" ON public.role_entitlement_matrix;
CREATE POLICY "Authenticated users can view role entitlement matrix"
  ON public.role_entitlement_matrix
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Service role manages role entitlement matrix" ON public.role_entitlement_matrix;
CREATE POLICY "Service role manages role entitlement matrix"
  ON public.role_entitlement_matrix
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 5. SUBSCRIPTION VALID PERIOD COLUMNS & SYNC TRIGGER
-- ------------------------------------------------------------------------------
ALTER TABLE public.organization_subscriptions
  ADD COLUMN IF NOT EXISTS valid_period_mode TEXT NOT NULL DEFAULT 'configurable'
    CHECK (valid_period_mode IN ('fixed_days', 'purchased_period', 'configurable'));

ALTER TABLE public.organization_subscriptions
  ADD COLUMN IF NOT EXISTS valid_days INTEGER;

CREATE OR REPLACE FUNCTION public.sync_org_subscription_valid_days()
RETURNS TRIGGER AS $$
DECLARE
  v_start_date DATE;
BEGIN
  v_start_date := (COALESCE(NEW.starts_at, NOW()) AT TIME ZONE 'America/Los_Angeles')::date;
  IF NEW.expires_at IS NOT NULL THEN
    NEW.valid_days := (NEW.expires_at - v_start_date);
  ELSE
    NEW.valid_days := NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_sync_org_subscription_valid_days ON public.organization_subscriptions;
CREATE TRIGGER trg_sync_org_subscription_valid_days
  BEFORE INSERT OR UPDATE OF expires_at, starts_at ON public.organization_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.sync_org_subscription_valid_days();

-- Backfill valid_days on existing organization_subscriptions rows
UPDATE public.organization_subscriptions
SET valid_days = CASE
  WHEN expires_at IS NOT NULL THEN
    (expires_at - (COALESCE(starts_at, created_at, NOW()) AT TIME ZONE 'America/Los_Angeles')::date)
  ELSE NULL
END;

-- ------------------------------------------------------------------------------
-- 6. HELPER: RESOLVE LIVE ROLE ENTITLEMENT DEFAULTS FROM MATRIX
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_role_entitlement_defaults(
  p_role TEXT DEFAULT 'free_user',
  p_seats INTEGER DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := LOWER(TRIM(COALESCE(p_role, 'free_user')));
  v_seats INTEGER := GREATEST(1, COALESCE(p_seats, 1));
  v_scale INTEGER := 1;
  v_pt_today DATE := (NOW() AT TIME ZONE 'America/Los_Angeles')::date;

  v_monthly_ai_credits NUMERIC(18, 4) := 100;
  v_gtmos INTEGER := 1;
  v_leads INTEGER := 5;
  v_pipeline INTEGER := 2;
  v_ve INTEGER := 1;
  v_user_seats INTEGER := 1;
  v_retention INTEGER := 7;
  v_rpm INTEGER := 1;
  v_rpd INTEGER := 20;
  v_period_mode TEXT := 'configurable';
  v_period_days INTEGER := NULL;
  v_period_label TEXT := 'Configurable';
  v_row RECORD;
BEGIN
  IF v_role NOT IN (
    'free_user',
    'paid_user',
    'super_paid_user',
    'enterprise_user',
    'strategic_partner',
    'revos_admin',
    'super_admin'
  ) THEN
    v_role := 'free_user';
  END IF;

  IF v_role = 'enterprise_user' THEN
    v_scale := v_seats;
  END IF;

  FOR v_row IN
    SELECT
      ec.entitlement_key,
      ec.seat_scalable,
      rem.numeric_value,
      rem.period_mode,
      rem.period_days,
      rem.period_label
    FROM public.role_entitlement_matrix rem
    JOIN public.entitlement_catalog ec ON ec.id = rem.entitlement_id
    WHERE rem.role = v_role
  LOOP
    CASE v_row.entitlement_key
      WHEN 'monthly_ai_credits' THEN
        v_monthly_ai_credits := COALESCE(v_row.numeric_value, 100) * (CASE WHEN v_row.seat_scalable THEN v_scale ELSE 1 END);
      WHEN 'gtmos_campaigns_quantity' THEN
        v_gtmos := ROUND(COALESCE(v_row.numeric_value, 1))::INTEGER * (CASE WHEN v_row.seat_scalable THEN v_scale ELSE 1 END);
      WHEN 'leads_quantity' THEN
        v_leads := ROUND(COALESCE(v_row.numeric_value, 5))::INTEGER * (CASE WHEN v_row.seat_scalable THEN v_scale ELSE 1 END);
      WHEN 'pipeline_opportunities_quantity' THEN
        v_pipeline := ROUND(COALESCE(v_row.numeric_value, 2))::INTEGER * (CASE WHEN v_row.seat_scalable THEN v_scale ELSE 1 END);
      WHEN 've_business_case_quantity' THEN
        v_ve := ROUND(COALESCE(v_row.numeric_value, 1))::INTEGER * (CASE WHEN v_row.seat_scalable THEN v_scale ELSE 1 END);
      WHEN 'user_seats' THEN
        v_user_seats := CASE WHEN v_role = 'enterprise_user' THEN v_seats ELSE GREATEST(1, ROUND(COALESCE(v_row.numeric_value, 1))::INTEGER) END;
      WHEN 'data_retention_days' THEN
        v_retention := GREATEST(1, ROUND(COALESCE(v_row.numeric_value, 7))::INTEGER);
      WHEN 'rpm_limit' THEN
        v_rpm := GREATEST(0, ROUND(COALESCE(v_row.numeric_value, 1))::INTEGER);
      WHEN 'rpd_limit' THEN
        v_rpd := GREATEST(0, ROUND(COALESCE(v_row.numeric_value, 20))::INTEGER);
      WHEN 'valid_period' THEN
        v_period_mode := COALESCE(v_row.period_mode, 'configurable');
        v_period_days := v_row.period_days;
        v_period_label := COALESCE(v_row.period_label, 'Configurable');
      ELSE
        NULL;
    END CASE;
  END LOOP;

  RETURN jsonb_build_object(
    'role', v_role,
    'seats', v_user_seats,
    'monthly_ai_credits', v_monthly_ai_credits,
    'gtmos_campaigns_quantity', v_gtmos,
    'leads_quantity', v_leads,
    'pipeline_opportunities_quantity', v_pipeline,
    've_business_case_quantity', v_ve,
    'user_seats', v_user_seats,
    'data_retention_days', v_retention,
    'rpm_limit', v_rpm,
    'rpd_limit', v_rpd,
    'valid_period_mode', v_period_mode,
    'valid_period_days', v_period_days,
    'valid_period_label', v_period_label,
    'suggested_expiration_date', CASE
      WHEN v_period_mode = 'fixed_days' AND v_period_days IS NOT NULL AND v_period_days > 0
        THEN (v_pt_today + v_period_days)
      ELSE NULL
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_role_entitlement_defaults(TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_role_entitlement_defaults(TEXT, INTEGER) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 7. UPGRADE handle_new_user() TO INITIALIZE FROM LIVE MATRIX FOR free_user
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_full_name TEXT := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), '');
  v_org_id UUID;
  v_defaults JSONB;
  v_ai_credits NUMERIC(18, 4);
  v_gtmos INTEGER;
  v_leads INTEGER;
  v_pipeline INTEGER;
  v_ve INTEGER;
  v_seats INTEGER;
  v_retention INTEGER;
  v_rpm INTEGER;
  v_rpd INTEGER;
  v_period_mode TEXT;
  v_period_days INTEGER;
  v_exp_date DATE;
  v_pt_month TEXT := to_char((NOW() AT TIME ZONE 'America/Los_Angeles'), 'YYYY-MM');
BEGIN
  v_defaults := public.get_role_entitlement_defaults('free_user', 1);

  v_ai_credits := COALESCE((v_defaults->>'monthly_ai_credits')::numeric, 100);
  v_gtmos := COALESCE((v_defaults->>'gtmos_campaigns_quantity')::integer, 1);
  v_leads := COALESCE((v_defaults->>'leads_quantity')::integer, 5);
  v_pipeline := COALESCE((v_defaults->>'pipeline_opportunities_quantity')::integer, 2);
  v_ve := COALESCE((v_defaults->>'ve_business_case_quantity')::integer, 1);
  v_seats := GREATEST(1, COALESCE((v_defaults->>'user_seats')::integer, 1));
  v_retention := GREATEST(1, COALESCE((v_defaults->>'data_retention_days')::integer, 7));
  v_rpm := GREATEST(0, COALESCE((v_defaults->>'rpm_limit')::integer, 1));
  v_rpd := GREATEST(0, COALESCE((v_defaults->>'rpd_limit')::integer, 20));
  v_period_mode := COALESCE(v_defaults->>'valid_period_mode', 'fixed_days');
  v_period_days := NULLIF(v_defaults->>'valid_period_days', '')::integer;
  v_exp_date := NULLIF(v_defaults->>'suggested_expiration_date', '')::date;

  -- Always assign free_user on database signup trigger; backend Edge Function / admin promotes privileged accounts
  INSERT INTO public.profiles (id, email, role, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    'free_user'::public.user_role,
    v_full_name
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.organizations (name, org_type, status, owner_user_id, retention_days)
  VALUES (
    COALESCE(v_full_name, split_part(COALESCE(NEW.email, 'Personal'), '@', 1)) || ' Workspace',
    'Personal',
    'active',
    NEW.id,
    v_retention
  )
  RETURNING id INTO v_org_id;

  INSERT INTO public.organization_memberships (organization_id, user_id, membership_role, status)
  VALUES (v_org_id, NEW.id, 'owner', 'active')
  ON CONFLICT (organization_id, user_id) DO NOTHING;

  INSERT INTO public.organization_subscriptions (
    organization_id,
    plan_code,
    plan_name,
    status,
    purchased_licenses,
    retention_days,
    org_rpm_limit,
    org_rpd_limit,
    org_ai_credit_pool,
    org_ai_credits_used,
    input_token_per_month,
    output_token_per_month,
    ai_credit_reset_month,
    gtmos_campaigns_quantity,
    leads_quantity,
    pipeline_opportunities_quantity,
    ve_business_case_quantity,
    expires_at,
    valid_period_mode,
    valid_days,
    created_by
  )
  VALUES (
    v_org_id,
    'personal_free',
    'Personal Free',
    'active',
    v_seats,
    v_retention,
    v_rpm,
    v_rpd,
    v_ai_credits,
    0,
    0,
    0,
    v_pt_month,
    v_gtmos,
    v_leads,
    v_pipeline,
    v_ve,
    v_exp_date,
    v_period_mode,
    v_period_days,
    NEW.id
  )
  ON CONFLICT (organization_id) DO NOTHING;

  INSERT INTO public.revos_profiles (
    id,
    org_id,
    role,
    is_active,
    account_status,
    api_usage_quota,
    rpm_limit,
    rpd_limit,
    ai_credit_monthly_limit,
    gtmos_campaigns_quantity,
    leads_quantity,
    pipeline_opportunities_quantity,
    ve_business_case_quantity,
    data_retention_days,
    expiration_date,
    valid_days,
    organization_type
  )
  VALUES (
    NEW.id,
    v_org_id,
    'free_user',
    true,
    'active',
    v_rpd,
    v_rpm,
    v_rpd,
    v_ai_credits,
    v_gtmos,
    v_leads,
    v_pipeline,
    v_ve,
    v_retention,
    v_exp_date,
    v_period_days,
    'Personal'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------------------------
-- 8. UPGRADE check_gemini_quota_access() FOR ALL ROLES & PERSONAL+ENTERPRISE CREDITS
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.check_gemini_quota_access(UUID, UUID);

CREATE OR REPLACE FUNCTION public.check_gemini_quota_access(
  p_user_id UUID,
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
  v_pt_month TEXT := to_char((v_now AT TIME ZONE 'America/Los_Angeles'), 'YYYY-MM');
  v_minute_start TIMESTAMPTZ := date_trunc('minute', v_now);
  v_next_minute TIMESTAMPTZ := v_minute_start + INTERVAL '1 minute';
  v_day_start TIMESTAMPTZ := (date_trunc('day', v_now AT TIME ZONE 'America/Los_Angeles') AT TIME ZONE 'America/Los_Angeles');
  v_next_reset TIMESTAMPTZ := (((date_trunc('day', v_now AT TIME ZONE 'America/Los_Angeles') + INTERVAL '1 day')::timestamp) AT TIME ZONE 'America/Los_Angeles');

  v_found BOOLEAN := false;
  v_is_active BOOLEAN := true;
  v_account_status TEXT := 'active';
  v_expiration_date DATE := NULL;
  v_profile_org_id UUID := NULL;
  v_organization_type TEXT := 'Personal';
  v_rpm_limit INTEGER := 1;
  v_rpd_limit INTEGER := 20;
  v_profile_credit_limit NUMERIC := 100;

  v_org_id UUID := NULL;
  v_org RECORD;
  v_mem RECORD;
  v_sub RECORD;
  v_has_active_license BOOLEAN := true;
  v_credit_pool NUMERIC := 0;
  v_credits_used NUMERIC := 0;

  v_rpm INTEGER := 0;
  v_rpd INTEGER := 0;
  v_retry_seconds INTEGER := 0;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 401,
      'code', 'UNAUTHORIZED',
      'message', 'Valid authenticated user is required.'
    );
  END IF;

  SELECT
    true,
    COALESCE(rp.is_active, true),
    COALESCE(rp.account_status, 'active'),
    rp.expiration_date,
    rp.org_id,
    COALESCE(rp.organization_type, 'Personal'),
    GREATEST(0, COALESCE(rp.rpm_limit, 1)),
    GREATEST(0, COALESCE(rp.rpd_limit, 20)),
    GREATEST(0, COALESCE(rp.ai_credit_monthly_limit, 100))
  INTO
    v_found,
    v_is_active,
    v_account_status,
    v_expiration_date,
    v_profile_org_id,
    v_organization_type,
    v_rpm_limit,
    v_rpd_limit,
    v_profile_credit_limit
  FROM public.revos_profiles rp
  WHERE rp.id = p_user_id;

  IF v_found AND v_account_status = 'terminated' THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 403,
      'code', 'ACCOUNT_TERMINATED',
      'message', 'This account has been terminated.'
    );
  END IF;

  IF v_found AND v_account_status = 'suspended' THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 403,
      'code', 'ACCOUNT_SUSPENDED',
      'message', 'This account is suspended.'
    );
  END IF;

  IF v_found AND NOT v_is_active THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 403,
      'code', 'LICENSE_INACTIVE',
      'limit_type', 'license',
      'message', 'RevOS Gemini reasoning is disabled because RevOS License Active is unchecked for this account.'
    );
  END IF;

  IF v_found AND (v_account_status = 'expired' OR (v_expiration_date IS NOT NULL AND v_pt_today > v_expiration_date)) THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 403,
      'code', 'LICENSE_EXPIRED',
      'limit_type', 'expiration_date',
      'expiration_date', v_expiration_date,
      'message', format('Your RevOS license expired on %s. Renew your Expiration Date in RevOS Console to restore Gemini reasoning.', COALESCE(v_expiration_date::text, 'N/A'))
    );
  END IF;

  v_org_id := COALESCE(p_organization_id, v_profile_org_id);
  IF v_org_id IS NOT NULL THEN
    SELECT id, org_type, status INTO v_org
    FROM public.organizations
    WHERE id = v_org_id;

    IF FOUND THEN
      v_organization_type := COALESCE(v_org.org_type, v_organization_type, 'Personal');

      IF v_org.status <> 'active' THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'ORG_MEMBERSHIP_INACTIVE',
          'message', 'Your organization workspace is currently suspended, expired, or inactive.'
        );
      END IF;

      SELECT id, status INTO v_mem
      FROM public.organization_memberships
      WHERE organization_id = v_org_id
        AND user_id = p_user_id
      LIMIT 1;

      IF p_organization_id IS NOT NULL AND NOT FOUND THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'ORGANIZATION_ACCESS_DENIED',
          'message', 'You do not hold an active membership in this organization.'
        );
      END IF;

      IF FOUND AND v_mem.status <> 'active' THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'ORG_MEMBERSHIP_INACTIVE',
          'message', 'Your organization membership is not active.'
        );
      END IF;

      SELECT * INTO v_sub
      FROM public.organization_subscriptions
      WHERE organization_id = v_org_id
      LIMIT 1;

      IF FOUND THEN
        IF v_sub.status IN ('suspended', 'expired', 'canceled')
           OR (v_sub.expires_at IS NOT NULL AND v_pt_today > v_sub.expires_at) THEN
          RETURN jsonb_build_object(
            'allowed', false,
            'http_status', 403,
            'code', 'SUBSCRIPTION_INACTIVE',
            'limit_type', 'subscription',
            'message', 'Your organization subscription is suspended or expired.'
          );
        END IF;

        v_credits_used := CASE
          WHEN v_sub.ai_credit_reset_month IS NOT NULL AND v_sub.ai_credit_reset_month <> v_pt_month THEN 0
          ELSE COALESCE(v_sub.org_ai_credits_used, 0)
        END;
      END IF;

      IF v_organization_type = 'Enterprise' THEN
        IF v_mem.id IS NOT NULL THEN
          SELECT EXISTS (
            SELECT 1 FROM public.membership_license_allocations mla
            WHERE mla.organization_id = v_org_id
              AND mla.membership_id = v_mem.id
              AND mla.status = 'active'
          ) INTO v_has_active_license;

          IF NOT v_has_active_license THEN
            RETURN jsonb_build_object(
              'allowed', false,
              'http_status', 403,
              'code', 'LICENSE_REQUIRED',
              'limit_type', 'license',
              'message', 'An active organization seat license is required for Gemini reasoning.'
            );
          END IF;
        END IF;

        IF v_sub.id IS NOT NULL THEN
          v_rpm_limit := GREATEST(0, COALESCE(v_sub.org_rpm_limit, v_rpm_limit));
          v_rpd_limit := GREATEST(0, COALESCE(v_sub.org_rpd_limit, v_rpd_limit));
          v_credit_pool := GREATEST(0, COALESCE(v_sub.org_ai_credit_pool, v_profile_credit_limit, 0));
        ELSE
          v_credit_pool := v_profile_credit_limit;
        END IF;
      ELSE
        -- Personal workspace: enforce user's monthly AI credit limit against monthly credits used
        v_credit_pool := GREATEST(0, COALESCE(v_profile_credit_limit, v_sub.org_ai_credit_pool, 0));
      END IF;
    ELSE
      v_credit_pool := v_profile_credit_limit;
    END IF;
  ELSE
    v_credit_pool := v_profile_credit_limit;
  END IF;

  -- Enforce Monthly AI Credits across ALL 7 roles and BOTH Personal & Enterprise workspaces
  IF v_credit_pool <= 0 OR v_credits_used >= v_credit_pool THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 429,
      'code', 'QUOTA_EXCEEDED',
      'limit_type', 'ai_credit_pool',
      'scope', CASE WHEN v_organization_type = 'Enterprise' THEN 'organization_pool' ELSE 'personal' END,
      'used', v_credits_used,
      'limit', v_credit_pool,
      'message', format(
        'Monthly AI Credit quota reached (%s / %s credits used this month). Contact your RevOS administrator or wait for the monthly PST reset.',
        ROUND(v_credits_used, 3),
        ROUND(v_credit_pool, 3)
      )
    );
  END IF;

  IF v_organization_type = 'Enterprise' AND v_org_id IS NOT NULL THEN
    SELECT COALESCE(request_count, 0)
    INTO v_rpm
    FROM public.organization_gemini_usage_buckets
    WHERE organization_id = v_org_id
      AND window_type = 'minute'
      AND window_start = v_minute_start;

    SELECT COALESCE(request_count, 0)
    INTO v_rpd
    FROM public.organization_gemini_usage_buckets
    WHERE organization_id = v_org_id
      AND window_type = 'day'
      AND window_start = v_day_start;
  ELSE
    SELECT COALESCE(request_count, 0)
    INTO v_rpm
    FROM public.gemini_usage_buckets
    WHERE user_id = p_user_id
      AND window_type = 'minute'
      AND window_start = v_minute_start;

    SELECT COALESCE(request_count, 0)
    INTO v_rpd
    FROM public.gemini_usage_buckets
    WHERE user_id = p_user_id
      AND window_type = 'day'
      AND window_start = v_day_start;
  END IF;

  v_rpm := COALESCE(v_rpm, 0);
  v_rpd := COALESCE(v_rpd, 0);

  IF v_rpm >= v_rpm_limit THEN
    v_retry_seconds := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_next_minute - v_now)))::INTEGER);
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 429,
      'code', 'QUOTA_EXCEEDED',
      'limit_type', 'rpm',
      'scope', CASE WHEN v_organization_type = 'Enterprise' THEN 'organization_pool' ELSE 'personal' END,
      'used', v_rpm,
      'limit', v_rpm_limit,
      'reset_at', v_next_minute,
      'retry_after_seconds', v_retry_seconds,
      'message', format('RPM limit reached (%s / %s requests per minute). Gemini reasoning will be available after the minute reset in %ss.', v_rpm, v_rpm_limit, v_retry_seconds)
    );
  END IF;

  IF v_rpd >= v_rpd_limit THEN
    v_retry_seconds := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_next_reset - v_now)))::INTEGER);
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 429,
      'code', 'QUOTA_EXCEEDED',
      'limit_type', 'rpd',
      'scope', CASE WHEN v_organization_type = 'Enterprise' THEN 'organization_pool' ELSE 'personal' END,
      'used', v_rpd,
      'limit', v_rpd_limit,
      'reset_at', v_next_reset,
      'retry_after_seconds', v_retry_seconds,
      'message', format('Daily RPD limit reached (%s / %s requests today). Gemini reasoning will resume after the 00:00 PT reset.', v_rpd, v_rpd_limit)
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'http_status', 200,
    'org_id', v_org_id,
    'organization_type', v_organization_type,
    'scope', CASE WHEN v_organization_type = 'Enterprise' THEN 'organization_pool' ELSE 'personal' END,
    'rpm_used', v_rpm,
    'rpm_limit', v_rpm_limit,
    'rpd_used', v_rpd,
    'rpd_limit', v_rpd_limit,
    'ai_credits_used', v_credits_used,
    'ai_credit_pool', v_credit_pool
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_gemini_quota_access(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_gemini_quota_access(UUID, UUID) TO service_role;

-- ------------------------------------------------------------------------------
-- 9. ENTITY QUANTITY QUOTA RPC & DATABASE ENFORCEMENT GUARD TRIGGERS
-- ------------------------------------------------------------------------------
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

  ELSIF v_key IN ('lead', 'leads', 'mql_lead', 'leads_quantity') THEN
    v_label := 'Leads (MQL/SQL/OQ)';
    IF v_org_type = 'Enterprise' AND v_sub.id IS NOT NULL THEN
      v_limit := GREATEST(0, COALESCE(v_sub.leads_quantity, v_revos.leads_quantity, 5));
    ELSE
      v_limit := GREATEST(0, COALESCE(v_revos.leads_quantity, v_sub.leads_quantity, 5));
    END IF;

    IF to_regclass('public.mql_leads') IS NOT NULL THEN
      SELECT COUNT(*)::INTEGER INTO v_used
      FROM public.mql_leads l
      WHERE (v_org_id IS NOT NULL AND l.org_id = v_org_id)
         OR (v_org_id IS NULL AND p_user_id IS NOT NULL AND l.created_by = p_user_id);
    END IF;

  ELSIF v_key IN ('pipeline', 'opportunity', 'pipeline_opportunity', 'pipeline_opportunities', 'pipeline_opportunities_quantity') THEN
    v_label := 'Pipeline Opportunities';
    IF v_org_type = 'Enterprise' AND v_sub.id IS NOT NULL THEN
      v_limit := GREATEST(0, COALESCE(v_sub.pipeline_opportunities_quantity, v_revos.pipeline_opportunities_quantity, 2));
    ELSE
      v_limit := GREATEST(0, COALESCE(v_revos.pipeline_opportunities_quantity, v_sub.pipeline_opportunities_quantity, 2));
    END IF;

    v_used := public.compute_revos_pipeline_active_deals_count(
      CASE WHEN v_org_id IS NOT NULL THEN v_org_id ELSE NULL END,
      CASE WHEN v_org_id IS NULL THEN p_user_id ELSE NULL END
    );

  ELSIF v_key IN ('ve', 've_case', 've_business_case', 've_business_case_quantity') THEN
    v_label := 'VE-Business Cases';
    IF v_org_type = 'Enterprise' AND v_sub.id IS NOT NULL THEN
      v_limit := GREATEST(0, COALESCE(v_sub.ve_business_case_quantity, v_revos.ve_business_case_quantity, 1));
    ELSE
      v_limit := GREATEST(0, COALESCE(v_revos.ve_business_case_quantity, v_sub.ve_business_case_quantity, 1));
    END IF;
    v_used := COALESCE(v_sub.ve_business_case_quantity_used, v_revos.ve_business_case_quantity_used, 0);
  ELSE
    RETURN jsonb_build_object(
      'allowed', true,
      'http_status', 200,
      'used', 0,
      'limit', NULL
    );
  END IF;

  IF (COALESCE(v_used, 0) + v_delta) > v_limit THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 429,
      'code', 'QUANTITY_QUOTA_EXCEEDED',
      'resource_key', v_key,
      'used', COALESCE(v_used, 0),
      'limit', v_limit,
      'org_id', v_org_id,
      'organization_type', v_org_type,
      'message', format(
        '%s entitlement limit reached (%s / %s used). Upgrade your plan or expand entitlements in RevOS Console.',
        v_label,
        COALESCE(v_used, 0),
        v_limit
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'http_status', 200,
    'resource_key', v_key,
    'used', COALESCE(v_used, 0),
    'limit', v_limit,
    'remaining', GREATEST(0, v_limit - COALESCE(v_used, 0)),
    'org_id', v_org_id,
    'organization_type', v_org_type
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_revos_quantity_quota(UUID, TEXT, UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_revos_quantity_quota(UUID, TEXT, UUID, INTEGER) TO authenticated, service_role;

-- Database-level BEFORE INSERT / UPDATE guard trigger preventing bypasses on creation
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
  v_org_id := NULLIF(TRIM(COALESCE(v_row->>'org_id', '')), '')::uuid;
  v_user_id := NULLIF(TRIM(COALESCE(v_row->>'created_by', v_row->>'creator_id', '')), '')::uuid;
  IF v_user_id IS NULL THEN
    v_user_id := auth.uid();
  END IF;

  IF v_user_id IS NULL AND v_org_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'revos_gtmos_strategies' THEN
    v_resource_key := 'gtmos_campaigns_quantity';

  ELSIF TG_TABLE_NAME = 'mql_leads' THEN
    IF TG_OP = 'INSERT' THEN
      v_resource_key := 'leads_quantity';
    ELSIF TG_OP = 'UPDATE' THEN
      IF COALESCE(NEW.status, '') = 'Opportunity' AND COALESCE(OLD.status, '') IS DISTINCT FROM 'Opportunity' THEN
        v_resource_key := 'pipeline_opportunities_quantity';
      ELSE
        RETURN NEW;
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'pipeline_opportunities' THEN
    -- Closed records do not consume active pipeline capacity
    IF COALESCE(NEW.lifecycle_status, '') IN ('CLOSED_WON', 'CLOSED_LOST')
       OR COALESCE(NEW.pipeline_stage, '') IN ('Closed Won', 'Closed Lost') THEN
      RETURN NEW;
    END IF;

    -- If already linked to an existing Opportunity-stage lead or SQL promotion, it was already counted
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

REVOKE ALL ON FUNCTION public.enforce_revos_entity_quantity_quota() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_revos_entity_quantity_quota() TO service_role;

-- Use trg_zz_ prefix so trg_sync_org_defaults_* runs BEFORE quota checks in alphabetical trigger order
DO $$
BEGIN
  IF to_regclass('public.revos_gtmos_strategies') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_zz_enforce_quantity_quota_gtmos ON public.revos_gtmos_strategies;
    CREATE TRIGGER trg_zz_enforce_quantity_quota_gtmos
      BEFORE INSERT ON public.revos_gtmos_strategies
      FOR EACH ROW EXECUTE FUNCTION public.enforce_revos_entity_quantity_quota();
  END IF;

  IF to_regclass('public.mql_leads') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_zz_enforce_quantity_quota_leads ON public.mql_leads;
    CREATE TRIGGER trg_zz_enforce_quantity_quota_leads
      BEFORE INSERT OR UPDATE OF status ON public.mql_leads
      FOR EACH ROW EXECUTE FUNCTION public.enforce_revos_entity_quantity_quota();
  END IF;

  IF to_regclass('public.pipeline_opportunities') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_zz_enforce_quantity_quota_pipeline ON public.pipeline_opportunities;
    CREATE TRIGGER trg_zz_enforce_quantity_quota_pipeline
      BEFORE INSERT ON public.pipeline_opportunities
      FOR EACH ROW EXECUTE FUNCTION public.enforce_revos_entity_quantity_quota();
  END IF;
END $$;
