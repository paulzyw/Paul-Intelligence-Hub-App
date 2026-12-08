-- ==============================================================================
-- Migration: 20261212_uoam_phase3_hierarchy_membership.sql
-- Phase: UOAMS Phase 3 — Organization & Membership Lifecycle, Invitations,
--        Organizational Unit Closure Engine, Reporting Closure Engine, and
--        Centralized Role & Permission Resolution
-- Purpose:
--   1. Creates public.organization_invitations with cryptographic token hashing,
--      duplicate pending invite prevention, zero anon access, and strict RLS.
--   2. Adds database-level cycle detection & closure maintenance functions for
--      public.organization_units / public.organization_unit_closure.
--   3. Adds database-level cycle detection & closure maintenance functions for
--      public.membership_reporting_relationships / public.membership_reporting_closure.
--   4. Provides transactional SECURITY DEFINER RPCs for atomic unit creation,
--      unit move preview & execution, reporting manager assignment/removal, and
--      centralized effective permission resolution.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ORGANIZATION INVITATIONS TABLE (GLOBAL IDENTITY REUSE + SCOPED INVITES)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organization_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role_key TEXT NOT NULL DEFAULT 'member',
  organizational_unit_id UUID REFERENCES public.organization_units(id) ON DELETE SET NULL,
  manager_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  job_title TEXT,
  allocate_seat_license BOOLEAN NOT NULL DEFAULT false,
  token_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  invited_by_membership_id UUID REFERENCES public.organization_memberships(id) ON DELETE SET NULL,
  accepted_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
  accepted_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_org_invitations_pending_email
  ON public.organization_invitations (organization_id, LOWER(email))
  WHERE status = 'pending';

CREATE UNIQUE INDEX IF NOT EXISTS uq_org_invitations_token_hash
  ON public.organization_invitations (token_hash);

CREATE INDEX IF NOT EXISTS idx_org_invitations_org_status
  ON public.organization_invitations (organization_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_org_invitations_email_status
  ON public.organization_invitations (LOWER(email), status);

REVOKE ALL ON TABLE public.organization_invitations FROM anon;
GRANT SELECT ON TABLE public.organization_invitations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.organization_invitations TO service_role;
ALTER TABLE public.organization_invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org admins or matching invitee view invitations" ON public.organization_invitations;
CREATE POLICY "Org admins or matching invitee view invitations"
  ON public.organization_invitations FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_memberships om
      WHERE om.organization_id = organization_invitations.organization_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
        AND om.membership_role IN ('owner', 'admin')
    )
    OR LOWER(COALESCE(auth.jwt() ->> 'email', '')) = LOWER(organization_invitations.email)
  );

DROP POLICY IF EXISTS "Service role full access on organization_invitations" ON public.organization_invitations;
CREATE POLICY "Service role full access on organization_invitations"
  ON public.organization_invitations FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Ensure active/invited/suspended/deactivated memberships remain unique per (organization_id, user_id)
CREATE UNIQUE INDEX IF NOT EXISTS uq_org_memberships_org_user_live
  ON public.organization_memberships (organization_id, user_id)
  WHERE status <> 'removed';

-- ------------------------------------------------------------------------------
-- 2. ORGANIZATIONAL UNIT CLOSURE ENGINE & CYCLE PREVENTION
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_organization_unit_cycle()
RETURNS TRIGGER AS $$
DECLARE
  v_cycle BOOLEAN := false;
BEGIN
  IF NEW.parent_unit_id IS NOT NULL THEN
    IF NEW.parent_unit_id = NEW.id THEN
      RAISE EXCEPTION 'INVALID_HIERARCHY_MOVE: Organizational unit cannot be its own parent.';
    END IF;

    WITH RECURSIVE anc AS (
      SELECT parent_unit_id
      FROM public.organization_units
      WHERE id = NEW.parent_unit_id
        AND organization_id = NEW.organization_id
      UNION
      SELECT u.parent_unit_id
      FROM public.organization_units u
      JOIN anc ON u.id = anc.parent_unit_id
      WHERE u.organization_id = NEW.organization_id
    )
    SELECT EXISTS (
      SELECT 1 FROM anc WHERE parent_unit_id = NEW.id
    ) INTO v_cycle;

    IF v_cycle THEN
      RAISE EXCEPTION 'INVALID_HIERARCHY_MOVE: Cannot move an organizational unit under one of its own descendants.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_prevent_org_unit_cycle ON public.organization_units;
CREATE TRIGGER trg_prevent_org_unit_cycle
  BEFORE UPDATE OF parent_unit_id ON public.organization_units
  FOR EACH ROW EXECUTE FUNCTION public.prevent_organization_unit_cycle();

CREATE OR REPLACE FUNCTION public.rebuild_organization_unit_closure(p_organization_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows INTEGER := 0;
BEGIN
  IF p_organization_id IS NULL THEN
    RETURN 0;
  END IF;

  DELETE FROM public.organization_unit_closure
  WHERE organization_id = p_organization_id;

  WITH RECURSIVE tree AS (
    SELECT
      u.organization_id,
      u.id AS ancestor_unit_id,
      u.id AS descendant_unit_id,
      0 AS depth,
      ARRAY[u.id] AS visited
    FROM public.organization_units u
    WHERE u.organization_id = p_organization_id

    UNION ALL

    SELECT
      t.organization_id,
      t.ancestor_unit_id,
      child.id AS descendant_unit_id,
      t.depth + 1 AS depth,
      t.visited || child.id
    FROM tree t
    JOIN public.organization_units child
      ON child.organization_id = t.organization_id
     AND child.parent_unit_id = t.descendant_unit_id
    WHERE NOT (child.id = ANY(t.visited))
      AND t.depth < 64
  )
  INSERT INTO public.organization_unit_closure (
    organization_id, ancestor_unit_id, descendant_unit_id, depth
  )
  SELECT organization_id, ancestor_unit_id, descendant_unit_id, depth
  FROM tree
  ON CONFLICT (organization_id, ancestor_unit_id, descendant_unit_id)
  DO UPDATE SET depth = EXCLUDED.depth;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$$;

REVOKE ALL ON FUNCTION public.rebuild_organization_unit_closure(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rebuild_organization_unit_closure(UUID) TO service_role;

-- Transactional create unit
CREATE OR REPLACE FUNCTION public.uoam_create_organization_unit(
  p_organization_id UUID,
  p_name TEXT,
  p_unit_type TEXT DEFAULT 'department',
  p_parent_unit_id UUID DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_manager_membership_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_name TEXT := NULLIF(TRIM(COALESCE(p_name, '')), '');
  v_created public.organization_units%ROWTYPE;
BEGIN
  IF p_organization_id IS NULL OR v_clean_name IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'VALIDATION_ERROR',
      'message', 'organization_id and unit name are required.'
    );
  END IF;

  INSERT INTO public.organization_units (
    organization_id,
    parent_unit_id,
    name,
    unit_type,
    description,
    manager_membership_id,
    status
  )
  VALUES (
    p_organization_id,
    p_parent_unit_id,
    v_clean_name,
    COALESCE(NULLIF(TRIM(p_unit_type), ''), 'department'),
    p_description,
    p_manager_membership_id,
    'active'
  )
  RETURNING * INTO v_created;

  INSERT INTO public.organization_unit_closure (
    organization_id, ancestor_unit_id, descendant_unit_id, depth
  )
  VALUES (p_organization_id, v_created.id, v_created.id, 0)
  ON CONFLICT (organization_id, ancestor_unit_id, descendant_unit_id) DO NOTHING;

  IF v_created.parent_unit_id IS NOT NULL THEN
    INSERT INTO public.organization_unit_closure (
      organization_id, ancestor_unit_id, descendant_unit_id, depth
    )
    SELECT
      p_organization_id,
      c.ancestor_unit_id,
      v_created.id,
      c.depth + 1
    FROM public.organization_unit_closure c
    WHERE c.organization_id = p_organization_id
      AND c.descendant_unit_id = v_created.parent_unit_id
    ON CONFLICT (organization_id, ancestor_unit_id, descendant_unit_id)
    DO UPDATE SET depth = EXCLUDED.depth;
  END IF;

  RETURN jsonb_build_object('ok', true, 'unit', to_jsonb(v_created));
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('ok', false, 'code', 'UNIT_CREATE_FAILED', 'message', SQLERRM);
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_create_organization_unit(UUID, TEXT, TEXT, UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.uoam_create_organization_unit(UUID, TEXT, TEXT, UUID, TEXT, UUID) TO service_role;

-- Move preview
CREATE OR REPLACE FUNCTION public.uoam_preview_organization_unit_move(
  p_organization_id UUID,
  p_unit_id UUID,
  p_new_parent_unit_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_unit public.organization_units%ROWTYPE;
  v_new_parent public.organization_units%ROWTYPE;
  v_is_descendant BOOLEAN := false;
  v_desc_units INTEGER := 0;
  v_affected_members INTEGER := 0;
  v_current_path TEXT;
  v_proposed_parent_path TEXT;
BEGIN
  SELECT * INTO v_unit
  FROM public.organization_units
  WHERE id = p_unit_id AND organization_id = p_organization_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'valid', false,
      'code', 'RESOURCE_NOT_FOUND',
      'message', 'Source organizational unit was not found in this organization.'
    );
  END IF;

  IF p_new_parent_unit_id IS NOT NULL THEN
    IF p_new_parent_unit_id = p_unit_id THEN
      RETURN jsonb_build_object(
        'valid', false,
        'code', 'INVALID_HIERARCHY_MOVE',
        'message', 'An organizational unit cannot be moved under itself.'
      );
    END IF;

    SELECT * INTO v_new_parent
    FROM public.organization_units
    WHERE id = p_new_parent_unit_id AND organization_id = p_organization_id;

    IF NOT FOUND THEN
      RETURN jsonb_build_object(
        'valid', false,
        'code', 'CROSS_ORGANIZATION_PARENT',
        'message', 'Destination parent unit does not exist in this organization.'
      );
    END IF;

    IF v_new_parent.status = 'archived' THEN
      RETURN jsonb_build_object(
        'valid', false,
        'code', 'INVALID_HIERARCHY_MOVE',
        'message', 'Cannot move an organizational unit under an archived unit.'
      );
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM public.organization_unit_closure c
      WHERE c.organization_id = p_organization_id
        AND c.ancestor_unit_id = p_unit_id
        AND c.descendant_unit_id = p_new_parent_unit_id
    ) INTO v_is_descendant;

    IF v_is_descendant THEN
      RETURN jsonb_build_object(
        'valid', false,
        'code', 'INVALID_HIERARCHY_MOVE',
        'message', 'Circular hierarchy prohibited: destination cannot be a descendant of the moved unit.'
      );
    END IF;
  END IF;

  SELECT COUNT(*) INTO v_desc_units
  FROM public.organization_unit_closure c
  WHERE c.organization_id = p_organization_id
    AND c.ancestor_unit_id = p_unit_id
    AND c.depth > 0;

  SELECT COUNT(*) INTO v_affected_members
  FROM public.organization_memberships om
  WHERE om.organization_id = p_organization_id
    AND om.status <> 'removed'
    AND om.organizational_unit_id IN (
      SELECT c.descendant_unit_id
      FROM public.organization_unit_closure c
      WHERE c.organization_id = p_organization_id
        AND c.ancestor_unit_id = p_unit_id
    );

  SELECT COALESCE(string_agg(u.name, ' > ' ORDER BY c.depth DESC), v_unit.name)
  INTO v_current_path
  FROM public.organization_unit_closure c
  JOIN public.organization_units u ON u.id = c.ancestor_unit_id
  WHERE c.organization_id = p_organization_id
    AND c.descendant_unit_id = p_unit_id;

  IF p_new_parent_unit_id IS NOT NULL THEN
    SELECT string_agg(u.name, ' > ' ORDER BY c.depth DESC)
    INTO v_proposed_parent_path
    FROM public.organization_unit_closure c
    JOIN public.organization_units u ON u.id = c.ancestor_unit_id
    WHERE c.organization_id = p_organization_id
      AND c.descendant_unit_id = p_new_parent_unit_id;
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'unit_id', p_unit_id,
    'current_parent_unit_id', v_unit.parent_unit_id,
    'proposed_parent_unit_id', p_new_parent_unit_id,
    'affected_descendant_units', v_desc_units,
    'affected_memberships', v_affected_members,
    'current_path', v_current_path,
    'proposed_path', CASE
      WHEN v_proposed_parent_path IS NOT NULL THEN v_proposed_parent_path || ' > ' || v_unit.name
      ELSE v_unit.name
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_preview_organization_unit_move(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.uoam_preview_organization_unit_move(UUID, UUID, UUID) TO service_role;

-- Atomic move unit + closure recalculation
CREATE OR REPLACE FUNCTION public.uoam_move_organization_unit(
  p_organization_id UUID,
  p_unit_id UUID,
  p_new_parent_unit_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_preview JSONB;
  v_updated public.organization_units%ROWTYPE;
BEGIN
  -- Serialize hierarchy rewrites per organization to avoid concurrent closure races
  PERFORM pg_advisory_xact_lock(hashtext('org_unit_move_' || p_organization_id::text));

  PERFORM public.rebuild_organization_unit_closure(p_organization_id);

  v_preview := public.uoam_preview_organization_unit_move(p_organization_id, p_unit_id, p_new_parent_unit_id);
  IF COALESCE((v_preview ->> 'valid')::boolean, false) = false THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', COALESCE(v_preview ->> 'code', 'INVALID_HIERARCHY_MOVE'),
      'message', COALESCE(v_preview ->> 'message', 'The selected destination is not valid.')
    );
  END IF;

  UPDATE public.organization_units
  SET
    parent_unit_id = p_new_parent_unit_id,
    updated_at = NOW()
  WHERE id = p_unit_id
    AND organization_id = p_organization_id
  RETURNING * INTO v_updated;

  PERFORM public.rebuild_organization_unit_closure(p_organization_id);

  RETURN jsonb_build_object(
    'ok', true,
    'unit', to_jsonb(v_updated),
    'preview', v_preview
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('ok', false, 'code', 'INVALID_HIERARCHY_MOVE', 'message', SQLERRM);
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_move_organization_unit(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.uoam_move_organization_unit(UUID, UUID, UUID) TO service_role;

-- ------------------------------------------------------------------------------
-- 3. REPORTING HIERARCHY & CLOSURE ENGINE
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_reporting_cycle()
RETURNS TRIGGER AS $$
DECLARE
  v_cycle BOOLEAN := false;
BEGIN
  IF NEW.membership_id = NEW.manager_membership_id THEN
    RAISE EXCEPTION 'SELF_REPORTING_PROHIBITED: A membership cannot report to itself.';
  END IF;

  WITH RECURSIVE chain AS (
    SELECT manager_membership_id
    FROM public.membership_reporting_relationships
    WHERE organization_id = NEW.organization_id
      AND membership_id = NEW.manager_membership_id
    UNION
    SELECT r.manager_membership_id
    FROM public.membership_reporting_relationships r
    JOIN chain c ON r.membership_id = c.manager_membership_id
    WHERE r.organization_id = NEW.organization_id
  )
  SELECT EXISTS (
    SELECT 1 FROM chain WHERE manager_membership_id = NEW.membership_id
  ) INTO v_cycle;

  IF v_cycle THEN
    RAISE EXCEPTION 'CIRCULAR_REPORTING_DETECTED: Reporting hierarchy cycles are prohibited.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_prevent_reporting_cycle ON public.membership_reporting_relationships;
CREATE TRIGGER trg_prevent_reporting_cycle
  BEFORE INSERT OR UPDATE OF membership_id, manager_membership_id ON public.membership_reporting_relationships
  FOR EACH ROW EXECUTE FUNCTION public.prevent_reporting_cycle();

CREATE OR REPLACE FUNCTION public.rebuild_membership_reporting_closure(p_organization_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows INTEGER := 0;
BEGIN
  IF p_organization_id IS NULL THEN
    RETURN 0;
  END IF;

  DELETE FROM public.membership_reporting_closure
  WHERE organization_id = p_organization_id;

  WITH RECURSIVE rep_tree AS (
    SELECT
      om.organization_id,
      om.id AS ancestor_membership_id,
      om.id AS descendant_membership_id,
      0 AS depth,
      ARRAY[om.id] AS visited
    FROM public.organization_memberships om
    WHERE om.organization_id = p_organization_id
      AND om.status IN ('active', 'invited')

    UNION ALL

    SELECT
      rt.organization_id,
      rt.ancestor_membership_id,
      rel.membership_id AS descendant_membership_id,
      rt.depth + 1 AS depth,
      rt.visited || rel.membership_id
    FROM rep_tree rt
    JOIN public.membership_reporting_relationships rel
      ON rel.organization_id = rt.organization_id
     AND rel.manager_membership_id = rt.descendant_membership_id
    JOIN public.organization_memberships sub
      ON sub.id = rel.membership_id
     AND sub.status IN ('active', 'invited')
    WHERE NOT (rel.membership_id = ANY(rt.visited))
      AND rt.depth < 64
  )
  INSERT INTO public.membership_reporting_closure (
    organization_id, ancestor_membership_id, descendant_membership_id, depth
  )
  SELECT organization_id, ancestor_membership_id, descendant_membership_id, depth
  FROM rep_tree
  ON CONFLICT (organization_id, ancestor_membership_id, descendant_membership_id)
  DO UPDATE SET depth = EXCLUDED.depth;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$$;

REVOKE ALL ON FUNCTION public.rebuild_membership_reporting_closure(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rebuild_membership_reporting_closure(UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.uoam_preview_reporting_change(
  p_organization_id UUID,
  p_membership_id UUID,
  p_manager_membership_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub public.organization_memberships%ROWTYPE;
  v_mgr public.organization_memberships%ROWTYPE;
  v_current_mgr_id UUID;
  v_cycle BOOLEAN := false;
  v_desc_count INTEGER := 0;
BEGIN
  SELECT * INTO v_sub
  FROM public.organization_memberships
  WHERE id = p_membership_id AND organization_id = p_organization_id AND status IN ('active', 'invited');

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'valid', false,
      'code', 'RESOURCE_NOT_FOUND',
      'message', 'Target membership was not found in this organization.'
    );
  END IF;

  SELECT manager_membership_id INTO v_current_mgr_id
  FROM public.membership_reporting_relationships
  WHERE organization_id = p_organization_id AND membership_id = p_membership_id;

  IF p_manager_membership_id IS NOT NULL THEN
    IF p_manager_membership_id = p_membership_id THEN
      RETURN jsonb_build_object(
        'valid', false,
        'code', 'SELF_REPORTING_PROHIBITED',
        'message', 'A member cannot report to themselves.'
      );
    END IF;

    SELECT * INTO v_mgr
    FROM public.organization_memberships
    WHERE id = p_manager_membership_id AND organization_id = p_organization_id AND status = 'active';

    IF NOT FOUND THEN
      RETURN jsonb_build_object(
        'valid', false,
        'code', 'INVALID_MANAGER',
        'message', 'Assigned manager must have an active membership in the same organization.'
      );
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM public.membership_reporting_closure c
      WHERE c.organization_id = p_organization_id
        AND c.ancestor_membership_id = p_membership_id
        AND c.descendant_membership_id = p_manager_membership_id
    ) INTO v_cycle;

    IF v_cycle THEN
      RETURN jsonb_build_object(
        'valid', false,
        'code', 'CIRCULAR_REPORTING_DETECTED',
        'message', 'Circular reporting is prohibited: proposed manager already reports under this member.'
      );
    END IF;
  END IF;

  SELECT COUNT(*) INTO v_desc_count
  FROM public.membership_reporting_closure c
  WHERE c.organization_id = p_organization_id
    AND c.ancestor_membership_id = p_membership_id
    AND c.depth > 0;

  RETURN jsonb_build_object(
    'valid', true,
    'membership_id', p_membership_id,
    'current_manager_membership_id', v_current_mgr_id,
    'proposed_manager_membership_id', p_manager_membership_id,
    'affected_descendant_memberships', v_desc_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_preview_reporting_change(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.uoam_preview_reporting_change(UUID, UUID, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.uoam_set_reporting_manager(
  p_organization_id UUID,
  p_membership_id UUID,
  p_manager_membership_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_preview JSONB;
  v_saved public.membership_reporting_relationships%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('org_reporting_' || p_organization_id::text));

  PERFORM public.rebuild_membership_reporting_closure(p_organization_id);

  v_preview := public.uoam_preview_reporting_change(p_organization_id, p_membership_id, p_manager_membership_id);
  IF COALESCE((v_preview ->> 'valid')::boolean, false) = false THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', COALESCE(v_preview ->> 'code', 'INVALID_REPORTING_CHANGE'),
      'message', COALESCE(v_preview ->> 'message', 'Invalid reporting manager assignment.')
    );
  END IF;

  IF p_manager_membership_id IS NULL THEN
    DELETE FROM public.membership_reporting_relationships
    WHERE organization_id = p_organization_id
      AND membership_id = p_membership_id;

    PERFORM public.rebuild_membership_reporting_closure(p_organization_id);
    RETURN jsonb_build_object('ok', true, 'relationship', NULL, 'preview', v_preview);
  END IF;

  INSERT INTO public.membership_reporting_relationships (
    organization_id, membership_id, manager_membership_id, updated_at
  )
  VALUES (p_organization_id, p_membership_id, p_manager_membership_id, NOW())
  ON CONFLICT (organization_id, membership_id)
  DO UPDATE SET
    manager_membership_id = EXCLUDED.manager_membership_id,
    updated_at = NOW()
  RETURNING * INTO v_saved;

  PERFORM public.rebuild_membership_reporting_closure(p_organization_id);

  RETURN jsonb_build_object(
    'ok', true,
    'relationship', to_jsonb(v_saved),
    'preview', v_preview
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('ok', false, 'code', 'INVALID_REPORTING_CHANGE', 'message', SQLERRM);
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_set_reporting_manager(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.uoam_set_reporting_manager(UUID, UUID, UUID) TO service_role;

-- ------------------------------------------------------------------------------
-- 4. CENTRALIZED EFFECTIVE MEMBERSHIP & PERMISSION RESOLUTION HELPER
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.uoam_resolve_membership_permissions(
  p_organization_id UUID,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org public.organizations%ROWTYPE;
  v_mem public.organization_memberships%ROWTYPE;
  v_role_keys TEXT[];
  v_permissions TEXT[];
  v_scope TEXT := 'personal';
BEGIN
  IF p_organization_id IS NULL OR p_user_id IS NULL THEN
    RETURN jsonb_build_object('authorized', false, 'code', 'VALIDATION_ERROR');
  END IF;

  SELECT * INTO v_org FROM public.organizations WHERE id = p_organization_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('authorized', false, 'code', 'RESOURCE_NOT_FOUND');
  END IF;

  SELECT * INTO v_mem
  FROM public.organization_memberships
  WHERE organization_id = p_organization_id
    AND user_id = p_user_id
    AND status <> 'removed'
  LIMIT 1;

  IF NOT FOUND OR v_mem.status <> 'active' THEN
    RETURN jsonb_build_object('authorized', false, 'code', 'ORGANIZATION_ACCESS_DENIED');
  END IF;

  SELECT
    COALESCE(ARRAY_AGG(DISTINCT r.role_key), ARRAY[]::TEXT[]),
    COALESCE(ARRAY_AGG(DISTINCT p.permission_key) FILTER (WHERE p.permission_key IS NOT NULL), ARRAY[]::TEXT[])
  INTO v_role_keys, v_permissions
  FROM public.membership_role_assignments mra
  JOIN public.organization_roles r ON r.id = mra.role_id
  LEFT JOIN public.organization_role_permissions orp ON orp.role_id = r.id
  LEFT JOIN public.permissions p ON p.id = orp.permission_id
  WHERE mra.organization_id = p_organization_id
    AND mra.membership_id = v_mem.id;

  IF COALESCE(array_length(v_role_keys, 1), 0) = 0 THEN
    v_role_keys := CASE
      WHEN v_mem.membership_role = 'owner' THEN ARRAY['org_owner']
      WHEN v_mem.membership_role = 'admin' THEN ARRAY['org_admin']
      ELSE ARRAY['member']
    END;

    SELECT COALESCE(ARRAY_AGG(DISTINCT p.permission_key), ARRAY[]::TEXT[])
    INTO v_permissions
    FROM public.organization_roles r
    JOIN public.organization_role_permissions orp ON orp.role_id = r.id
    JOIN public.permissions p ON p.id = orp.permission_id
    WHERE r.organization_id IS NULL
      AND r.role_key = ANY(v_role_keys);
  END IF;

  SELECT CASE
    WHEN 'org_owner' = ANY(v_role_keys) OR 'org_admin' = ANY(v_role_keys) THEN 'organization'
    WHEN 'dept_admin' = ANY(v_role_keys) THEN 'department'
    WHEN 'manager' = ANY(v_role_keys) THEN 'hierarchical_descendants'
    ELSE 'personal'
  END INTO v_scope;

  RETURN jsonb_build_object(
    'authorized', true,
    'organization_id', p_organization_id,
    'organization_type', v_org.org_type,
    'organization_status', v_org.status,
    'membership_id', v_mem.id,
    'membership_role', v_mem.membership_role,
    'membership_status', v_mem.status,
    'organizational_unit_id', v_mem.organizational_unit_id,
    'role_keys', v_role_keys,
    'permissions', v_permissions,
    'effective_data_scope', v_scope
  );
END;
$$;

REVOKE ALL ON FUNCTION public.uoam_resolve_membership_permissions(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.uoam_resolve_membership_permissions(UUID, UUID) TO service_role;

-- ------------------------------------------------------------------------------
-- 5. SEED INITIAL CLOSURE TABLES FOR ALL EXISTING ORGS
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_org RECORD;
BEGIN
  FOR v_org IN SELECT id FROM public.organizations LOOP
    PERFORM public.rebuild_organization_unit_closure(v_org.id);
    PERFORM public.rebuild_membership_reporting_closure(v_org.id);
  END LOOP;
END $$;
