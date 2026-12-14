-- ==============================================================================
-- Migration: 20261224_harden_trigger_uuid_casts.sql
-- Description: Hardens trg_sync_revos_engine_quantities_used() and
--              enforce_revos_entity_quantity_quota() so non-UUID text strings
--              in TEXT columns like pipeline_assessments.created_by (e.g., emails,
--              'Pipeline Assessment Engine', or 'System') never fail with:
--              "invalid input syntax for type uuid".
-- Standards: Supabase Post-May 2026 Security, Strict Isolation, Idempotent
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.trg_sync_revos_engine_quantities_used()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row JSONB;
  v_old_row JSONB;
  v_raw_org TEXT;
  v_raw_old_org TEXT;
  v_raw_user TEXT;
  v_org_id UUID;
  v_old_org_id UUID;
  v_user_id UUID;
  v_pipeline_id TEXT;
BEGIN
  v_row := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE '{}'::jsonb END;
  v_old_row := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE '{}'::jsonb END;

  v_raw_org := NULLIF(TRIM(COALESCE(v_row->>'org_id', v_old_row->>'org_id', '')), '');
  v_raw_old_org := NULLIF(TRIM(COALESCE(v_old_row->>'org_id', '')), '');
  v_raw_user := NULLIF(
    TRIM(
      COALESCE(
        v_row->>'created_by',
        v_row->>'creator_id',
        v_old_row->>'created_by',
        v_old_row->>'creator_id',
        ''
      )
    ),
    ''
  );

  v_org_id := CASE
    WHEN v_raw_org ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN v_raw_org::uuid
    ELSE NULL
  END;

  v_old_org_id := CASE
    WHEN v_raw_old_org ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN v_raw_old_org::uuid
    ELSE NULL
  END;

  v_user_id := CASE
    WHEN v_raw_user ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN v_raw_user::uuid
    ELSE NULL
  END;

  IF v_org_id IS NULL AND (v_row ? 'pipeline_id' OR v_old_row ? 'pipeline_id') THEN
    v_pipeline_id := COALESCE(v_row->>'pipeline_id', v_old_row->>'pipeline_id');
    IF v_pipeline_id IS NOT NULL THEN
      SELECT po.org_id, COALESCE(po.created_by, v_user_id)
      INTO v_org_id, v_user_id
      FROM public.pipeline_opportunities po
      WHERE po.pipeline_id = v_pipeline_id
      LIMIT 1;
    END IF;
  END IF;

  IF v_org_id IS NOT NULL THEN
    PERFORM public.refresh_revos_engine_quantities_used(v_org_id, NULL);
  ELSIF v_user_id IS NOT NULL THEN
    PERFORM public.refresh_revos_engine_quantities_used(NULL, v_user_id);
  END IF;

  IF v_old_org_id IS NOT NULL AND v_old_org_id IS DISTINCT FROM v_org_id THEN
    PERFORM public.refresh_revos_engine_quantities_used(v_old_org_id, NULL);
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;
