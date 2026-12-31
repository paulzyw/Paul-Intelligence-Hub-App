-- ==============================================================================
-- Migration: 20270111_pms_allow_superseded_hard_delete.sql
-- Purpose:
--   Allow authorized super_admin hard deletion of SUPERSEDED pricing versions
--   (in addition to DRAFT versions), while keeping PUBLISHED, VALIDATED,
--   APPROVED, SCHEDULED, WITHDRAWN, and ARCHIVED versions strictly protected.
--   Audit logs (pms_audit_events) remain append-only and intact via
--   ON DELETE SET NULL on pricing_version_id.
-- ==============================================================================

-- 1. Update delete guard trigger function (keep trigger name trg_pms_prevent_non_draft_delete)
CREATE OR REPLACE FUNCTION public.pms_prevent_non_draft_version_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.status NOT IN ('DRAFT', 'SUPERSEDED') THEN
    RAISE EXCEPTION 'Forbidden: only DRAFT or SUPERSEDED PMS pricing versions can be deleted (status=%).', OLD.status;
  END IF;

  -- Extra safety guard: never delete any version that still has an ACTIVE publication row
  IF EXISTS (
    SELECT 1
    FROM public.pms_pricing_publications pub
    WHERE pub.pricing_version_id = OLD.id
      AND pub.publication_status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'Forbidden: pricing version (%) is referenced by an ACTIVE publication and cannot be deleted.', OLD.version_code;
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_pms_prevent_non_draft_delete ON public.pms_pricing_versions;
CREATE TRIGGER trg_pms_prevent_non_draft_delete
  BEFORE DELETE ON public.pms_pricing_versions
  FOR EACH ROW
  EXECUTE FUNCTION public.pms_prevent_non_draft_version_delete();

-- 2. Allow deleting a SUPERSEDED version to cascade-delete its non-active publication record
--    (trg_pms_prevent_non_draft_delete above guarantees ACTIVE publications can never be removed).
DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
  SELECT con.conname
  INTO v_constraint_name
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
  JOIN pg_attribute att ON att.attrelid = rel.oid AND att.attnum = ANY(con.conkey)
  WHERE nsp.nspname = 'public'
    AND rel.relname = 'pms_pricing_publications'
    AND con.contype = 'f'
    AND att.attname = 'pricing_version_id'
  LIMIT 1;

  IF v_constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.pms_pricing_publications DROP CONSTRAINT %I;', v_constraint_name);
  END IF;

  ALTER TABLE public.pms_pricing_publications
    ADD CONSTRAINT pms_pricing_publications_pricing_version_id_fkey
    FOREIGN KEY (pricing_version_id)
    REFERENCES public.pms_pricing_versions(id)
    ON DELETE CASCADE;
END $$;
