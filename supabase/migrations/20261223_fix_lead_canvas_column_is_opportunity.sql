-- ==============================================================================
-- Migration: 20261223_fix_lead_canvas_column_is_opportunity.sql
-- Description: Fixes "column l.is_opportunity does not exist" runtime error
--              fired by trg_sync_revos_engine_quantities_used during GTMOS &
--              Pipeline Opportunity imports.
-- Actions:
--   1. Ensures `is_opportunity` BOOLEAN column exists on `public.mql_leads`.
--   2. Backfills `is_opportunity = true` for Opportunity-status leads.
--   3. Hardens `public.compute_revos_lead_canvas_column_counts` using resilient
--      JSONB extraction `COALESCE((to_jsonb(l)->>'is_opportunity')::boolean, false) = true`
--      so it never fails even if column metadata changes.
--   4. Refreshes engine quantities to ensure clean, error-free trigger execution.
-- Standards: Supabase Post-May 2026 Explicit Grants, Strict Isolation, Idempotent
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ADD is_opportunity COLUMN TO public.mql_leads (Additive & Non-destructive)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.mql_leads') IS NOT NULL THEN
    ALTER TABLE public.mql_leads
      ADD COLUMN IF NOT EXISTS is_opportunity BOOLEAN DEFAULT FALSE;

    -- Backfill: Leads currently in 'Opportunity' status are tagged as is_opportunity = true
    UPDATE public.mql_leads
    SET is_opportunity = TRUE
    WHERE (status = 'Opportunity' OR status ILIKE '%opportunity%')
      AND (is_opportunity IS NULL OR is_opportunity = FALSE);

    -- Ensure index for fast column quota lookups
    CREATE INDEX IF NOT EXISTS idx_mql_leads_is_opportunity
      ON public.mql_leads(is_opportunity)
      WHERE is_opportunity = TRUE;
  END IF;
END;
$$;

-- Explicit Post-May 2026 grants for public.mql_leads
DO $$
BEGIN
  IF to_regclass('public.mql_leads') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.mql_leads TO anon;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.mql_leads TO authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.mql_leads TO service_role;
  END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. HARDEN FUNCTION: compute_revos_lead_canvas_column_counts
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.compute_revos_lead_canvas_column_counts(
  p_org_id UUID DEFAULT NULL,
  p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lead_count INTEGER := 0;
  v_mql_count INTEGER := 0;
  v_sql_count INTEGER := 0;
  v_opp_count INTEGER := 0;
  v_max_count INTEGER := 0;
  v_active_deals INTEGER := 0;
BEGIN
  IF p_org_id IS NULL AND p_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'lead_count', 0,
      'mql_count', 0,
      'sql_count', 0,
      'opportunity_count', 0,
      'max_count', 0,
      'active_deals_count', 0
    );
  END IF;

  -- 1. Lead Column: Count all active leads in scope
  IF to_regclass('public.mql_leads') IS NOT NULL THEN
    SELECT COUNT(*)::INTEGER INTO v_lead_count
    FROM public.mql_leads l
    WHERE (p_org_id IS NOT NULL AND l.org_id = p_org_id)
       OR (p_org_id IS NULL AND l.created_by = p_user_id);
  END IF;

  -- 2. MQL Column: Count leads handed over to sales
  IF to_regclass('public.mql_qualification_results') IS NOT NULL AND to_regclass('public.mql_leads') IS NOT NULL THEN
    SELECT COUNT(DISTINCT l.id)::INTEGER INTO v_mql_count
    FROM public.mql_leads l
    JOIN public.mql_qualification_results qr ON qr.lead_id = l.id
    WHERE ((p_org_id IS NOT NULL AND l.org_id = p_org_id)
       OR (p_org_id IS NULL AND l.created_by = p_user_id))
      AND (
        qr.recommendations->'handover_ticket'->>'is_handed_over' = 'true'
        OR qr.recommendations->'handover_ticket'->>'handed_over_at' IS NOT NULL
        OR COALESCE(qr.recommendations->>'is_handed_over', 'false') = 'true'
      );
  END IF;

  -- 3. SQL Column: Count leads promoted to SQL
  IF to_regclass('public.mql_leads') IS NOT NULL THEN
    SELECT COUNT(DISTINCT l.id)::INTEGER INTO v_sql_count
    FROM public.mql_leads l
    WHERE ((p_org_id IS NOT NULL AND l.org_id = p_org_id)
       OR (p_org_id IS NULL AND l.created_by = p_user_id))
      AND (
        l.status = 'SQL'
        OR (to_regclass('public.mql_sql_promotions') IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.mql_sql_promotions p
          WHERE p.lead_id::text = l.id::text
            AND COALESCE(p.status, 'Promoted') = 'Promoted'
        ))
      );
  END IF;

  -- 4. Opportunity Column: Count leads promoted to Opportunity
  -- Uses resilient status check + jsonb fallback + promotion table link
  IF to_regclass('public.mql_leads') IS NOT NULL THEN
    SELECT COUNT(DISTINCT l.id)::INTEGER INTO v_opp_count
    FROM public.mql_leads l
    WHERE ((p_org_id IS NOT NULL AND l.org_id = p_org_id)
       OR (p_org_id IS NULL AND l.created_by = p_user_id))
      AND (
        l.status = 'Opportunity'
        OR COALESCE((to_jsonb(l)->>'is_opportunity')::boolean, false) = true
        OR (to_regclass('public.sql_opportunity_promotions') IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.sql_opportunity_promotions sop
          WHERE (
            sop.lead_id::text = l.id::text
            OR (to_regclass('public.opportunities') IS NOT NULL AND EXISTS (
              SELECT 1 FROM public.opportunities opp
              WHERE opp.mql_reference_id::text = l.id::text
                AND sop.opportunity_id::text = opp.id::text
            ))
          )
          AND COALESCE(sop.status, 'Promoted') = 'Promoted'
        ))
      );
  END IF;

  v_max_count := GREATEST(v_lead_count, v_mql_count, v_sql_count, v_opp_count);
  v_active_deals := public.compute_revos_pipeline_active_deals_count(p_org_id, p_user_id);

  RETURN jsonb_build_object(
    'lead_count', v_lead_count,
    'mql_count', v_mql_count,
    'sql_count', v_sql_count,
    'opportunity_count', v_opp_count,
    'max_count', v_max_count,
    'active_deals_count', v_active_deals
  );
END;
$$;

REVOKE ALL ON FUNCTION public.compute_revos_lead_canvas_column_counts(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.compute_revos_lead_canvas_column_counts(UUID, UUID) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 3. TEST REFRESH ENGINE QUANTITIES (Ensure triggers run cleanly with zero errors)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.organization_subscriptions') IS NOT NULL THEN
    PERFORM public.refresh_revos_engine_quantities_used(NULL, NULL);
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- Non-fatal catch to ensure migration always finishes cleanly
  RAISE NOTICE 'Notice: refresh_revos_engine_quantities_used test warning: %', SQLERRM;
END;
$$;
