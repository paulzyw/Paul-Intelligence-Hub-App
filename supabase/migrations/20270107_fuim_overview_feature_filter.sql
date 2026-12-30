-- ==============================================================================
-- Migration: 20270107_fuim_overview_feature_filter.sql
-- Purpose:
--   Adds optional p_feature_id filtering to public.get_fuim_overview so the
--   FUIM Overview tab "All Features" filter updates all KPIs, trends, rankings,
--   category breakdown, and recent denials/failures accurately.
-- ==============================================================================

-- Remove the old 7-argument overload to prevent PostgREST RPC ambiguity
DROP FUNCTION IF EXISTS public.get_fuim_overview(DATE, DATE, UUID, UUID, TEXT, TEXT, BOOLEAN);

CREATE OR REPLACE FUNCTION public.get_fuim_overview(
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL,
  p_org_id UUID DEFAULT NULL,
  p_unit_id UUID DEFAULT NULL,
  p_role TEXT DEFAULT NULL,
  p_category TEXT DEFAULT NULL,
  p_include_internal BOOLEAN DEFAULT false,
  p_feature_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_end DATE := COALESCE(p_end_date, (NOW() AT TIME ZONE 'America/Los_Angeles')::date);
  v_start DATE := COALESCE(p_start_date, v_end - 29);
  v_span INTEGER := GREATEST(1, (v_end - v_start + 1));
  v_prev_end DATE := v_start - 1;
  v_prev_start DATE := v_start - v_span;
  v_clean_role TEXT := NULLIF(LOWER(TRIM(COALESCE(p_role, ''))), '');
  v_clean_cat TEXT := NULLIF(TRIM(COALESCE(p_category, '')), '');
  v_clean_feat TEXT := NULLIF(TRIM(COALESCE(p_feature_id, '')), '');

  v_total_events BIGINT := 0;
  v_prev_events BIGINT := 0;
  v_execute_events BIGINT := 0;
  v_denied_events BIGINT := 0;
  v_failed_events BIGINT := 0;
  v_active_users INTEGER := 0;
  v_prev_active_users INTEGER := 0;
  v_active_orgs INTEGER := 0;
  v_features_used INTEGER := 0;
  v_catalog_count INTEGER := 0;
  v_total_ai_credits NUMERIC(18, 4) := 0;
  v_avg_adoption NUMERIC(6, 2) := 0;
  v_daily_series JSONB := '[]'::jsonb;
  v_top_features JSONB := '[]'::jsonb;
  v_least_features JSONB := '[]'::jsonb;
  v_category_share JSONB := '[]'::jsonb;
  v_recent_denials JSONB := '[]'::jsonb;
BEGIN
  IF v_start > v_end THEN
    v_start := v_end;
  END IF;

  WITH filtered_events AS (
    SELECT e.*
    FROM public.feature_usage_events e
    JOIN public.feature_catalog fc ON fc.id = e.feature_id
    WHERE e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (v_clean_cat IS NULL OR fc.category = v_clean_cat)
      AND (v_clean_feat IS NULL OR e.feature_id = v_clean_feat)
      AND (p_include_internal OR e.is_internal_actor = false)
  )
  SELECT
    COUNT(*)::bigint,
    COUNT(*) FILTER (WHERE event_type = 'EXECUTE')::bigint,
    COUNT(*) FILTER (WHERE event_type = 'DENIED')::bigint,
    COUNT(*) FILTER (WHERE execution_status = 'failed')::bigint,
    COUNT(DISTINCT user_id) FILTER (WHERE user_id IS NOT NULL)::integer,
    COUNT(DISTINCT organization_id) FILTER (WHERE organization_id IS NOT NULL)::integer,
    COUNT(DISTINCT feature_id)::integer,
    COALESCE(SUM(ai_credits_used), 0)::numeric(18, 4)
  INTO
    v_total_events, v_execute_events, v_denied_events, v_failed_events,
    v_active_users, v_active_orgs, v_features_used, v_total_ai_credits
  FROM filtered_events;

  SELECT
    COUNT(*)::bigint,
    COUNT(DISTINCT e.user_id) FILTER (WHERE e.user_id IS NOT NULL)::integer
  INTO v_prev_events, v_prev_active_users
  FROM public.feature_usage_events e
  JOIN public.feature_catalog fc ON fc.id = e.feature_id
  WHERE e.pt_date >= v_prev_start AND e.pt_date <= v_prev_end
    AND (p_org_id IS NULL OR e.organization_id = p_org_id)
    AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
    AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
    AND (v_clean_cat IS NULL OR fc.category = v_clean_cat)
    AND (v_clean_feat IS NULL OR e.feature_id = v_clean_feat)
    AND (p_include_internal OR e.is_internal_actor = false);

  SELECT COUNT(*)::integer INTO v_catalog_count
  FROM public.feature_catalog fc
  WHERE (v_clean_cat IS NULL OR fc.category = v_clean_cat)
    AND (v_clean_feat IS NULL OR fc.id = v_clean_feat)
    AND (p_include_internal OR fc.id NOT IN ('PA-001', 'PA-002'));

  -- Average Feature Adoption Rate across eligible catalog features
  WITH per_feat AS (
    SELECT
      fc.id,
      COUNT(DISTINCT e.user_id) FILTER (WHERE e.event_type <> 'DENIED' AND e.user_id IS NOT NULL)::numeric AS used_users,
      COALESCE(em.entitled_users_count, 0)::numeric AS entitled_users
    FROM public.feature_catalog fc
    LEFT JOIN public.get_fuim_entitled_users_map(v_end, p_org_id, v_clean_role, p_include_internal) em
      ON em.feature_id = fc.id
    LEFT JOIN public.feature_usage_events e
      ON e.feature_id = fc.id
      AND e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (p_include_internal OR e.is_internal_actor = false)
    WHERE (v_clean_cat IS NULL OR fc.category = v_clean_cat)
      AND (v_clean_feat IS NULL OR fc.id = v_clean_feat)
      AND (p_include_internal OR fc.id NOT IN ('PA-001', 'PA-002'))
    GROUP BY fc.id, em.entitled_users_count
  )
  SELECT COALESCE(
    ROUND(AVG(CASE WHEN entitled_users > 0 THEN LEAST(100.0, (used_users / entitled_users) * 100.0) ELSE NULL END), 2),
    0
  ) INTO v_avg_adoption
  FROM per_feat;

  -- Daily Trend Series (inclusive calendar PT days)
  SELECT COALESCE(jsonb_agg(row_to_json(d) ORDER BY d.pt_date ASC), '[]'::jsonb)
  INTO v_daily_series
  FROM (
    SELECT
      gs::date AS pt_date,
      COALESCE(COUNT(e.id), 0)::integer AS total_events,
      COALESCE(COUNT(e.id) FILTER (WHERE e.event_type = 'EXECUTE'), 0)::integer AS execute_events,
      COALESCE(COUNT(e.id) FILTER (WHERE e.event_type IN ('ACCESS', 'VIEW')), 0)::integer AS view_access_events,
      COALESCE(COUNT(e.id) FILTER (WHERE e.event_type = 'EXPORT'), 0)::integer AS export_events,
      COALESCE(COUNT(e.id) FILTER (WHERE e.event_type = 'DENIED'), 0)::integer AS denied_events,
      COALESCE(COUNT(DISTINCT e.user_id) FILTER (WHERE e.user_id IS NOT NULL), 0)::integer AS unique_users
    FROM generate_series(v_start, v_end, interval '1 day') AS gs
    LEFT JOIN public.feature_usage_events e
      ON e.pt_date = gs::date
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (v_clean_feat IS NULL OR e.feature_id = v_clean_feat)
      AND (p_include_internal OR e.is_internal_actor = false)
      AND (v_clean_cat IS NULL OR EXISTS (
        SELECT 1 FROM public.feature_catalog fc WHERE fc.id = e.feature_id AND fc.category = v_clean_cat
      ))
    GROUP BY gs::date
  ) d;

  -- Top 10 Most Used Features & Bottom 10 Least Used Features
  WITH feature_stats AS (
    SELECT
      fc.id AS feature_id,
      fc.feature_key,
      fc.feature_name,
      fc.category,
      fc.display_order,
      COUNT(e.id)::integer AS total_events,
      COUNT(e.id) FILTER (WHERE e.event_type = 'EXECUTE')::integer AS execute_events,
      COUNT(e.id) FILTER (WHERE e.event_type = 'DENIED')::integer AS denied_events,
      COUNT(DISTINCT e.user_id) FILTER (WHERE e.event_type <> 'DENIED' AND e.user_id IS NOT NULL)::integer AS active_users,
      COALESCE(em.entitled_users_count, 0)::integer AS entitled_users,
      CASE
        WHEN COALESCE(em.entitled_users_count, 0) > 0 THEN
          ROUND(LEAST(100.0, (COUNT(DISTINCT e.user_id) FILTER (WHERE e.event_type <> 'DENIED' AND e.user_id IS NOT NULL)::numeric / em.entitled_users_count::numeric) * 100.0), 2)
        ELSE 0
      END AS adoption_rate_pct
    FROM public.feature_catalog fc
    LEFT JOIN public.get_fuim_entitled_users_map(v_end, p_org_id, v_clean_role, p_include_internal) em
      ON em.feature_id = fc.id
    LEFT JOIN public.feature_usage_events e
      ON e.feature_id = fc.id
      AND e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (p_include_internal OR e.is_internal_actor = false)
    WHERE (v_clean_cat IS NULL OR fc.category = v_clean_cat)
      AND (v_clean_feat IS NULL OR fc.id = v_clean_feat)
      AND (p_include_internal OR fc.id NOT IN ('PA-001', 'PA-002'))
    GROUP BY fc.id, fc.feature_key, fc.feature_name, fc.category, fc.display_order, em.entitled_users_count
  )
  SELECT
    COALESCE((SELECT jsonb_agg(row_to_json(t)) FROM (
      SELECT * FROM feature_stats ORDER BY total_events DESC, active_users DESC, display_order ASC LIMIT 10
    ) t), '[]'::jsonb),
    COALESCE((SELECT jsonb_agg(row_to_json(b)) FROM (
      SELECT * FROM feature_stats ORDER BY total_events ASC, adoption_rate_pct ASC, display_order ASC LIMIT 10
    ) b), '[]'::jsonb)
  INTO v_top_features, v_least_features;

  -- Category Usage Breakdown
  SELECT COALESCE(jsonb_agg(row_to_json(c) ORDER BY c.total_events DESC), '[]'::jsonb)
  INTO v_category_share
  FROM (
    SELECT
      fc.category,
      COUNT(DISTINCT fc.id)::integer AS catalog_features,
      COUNT(e.id)::integer AS total_events,
      COUNT(DISTINCT e.user_id) FILTER (WHERE e.user_id IS NOT NULL)::integer AS unique_users
    FROM public.feature_catalog fc
    LEFT JOIN public.feature_usage_events e
      ON e.feature_id = fc.id
      AND e.pt_date >= v_start AND e.pt_date <= v_end
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (p_include_internal OR e.is_internal_actor = false)
    WHERE (v_clean_cat IS NULL OR fc.category = v_clean_cat)
      AND (v_clean_feat IS NULL OR fc.id = v_clean_feat)
      AND (p_include_internal OR fc.id NOT IN ('PA-001', 'PA-002'))
    GROUP BY fc.category
  ) c;

  -- Recent Access Denials / Failures Watchlist (top 15)
  SELECT COALESCE(jsonb_agg(row_to_json(w)), '[]'::jsonb)
  INTO v_recent_denials
  FROM (
    SELECT
      e.id,
      e.event_ts,
      e.pt_date,
      e.feature_id,
      fc.feature_name,
      e.event_type,
      e.execution_status,
      e.denial_reason,
      e.action_name,
      e.user_id,
      COALESCE(p.email, e.user_id::text, 'Unknown') AS user_email,
      e.user_role,
      e.organization_id,
      COALESCE(o.name, 'Personal') AS organization_name
    FROM public.feature_usage_events e
    JOIN public.feature_catalog fc ON fc.id = e.feature_id
    LEFT JOIN public.profiles p ON p.id = e.user_id
    LEFT JOIN public.organizations o ON o.id = e.organization_id
    WHERE e.pt_date >= v_start AND e.pt_date <= v_end
      AND (e.event_type = 'DENIED' OR e.execution_status = 'failed')
      AND (p_org_id IS NULL OR e.organization_id = p_org_id)
      AND (p_unit_id IS NULL OR e.organizational_unit_id = p_unit_id)
      AND (v_clean_role IS NULL OR e.user_role = v_clean_role)
      AND (v_clean_cat IS NULL OR fc.category = v_clean_cat)
      AND (v_clean_feat IS NULL OR e.feature_id = v_clean_feat)
      AND (p_include_internal OR e.is_internal_actor = false)
    ORDER BY e.event_ts DESC
    LIMIT 15
  ) w;

  RETURN jsonb_build_object(
    'window', jsonb_build_object(
      'start_date_pt', v_start,
      'end_date_pt', v_end,
      'prev_start_date_pt', v_prev_start,
      'prev_end_date_pt', v_prev_end,
      'timezone', 'America/Los_Angeles',
      'include_internal', p_include_internal
    ),
    'kpis', jsonb_build_object(
      'total_events', v_total_events,
      'prev_total_events', v_prev_events,
      'execute_events', v_execute_events,
      'denied_events', v_denied_events,
      'failed_events', v_failed_events,
      'denial_rate_pct', CASE WHEN v_total_events > 0 THEN ROUND((v_denied_events::numeric / v_total_events::numeric) * 100.0, 2) ELSE 0 END,
      'active_users', v_active_users,
      'prev_active_users', v_prev_active_users,
      'active_organizations', v_active_orgs,
      'features_used', v_features_used,
      'catalog_features_count', v_catalog_count,
      'avg_adoption_rate_pct', v_avg_adoption,
      'total_ai_credits', v_total_ai_credits
    ),
    'daily_trend', v_daily_series,
    'top_features', v_top_features,
    'least_used_features', v_least_features,
    'category_breakdown', v_category_share,
    'recent_anomalies', v_recent_denials
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_fuim_overview(DATE, DATE, UUID, UUID, TEXT, TEXT, BOOLEAN, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_fuim_overview(DATE, DATE, UUID, UUID, TEXT, TEXT, BOOLEAN, TEXT) TO service_role;
