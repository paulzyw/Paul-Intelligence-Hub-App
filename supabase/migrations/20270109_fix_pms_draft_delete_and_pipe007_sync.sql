-- ==============================================================================
-- Migration: 20270109_fix_pms_draft_delete_and_pipe007_sync.sql
-- Purpose:
--   1. Allow PostgreSQL's ON DELETE SET NULL referential integrity action on
--      pms_audit_events.pricing_version_id when a DRAFT row in
--      pms_pricing_versions is deleted, while keeping ALL DELETEs and ALL
--      content/manual UPDATEs on pms_audit_events strictly forbidden.
--   2. Idempotently backfill PIPE-007 (Competitive Intelligence & Battlecard)
--      into all existing editable (DRAFT / VALIDATED) PMS pricing versions
--      (shifting T-VE-000 display_order 29 -> 30), leaving locked/published
--      versions strictly immutable.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Airtight append-only audit trigger allowing ONLY FK ON DELETE SET NULL
--    on pricing_version_id after parent draft deletion.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pms_enforce_append_only_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.pricing_version_id IS NOT NULL
     AND NEW.pricing_version_id IS NULL
     AND NEW.id IS NOT DISTINCT FROM OLD.id
     AND NEW.actor_user_id IS NOT DISTINCT FROM OLD.actor_user_id
     AND NEW.actor_role IS NOT DISTINCT FROM OLD.actor_role
     AND NEW.action_type IS NOT DISTINCT FROM OLD.action_type
     AND NEW.entity_type IS NOT DISTINCT FROM OLD.entity_type
     AND NEW.entity_id IS NOT DISTINCT FROM OLD.entity_id
     AND NEW.result IS NOT DISTINCT FROM OLD.result
     AND NEW.reason IS NOT DISTINCT FROM OLD.reason
     AND NEW.old_values IS NOT DISTINCT FROM OLD.old_values
     AND NEW.new_values IS NOT DISTINCT FROM OLD.new_values
     AND NEW.metadata IS NOT DISTINCT FROM OLD.metadata
     AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
     AND NOT EXISTS (
       SELECT 1
       FROM public.pms_pricing_versions pv
       WHERE pv.id = OLD.pricing_version_id
     ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Forbidden: pms_audit_events records are append-only and cannot be modified or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_pms_audit_append_only ON public.pms_audit_events;
CREATE TRIGGER trg_pms_audit_append_only
  BEFORE UPDATE OR DELETE ON public.pms_audit_events
  FOR EACH ROW
  EXECUTE FUNCTION public.pms_enforce_append_only_audit();

-- ------------------------------------------------------------------------------
-- 2. Idempotent PIPE-007 backfill for editable (DRAFT / VALIDATED) PMS versions
--    Locked/published versions (APPROVED, SCHEDULED, PUBLISHED, SUPERSEDED,
--    WITHDRAWN, ARCHIVED) are never modified.
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_ver RECORD;
  v_cat_id UUID;
  v_feat RECORD;
BEGIN
  IF to_regclass('public.pms_plan_feature_presentations') IS NOT NULL
     AND to_regclass('public.pms_feature_categories') IS NOT NULL
     AND to_regclass('public.pms_pricing_versions') IS NOT NULL
     AND to_regclass('public.feature_catalog') IS NOT NULL THEN

    SELECT id, feature_name, description, display_order
    INTO v_feat
    FROM public.feature_catalog
    WHERE id = 'PIPE-007'
    LIMIT 1;

    IF v_feat.id IS NOT NULL THEN
      -- Shift T-VE-000 display_order 29 -> 30 only on editable drafts
      UPDATE public.pms_plan_feature_presentations
      SET display_order = 30, updated_at = NOW()
      WHERE feature_id = 'T-VE-000'
        AND display_order = 29
        AND pricing_version_id IN (
          SELECT id FROM public.pms_pricing_versions WHERE status IN ('DRAFT', 'VALIDATED')
        );

      FOR v_ver IN
        SELECT id
        FROM public.pms_pricing_versions
        WHERE status IN ('DRAFT', 'VALIDATED')
      LOOP
        -- Prefer PIPE_INT; fall back to the version's first category if renamed/removed
        SELECT id INTO v_cat_id
        FROM public.pms_feature_categories
        WHERE pricing_version_id = v_ver.id
          AND category_code = 'PIPE_INT'
        LIMIT 1;

        IF v_cat_id IS NULL THEN
          SELECT id INTO v_cat_id
          FROM public.pms_feature_categories
          WHERE pricing_version_id = v_ver.id
          ORDER BY display_order ASC
          LIMIT 1;
        END IF;

        IF v_cat_id IS NOT NULL THEN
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
          VALUES (
            v_ver.id,
            v_feat.id,
            v_cat_id,
            v_feat.feature_name,
            v_feat.description,
            v_feat.description,
            COALESCE(v_feat.display_order, 29),
            true,
            true,
            true,
            NOW()
          )
          ON CONFLICT (pricing_version_id, feature_id) DO NOTHING;
        END IF;
      END LOOP;
    END IF;
  END IF;
END $$;
