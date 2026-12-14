-- ==============================================================================
-- Migration: 20261221_lead_canvas_column_quotas.sql
-- Description: Enforces Entitlement-Level Quotas on Each Lead Canvas Column
--              (Lead, MQL, SQL, Opportunity) + Dual Gate on Pipeline Active Deals
--              Monitored metric: MAX(Lead, MQL, SQL, Opportunity)
-- Standards: Supabase Post-May 2026 Security, Strict User Isolation, Zero Bypass
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 0. PREREQUISITE: Ensure mql_leads has is_opportunity column
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.mql_leads') IS NOT NULL THEN
    ALTER TABLE public.mql_leads ADD COLUMN IF NOT EXISTS is_opportunity BOOLEAN DEFAULT FALSE;
    UPDATE public.mql_leads
    SET is_opportunity = TRUE
    WHERE (status = 'Opportunity' OR status ILIKE '%opportunity%')
      AND (is_opportunity IS NULL OR is_opportunity = FALSE);
  END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 1. FUNCTION: compute_revos_lead_canvas_column_counts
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
-- 2. UPGRADE: refresh_revos_engine_quantities_used with Peak Lead Column Metric
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.refresh_revos_engine_quantities_used(
  p_org_id UUID DEFAULT NULL,
  p_user_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org RECORD;
  v_prof RECORD;
  v_gtmos INTEGER := 0;
  v_col_counts JSONB;
  v_leads_peak INTEGER := 0;
  v_pipe INTEGER := 0;
  v_prev_sync TEXT := current_setting('revos.internal_sync', true);
BEGIN
  PERFORM set_config('revos.internal_sync', 'on', true);

  IF p_org_id IS NOT NULL THEN
    SELECT COUNT(*)::INTEGER INTO v_gtmos
    FROM public.revos_gtmos_strategies s
    WHERE s.org_id = p_org_id;

    v_col_counts := public.compute_revos_lead_canvas_column_counts(p_org_id, NULL);
    v_leads_peak := COALESCE((v_col_counts->>'max_count')::INTEGER, 0);
    v_pipe := COALESCE((v_col_counts->>'active_deals_count')::INTEGER, 0);

    UPDATE public.organization_subscriptions
    SET
      gtmos_campaigns_quantity_used = COALESCE(v_gtmos, 0),
      leads_quantity_used = COALESCE(v_leads_peak, 0),
      pipeline_opportunities_quantity_used = COALESCE(v_pipe, 0),
      ve_business_case_quantity_used = NULL,
      updated_at = NOW()
    WHERE organization_id = p_org_id;

    UPDATE public.revos_profiles
    SET
      gtmos_campaigns_quantity_used = COALESCE(v_gtmos, 0),
      leads_quantity_used = COALESCE(v_leads_peak, 0),
      pipeline_opportunities_quantity_used = COALESCE(v_pipe, 0),
      ve_business_case_quantity_used = NULL,
      updated_at = NOW()
    WHERE org_id = p_org_id;

  ELSIF p_user_id IS NOT NULL THEN
    FOR v_prof IN
      SELECT rp.id, rp.org_id
      FROM public.revos_profiles rp
      WHERE rp.id = p_user_id
    LOOP
      IF v_prof.org_id IS NOT NULL THEN
        PERFORM public.refresh_revos_engine_quantities_used(v_prof.org_id, NULL);
      ELSE
        SELECT COUNT(*)::INTEGER INTO v_gtmos
        FROM public.revos_gtmos_strategies s
        WHERE s.creator_id = v_prof.id;

        v_col_counts := public.compute_revos_lead_canvas_column_counts(NULL, v_prof.id);
        v_leads_peak := COALESCE((v_col_counts->>'max_count')::INTEGER, 0);
        v_pipe := COALESCE((v_col_counts->>'active_deals_count')::INTEGER, 0);

        UPDATE public.revos_profiles
        SET
          gtmos_campaigns_quantity_used = COALESCE(v_gtmos, 0),
          leads_quantity_used = COALESCE(v_leads_peak, 0),
          pipeline_opportunities_quantity_used = COALESCE(v_pipe, 0),
          ve_business_case_quantity_used = NULL,
          updated_at = NOW()
        WHERE id = v_prof.id;
      END IF;
    END LOOP;
  ELSE
    FOR v_org IN
      SELECT os.organization_id
      FROM public.organization_subscriptions os
    LOOP
      PERFORM public.refresh_revos_engine_quantities_used(v_org.organization_id, NULL);
    END LOOP;

    FOR v_prof IN
      SELECT rp.id
      FROM public.revos_profiles rp
      WHERE rp.org_id IS NULL
    LOOP
      PERFORM public.refresh_revos_engine_quantities_used(NULL, v_prof.id);
    END LOOP;
  END IF;

  PERFORM set_config('revos.internal_sync', COALESCE(v_prev_sync, ''), true);
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('revos.internal_sync', COALESCE(v_prev_sync, ''), true);
  RAISE;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_revos_engine_quantities_used(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_revos_engine_quantities_used(UUID, UUID) TO service_role;

-- ------------------------------------------------------------------------------
-- 3. UPGRADE: check_revos_quantity_quota supporting 4 Column Gates & Dual Pipeline Gate
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_revos_quantity_quota(
  p_user_id UUID,
  p_resource_key TEXT,
  p_org_id UUID DEFAULT NULL,
  p_delta INTEGER DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_pt_today DATE := (v_now AT TIME ZONE 'America/Los_Angeles')::date;
  v_key TEXT := LOWER(TRIM(COALESCE(p_resource_key, '')));
  v_delta INTEGER := GREATEST(0, COALESCE(p_delta, 1));

  v_revos RECORD;
  v_org RECORD;
  v_sub RECORD;
  v_org_id UUID := p_org_id;
  v_org_type TEXT := 'Personal';
  v_limit INTEGER := 0;
  v_used INTEGER := 0;
  v_label TEXT := 'Records';

  v_lead_limit INTEGER := 5;
  v_pipe_limit INTEGER := 2;
  v_cols JSONB;
  v_lead_count INTEGER := 0;
  v_mql_count INTEGER := 0;
  v_sql_count INTEGER := 0;
  v_opp_count INTEGER := 0;
  v_max_count INTEGER := 0;
  v_pipe_used INTEGER := 0;
BEGIN
  IF p_user_id IS NULL AND p_org_id IS NULL THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'http_status', 401,
      'code', 'UNAUTHORIZED',
      'message', 'Authenticated user or workspace is required.'
    );
  END IF;

  IF p_user_id IS NOT NULL THEN
    SELECT * INTO v_revos
    FROM public.revos_profiles
    WHERE id = p_user_id;

    IF FOUND THEN
      IF v_revos.account_status = 'terminated' THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'ACCOUNT_TERMINATED',
          'message', 'This account has been terminated.'
        );
      END IF;
      IF v_revos.account_status = 'suspended' THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'ACCOUNT_SUSPENDED',
          'message', 'This account is suspended.'
        );
      END IF;
      IF COALESCE(v_revos.is_active, true) = false THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'LICENSE_INACTIVE',
          'message', 'RevOS License Active is disabled for this account.'
        );
      END IF;
      IF v_revos.account_status = 'expired' OR (v_revos.expiration_date IS NOT NULL AND v_pt_today > v_revos.expiration_date) THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'LICENSE_EXPIRED',
          'message', format('Your RevOS account expired on %s.', COALESCE(v_revos.expiration_date::text, 'N/A'))
        );
      END IF;
    END IF;
  END IF;

  IF v_org_id IS NULL AND v_revos.org_id IS NOT NULL THEN
    v_org_id := v_revos.org_id;
  END IF;

  IF v_org_id IS NOT NULL THEN
    SELECT id, org_type, status INTO v_org
    FROM public.organizations
    WHERE id = v_org_id;

    IF FOUND THEN
      v_org_type := COALESCE(v_org.org_type, v_revos.organization_type, 'Personal');
      IF v_org.status <> 'active' THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'ORG_MEMBERSHIP_INACTIVE',
          'message', 'Your workspace is currently suspended, expired, or inactive.'
        );
      END IF;

      SELECT * INTO v_sub
      FROM public.organization_subscriptions
      WHERE organization_id = v_org_id
      LIMIT 1;

      IF FOUND AND (
        v_sub.status IN ('suspended', 'expired', 'canceled')
        OR (v_sub.expires_at IS NOT NULL AND v_pt_today > v_sub.expires_at)
      ) THEN
        RETURN jsonb_build_object(
          'allowed', false,
          'http_status', 403,
          'code', 'SUBSCRIPTION_INACTIVE',
          'message', 'Your workspace subscription is suspended or expired.'
        );
      END IF;
    END IF;
  END IF;

  -- Resolve limits
  IF v_org_type = 'Enterprise' AND v_sub.id IS NOT NULL THEN
    v_lead_limit := GREATEST(0, COALESCE(v_sub.leads_quantity, v_revos.leads_quantity, 5));
    v_pipe_limit := GREATEST(0, COALESCE(v_sub.pipeline_opportunities_quantity, v_revos.pipeline_opportunities_quantity, 2));
  ELSE
    v_lead_limit := GREATEST(0, COALESCE(v_revos.leads_quantity, v_sub.leads_quantity, 5));
    v_pipe_limit := GREATEST(0, COALESCE(v_revos.pipeline_opportunities_quantity, v_sub.pipeline_opportunities_quantity, 2));
  END IF;

  -- Compute accurate column counts
  v_cols := public.compute_revos_lead_canvas_column_counts(v_org_id, p_user_id);
  v_lead_count := COALESCE((v_cols->>'lead_count')::INTEGER, 0);
  v_mql_count := COALESCE((v_cols->>'mql_count')::INTEGER, 0);
  v_sql_count := COALESCE((v_cols->>'sql_count')::INTEGER, 0);
  v_opp_count := COALESCE((v_cols->>'opportunity_count')::INTEGER, 0);
  v_max_count := COALESCE((v_cols->>'max_count')::INTEGER, 0);
  v_pipe_used := COALESCE((v_cols->>'active_deals_count')::INTEGER, 0);

  -- 1. GTMOS Campaigns
  IF v_key IN ('gtmos', 'gtmos_campaign', 'gtmos_campaigns', 'gtmos_campaigns_quantity') THEN
    v_label := 'GTMOS Campaigns';
    IF v_org_type = 'Enterprise' AND v_sub.id IS NOT NULL THEN
      v_limit := GREATEST(0, COALESCE(v_sub.gtmos_campaigns_quantity, v_revos.gtmos_campaigns_quantity, 1));
    ELSE
      v_limit := GREATEST(0, COALESCE(v_revos.gtmos_campaigns_quantity, v_sub.gtmos_campaigns_quantity, 1));
    END IF;

    IF to_regclass('public.revos_gtmos_strategies') IS NOT NULL THEN
      SELECT COUNT(*)::INTEGER INTO v_used
      FROM public.revos_gtmos_strategies s
      WHERE (v_org_id IS NOT NULL AND s.org_id = v_org_id)
         OR (v_org_id IS NULL AND p_user_id IS NOT NULL AND s.creator_id = p_user_id);
    END IF;

    IF (COALESCE(v_used, 0) + v_delta) > v_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'QUANTITY_QUOTA_EXCEEDED',
        'resource_key', v_key,
        'used', v_used,
        'limit', v_limit,
        'message', format('GTMOS Campaigns entitlement limit reached (%s / %s used). Upgrade your plan or expand entitlements in RevOS Console.', v_used, v_limit)
      );
    END IF;

    RETURN jsonb_build_object(
      'allowed', true,
      'http_status', 200,
      'resource_key', v_key,
      'used', v_used,
      'limit', v_limit,
      'remaining', GREATEST(0, v_limit - v_used)
    );

  -- 2. Lead Canvas — Lead Column ("Add New Lead")
  ELSIF v_key IN ('lead', 'leads', 'mql_lead', 'leads_quantity', 'lead_column', 'leads_canvas') THEN
    v_limit := v_lead_limit;
    v_used := v_lead_count;
    IF (v_lead_count + v_delta) > v_lead_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'QUANTITY_QUOTA_EXCEEDED',
        'resource_key', 'lead_column',
        'stage', 'lead',
        'used', v_lead_count,
        'limit', v_lead_limit,
        'lead_count', v_lead_count,
        'mql_count', v_mql_count,
        'sql_count', v_sql_count,
        'opportunity_count', v_opp_count,
        'max_count', v_max_count,
        'message', format('Lead intake capacity reached (%s / %s in Lead column). Upgrade your plan or archive/delete inactive leads to create space for new leads.', v_lead_count, v_lead_limit)
      );
    END IF;

  -- 3. Lead Canvas — MQL Column ("Sales Handover")
  ELSIF v_key IN ('mql', 'mql_column', 'mql_handover', 'sales_handover') THEN
    v_limit := v_lead_limit;
    v_used := v_mql_count;
    IF (v_mql_count + v_delta) > v_lead_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'QUANTITY_QUOTA_EXCEEDED',
        'resource_key', 'mql_column',
        'stage', 'mql',
        'used', v_mql_count,
        'limit', v_lead_limit,
        'lead_count', v_lead_count,
        'mql_count', v_mql_count,
        'sql_count', v_sql_count,
        'opportunity_count', v_opp_count,
        'max_count', v_max_count,
        'message', format('MQL Sales Handover quota reached (%s / %s in MQL column). Upgrade your plan or archive existing MQLs to transmit this handover.', v_mql_count, v_lead_limit)
      );
    END IF;

  -- 4. Lead Canvas — SQL Column ("Promote to SQL")
  ELSIF v_key IN ('sql', 'sql_column', 'sql_promotion', 'promote_to_sql') THEN
    v_limit := v_lead_limit;
    v_used := v_sql_count;
    IF (v_sql_count + v_delta) > v_lead_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'QUANTITY_QUOTA_EXCEEDED',
        'resource_key', 'sql_column',
        'stage', 'sql',
        'used', v_sql_count,
        'limit', v_lead_limit,
        'lead_count', v_lead_count,
        'mql_count', v_mql_count,
        'sql_count', v_sql_count,
        'opportunity_count', v_opp_count,
        'max_count', v_max_count,
        'message', format('SQL capacity reached (%s / %s in SQL column). Upgrade your plan or archive converted/stale SQLs to allocate space for promotion.', v_sql_count, v_lead_limit)
      );
    END IF;

  -- 5. Lead Canvas — Opportunity Column & Dual Pipeline Gate ("Promote to Opportunity")
  ELSIF v_key IN ('opp_column', 'opportunity_column', 'promote_to_opportunity', 'sql_opportunity_promotion') THEN
    -- Check 5A: Opportunity column in Lead Canvas
    IF (v_opp_count + v_delta) > v_lead_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'QUANTITY_QUOTA_EXCEEDED',
        'resource_key', 'opportunity_column',
        'stage', 'opportunity',
        'used', v_opp_count,
        'limit', v_lead_limit,
        'lead_count', v_lead_count,
        'mql_count', v_mql_count,
        'sql_count', v_sql_count,
        'opportunity_count', v_opp_count,
        'max_count', v_max_count,
        'active_deals_count', v_pipe_used,
        'pipeline_limit', v_pipe_limit,
        'message', format('Opportunity stage capacity reached (%s / %s in Opportunity column). Upgrade your plan or archive existing opportunities to promote.', v_opp_count, v_lead_limit)
      );
    END IF;

    -- Check 5B: Pipeline active deals portfolio capacity
    IF (v_pipe_used + v_delta) > v_pipe_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'PIPELINE_DEALS_QUOTA_EXCEEDED',
        'resource_key', 'pipeline_opportunities_quantity',
        'stage', 'pipeline',
        'used', v_pipe_used,
        'limit', v_pipe_limit,
        'lead_count', v_lead_count,
        'mql_count', v_mql_count,
        'sql_count', v_sql_count,
        'opportunity_count', v_opp_count,
        'max_count', v_max_count,
        'active_deals_count', v_pipe_used,
        'pipeline_limit', v_pipe_limit,
        'message', format('Pipeline deal portfolio full (%s / %s active deals). Upgrade your plan or mark existing deals as Closed Won/Lost in Pipeline Canvas to release deal capacity.', v_pipe_used, v_pipe_limit)
      );
    END IF;

    v_limit := v_lead_limit;
    v_used := v_opp_count;

  -- 6. Pipeline Opportunities (Direct creation / evaluation in Pipeline Assessment)
  ELSIF v_key IN ('pipeline', 'opportunity', 'pipeline_opportunity', 'pipeline_opportunities', 'pipeline_opportunities_quantity') THEN
    v_limit := v_pipe_limit;
    v_used := v_pipe_used;
    IF (v_pipe_used + v_delta) > v_pipe_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'QUANTITY_QUOTA_EXCEEDED',
        'resource_key', 'pipeline_opportunities_quantity',
        'used', v_pipe_used,
        'limit', v_pipe_limit,
        'message', format('Pipeline deal portfolio reached (%s / %s active deals). Upgrade your plan or close existing deals to create space.', v_pipe_used, v_pipe_limit)
      );
    END IF;

  -- 7. Value Engineering
  ELSIF v_key IN ('ve', 've_case', 've_business_case', 've_business_case_quantity') THEN
    IF v_org_type = 'Enterprise' AND v_sub.id IS NOT NULL THEN
      v_limit := GREATEST(0, COALESCE(v_sub.ve_business_case_quantity, v_revos.ve_business_case_quantity, 1));
    ELSE
      v_limit := GREATEST(0, COALESCE(v_revos.ve_business_case_quantity, v_sub.ve_business_case_quantity, 1));
    END IF;
    v_used := COALESCE(v_sub.ve_business_case_quantity_used, v_revos.ve_business_case_quantity_used, 0);

    IF (COALESCE(v_used, 0) + v_delta) > v_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'http_status', 429,
        'code', 'QUANTITY_QUOTA_EXCEEDED',
        'resource_key', v_key,
        'used', v_used,
        'limit', v_limit,
        'message', format('Value Engineering quota reached (%s / %s cases used). Upgrade your plan in RevOS Console.', v_used, v_limit)
      );
    END IF;
  ELSE
    RETURN jsonb_build_object(
      'allowed', true,
      'http_status', 200,
      'used', 0,
      'limit', NULL
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'http_status', 200,
    'resource_key', v_key,
    'used', v_used,
    'limit', v_limit,
    'remaining', GREATEST(0, v_limit - v_used),
    'lead_count', v_lead_count,
    'mql_count', v_mql_count,
    'sql_count', v_sql_count,
    'opportunity_count', v_opp_count,
    'max_count', v_max_count,
    'active_deals_count', v_pipe_used,
    'pipeline_limit', v_pipe_limit
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_revos_quantity_quota(UUID, TEXT, UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_revos_quantity_quota(UUID, TEXT, UUID, INTEGER) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 4. DATABASE-LEVEL BEFORE INSERT / UPDATE GUARD TRIGGERS
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_revos_entity_quantity_quota()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row JSONB;
  v_org_id UUID;
  v_user_id UUID;
  v_resource_key TEXT;
  v_check JSONB;
  v_lead_already_counted BOOLEAN := false;
BEGIN
  IF current_setting('revos.internal_sync', true) = 'on' THEN
    RETURN NEW;
  END IF;

  v_row := to_jsonb(NEW);
  v_org_id := NULLIF(TRIM(COALESCE(v_row->>'org_id', '')), '')::uuid;
  v_user_id := NULLIF(TRIM(COALESCE(v_row->>'created_by', v_row->>'creator_id', '')), '')::uuid;
  IF v_user_id IS NULL THEN
    v_user_id := auth.uid();
  END IF;

  IF v_user_id IS NULL AND v_org_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- 1. GTMOS Strategies
  IF TG_TABLE_NAME = 'revos_gtmos_strategies' THEN
    v_resource_key := 'gtmos_campaigns_quantity';

  -- 2. Lead Column (mql_leads INSERT) or Opportunity Transition (mql_leads UPDATE)
  ELSIF TG_TABLE_NAME = 'mql_leads' THEN
    IF TG_OP = 'INSERT' THEN
      v_resource_key := 'lead_column';
    ELSIF TG_OP = 'UPDATE' THEN
      IF COALESCE(NEW.status, '') = 'Opportunity' AND COALESCE(OLD.status, '') IS DISTINCT FROM 'Opportunity' THEN
        v_resource_key := 'opportunity_column';
      ELSIF COALESCE(NEW.status, '') = 'SQL' AND COALESCE(OLD.status, '') IS DISTINCT FROM 'SQL' THEN
        v_resource_key := 'sql_column';
      ELSE
        RETURN NEW;
      END IF;
    END IF;

  -- 3. MQL Handover (mql_qualification_results handover update)
  ELSIF TG_TABLE_NAME = 'mql_qualification_results' THEN
    IF (NEW.recommendations->'handover_ticket'->>'is_handed_over' = 'true'
        OR COALESCE(NEW.recommendations->>'is_handed_over', 'false') = 'true')
       AND (OLD IS NULL
            OR NOT (OLD.recommendations->'handover_ticket'->>'is_handed_over' = 'true'
                    OR COALESCE(OLD.recommendations->>'is_handed_over', 'false') = 'true')) THEN
      v_resource_key := 'mql_column';
    ELSE
      RETURN NEW;
    END IF;

  -- 4. SQL Promotion (mql_sql_promotions)
  ELSIF TG_TABLE_NAME = 'mql_sql_promotions' THEN
    IF COALESCE(NEW.status, 'Promoted') = 'Promoted'
       AND (OLD IS NULL OR COALESCE(OLD.status, '') IS DISTINCT FROM 'Promoted') THEN
      v_resource_key := 'sql_column';
    ELSE
      RETURN NEW;
    END IF;

  -- 5. Opportunity Promotion (sql_opportunity_promotions)
  ELSIF TG_TABLE_NAME = 'sql_opportunity_promotions' THEN
    IF COALESCE(NEW.status, 'Promoted') = 'Promoted'
       AND (OLD IS NULL OR COALESCE(OLD.status, '') IS DISTINCT FROM 'Promoted') THEN
      v_resource_key := 'opportunity_column';
    ELSE
      RETURN NEW;
    END IF;

  -- 6. Direct Pipeline Opportunities
  ELSIF TG_TABLE_NAME = 'pipeline_opportunities' THEN
    -- Closed records do not consume active pipeline capacity
    IF COALESCE(NEW.lifecycle_status, '') IN ('CLOSED_WON', 'CLOSED_LOST')
       OR COALESCE(NEW.pipeline_stage, '') IN ('Closed Won', 'Closed Lost') THEN
      RETURN NEW;
    END IF;

    -- If already linked to an existing Opportunity-stage lead or SQL promotion, it was already counted
    IF NULLIF(TRIM(COALESCE(NEW.lead_id, '')), '') IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.mql_leads l
        WHERE l.id::text = NEW.lead_id AND l.status = 'Opportunity'
      ) OR EXISTS (
        SELECT 1 FROM public.sql_opportunity_promotions sop
        WHERE sop.lead_id::text = NEW.lead_id
      ) INTO v_lead_already_counted;
      IF v_lead_already_counted THEN
        RETURN NEW;
      END IF;
    END IF;

    IF NULLIF(TRIM(COALESCE(NEW.opportunity_id, '')), '') IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.sql_opportunity_promotions sop
        WHERE sop.opportunity_id::text = NEW.opportunity_id
      ) INTO v_lead_already_counted;
      IF v_lead_already_counted THEN
        RETURN NEW;
      END IF;
    END IF;

    v_resource_key := 'pipeline_opportunities_quantity';
  ELSE
    RETURN NEW;
  END IF;

  v_check := public.check_revos_quantity_quota(v_user_id, v_resource_key, v_org_id, 1);

  IF COALESCE((v_check->>'allowed')::boolean, true) = false THEN
    RAISE EXCEPTION '% (code: %)', COALESCE(v_check->>'message', 'Entitlement quantity quota exceeded'), COALESCE(v_check->>'code', 'QUANTITY_QUOTA_EXCEEDED')
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

-- Wire triggers across the 5 tables
DO $$
BEGIN
  IF to_regclass('public.mql_qualification_results') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_zz_enforce_quantity_quota_handover ON public.mql_qualification_results;
    CREATE TRIGGER trg_zz_enforce_quantity_quota_handover
      BEFORE INSERT OR UPDATE OF recommendations ON public.mql_qualification_results
      FOR EACH ROW EXECUTE FUNCTION public.enforce_revos_entity_quantity_quota();
  END IF;

  IF to_regclass('public.mql_sql_promotions') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_zz_enforce_quantity_quota_mql_sql ON public.mql_sql_promotions;
    CREATE TRIGGER trg_zz_enforce_quantity_quota_mql_sql
      BEFORE INSERT OR UPDATE OF status ON public.mql_sql_promotions
      FOR EACH ROW EXECUTE FUNCTION public.enforce_revos_entity_quantity_quota();
  END IF;

  IF to_regclass('public.sql_opportunity_promotions') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_zz_enforce_quantity_quota_sql_opp ON public.sql_opportunity_promotions;
    CREATE TRIGGER trg_zz_enforce_quantity_quota_sql_opp
      BEFORE INSERT OR UPDATE OF status ON public.sql_opportunity_promotions
      FOR EACH ROW EXECUTE FUNCTION public.enforce_revos_entity_quantity_quota();
  END IF;
END $$;
