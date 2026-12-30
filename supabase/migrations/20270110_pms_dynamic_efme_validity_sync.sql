-- ==============================================================================
-- Migration: 20270110_pms_dynamic_efme_validity_sync.sql
-- Purpose:
--   Update public.pms_validate_pricing_version_db(UUID) so Free plan validity
--   validates dynamically against the live EFME Dynamic Entitlement Access
--   Control Matrix (public.role_entitlement_matrix: free_user / ENT-010)
--   instead of a hardcoded 7-day check.
-- ==============================================================================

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
  v_efme_free_days INTEGER;
  v_efme_free_mode TEXT;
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

  -- Check Free plan validity dynamically against live EFME ENT-010 (free_user)
  SELECT pvc.validity_days INTO v_free_validity
  FROM public.pms_plan_version_configs pvc
  JOIN public.pms_account_plans p ON p.id = pvc.plan_id
  WHERE pvc.pricing_version_id = p_pricing_version_id
    AND p.plan_code = 'FREE'
  LIMIT 1;

  IF to_regclass('public.role_entitlement_matrix') IS NOT NULL THEN
    SELECT rem.period_mode, rem.period_days
    INTO v_efme_free_mode, v_efme_free_days
    FROM public.role_entitlement_matrix rem
    WHERE rem.role = 'free_user'
      AND rem.entitlement_id = 'ENT-010'
    LIMIT 1;
  END IF;

  IF v_efme_free_mode = 'fixed_days' AND v_efme_free_days IS NOT NULL AND v_efme_free_days >= 1 THEN
    IF COALESCE(v_free_validity, 0) <> v_efme_free_days THEN
      v_errors := array_append(
        v_errors,
        format(
          'Free plan validity_days (%s) does not match live EFME ENT-010 (%s days). Run Reconciliation to sync.',
          COALESCE(v_free_validity::TEXT, 'null'),
          v_efme_free_days
        )
      );
    END IF;
  ELSIF COALESCE(v_free_validity, 0) < 1 THEN
    v_errors := array_append(v_errors, 'Free plan validity_days must be at least 1 day.');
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
