-- ==============================================================================
-- Migration: 20261203_cleanup_synthetic_shadow_pipeline_rows.sql
-- Module: RevOS Pipeline Assessment Engine - Synthetic Shadow Row Cleanup
-- Purpose:
--   1. Idempotently removes corrupted synthetic 'Enterprise Customer' /
--      'Enterprise Customer Opportunity' Inherited shadow rows created when a
--      `PIPE_*` / `PIPE_DIRECT_*` ID fell through `getOrCreatePipelineOpportunity`
--      Step 4. Because `opportunity_id` and `lead_id` on those shadow rows store
--      the real Created opportunity's `pipeline_id`, newer shadow rows could
--      hijack `.or(pipeline_id.eq...,opportunity_id.eq...,lead_id.eq...)` lookups.
--   2. Safety invariants:
--      - NEVER touches any row with direct-creation provenance (`source = 'Created'`,
--        `RevOS_Pipeline_Direct_Creation`, or `creation_origin = 'RevOS_Pipeline_Direct_Creation'`).
--      - NEVER deletes any row that has real rows in `public.pipeline_assessments`
--        or `public.pipeline_evidence`.
--      - Child tables (`pipeline_inheritance`, `pipeline_opportunity_handover_details`,
--        `pipeline_form_records`) cascade cleanly via `ON DELETE CASCADE` on `pipeline_id`.
--   3. Preserves strict per-user RLS isolation (no anon access on private RevOS tables).
-- ==============================================================================

DELETE FROM public.pipeline_opportunities AS po
WHERE LOWER(COALESCE(po.source, '')) <> 'created'
  AND COALESCE(po.source_system, '') <> 'RevOS_Pipeline_Direct_Creation'
  AND COALESCE(po.metadata->>'creation_origin', '') <> 'RevOS_Pipeline_Direct_Creation'
  AND (
    COALESCE(po.opportunity_id, '') LIKE 'PIPE_DIRECT_%'
    OR COALESCE(po.lead_id, '') LIKE 'PIPE_DIRECT_%'
    OR (
      po.pipeline_id LIKE 'PIPE_PIPEDIRE_%'
      AND TRIM(COALESCE(po.customer_name, '')) = 'Enterprise Customer'
      AND TRIM(COALESCE(po.opportunity_name, '')) = 'Enterprise Customer Opportunity'
    )
    OR (
      (
        COALESCE(po.opportunity_id, '') LIKE 'PIPE_%'
        OR COALESCE(po.lead_id, '') LIKE 'PIPE_%'
      )
      AND TRIM(COALESCE(po.customer_name, '')) = 'Enterprise Customer'
      AND TRIM(COALESCE(po.opportunity_name, '')) = 'Enterprise Customer Opportunity'
      AND po.source_system = 'RevOS_Opportunity_Qualification'
    )
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.pipeline_assessments AS pa
    WHERE pa.pipeline_id = po.pipeline_id
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.pipeline_evidence AS pe
    WHERE pe.pipeline_id = po.pipeline_id
  );

-- Enforce strict per-user RLS grants (no anon access on private RevOS tables)
REVOKE ALL ON TABLE public.pipeline_opportunities FROM anon;
REVOKE ALL ON TABLE public.pipeline_inheritance FROM anon;
REVOKE ALL ON TABLE public.pipeline_opportunity_handover_details FROM anon;
REVOKE ALL ON TABLE public.pipeline_form_records FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pipeline_opportunities TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pipeline_inheritance TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pipeline_opportunity_handover_details TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pipeline_form_records TO authenticated, service_role;

ALTER TABLE public.pipeline_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_inheritance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_opportunity_handover_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_form_records ENABLE ROW LEVEL SECURITY;
