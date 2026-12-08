-- ==============================================================================
-- Migration: 20261210_uoam_phase1_foundation.sql
-- Phase: UOAMS Phase 1 — Additive Schema Foundation & Deterministic Backfill
-- Purpose:
--   1. Extends public.organizations & public.organization_memberships for
--      multi-organization participation, enterprise metadata, and configurable
--      post-expiration retention (default: 7 days).
--   2. Adds Organizational Unit Hierarchy (organization_units + closure) and
--      independent Reporting Hierarchy (membership_reporting_relationships +
--      closure) with cycle & cross-tenant integrity guards.
--   3. Adds backend-controlled Entitlements, Subscriptions, License Allocations,
--      Org-Pooled AI Quotas, Centralized Org Roles/Permissions, Explicit Record
--      Sharing (record_access_shares), and Org Audit Events.
--   4. Adds nullable org_id, owner_membership_id, and organizational_unit_id
--      columns + auto-stamping INSERT triggers and deterministic backfill on
--      existing root business tables WITHOUT altering existing per-user RLS.
--   5. Enforces Post-May 2026 explicit GRANTs (zero anon access) and aligns
--      account expiration retention to 7 days by default.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. PLATFORM-GLOBAL ENTITLEMENT & RETENTION SETTINGS (RevOS Admin Managed)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_entitlement_settings (
  setting_key TEXT PRIMARY KEY,
  default_expiration_retention_days INTEGER NOT NULL DEFAULT 7
    CHECK (default_expiration_retention_days >= 1 AND default_expiration_retention_days <= 3650),
  enterprise_custom_retention_enabled BOOLEAN NOT NULL DEFAULT true,
  default_personal_rpm_limit INTEGER NOT NULL DEFAULT 15 CHECK (default_personal_rpm_limit >= 0),
  default_personal_rpd_limit INTEGER NOT NULL DEFAULT 1500 CHECK (default_personal_rpd_limit >= 0),
  default_personal_in_tpm_limit INTEGER NOT NULL DEFAULT 250000 CHECK (default_personal_in_tpm_limit >= 0),
  default_personal_out_tpm_limit INTEGER NOT NULL DEFAULT 50000 CHECK (default_personal_out_tpm_limit >= 0),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.platform_entitlement_settings (
  setting_key,
  default_expiration_retention_days,
  enterprise_custom_retention_enabled
)
VALUES ('global_defaults', 7, true)
ON CONFLICT (setting_key) DO NOTHING;

REVOKE ALL ON TABLE public.platform_entitlement_settings FROM anon;
GRANT SELECT ON TABLE public.platform_entitlement_settings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.platform_entitlement_settings TO service_role;
ALTER TABLE public.platform_entitlement_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read platform entitlement settings" ON public.platform_entitlement_settings;
CREATE POLICY "Authenticated users read platform entitlement settings"
  ON public.platform_entitlement_settings FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Service role full access on platform_entitlement_settings" ON public.platform_entitlement_settings;
CREATE POLICY "Service role full access on platform_entitlement_settings"
  ON public.platform_entitlement_settings FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 2. EXTEND public.organizations & public.organization_memberships
-- ------------------------------------------------------------------------------
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS industry TEXT;
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS country TEXT;
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS region TEXT;
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS website TEXT;
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS logo_url TEXT;
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS retention_days INTEGER NOT NULL DEFAULT 7
    CHECK (retention_days >= 1 AND retention_days <= 3650);

ALTER TABLE public.organizations
  DROP CONSTRAINT IF EXISTS organizations_status_check;
ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_status_check
  CHECK (status IN ('pending_setup', 'active', 'suspended', 'expired', 'closed', 'terminated'));

ALTER TABLE public.organization_memberships
  ADD COLUMN IF NOT EXISTS job_title TEXT;
ALTER TABLE public.organization_memberships
  ADD COLUMN IF NOT EXISTS organizational_unit_id UUID;
ALTER TABLE public.organization_memberships
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;
ALTER TABLE public.organization_memberships
  ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ;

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
      AND t.relname = 'organization_memberships'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.organization_memberships DROP CONSTRAINT IF EXISTS %I', v_con.conname);
  END LOOP;
END $$;

ALTER TABLE public.organization_memberships
  ADD CONSTRAINT organization_memberships_status_check
  CHECK (status IN ('invited', 'active', 'suspended', 'deactivated', 'removed'));

CREATE INDEX IF NOT EXISTS idx_org_memberships_org_unit
  ON public.organization_memberships(organization_id, organizational_unit_id);

-- ------------------------------------------------------------------------------
-- 3. ORGANIZATIONAL UNIT HIERARCHY & CLOSURE TABLES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organization_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  parent_unit_id UUID REFERENCES public.organization_units(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  unit_type TEXT NOT NULL DEFAULT 'department'
    CHECK (unit_type IN ('business_unit', 'department', 'team', 'division', 'region')),
  description TEXT,
  manager_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_org_units_not_self_parent CHECK (parent_unit_id IS NULL OR parent_unit_id <> id)
);

CREATE INDEX IF NOT EXISTS idx_org_units_org_status
  ON public.organization_units(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_org_units_parent
  ON public.organization_units(organization_id, parent_unit_id);
CREATE INDEX IF NOT EXISTS idx_org_units_manager
  ON public.organization_units(manager_membership_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_org_memberships_org_unit'
  ) THEN
    ALTER TABLE public.organization_memberships
      ADD CONSTRAINT fk_org_memberships_org_unit
      FOREIGN KEY (organizational_unit_id)
      REFERENCES public.organization_units(id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.organization_unit_closure (
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ancestor_unit_id UUID NOT NULL REFERENCES public.organization_units(id) ON DELETE CASCADE,
  descendant_unit_id UUID NOT NULL REFERENCES public.organization_units(id) ON DELETE CASCADE,
  depth INTEGER NOT NULL CHECK (depth >= 0),
  PRIMARY KEY (organization_id, ancestor_unit_id, descendant_unit_id)
);

CREATE INDEX IF NOT EXISTS idx_org_unit_closure_ancestor
  ON public.organization_unit_closure(organization_id, ancestor_unit_id, depth);
CREATE INDEX IF NOT EXISTS idx_org_unit_closure_descendant
  ON public.organization_unit_closure(organization_id, descendant_unit_id, depth);

CREATE OR REPLACE FUNCTION public.enforce_organization_unit_integrity()
RETURNS TRIGGER AS $$
DECLARE
  v_parent_org UUID;
  v_mgr_org UUID;
BEGIN
  IF NEW.parent_unit_id IS NOT NULL THEN
    IF NEW.parent_unit_id = NEW.id THEN
      RAISE EXCEPTION 'Organizational unit cannot be its own parent.';
    END IF;
    SELECT organization_id INTO v_parent_org
    FROM public.organization_units
    WHERE id = NEW.parent_unit_id;

    IF v_parent_org IS NULL OR v_parent_org <> NEW.organization_id THEN
      RAISE EXCEPTION 'Parent organizational unit must belong to the same organization.';
    END IF;
  END IF;

  IF NEW.manager_membership_id IS NOT NULL THEN
    SELECT organization_id INTO v_mgr_org
    FROM public.organization_memberships
    WHERE id = NEW.manager_membership_id AND status IN ('active', 'invited');

    IF v_mgr_org IS NULL OR v_mgr_org <> NEW.organization_id THEN
      RAISE EXCEPTION 'Unit manager membership must be active and belong to the same organization.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_enforce_org_unit_integrity ON public.organization_units;
CREATE TRIGGER trg_enforce_org_unit_integrity
  BEFORE INSERT OR UPDATE ON public.organization_units
  FOR EACH ROW EXECUTE FUNCTION public.enforce_organization_unit_integrity();

-- ------------------------------------------------------------------------------
-- 4. REPORTING HIERARCHY & CLOSURE TABLES (INDEPENDENT OF ORG UNITS)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.membership_reporting_relationships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  membership_id UUID NOT NULL REFERENCES public.organization_memberships(id) ON DELETE CASCADE,
  manager_membership_id UUID NOT NULL REFERENCES public.organization_memberships(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_reporting_membership UNIQUE (organization_id, membership_id),
  CONSTRAINT chk_reporting_not_self CHECK (membership_id <> manager_membership_id)
);

CREATE INDEX IF NOT EXISTS idx_reporting_rel_org_member
  ON public.membership_reporting_relationships(organization_id, membership_id);
CREATE INDEX IF NOT EXISTS idx_reporting_rel_org_manager
  ON public.membership_reporting_relationships(organization_id, manager_membership_id);

CREATE TABLE IF NOT EXISTS public.membership_reporting_closure (
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ancestor_membership_id UUID NOT NULL REFERENCES public.organization_memberships(id) ON DELETE CASCADE,
  descendant_membership_id UUID NOT NULL REFERENCES public.organization_memberships(id) ON DELETE CASCADE,
  depth INTEGER NOT NULL CHECK (depth >= 0),
  PRIMARY KEY (organization_id, ancestor_membership_id, descendant_membership_id)
);

CREATE INDEX IF NOT EXISTS idx_reporting_closure_ancestor
  ON public.membership_reporting_closure(organization_id, ancestor_membership_id, depth);
CREATE INDEX IF NOT EXISTS idx_reporting_closure_descendant
  ON public.membership_reporting_closure(organization_id, descendant_membership_id, depth);

CREATE OR REPLACE FUNCTION public.enforce_reporting_relationship_integrity()
RETURNS TRIGGER AS $$
DECLARE
  v_sub_org UUID;
  v_mgr_org UUID;
BEGIN
  IF NEW.membership_id = NEW.manager_membership_id THEN
    RAISE EXCEPTION 'Self-reporting is prohibited.';
  END IF;

  SELECT organization_id INTO v_sub_org
  FROM public.organization_memberships
  WHERE id = NEW.membership_id AND status IN ('active', 'invited');

  SELECT organization_id INTO v_mgr_org
  FROM public.organization_memberships
  WHERE id = NEW.manager_membership_id AND status IN ('active', 'invited');

  IF v_sub_org IS NULL OR v_mgr_org IS NULL OR v_sub_org <> NEW.organization_id OR v_mgr_org <> NEW.organization_id THEN
    RAISE EXCEPTION 'Both subordinate and manager memberships must be active and belong to the same organization.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_enforce_reporting_integrity ON public.membership_reporting_relationships;
CREATE TRIGGER trg_enforce_reporting_integrity
  BEFORE INSERT OR UPDATE ON public.membership_reporting_relationships
  FOR EACH ROW EXECUTE FUNCTION public.enforce_reporting_relationship_integrity();

-- ------------------------------------------------------------------------------
-- 5. SUBSCRIPTIONS, ENGINE ENTITLEMENTS, SEATS & POOLED AI QUOTAS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organization_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL DEFAULT 'personal_free',
  plan_name TEXT NOT NULL DEFAULT 'Personal Free',
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('pending_setup', 'trialing', 'active', 'past_due', 'suspended', 'expired', 'canceled')),
  purchased_licenses INTEGER NOT NULL DEFAULT 1 CHECK (purchased_licenses >= 1),
  retention_days INTEGER NOT NULL DEFAULT 7 CHECK (retention_days >= 1 AND retention_days <= 3650),
  org_rpm_limit INTEGER NOT NULL DEFAULT 15 CHECK (org_rpm_limit >= 0),
  org_rpd_limit INTEGER NOT NULL DEFAULT 1500 CHECK (org_rpd_limit >= 0),
  org_in_tpm_limit INTEGER NOT NULL DEFAULT 250000 CHECK (org_in_tpm_limit >= 0),
  org_out_tpm_limit INTEGER NOT NULL DEFAULT 50000 CHECK (org_out_tpm_limit >= 0),
  org_ai_credit_pool NUMERIC(18, 4) NOT NULL DEFAULT 100 CHECK (org_ai_credit_pool >= 0),
  org_ai_credits_used NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (org_ai_credits_used >= 0),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at DATE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_org_subscriptions_org UNIQUE (organization_id)
);

CREATE INDEX IF NOT EXISTS idx_org_subscriptions_status
  ON public.organization_subscriptions(status, expires_at);

CREATE TABLE IF NOT EXISTS public.organization_engine_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  engine_key TEXT NOT NULL CHECK (
    engine_key IN ('gtmos', 'lead_qualification', 'pipeline_assessment', 'revenue_intelligence')
  ),
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_org_engine_entitlements UNIQUE (organization_id, engine_key)
);

CREATE INDEX IF NOT EXISTS idx_org_engine_entitlements_org
  ON public.organization_engine_entitlements(organization_id, engine_key);

CREATE TABLE IF NOT EXISTS public.membership_license_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  membership_id UUID NOT NULL REFERENCES public.organization_memberships(id) ON DELETE CASCADE,
  license_type TEXT NOT NULL DEFAULT 'standard',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  allocated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  allocated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_membership_license_alloc UNIQUE (organization_id, membership_id)
);

CREATE INDEX IF NOT EXISTS idx_membership_license_org_status
  ON public.membership_license_allocations(organization_id, status);

-- ------------------------------------------------------------------------------
-- 6. ORGANIZATION ROLES, CENTRALIZED PERMISSIONS, RECORD SHARES & AUDIT LOGS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organization_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  role_key TEXT NOT NULL,
  role_name TEXT NOT NULL,
  description TEXT,
  default_data_scope TEXT NOT NULL DEFAULT 'personal' CHECK (
    default_data_scope IN ('personal', 'team', 'department', 'business_unit', 'hierarchical_descendants', 'organization')
  ),
  is_system_role BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_org_roles_scope_key
  ON public.organization_roles (
    COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid),
    role_key
  );

CREATE TABLE IF NOT EXISTS public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  permission_key TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.organization_role_permissions (
  role_id UUID NOT NULL REFERENCES public.organization_roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS public.membership_role_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  membership_id UUID NOT NULL REFERENCES public.organization_memberships(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES public.organization_roles(id) ON DELETE CASCADE,
  assigned_by_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_membership_role_assign UNIQUE (organization_id, membership_id, role_id)
);

CREATE INDEX IF NOT EXISTS idx_membership_role_assignments_member
  ON public.membership_role_assignments(organization_id, membership_id);

-- Explicit record sharing for subordinate-granted peer/manager edit rights
CREATE TABLE IF NOT EXISTS public.record_access_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  resource_type TEXT NOT NULL CHECK (
    resource_type IN ('gtmos_strategy', 'mql_campaign', 'mql_lead', 'opportunity', 'pipeline_opportunity', 'ri_analysis_run')
  ),
  resource_id UUID NOT NULL,
  target_membership_id UUID NOT NULL REFERENCES public.organization_memberships(id) ON DELETE CASCADE,
  access_level TEXT NOT NULL DEFAULT 'view' CHECK (access_level IN ('view', 'edit')),
  granted_by_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_record_access_share UNIQUE (organization_id, resource_type, resource_id, target_membership_id)
);

CREATE INDEX IF NOT EXISTS idx_record_access_shares_target
  ON public.record_access_shares(organization_id, target_membership_id, resource_type, resource_id);

CREATE TABLE IF NOT EXISTS public.organization_audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  before_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  after_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_audit_events_org_created
  ON public.organization_audit_events(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_org_audit_events_type
  ON public.organization_audit_events(organization_id, event_type);

-- Seed canonical V1 Permissions Catalog (idempotent)
INSERT INTO public.permissions (permission_key, category, description)
VALUES
  ('organization.view', 'organization', 'View organization details and overview'),
  ('organization.update', 'organization', 'Edit organization profile and settings'),
  ('organization.suspend', 'organization', 'Suspend or reactivate organization workspace'),
  ('organization.close', 'organization', 'Close organization workspace'),

  ('membership.view', 'membership', 'View organization members'),
  ('membership.invite', 'membership', 'Invite new or existing users to organization'),
  ('membership.update', 'membership', 'Update member metadata and profile placement'),
  ('membership.suspend', 'membership', 'Suspend or reactivate organization memberships'),
  ('membership.deactivate', 'membership', 'Deactivate memberships inside the organization'),
  ('membership.assign_role', 'membership', 'Assign organization roles to members'),
  ('membership.assign_unit', 'membership', 'Assign members to organizational units'),

  ('organization_unit.view', 'organizational_structure', 'View business units, departments, and teams'),
  ('organization_unit.create', 'organizational_structure', 'Create organizational units'),
  ('organization_unit.update', 'organizational_structure', 'Edit organizational units'),
  ('organization_unit.move', 'organizational_structure', 'Move organizational units across hierarchy'),
  ('organization_unit.archive', 'organizational_structure', 'Archive organizational units'),
  ('organization_unit.assign_manager', 'organizational_structure', 'Assign unit managers'),

  ('reporting.view', 'reporting', 'View manager-subordinate reporting hierarchy'),
  ('reporting.assign_manager', 'reporting', 'Assign or change reporting managers'),
  ('reporting.update', 'reporting', 'Modify reporting relationships'),

  ('subscription.view', 'subscription_licenses', 'View organization subscription and plan'),
  ('license.view', 'subscription_licenses', 'View license pool and allocations'),
  ('license.allocate', 'subscription_licenses', 'Allocate member licenses'),
  ('license.revoke', 'subscription_licenses', 'Revoke member licenses'),

  ('audit.view', 'audit', 'View organization audit events'),

  ('revenue_record.view', 'revenue_data', 'View authorized business records within allowed scope'),
  ('revenue_record.create', 'revenue_data', 'Create new business records inside organization'),
  ('revenue_record.update_owned', 'revenue_data', 'Edit records owned by self or explicitly shared with edit level'),
  ('revenue_record.update_all', 'revenue_data', 'Edit any authorized record within administrative scope'),
  ('revenue_record.reassign', 'revenue_data', 'Reassign owner_membership_id on authorized records'),
  ('revenue_record.delete_owned', 'revenue_data', 'Delete records owned by self'),
  ('revenue_record.delete_all', 'revenue_data', 'Delete authorized records within administrative scope'),
  ('revenue_record.share', 'revenue_data', 'Grant explicit view/edit access on owned records to managers or peers'),

  ('engine.gtmos.access', 'engines', 'Access GTMOS engine'),
  ('engine.lead_qualification.access', 'engines', 'Access Lead Qualification engine'),
  ('engine.pipeline_assessment.access', 'engines', 'Access Pipeline Assessment engine'),
  ('engine.revenue_intelligence.access', 'engines', 'Access Revenue Intelligence engine')
ON CONFLICT (permission_key) DO NOTHING;

-- Seed 5 V1 System Organization Role Templates (organization_id IS NULL)
INSERT INTO public.organization_roles (organization_id, role_key, role_name, description, default_data_scope, is_system_role)
SELECT NULL, v.role_key, v.role_name, v.description, v.default_data_scope, true
FROM (
  VALUES
    ('org_owner', 'Organization Owner', 'Full organization ownership, billing, hierarchy, role, and record governance', 'organization'),
    ('org_admin', 'Organization Administrator', 'Organization configuration, user management, hierarchy, and license administration', 'organization'),
    ('dept_admin', 'Department Administrator', 'Department/unit user, structure, and reporting administration', 'department'),
    ('manager', 'Manager', 'Read-only hierarchical descendant visibility, record reassignment, and team collaboration', 'hierarchical_descendants'),
    ('member', 'Member', 'Standard operational access to own and explicitly shared business records', 'personal')
) AS v(role_key, role_name, description, default_data_scope)
WHERE NOT EXISTS (
  SELECT 1 FROM public.organization_roles r
  WHERE r.organization_id IS NULL AND r.role_key = v.role_key
);

-- Seed Role -> Permission Matrix (reflecting locked V1 rules)
-- 1) org_owner & org_admin: all organization permissions (org_owner adds organization.close)
INSERT INTO public.organization_role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.organization_roles r
JOIN public.permissions p ON (
  r.role_key = 'org_owner'
  OR (r.role_key = 'org_admin' AND p.permission_key <> 'organization.close')
)
WHERE r.organization_id IS NULL AND r.role_key IN ('org_owner', 'org_admin')
ON CONFLICT DO NOTHING;

-- 2) dept_admin: unit/dept admin + descendant visibility + reassign + engines
INSERT INTO public.organization_role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.organization_roles r
JOIN public.permissions p ON p.permission_key IN (
  'organization.view',
  'membership.view', 'membership.invite', 'membership.update', 'membership.assign_unit',
  'organization_unit.view', 'organization_unit.create', 'organization_unit.update', 'organization_unit.move', 'organization_unit.assign_manager',
  'reporting.view', 'reporting.assign_manager', 'reporting.update',
  'license.view',
  'revenue_record.view', 'revenue_record.create', 'revenue_record.update_owned', 'revenue_record.reassign', 'revenue_record.delete_owned', 'revenue_record.share',
  'engine.gtmos.access', 'engine.lead_qualification.access', 'engine.pipeline_assessment.access', 'engine.revenue_intelligence.access'
)
WHERE r.organization_id IS NULL AND r.role_key = 'dept_admin'
ON CONFLICT DO NOTHING;

-- 3) manager: read-only hierarchical descendant visibility + reassign + edit own/shared + engines (NO automatic update_all/delete_all)
INSERT INTO public.organization_role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.organization_roles r
JOIN public.permissions p ON p.permission_key IN (
  'organization.view',
  'membership.view',
  'organization_unit.view',
  'reporting.view',
  'subscription.view',
  'revenue_record.view', 'revenue_record.create', 'revenue_record.update_owned', 'revenue_record.reassign', 'revenue_record.delete_owned', 'revenue_record.share',
  'engine.gtmos.access', 'engine.lead_qualification.access', 'engine.pipeline_assessment.access', 'engine.revenue_intelligence.access'
)
WHERE r.organization_id IS NULL AND r.role_key = 'manager'
ON CONFLICT DO NOTHING;

-- 4) member: own & explicitly shared records + share + engines
INSERT INTO public.organization_role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.organization_roles r
JOIN public.permissions p ON p.permission_key IN (
  'organization.view',
  'organization_unit.view',
  'subscription.view',
  'revenue_record.view', 'revenue_record.create', 'revenue_record.update_owned', 'revenue_record.delete_owned', 'revenue_record.share',
  'engine.gtmos.access', 'engine.lead_qualification.access', 'engine.pipeline_assessment.access', 'engine.revenue_intelligence.access'
)
WHERE r.organization_id IS NULL AND r.role_key = 'member'
ON CONFLICT DO NOTHING;

-- ------------------------------------------------------------------------------
-- 7. NON-RECURSIVE STRICT DATA API GRANTS & RLS ON NEW UOAMS TABLES
-- ------------------------------------------------------------------------------
REVOKE ALL ON TABLE public.organization_units FROM anon;
GRANT SELECT ON TABLE public.organization_units TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.organization_units TO service_role;
ALTER TABLE public.organization_units ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members view own org units" ON public.organization_units;
CREATE POLICY "Members view own org units"
  ON public.organization_units FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.organization_id = organization_units.organization_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Service role full access on organization_units" ON public.organization_units;
CREATE POLICY "Service role full access on organization_units"
  ON public.organization_units FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.organization_unit_closure FROM anon;
GRANT SELECT ON TABLE public.organization_unit_closure TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.organization_unit_closure TO service_role;
ALTER TABLE public.organization_unit_closure ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members view own org unit closure" ON public.organization_unit_closure;
CREATE POLICY "Members view own org unit closure"
  ON public.organization_unit_closure FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.organization_id = organization_unit_closure.organization_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Service role full access on organization_unit_closure" ON public.organization_unit_closure;
CREATE POLICY "Service role full access on organization_unit_closure"
  ON public.organization_unit_closure FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.membership_reporting_relationships FROM anon;
GRANT SELECT ON TABLE public.membership_reporting_relationships TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.membership_reporting_relationships TO service_role;
ALTER TABLE public.membership_reporting_relationships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members view own org reporting relationships" ON public.membership_reporting_relationships;
CREATE POLICY "Members view own org reporting relationships"
  ON public.membership_reporting_relationships FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.organization_id = membership_reporting_relationships.organization_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Service role full access on membership_reporting_relationships" ON public.membership_reporting_relationships;
CREATE POLICY "Service role full access on membership_reporting_relationships"
  ON public.membership_reporting_relationships FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.membership_reporting_closure FROM anon;
GRANT SELECT ON TABLE public.membership_reporting_closure TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.membership_reporting_closure TO service_role;
ALTER TABLE public.membership_reporting_closure ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members view own org reporting closure" ON public.membership_reporting_closure;
CREATE POLICY "Members view own org reporting closure"
  ON public.membership_reporting_closure FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.organization_id = membership_reporting_closure.organization_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Service role full access on membership_reporting_closure" ON public.membership_reporting_closure;
CREATE POLICY "Service role full access on membership_reporting_closure"
  ON public.membership_reporting_closure FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.organization_subscriptions FROM anon;
GRANT SELECT ON TABLE public.organization_subscriptions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.organization_subscriptions TO service_role;
ALTER TABLE public.organization_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members view own org subscription" ON public.organization_subscriptions;
CREATE POLICY "Members view own org subscription"
  ON public.organization_subscriptions FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.organization_id = organization_subscriptions.organization_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Service role full access on organization_subscriptions" ON public.organization_subscriptions;
CREATE POLICY "Service role full access on organization_subscriptions"
  ON public.organization_subscriptions FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.organization_engine_entitlements FROM anon;
GRANT SELECT ON TABLE public.organization_engine_entitlements TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.organization_engine_entitlements TO service_role;
ALTER TABLE public.organization_engine_entitlements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members view own org engine entitlements" ON public.organization_engine_entitlements;
CREATE POLICY "Members view own org engine entitlements"
  ON public.organization_engine_entitlements FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.organization_id = organization_engine_entitlements.organization_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Service role full access on organization_engine_entitlements" ON public.organization_engine_entitlements;
CREATE POLICY "Service role full access on organization_engine_entitlements"
  ON public.organization_engine_entitlements FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.membership_license_allocations FROM anon;
GRANT SELECT ON TABLE public.membership_license_allocations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.membership_license_allocations TO service_role;
ALTER TABLE public.membership_license_allocations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members view own org license allocations" ON public.membership_license_allocations;
CREATE POLICY "Members view own org license allocations"
  ON public.membership_license_allocations FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.organization_id = membership_license_allocations.organization_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Service role full access on membership_license_allocations" ON public.membership_license_allocations;
CREATE POLICY "Service role full access on membership_license_allocations"
  ON public.membership_license_allocations FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.organization_roles FROM anon;
GRANT SELECT ON TABLE public.organization_roles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.organization_roles TO service_role;
ALTER TABLE public.organization_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated view system and member org roles" ON public.organization_roles;
CREATE POLICY "Authenticated view system and member org roles"
  ON public.organization_roles FOR SELECT TO authenticated
  USING (
    organization_id IS NULL
    OR EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.organization_id = organization_roles.organization_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Service role full access on organization_roles" ON public.organization_roles;
CREATE POLICY "Service role full access on organization_roles"
  ON public.organization_roles FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.permissions FROM anon;
GRANT SELECT ON TABLE public.permissions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.permissions TO service_role;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated read permissions catalog" ON public.permissions;
CREATE POLICY "Authenticated read permissions catalog"
  ON public.permissions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Service role full access on permissions" ON public.permissions;
CREATE POLICY "Service role full access on permissions"
  ON public.permissions FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.organization_role_permissions FROM anon;
GRANT SELECT ON TABLE public.organization_role_permissions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.organization_role_permissions TO service_role;
ALTER TABLE public.organization_role_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated read org role permissions" ON public.organization_role_permissions;
CREATE POLICY "Authenticated read org role permissions"
  ON public.organization_role_permissions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Service role full access on organization_role_permissions" ON public.organization_role_permissions;
CREATE POLICY "Service role full access on organization_role_permissions"
  ON public.organization_role_permissions FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.membership_role_assignments FROM anon;
GRANT SELECT ON TABLE public.membership_role_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.membership_role_assignments TO service_role;
ALTER TABLE public.membership_role_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members view own org role assignments" ON public.membership_role_assignments;
CREATE POLICY "Members view own org role assignments"
  ON public.membership_role_assignments FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.organization_id = membership_role_assignments.organization_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Service role full access on membership_role_assignments" ON public.membership_role_assignments;
CREATE POLICY "Service role full access on membership_role_assignments"
  ON public.membership_role_assignments FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.record_access_shares FROM anon;
GRANT SELECT ON TABLE public.record_access_shares TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.record_access_shares TO service_role;
ALTER TABLE public.record_access_shares ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members view shares targeting them or their org" ON public.record_access_shares;
CREATE POLICY "Members view shares targeting them or their org"
  ON public.record_access_shares FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.id = record_access_shares.target_membership_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.id = record_access_shares.granted_by_membership_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Service role full access on record_access_shares" ON public.record_access_shares;
CREATE POLICY "Service role full access on record_access_shares"
  ON public.record_access_shares FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.organization_audit_events FROM anon;
GRANT SELECT ON TABLE public.organization_audit_events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.organization_audit_events TO service_role;
ALTER TABLE public.organization_audit_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org owners and admins view org audit events" ON public.organization_audit_events;
CREATE POLICY "Org owners and admins view org audit events"
  ON public.organization_audit_events FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.organization_id = organization_audit_events.organization_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
        AND om.membership_role IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS "Service role full access on organization_audit_events" ON public.organization_audit_events;
CREATE POLICY "Service role full access on organization_audit_events"
  ON public.organization_audit_events FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 8. ADDITIVE BUSINESS RECORD OWNERSHIP COLUMNS (KEEP EXISTING RLS UNCHANGED)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_tbl TEXT;
  v_fk RECORD;
  v_has_name_col BOOLEAN := false;
BEGIN
  -- Ensure any legacy revos_orgs rows exist in public.organizations before normalizing FKs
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

  FOREACH v_tbl IN ARRAY ARRAY[
    'revos_gtmos_strategies',
    'mql_campaigns',
    'mql_leads',
    'opportunities',
    'pipeline_opportunities',
    'pipeline_form_records',
    'pipeline_opportunity_handover_details',
    'ri_analysis_runs'
  ]
  LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS org_id UUID;', v_tbl);

      -- Drop any pre-existing org_id FK (e.g. legacy *_org_id_fkey pointing to revos_orgs)
      FOR v_fk IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        JOIN pg_namespace n ON t.relnamespace = n.oid
        WHERE n.nspname = 'public'
          AND t.relname = v_tbl
          AND c.contype = 'f'
          AND (c.conname = v_tbl || '_org_id_fkey' OR pg_get_constraintdef(c.oid) ILIKE '%revos_orgs%')
      LOOP
        EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I;', v_tbl, v_fk.conname);
      END LOOP;

      EXECUTE format(
        'UPDATE public.%I t SET org_id = NULL WHERE t.org_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = t.org_id);',
        v_tbl
      );

      EXECUTE format(
        'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE SET NULL;',
        v_tbl,
        v_tbl || '_org_id_fkey'
      );

      EXECUTE format(
        'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS owner_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL;',
        v_tbl
      );
      EXECUTE format(
        'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL;',
        v_tbl
      );
      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS %I ON public.%I(org_id, owner_membership_id);',
        'idx_' || v_tbl || '_org_owner',
        v_tbl
      );
    END IF;
  END LOOP;

  IF to_regclass('public.ri_analysis_runs') IS NOT NULL THEN
    ALTER TABLE public.ri_analysis_runs
      ADD COLUMN IF NOT EXISTS visibility_scope TEXT NOT NULL DEFAULT 'personal'
      CHECK (visibility_scope IN ('personal', 'team', 'department', 'business_unit', 'hierarchical_descendants', 'organization'));
    ALTER TABLE public.ri_analysis_runs
      ADD COLUMN IF NOT EXISTS scope_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL;
  END IF;

  FOREACH v_tbl IN ARRAY ARRAY['gemini_usage_logs', 'gemini_usage_buckets']
  LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS org_id UUID;', v_tbl);

      FOR v_fk IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        JOIN pg_namespace n ON t.relnamespace = n.oid
        WHERE n.nspname = 'public'
          AND t.relname = v_tbl
          AND c.contype = 'f'
          AND (c.conname = v_tbl || '_org_id_fkey' OR pg_get_constraintdef(c.oid) ILIKE '%revos_orgs%')
      LOOP
        EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I;', v_tbl, v_fk.conname);
      END LOOP;

      EXECUTE format(
        'UPDATE public.%I t SET org_id = NULL WHERE t.org_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = t.org_id);',
        v_tbl
      );

      EXECUTE format(
        'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE SET NULL;',
        v_tbl,
        v_tbl || '_org_id_fkey'
      );
    END IF;
  END LOOP;

  IF to_regclass('public.gemini_usage_logs') IS NOT NULL THEN
    ALTER TABLE public.gemini_usage_logs
      ADD COLUMN IF NOT EXISTS membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL;
    CREATE INDEX IF NOT EXISTS idx_gemini_usage_logs_org_created
      ON public.gemini_usage_logs(org_id, created_at DESC);
  END IF;

  IF to_regclass('public.gemini_usage_buckets') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_gemini_usage_buckets_org
      ON public.gemini_usage_buckets(org_id, window_type, window_start DESC);
  END IF;
END $$;

-- Auto-populate org_id & owner_membership_id on INSERT when client omits them
CREATE OR REPLACE FUNCTION public.sync_revos_record_org_defaults()
RETURNS TRIGGER AS $$
DECLARE
  v_user_id UUID;
  v_org_id UUID;
  v_membership_id UUID;
  v_unit_id UUID;
  v_row JSONB;
BEGIN
  v_row := to_jsonb(NEW);
  v_user_id := COALESCE(
    NULLIF(v_row->>'created_by', '')::uuid,
    NULLIF(v_row->>'creator_id', '')::uuid,
    auth.uid()
  );

  IF NEW.org_id IS NULL AND v_row ? 'organization_id' AND NULLIF(v_row->>'organization_id', '') IS NOT NULL THEN
    NEW.org_id := (v_row->>'organization_id')::uuid;
  END IF;

  IF NEW.org_id IS NULL AND v_user_id IS NOT NULL THEN
    SELECT rp.org_id INTO v_org_id
    FROM public.revos_profiles rp
    WHERE rp.id = v_user_id;
    NEW.org_id := v_org_id;
  END IF;

  IF NEW.org_id IS NOT NULL AND v_user_id IS NOT NULL AND (NEW.owner_membership_id IS NULL OR NEW.organizational_unit_id IS NULL) THEN
    SELECT om.id, om.organizational_unit_id
    INTO v_membership_id, v_unit_id
    FROM public.organization_memberships om
    WHERE om.organization_id = NEW.org_id
      AND om.user_id = v_user_id
      AND om.status = 'active'
    ORDER BY om.created_at ASC
    LIMIT 1;

    IF NEW.owner_membership_id IS NULL THEN
      NEW.owner_membership_id := v_membership_id;
    END IF;
    IF NEW.organizational_unit_id IS NULL THEN
      NEW.organizational_unit_id := v_unit_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DO $$
DECLARE
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'revos_gtmos_strategies',
    'mql_campaigns',
    'mql_leads',
    'opportunities',
    'pipeline_opportunities',
    'pipeline_form_records',
    'pipeline_opportunity_handover_details',
    'ri_analysis_runs'
  ]
  LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_sync_org_defaults_%I ON public.%I;', v_tbl, v_tbl);
      EXECUTE format(
        'CREATE TRIGGER trg_sync_org_defaults_%I BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sync_revos_record_org_defaults();',
        v_tbl, v_tbl
      );
    END IF;
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 9. DETERMINISTIC BACKFILL (AUTH GAPS, SUBSCRIPTIONS, CLOSURE & RECORDS)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_user RECORD;
  v_full_name TEXT;
  v_org_id UUID;
  v_owner_role_id UUID;
BEGIN
  SELECT id INTO v_owner_role_id
  FROM public.organization_roles
  WHERE organization_id IS NULL AND role_key = 'org_owner'
  LIMIT 1;

  -- A. Provision any auth.users missing profiles / revos_profiles / Personal org
  FOR v_user IN
    SELECT u.id, u.email, u.raw_user_meta_data
    FROM auth.users u
    LEFT JOIN public.revos_profiles rp ON rp.id = u.id
    WHERE rp.id IS NULL
  LOOP
    v_full_name := NULLIF(TRIM(COALESCE(v_user.raw_user_meta_data->>'full_name', '')), '');

    INSERT INTO public.profiles (id, email, role, full_name)
    VALUES (
      v_user.id,
      COALESCE(v_user.email, v_user.id::text || '@revos.local'),
      'free_user'::public.user_role,
      v_full_name
    )
    ON CONFLICT (id) DO NOTHING;

    SELECT om.organization_id INTO v_org_id
    FROM public.organization_memberships om
    WHERE om.user_id = v_user.id AND om.status <> 'removed'
    ORDER BY om.created_at ASC
    LIMIT 1;

    IF v_org_id IS NULL THEN
      INSERT INTO public.organizations (name, org_type, status, owner_user_id, retention_days)
      VALUES (
        COALESCE(v_full_name, split_part(COALESCE(v_user.email, 'User'), '@', 1)) || ' Workspace',
        'Personal',
        'active',
        v_user.id,
        7
      )
      RETURNING id INTO v_org_id;
    END IF;

    INSERT INTO public.organization_memberships (organization_id, user_id, membership_role, status)
    VALUES (v_org_id, v_user.id, 'owner', 'active')
    ON CONFLICT (organization_id, user_id) DO NOTHING;

    INSERT INTO public.revos_profiles (
      id, org_id, role, is_active, account_status, api_usage_quota,
      rpm_limit, rpd_limit, in_tpm_limit, out_tpm_limit, organization_type
    )
    VALUES (
      v_user.id, v_org_id, 'free_user', true, 'active', 100,
      15, 1500, 250000, 50000, 'Personal'
    )
    ON CONFLICT (id) DO NOTHING;
  END LOOP;

  -- B. Seed depth-0 self references in reporting closure for all memberships
  INSERT INTO public.membership_reporting_closure (
    organization_id, ancestor_membership_id, descendant_membership_id, depth
  )
  SELECT om.organization_id, om.id, om.id, 0
  FROM public.organization_memberships om
  ON CONFLICT (organization_id, ancestor_membership_id, descendant_membership_id) DO NOTHING;

  -- C. Seed default subscriptions & engine entitlements for every organization
  INSERT INTO public.organization_subscriptions (
    organization_id, plan_code, plan_name, status, purchased_licenses, retention_days,
    org_rpm_limit, org_rpd_limit, org_in_tpm_limit, org_out_tpm_limit, org_ai_credit_pool,
    created_by
  )
  SELECT
    o.id,
    CASE WHEN o.org_type = 'Enterprise' THEN 'enterprise_standard' ELSE 'personal_free' END,
    CASE WHEN o.org_type = 'Enterprise' THEN 'Enterprise Standard' ELSE 'Personal Workspace' END,
    CASE WHEN o.status IN ('active', 'pending_setup', 'suspended', 'expired') THEN o.status ELSE 'active' END,
    CASE WHEN o.org_type = 'Enterprise' THEN 25 ELSE 1 END,
    COALESCE(o.retention_days, 7),
    15,
    1500,
    250000,
    50000,
    CASE WHEN o.org_type = 'Enterprise' THEN 1000 ELSE 100 END,
    o.owner_user_id
  FROM public.organizations o
  ON CONFLICT (organization_id) DO NOTHING;

  INSERT INTO public.organization_engine_entitlements (organization_id, engine_key, is_enabled, granted_by)
  SELECT o.id, e.engine_key, true, o.owner_user_id
  FROM public.organizations o
  CROSS JOIN (
    VALUES ('gtmos'), ('lead_qualification'), ('pipeline_assessment'), ('revenue_intelligence')
  ) AS e(engine_key)
  ON CONFLICT (organization_id, engine_key) DO NOTHING;

  -- D. Assign org_owner role to existing organization owners/members without role assignment
  IF v_owner_role_id IS NOT NULL THEN
    INSERT INTO public.membership_role_assignments (organization_id, membership_id, role_id)
    SELECT om.organization_id, om.id, v_owner_role_id
    FROM public.organization_memberships om
    WHERE om.membership_role = 'owner'
    ON CONFLICT (organization_id, membership_id, role_id) DO NOTHING;
  END IF;
END $$;

-- Backfill org_id & owner_membership_id on all existing root business records
DO $$
BEGIN
  IF to_regclass('public.revos_gtmos_strategies') IS NOT NULL THEN
    UPDATE public.revos_gtmos_strategies s
    SET
      org_id = COALESCE(s.org_id, rp.org_id),
      owner_membership_id = COALESCE(s.owner_membership_id, om.id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE s.creator_id = rp.id
      AND (s.org_id IS NULL OR s.owner_membership_id IS NULL);
  END IF;

  IF to_regclass('public.mql_campaigns') IS NOT NULL THEN
    UPDATE public.mql_campaigns c
    SET
      org_id = COALESCE(c.org_id, rp.org_id),
      owner_membership_id = COALESCE(c.owner_membership_id, om.id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE c.created_by = rp.id
      AND (c.org_id IS NULL OR c.owner_membership_id IS NULL);
  END IF;

  IF to_regclass('public.mql_leads') IS NOT NULL THEN
    UPDATE public.mql_leads l
    SET
      org_id = COALESCE(l.org_id, rp.org_id),
      owner_membership_id = COALESCE(l.owner_membership_id, om.id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE l.created_by = rp.id
      AND (l.org_id IS NULL OR l.owner_membership_id IS NULL);
  END IF;

  IF to_regclass('public.opportunities') IS NOT NULL THEN
    UPDATE public.opportunities o
    SET
      org_id = COALESCE(o.org_id, o.organization_id, rp.org_id),
      owner_membership_id = COALESCE(o.owner_membership_id, om.id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE o.created_by = rp.id
      AND (o.org_id IS NULL OR o.owner_membership_id IS NULL);
  END IF;

  IF to_regclass('public.pipeline_opportunities') IS NOT NULL THEN
    UPDATE public.pipeline_opportunities po
    SET
      org_id = COALESCE(po.org_id, rp.org_id),
      owner_membership_id = COALESCE(po.owner_membership_id, om.id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE po.created_by = rp.id
      AND (po.org_id IS NULL OR po.owner_membership_id IS NULL);
  END IF;

  IF to_regclass('public.pipeline_form_records') IS NOT NULL THEN
    UPDATE public.pipeline_form_records pfr
    SET
      org_id = COALESCE(pfr.org_id, rp.org_id),
      owner_membership_id = COALESCE(pfr.owner_membership_id, om.id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE pfr.created_by = rp.id
      AND (pfr.org_id IS NULL OR pfr.owner_membership_id IS NULL);
  END IF;

  IF to_regclass('public.pipeline_opportunity_handover_details') IS NOT NULL THEN
    UPDATE public.pipeline_opportunity_handover_details phd
    SET
      org_id = COALESCE(phd.org_id, rp.org_id),
      owner_membership_id = COALESCE(phd.owner_membership_id, om.id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE phd.created_by = rp.id
      AND (phd.org_id IS NULL OR phd.owner_membership_id IS NULL);
  END IF;

  IF to_regclass('public.ri_analysis_runs') IS NOT NULL THEN
    UPDATE public.ri_analysis_runs ri
    SET
      org_id = COALESCE(ri.org_id, rp.org_id),
      owner_membership_id = COALESCE(ri.owner_membership_id, om.id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE ri.created_by = rp.id
      AND (ri.org_id IS NULL OR ri.owner_membership_id IS NULL);
  END IF;

  IF to_regclass('public.gemini_usage_logs') IS NOT NULL THEN
    UPDATE public.gemini_usage_logs l
    SET
      org_id = COALESCE(l.org_id, rp.org_id),
      membership_id = COALESCE(l.membership_id, om.id)
    FROM public.revos_profiles rp
    LEFT JOIN public.organization_memberships om
      ON om.organization_id = rp.org_id AND om.user_id = rp.id
    WHERE l.user_id = rp.id
      AND (l.org_id IS NULL OR l.membership_id IS NULL);
  END IF;

  IF to_regclass('public.gemini_usage_buckets') IS NOT NULL THEN
    UPDATE public.gemini_usage_buckets b
    SET org_id = COALESCE(b.org_id, rp.org_id)
    FROM public.revos_profiles rp
    WHERE b.user_id = rp.id
      AND b.org_id IS NULL;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 10. ALIGN ACCOUNT EXPIRATION RETENTION POLICY (7-DAY CONFIGURABLE DEFAULT)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.process_expired_revos_accounts()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pt_today DATE := (NOW() AT TIME ZONE 'America/Los_Angeles')::date;
  v_global_retention_days INTEGER := 7;
  v_count INTEGER := 0;
BEGIN
  SELECT COALESCE(default_expiration_retention_days, 7)
  INTO v_global_retention_days
  FROM public.platform_entitlement_settings
  WHERE setting_key = 'global_defaults'
  LIMIT 1;

  v_global_retention_days := GREATEST(1, COALESCE(v_global_retention_days, 7));

  UPDATE public.revos_profiles rp
  SET
    account_status = 'expired',
    deleted_scheduled_at = COALESCE(
      rp.deleted_scheduled_at,
      NOW() + make_interval(
        days => COALESCE(
          (SELECT o.retention_days FROM public.organizations o WHERE o.id = rp.org_id),
          v_global_retention_days
        )
      )
    ),
    updated_at = NOW()
  WHERE rp.account_status = 'active'
    AND rp.expiration_date IS NOT NULL
    AND rp.expiration_date < v_pt_today;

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
    WHERE account_status IN ('terminated', 'expired')
      AND deleted_scheduled_at IS NOT NULL
      AND deleted_scheduled_at <= NOW()
  );

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_terminated_revos_accounts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_terminated_revos_accounts() TO service_role;
