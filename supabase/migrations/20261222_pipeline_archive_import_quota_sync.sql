-- ==============================================================================
-- Migration: 20261222_pipeline_archive_import_quota_sync.sql
-- Module: RevOS Pipeline Assessment Engine - Archive Import/Export Quota Sync
-- Purpose:
--   1. Updates `public.compute_revos_pipeline_active_deals_count` (idempotent
--      CREATE OR REPLACE) so standalone imported archive opportunities
--      (`source_system = 'RevOS_Pipeline_Archive_Import'`, both 'Inherited'
--      and 'Created' categories) count accurately toward
--      `pipeline_opportunities_quantity_used` when ACTIVE, while CLOSED deals
--      (`CLOSED_WON`, `CLOSED_LOST`, `Closed Won`, `Closed Lost`) always count
--      as 0 active slots.
--   2. Preserves all existing table schemas, RLS policies, and permissions.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.compute_revos_pipeline_active_deals_count(
  p_org_id UUID DEFAULT NULL,
  p_user_id UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER := 0;
BEGIN
  IF p_org_id IS NULL AND p_user_id IS NULL THEN
    RETURN 0;
  END IF;

  IF to_regclass('public.pipeline_opportunities') IS NULL
     AND to_regclass('public.opportunities') IS NULL
     AND to_regclass('public.mql_leads') IS NULL THEN
    RETURN 0;
  END IF;

  WITH
  scoped_leads AS (
    SELECT l.id::text AS lead_id, l.status
    FROM public.mql_leads l
    WHERE (p_org_id IS NOT NULL AND l.org_id = p_org_id)
       OR (p_org_id IS NULL AND l.created_by = p_user_id)
  ),
  opp_col_leads AS (
    SELECT sl.lead_id
    FROM scoped_leads sl
    WHERE sl.status = 'Opportunity'
       OR EXISTS (
         SELECT 1
         FROM public.sql_opportunity_promotions sop
         WHERE sop.lead_id::text = sl.lead_id
       )
  ),
  clean_pipes AS (
    SELECT
      po.pipeline_id,
      po.opportunity_id::text AS opportunity_id,
      po.lead_id::text AS lead_id,
      po.source,
      po.source_system,
      po.metadata,
      po.pipeline_stage,
      po.lifecycle_status,
      po.created_at,
      EXISTS (
        SELECT 1 FROM public.pipeline_assessments pa
        WHERE pa.pipeline_id = po.pipeline_id
      ) AS has_assessment,
      (
        COALESCE(po.source_system, '') = 'RevOS_Pipeline_Archive_Import'
        OR COALESCE((po.metadata->>'imported_archive')::boolean, false) = true
      ) AS is_imported_archive,
      (
        LOWER(COALESCE(po.source, '')) = 'created'
        OR COALESCE(po.source_system, '') = 'RevOS_Pipeline_Direct_Creation'
        OR COALESCE(po.metadata->>'creation_origin', '') = 'RevOS_Pipeline_Direct_Creation'
        OR (
          po.pipeline_id LIKE 'PIPE_DIRECT_%'
          AND NULLIF(TRIM(COALESCE(po.opportunity_id, '')), '') IS NULL
          AND NULLIF(TRIM(COALESCE(po.lead_id, '')), '') IS NULL
        )
      ) AS is_created_source
    FROM public.pipeline_opportunities po
    WHERE (
      (p_org_id IS NOT NULL AND po.org_id = p_org_id)
      OR (p_org_id IS NULL AND po.created_by = p_user_id)
    )
    AND (
      COALESCE(po.source_system, '') = 'RevOS_Pipeline_Archive_Import'
      OR COALESCE((po.metadata->>'imported_archive')::boolean, false) = true
      OR LOWER(COALESCE(po.source, '')) = 'created'
      OR COALESCE(po.source_system, '') = 'RevOS_Pipeline_Direct_Creation'
      OR COALESCE(po.metadata->>'creation_origin', '') = 'RevOS_Pipeline_Direct_Creation'
      OR NOT (
        COALESCE(po.opportunity_id, '') LIKE 'PIPE_DIRECT_%'
        OR COALESCE(po.lead_id, '') LIKE 'PIPE_DIRECT_%'
        OR po.pipeline_id LIKE 'PIPE_PIPEDIRE_%'
        OR (
          (COALESCE(po.opportunity_id, '') LIKE 'PIPE_%' OR COALESCE(po.lead_id, '') LIKE 'PIPE_%')
          AND TRIM(COALESCE(po.customer_name, '')) = 'Enterprise Customer'
          AND TRIM(COALESCE(po.opportunity_name, '')) = 'Enterprise Customer Opportunity'
          AND COALESCE(po.source_system, '') = 'RevOS_Opportunity_Qualification'
        )
      )
    )
  ),
  scoped_opps AS (
    SELECT
      o.id::text AS opp_id,
      COALESCE(
        NULLIF(TRIM(o.mql_reference_id::text), ''),
        (
          SELECT sop.lead_id::text
          FROM public.sql_opportunity_promotions sop
          WHERE sop.opportunity_id::text = o.id::text
          LIMIT 1
        )
      ) AS resolved_lead_id
    FROM public.opportunities o
    WHERE (p_org_id IS NOT NULL AND o.org_id = p_org_id)
       OR (p_org_id IS NULL AND o.created_by = p_user_id)
  ),
  opps_with_pipe AS (
    SELECT
      so.opp_id,
      so.resolved_lead_id,
      (so.resolved_lead_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM opp_col_leads ocl WHERE ocl.lead_id = so.resolved_lead_id
      )) AS is_in_opp_col,
      lp.pipeline_id AS linked_pipe_id,
      lp.pipeline_stage AS linked_stage,
      lp.lifecycle_status AS linked_lifecycle
    FROM scoped_opps so
    LEFT JOIN LATERAL (
      SELECT cp.pipeline_id, cp.pipeline_stage, cp.lifecycle_status
      FROM clean_pipes cp
      WHERE cp.opportunity_id = so.opp_id
         OR (so.resolved_lead_id IS NOT NULL AND cp.lead_id = so.resolved_lead_id)
      ORDER BY
        CASE WHEN cp.opportunity_id = so.opp_id THEN 0 ELSE 1 END,
        cp.has_assessment DESC,
        cp.created_at DESC
      LIMIT 1
    ) lp ON true
  ),
  included_opps AS (
    SELECT
      owp.opp_id,
      owp.resolved_lead_id,
      owp.linked_pipe_id,
      (
        COALESCE(owp.linked_lifecycle, '') IN ('CLOSED_WON', 'CLOSED_LOST')
        OR COALESCE(owp.linked_stage, '') IN ('Closed Won', 'Closed Lost')
      ) AS is_closed
    FROM opps_with_pipe owp
    WHERE (owp.is_in_opp_col OR owp.linked_pipe_id IS NOT NULL)
      AND NOT (
        COALESCE(owp.linked_lifecycle, '') NOT IN ('CLOSED_WON', 'CLOSED_LOST')
        AND COALESCE(owp.linked_stage, '') NOT IN (
          'Closed Won', 'Closed Lost', 'Proposal', 'Proposal & Negotiation', 'Evaluation', 'Negotiation', 'Commit'
        )
        AND NOT owp.is_in_opp_col
      )
  ),
  leads_fallback AS (
    SELECT
      ocl.lead_id,
      lp.pipeline_id AS linked_pipe_id,
      (
        COALESCE(lp.lifecycle_status, '') IN ('CLOSED_WON', 'CLOSED_LOST')
        OR COALESCE(lp.pipeline_stage, '') IN ('Closed Won', 'Closed Lost')
      ) AS is_closed
    FROM opp_col_leads ocl
    LEFT JOIN LATERAL (
      SELECT sop.opportunity_id::text AS promo_opp_id
      FROM public.sql_opportunity_promotions sop
      WHERE sop.lead_id::text = ocl.lead_id
      LIMIT 1
    ) promo ON true
    LEFT JOIN LATERAL (
      SELECT cp.pipeline_id, cp.pipeline_stage, cp.lifecycle_status
      FROM clean_pipes cp
      WHERE cp.opportunity_id = ocl.lead_id
         OR cp.lead_id = ocl.lead_id
         OR (promo.promo_opp_id IS NOT NULL AND cp.opportunity_id = promo.promo_opp_id)
      ORDER BY cp.has_assessment DESC, cp.created_at DESC
      LIMIT 1
    ) lp ON true
    WHERE NOT EXISTS (
      SELECT 1 FROM included_opps io
      WHERE io.resolved_lead_id = ocl.lead_id
         OR io.opp_id = ocl.lead_id
         OR (promo.promo_opp_id IS NOT NULL AND io.opp_id = promo.promo_opp_id)
    )
  ),
  direct_or_unmatched_pipes AS (
    SELECT
      cp.pipeline_id,
      (
        COALESCE(cp.lifecycle_status, '') IN ('CLOSED_WON', 'CLOSED_LOST')
        OR COALESCE(cp.pipeline_stage, '') IN ('Closed Won', 'Closed Lost')
      ) AS is_closed
    FROM clean_pipes cp
    WHERE NOT EXISTS (
      SELECT 1 FROM included_opps io
      WHERE io.linked_pipe_id = cp.pipeline_id
         OR (cp.opportunity_id IS NOT NULL AND io.opp_id = cp.opportunity_id)
         OR (cp.lead_id IS NOT NULL AND io.resolved_lead_id = cp.lead_id)
    )
    AND NOT EXISTS (
      SELECT 1 FROM leads_fallback lf
      WHERE lf.linked_pipe_id = cp.pipeline_id
         OR (cp.lead_id IS NOT NULL AND lf.lead_id = cp.lead_id)
         OR (cp.opportunity_id IS NOT NULL AND lf.lead_id = cp.opportunity_id)
    )
    AND (
      cp.is_imported_archive
      OR (
        cp.is_created_source
        AND (
          cp.has_assessment
          OR NOT EXISTS (
            SELECT 1 FROM public.pipeline_opportunity_handover_details ph
            WHERE ph.pipeline_id = cp.pipeline_id
          )
          OR EXISTS (
            SELECT 1 FROM public.pipeline_opportunity_handover_details ph
            WHERE ph.pipeline_id = cp.pipeline_id
              AND (
                ph.summary_status = 'READY'
                OR ph.initial_opportunity_context_summary ? 'summary_sections'
                OR (ph.padif_package->'initial_opportunity_context_summary') ? 'summary_sections'
                OR COALESCE(ph.summary_status, '') NOT IN ('NOT_GENERATED', 'GENERATING', 'FAILED')
              )
          )
        )
      )
      OR (
        NOT cp.is_created_source
        AND (
          COALESCE(cp.lifecycle_status, '') IN ('CLOSED_WON', 'CLOSED_LOST')
          OR COALESCE(cp.pipeline_stage, '') IN (
            'Closed Won', 'Closed Lost', 'Proposal', 'Proposal & Negotiation', 'Evaluation', 'Negotiation', 'Commit'
          )
          OR EXISTS (
            SELECT 1 FROM opp_col_leads ocl
            WHERE ocl.lead_id = COALESCE(
              NULLIF(TRIM(cp.lead_id), ''),
              (
                SELECT sop.lead_id::text
                FROM public.sql_opportunity_promotions sop
                WHERE sop.opportunity_id::text = cp.opportunity_id
                LIMIT 1
              )
            )
          )
        )
      )
    )
  )
  SELECT
    (SELECT COUNT(*) FROM included_opps WHERE NOT is_closed)
    + (SELECT COUNT(*) FROM leads_fallback WHERE NOT is_closed)
    + (SELECT COUNT(*) FROM direct_or_unmatched_pipes WHERE NOT is_closed)
  INTO v_count;

  RETURN COALESCE(v_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.compute_revos_pipeline_active_deals_count(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.compute_revos_pipeline_active_deals_count(UUID, UUID) TO service_role;
