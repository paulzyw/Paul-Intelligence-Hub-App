-- ==============================================================================
-- Migration: 20261218_add_value_engineering_engine.sql
-- Purpose:
--   1. Extends public.organization_engine_entitlements CHECK constraint to
--      support the new 'value_engineering' engine alongside gtmos,
--      lead_qualification, pipeline_assessment, and revenue_intelligence.
--   2. Backfills 'value_engineering' (is_enabled = true) in
--      public.organization_engine_entitlements for all existing organizations.
--   3. Seeds 'feature.value_engineering' into public.role_permissions for all
--      7 commercial/admin RevOS roles: free_user, paid_user, super_paid_user,
--      enterprise_user, strategic_partner, revos_admin, super_admin.
--   4. Upgrades public.verify_revos_authorization() so 'value_engineering' is
--      enforced by the 5-step backend authorization & UOAM engine/license gate.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. EXTEND organization_engine_entitlements ENGINE CHECK CONSTRAINT & BACKFILL
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_con RECORD;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'organization_engine_entitlements'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%engine_key%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.organization_engine_entitlements DROP CONSTRAINT IF EXISTS %I',
      v_con.conname
    );
  END LOOP;
END $$;

ALTER TABLE public.organization_engine_entitlements
  DROP CONSTRAINT IF EXISTS organization_engine_entitlements_engine_key_check;

ALTER TABLE public.organization_engine_entitlements
  ADD CONSTRAINT organization_engine_entitlements_engine_key_check
  CHECK (
    engine_key IN (
      'gtmos',
      'lead_qualification',
      'pipeline_assessment',
      'revenue_intelligence',
      'value_engineering'
    )
  );

INSERT INTO public.organization_engine_entitlements (organization_id, engine_key, is_enabled, granted_by)
SELECT o.id, 'value_engineering', true, o.owner_user_id
FROM public.organizations o
ON CONFLICT (organization_id, engine_key) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 2. SEED feature.value_engineering IN role_permissions FOR ALL 7 REVOS ROLES
-- ------------------------------------------------------------------------------
INSERT INTO public.role_permissions (role, permission_key, description)
VALUES
  ('free_user', 'feature.value_engineering', 'Access Value Engineering workspace'),
  ('paid_user', 'feature.value_engineering', 'Access Value Engineering workspace'),
  ('super_paid_user', 'feature.value_engineering', 'Access Value Engineering workspace'),
  ('enterprise_user', 'feature.value_engineering', 'Access Value Engineering workspace'),
  ('strategic_partner', 'feature.value_engineering', 'Access Value Engineering workspace'),
  ('revos_admin', 'feature.value_engineering', 'Access Value Engineering workspace'),
  ('super_admin', 'feature.value_engineering', 'Access Value Engineering workspace')
ON CONFLICT (role, permission_key) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 3. UPGRADE verify_revos_authorization() TO RECOGNIZE 'value_engineering'
-- ------------------------------------------------------------------------------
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
  v_is_engine_feature BOOLEAN := v_clean_feature IN (
    'gtmos',
    'lead_qualification',
    'pipeline_assessment',
    'revenue_intelligence',
    'value_engineering'
  );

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
        AND oee.engine_key = v_clean_feature
      LIMIT 1;

      IF v_engine_enabled IS NOT NULL AND v_engine_enabled = false THEN
        RETURN jsonb_build_object(
          'authorized', false,
          'http_status', 403,
          'code', 'ENGINE_ENTITLEMENT_DENIED',
          'feature', v_clean_feature,
          'message', format('The "%s" engine is not enabled for this organization subscription.', v_clean_feature)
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
            'feature', v_clean_feature,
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
      AND ue.feature_key IN (v_clean_feature, v_permission_key)
    LIMIT 1;

    IF v_entitlement_enabled IS NOT NULL THEN
      IF v_entitlement_enabled = false THEN
        RETURN jsonb_build_object(
          'authorized', false,
          'http_status', 403,
          'code', 'FEATURE_ENTITLEMENT_DENIED',
          'feature', v_clean_feature,
          'role', v_profile_role,
          'message', format('Access to "%s" is disabled in your account entitlements.', v_clean_feature)
        );
      END IF;
    ELSE
      SELECT EXISTS (
        SELECT 1 FROM public.role_permissions rp
        WHERE rp.role = v_profile_role
          AND rp.permission_key IN (v_permission_key, v_clean_feature)
      ) INTO v_has_role_perm;

      IF NOT v_has_role_perm THEN
        RETURN jsonb_build_object(
          'authorized', false,
          'http_status', 403,
          'code', 'FEATURE_ENTITLEMENT_DENIED',
          'feature', v_clean_feature,
          'role', v_profile_role,
          'message', format('Your assigned role ("%s") does not include entitlement for "%s".', v_profile_role, v_clean_feature)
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
    'feature', v_clean_feature
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_revos_authorization(UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_revos_authorization(UUID, TEXT, UUID) TO service_role;
