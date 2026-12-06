-- ==============================================================================
-- Migration: 20261209_backend_controlled_auth_rbac.sql
-- Module: RevOS Backend-Controlled Auth, Provisioning, Orgs, RBAC & Entitlements
-- Purpose:
--   1. Creates normalized backend-controlled tables:
--        - public.organizations
--        - public.organization_memberships
--        - public.role_permissions
--        - public.user_entitlements
--        - public.revos_auth_audit_logs
--   2. Adds explicit account lifecycle fields to public.revos_profiles:
--        - account_status ('active' | 'suspended' | 'expired' | 'terminated')
--        - suspended_at, suspended_reason, terminated_at, deleted_scheduled_at
--   3. Hardens public.handle_new_user() trigger so client-supplied signup
--      metadata can NEVER elevate roles (always defaults to 'free_user').
--   4. Hardens RLS on public.profiles & public.revos_profiles so clients can
--      only read their own records and CANNOT self-promote role, quotas,
--      license active flag, expiration date, or account status directly.
--   5. Adds atomic backend RPC verify_revos_authorization(p_user_id, p_feature_key)
--      verifying: Account Status -> Organization Membership -> Assigned Role ->
--      Feature Entitlement.
--   6. Adds scheduled backend job functions for account expiration and
--      terminated-account data cleanup.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ORGANIZATIONS & ORGANIZATION MEMBERSHIPS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  org_type TEXT NOT NULL DEFAULT 'Personal' CHECK (org_type IN ('Personal', 'Enterprise')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'terminated')),
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Upgrade pre-existing public.organizations tables safely
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS org_type TEXT NOT NULL DEFAULT 'Personal';
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'organizations_org_type_check'
  ) THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT organizations_org_type_check
      CHECK (org_type IN ('Personal', 'Enterprise'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'organizations_status_check'
  ) THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT organizations_status_check
      CHECK (status IN ('active', 'suspended', 'terminated'));
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_organizations_owner ON public.organizations(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_organizations_type_status ON public.organizations(org_type, status);

CREATE TABLE IF NOT EXISTS public.organization_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  membership_role TEXT NOT NULL DEFAULT 'member' CHECK (membership_role IN ('owner', 'admin', 'member')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'suspended', 'removed')),
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_org_memberships_org_user UNIQUE (organization_id, user_id)
);

ALTER TABLE public.organization_memberships
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE;
ALTER TABLE public.organization_memberships
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.organization_memberships
  ADD COLUMN IF NOT EXISTS membership_role TEXT NOT NULL DEFAULT 'member';
ALTER TABLE public.organization_memberships
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE public.organization_memberships
  ADD COLUMN IF NOT EXISTS invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.organization_memberships
  ADD COLUMN IF NOT EXISTS joined_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.organization_memberships
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.organization_memberships
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS uq_org_memberships_org_user_idx ON public.organization_memberships(organization_id, user_id);
CREATE INDEX IF NOT EXISTS idx_org_memberships_user ON public.organization_memberships(user_id, status);
CREATE INDEX IF NOT EXISTS idx_org_memberships_org ON public.organization_memberships(organization_id, status);

-- ------------------------------------------------------------------------------
-- 2. ROLE PERMISSIONS & PER-USER FEATURE ENTITLEMENTS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.role_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role TEXT NOT NULL,
  permission_key TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_role_permissions_role_perm UNIQUE (role, permission_key)
);

ALTER TABLE public.role_permissions
  ADD COLUMN IF NOT EXISTS role TEXT;
ALTER TABLE public.role_permissions
  ADD COLUMN IF NOT EXISTS permission_key TEXT;
ALTER TABLE public.role_permissions
  ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.role_permissions
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS uq_role_permissions_role_perm_idx ON public.role_permissions(role, permission_key);
CREATE INDEX IF NOT EXISTS idx_role_permissions_role ON public.role_permissions(role);

-- Seed canonical RevOS role permissions (idempotent)
INSERT INTO public.role_permissions (role, permission_key, description)
VALUES
  -- Free User
  ('free_user', 'feature.gtmos', 'Access GTMOS workspace'),
  ('free_user', 'feature.lead_qualification', 'Access Lead Qualification workspace'),
  ('free_user', 'feature.pipeline_assessment', 'Access Pipeline Assessment workspace'),
  ('free_user', 'feature.revenue_intelligence', 'Access Revenue Intelligence workspace'),
  -- Paid User
  ('paid_user', 'feature.gtmos', 'Access GTMOS workspace'),
  ('paid_user', 'feature.lead_qualification', 'Access Lead Qualification workspace'),
  ('paid_user', 'feature.pipeline_assessment', 'Access Pipeline Assessment workspace'),
  ('paid_user', 'feature.revenue_intelligence', 'Access Revenue Intelligence workspace'),
  -- Super Paid User
  ('super_paid_user', 'feature.gtmos', 'Access GTMOS workspace'),
  ('super_paid_user', 'feature.lead_qualification', 'Access Lead Qualification workspace'),
  ('super_paid_user', 'feature.pipeline_assessment', 'Access Pipeline Assessment workspace'),
  ('super_paid_user', 'feature.revenue_intelligence', 'Access Revenue Intelligence workspace'),
  -- Enterprise User
  ('enterprise_user', 'feature.gtmos', 'Access GTMOS workspace'),
  ('enterprise_user', 'feature.lead_qualification', 'Access Lead Qualification workspace'),
  ('enterprise_user', 'feature.pipeline_assessment', 'Access Pipeline Assessment workspace'),
  ('enterprise_user', 'feature.revenue_intelligence', 'Access Revenue Intelligence workspace'),
  -- Strategic Partner
  ('strategic_partner', 'feature.gtmos', 'Access GTMOS workspace'),
  ('strategic_partner', 'feature.lead_qualification', 'Access Lead Qualification workspace'),
  ('strategic_partner', 'feature.pipeline_assessment', 'Access Pipeline Assessment workspace'),
  ('strategic_partner', 'feature.revenue_intelligence', 'Access Revenue Intelligence workspace'),
  -- RevOS Admin
  ('revos_admin', 'feature.gtmos', 'Access GTMOS workspace'),
  ('revos_admin', 'feature.lead_qualification', 'Access Lead Qualification workspace'),
  ('revos_admin', 'feature.pipeline_assessment', 'Access Pipeline Assessment workspace'),
  ('revos_admin', 'feature.revenue_intelligence', 'Access Revenue Intelligence workspace'),
  ('revos_admin', 'feature.governance_console', 'Manage non-super-admin accounts and entitlements'),
  -- Super Admin
  ('super_admin', 'feature.gtmos', 'Access GTMOS workspace'),
  ('super_admin', 'feature.lead_qualification', 'Access Lead Qualification workspace'),
  ('super_admin', 'feature.pipeline_assessment', 'Access Pipeline Assessment workspace'),
  ('super_admin', 'feature.revenue_intelligence', 'Access Revenue Intelligence workspace'),
  ('super_admin', 'feature.governance_console', 'Full governance console authority')
ON CONFLICT (role, permission_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.user_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  feature_key TEXT NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_user_entitlements_user_feature UNIQUE (user_id, feature_key)
);

ALTER TABLE public.user_entitlements
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.user_entitlements
  ADD COLUMN IF NOT EXISTS feature_key TEXT;
ALTER TABLE public.user_entitlements
  ADD COLUMN IF NOT EXISTS is_enabled BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.user_entitlements
  ADD COLUMN IF NOT EXISTS granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.user_entitlements
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.user_entitlements
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_entitlements_user_feature_idx ON public.user_entitlements(user_id, feature_key);
CREATE INDEX IF NOT EXISTS idx_user_entitlements_user ON public.user_entitlements(user_id);

-- ------------------------------------------------------------------------------
-- 3. BACKEND AUTH & ADMIN AUDIT TRAIL
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.revos_auth_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  target_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_revos_auth_audit_target ON public.revos_auth_audit_logs(target_user_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 4. ACCOUNT LIFECYCLE COLUMNS ON public.revos_profiles
-- ------------------------------------------------------------------------------
ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS org_id UUID;
ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;
ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS suspended_reason TEXT;
ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS terminated_at TIMESTAMPTZ;
ALTER TABLE public.revos_profiles
  ADD COLUMN IF NOT EXISTS deleted_scheduled_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'revos_profiles_account_status_check'
  ) THEN
    ALTER TABLE public.revos_profiles
      ADD CONSTRAINT revos_profiles_account_status_check
      CHECK (account_status IN ('active', 'suspended', 'expired', 'terminated'));
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS full_name TEXT;

-- Replace legacy revos_profiles_org_id_fkey (which pointed to revos_orgs) so revos_profiles.org_id references public.organizations(id)
DO $$
DECLARE
  v_fk RECORD;
BEGIN
  FOR v_fk IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'revos_profiles'
      AND c.contype = 'f'
      AND (c.conname = 'revos_profiles_org_id_fkey' OR pg_get_constraintdef(c.oid) ILIKE '%revos_orgs%')
  LOOP
    EXECUTE format('ALTER TABLE public.revos_profiles DROP CONSTRAINT IF EXISTS %I', v_fk.conname);
  END LOOP;
END $$;

DO $$
DECLARE
  v_has_name_col BOOLEAN := false;
BEGIN
  IF to_regclass('public.revos_orgs') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'revos_orgs' AND column_name = 'name'
    ) INTO v_has_name_col;

    IF v_has_name_col THEN
      EXECUTE $mig$
        INSERT INTO public.organizations (id, name, org_type, status)
        SELECT
          ro.id,
          COALESCE(NULLIF(TRIM(ro.name::text), ''), 'Workspace'),
          'Personal',
          'active'
        FROM public.revos_orgs ro
        ON CONFLICT (id) DO NOTHING
      $mig$;
    ELSE
      EXECUTE $mig$
        INSERT INTO public.organizations (id, name, org_type, status)
        SELECT ro.id, 'Workspace', 'Personal', 'active'
        FROM public.revos_orgs ro
        ON CONFLICT (id) DO NOTHING
      $mig$;
    END IF;
  END IF;

  -- Nullify any remaining orphaned org_id values so they get clean Personal workspaces in the backfill below
  UPDATE public.revos_profiles rp
  SET org_id = NULL
  WHERE rp.org_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = rp.org_id);
END $$;

ALTER TABLE public.revos_profiles
  ADD CONSTRAINT revos_profiles_org_id_fkey
  FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE SET NULL;

-- Backfill personal organizations & active memberships for existing revos_profiles missing org_id
DO $$
DECLARE
  rec RECORD;
  v_org_id UUID;
BEGIN
  FOR rec IN
    SELECT rp.id, rp.organization_type, p.email, p.full_name
    FROM public.revos_profiles rp
    LEFT JOIN public.profiles p ON p.id = rp.id
    WHERE rp.org_id IS NULL
  LOOP
    INSERT INTO public.organizations (name, org_type, status, owner_user_id)
    VALUES (
      COALESCE(NULLIF(TRIM(rec.full_name), ''), split_part(COALESCE(rec.email, 'User'), '@', 1)) || ' Workspace',
      CASE WHEN rec.organization_type = 'Enterprise' THEN 'Enterprise' ELSE 'Personal' END,
      'active',
      rec.id
    )
    RETURNING id INTO v_org_id;

    INSERT INTO public.organization_memberships (organization_id, user_id, membership_role, status)
    VALUES (v_org_id, rec.id, 'owner', 'active')
    ON CONFLICT (organization_id, user_id) DO NOTHING;

    UPDATE public.revos_profiles
    SET org_id = v_org_id
    WHERE id = rec.id;
  END LOOP;
END $$;

-- Also ensure existing revos_profiles with a migrated org_id have an active membership
INSERT INTO public.organization_memberships (organization_id, user_id, membership_role, status)
SELECT
  rp.org_id,
  rp.id,
  CASE WHEN o.owner_user_id IS NULL OR o.owner_user_id = rp.id THEN 'owner' ELSE 'member' END,
  'active'
FROM public.revos_profiles rp
JOIN public.organizations o ON o.id = rp.org_id
WHERE rp.org_id IS NOT NULL
ON CONFLICT (organization_id, user_id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 5. STRICT DATA API GRANTS & RLS HARDENING (NO CLIENT SELF-ESCALATION)
-- ------------------------------------------------------------------------------
REVOKE ALL ON TABLE public.organizations FROM anon;
GRANT SELECT ON TABLE public.organizations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.organizations TO service_role;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members view own organizations" ON public.organizations;
CREATE POLICY "Members view own organizations"
  ON public.organizations FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.organization_id = id AND om.user_id = auth.uid() AND om.status <> 'removed'
    )
  );

DROP POLICY IF EXISTS "Service role full access on organizations" ON public.organizations;
CREATE POLICY "Service role full access on organizations"
  ON public.organizations FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.organization_memberships FROM anon;
GRANT SELECT ON TABLE public.organization_memberships TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.organization_memberships TO service_role;
ALTER TABLE public.organization_memberships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view own organization memberships" ON public.organization_memberships;
CREATE POLICY "Users view own organization memberships"
  ON public.organization_memberships FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Service role full access on organization_memberships" ON public.organization_memberships;
CREATE POLICY "Service role full access on organization_memberships"
  ON public.organization_memberships FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.role_permissions FROM anon;
GRANT SELECT ON TABLE public.role_permissions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.role_permissions TO service_role;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read role permissions" ON public.role_permissions;
CREATE POLICY "Authenticated users read role permissions"
  ON public.role_permissions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Service role full access on role_permissions" ON public.role_permissions;
CREATE POLICY "Service role full access on role_permissions"
  ON public.role_permissions FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.user_entitlements FROM anon;
GRANT SELECT ON TABLE public.user_entitlements TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_entitlements TO service_role;
ALTER TABLE public.user_entitlements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view own user_entitlements" ON public.user_entitlements;
CREATE POLICY "Users view own user_entitlements"
  ON public.user_entitlements FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Service role full access on user_entitlements" ON public.user_entitlements;
CREATE POLICY "Service role full access on user_entitlements"
  ON public.user_entitlements FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.revos_auth_audit_logs FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.revos_auth_audit_logs TO service_role;
ALTER TABLE public.revos_auth_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on revos_auth_audit_logs" ON public.revos_auth_audit_logs;
CREATE POLICY "Service role full access on revos_auth_audit_logs"
  ON public.revos_auth_audit_logs FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Harden public.profiles: remove client direct role self-mutation and tighten read/update
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Users can edit own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Super admins can view all profiles" ON public.profiles;

REVOKE ALL ON TABLE public.profiles FROM anon;
GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO service_role;

CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_super_admin() = true);

-- Only allow non-admin authenticated users to update non-privileged display name; role changes MUST go via backend service_role
CREATE OR REPLACE FUNCTION public.prevent_client_privilege_escalation()
RETURNS TRIGGER AS $$
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'profiles' THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Forbidden: role assignment is strictly controlled by the backend authorization service.';
    END IF;
  ELSIF TG_TABLE_NAME = 'revos_profiles' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.account_status IS DISTINCT FROM OLD.account_status
       OR NEW.api_usage_quota IS DISTINCT FROM OLD.api_usage_quota
       OR NEW.rpm_limit IS DISTINCT FROM OLD.rpm_limit
       OR NEW.rpd_limit IS DISTINCT FROM OLD.rpd_limit
       OR NEW.in_tpm_limit IS DISTINCT FROM OLD.in_tpm_limit
       OR NEW.out_tpm_limit IS DISTINCT FROM OLD.out_tpm_limit
       OR NEW.organization_type IS DISTINCT FROM OLD.organization_type
       OR NEW.expiration_date IS DISTINCT FROM OLD.expiration_date
       OR NEW.org_id IS DISTINCT FROM OLD.org_id THEN
      RAISE EXCEPTION 'Forbidden: RevOS profile limits, role, organization, and status are strictly backend-controlled.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_prevent_profiles_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profiles_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_client_privilege_escalation();

DROP TRIGGER IF EXISTS trg_prevent_revos_profiles_escalation ON public.revos_profiles;
CREATE TRIGGER trg_prevent_revos_profiles_escalation
  BEFORE UPDATE ON public.revos_profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_client_privilege_escalation();

-- Remove client-side INSERT policy on revos_profiles so clients cannot self-provision elevated limits/roles
DROP POLICY IF EXISTS "Users can insert own initial revos_profile" ON public.revos_profiles;
REVOKE INSERT, DELETE ON TABLE public.revos_profiles FROM authenticated;

-- Harden signup trigger: NEVER trust client-supplied raw_user_meta_data->>'role'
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
    api_usage_quota,
    rpm_limit,
    rpd_limit,
    in_tpm_limit,
    out_tpm_limit,
    organization_type
  )
  VALUES (
    NEW.id,
    v_org_id,
    'free_user',
    true,
    'active',
    100,
    15,
    1500,
    250000,
    50000,
    'Personal'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------------------------
-- 6. ATOMIC BACKEND AUTHORIZATION VERIFICATION RPC (SERVICE ROLE)
-- Verifies: Account Status -> Organization Membership -> Role -> Entitlement
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_revos_authorization(
  p_user_id UUID,
  p_feature_key TEXT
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

  v_profile_role TEXT;
  v_revos RECORD;
  v_membership_status TEXT;
  v_org_status TEXT;
  v_org_type TEXT;
  v_entitlement_enabled BOOLEAN;
  v_has_role_perm BOOLEAN := false;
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

  -- 2. Organization Membership Verification
  IF v_revos.org_id IS NOT NULL THEN
    SELECT om.status, o.status, o.org_type
    INTO v_membership_status, v_org_status, v_org_type
    FROM public.organizations o
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = o.id AND om.user_id = p_user_id
    WHERE o.id = v_revos.org_id;

    IF v_org_status IS NOT NULL AND v_org_status <> 'active' THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ORG_MEMBERSHIP_INACTIVE',
        'message', 'Your organization workspace is currently suspended or inactive.'
      );
    END IF;

    IF v_membership_status IS NOT NULL AND v_membership_status NOT IN ('active', 'invited') THEN
      RETURN jsonb_build_object(
        'authorized', false,
        'http_status', 403,
        'code', 'ORG_MEMBERSHIP_INACTIVE',
        'message', 'Your organization membership is not active.'
      );
    END IF;
  END IF;

  -- 3. Assigned Role Verification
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

  -- 4. Feature Entitlement Verification (explicit user override takes precedence over role_permissions)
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
    'org_id', v_revos.org_id,
    'organization_type', COALESCE(v_org_type, v_revos.organization_type, 'Personal'),
    'account_status', COALESCE(v_revos.account_status, 'active'),
    'feature', v_clean_feature
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_revos_authorization(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_revos_authorization(UUID, TEXT) TO service_role;

-- ------------------------------------------------------------------------------
-- 7. SCHEDULED BACKEND JOBS: ACCOUNT EXPIRATION & DATA DELETION
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.process_expired_revos_accounts()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pt_today DATE := (NOW() AT TIME ZONE 'America/Los_Angeles')::date;
  v_count INTEGER := 0;
BEGIN
  UPDATE public.revos_profiles
  SET
    account_status = 'expired',
    updated_at = NOW()
  WHERE account_status = 'active'
    AND expiration_date IS NOT NULL
    AND expiration_date < v_pt_today;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.process_expired_revos_accounts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_expired_revos_accounts() TO service_role;

CREATE OR REPLACE FUNCTION public.purge_terminated_revos_accounts()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER := 0;
BEGIN
  DELETE FROM auth.users
  WHERE id IN (
    SELECT id FROM public.revos_profiles
    WHERE account_status = 'terminated'
      AND deleted_scheduled_at IS NOT NULL
      AND deleted_scheduled_at <= NOW()
  );

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_terminated_revos_accounts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_terminated_revos_accounts() TO service_role;

-- Schedule via pg_cron if installed in Supabase project (safe no-op if extension unavailable)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'revos-account-expiration-hourly',
      '5 * * * *',
      'SELECT public.process_expired_revos_accounts();'
    );
    PERFORM cron.schedule(
      'revos-terminated-data-purge-daily',
      '30 2 * * *',
      'SELECT public.purge_terminated_revos_accounts();'
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;
