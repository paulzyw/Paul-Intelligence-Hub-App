-- ==============================================================================
-- Migration: 20261217_remove_api_usage_quota.sql
-- Module: Remove Compute Token Quota (api_usage_quota) Field & Stored Data
-- Purpose:
--   1. Updates prevent_client_privilege_escalation() and handle_new_user() so they
--      no longer reference public.revos_profiles.api_usage_quota.
--   2. Drops public.revos_profiles.api_usage_quota and removes its stored values.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. UPDATE prevent_client_privilege_escalation() WITHOUT api_usage_quota
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_client_privilege_escalation()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.role() = 'service_role'
     OR session_user IN ('postgres', 'supabase_admin')
     OR current_setting('revos.internal_sync', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'profiles' THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Unauthorized: role cannot be modified from client context.';
    END IF;
  ELSIF TG_TABLE_NAME = 'revos_profiles' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.account_status IS DISTINCT FROM OLD.account_status
       OR NEW.org_id IS DISTINCT FROM OLD.org_id
       OR NEW.organization_type IS DISTINCT FROM OLD.organization_type
       OR NEW.expiration_date IS DISTINCT FROM OLD.expiration_date
       OR NEW.rpm_limit IS DISTINCT FROM OLD.rpm_limit
       OR NEW.rpd_limit IS DISTINCT FROM OLD.rpd_limit
       OR NEW.ai_credit_monthly_limit IS DISTINCT FROM OLD.ai_credit_monthly_limit
       OR NEW.gtmos_campaigns_quantity IS DISTINCT FROM OLD.gtmos_campaigns_quantity
       OR NEW.leads_quantity IS DISTINCT FROM OLD.leads_quantity
       OR NEW.pipeline_opportunities_quantity IS DISTINCT FROM OLD.pipeline_opportunities_quantity
       OR NEW.ve_business_case_quantity IS DISTINCT FROM OLD.ve_business_case_quantity
       OR NEW.gtmos_campaigns_quantity_used IS DISTINCT FROM OLD.gtmos_campaigns_quantity_used
       OR NEW.leads_quantity_used IS DISTINCT FROM OLD.leads_quantity_used
       OR NEW.pipeline_opportunities_quantity_used IS DISTINCT FROM OLD.pipeline_opportunities_quantity_used
       OR NEW.ve_business_case_quantity_used IS DISTINCT FROM OLD.ve_business_case_quantity_used
       OR NEW.data_retention_days IS DISTINCT FROM OLD.data_retention_days
       OR NEW.valid_days IS DISTINCT FROM OLD.valid_days THEN
      RAISE EXCEPTION 'Unauthorized: RevOS entitlements and lifecycle status are backend-controlled.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------------------------
-- 2. UPDATE handle_new_user() WITHOUT api_usage_quota
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_full_name TEXT := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), '');
  v_org_id UUID;
BEGIN
  -- Always assign free_user on database signup trigger; backend Edge Function / admin promotes privileged accounts
  INSERT INTO public.profiles (id, email, role, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    'free_user'::public.user_role,
    v_full_name
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.organizations (name, org_type, status, owner_user_id)
  VALUES (
    COALESCE(v_full_name, split_part(COALESCE(NEW.email, 'Personal'), '@', 1)) || ' Workspace',
    'Personal',
    'active',
    NEW.id
  )
  RETURNING id INTO v_org_id;

  INSERT INTO public.organization_memberships (organization_id, user_id, membership_role, status)
  VALUES (v_org_id, NEW.id, 'owner', 'active')
  ON CONFLICT (organization_id, user_id) DO NOTHING;

  INSERT INTO public.revos_profiles (
    id,
    org_id,
    role,
    is_active,
    account_status,
    rpm_limit,
    rpd_limit,
    organization_type
  )
  VALUES (
    NEW.id,
    v_org_id,
    'free_user',
    true,
    'active',
    15,
    1500,
    'Personal'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------------------------
-- 3. DROP api_usage_quota COLUMN AND STORED DATA FROM public.revos_profiles
-- ------------------------------------------------------------------------------
ALTER TABLE public.revos_profiles
  DROP COLUMN IF EXISTS api_usage_quota;
