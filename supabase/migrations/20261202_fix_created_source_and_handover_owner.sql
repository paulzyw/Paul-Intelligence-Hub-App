-- ==============================================================================
-- Migration: 20261202_fix_created_source_and_handover_owner.sql
-- Module: RevOS Pipeline Assessment Engine - Created vs Inherited Source Repair
-- Purpose:
--   1. Idempotently repairs direct-created opportunities whose `source` column
--      defaulted to 'Inherited' (or NULL/empty) in:
--        - public.pipeline_opportunities
--        - public.pipeline_opportunity_handover_details
--        - public.pipeline_form_records
--   2. Idempotently backfills missing `created_by` ownership on
--      `pipeline_opportunity_handover_details` and `pipeline_form_records` from
--      their parent `pipeline_opportunities.created_by`.
--   3. Preserves strict per-user RLS isolation (no anon access on private
--      RevOS tables; explicit authenticated & service_role grants).
-- ==============================================================================

-- 1. Repair source = 'Created' on pipeline_opportunities where direct-creation provenance exists
UPDATE public.pipeline_opportunities
SET source = 'Created'
WHERE LOWER(COALESCE(source, '')) <> 'created'
  AND (
    source_system = 'RevOS_Pipeline_Direct_Creation'
    OR COALESCE(metadata->>'creation_origin', '') = 'RevOS_Pipeline_Direct_Creation'
    OR LOWER(COALESCE(metadata->>'source', '')) = 'created'
    OR (
      pipeline_id LIKE 'PIPE_DIRECT_%'
      AND opportunity_id IS NULL
      AND lead_id IS NULL
    )
  );

-- 2. Repair source = 'Created' on pipeline_opportunity_handover_details
UPDATE public.pipeline_opportunity_handover_details AS hd
SET source = 'Created'
WHERE LOWER(COALESCE(hd.source, '')) <> 'created'
  AND (
    hd.source_module = 'RevOS_Pipeline_Direct_Creation'
    OR hd.handover_lifecycle_state = 'CREATED'
    OR hd.framework_version = 'DIRECT_CREATION_v1.0'
    OR LOWER(COALESCE(hd.padif_package->>'source', '')) = 'created'
    OR EXISTS (
      SELECT 1
      FROM public.pipeline_opportunities AS po
      WHERE po.pipeline_id = hd.pipeline_id
        AND (
          LOWER(COALESCE(po.source, '')) = 'created'
          OR po.source_system = 'RevOS_Pipeline_Direct_Creation'
        )
    )
  );

-- 3. Repair source = 'Created' on pipeline_form_records
UPDATE public.pipeline_form_records AS pf
SET source = 'Created'
WHERE LOWER(COALESCE(pf.source, '')) <> 'created'
  AND EXISTS (
    SELECT 1
    FROM public.pipeline_opportunities AS po
    WHERE po.pipeline_id = pf.pipeline_id
      AND (
        LOWER(COALESCE(po.source, '')) = 'created'
        OR po.source_system = 'RevOS_Pipeline_Direct_Creation'
      )
  );

-- 4. Backfill missing created_by ownership from parent pipeline_opportunities
UPDATE public.pipeline_opportunity_handover_details AS hd
SET created_by = po.created_by
FROM public.pipeline_opportunities AS po
WHERE hd.pipeline_id = po.pipeline_id
  AND hd.created_by IS NULL
  AND po.created_by IS NOT NULL;

UPDATE public.pipeline_form_records AS pf
SET created_by = po.created_by
FROM public.pipeline_opportunities AS po
WHERE pf.pipeline_id = po.pipeline_id
  AND pf.created_by IS NULL
  AND po.created_by IS NOT NULL;

-- 5. Enforce strict per-user RLS grants (no anon access on private RevOS tables)
REVOKE ALL ON TABLE public.pipeline_opportunities FROM anon;
REVOKE ALL ON TABLE public.pipeline_opportunity_handover_details FROM anon;
REVOKE ALL ON TABLE public.pipeline_form_records FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pipeline_opportunities TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pipeline_opportunity_handover_details TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pipeline_form_records TO authenticated, service_role;

ALTER TABLE public.pipeline_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_opportunity_handover_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_form_records ENABLE ROW LEVEL SECURITY;
