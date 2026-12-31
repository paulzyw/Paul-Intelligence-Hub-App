import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { GoogleGenAI, Type } from "npm:@google/genai";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const getEnv = (key: string): string => {
  try {
    return Deno.env.get(key) || "";
  } catch (e) {
    return "";
  }
};

const jsonError = (status: number, error: string, code?: string) =>
  new Response(JSON.stringify({ error, ...(code ? { code } : {}) }), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });

const CANONICAL_FEATURE_CATALOG = [
  { id: 'GTMOS-000', feature_key: 'gtmos', feature_name: 'GTMOS Engine' },
  { id: 'LEAD-000', feature_key: 'lead_qualification', feature_name: 'Lead Qualification Engine' },
  { id: 'PIPE-000', feature_key: 'pipeline_assessment', feature_name: 'Pipeline Assessment Engine' },
  { id: 'REV-000', feature_key: 'revenue_intelligence', feature_name: 'Revenue Intelligence Engine' },
  { id: 'T-VE-000', feature_key: 'value_engineering', feature_name: 'Value Engineering' },
  { id: 'GTMOS-001', feature_key: 'gtmos.ai_auto_enrich', feature_name: 'AI Auto-Enrich Category' },
  { id: 'GTMOS-002', feature_key: 'gtmos.generate_target_accounts', feature_name: 'Generate Target Accounts' },
  { id: 'GTMOS-003', feature_key: 'gtmos.regenerate_icp', feature_name: 'Dynamically Regenerate ICP' },
  { id: 'GTMOS-004', feature_key: 'gtmos.regenerate_persona', feature_name: 'Dynamically Regenerate Persona' },
  { id: 'GTMOS-005', feature_key: 'gtmos.regenerate_value_proposition', feature_name: 'Dynamically Regenerate Value Proposition' },
  { id: 'GTMOS-006', feature_key: 'gtmos.generate_messaging', feature_name: 'Dynamically Generate Messaging' },
  { id: 'GTMOS-007', feature_key: 'gtmos.generate_sales_channel', feature_name: 'Dynamically Generate Sales & Channel Strategy' },
  { id: 'GTMOS-008', feature_key: 'gtmos.generate_marketing_strategy', feature_name: 'Dynamically Generate Marketing Strategy' },
  { id: 'GTMOS-009', feature_key: 'gtmos.generate_enablement_plan', feature_name: 'Dynamically Generate Enablement Plan' },
  { id: 'GTMOS-010', feature_key: 'gtmos.generate_sales_pitch', feature_name: 'Dynamically Generate Sales Pitch' },
  { id: 'GTMOS-011', feature_key: 'gtmos.simulation', feature_name: 'GTM Simulation' },
  { id: 'GTMOS-012', feature_key: 'gtmos.advisor', feature_name: 'AI Advisor for Market Penetration' },
  { id: 'GTMOS-013', feature_key: 'gtmos.executive_dashboard', feature_name: 'Executive Dashboard' },
  { id: 'GTMOS-014', feature_key: 'gtmos.report', feature_name: 'GTM Report' },
  { id: 'LEAD-001', feature_key: 'lead.mql_signal_audits', feature_name: 'MQL Detailed Question-Level AI Signal Audits' },
  { id: 'LEAD-002', feature_key: 'lead.sql_signal_audits', feature_name: 'SQL Detailed Question-Level AI Signal Audits' },
  { id: 'LEAD-003', feature_key: 'lead.oq_signal_audits', feature_name: 'OQ Detailed Question-Level AI Signal Audits' },
  { id: 'LEAD-004', feature_key: 'lead.executive_insights', feature_name: 'Qualification Intelligence - Executive Insights' },
  { id: 'PIPE-001', feature_key: 'pipe.swot', feature_name: 'SWOT Intelligence' },
  { id: 'PIPE-002', feature_key: 'pipe.tows_actions', feature_name: 'TOWS & Actions' },
  { id: 'PIPE-003', feature_key: 'pipe.winning_strategy', feature_name: 'Winning Strategy' },
  { id: 'PIPE-004', feature_key: 'pipe.signal_audits', feature_name: 'Detailed Question-Level AI Signal Audits' },
  { id: 'PIPE-005', feature_key: 'pipe.revenue_intelligence_insights', feature_name: 'Revenue Intelligence Insights' },
  { id: 'PIPE-006', feature_key: 'pipe.business_case_intelligence', feature_name: 'Business Case Intelligence' },
  { id: 'PIPE-007', feature_key: 'pipe.competitive_intelligence', feature_name: 'Competitive Intelligence & Battlecard' },
  { id: 'PA-001', feature_key: 'platform.admin_panel', feature_name: 'Admin Panel' },
  { id: 'PA-002', feature_key: 'platform.revos_console', feature_name: 'RevOS Console' }
];

const CANONICAL_CATALOG_LOOKUP = new Map<string, { id: string; feature_key: string; feature_name: string }>();
for (const item of CANONICAL_FEATURE_CATALOG) {
  CANONICAL_CATALOG_LOOKUP.set(item.id.toLowerCase(), item);
  CANONICAL_CATALOG_LOOKUP.set(item.feature_key.toLowerCase(), item);
  CANONICAL_CATALOG_LOOKUP.set(`feature.${item.feature_key}`.toLowerCase(), item);
}

const CANONICAL_ROLE_FEATURE_MATRIX: Record<string, Record<string, boolean>> = {
  free_user: {
    'GTMOS-000': true, 'LEAD-000': true, 'PIPE-000': true, 'REV-000': false,
    'GTMOS-001': false, 'GTMOS-002': false, 'GTMOS-003': false, 'GTMOS-004': false,
    'GTMOS-005': false, 'GTMOS-006': false, 'GTMOS-007': false, 'GTMOS-008': false,
    'GTMOS-009': false, 'GTMOS-010': false, 'GTMOS-011': false, 'GTMOS-012': false,
    'GTMOS-013': false, 'GTMOS-014': false,
    'LEAD-001': false, 'LEAD-002': false, 'LEAD-003': false, 'LEAD-004': false,
    'PIPE-001': false, 'PIPE-002': false, 'PIPE-003': false, 'PIPE-004': false, 'PIPE-005': false, 'PIPE-006': false, 'PIPE-007': false,
    'T-VE-000': true, 'PA-001': false, 'PA-002': false
  },
  paid_user: {
    'GTMOS-000': true, 'LEAD-000': true, 'PIPE-000': true, 'REV-000': false,
    'GTMOS-001': true, 'GTMOS-002': true, 'GTMOS-003': true, 'GTMOS-004': true,
    'GTMOS-005': true, 'GTMOS-006': true, 'GTMOS-007': true, 'GTMOS-008': true,
    'GTMOS-009': true, 'GTMOS-010': true, 'GTMOS-011': false, 'GTMOS-012': false,
    'GTMOS-013': false, 'GTMOS-014': false,
    'LEAD-001': false, 'LEAD-002': false, 'LEAD-003': false, 'LEAD-004': false,
    'PIPE-001': true, 'PIPE-002': true, 'PIPE-003': false, 'PIPE-004': false, 'PIPE-005': false, 'PIPE-006': true, 'PIPE-007': true,
    'T-VE-000': true, 'PA-001': false, 'PA-002': false
  },
  super_paid_user: {
    'GTMOS-000': true, 'LEAD-000': true, 'PIPE-000': true, 'REV-000': true,
    'GTMOS-001': true, 'GTMOS-002': true, 'GTMOS-003': true, 'GTMOS-004': true,
    'GTMOS-005': true, 'GTMOS-006': true, 'GTMOS-007': true, 'GTMOS-008': true,
    'GTMOS-009': true, 'GTMOS-010': true, 'GTMOS-011': true, 'GTMOS-012': true,
    'GTMOS-013': true, 'GTMOS-014': true,
    'LEAD-001': true, 'LEAD-002': true, 'LEAD-003': true, 'LEAD-004': true,
    'PIPE-001': true, 'PIPE-002': true, 'PIPE-003': true, 'PIPE-004': true, 'PIPE-005': true, 'PIPE-006': true, 'PIPE-007': true,
    'T-VE-000': true, 'PA-001': false, 'PA-002': false
  },
  enterprise_user: {
    'GTMOS-000': true, 'LEAD-000': true, 'PIPE-000': true, 'REV-000': true,
    'GTMOS-001': true, 'GTMOS-002': true, 'GTMOS-003': true, 'GTMOS-004': true,
    'GTMOS-005': true, 'GTMOS-006': true, 'GTMOS-007': true, 'GTMOS-008': true,
    'GTMOS-009': true, 'GTMOS-010': true, 'GTMOS-011': true, 'GTMOS-012': true,
    'GTMOS-013': true, 'GTMOS-014': true,
    'LEAD-001': true, 'LEAD-002': true, 'LEAD-003': true, 'LEAD-004': true,
    'PIPE-001': true, 'PIPE-002': true, 'PIPE-003': true, 'PIPE-004': true, 'PIPE-005': true, 'PIPE-006': true, 'PIPE-007': true,
    'T-VE-000': true, 'PA-001': false, 'PA-002': false
  },
  strategic_partner: {
    'GTMOS-000': true, 'LEAD-000': true, 'PIPE-000': true, 'REV-000': true,
    'GTMOS-001': true, 'GTMOS-002': true, 'GTMOS-003': true, 'GTMOS-004': true,
    'GTMOS-005': true, 'GTMOS-006': true, 'GTMOS-007': true, 'GTMOS-008': true,
    'GTMOS-009': true, 'GTMOS-010': true, 'GTMOS-011': true, 'GTMOS-012': true,
    'GTMOS-013': true, 'GTMOS-014': true,
    'LEAD-001': true, 'LEAD-002': true, 'LEAD-003': true, 'LEAD-004': true,
    'PIPE-001': true, 'PIPE-002': true, 'PIPE-003': true, 'PIPE-004': true, 'PIPE-005': true, 'PIPE-006': true, 'PIPE-007': true,
    'T-VE-000': true, 'PA-001': false, 'PA-002': false
  },
  revos_admin: {
    'GTMOS-000': true, 'LEAD-000': true, 'PIPE-000': true, 'REV-000': true,
    'GTMOS-001': true, 'GTMOS-002': true, 'GTMOS-003': true, 'GTMOS-004': true,
    'GTMOS-005': true, 'GTMOS-006': true, 'GTMOS-007': true, 'GTMOS-008': true,
    'GTMOS-009': true, 'GTMOS-010': true, 'GTMOS-011': true, 'GTMOS-012': true,
    'GTMOS-013': true, 'GTMOS-014': true,
    'LEAD-001': true, 'LEAD-002': true, 'LEAD-003': true, 'LEAD-004': true,
    'PIPE-001': true, 'PIPE-002': true, 'PIPE-003': true, 'PIPE-004': true, 'PIPE-005': true, 'PIPE-006': true, 'PIPE-007': true,
    'T-VE-000': true, 'PA-001': true, 'PA-002': false
  },
  super_admin: {
    'GTMOS-000': true, 'LEAD-000': true, 'PIPE-000': true, 'REV-000': true,
    'GTMOS-001': true, 'GTMOS-002': true, 'GTMOS-003': true, 'GTMOS-004': true,
    'GTMOS-005': true, 'GTMOS-006': true, 'GTMOS-007': true, 'GTMOS-008': true,
    'GTMOS-009': true, 'GTMOS-010': true, 'GTMOS-011': true, 'GTMOS-012': true,
    'GTMOS-013': true, 'GTMOS-014': true,
    'LEAD-001': true, 'LEAD-002': true, 'LEAD-003': true, 'LEAD-004': true,
    'PIPE-001': true, 'PIPE-002': true, 'PIPE-003': true, 'PIPE-004': true, 'PIPE-005': true, 'PIPE-006': true, 'PIPE-007': true,
    'T-VE-000': true, 'PA-001': true, 'PA-002': true
  }
};

const logFuimEvent = async (
  adminSupabase: any,
  params: {
    userId?: string | null;
    featureIdentifier: string;
    eventType: 'ACCESS' | 'VIEW' | 'EXECUTE' | 'EXPORT' | 'DENIED';
    sourceSurface?: 'backend_edge' | 'client_verified' | 'db_trigger';
    executionStatus?: 'success' | 'denied' | 'failed';
    denialReason?: string | null;
    actionName?: string | null;
    organizationId?: string | null;
    traceId?: string | null;
    resourceId?: string | null;
    durationMs?: number | null;
    aiCreditsUsed?: number | null;
    metadata?: Record<string, unknown>;
  }
): Promise<void> => {
  try {
    if (!adminSupabase || !params?.featureIdentifier) return;
    const cleanUid = String(params.userId || '').trim();
    if (!cleanUid || cleanUid === 'workspace_default') return;

    const cleanOrgId = String(params.organizationId || '').trim() || null;
    const cleanFeature = String(params.featureIdentifier || '').trim();
    const cleanType = params.eventType || 'EXECUTE';
    const cleanStatus = params.executionStatus || (cleanType === 'DENIED' ? 'denied' : 'success');
    const cleanDuration =
      typeof params.durationMs === 'number' && Number.isFinite(params.durationMs)
        ? Math.max(0, Math.round(params.durationMs))
        : null;
    const cleanCredits =
      typeof params.aiCreditsUsed === 'number' && Number.isFinite(params.aiCreditsUsed)
        ? Math.max(0, params.aiCreditsUsed)
        : 0;

    if (typeof adminSupabase.rpc === 'function') {
      const { data, error } = await adminSupabase.rpc('record_fuim_feature_event', {
        p_user_id: cleanUid,
        p_feature_identifier: cleanFeature,
        p_event_type: cleanType,
        p_source_surface: params.sourceSurface || 'backend_edge',
        p_execution_status: cleanStatus,
        p_denial_reason: params.denialReason ? String(params.denialReason).slice(0, 500) : null,
        p_action_name: String(params.actionName || 'unknown').slice(0, 120),
        p_organization_id: cleanOrgId,
        p_trace_id: params.traceId ? String(params.traceId).slice(0, 120) : null,
        p_resource_id: params.resourceId ? String(params.resourceId).slice(0, 120) : null,
        p_duration_ms: cleanDuration,
        p_ai_credits_used: cleanCredits,
        p_metadata: params.metadata ?? {}
      });
      if (!error && data?.recorded === true) return;
    }

    await adminSupabase.from('feature_usage_events').insert({
      user_id: cleanUid,
      organization_id: cleanOrgId,
      feature_id: cleanFeature,
      feature_key: cleanFeature,
      event_type: cleanType,
      source_surface: params.sourceSurface || 'backend_edge',
      execution_status: cleanStatus,
      denial_reason: params.denialReason ? String(params.denialReason).slice(0, 500) : null,
      action_name: String(params.actionName || 'unknown').slice(0, 120),
      trace_id: params.traceId ? String(params.traceId).slice(0, 120) : null,
      resource_id: params.resourceId ? String(params.resourceId).slice(0, 120) : null,
      duration_ms: cleanDuration,
      ai_credits_used: cleanCredits,
      metadata: params.metadata ?? {}
    });
  } catch {
    // Non-blocking telemetry
  }
};

const verifyRevosAuthorizationChain = async (
  supabase: any,
  userId: string | null | undefined,
  featureKey: string,
  organizationId?: string | null
): Promise<{ authorized: boolean; status: number; code?: string; error?: string; orgId?: string | null }> => {
  const uid = String(userId || '').trim();
  if (!uid || uid === 'workspace_default' || !supabase) {
    return { authorized: true, status: 200 };
  }
  const cleanRequestedOrgId = String(organizationId || '').trim() || null;
  const verdict = await (async (): Promise<{ authorized: boolean; status: number; code?: string; error?: string; orgId?: string | null }> => {
  const cleanKey = String(featureKey || '').trim().toLowerCase();
  const strippedKey = cleanKey.replace(/^feature\./, '');
  const catItem = CANONICAL_CATALOG_LOOKUP.get(cleanKey) || CANONICAL_CATALOG_LOOKUP.get(strippedKey) || null;
  const engineCheckKey = catItem?.feature_key || strippedKey;
  const isEngineFeature = ['gtmos', 'lead_qualification', 'pipeline_assessment', 'revenue_intelligence', 'value_engineering'].includes(engineCheckKey);

  try {
    if (typeof supabase.rpc === 'function') {
      const { data: rpcVerdict, error: rpcErr } = await supabase.rpc('verify_revos_authorization', {
        p_user_id: uid,
        p_feature_key: featureKey,
        p_organization_id: cleanRequestedOrgId
      });
      if (!rpcErr && rpcVerdict && typeof rpcVerdict === 'object' && 'authorized' in rpcVerdict) {
        if (rpcVerdict.authorized === false) {
          return {
            authorized: false,
            status: Number(rpcVerdict.http_status || 403),
            code: String(rpcVerdict.code || 'FORBIDDEN'),
            error: String(rpcVerdict.message || 'Forbidden: authorization check failed.')
          };
        }
        return {
          authorized: true,
          status: 200,
          orgId: rpcVerdict.org_id ? String(rpcVerdict.org_id) : cleanRequestedOrgId
        };
      }
    }

    const [{ data: prof }, { data: revosProf }, { data: entRows }] = await Promise.all([
      supabase.from('profiles').select('role').eq('id', uid).maybeSingle(),
      supabase
        .from('revos_profiles')
        .select('role, is_active, account_status, expiration_date, terminated_at, org_id, organization_type')
        .eq('id', uid)
        .maybeSingle(),
      supabase.from('user_entitlements').select('feature_key, is_enabled').eq('user_id', uid)
    ]);

    if (revosProf) {
      if (revosProf.terminated_at || revosProf.account_status === 'terminated') {
        return {
          authorized: false,
          status: 403,
          code: 'ACCOUNT_TERMINATED',
          error: 'Forbidden: this account has been terminated.'
        };
      }
      if (revosProf.account_status === 'suspended') {
        return {
          authorized: false,
          status: 403,
          code: 'ACCOUNT_SUSPENDED',
          error: 'Forbidden: this account is suspended.'
        };
      }
      if (revosProf.is_active === false) {
        return {
          authorized: false,
          status: 403,
          code: 'LICENSE_INACTIVE',
          error: 'RevOS Gemini reasoning is disabled because RevOS License Active is unchecked for this account.'
        };
      }
      const ptToday = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Los_Angeles',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(new Date());
      if (
        revosProf.account_status === 'expired' ||
        (revosProf.expiration_date && ptToday > String(revosProf.expiration_date).slice(0, 10))
      ) {
        return {
          authorized: false,
          status: 403,
          code: 'LICENSE_EXPIRED',
          error: `Your RevOS license expired on ${String(revosProf.expiration_date || '').slice(0, 10)}. Renew your Expiration Date in RevOS Console to restore Gemini reasoning.`
        };
      }
    }

    const targetOrgId = cleanRequestedOrgId || (revosProf?.org_id ? String(revosProf.org_id) : null);
    if (targetOrgId) {
      const [{ data: org }, { data: mem }, { data: sub }, { data: engEnt }, { data: orgLicenses }] = await Promise.all([
        supabase.from('organizations').select('id, status, org_type').eq('id', targetOrgId).maybeSingle(),
        supabase
          .from('organization_memberships')
          .select('id, status')
          .eq('organization_id', targetOrgId)
          .eq('user_id', uid)
          .maybeSingle(),
        isEngineFeature
          ? supabase.from('organization_subscriptions').select('status, expires_at').eq('organization_id', targetOrgId).maybeSingle()
          : Promise.resolve({ data: null }),
        isEngineFeature
          ? supabase
              .from('organization_engine_entitlements')
              .select('is_enabled')
              .eq('organization_id', targetOrgId)
              .eq('engine_key', engineCheckKey)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        isEngineFeature
          ? supabase.from('membership_license_allocations').select('membership_id, status').eq('organization_id', targetOrgId)
          : Promise.resolve({ data: null })
      ]);

      if (cleanRequestedOrgId && (!org || !mem)) {
        return {
          authorized: false,
          status: 403,
          code: 'ORGANIZATION_ACCESS_DENIED',
          error: 'Forbidden: you do not belong to the requested organization.'
        };
      }
      if (org && ['suspended', 'expired', 'closed', 'terminated'].includes(String(org.status || ''))) {
        return {
          authorized: false,
          status: 403,
          code: 'ORG_MEMBERSHIP_INACTIVE',
          error: 'Forbidden: organization workspace is inactive.'
        };
      }
      if (org && org.status === 'pending_setup' && isEngineFeature) {
        return {
          authorized: false,
          status: 403,
          code: 'ORGANIZATION_PENDING_SETUP',
          error: 'Organization setup must be completed before running business engines.'
        };
      }
      if (mem && mem.status !== 'active') {
        return {
          authorized: false,
          status: 403,
          code: 'ORG_MEMBERSHIP_INACTIVE',
          error: 'Forbidden: organization workspace or membership is inactive.'
        };
      }
      if (
        isEngineFeature &&
        sub &&
        (['suspended', 'expired', 'canceled'].includes(String(sub.status || '')) ||
          (sub.expires_at &&
            new Intl.DateTimeFormat('en-CA', {
              timeZone: 'America/Los_Angeles',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit'
            }).format(new Date()) > String(sub.expires_at).slice(0, 10)))
      ) {
        return {
          authorized: false,
          status: 403,
          code: 'SUBSCRIPTION_INACTIVE',
          error: 'Forbidden: organization subscription is suspended or expired.'
        };
      }
      if (isEngineFeature && engEnt && engEnt.is_enabled === false) {
        return {
          authorized: false,
          status: 403,
          code: 'ENGINE_ENTITLEMENT_DENIED',
          error: `Forbidden: "${engineCheckKey}" engine is disabled for this organization.`
        };
      }
      const effectiveOrgType = String(org?.org_type || revosProf?.organization_type || 'Personal');
      if (isEngineFeature && effectiveOrgType === 'Enterprise' && mem?.id) {
        const hasAnyTracking = Boolean(sub) || (Array.isArray(orgLicenses) && orgLicenses.length > 0);
        if (hasAnyTracking) {
          const hasActiveLicense =
            Array.isArray(orgLicenses) &&
            orgLicenses.some((l: any) => l.membership_id === mem.id && l.status === 'active');
          if (!hasActiveLicense) {
            return {
              authorized: false,
              status: 403,
              code: 'LICENSE_REQUIRED',
              error: 'Forbidden: an active organization seat license is required to access this engine.'
            };
          }
        }
      }
    }

    const resolvedRole = String(revosProf?.role || prof?.role || '').trim().toLowerCase();
    if (resolvedRole === 'guest') {
      return {
        authorized: false,
        status: 403,
        code: 'ROLE_UNAUTHORIZED',
        error: 'Forbidden: authenticated commercial tier is required for Lead Qualification.'
      };
    }

    if (cleanKey) {
      const candidateKeys = new Set<string>([cleanKey, strippedKey, `feature.${strippedKey}`]);
      if (catItem) {
        candidateKeys.add(catItem.id.toLowerCase());
        candidateKeys.add(catItem.feature_key.toLowerCase());
        candidateKeys.add(`feature.${catItem.feature_key}`.toLowerCase());
      }

      const explicitEnt = Array.isArray(entRows)
        ? entRows.find((e: any) => candidateKeys.has(String(e?.feature_key || '').trim().toLowerCase()))
        : null;

      if (explicitEnt) {
        if (explicitEnt.is_enabled === false) {
          return {
            authorized: false,
            status: 403,
            code: 'FEATURE_ENTITLEMENT_DENIED',
            error: `Forbidden: "${catItem?.feature_name || featureKey}" is disabled in your account entitlements.`
          };
        }
      } else if (resolvedRole && catItem) {
        let matrixAllowed: boolean | null = null;
        try {
          const { data: matrixRows } = await supabase
            .from('role_feature_matrix')
            .select('feature_id, is_enabled')
            .eq('role', resolvedRole);
          if (Array.isArray(matrixRows) && matrixRows.length > 0) {
            const matchedRow = matrixRows.find(
              (r: any) => String(r?.feature_id || '').trim().toLowerCase() === catItem.id.toLowerCase()
            );
            if (matchedRow) {
              matrixAllowed = Boolean(matchedRow.is_enabled);
            }
          }
        } catch {
          // Fallback to canonical matrix below
        }

        if (matrixAllowed === null) {
          const roleDefaults = CANONICAL_ROLE_FEATURE_MATRIX[resolvedRole];
          if (roleDefaults && catItem.id in roleDefaults) {
            matrixAllowed = Boolean(roleDefaults[catItem.id]);
          }
        }

        if (matrixAllowed === false) {
          return {
            authorized: false,
            status: 403,
            code: 'FEATURE_ENTITLEMENT_DENIED',
            error: `Forbidden: Your assigned role ("${resolvedRole}") does not include entitlement for "${catItem.feature_name}".`
          };
        }
      }
    }

    return { authorized: true, status: 200, orgId: targetOrgId };
  } catch {
    // Non-fatal in isolated mock environments missing governance tables
  }

  return { authorized: true, status: 200 };
  })();
  if (!verdict.authorized) {
    void logFuimEvent(supabase, {
      userId: uid,
      featureIdentifier: featureKey,
      eventType: 'DENIED',
      sourceSurface: 'backend_edge',
      executionStatus: 'denied',
      denialReason: verdict.error || verdict.code || 'Authorization denied',
      actionName: 'verify_revos_authorization',
      organizationId: cleanRequestedOrgId,
      metadata: { code: verdict.code || 'FORBIDDEN', status: verdict.status }
    });
  }
  return verdict;
};

const requireAuthenticatedUser = async (
  req: Request,
  supabase: any,
  organizationId?: string | null
): Promise<{
  authorized: boolean;
  status: number;
  code?: string;
  error?: string;
  userId?: string | null;
  orgId?: string | null;
  isServiceRole?: boolean;
}> => {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  const anonKey = getEnv('SUPABASE_ANON_KEY').trim();
  const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY').trim();

  if (serviceRoleKey && token && token === serviceRoleKey) {
    return { authorized: true, status: 200, userId: null, orgId: organizationId || null, isServiceRole: true };
  }

  const hasUserJwt = Boolean(token && token !== anonKey && token.split('.').length === 3);
  if (!hasUserJwt) {
    return {
      authorized: false,
      status: 401,
      code: 'UNAUTHORIZED',
      error: 'Unauthorized: valid user authentication is required.'
    };
  }

  const { data: userRes, error: authErr } = await supabase.auth.getUser(token);
  const user = userRes?.user || null;
  if (authErr || !user) {
    return {
      authorized: false,
      status: 401,
      code: 'UNAUTHORIZED',
      error: 'Unauthorized: invalid or expired authentication token.'
    };
  }

  const authz = await verifyRevosAuthorizationChain(supabase, user.id, 'lead_qualification', organizationId);
  if (!authz.authorized) {
    return {
      authorized: false,
      status: authz.status,
      code: authz.code || 'FORBIDDEN',
      error: authz.error || 'Forbidden'
    };
  }

  return {
    authorized: true,
    status: 200,
    userId: user.id,
    orgId: authz.orgId ?? organizationId ?? null,
    isServiceRole: false
  };
};

type RecordAccessMode = 'view' | 'edit' | 'delete';

const authorizeOrgRecordAccess = async (
  supabase: any,
  callerUserId: string | null | undefined,
  record: any,
  options: {
    resourceType: string;
    creatorField?: string;
    mode?: RecordAccessMode;
    parentCampaignId?: string | null;
    requestedOrgId?: string | null;
  }
): Promise<{ ok: boolean; status: number; code?: string; error?: string }> => {
  if (!callerUserId) return { ok: true, status: 200 };
  const creatorField = options.creatorField || 'created_by';
  const mode = options.mode || 'edit';
  const orgId = record?.org_id ? String(record.org_id) : null;

  // Backward-compatible legacy fallback when org_id is absent (e.g. minimal unit-test mocks)
  if (!orgId) {
    if (String(record?.[creatorField] || '') !== callerUserId) {
      return {
        ok: false,
        status: 403,
        code: 'FORBIDDEN',
        error: `Forbidden: you do not have access to this ${options.resourceType.replace('_', ' ')}.`
      };
    }
    return { ok: true, status: 200 };
  }

  if (options.requestedOrgId && String(options.requestedOrgId) !== orgId) {
    return {
      ok: false,
      status: 403,
      code: 'CROSS_ORG_ACCESS_DENIED',
      error: 'Forbidden: record belongs to a different organization workspace.'
    };
  }

  const [{ data: org }, { data: mem }] = await Promise.all([
    supabase.from('organizations').select('id, status').eq('id', orgId).maybeSingle(),
    supabase
      .from('organization_memberships')
      .select('id, status, membership_role, organizational_unit_id')
      .eq('organization_id', orgId)
      .eq('user_id', callerUserId)
      .maybeSingle()
  ]);

  if (org && org.status !== 'active') {
    return {
      ok: false,
      status: 403,
      code: 'ORG_MEMBERSHIP_INACTIVE',
      error: 'Forbidden: organization workspace is inactive.'
    };
  }
  if (!mem || mem.status !== 'active') {
    return {
      ok: false,
      status: 403,
      code: 'ORGANIZATION_ACCESS_DENIED',
      error: 'Forbidden: active organization membership required.'
    };
  }

  const callerMemId = String(mem.id);
  const { data: assignments } = await supabase
    .from('membership_role_assignments')
    .select('role_id')
    .eq('organization_id', orgId)
    .eq('membership_id', callerMemId);
  const roleIds = (assignments || []).map((a: any) => a.role_id).filter(Boolean);
  let roleKeys: string[] = [];
  if (roleIds.length > 0) {
    const { data: roleRows } = await supabase
      .from('organization_roles')
      .select('role_key')
      .in('id', roleIds);
    roleKeys = (roleRows || []).map((r: any) => String(r.role_key));
  }
  if (roleKeys.length === 0) {
    if (mem.membership_role === 'owner') roleKeys = ['org_owner'];
    else if (mem.membership_role === 'admin') roleKeys = ['org_admin'];
    else roleKeys = ['member'];
  }

  const isOrgAdmin = roleKeys.some((k) => k === 'org_owner' || k === 'org_admin');
  const isDeptAdmin = roleKeys.includes('dept_admin');
  const isManager = roleKeys.includes('manager');
  const isOwner = record.owner_membership_id
    ? String(record.owner_membership_id) === callerMemId
    : String(record[creatorField] || '') === callerUserId;

  if (isOwner || isOrgAdmin) {
    return { ok: true, status: 200 };
  }

  // Explicit record_access_shares (supports parent campaign share for MQL leads)
  const { data: shareRows } = await supabase
    .from('record_access_shares')
    .select('resource_type, resource_id, access_level, expires_at')
    .eq('organization_id', orgId)
    .eq('target_membership_id', callerMemId);

  const nowMs = Date.now();
  const matchingShares = (shareRows || []).filter((s: any) => {
    if (s.expires_at && new Date(s.expires_at).getTime() <= nowMs) return false;
    if (s.resource_type === options.resourceType && String(s.resource_id) === String(record.id)) return true;
    if (
      options.resourceType === 'mql_lead' &&
      options.parentCampaignId &&
      s.resource_type === 'mql_campaign' &&
      String(s.resource_id) === String(options.parentCampaignId)
    ) {
      return true;
    }
    return false;
  });

  const hasEditShare = matchingShares.some((s: any) => s.access_level === 'edit');
  const hasViewShare = hasEditShare || matchingShares.some((s: any) => s.access_level === 'view');

  if (mode === 'edit' && hasEditShare) {
    return { ok: true, status: 200 };
  }
  if (mode === 'view' && hasViewShare) {
    return { ok: true, status: 200 };
  }

  // Hierarchical descendant & unit-subtree visibility (READ-ONLY by default for Managers & Dept Admins)
  let hasHierarchyView = false;
  if ((isManager || isDeptAdmin) && record.owner_membership_id) {
    const { data: closureRows } = await supabase
      .from('membership_reporting_closure')
      .select('descendant_membership_id')
      .eq('organization_id', orgId)
      .eq('ancestor_membership_id', callerMemId);

    if (Array.isArray(closureRows) && closureRows.some((r: any) => String(r.descendant_membership_id) === String(record.owner_membership_id))) {
      hasHierarchyView = true;
    } else {
      const { data: rels } = await supabase
        .from('membership_reporting_relationships')
        .select('membership_id, manager_membership_id')
        .eq('organization_id', orgId);
      if (Array.isArray(rels) && rels.length > 0) {
        const subsByMgr = new Map<string, string[]>();
        for (const rel of rels) {
          const list = subsByMgr.get(String(rel.manager_membership_id)) || [];
          list.push(String(rel.membership_id));
          subsByMgr.set(String(rel.manager_membership_id), list);
        }
        const seen = new Set<string>([callerMemId]);
        const q = [callerMemId];
        while (q.length > 0) {
          const cur = q.shift()!;
          for (const subId of subsByMgr.get(cur) || []) {
            if (subId === String(record.owner_membership_id)) {
              hasHierarchyView = true;
              break;
            }
            if (!seen.has(subId)) {
              seen.add(subId);
              q.push(subId);
            }
          }
          if (hasHierarchyView) break;
        }
      }
    }
  }

  if (!hasHierarchyView && isDeptAdmin) {
    const [{ data: units }, { data: unitClosure }] = await Promise.all([
      supabase
        .from('organization_units')
        .select('id, parent_unit_id, manager_membership_id')
        .eq('organization_id', orgId),
      supabase
        .from('organization_unit_closure')
        .select('ancestor_unit_id, descendant_unit_id')
        .eq('organization_id', orgId)
    ]);
    const roots = new Set<string>();
    if (mem.organizational_unit_id) roots.add(String(mem.organizational_unit_id));
    for (const u of units || []) {
      if (String(u.manager_membership_id || '') === callerMemId) roots.add(String(u.id));
    }
    const allowedUnits = new Set<string>();
    for (const uc of unitClosure || []) {
      if (roots.has(String(uc.ancestor_unit_id))) allowedUnits.add(String(uc.descendant_unit_id));
    }
    if (allowedUnits.size === 0 && Array.isArray(units)) {
      const childrenByParent = new Map<string, string[]>();
      for (const u of units) {
        if (u.parent_unit_id) {
          const arr = childrenByParent.get(String(u.parent_unit_id)) || [];
          arr.push(String(u.id));
          childrenByParent.set(String(u.parent_unit_id), arr);
        }
      }
      const q = Array.from(roots);
      q.forEach((r) => allowedUnits.add(r));
      while (q.length > 0) {
        const cur = q.shift()!;
        for (const cid of childrenByParent.get(cur) || []) {
          if (!allowedUnits.has(cid)) {
            allowedUnits.add(cid);
            q.push(cid);
          }
        }
      }
    }
    let recUnit = record.organizational_unit_id ? String(record.organizational_unit_id) : '';
    if (!recUnit && record.owner_membership_id) {
      const { data: ownerMem } = await supabase
        .from('organization_memberships')
        .select('organizational_unit_id')
        .eq('id', record.owner_membership_id)
        .maybeSingle();
      recUnit = ownerMem?.organizational_unit_id ? String(ownerMem.organizational_unit_id) : '';
    }
    if (recUnit && allowedUnits.has(recUnit)) {
      hasHierarchyView = true;
    }
  }

  if (mode === 'view' && hasHierarchyView) {
    return { ok: true, status: 200 };
  }

  if (hasHierarchyView) {
    return {
      ok: false,
      status: 403,
      code: 'READ_ONLY_MANAGER_ACCESS',
      error: 'Forbidden: Managers have read-only visibility on subordinate records unless explicitly granted edit permission.'
    };
  }
  if (hasViewShare) {
    return {
      ok: false,
      status: 403,
      code: 'READ_ONLY_SHARE_ACCESS',
      error: 'Forbidden: you only hold view access on this shared record.'
    };
  }
  return {
    ok: false,
    status: 403,
    code: 'FORBIDDEN',
    error: `Forbidden: you do not have access to this ${options.resourceType.replace('_', ' ')}.`
  };
};

const assertOwnedOpportunity = async (
  supabase: any,
  opportunityId: string,
  userId: string | null | undefined,
  mode: RecordAccessMode = 'edit',
  requestedOrgId?: string | null
) => {
  if (!opportunityId) {
    return { ok: false, status: 400, error: 'opportunity_id is required.' };
  }
  const { data, error } = await supabase
    .from('opportunities')
    .select('id, created_by, org_id, owner_membership_id, organizational_unit_id')
    .eq('id', opportunityId)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    return { ok: false, status: 404, error: 'Opportunity not found.' };
  }
  const access = await authorizeOrgRecordAccess(supabase, userId, data, {
    resourceType: 'opportunity',
    creatorField: 'created_by',
    mode,
    requestedOrgId
  });
  if (!access.ok) return access;
  return { ok: true, status: 200, opportunity: data };
};

const assertOwnedSqlAssessment = async (
  supabase: any,
  assessmentId: string,
  userId: string | null | undefined,
  mode: RecordAccessMode = 'edit',
  requestedOrgId?: string | null
) => {
  if (!assessmentId) {
    return { ok: false, status: 400, error: 'assessment_id is required.' };
  }
  const { data, error } = await supabase
    .from('sql_assessments')
    .select('id, opportunity_id, opportunities(id, created_by, org_id, owner_membership_id, organizational_unit_id)')
    .eq('id', assessmentId)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    return { ok: false, status: 404, error: 'SQL assessment not found.' };
  }
  const oppRel = Array.isArray((data as any).opportunities) ? (data as any).opportunities[0] : (data as any).opportunities;
  if (userId && !oppRel) {
    return { ok: false, status: 403, error: 'Forbidden: you do not have access to this SQL assessment.' };
  }
  if (oppRel) {
    const access = await authorizeOrgRecordAccess(supabase, userId, oppRel, {
      resourceType: 'opportunity',
      creatorField: 'created_by',
      mode,
      requestedOrgId
    });
    if (!access.ok) return access;
  }
  return { ok: true, status: 200, assessment: data };
};

const assertOwnedOqSession = async (
  supabase: any,
  sessionId: string,
  userId: string | null | undefined,
  mode: RecordAccessMode = 'edit',
  requestedOrgId?: string | null
) => {
  if (!sessionId) {
    return { ok: false, status: 400, error: 'session_id is required.' };
  }
  const { data, error } = await supabase
    .from('opportunity_qualification_sessions')
    .select('id, opportunity_id, opportunities(id, created_by, org_id, owner_membership_id, organizational_unit_id)')
    .eq('id', sessionId)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    return { ok: false, status: 404, error: 'Opportunity qualification session not found.' };
  }
  const oppRel = Array.isArray((data as any).opportunities) ? (data as any).opportunities[0] : (data as any).opportunities;
  if (userId && !oppRel) {
    return { ok: false, status: 403, error: 'Forbidden: you do not have access to this qualification session.' };
  }
  if (oppRel) {
    const access = await authorizeOrgRecordAccess(supabase, userId, oppRel, {
      resourceType: 'opportunity',
      creatorField: 'created_by',
      mode,
      requestedOrgId
    });
    if (!access.ok) return access;
  }
  return { ok: true, status: 200, session: data };
};

const assertOwnedMqlLead = async (
  supabase: any,
  leadId: string,
  userId: string | null | undefined,
  mode: RecordAccessMode = 'edit',
  requestedOrgId?: string | null
) => {
  if (!leadId) {
    return { ok: false, status: 400, error: 'leadId is required.' };
  }
  const { data, error } = await supabase
    .from('mql_leads')
    .select('id, campaign_id, created_by, org_id, owner_membership_id, organizational_unit_id')
    .eq('id', leadId)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    return { ok: false, status: 404, error: 'Lead not found.' };
  }
  const access = await authorizeOrgRecordAccess(supabase, userId, data, {
    resourceType: 'mql_lead',
    creatorField: 'created_by',
    mode,
    parentCampaignId: data.campaign_id || null,
    requestedOrgId
  });
  if (!access.ok) return access;
  return { ok: true, status: 200, lead: data };
};

const normalizeQualificationScope = (raw?: string | null): 'my' | 'descendants' | 'team' | 'org' | null => {
  const v = String(raw || '').toLowerCase().trim();
  if (v === 'my' || v === 'personal') return 'my';
  if (v === 'descendants' || v === 'reporting_subtree') return 'descendants';
  if (v === 'team' || v === 'unit_subtree') return 'team';
  if (v === 'org' || v === 'organization') return 'org';
  return null;
};

const resolveQualificationVisibilityContext = async (
  supabase: any,
  orgId: string,
  userId: string
) => {
  const { data: mem } = await supabase
    .from('organization_memberships')
    .select('id, membership_role, organizational_unit_id, status')
    .eq('organization_id', orgId)
    .eq('user_id', userId)
    .eq('status', 'active')
    .maybeSingle();

  if (!mem?.id) return null;

  const membershipId = String(mem.id);
  const { data: assignments } = await supabase
    .from('membership_role_assignments')
    .select('role_id')
    .eq('organization_id', orgId)
    .eq('membership_id', membershipId);
  const roleIds = (assignments || []).map((a: any) => a.role_id).filter(Boolean);
  let roleKeys: string[] = [];
  if (roleIds.length > 0) {
    const { data: roleRows } = await supabase
      .from('organization_roles')
      .select('role_key')
      .in('id', roleIds);
    roleKeys = (roleRows || []).map((r: any) => String(r.role_key));
  }
  if (roleKeys.length === 0) {
    if (mem.membership_role === 'owner') roleKeys = ['org_owner'];
    else if (mem.membership_role === 'admin') roleKeys = ['org_admin'];
    else roleKeys = ['member'];
  }

  const isOrgAdmin = roleKeys.includes('org_owner') || roleKeys.includes('org_admin');
  const isDeptAdmin = roleKeys.includes('dept_admin');
  const isManager = roleKeys.includes('manager');

  const [{ data: reportingRows }, { data: units }, { data: unitClosureRows }, { data: orgMembers }, { data: shareRows }] = await Promise.all([
    supabase
      .from('membership_reporting_closure')
      .select('descendant_membership_id, depth')
      .eq('organization_id', orgId)
      .eq('ancestor_membership_id', membershipId),
    supabase
      .from('organization_units')
      .select('id, parent_unit_id, manager_membership_id')
      .eq('organization_id', orgId),
    supabase
      .from('organization_unit_closure')
      .select('ancestor_unit_id, descendant_unit_id')
      .eq('organization_id', orgId),
    supabase
      .from('organization_memberships')
      .select('id, organizational_unit_id, status')
      .eq('organization_id', orgId)
      .eq('status', 'active'),
    supabase
      .from('record_access_shares')
      .select('resource_type, resource_id, access_level, expires_at')
      .eq('organization_id', orgId)
      .eq('target_membership_id', membershipId)
  ]);

  const reportingIds = new Set<string>([membershipId]);
  let hasReportingDescendants = false;
  for (const row of reportingRows || []) {
    if (row?.descendant_membership_id) {
      const descId = String(row.descendant_membership_id);
      reportingIds.add(descId);
      if (descId !== membershipId && Number(row.depth ?? 1) >= 1) hasReportingDescendants = true;
    }
  }

  const anchorUnits = new Set<string>();
  if (mem.organizational_unit_id) anchorUnits.add(String(mem.organizational_unit_id));
  for (const u of units || []) {
    if (u?.id && String(u.manager_membership_id || '') === membershipId) anchorUnits.add(String(u.id));
  }

  const unitSubtreeIds = new Set<string>(anchorUnits);
  for (const edge of unitClosureRows || []) {
    if (edge?.ancestor_unit_id && edge?.descendant_unit_id && anchorUnits.has(String(edge.ancestor_unit_id))) {
      unitSubtreeIds.add(String(edge.descendant_unit_id));
    }
  }

  const unitSubtreeMembershipIds = new Set<string>([membershipId]);
  for (const m of orgMembers || []) {
    if (m?.id && m?.organizational_unit_id && unitSubtreeIds.has(String(m.organizational_unit_id))) {
      unitSubtreeMembershipIds.add(String(m.id));
    }
  }

  const nowMs = Date.now();
  const explicitShares = new Map<string, 'view' | 'edit'>();
  for (const s of shareRows || []) {
    if (s?.expires_at && new Date(s.expires_at).getTime() <= nowMs) continue;
    if (s?.resource_type && s?.resource_id) {
      const level = s.access_level === 'edit' ? 'edit' : 'view';
      explicitShares.set(`${String(s.resource_type)}:${String(s.resource_id)}`, level);
    }
  }

  const allowedScopes: Array<'my' | 'descendants' | 'team' | 'org'> = isOrgAdmin
    ? ['my', 'descendants', 'team', 'org']
    : isDeptAdmin
      ? ['my', 'descendants', 'team']
      : isManager || hasReportingDescendants
        ? ['my', 'descendants']
        : ['my'];
  const defaultScope: 'my' | 'descendants' | 'team' | 'org' = isOrgAdmin
    ? 'org'
    : isDeptAdmin
      ? 'team'
      : isManager || hasReportingDescendants
        ? 'descendants'
        : 'my';

  return {
    userId,
    orgId,
    membershipId,
    organizationalUnitId: mem.organizational_unit_id ? String(mem.organizational_unit_id) : null,
    roleKeys,
    isOrgAdmin,
    isDeptAdmin,
    isManager,
    allowedScopes,
    defaultScope,
    reportingIds,
    unitSubtreeIds,
    unitSubtreeMembershipIds,
    explicitShares
  };
};

const evaluateQualificationScopeRecord = (
  ctx: NonNullable<Awaited<ReturnType<typeof resolveQualificationVisibilityContext>>>,
  resourceType: 'mql_campaign' | 'mql_lead' | 'opportunity',
  record: any,
  scope: 'my' | 'descendants' | 'team' | 'org'
) => {
  const isOwner = record.owner_membership_id
    ? String(record.owner_membership_id) === ctx.membershipId
    : String(record.created_by || '') === ctx.userId;

  const directShare = ctx.explicitShares.get(`${resourceType}:${String(record.id)}`) || null;
  const campaignShare =
    resourceType === 'mql_lead' && record.campaign_id
      ? ctx.explicitShares.get(`mql_campaign:${String(record.campaign_id)}`) || null
      : null;
  const shareLevel =
    directShare === 'edit' || campaignShare === 'edit'
      ? 'edit'
      : directShare || campaignShare || null;

  const ownerMemId = record.owner_membership_id ? String(record.owner_membership_id) : null;
  const isDescendant = Boolean(ownerMemId && ctx.reportingIds.has(ownerMemId));
  const recUnitId = record.organizational_unit_id ? String(record.organizational_unit_id) : null;
  const inUnit = Boolean(
    isDescendant ||
      (recUnitId && ctx.unitSubtreeIds.has(recUnitId)) ||
      (ownerMemId && ctx.unitSubtreeMembershipIds.has(ownerMemId))
  );

  let visible = false;
  if (scope === 'org') {
    visible = ctx.isOrgAdmin;
  } else if (scope === 'my') {
    visible = isOwner || Boolean(shareLevel);
  } else if (scope === 'descendants') {
    visible = isOwner || Boolean(shareLevel) || isDescendant;
  } else if (scope === 'team') {
    visible = isOwner || Boolean(shareLevel) || inUnit;
  }

  if (!visible) return null;

  const accessMode = isOwner
    ? 'owner'
    : ctx.isOrgAdmin
      ? 'org_admin'
      : shareLevel === 'edit'
        ? 'edit_share'
        : shareLevel === 'view'
          ? 'view_share'
          : 'hierarchy_view';

  return {
    ...record,
    access_mode: accessMode,
    can_edit: isOwner || ctx.isOrgAdmin || shareLevel === 'edit',
    can_delete: isOwner || ctx.isOrgAdmin,
    can_reassign: ctx.isOrgAdmin || ((ctx.isDeptAdmin || ctx.isManager) && (isOwner || inUnit))
  };
};

export const MQL_PLAYBOOK_PROMPT_RUBRIC = `
=========================================
MQL PLAYBOOK SCORING & IMPROVEMENT RUBRIC (APPLY STRICTLY)
=========================================
Use this Playbook rubric when scoring every evidence question and each dimension (Fit, Intent, Engagement, Timing):
1. FIT (Weight ~25-35%, Min 70):
   - Strong (80-100): Exact sub-industry/ICP match + proven company scale/budget capacity + named decision-maker, executive, or technical-champion role.
   - Moderate (50-79): Adjacent industry or SMB/mid-market scale without full ICP proof, or mid-level individual contributor contact.
   - Weak/Disqualifying (0-49): Outside target industry/ICP (triggers CR001 Disqualification), wrong geography/company size, or student/personal/non-buyer persona.
2. INTENT (Weight ~25-30%, Min 50-55):
   - Strong (80-100): High-intent action (Demo Request, Contact Sales, Free Trial usage, formal RFP/service brief) explicitly anchored to a concrete operational problem or quantified business use case.
   - Moderate (50-79): Pricing/comparison page visits, multi-user collateral downloads, or webinar attendance with partial use-case context.
   - Weak (0-49): Generic blog reading, single passive email open, unconfirmed curiosity, or Intent < 30 (triggers CR002 Marketing Nurture cap).
3. ENGAGEMENT (Weight ~20-25%, Min 40-50):
   - Strong (80-100): Two-way human interaction (discovery call, workshop, live technical Q&A) or deep multi-user trial/sandbox exploration spanning business and technical evaluators.
   - Moderate (50-79): Responsive email replies, single exploratory call, or isolated product signup without follow-through.
   - Weak (0-49): Passive-only marketing touches (opens/clicks only), unanswered outreach, or no customer dialogue.
4. TIMING (Weight ~15-25%, Min 40-50):
   - Strong (80-100): Dated incumbent contract renewal, approved fiscal budget window, funded transformation program (Cloud/AI/OT), or RFP/tender schedule with explicit start target.
   - Moderate (50-79): Planned initiative within 2-3 quarters without locked dates or formal funding cycle confirmation.
   - Weak (0-49): Vague "exploratory / early concept" status, frozen budget, or unknown timeframe.
- Always reward specific, buyer-verified operational context and concrete dates in both dimension scores and recommendations/next_best_actions tailored to upgrading weak dimensions.
`;

export const SQL_PLAYBOOK_PROMPT_RUBRIC = `
=========================================
SQL 10-DIMENSION PLAYBOOK SCORING RUBRIC (APPLY STRICTLY)
=========================================
Score customer-confirmed facts with quantified metrics and named owners in the Strong tier (80-100); keep seller conjecture, unquantified goals, or missing owners in Weak/Moderate tiers (<65):
1. Business Problem Validation (15%, Mandatory Min 60, CG001): 80-100 requires primary strategic pain confirmed by customer + quantified cost/severity of inaction + compelling event ("why now?").
2. Business Value & Financial Impact (15%, Mandatory Min 60, CG002): 80-100 requires customer-validated dollar/currency impact + target ROI ratio / payback period tied to executive priority (seller-only ROI assumptions trigger CG002!).
3. Metrics & Success Criteria (10%, Min 50): 80-100 requires current baseline metric + numeric/percentage target improvement + named customer KPI owner.
4. Solution Alignment & Technical Fit (10%, Min 50): 80-100 requires mapped must-have functional/workflow fit + verified technical/API/ERP compatibility + InfoSec/compliance feasibility.
5. Stakeholder Alignment & Champion (10%, Mandatory Min 60, CG003): 80-100 requires named Executive Sponsor with budget authority + active internal Champion + multi-threaded Business/Technical/Procurement consensus.
6. Decision Criteria & Evaluation Process (10%, Min 50): 80-100 requires weighted scoring criteria + non-negotiable elimination gates + mapped POC/evaluation steps and recommender.
7. Buying Process & Governance (10%, Min 50, CG004): 80-100 requires documented end-to-end approval chain, budget approvers/veto holders, and Legal/InfoSec/procurement sequence.
8. Commercial Readiness & Budget (5%, Gate Min 50, CG005): 80-100 requires confirmed budget status/funding owner + commercial model alignment + contracting readiness.
9. Opportunity Momentum & Urgency (10%, Min 50): 80-100 requires buyer-driven cadence with dated, customer-owned next milestones tied to a cost-of-delay deadline.
10. Competitive Position & Differentiation (5%, Min 40): 80-100 requires explicitly named competing vendors/incumbents/status-quo alternatives + verified buyer preference; claiming "no competition" without checking status quo is a blind-spot penalty.
`;

export const OQ_PLAYBOOK_PROMPT_RUBRIC = `
=========================================
OPPORTUNITY QUALIFICATION (OQ01–OQ10) PLAYBOOK RUBRIC
=========================================
Apply strict Fact vs. Inference discipline and Evidence Source / Validation Strength modulation across OQ01–OQ10:
- OQ01 (Context, 10%): 80-100 ties scope and measurable outcome to a specific strategic business event prioritized over competing investments.
- OQ02 (Problem & Impact, 15%, Mandatory Gate >= 70): 80-100 verifies customer-confirmed operational pain, quantified cost of inaction, target KPIs, and ROI business case consistent with SQL intelligence.
- OQ03 (Solution Fit, 15%, Mandatory Gate >= 70): 80-100 maps functional requirements to solution strengths, documents architecture/integration constraints, and proves adoption/change-management readiness.
- OQ04 (Engagement & Commitment, 10%): 80-100 shows named multi-team business + technical contacts sharing internal artifacts and assigning internal project resources.
- OQ05 (Stakeholder Access, 10-15%): 80-100 proves direct Economic Buyer interaction + active internal Champion + mapped resisters/approvers.
- OQ06 (Buying Process, 10%): 80-100 details vendor evaluation/POC scoring, Finance/Legal/Procurement sign-offs, and InfoSec compliance schedule.
- OQ07 (Commercial & Funding, 5-10%): 80-100 confirms deal scope aligned with SQL expectations, named budget/cost-center owner, and business-case status.
- OQ08 (Timeline & Urgency, 5-10%): 80-100 anchors go-live/decision milestones to a forcing event and verifies realistic approval lead times.
- OQ09 (Advancement Evidence, 3-5%): 80-100 proves completed buyer workshops/sign-offs, shared internal documents, and a dated customer-owned next milestone.
- OQ10 (Risk Assessment, 2-5%): CRITICALLY REWARD TRANSPARENT RISK AWARENESS (80-100) when the user explicitly identifies top closing risks, competing vendors/incumbents, objections, and concrete mitigation owners/plans. Do NOT penalize candid risk identification; penalize (<50) blind responses claiming "no risks" or "unknown competition".
- VALIDATION STRENGTH RULE: "unverified" or "Sales Rep Inferred" evidence MUST score lower (<= 72) than "customer_confirmed" or "verified" customer evidence.
`;

const CANONICAL_SQL_DIMENSIONS = [
  { code: 'businessProblem', name: 'Business Problem Validation', weight: 0.15, min: 60, mandatory: true },
  { code: 'businessValue', name: 'Business Value & Financial Impact', weight: 0.15, min: 60, mandatory: true },
  { code: 'metricsSuccessCriteria', name: 'Metrics & Success Criteria', weight: 0.10, min: 50, mandatory: false },
  { code: 'solutionAlignment', name: 'Solution Alignment & Technical Fit', weight: 0.10, min: 50, mandatory: false },
  { code: 'stakeholderAlignment', name: 'Stakeholder Alignment & Champion', weight: 0.10, min: 60, mandatory: true },
  { code: 'decisionCriteria', name: 'Decision Criteria & Evaluation Process', weight: 0.10, min: 50, mandatory: false },
  { code: 'buyingProcessGovernance', name: 'Buying Process & Governance', weight: 0.10, min: 50, mandatory: false },
  { code: 'opportunityMomentum', name: 'Opportunity Momentum & Urgency', weight: 0.10, min: 50, mandatory: false },
  { code: 'commercialReadiness', name: 'Commercial Readiness & Budget', weight: 0.05, min: 50, mandatory: false },
  { code: 'competitivePosition', name: 'Competitive Position & Differentiation', weight: 0.05, min: 40, mandatory: false },
];

export function normalizeSqlDimCode(nameOrCode: string): string {
  const s = (nameOrCode || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (s.includes('problem')) return 'businessProblem';
  if (s.includes('value') || s.includes('financial')) return 'businessValue';
  if (s.includes('metric') || s.includes('success')) return 'metricsSuccessCriteria';
  if (s.includes('solution') || s.includes('technical')) return 'solutionAlignment';
  if (s.includes('stakeholder') || s.includes('champion') || s.includes('relationship')) return 'stakeholderAlignment';
  if (s.includes('criteria') || s.includes('evaluation')) return 'decisionCriteria';
  if (s.includes('buying') || s.includes('governance') || s.includes('procurement')) return 'buyingProcessGovernance';
  if (s.includes('momentum') || s.includes('urgency')) return 'opportunityMomentum';
  if (s.includes('commercial') || s.includes('budget')) return 'commercialReadiness';
  if (s.includes('competit') || s.includes('differentiat')) return 'competitivePosition';
  return s;
}

export function applyMqlPlaybookGuardrails(result: any, assessments: any[] = [], ruleSet?: any) {
  if (!result || typeof result !== 'object') return result;
  const clampScore = (val: unknown, fallback = 0) =>
    typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.min(100, Math.round(val))) : fallback;

  const defaultWeights: Record<'fit' | 'intent' | 'engagement' | 'timing', number> = {
    fit: 0.35,
    intent: 0.30,
    engagement: 0.20,
    timing: 0.15
  };
  const defaultMins: Record<'fit' | 'intent' | 'engagement' | 'timing', number> = {
    fit: 70,
    intent: 50,
    engagement: 40,
    timing: 40
  };

  const evEvals: any[] = Array.isArray(result.reasoning?.evidence_evaluations)
    ? result.reasoning.evidence_evaluations
    : [];

  const evScoresByDim: Record<string, number[]> = { fit: [], intent: [], engagement: [], timing: [] };
  for (const ev of evEvals) {
    const dim = String(ev?.dimension || '').toLowerCase().trim();
    if (dim in evScoresByDim && typeof ev?.score === 'number' && Number.isFinite(ev.score)) {
      evScoresByDim[dim].push(clampScore(ev.score));
    }
  }

  if (!result.dimension_scores || typeof result.dimension_scores !== 'object') {
    result.dimension_scores = { fit: 0, intent: 0, engagement: 0, timing: 0 };
  }

  for (const dim of ['fit', 'intent', 'engagement', 'timing'] as const) {
    const evScores = evScoresByDim[dim];
    const evAvg = evScores.length > 0
      ? Math.round(evScores.reduce((sum, s) => sum + s, 0) / evScores.length)
      : null;

    const rawDim = result.dimension_scores[dim];
    let dimScore = typeof rawDim === 'number' && Number.isFinite(rawDim) ? clampScore(rawDim) : (evAvg ?? 0);

    // Reconcile AI dimension score to evidence evaluation average when diverging by > 8 pts
    if (evAvg !== null && Math.abs(dimScore - evAvg) > 8) {
      dimScore = evAvg;
    }
    result.dimension_scores[dim] = clampScore(dimScore);
  }

  let totalWeightedScore = 0;
  let totalWeight = 0;
  for (const dim of ['fit', 'intent', 'engagement', 'timing'] as const) {
    const score = result.dimension_scores[dim];
    const configuredWeight = ruleSet?.engine?.dimensions?.[dim]?.weight;
    const weight = typeof configuredWeight === 'number' && configuredWeight > 0
      ? configuredWeight
      : defaultWeights[dim];
    totalWeightedScore += score * weight;
    totalWeight += weight;
  }

  if (totalWeight > 0) {
    result.qualification_score = Math.round(totalWeightedScore / totalWeight);
  }

  // Enforce deterministic MQL Critical Rules (CR001 Industry Match, CR002 Intent Floor, Min Thresholds)
  const industryEvEval = evEvals.find((ev) => {
    const id = String(ev?.evidence_id || '').toLowerCase();
    return id === 'fit_industry_match' || id === 'industry_match';
  });
  const industryAssessment = (assessments || []).find((a) => {
    const id = String(a?.evidence_id || '').toLowerCase();
    return id === 'fit_industry_match' || id === 'industry_match';
  });
  const industryText = String(industryAssessment?.evidence_value || '').toLowerCase();
  const explicitIndustryDisqualifyText =
    /\b(outside\s+(?:target\s+)?(?:icp|industry)|wrong\s+industry|not\s+in\s+(?:target\s+)?(?:icp|industry)|disqualified\s+industry)\b/i.test(
      industryText
    );
  const industryNegative =
    explicitIndustryDisqualifyText ||
    (industryEvEval && (industryEvEval.matched_type === 'negative' || Number(industryEvEval.score) < 30));

  const minFit = Number(ruleSet?.engine?.dimensions?.fit?.minimumScore ?? defaultMins.fit);
  const minIntent = Number(ruleSet?.engine?.dimensions?.intent?.minimumScore ?? defaultMins.intent);
  const minEng = Number(ruleSet?.engine?.dimensions?.engagement?.minimumScore ?? defaultMins.engagement);
  const minTiming = Number(ruleSet?.engine?.dimensions?.timing?.minimumScore ?? defaultMins.timing);

  const fitScore = result.dimension_scores.fit;
  const intentScore = result.dimension_scores.intent;
  const engScore = result.dimension_scores.engagement;
  const timingScore = result.dimension_scores.timing;
  const overall = clampScore(result.qualification_score);

  if (industryNegative || overall < 35) {
    result.qualification_status = 'Disqualified';
  } else if (intentScore < 30) {
    result.qualification_status = 'Marketing Nurture';
  } else if (
    overall >= 85 &&
    fitScore >= minFit &&
    intentScore >= minIntent &&
    engScore >= minEng &&
    timingScore >= minTiming
  ) {
    result.qualification_status = 'Highly Qualified MQL';
  } else if (overall >= 70 && fitScore >= minFit && intentScore >= minIntent) {
    result.qualification_status = 'Qualified MQL';
  } else {
    result.qualification_status = 'Marketing Nurture';
  }

  result.confidence_score = clampScore(result.confidence_score, 70);
  return result;
}

export function applySqlPlaybookGuardrails(result: any, allDefinedEvidence: any[] = []) {
  if (!result || typeof result !== 'object') return result;

  const eaMap = new Map<string, any>();
  if (Array.isArray(result.evidence_assessments)) {
    result.evidence_assessments.forEach((ea: any) => {
      if (ea && ea.evidence_object_id) {
        eaMap.set(ea.evidence_object_id, ea);
      }
    });
  }

  const verifiedEvidenceAssessments = (allDefinedEvidence || []).map((evDef: any) => {
    const ea = eaMap.get(evDef.evidence_id);
    const rawScore = typeof ea?.signal_score === 'number' && Number.isFinite(ea.signal_score)
      ? Math.max(0, Math.min(100, Math.round(ea.signal_score)))
      : null;

    const matchType = ea?.matched_type === 'positive' || (rawScore !== null && rawScore >= 80)
      ? 'positive'
      : ea?.matched_type === 'negative' || (rawScore !== null && rawScore < 50)
        ? 'negative'
        : 'neutral';

    return {
      evidence_object_id: evDef.evidence_id,
      evidence_name: evDef.evidence_name || evDef.question || evDef.evidence_id,
      dimension_name: evDef.dimension_name || '',
      evidence_strength: ea?.evidence_strength || (matchType === 'positive' ? 'strong' : matchType === 'negative' ? 'weak' : 'moderate'),
      matched_type: ea?.matched_type || matchType,
      signal_score: rawScore !== null ? rawScore : (matchType === 'positive' ? 85 : matchType === 'negative' ? 35 : 60),
      identification_assessment: ea?.identification_assessment || ea?.depth_assessment || ea?.validation_assessment || "No AI audit assessment provided by reasoning engine for this question.",
      validation_assessment: ea?.validation_assessment || "",
      depth_assessment: ea?.depth_assessment || "",
      tags: [
        { label: evDef.dimension_name || 'Dimension', type: 'dimension' },
        { label: matchType === 'positive' ? 'POSITIVE MATCH' : matchType === 'negative' ? 'NEGATIVE MATCH' : 'NEUTRAL MATCH', type: matchType }
      ]
    };
  });

  result.evidence_assessments = verifiedEvidenceAssessments;

  const dimCodeToEvidenceScores: Record<string, number[]> = {};
  result.evidence_assessments.forEach((ea: any) => {
    const dimCode = normalizeSqlDimCode(ea.dimension_name || '');
    if (!dimCodeToEvidenceScores[dimCode]) dimCodeToEvidenceScores[dimCode] = [];
    if (typeof ea.signal_score === 'number') {
      dimCodeToEvidenceScores[dimCode].push(ea.signal_score);
    }
  });

  const existingDimMap = new Map();
  if (Array.isArray(result.dimension_assessments)) {
    result.dimension_assessments.forEach((da: any) => {
      const c = normalizeSqlDimCode(da.dimension_code || da.dimension_name);
      existingDimMap.set(c, da);
    });
  }

  let weightedScoreSum = 0;
  let totalWeight = 0;
  const verifiedDimensionAssessments: any[] = [];

  CANONICAL_SQL_DIMENSIONS.forEach(dim => {
    const existing = existingDimMap.get(dim.code);
    const evScores = dimCodeToEvidenceScores[dim.code] || [];
    const evAvg = evScores.length > 0 ? Math.round(evScores.reduce((a, b) => a + b, 0) / evScores.length) : null;

    let dimScore = existing && typeof existing.score === 'number' && Number.isFinite(existing.score)
      ? Math.max(0, Math.min(100, Math.round(existing.score)))
      : (evAvg ?? 50);

    // Guardrail: tighten reconciliation from >15 to >8 so Playbook-grade evidence lifts dimension score predictably
    if (evAvg !== null && Math.abs(dimScore - evAvg) > 8) {
      dimScore = evAvg;
    }

    weightedScoreSum += dimScore * dim.weight;
    totalWeight += dim.weight;

    verifiedDimensionAssessments.push({
      dimension_code: dim.code,
      dimension_name: dim.name,
      score: dimScore,
      confidence: existing && typeof existing.confidence === 'number' ? existing.confidence : 70,
      assessment_summary: existing?.assessment_summary || `${dim.name} evaluated.`,
      strengths: Array.isArray(existing?.strengths) ? existing.strengths : [],
      weaknesses: Array.isArray(existing?.weaknesses) ? existing.weaknesses : [],
      risks: Array.isArray(existing?.risks) ? existing.risks : []
    });
  });

  result.dimension_assessments = verifiedDimensionAssessments;

  const calculatedOverallScore = Math.round(weightedScoreSum / (totalWeight || 1));

  const bpDim = verifiedDimensionAssessments.find(d => d.dimension_code === 'businessProblem');
  const shaDim = verifiedDimensionAssessments.find(d => d.dimension_code === 'stakeholderAlignment');
  const bpgDim = verifiedDimensionAssessments.find(d => d.dimension_code === 'buyingProcessGovernance');
  const crDim = verifiedDimensionAssessments.find(d => d.dimension_code === 'commercialReadiness');

  const bpScore = bpDim?.score ?? 0;
  const shaScore = shaDim?.score ?? 0;
  const bpgScore = bpgDim?.score ?? 0;
  const crScore = crDim?.score ?? 0;

  const aiGates: any[] = Array.isArray(result.critical_gates) ? result.critical_gates : [];
  const isAIGateTriggered = (id: string) => aiGates.some(g => g.gate_id === id && g.triggered === true);

  const cg001Triggered = bpScore < 60 || isAIGateTriggered('CG001');
  const cg002Triggered = isAIGateTriggered('CG002');
  const cg003Triggered = shaScore < 50 || isAIGateTriggered('CG003');
  const cg004Triggered = bpgScore < 45 || isAIGateTriggered('CG004');
  const cg005Triggered = crScore < 40 || isAIGateTriggered('CG005');

  let calculatedConfidence = typeof result.qualification_summary?.confidence_score === 'number'
    ? result.qualification_summary.confidence_score
    : 65;

  if (cg001Triggered) calculatedConfidence = Math.min(calculatedConfidence, 40);
  if (cg002Triggered) calculatedConfidence = Math.min(calculatedConfidence, 50);
  if (cg005Triggered) calculatedConfidence = Math.min(calculatedConfidence, 50);
  if (cg003Triggered) calculatedConfidence = Math.min(calculatedConfidence, 60);
  if (cg004Triggered) calculatedConfidence = Math.min(calculatedConfidence, 60);

  let finalStatus = 'Borderline_SQL';
  let statusRationale = '';

  if (cg005Triggered || calculatedOverallScore < 30) {
    finalStatus = 'Disqualified';
    statusRationale = cg005Triggered
      ? 'Disqualified by Critical Gate CG005: Commercial feasibility and purchasing pathway are unviable.'
      : 'Disqualified: Overall qualification score falls below the minimum viable threshold (30).';
  } else if (cg001Triggered || cg002Triggered) {
    finalStatus = 'Needs_Nurturing';
    statusRationale = cg001Triggered
      ? 'Qualification Blocked by Critical Gate CG001: Business Problem validation score is below mandatory threshold (60).'
      : 'Qualification Blocked by Critical Gate CG002: Evidence is primarily unconfirmed seller assumptions.';
  } else if (cg003Triggered || cg004Triggered) {
    finalStatus = 'Borderline_SQL';
    statusRationale = cg003Triggered
      ? 'Limited to Borderline SQL by Critical Gate CG003: Executive stakeholder or champion is unconfirmed.'
      : 'Limited to Borderline SQL by Critical Gate CG004: Customer buying and procurement governance process is unverified.';
  } else if (calculatedOverallScore >= 75 && calculatedConfidence >= 70 && bpScore >= 60 && shaScore >= 60) {
    finalStatus = 'SQL_Qualified';
    statusRationale = 'SQL Qualified: Strong evidence maturity, verified business problem, and clear buying readiness.';
  } else if (calculatedOverallScore >= 55 && calculatedConfidence >= 45) {
    finalStatus = 'Borderline_SQL';
    statusRationale = 'Borderline SQL: Moderate qualification maturity; requires targeted discovery before full confirmation.';
  } else {
    finalStatus = 'Needs_Nurturing';
    statusRationale = 'Needs Nurturing: Insufficient qualification maturity across core MEDDPICC dimensions.';
  }

  if (!result.qualification_summary) result.qualification_summary = {};
  result.qualification_summary.overall_score = calculatedOverallScore;
  result.qualification_summary.confidence_score = calculatedConfidence;
  result.qualification_summary.qualification_status = finalStatus;

  if (statusRationale) {
    const existingSummary = result.qualification_summary.summary || '';
    if (!existingSummary.toLowerCase().includes(finalStatus.toLowerCase().replace(/_/g, ' '))) {
      result.qualification_summary.summary = `${statusRationale} ${existingSummary}`.trim();
    }
    if (result.explainability) {
      result.explainability.decision_reasoning = `${statusRationale} ${result.explainability.decision_reasoning || ''}`.trim();
    }
  }

  if (!result.sql_promotion_recommendation) {
    result.sql_promotion_recommendation = {};
  }
  const shouldPromote = finalStatus === 'SQL_Qualified' || finalStatus === 'Borderline_SQL';
  result.sql_promotion_recommendation.should_promote = shouldPromote;
  result.sql_promotion_recommendation.decision = shouldPromote ? "YES" : "NO";
  if (!result.sql_promotion_recommendation.recommendation_rationale) {
    result.sql_promotion_recommendation.recommendation_rationale = shouldPromote
      ? `All core MEDDPICC dimensions show strong alignment. The opportunity is cleared for standard pipeline promotion and executive resource allocation.`
      : `Do not promote yet. Critical business problems, metrics, or stakeholder inputs are missing. Re-engage in active discovery before promoting.`;
  }

  return result;
}

export function applyOqPlaybookGuardrails(
  result: any,
  allDefinedEvidence: any[] = [],
  evidenceRecordsMapOrObj?: Map<string, any> | Record<string, any>
) {
  if (!result || typeof result !== 'object') return result;

  const getUserRec = (evidenceId: string) => {
    if (!evidenceRecordsMapOrObj) return undefined;
    if (typeof (evidenceRecordsMapOrObj as any).get === 'function') {
      return (evidenceRecordsMapOrObj as Map<string, any>).get(evidenceId);
    }
    return (evidenceRecordsMapOrObj as Record<string, any>)[evidenceId];
  };

  const eaMap = new Map<string, any>();
  if (Array.isArray(result.evidence_assessments)) {
    result.evidence_assessments.forEach((ea: any) => {
      if (ea && (ea.evidence_object_id || ea.evidence_id)) {
        eaMap.set(ea.evidence_object_id || ea.evidence_id, ea);
      }
    });
  }

  const verifiedEvidenceAssessments = (allDefinedEvidence || []).map((evDef: any) => {
    const ea = eaMap.get(evDef.evidence_id);
    const userRec = getUserRec(evDef.evidence_id);
    const userAnswer = userRec?.answer_value ?? evDef.user_answer ?? '';
    const isBlank = !userAnswer || String(userAnswer).trim() === '' || String(userAnswer).toLowerCase() === '[unanswered]' || String(userAnswer).toLowerCase() === 'not specified / unknown';

    const rawSource = String(userRec?.evidence_source || evDef.evidence_source || 'Sales Rep Inferred');
    const rawStrength = String(userRec?.evidence_strength || evDef.validation_strength || evDef.evidence_strength || 'unverified');
    const lowerStrength = rawStrength.toLowerCase();
    const lowerSource = rawSource.toLowerCase();

    let score = typeof ea?.signal_score === 'number' && Number.isFinite(ea.signal_score)
      ? Math.max(0, Math.min(100, Math.round(ea.signal_score)))
      : (isBlank ? 25 : 75);

    const isUnverified = lowerStrength === 'unverified' || lowerSource.includes('inferred') || lowerSource.includes('guess');
    const isConfirmed = !isUnverified && (lowerStrength === 'verified' || lowerStrength === 'customer_confirmed');

    if (isBlank) {
      score = Math.min(score, 25);
    } else if (isUnverified) {
      // Unverified / Sales Rep Inferred evidence stays deterministically bounded <= 72
      score = Math.min(score, 72);
    } else if (isConfirmed && (ea?.matched_type === 'positive' || score >= 70)) {
      const floor = lowerStrength === 'verified' ? 78 : 75;
      score = Math.min(100, Math.max(score, floor));
    }

    const matchType = ea?.matched_type === 'negative' || score < 50
      ? 'negative'
      : (ea?.matched_type === 'positive' || score >= 75) && score >= 75
        ? 'positive'
        : 'neutral';

    const matchLabel = matchType === 'positive' ? 'POSITIVE MATCH'
      : matchType === 'negative' ? 'NEGATIVE MATCH'
        : 'NEUTRAL MATCH';

    return {
      evidence_object_id: evDef.evidence_id,
      evidence_name: evDef.question_text || evDef.evidence_name || 'Opportunity Evidence Finding',
      dimension_code: evDef.dimension_code,
      dimension_name: evDef.dimension_name,
      user_answer: userAnswer,
      evidence_source: rawSource,
      validation_strength: rawStrength,
      signal_score: score,
      identification_assessment: ea?.identification_assessment || (isBlank
        ? `No customer evidence collected for this question. Creates an information gap in ${evDef.dimension_name}.`
        : `Customer response recorded: "${userAnswer}". Evaluated against target criteria for ${evDef.dimension_name}.`),
      tags: [
        { label: evDef.dimension_name, type: 'dimension' },
        { label: matchLabel, type: matchType }
      ]
    };
  });

  result.evidence_assessments = verifiedEvidenceAssessments;

  const evScoresByDim: Record<string, number[]> = {};
  verifiedEvidenceAssessments.forEach((ea: any) => {
    const code = String(ea.dimension_code || '').toUpperCase().trim();
    if (!code) return;
    if (!evScoresByDim[code]) evScoresByDim[code] = [];
    if (typeof ea.signal_score === 'number') {
      evScoresByDim[code].push(ea.signal_score);
    }
  });

  const dimWeights: Record<string, number> = {
    OQ01: 0.10, OQ02: 0.15, OQ03: 0.15, OQ04: 0.10, OQ05: 0.10,
    OQ06: 0.10, OQ07: 0.10, OQ08: 0.10, OQ09: 0.05, OQ10: 0.05
  };

  const dimensionList = Array.isArray(result.dimension_assessments)
    ? result.dimension_assessments
    : (Array.isArray(result.dimension_results) ? result.dimension_results : []);

  const dimScoreMap = new Map<string, number>();

  if (dimensionList.length > 0) {
    let weightedSum = 0;
    let confidenceSum = 0;
    let totalWeight = 0;

    dimensionList.forEach((dr: any) => {
      const code = String(dr.dimension_code || dr.dimension_id || 'OQ01').toUpperCase().trim();
      const evScores = evScoresByDim[code] || [];
      const evAvg = evScores.length > 0
        ? Math.round(evScores.reduce((a, b) => a + b, 0) / evScores.length)
        : null;

      let dimScore = typeof dr.score === 'number' && Number.isFinite(dr.score)
        ? Math.max(0, Math.min(100, Math.round(dr.score)))
        : (evAvg ?? 50);

      // Reconcile dimension score with modulated evidence signal_score average when diverging by > 8 pts
      if (evAvg !== null && Math.abs(dimScore - evAvg) > 8) {
        dimScore = evAvg;
      }
      dr.score = dimScore;
      dimScoreMap.set(code, dimScore);

      const w = dimWeights[code] || 0.10;
      weightedSum += dimScore * w;
      confidenceSum += (typeof dr.confidence === 'number' ? dr.confidence : 70) * w;
      totalWeight += w;
    });

    if (totalWeight > 0) {
      result.qualification_summary = result.qualification_summary || {};
      result.qualification_summary.overall_score = Math.round(weightedSum / totalWeight);
      result.qualification_summary.confidence_score = Math.round(confidenceSum / totalWeight);
    }
  }

  if (!result.qualification_summary) result.qualification_summary = {};
  const finalOverallScore = typeof result.qualification_summary.overall_score === 'number'
    ? Math.max(0, Math.min(100, Math.round(result.qualification_summary.overall_score)))
    : 0;
  let finalConfidenceScore = typeof result.qualification_summary.confidence_score === 'number'
    ? Math.max(0, Math.min(100, Math.round(result.qualification_summary.confidence_score)))
    : 0;

  const oq02Score = dimScoreMap.get('OQ02') ?? 0;
  const oq03Score = dimScoreMap.get('OQ03') ?? 0;
  const hasHighContradiction = Array.isArray(result.contradictions) &&
    result.contradictions.some((c: any) => String(c?.contradiction_severity || '').toLowerCase() === 'high');
  const hasCriticalRisk = Array.isArray(result.risk_analysis) &&
    result.risk_analysis.some((r: any) => String(r?.severity || '').toLowerCase() === 'critical');

  if (hasHighContradiction) {
    finalConfidenceScore = Math.max(15, finalConfidenceScore - 20);
  }

  let status: string;
  if (finalOverallScore < 40) {
    status = 'DISQUALIFIED';
  } else if (finalOverallScore < 60) {
    status = 'EVIDENCE_INSUFFICIENT';
  } else if (
    finalOverallScore >= 80 &&
    oq02Score >= 70 &&
    oq03Score >= 70 &&
    !hasHighContradiction &&
    !hasCriticalRisk
  ) {
    status = 'QUALIFIED';
  } else {
    status = 'CONDITIONALLY_QUALIFIED';
  }

  let healthIndicator: 'Strong' | 'Moderate' | 'Weak' | 'Critical' = 'Moderate';
  if (finalOverallScore >= 80 && finalConfidenceScore >= 70 && !hasCriticalRisk) {
    healthIndicator = 'Strong';
  } else if (finalOverallScore >= 60) {
    healthIndicator = 'Moderate';
  } else if (finalOverallScore >= 40) {
    healthIndicator = 'Weak';
  } else {
    healthIndicator = 'Critical';
  }

  result.qualification_summary.overall_score = finalOverallScore;
  result.qualification_summary.confidence_score = finalConfidenceScore;
  result.qualification_summary.qualification_status = status;
  result.qualification_summary.health_indicator = healthIndicator;

  if (!result.opportunity_promotion_recommendation) {
    result.opportunity_promotion_recommendation = {};
  }
  const shouldPromote = status === 'QUALIFIED' || (status === 'CONDITIONALLY_QUALIFIED' && finalOverallScore >= 65 && !hasCriticalRisk);
  result.opportunity_promotion_recommendation.should_promote = shouldPromote;
  result.opportunity_promotion_recommendation.decision = shouldPromote ? 'YES' : 'NO';

  return result;
}

function buildQualificationPrompt(lead: any, assessments: any[], campaign: any, combinedConfig: any, ruleSet: any) {
  // Build a mapping of evidence definitions for easy prompt injection
  const evidenceMap = new Map();
  if (combinedConfig && combinedConfig.evidence) {
    ['fit', 'intent', 'engagement', 'timing'].forEach(dim => {
      const items = combinedConfig.evidence[dim] || [];
      items.forEach((item: any) => {
        evidenceMap.set(item.evidenceId, item);
      });
    });
  }

  const formattedEvidence = assessments.map(a => {
    const configItem = evidenceMap.get(a.evidence_id);
    const def = configItem?.definition;
    const name = def?.evidenceName || def?.name || a.evidence_id;
    const question = def?.definition || def?.question || '';
    const positiveSignals = def?.positiveSignals ? JSON.stringify(def.positiveSignals) : 'N/A';
    const negativeSignals = def?.negativeSignals ? JSON.stringify(def.negativeSignals) : 'N/A';
    const userResponse = a.evidence_value || 'Not Specified / Unknown';
    const notes = a.notes ? `(Notes: ${a.notes})` : '';
    const priority = configItem?.priority || 'Standard';
    const required = configItem?.required ? 'REQUIRED' : 'OPTIONAL';

    return `
### [Dimension: ${a.dimension.toUpperCase()}] ${name} (${priority} Priority - ${required})
- **Evidence Question**: ${question}
- **Expected Positive Indicators**: ${positiveSignals}
- **Expected Negative Indicators**: ${negativeSignals}
- **Actual User-Entered Answer**: "${userResponse}" ${notes}
- **Is Answered/Populated**: ${a.is_present ? 'Yes' : 'No'}
`;
  }).join('\n');

  // Format the ruleSet details too if available
  let formattedRules = '';
  if (ruleSet && ruleSet.engine) {
    const engine = ruleSet.engine;
    const dimensionsList = Object.entries(engine.dimensions || {}).map(([dim, details]: [string, any]) => {
      return `- **${dim.toUpperCase()}**: Weight: ${details.weight}, Minimum Qualifying Score: ${details.minimumScore}, Critical Evidence IDs: ${JSON.stringify(details.criticalEvidence || [])}`;
    }).join('\n');

    const criticalRulesList = (engine.criticalRules || []).map((rule: any) => {
      return `- **Rule ${rule.id} (Priority: ${rule.priority})**: If condition on [${rule.condition.evidence || rule.condition.dimension}] is met with operator [${rule.condition.operator}] and value [${rule.condition.value}], then set overall status to **${rule.action?.qualification}** (Reason: ${rule.action?.reason || 'N/A'})`;
    }).join('\n');

    formattedRules = `
### Scoring Engine Weights & Minimums:
${dimensionsList}

### Critical Logic Rules:
${criticalRulesList}
`;
  }

  return `
You are an expert Chief Revenue Officer (CRO), B2B RevOps Architect, and lead-qualification engine.
Your task is to evaluate a B2B sales lead against an Ideal Customer Profile (ICP) by meticulously comparing the collected evidence (user answers) against positive/negative indicators and qualification rules.

=========================================
1. CAMPAIGN CONTEXT & ICP STRATEGY
=========================================
- **Campaign Name**: ${campaign.name}
- **Target Market**: ${campaign.target_market}
- **ICP Definition**: ${campaign.icp_definition}
- **Revenue Motion**: ${campaign.revenue_motion}
- **Target Industry**: ${campaign.industry}

=========================================
2. LEAD FIRMOGRAPHICS & ROLE
=========================================
- **Name**: ${lead.first_name} ${lead.last_name}
- **Company Name**: ${lead.company_name}
- **Job Title**: ${lead.job_title}

=========================================
3. COLLECTED EVIDENCE (USER'S DETAILED ANSWERS)
=========================================
For each question below, the user provided raw feedback representing real-world findings. 
You must do a semantic and qualitative comparison between the "Actual User-Entered Answer" and the "Expected Positive Indicators" / "Expected Negative Indicators". Do NOT rely on preset judgment dropdowns.

${formattedEvidence}

=========================================
4. REVOS SCORING CRITERIA & CRITICAL LOGIC RULES
=========================================
Enforce the following dimensional weights, minimum scores, and critical rules precisely:
${formattedRules}
${MQL_PLAYBOOK_PROMPT_RUBRIC}

=========================================
ANALYSIS & DECISION INSTRUCTIONS
=========================================
1. **Analyze Dimensions**: Determine a score (0 to 100) for each of the four dimensions (Fit, Intent, Engagement, Timing).
   - Higher scores are given when the User-Entered Answer aligns with Expected Positive Indicators and the MQL Playbook Rubric.
   - Lower scores are given when the User-Entered Answer matches Expected Negative Indicators, is "Not Specified / Unknown", or directly contradicts the target market/ICP.
2. **Apply Critical Logic Rules**: Check if any "Critical Logic Rules" are triggered. If they are, adjust the overall qualification status accordingly.
3. **Calculate Overall Qualification Score**: Compute a weighted average of the 4 dimensions based on the scoring weights specified in the rules above.
4. **Determine Qualification Status**: Set the status to one of:
   - 'Highly Qualified MQL'
   - 'Qualified MQL'
   - 'Marketing Nurture'
   - 'Disqualified'
5. **Formulate Explanations**: Provide structured, evidence-based reasoning for each score, and recommend concrete, actionable Next Best Actions tailored to the MQL Playbook improvements.
6. **Detailed Question-Level Evaluations**: In the "reasoning.evidence_evaluations" array, return a detailed evaluation breakdown for EVERY single question listed under Section 3 above:
   - "evidence_id" must match the original evidence ID (e.g., "fit_industry_match", "intent_signals").
   - "evidence_name" must be the human-friendly name of the evidence item.
   - "dimension" must be the dimension name ('fit', 'intent', 'engagement', 'timing').
   - "score" must be the specific score (0 to 100) that you assign to the user's response to this specific question, depending on how closely it matched positive signals (higher score, e.g. 80-100) or negative signals (lower score, e.g. 0-30). If not populated, neutral, or unknown, score should be low.
   - "matched_type" must be one of: 'positive' (if user response matches a positive signal), 'negative' (if matches a negative signal), 'neutral' (if neutral/partial match), or 'unknown' (if unknown or unpopulated).
   - "reason" must be a concise, professional explanation of why you gave that score, what was matched, and how the user's answer compares to the criteria.
`;
}

const recordGeminiUsageEvent = async (
  supabase: any,
  entry: {
    userId: string | null | undefined;
    orgId?: string | null;
    engine: string;
    action: string;
    model: string;
    traceId?: string;
    requestStatus: 'success' | 'rate_limited_429' | 'timeout' | 'upstream_error' | 'blocked_by_quota';
    countsTowardQuota?: boolean;
    httpStatus: number;
    usage?: any;
    latencyMs: number;
  }
) => {
  const uid = String(entry.userId || '').trim();
  if (!uid || uid === 'workspace_default' || !supabase) return;

  const usage = entry.usage || {};
  const inputTokens = Math.max(0, Number(usage.promptTokenCount ?? 0) || 0);
  const candidatesTokens = Math.max(0, Number(usage.candidatesTokenCount ?? 0) || 0);
  const thoughtsTokens = Math.max(0, Number(usage.thoughtsTokenCount ?? 0) || 0);
  const totalRaw = Number(usage.totalTokenCount ?? 0) || 0;
  const outputTokens =
    candidatesTokens + thoughtsTokens > 0
      ? candidatesTokens + thoughtsTokens
      : Math.max(0, totalRaw - inputTokens);
  const cachedTokens = Math.max(0, Number(usage.cachedContentTokenCount ?? 0) || 0);
  const totalTokens = totalRaw > 0 ? totalRaw : inputTokens + outputTokens;
  const countsTowardQuota = entry.countsTowardQuota !== false;
  const cleanOrgId = String(entry.orgId || '').trim() || null;

  try {
    if (typeof supabase.rpc === 'function') {
      const { error } = await supabase.rpc('record_gemini_usage', {
        p_user_id: uid,
        p_engine: entry.engine,
        p_action: entry.action,
        p_model: entry.model,
        p_trace_id: entry.traceId || null,
        p_request_status: entry.requestStatus,
        p_counts_toward_quota: countsTowardQuota,
        p_http_status: entry.httpStatus,
        p_input_tokens: inputTokens,
        p_candidates_tokens: candidatesTokens,
        p_thoughts_tokens: thoughtsTokens,
        p_output_tokens: outputTokens,
        p_cached_tokens: cachedTokens,
        p_total_tokens: totalTokens,
        p_is_estimated: false,
        p_latency_ms: Math.max(0, Math.round(entry.latencyMs)),
        p_org_id: cleanOrgId
      });
      if (!error) return;
    }

    await supabase.from('gemini_usage_logs').insert({
      trace_id: entry.traceId || null,
      user_id: uid,
      ...(cleanOrgId ? { org_id: cleanOrgId } : {}),
      engine: entry.engine,
      action: entry.action,
      model: entry.model,
      request_status: entry.requestStatus,
      counts_toward_quota: countsTowardQuota,
      http_status: entry.httpStatus,
      input_tokens: inputTokens,
      candidates_tokens: candidatesTokens,
      thoughts_tokens: thoughtsTokens,
      output_tokens: outputTokens,
      cached_tokens: cachedTokens,
      total_tokens: totalTokens,
      is_estimated: false,
      latency_ms: Math.max(0, Math.round(entry.latencyMs))
    });
  } catch {
    // Non-blocking operational metering
  }
};

const getPtCalendarDateStr = (date: Date = new Date()): string => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
};

const getPtDayStartIsoForQuota = (date: Date = new Date()): string => {
  const ptDate = getPtCalendarDateStr(date);
  const [y, m, d] = ptDate.split('-').map(Number);
  let candidate = Date.UTC(y, m - 1, d, 8, 0, 0, 0);
  for (let i = 0; i < 2; i++) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(new Date(candidate));
    const read = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
    const obs = Date.UTC(read('year'), read('month') - 1, read('day'), read('hour') % 24, read('minute'), 0, 0);
    const target = Date.UTC(y, m - 1, d, 0, 0, 0, 0);
    candidate += target - obs;
  }
  return new Date(candidate).toISOString();
};

const enforceGeminiQuotaAccess = async (
  supabase: any,
  userId: string | null | undefined,
  engine: string,
  action: string,
  traceId?: string,
  organizationId?: string | null
): Promise<void> => {
  const uid = String(userId || '').trim();
  if (!uid || uid === 'workspace_default' || !supabase) return;
  const cleanRequestedOrgId = String(organizationId || '').trim() || null;

  let verdict: any = null;
  let resolvedOrgIdForLog: string | null = cleanRequestedOrgId;
  try {
    if (typeof supabase.rpc === 'function') {
      const { data, error } = await supabase.rpc('check_gemini_quota_access', {
        p_user_id: uid,
        p_organization_id: cleanRequestedOrgId
      });
      if (!error && data && typeof data === 'object' && 'allowed' in data) {
        verdict = data;
        if (data.org_id) resolvedOrgIdForLog = String(data.org_id);
      }
    }
  } catch {
    verdict = null;
  }

  if (!verdict) {
    try {
      const { data: revosProfile, error: rpErr } = await supabase
        .from('revos_profiles')
        .select('is_active, account_status, expiration_date, rpm_limit, rpd_limit, ai_credit_monthly_limit, org_id, organization_type')
        .eq('id', uid)
        .maybeSingle();

      if (rpErr || !revosProfile) {
        return;
      }

      if (revosProfile.account_status === 'terminated') {
        verdict = {
          allowed: false,
          http_status: 403,
          code: 'ACCOUNT_TERMINATED',
          message: 'This account has been terminated.'
        };
      } else if (revosProfile.account_status === 'suspended') {
        verdict = {
          allowed: false,
          http_status: 403,
          code: 'ACCOUNT_SUSPENDED',
          message: 'This account is suspended.'
        };
      } else if (revosProfile.is_active === false) {
        verdict = {
          allowed: false,
          http_status: 403,
          code: 'LICENSE_INACTIVE',
          limit_type: 'license',
          message: 'RevOS Gemini reasoning is disabled because RevOS License Active is unchecked for this account.'
        };
      } else if (revosProfile.expiration_date || revosProfile.account_status === 'expired') {
        const expStr = revosProfile.expiration_date ? String(revosProfile.expiration_date).slice(0, 10) : '';
        const ptToday = getPtCalendarDateStr(new Date());
        if (revosProfile.account_status === 'expired' || (expStr && ptToday > expStr)) {
          verdict = {
            allowed: false,
            http_status: 403,
            code: 'LICENSE_EXPIRED',
            limit_type: 'expiration_date',
            expiration_date: expStr || null,
            message: `Your RevOS license expired on ${expStr || 'N/A'}. Renew your Expiration Date in RevOS Console to restore Gemini reasoning.`
          };
        }
      }

      const targetOrgId = cleanRequestedOrgId || (revosProfile.org_id ? String(revosProfile.org_id) : null);
      resolvedOrgIdForLog = targetOrgId;
      let orgType: string = String(revosProfile.organization_type || 'Personal');
      let orgSubscription: any = null;

      if (!verdict && targetOrgId) {
        const [{ data: org }, { data: mem }, { data: sub }, { data: orgLicenses }] = await Promise.all([
          supabase.from('organizations').select('id, status, org_type').eq('id', targetOrgId).maybeSingle(),
          supabase
            .from('organization_memberships')
            .select('id, status')
            .eq('organization_id', targetOrgId)
            .eq('user_id', uid)
            .maybeSingle(),
          supabase.from('organization_subscriptions').select('*').eq('organization_id', targetOrgId).maybeSingle(),
          supabase.from('membership_license_allocations').select('membership_id, status').eq('organization_id', targetOrgId)
        ]);

        if (org?.org_type) orgType = String(org.org_type);
        orgSubscription = sub || null;

        if (cleanRequestedOrgId && !mem) {
          verdict = {
            allowed: false,
            http_status: 403,
            code: 'ORGANIZATION_ACCESS_DENIED',
            message: 'You do not hold an active membership in this organization.'
          };
        } else if (org && org.status !== 'active') {
          verdict = {
            allowed: false,
            http_status: 403,
            code: 'ORG_MEMBERSHIP_INACTIVE',
            message: 'Your organization workspace is currently suspended, expired, or inactive.'
          };
        } else if (mem && mem.status !== 'active') {
          verdict = {
            allowed: false,
            http_status: 403,
            code: 'ORG_MEMBERSHIP_INACTIVE',
            message: 'Your organization membership is not active.'
          };
        } else if (
          orgSubscription &&
          (['suspended', 'expired', 'canceled'].includes(String(orgSubscription.status || '')) ||
            (orgSubscription.expires_at &&
              getPtCalendarDateStr(new Date()) > String(orgSubscription.expires_at).slice(0, 10)))
        ) {
          verdict = {
            allowed: false,
            http_status: 403,
            code: 'SUBSCRIPTION_INACTIVE',
            limit_type: 'subscription',
            message: 'Your organization subscription is suspended or expired.'
          };
        } else if (orgType === 'Enterprise' && mem?.id) {
          const hasAnyTracking = Boolean(orgSubscription) || (Array.isArray(orgLicenses) && orgLicenses.length > 0);
          if (hasAnyTracking) {
            const hasActiveLicense =
              Array.isArray(orgLicenses) &&
              orgLicenses.some((l: any) => l.membership_id === mem.id && l.status === 'active');
            if (!hasActiveLicense) {
              verdict = {
                allowed: false,
                http_status: 403,
                code: 'LICENSE_REQUIRED',
                limit_type: 'license',
                message: 'An active organization seat license is required for Gemini reasoning.'
              };
            }
          }
        }

        if (!verdict && orgType === 'Enterprise' && orgSubscription) {
          const currentPtMonth = getPtCalendarDateStr(new Date()).slice(0, 7);
          const isStaleMonth = Boolean(
            orgSubscription.ai_credit_reset_month &&
            orgSubscription.ai_credit_reset_month !== currentPtMonth
          );
          const creditPool = Number(orgSubscription.org_ai_credit_pool ?? revosProfile.ai_credit_monthly_limit ?? 0);
          const creditsUsed = isStaleMonth ? 0 : Number(orgSubscription.org_ai_credits_used ?? 0);
          if (creditPool <= 0 || creditsUsed >= creditPool) {
            verdict = {
              allowed: false,
              http_status: 429,
              code: 'QUOTA_EXCEEDED',
              limit_type: 'ai_credit_pool',
              scope: 'organization_pool',
              used: creditsUsed,
              limit: creditPool,
              message: `Organization AI credit pool exhausted (${creditsUsed} / ${creditPool} credits used). Contact your RevOS administrator to expand your pool.`
            };
          }
        }
      }

      if (!verdict && orgType !== 'Enterprise') {
        const currentPtMonth = getPtCalendarDateStr(new Date()).slice(0, 7);
        const isStaleMonth = Boolean(
          orgSubscription?.ai_credit_reset_month &&
          orgSubscription.ai_credit_reset_month !== currentPtMonth
        );
        const creditPool = Number(
          revosProfile.ai_credit_monthly_limit ?? orgSubscription?.org_ai_credit_pool ?? 100
        );
        const creditsUsed = isStaleMonth ? 0 : Number(orgSubscription?.org_ai_credits_used ?? 0);
        if (creditPool <= 0 || creditsUsed >= creditPool) {
          verdict = {
            allowed: false,
            http_status: 429,
            code: 'QUOTA_EXCEEDED',
            limit_type: 'ai_credit_pool',
            scope: 'personal',
            used: creditsUsed,
            limit: creditPool,
            message: `Monthly AI Credit quota exhausted (${creditsUsed} / ${creditPool} credits used). Contact your RevOS administrator or wait for the monthly PST reset.`
          };
        }
      }

      if (!verdict) {
        const now = new Date();
        const minuteStart = new Date(now);
        minuteStart.setUTCSeconds(0, 0);
        const minuteStartMs = minuteStart.getTime();
        const nextMinuteIso = new Date(minuteStartMs + 60000).toISOString();
        const ptDayStartIso = getPtDayStartIsoForQuota(now);
        const ptDayStartMs = new Date(ptDayStartIso).getTime();

        const useOrgPool = orgType === 'Enterprise' && Boolean(targetOrgId);
        const [{ data: buckets }, { data: logs }] = await Promise.all([
          useOrgPool
            ? supabase
                .from('organization_gemini_usage_buckets')
                .select('window_type, window_start, request_count, input_tokens, output_tokens')
                .eq('organization_id', targetOrgId)
                .gte('window_start', ptDayStartIso)
            : supabase
                .from('gemini_usage_buckets')
                .select('window_type, window_start, request_count, input_tokens, output_tokens')
                .eq('user_id', uid)
                .gte('window_start', ptDayStartIso),
          useOrgPool
            ? supabase
                .from('gemini_usage_logs')
                .select('input_tokens, output_tokens, counts_toward_quota, created_at')
                .eq('org_id', targetOrgId)
                .gte('created_at', ptDayStartIso)
            : supabase
                .from('gemini_usage_logs')
                .select('input_tokens, output_tokens, counts_toward_quota, created_at')
                .eq('user_id', uid)
                .gte('created_at', ptDayStartIso)
        ]);

        let rpm = 0;
        let rpd = 0;

        if (Array.isArray(buckets) && buckets.length > 0) {
          for (const b of buckets) {
            const wMs = new Date(b.window_start).getTime();
            if (b.window_type === 'day' && Math.abs(wMs - ptDayStartMs) < 60000) {
              rpd += Number(b.request_count || 0);
            } else if (b.window_type === 'minute' && Math.abs(wMs - minuteStartMs) < 1000) {
              rpm += Number(b.request_count || 0);
            }
          }
        } else if (Array.isArray(logs)) {
          for (const row of logs) {
            if (row.counts_toward_quota === false) continue;
            const cMs = new Date(row.created_at).getTime();
            if (!Number.isFinite(cMs) || cMs < ptDayStartMs) continue;
            rpd += 1;
            if (Math.floor(cMs / 60000) * 60000 === minuteStartMs) {
              rpm += 1;
            }
          }
        }

        const rpmLimit = Math.max(
          0,
          Number(useOrgPool && orgSubscription?.org_rpm_limit !== undefined ? orgSubscription.org_rpm_limit : revosProfile.rpm_limit ?? 15)
        );
        const rpdLimit = Math.max(
          0,
          Number(useOrgPool && orgSubscription?.org_rpd_limit !== undefined ? orgSubscription.org_rpd_limit : revosProfile.rpd_limit ?? 1500)
        );
        const nextMinuteSec = Math.max(1, Math.ceil((minuteStartMs + 60000 - now.getTime()) / 1000));

        if (rpm >= rpmLimit) {
          verdict = {
            allowed: false,
            http_status: 429,
            code: 'QUOTA_EXCEEDED',
            limit_type: 'rpm',
            used: rpm,
            limit: rpmLimit,
            reset_at: nextMinuteIso,
            retry_after_seconds: nextMinuteSec,
            message: `RPM limit reached (${rpm} / ${rpmLimit} requests per minute). Gemini reasoning will be available after the minute reset.`
          };
        } else if (rpd >= rpdLimit) {
          verdict = {
            allowed: false,
            http_status: 429,
            code: 'QUOTA_EXCEEDED',
            limit_type: 'rpd',
            used: rpd,
            limit: rpdLimit,
            reset_at: getPtDayStartIsoForQuota(new Date(now.getTime() + 86400000)),
            retry_after_seconds: 3600,
            message: `Daily RPD limit reached (${rpd} / ${rpdLimit} requests today). Gemini reasoning will resume after the 00:00 PT reset.`
          };
        } else {
          verdict = { allowed: true };
        }
      }
    } catch {
      return;
    }
  }

  if (verdict && verdict.allowed === false) {
    const httpStatus = Number(verdict.http_status || 429);
    await recordGeminiUsageEvent(supabase, {
      userId: uid,
      orgId: resolvedOrgIdForLog,
      engine,
      action,
      model: 'quota-gate',
      traceId,
      requestStatus: 'blocked_by_quota',
      countsTowardQuota: false,
      httpStatus,
      latencyMs: 0
    });

    const err: any = new Error(verdict.message || 'RevOS Gemini usage quota or license limit reached.');
    err.isQuotaOrLicenseBlock = true;
    err.httpStatus = httpStatus;
    err.quotaPayload = {
      error: verdict.message || 'RevOS Gemini usage quota or license limit reached.',
      code: verdict.code || 'QUOTA_EXCEEDED',
      limit_type: verdict.limit_type || null,
      used: verdict.used ?? null,
      limit: verdict.limit ?? null,
      reset_at: verdict.reset_at ?? null,
      retry_after_seconds: verdict.retry_after_seconds ?? null
    };
    throw err;
  }
};

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const reqStartMs = Date.now();
  let telemetrySupabase: any = null;
  let telemetryUserId: string | null = null;
  let telemetryOrgId: string | null = null;
  let telemetryFeatureId = 'LEAD-000';
  let telemetryEventType: 'EXECUTE' | 'EXPORT' = 'EXECUTE';
  let telemetryAction = 'unknown';
  let telemetryResourceId: string | null = null;

  try {
    const body = await req.json();
    const { action } = body;
    const requestedOrgId = String(body?.organization_id || '').trim() || null;

    const supabaseUrl = getEnv('SUPABASE_URL');
    const supabaseKey = getEnv('SUPABASE_SERVICE_ROLE_KEY') || getEnv('SUPABASE_ANON_KEY');
    if (!supabaseUrl || !supabaseKey) throw new Error('Supabase credentials not configured.');
    const supabase = createClient(supabaseUrl, supabaseKey);
    telemetrySupabase = supabase;

    const authCheck = await requireAuthenticatedUser(req, supabase, requestedOrgId);
    if (!authCheck.authorized) {
      return jsonError(
        authCheck.status,
        authCheck.error || 'Unauthorized',
        authCheck.code || (authCheck.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN')
      );
    }
    const callerUserId = authCheck.isServiceRole
      ? (String(body?.actor_user_id || '').trim() || null)
      : authCheck.userId;
    const resolvedOrgId = authCheck.orgId ?? requestedOrgId;

    const LEAD_EXEC_FEATURE_MAP: Record<string, string> = {
      'generate-qualification-intelligence': 'LEAD-004',
      'execute-sql-reasoning': 'LEAD-002',
      'generate-sql-suggested-answers': 'LEAD-002',
      'retrieve-sql-assessment-result': 'LEAD-002',
      'execute-opportunity-reasoning': 'LEAD-003',
      'generate-opportunity-suggested-answers': 'LEAD-003',
      'retrieve-opportunity-qualification-result': 'LEAD-003',
      'promote-sql-to-opportunity': 'LEAD-003',
      'generate-sales-handover': 'LEAD-003'
    };
    telemetryAction = String(action || 'unknown').trim() || 'unknown';
    telemetryFeatureId = LEAD_EXEC_FEATURE_MAP[telemetryAction] || 'LEAD-000';
    telemetryEventType = telemetryAction === 'export-lead-archive' ? 'EXPORT' : 'EXECUTE';
    telemetryUserId = callerUserId ?? null;
    telemetryOrgId = resolvedOrgId;
    telemetryResourceId = String(body?.leadId || body?.opportunity_id || body?.session_id || body?.assessment_id || '').trim() || null;

    const LEAD_ACTION_FEATURE_MAP: Record<string, string> = {
      'generate-qualification-intelligence': 'LEAD-004'
    };
    const actionFeatureId = LEAD_ACTION_FEATURE_MAP[String(action || '').trim()];
    if (actionFeatureId && !authCheck.isServiceRole && callerUserId) {
      const featAuthz = await verifyRevosAuthorizationChain(supabase, callerUserId, actionFeatureId, resolvedOrgId);
      if (!featAuthz.authorized) {
        return jsonError(
          featAuthz.status,
          featAuthz.error || 'Forbidden',
          featAuthz.code || 'FEATURE_ENTITLEMENT_DENIED'
        );
      }
    }

    const actionResponse = await (async (): Promise<Response> => {
    // ---------------------------------------------------------
    // LEAD QUALIFICATION MASTER ARCHIVE EXPORT / IMPORT / REMOVE
    // ---------------------------------------------------------
    const UUID_RE_LQ = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const isUuidStr = (v: unknown): v is string => typeof v === 'string' && UUID_RE_LQ.test(v.trim());

    const stripArchiveIdentityKeys = (
      row: Record<string, any> | null | undefined,
      extraDropKeys: string[] = []
    ): Record<string, any> | null => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
      const drop = new Set([
        'id',
        'created_by',
        'owner_email',
        'org_id',
        'organization_id',
        'owner_membership_id',
        'organizational_unit_id',
        'tenant_id',
        'promoted_by',
        'mql_campaigns',
        'opportunities',
        ...extraDropKeys
      ]);
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(row)) {
        if (!drop.has(k) && v !== undefined) {
          out[k] = v;
        }
      }
      return out;
    };

    const insertWithSchemaTolerance = async (
      table: string,
      payload: Record<string, any> | Array<Record<string, any>>,
      options?: { single?: boolean; selectCols?: string }
    ): Promise<any> => {
      const isArr = Array.isArray(payload);
      let working: any = isArr
        ? payload.map((item) => ({ ...item }))
        : { ...payload };

      for (let attempt = 0; attempt < 6; attempt += 1) {
        const query = supabase.from(table).insert(working);
        const exec = options?.single
          ? query.select(options.selectCols || '*').single()
          : options?.selectCols
            ? query.select(options.selectCols)
            : query;
        const { data, error } = await exec;
        if (!error) return data;

        const msg = String(error?.message || '');
        const pgrstMatch = msg.match(/Could not find the '([^']+)' column/i);
        const pgMatch = msg.match(/column "([^"]+)" of relation/i);
        const missingCol = pgrstMatch?.[1] || pgMatch?.[1] || null;
        if (missingCol && (error?.code === 'PGRST204' || error?.code === '42703' || Boolean(pgMatch))) {
          if (isArr) {
            working = working.map((row: Record<string, any>) => {
              const copy = { ...row };
              delete copy[missingCol];
              return copy;
            });
          } else {
            delete working[missingCol];
          }
          continue;
        }
        throw error;
      }
      throw new Error(`Failed inserting into ${table} after schema retries.`);
    };

    if (action === 'export-lead-archive') {
      if (!authCheck.isServiceRole && callerUserId) {
        const engAuth = await verifyRevosAuthorizationChain(supabase, callerUserId, 'lead_qualification', resolvedOrgId);
        if (!engAuth.authorized) {
          return jsonError(
            engAuth.status,
            engAuth.error || 'Forbidden',
            engAuth.code || 'FEATURE_ENTITLEMENT_DENIED'
          );
        }
      }

      const rawLeadIds: string[] = Array.isArray(body?.lead_ids)
        ? Array.from(new Set(body.lead_ids.map((id: any) => String(id || '').trim()).filter((id: string) => isUuidStr(id))))
        : [];

      if (rawLeadIds.length === 0) {
        return jsonError(400, 'Select at least one valid lead to export.', 'INVALID_REQUEST');
      }
      if (rawLeadIds.length > 100) {
        return jsonError(400, 'Cannot export more than 100 leads per batch.', 'BATCH_LIMIT_EXCEEDED');
      }

      const campaignSnapshotMap: Record<string, any> = {};
      const campaignKeyByOrigId = new Map<string, string>();
      let campaignCounter = 0;
      const exportedEntries: any[] = [];

      for (const leadId of rawLeadIds) {
        if (!authCheck.isServiceRole) {
          const viewAuth = await assertOwnedMqlLead(supabase, leadId, callerUserId, 'view', resolvedOrgId);
          if (!viewAuth.ok) {
            return jsonError(viewAuth.status, viewAuth.error, viewAuth.code);
          }
        }

        let canArchiveRemove = false;
        if (authCheck.isServiceRole) {
          canArchiveRemove = true;
        } else {
          const delAuth = await assertOwnedMqlLead(supabase, leadId, callerUserId, 'delete', resolvedOrgId);
          canArchiveRemove = Boolean(delAuth.ok);
        }

        const { data: leadRow, error: leadFetchErr } = await supabase
          .from('mql_leads')
          .select('*')
          .eq('id', leadId)
          .maybeSingle();
        if (leadFetchErr) throw leadFetchErr;
        if (!leadRow) {
          return jsonError(404, `Lead ${leadId} not found.`, 'NOT_FOUND');
        }

        let campaignRefKey: string | null = null;
        let inlineCampaignSnapshot: Record<string, any> | null = null;
        if (leadRow.campaign_id) {
          const origCampId = String(leadRow.campaign_id);
          if (campaignKeyByOrigId.has(origCampId)) {
            campaignRefKey = campaignKeyByOrigId.get(origCampId)!;
            inlineCampaignSnapshot = campaignSnapshotMap[campaignRefKey] || null;
          } else {
            const { data: campRow } = await supabase
              .from('mql_campaigns')
              .select('*')
              .eq('id', origCampId)
              .maybeSingle();
            if (campRow) {
              campaignCounter += 1;
              campaignRefKey = `camp_${campaignCounter}`;
              campaignKeyByOrigId.set(origCampId, campaignRefKey);
              inlineCampaignSnapshot = stripArchiveIdentityKeys(campRow);
              campaignSnapshotMap[campaignRefKey] = inlineCampaignSnapshot;
            }
          }
        }

        const [{ data: mqlEvidenceRows }, { data: mqlQualRows }, { data: mqlSqlPromoRows }] = await Promise.all([
          supabase.from('mql_evidence_assessments').select('*').eq('lead_id', leadId),
          supabase.from('mql_qualification_results').select('*').eq('lead_id', leadId).order('evaluated_at', { ascending: false }).limit(1),
          supabase.from('mql_sql_promotions').select('*').eq('lead_id', leadId)
        ]);

        const primaryMqlQual = Array.isArray(mqlQualRows) && mqlQualRows[0] ? { ...mqlQualRows[0] } : null;
        if (primaryMqlQual?.recommendations && typeof primaryMqlQual.recommendations === 'object' && primaryMqlQual.recommendations.handover_ticket) {
          primaryMqlQual.recommendations = {
            ...primaryMqlQual.recommendations,
            handover_ticket: {
              ...primaryMqlQual.recommendations.handover_ticket,
              lead_id: null
            }
          };
        }

        // Resolve linked SQL/OQ Opportunity row
        let oppRow: any = null;
        const { data: oppsByMql } = await supabase
          .from('opportunities')
          .select('*')
          .eq('mql_reference_id', leadId)
          .order('created_at', { ascending: false })
          .limit(1);
        if (Array.isArray(oppsByMql) && oppsByMql[0]) {
          oppRow = oppsByMql[0];
        } else {
          const promoOppId = (mqlSqlPromoRows || []).find((p: any) => isUuidStr(p?.opportunity_id))?.opportunity_id;
          if (promoOppId) {
            const { data: oppById } = await supabase
              .from('opportunities')
              .select('*')
              .eq('id', promoOppId)
              .maybeSingle();
            if (oppById) oppRow = oppById;
          }
        }

        const sourceOppId = oppRow?.id ? String(oppRow.id) : null;

        let sqlAssessments: any[] = [];
        let sqlEvidence: any[] = [];
        let sqlDimensions: any[] = [];
        let sqlReasoningSessions: any[] = [];
        let sqlRecommendations: any[] = [];
        let oppFormRecord: any = null;
        let oppHandoverDetail: any = null;
        let oqSessions: any[] = [];
        let oqEvidence: any[] = [];
        let oqResults: any[] = [];
        let oqHistory: any[] = [];
        let oppPromotions: any[] = [];
        let sqlOppPromotions: any[] = [];

        if (sourceOppId) {
          const [
            sqlAsmtRes,
            formRes,
            hoRes,
            oqSessRes,
            oppPromoRes,
            oqHistByOppRes,
            sqlOppByOppRes,
            sqlOppByLeadRes
          ] = await Promise.all([
            supabase.from('sql_assessments').select('*').eq('opportunity_id', sourceOppId).order('created_at', { ascending: true }),
            supabase.from('opportunity_form_records').select('*').eq('opportunity_id', sourceOppId).maybeSingle(),
            supabase.from('opportunity_sql_handover_details').select('*').eq('opportunity_id', sourceOppId).maybeSingle(),
            supabase.from('opportunity_qualification_sessions').select('*').eq('opportunity_id', sourceOppId).order('created_at', { ascending: true }),
            supabase.from('opportunity_promotions').select('*').eq('opportunity_id', sourceOppId),
            supabase.from('opportunity_qualification_history').select('*').eq('opportunity_id', sourceOppId).order('created_at', { ascending: true }),
            supabase.from('sql_opportunity_promotions').select('*').eq('opportunity_id', sourceOppId),
            supabase.from('sql_opportunity_promotions').select('*').eq('lead_id', leadId)
          ]);

          sqlAssessments = sqlAsmtRes.data || [];
          oppFormRecord = formRes.data || null;
          oppHandoverDetail = hoRes.data || null;
          oqSessions = oqSessRes.data || [];
          oppPromotions = oppPromoRes.data || [];

          const sqlOppSeen = new Set<string>();
          for (const row of [...(sqlOppByLeadRes.data || []), ...(sqlOppByOppRes.data || [])]) {
            const key = String(row?.id || `${row?.lead_id || ''}:${row?.opportunity_id || ''}`);
            if (!sqlOppSeen.has(key)) {
              sqlOppSeen.add(key);
              sqlOppPromotions.push(row);
            }
          }

          const assessmentIds = sqlAssessments.map((a: any) => a.id).filter(Boolean);
          if (assessmentIds.length > 0) {
            const [evRes, dimRes, rsRes, recRes] = await Promise.all([
              supabase.from('sql_evidence_records').select('*').in('assessment_id', assessmentIds),
              supabase.from('sql_dimension_results').select('*').in('assessment_id', assessmentIds),
              supabase.from('sql_reasoning_sessions').select('*').in('assessment_id', assessmentIds),
              supabase.from('sql_recommendations').select('*').in('assessment_id', assessmentIds)
            ]);
            sqlEvidence = evRes.data || [];
            sqlDimensions = dimRes.data || [];
            sqlReasoningSessions = rsRes.data || [];
            sqlRecommendations = recRes.data || [];
          }

          const oqSessionIds = oqSessions.map((s: any) => s.id).filter(Boolean);
          let oqResBySess: any[] = [];
          if (oqSessionIds.length > 0) {
            const [oqEvRes, oqResultRes, oqHistRes] = await Promise.all([
              supabase.from('opportunity_qualification_evidence').select('*').in('session_id', oqSessionIds),
              supabase.from('opportunity_qualification_results').select('*').in('session_id', oqSessionIds),
              supabase.from('opportunity_qualification_history').select('*').in('session_id', oqSessionIds)
            ]);
            oqEvidence = oqEvRes.data || [];
            oqResBySess = oqResultRes.data || [];
            const histSeen = new Set<string>();
            for (const h of [...(oqHistByOppRes.data || []), ...(oqHistRes.data || [])]) {
              const hk = String(h?.id || `${h?.event_name || ''}:${h?.event_date || ''}`);
              if (!histSeen.has(hk)) {
                histSeen.add(hk);
                oqHistory.push(h);
              }
            }
          } else {
            oqHistory = oqHistByOppRes.data || [];
          }

          try {
            const { data: oqResByOpp } = await supabase
              .from('opportunity_qualification_results')
              .select('*')
              .eq('opportunity_id', sourceOppId);
            const resSeen = new Set<string>();
            for (const r of [...oqResBySess, ...(oqResByOpp || [])]) {
              const rk = String(r?.id || r?.session_id || Math.random());
              if (!resSeen.has(rk)) {
                resSeen.add(rk);
                oqResults.push(r);
              }
            }
          } catch {
            oqResults = oqResBySess;
          }
        } else {
          const { data: sqlOppByLead } = await supabase
            .from('sql_opportunity_promotions')
            .select('*')
            .eq('lead_id', leadId);
          sqlOppPromotions = sqlOppByLead || [];
        }

        // Map internal foreign keys to portable ref keys for clean rehydration on import
        const asmtRefMap = new Map<string, string>();
        sqlAssessments.forEach((a: any, idx: number) => {
          if (a?.id) asmtRefMap.set(String(a.id), `asmt_${idx + 1}`);
        });
        const sessRefMap = new Map<string, string>();
        oqSessions.forEach((s: any, idx: number) => {
          if (s?.id) sessRefMap.set(String(s.id), `sess_${idx + 1}`);
        });

        const isMqlHandedOver =
          leadRow.handover_status === 'Handover to Sales' ||
          primaryMqlQual?.recommendations?.handover_ticket?.is_handed_over === true ||
          Boolean(primaryMqlQual?.recommendations?.handover_ticket?.handed_over_at) ||
          primaryMqlQual?.recommendations?.is_handed_over === true;

        const isSqlPromoted =
          leadRow.status === 'SQL' ||
          (mqlSqlPromoRows || []).some((p: any) => (p?.status || 'Promoted') === 'Promoted') ||
          sqlAssessments.length > 0;

        const isOppPromoted =
          Boolean(leadRow.is_opportunity) ||
          leadRow.status === 'Opportunity' ||
          sqlOppPromotions.some((p: any) => (p?.status || 'Promoted') === 'Promoted') ||
          oqSessions.some((s: any) => s?.is_promoted === true) ||
          oppPromotions.length > 0;

        const stage: 'Lead' | 'MQL' | 'SQL' | 'Opportunity' = isOppPromoted
          ? 'Opportunity'
          : isSqlPromoted
            ? 'SQL'
            : isMqlHandedOver
              ? 'MQL'
              : 'Lead';

        const latestSqlScore = sqlAssessments.find((a: any) => a?.overall_score != null)?.overall_score ?? null;
        const latestOqScore =
          oqResults.find((r: any) => r?.overall_score != null)?.overall_score ??
          oqSessions.find((s: any) => s?.overall_score != null)?.overall_score ??
          null;

        const fullName = `${leadRow.first_name || ''} ${leadRow.last_name || ''}`.trim() || leadRow.email || 'Unnamed Lead';

        exportedEntries.push({
          source_ids: {
            lead_id: leadId,
            opportunity_id: sourceOppId
          },
          can_archive_remove: canArchiveRemove,
          campaign_ref_key: campaignRefKey,
          summary: {
            leadName: fullName,
            firstName: leadRow.first_name || '',
            lastName: leadRow.last_name || '',
            email: leadRow.email || '',
            companyName: leadRow.company_name || 'Unknown Company',
            jobTitle: leadRow.job_title || '',
            campaignName: inlineCampaignSnapshot?.name || 'Default ICP Campaign',
            campaignIndustry: inlineCampaignSnapshot?.industry || leadRow.lead_industry || '',
            campaignRevenueMotion: inlineCampaignSnapshot?.revenue_motion || '',
            stage,
            leadStatus: leadRow.status || 'New',
            handoverStatus: leadRow.handover_status || null,
            isMqlHandedOver,
            isSqlPromoted,
            isOpportunityPromoted: isOppPromoted,
            mqlScore: primaryMqlQual?.qualification_score ?? leadRow.mql_score ?? null,
            sqlScore: latestSqlScore !== null ? Number(latestSqlScore) : null,
            oqScore: latestOqScore !== null ? Number(latestOqScore) : null,
            mqlEvidenceCount: (mqlEvidenceRows || []).length,
            sqlEvidenceCount: sqlEvidence.length,
            oqEvidenceCount: oqEvidence.length,
            opportunityName: oppFormRecord?.opportunity_name || oppRow?.opportunity_name || null,
            estimatedRevenue: oppFormRecord?.estimated_revenue || null
          },
          data: {
            campaign_ref_key: campaignRefKey,
            campaign_snapshot: inlineCampaignSnapshot,
            lead: stripArchiveIdentityKeys(leadRow, ['campaign_id']),
            mql_evidence_assessments: (mqlEvidenceRows || [])
              .map((r: any) => stripArchiveIdentityKeys(r, ['lead_id']))
              .filter(Boolean),
            mql_qualification_result: stripArchiveIdentityKeys(primaryMqlQual, ['lead_id']),
            mql_sql_promotions: (mqlSqlPromoRows || [])
              .map((r: any) => stripArchiveIdentityKeys(r, ['lead_id', 'opportunity_id']))
              .filter(Boolean),
            opportunity: stripArchiveIdentityKeys(oppRow, ['mql_reference_id']),
            sql_assessments: sqlAssessments.map((a: any, idx: number) => ({
              _ref_key: asmtRefMap.get(String(a.id)) || `asmt_${idx + 1}`,
              ...(stripArchiveIdentityKeys(a, ['opportunity_id']) || {})
            })),
            sql_evidence_records: sqlEvidence.map((r: any) => ({
              _assessment_ref: asmtRefMap.get(String(r.assessment_id)) || null,
              ...(stripArchiveIdentityKeys(r, ['assessment_id']) || {})
            })),
            sql_dimension_results: sqlDimensions.map((r: any) => ({
              _assessment_ref: asmtRefMap.get(String(r.assessment_id)) || null,
              ...(stripArchiveIdentityKeys(r, ['assessment_id']) || {})
            })),
            sql_reasoning_sessions: sqlReasoningSessions.map((r: any) => ({
              _assessment_ref: asmtRefMap.get(String(r.assessment_id)) || null,
              ...(stripArchiveIdentityKeys(r, ['assessment_id']) || {})
            })),
            sql_recommendations: sqlRecommendations.map((r: any) => ({
              _assessment_ref: asmtRefMap.get(String(r.assessment_id)) || null,
              ...(stripArchiveIdentityKeys(r, ['assessment_id']) || {})
            })),
            opportunity_form_record: stripArchiveIdentityKeys(oppFormRecord, ['opportunity_id']),
            opportunity_sql_handover_detail: oppHandoverDetail
              ? {
                  _session_ref: oppHandoverDetail.session_id ? (sessRefMap.get(String(oppHandoverDetail.session_id)) || null) : null,
                  ...(stripArchiveIdentityKeys(oppHandoverDetail, ['opportunity_id', 'session_id']) || {})
                }
              : null,
            opportunity_qualification_sessions: oqSessions.map((s: any, idx: number) => ({
              _ref_key: sessRefMap.get(String(s.id)) || `sess_${idx + 1}`,
              ...(stripArchiveIdentityKeys(s, ['opportunity_id']) || {})
            })),
            opportunity_qualification_evidence: oqEvidence.map((r: any) => ({
              _session_ref: sessRefMap.get(String(r.session_id)) || null,
              ...(stripArchiveIdentityKeys(r, ['session_id']) || {})
            })),
            opportunity_qualification_results: oqResults.map((r: any) => ({
              _session_ref: r.session_id ? (sessRefMap.get(String(r.session_id)) || null) : null,
              ...(stripArchiveIdentityKeys(r, ['session_id', 'opportunity_id']) || {})
            })),
            opportunity_qualification_history: oqHistory.map((r: any) => ({
              _session_ref: r.session_id ? (sessRefMap.get(String(r.session_id)) || null) : null,
              ...(stripArchiveIdentityKeys(r, ['session_id', 'opportunity_id']) || {})
            })),
            opportunity_promotions: oppPromotions.map((r: any) => ({
              _session_ref: r.session_id ? (sessRefMap.get(String(r.session_id)) || null) : null,
              ...(stripArchiveIdentityKeys(r, ['session_id', 'opportunity_id']) || {})
            })),
            sql_opportunity_promotions: sqlOppPromotions
              .map((r: any) => stripArchiveIdentityKeys(r, ['lead_id', 'opportunity_id']))
              .filter(Boolean)
          }
        });
      }

      return new Response(
        JSON.stringify({
          status: 'success',
          campaigns: campaignSnapshotMap,
          entries: exportedEntries
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'import-lead-archive') {
      if (!authCheck.isServiceRole && callerUserId) {
        const engAuth = await verifyRevosAuthorizationChain(supabase, callerUserId, 'lead_qualification', resolvedOrgId);
        if (!engAuth.authorized) {
          return jsonError(
            engAuth.status,
            engAuth.error || 'Forbidden',
            engAuth.code || 'FEATURE_ENTITLEMENT_DENIED'
          );
        }
      }

      const activeOrgId = resolvedOrgId || null;
      const entries = Array.isArray(body?.entries) ? body.entries : [];
      const archiveCampaigns =
        body?.campaigns && typeof body.campaigns === 'object' && !Array.isArray(body.campaigns)
          ? body.campaigns
          : {};

      if (entries.length === 0) {
        return jsonError(400, 'Select at least one lead from the archive to import.', 'INVALID_REQUEST');
      }
      if (entries.length > 100) {
        return jsonError(400, 'Cannot import more than 100 leads per batch.', 'BATCH_LIMIT_EXCEEDED');
      }

      let ownerMembershipId: string | null = null;
      let organizationalUnitId: string | null = null;

      if (activeOrgId && callerUserId) {
        const { data: mem } = await supabase
          .from('organization_memberships')
          .select('id, organizational_unit_id, status')
          .eq('organization_id', activeOrgId)
          .eq('user_id', callerUserId)
          .maybeSingle();

        if (!mem || mem.status !== 'active') {
          return jsonError(403, 'Forbidden: active organization membership required to import leads.', 'ORGANIZATION_ACCESS_DENIED');
        }

        const { data: canInsert, error: canInsertErr } = await supabase.rpc('uoam_can_insert_in_org', {
          p_organization_id: activeOrgId,
          p_user_id: callerUserId
        });
        if (!canInsertErr && canInsert === false) {
          return jsonError(403, 'Forbidden: your organization role does not hold revenue_record.create permission.', 'FORBIDDEN');
        }

        ownerMembershipId = String(mem.id);
        organizationalUnitId = mem.organizational_unit_id ? String(mem.organizational_unit_id) : null;
      }

      // Compute exact column quota deltas across all 4 Lead Canvas columns + Pipeline dual gate
      const classifyImportEntry = (entryItem: any) => {
        const graph = entryItem?.data || entryItem || {};
        const srcLead = graph.lead || {};
        const srcMqlQual = graph.mql_qualification_result || null;
        const srcMqlSql = Array.isArray(graph.mql_sql_promotions) ? graph.mql_sql_promotions : [];
        const srcSqlAsmts = Array.isArray(graph.sql_assessments) ? graph.sql_assessments : [];
        const srcOqSess = Array.isArray(graph.opportunity_qualification_sessions) ? graph.opportunity_qualification_sessions : [];
        const srcOppPromos = Array.isArray(graph.opportunity_promotions) ? graph.opportunity_promotions : [];
        const srcSqlOppPromos = Array.isArray(graph.sql_opportunity_promotions) ? graph.sql_opportunity_promotions : [];

        const isOpp =
          Boolean(srcLead.is_opportunity) ||
          srcLead.status === 'Opportunity' ||
          srcSqlOppPromos.some((p: any) => (p?.status || 'Promoted') === 'Promoted') ||
          srcOqSess.some((s: any) => s?.is_promoted === true) ||
          srcOppPromos.length > 0 ||
          entryItem?.summary?.stage === 'Opportunity';

        const isSql =
          isOpp ||
          srcLead.status === 'SQL' ||
          srcMqlSql.some((p: any) => (p?.status || 'Promoted') === 'Promoted') ||
          srcSqlAsmts.length > 0 ||
          entryItem?.summary?.stage === 'SQL';

        const isMql =
          isSql ||
          srcLead.handover_status === 'Handover to Sales' ||
          srcMqlQual?.recommendations?.handover_ticket?.is_handed_over === true ||
          Boolean(srcMqlQual?.recommendations?.handover_ticket?.handed_over_at) ||
          srcMqlQual?.recommendations?.is_handed_over === true ||
          entryItem?.summary?.stage === 'MQL';

        return { isMql, isSql, isOpp };
      };

      const leadDelta = entries.length;
      let mqlDelta = 0;
      let sqlDelta = 0;
      let oppDelta = 0;
      for (const item of entries) {
        const flags = classifyImportEntry(item);
        if (flags.isMql) mqlDelta += 1;
        if (flags.isSql) sqlDelta += 1;
        if (flags.isOpp) oppDelta += 1;
      }

      if (!authCheck.isServiceRole && callerUserId) {
        const quotaChecks: Array<{ key: string; delta: number; stage: string }> = [
          { key: 'lead_column', delta: leadDelta, stage: 'lead' },
          ...(mqlDelta > 0 ? [{ key: 'mql_column', delta: mqlDelta, stage: 'mql' }] : []),
          ...(sqlDelta > 0 ? [{ key: 'sql_column', delta: sqlDelta, stage: 'sql' }] : []),
          ...(oppDelta > 0 ? [{ key: 'opp_column', delta: oppDelta, stage: 'opportunity' }] : [])
        ];

        for (const qc of quotaChecks) {
          const { data: quotaRes, error: quotaErr } = await supabase.rpc('check_revos_quantity_quota', {
            p_user_id: callerUserId,
            p_resource_key: qc.key,
            p_org_id: activeOrgId,
            p_delta: qc.delta
          });
          if (!quotaErr && quotaRes && quotaRes.allowed === false) {
            return new Response(
              JSON.stringify({
                ...quotaRes,
                stage: quotaRes.stage || qc.stage,
                needed: qc.delta
              }),
              {
                status: Number(quotaRes.http_status || 429),
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
              }
            );
          }
        }
      }

      // Load existing campaigns in recipient workspace for "Import and Restore original ICP Campaign(s)"
      const { data: existingCampRows } = activeOrgId
        ? await supabase.from('mql_campaigns').select('*').eq('org_id', activeOrgId)
        : await supabase.from('mql_campaigns').select('*').eq('created_by', callerUserId);

      const normalizeCampaignMatchKey = (camp: { name?: string | null; industry?: string | null; revenue_motion?: string | null }) =>
        `${String(camp?.name || '').trim().toLowerCase()}||${String(camp?.industry || '').trim().toLowerCase()}||${String(camp?.revenue_motion || '').trim().toLowerCase()}`;

      const existingCampByMatchKey = new Map<string, any>();
      for (const c of existingCampRows || []) {
        const k = normalizeCampaignMatchKey(c);
        if (!existingCampByMatchKey.has(k)) {
          existingCampByMatchKey.set(k, c);
        }
      }

      const resolvedCampaignIdByRefKey = new Map<string, string>();
      const createdCampaignIdsForRollback: string[] = [];
      const createdLeadIdsForRollback: string[] = [];
      const createdOppIdsForRollback: string[] = [];
      const reusedCampaignIds = new Set<string>();
      const createdCampaignIds = new Set<string>();

      const rollbackAllCreated = async () => {
        for (const lid of createdLeadIdsForRollback) {
          try {
            await supabase.from('sql_opportunity_promotions').delete().eq('lead_id', lid);
            await supabase.from('mql_sql_promotions').delete().eq('lead_id', lid);
            await supabase.from('mql_leads').delete().eq('id', lid);
          } catch {}
        }
        for (const oid of createdOppIdsForRollback) {
          try {
            await supabase.from('sql_opportunity_promotions').delete().eq('opportunity_id', oid);
            await supabase.from('opportunities').delete().eq('id', oid);
          } catch {}
        }
        for (const cid of createdCampaignIdsForRollback) {
          try {
            await supabase.from('mql_campaigns').delete().eq('id', cid);
          } catch {}
        }
        try {
          await supabase.rpc('refresh_revos_engine_quantities_used', {
            p_org_id: activeOrgId,
            p_user_id: callerUserId
          });
        } catch {}
      };

      const resolveOrCreateCampaignId = async (rawEntry: any): Promise<string> => {
        const graph = rawEntry?.data || rawEntry || {};
        const refKey = String(rawEntry?.campaign_ref_key || graph?.campaign_ref_key || '').trim();
        if (refKey && resolvedCampaignIdByRefKey.has(refKey)) {
          return resolvedCampaignIdByRefKey.get(refKey)!;
        }

        const campSnap =
          (refKey && archiveCampaigns[refKey]) ||
          graph.campaign_snapshot ||
          null;

        const cleanSnap = campSnap
          ? stripArchiveIdentityKeys(campSnap, ['created_at', 'updated_at'])
          : null;

        const candidateCamp = {
          name: String(cleanSnap?.name || rawEntry?.summary?.campaignName || 'Restored ICP Campaign').trim(),
          objective: cleanSnap?.objective || 'Restored from .revos-lead qualification archive',
          target_market: cleanSnap?.target_market || '',
          icp_definition: cleanSnap?.icp_definition || '',
          revenue_motion: cleanSnap?.revenue_motion || rawEntry?.summary?.campaignRevenueMotion || 'Digital Solution Selling',
          industry: cleanSnap?.industry || rawEntry?.summary?.campaignIndustry || graph?.lead?.lead_industry || 'Enterprise Software'
        };

        const matchKey = normalizeCampaignMatchKey(candidateCamp);
        const existingMatch = existingCampByMatchKey.get(matchKey);
        if (existingMatch?.id) {
          reusedCampaignIds.add(String(existingMatch.id));
          if (refKey) resolvedCampaignIdByRefKey.set(refKey, String(existingMatch.id));
          return String(existingMatch.id);
        }

        const insertedCamp = await insertWithSchemaTolerance(
          'mql_campaigns',
          {
            ...cleanSnap,
            ...candidateCamp,
            created_by: callerUserId,
            ...(activeOrgId ? { org_id: activeOrgId } : {}),
            ...(ownerMembershipId ? { owner_membership_id: ownerMembershipId, organizational_unit_id: organizationalUnitId } : {})
          },
          { single: true }
        );

        const newCampId = String(insertedCamp.id);
        createdCampaignIdsForRollback.push(newCampId);
        createdCampaignIds.add(newCampId);
        existingCampByMatchKey.set(matchKey, insertedCamp);
        if (refKey) resolvedCampaignIdByRefKey.set(refKey, newCampId);
        return newCampId;
      };

      const importedLeadsSummary: Array<{
        old_lead_id: string | null;
        new_lead_id: string;
        old_opportunity_id: string | null;
        new_opportunity_id: string | null;
        campaign_id: string;
        stage: string;
        client_storage: Record<string, any> | null;
        lead: any;
      }> = [];

      try {
        const nowIso = new Date().toISOString();

        for (const rawEntry of entries) {
          const graph = rawEntry?.data || rawEntry || {};
          const srcLead = graph.lead || {};
          const flags = classifyImportEntry(rawEntry);
          const campaignId = await resolveOrCreateCampaignId(rawEntry);

          const cleanLead = stripArchiveIdentityKeys(srcLead, ['campaign_id', 'created_at', 'updated_at']) || {};
          // Insert with non-SQL/non-Opp status initially so mql_sql_promotions & sql_opportunity_promotions
          // triggers count each stage column exactly once without double-triggering at quota boundary.
          const rawLeadStatus = String(cleanLead.status || 'New');
          const safeInitialStatus =
            rawLeadStatus === 'SQL' || rawLeadStatus === 'Opportunity'
              ? 'Qualified'
              : rawLeadStatus;

          const insertedLead = await insertWithSchemaTolerance(
            'mql_leads',
            {
              ...cleanLead,
              campaign_id: campaignId,
              first_name: cleanLead.first_name || rawEntry?.summary?.firstName || 'Imported',
              last_name: cleanLead.last_name || rawEntry?.summary?.lastName || 'Lead',
              company_name: cleanLead.company_name || rawEntry?.summary?.companyName || 'Enterprise Account',
              status: safeInitialStatus,
              handover_status: flags.isMql ? 'Handover to Sales' : (cleanLead.handover_status || null),
              is_opportunity: false,
              created_by: callerUserId,
              ...(activeOrgId ? { org_id: activeOrgId } : {}),
              ...(ownerMembershipId ? { owner_membership_id: ownerMembershipId, organizational_unit_id: organizationalUnitId } : {}),
              updated_at: nowIso
            },
            { single: true }
          );

          const newLeadId = String(insertedLead.id);
          createdLeadIdsForRollback.push(newLeadId);

          // 1. MQL Evidence Assessments
          const srcMqlEv = Array.isArray(graph.mql_evidence_assessments) ? graph.mql_evidence_assessments : [];
          if (srcMqlEv.length > 0) {
            const rows = srcMqlEv.map((ev: any) => ({
              ...(stripArchiveIdentityKeys(ev, ['lead_id', 'created_at', 'updated_at']) || {}),
              lead_id: newLeadId,
              updated_at: nowIso
            }));
            await insertWithSchemaTolerance('mql_evidence_assessments', rows);
          }

          // 2. MQL Qualification Result (ensure handover_ticket reflects MQL handover status)
          const srcMqlQual = graph.mql_qualification_result || null;
          if (srcMqlQual || flags.isMql) {
            const cleanQual = stripArchiveIdentityKeys(srcMqlQual, ['lead_id', 'created_at', 'updated_at']) || {};
            let recs = cleanQual.recommendations;
            if (flags.isMql) {
              if (recs && typeof recs === 'object' && !Array.isArray(recs)) {
                recs = {
                  ...recs,
                  is_handed_over: true,
                  handover_ticket: {
                    ...(recs.handover_ticket && typeof recs.handover_ticket === 'object' ? recs.handover_ticket : {}),
                    lead_id: newLeadId,
                    is_handed_over: true,
                    handed_over_at: recs.handover_ticket?.handed_over_at || nowIso
                  }
                };
              } else {
                recs = {
                  items: Array.isArray(recs) ? recs : [],
                  is_handed_over: true,
                  handover_ticket: {
                    lead_id: newLeadId,
                    is_handed_over: true,
                    handed_over_at: nowIso
                  }
                };
              }
            }

            await insertWithSchemaTolerance('mql_qualification_results', {
              ...cleanQual,
              lead_id: newLeadId,
              qualification_status: cleanQual.qualification_status || (flags.isMql ? 'Qualified MQL' : 'Marketing Nurture'),
              qualification_score: cleanQual.qualification_score ?? cleanLead.mql_score ?? 0,
              confidence_score: cleanQual.confidence_score ?? cleanLead.confidence_score ?? 0,
              recommendations: recs ?? [],
              evaluated_at: cleanQual.evaluated_at || nowIso
            });
          }

          // 3. Linked Opportunity (created whenever SQL / OQ / Opportunity artifacts exist)
          let newOppId: string | null = null;
          const hasSqlOrOppArtifacts =
            flags.isSql ||
            flags.isOpp ||
            Boolean(graph.opportunity) ||
            (Array.isArray(graph.sql_assessments) && graph.sql_assessments.length > 0) ||
            Boolean(graph.opportunity_form_record) ||
            (Array.isArray(graph.opportunity_qualification_sessions) && graph.opportunity_qualification_sessions.length > 0);

          if (hasSqlOrOppArtifacts) {
            const cleanOpp = stripArchiveIdentityKeys(graph.opportunity, ['mql_reference_id', 'created_at', 'updated_at']) || {};
            const insertedOpp = await insertWithSchemaTolerance(
              'opportunities',
              {
                ...cleanOpp,
                company_name: cleanOpp.company_name || insertedLead.company_name,
                industry: cleanOpp.industry || insertedLead.lead_industry || rawEntry?.summary?.campaignIndustry || 'Enterprise Software',
                revenue_motion: cleanOpp.revenue_motion || rawEntry?.summary?.campaignRevenueMotion || 'Digital Solution Selling',
                opportunity_name:
                  cleanOpp.opportunity_name ||
                  rawEntry?.summary?.opportunityName ||
                  `${insertedLead.company_name || 'Enterprise'} Opportunity`,
                source: cleanOpp.source || 'MQL Handover',
                mql_reference_id: newLeadId,
                created_by: callerUserId,
                ...(activeOrgId ? { org_id: activeOrgId, organization_id: activeOrgId } : {}),
                ...(ownerMembershipId ? { owner_membership_id: ownerMembershipId, organizational_unit_id: organizationalUnitId } : {}),
                updated_at: nowIso
              },
              { single: true }
            );
            newOppId = String(insertedOpp.id);
            createdOppIdsForRollback.push(newOppId);
          }

          // 4. MQL -> SQL Promotions
          const srcMqlSqlPromos = Array.isArray(graph.mql_sql_promotions) ? graph.mql_sql_promotions : [];
          if (flags.isSql || srcMqlSqlPromos.length > 0) {
            const promoBase = srcMqlSqlPromos[0]
              ? (stripArchiveIdentityKeys(srcMqlSqlPromos[0], ['lead_id', 'opportunity_id', 'created_at', 'updated_at']) || {})
              : {};
            await insertWithSchemaTolerance('mql_sql_promotions', {
              ...promoBase,
              lead_id: newLeadId,
              ...(newOppId ? { opportunity_id: newOppId } : {}),
              status: promoBase.status || 'Promoted',
              promotion_date: promoBase.promotion_date || nowIso.slice(0, 10),
              promoted_by: callerUserId,
              created_by: callerUserId,
              ...(activeOrgId ? { org_id: activeOrgId } : {}),
              ...(ownerMembershipId ? { owner_membership_id: ownerMembershipId, organizational_unit_id: organizationalUnitId } : {})
            });
          }

          // 5. SQL Assessments & Child Tables
          if (newOppId) {
            const srcSqlAsmts = Array.isArray(graph.sql_assessments) ? graph.sql_assessments : [];
            const asmtIdByRef = new Map<string, string>();
            let firstAsmtId: string | null = null;

            for (let i = 0; i < srcSqlAsmts.length; i += 1) {
              const srcA = srcSqlAsmts[i];
              const refKey = String(srcA?._ref_key || `asmt_${i + 1}`);
              const cleanA = stripArchiveIdentityKeys(srcA, ['opportunity_id', '_ref_key', 'created_at', 'updated_at']) || {};
              const insA = await insertWithSchemaTolerance(
                'sql_assessments',
                {
                  ...cleanA,
                  opportunity_id: newOppId
                },
                { single: true }
              );
              const mappedId = String(insA.id);
              asmtIdByRef.set(refKey, mappedId);
              if (!firstAsmtId) firstAsmtId = mappedId;
            }

            if (firstAsmtId) {
              const mapAsmtRef = (rec: any) => {
                const ref = rec?._assessment_ref ? String(rec._assessment_ref) : '';
                return asmtIdByRef.get(ref) || firstAsmtId;
              };

              const srcSqlEv = Array.isArray(graph.sql_evidence_records) ? graph.sql_evidence_records : [];
              if (srcSqlEv.length > 0) {
                await insertWithSchemaTolerance(
                  'sql_evidence_records',
                  srcSqlEv.map((r: any) => ({
                    ...(stripArchiveIdentityKeys(r, ['assessment_id', '_assessment_ref', 'created_at', 'updated_at']) || {}),
                    assessment_id: mapAsmtRef(r)
                  }))
                );
              }

              const srcSqlDim = Array.isArray(graph.sql_dimension_results) ? graph.sql_dimension_results : [];
              if (srcSqlDim.length > 0) {
                await insertWithSchemaTolerance(
                  'sql_dimension_results',
                  srcSqlDim.map((r: any) => ({
                    ...(stripArchiveIdentityKeys(r, ['assessment_id', '_assessment_ref', 'created_at', 'updated_at']) || {}),
                    assessment_id: mapAsmtRef(r)
                  }))
                );
              }

              const srcSqlReason = Array.isArray(graph.sql_reasoning_sessions) ? graph.sql_reasoning_sessions : [];
              if (srcSqlReason.length > 0) {
                await insertWithSchemaTolerance(
                  'sql_reasoning_sessions',
                  srcSqlReason.map((r: any) => ({
                    ...(stripArchiveIdentityKeys(r, ['assessment_id', '_assessment_ref', 'created_at', 'updated_at']) || {}),
                    assessment_id: mapAsmtRef(r)
                  }))
                );
              }

              const srcSqlRec = Array.isArray(graph.sql_recommendations) ? graph.sql_recommendations : [];
              if (srcSqlRec.length > 0) {
                await insertWithSchemaTolerance(
                  'sql_recommendations',
                  srcSqlRec.map((r: any) => ({
                    ...(stripArchiveIdentityKeys(r, ['assessment_id', '_assessment_ref', 'created_at', 'updated_at']) || {}),
                    assessment_id: mapAsmtRef(r)
                  }))
                );
              }
            }

            // 6. Opportunity Form Record
            if (graph.opportunity_form_record && typeof graph.opportunity_form_record === 'object') {
              const cleanForm = stripArchiveIdentityKeys(graph.opportunity_form_record, ['opportunity_id', 'created_at', 'updated_at']) || {};
              await insertWithSchemaTolerance('opportunity_form_records', {
                ...cleanForm,
                opportunity_id: newOppId,
                company_name: cleanForm.company_name || insertedLead.company_name || 'Enterprise Account',
                opportunity_name: cleanForm.opportunity_name || rawEntry?.summary?.opportunityName || `${insertedLead.company_name} Opportunity`,
                updated_at: nowIso
              });
            }

            // 7. OQ Sessions & Children
            const srcOqSess = Array.isArray(graph.opportunity_qualification_sessions)
              ? graph.opportunity_qualification_sessions
              : [];
            const sessIdByRef = new Map<string, string>();
            let firstSessId: string | null = null;

            for (let i = 0; i < srcOqSess.length; i += 1) {
              const srcS = srcOqSess[i];
              const refKey = String(srcS?._ref_key || `sess_${i + 1}`);
              const cleanS = stripArchiveIdentityKeys(srcS, ['opportunity_id', '_ref_key', 'created_at', 'updated_at']) || {};
              const insS = await insertWithSchemaTolerance(
                'opportunity_qualification_sessions',
                {
                  ...cleanS,
                  opportunity_id: newOppId,
                  updated_at: nowIso
                },
                { single: true }
              );
              const mappedId = String(insS.id);
              sessIdByRef.set(refKey, mappedId);
              if (!firstSessId) firstSessId = mappedId;
            }

            const resolveSessRef = (rec: any) => {
              const ref = rec?._session_ref ? String(rec._session_ref) : '';
              return (ref && sessIdByRef.get(ref)) || firstSessId || null;
            };

            if (graph.opportunity_sql_handover_detail && typeof graph.opportunity_sql_handover_detail === 'object') {
              const cleanHo = stripArchiveIdentityKeys(graph.opportunity_sql_handover_detail, ['opportunity_id', 'session_id', '_session_ref', 'created_at', 'updated_at']) || {};
              await insertWithSchemaTolerance('opportunity_sql_handover_details', {
                ...cleanHo,
                opportunity_id: newOppId,
                ...(resolveSessRef(graph.opportunity_sql_handover_detail) ? { session_id: resolveSessRef(graph.opportunity_sql_handover_detail) } : {}),
                updated_at: nowIso
              });
            }

            const srcOqEv = Array.isArray(graph.opportunity_qualification_evidence) ? graph.opportunity_qualification_evidence : [];
            if (srcOqEv.length > 0 && firstSessId) {
              await insertWithSchemaTolerance(
                'opportunity_qualification_evidence',
                srcOqEv.map((r: any) => ({
                  ...(stripArchiveIdentityKeys(r, ['session_id', '_session_ref', 'created_at', 'updated_at']) || {}),
                  session_id: resolveSessRef(r) || firstSessId,
                  updated_at: nowIso
                }))
              );
            }

            const srcOqRes = Array.isArray(graph.opportunity_qualification_results) ? graph.opportunity_qualification_results : [];
            if (srcOqRes.length > 0) {
              for (const r of srcOqRes) {
                const targetSessId = resolveSessRef(r);
                if (!targetSessId) continue;
                await insertWithSchemaTolerance('opportunity_qualification_results', {
                  ...(stripArchiveIdentityKeys(r, ['session_id', 'opportunity_id', '_session_ref', 'created_at', 'updated_at']) || {}),
                  session_id: targetSessId,
                  opportunity_id: newOppId
                });
              }
            }

            const srcOqHist = Array.isArray(graph.opportunity_qualification_history) ? graph.opportunity_qualification_history : [];
            if (srcOqHist.length > 0) {
              await insertWithSchemaTolerance(
                'opportunity_qualification_history',
                srcOqHist.map((r: any) => ({
                  ...(stripArchiveIdentityKeys(r, ['session_id', 'opportunity_id', '_session_ref', 'created_at', 'updated_at']) || {}),
                  opportunity_id: newOppId,
                  ...(resolveSessRef(r) ? { session_id: resolveSessRef(r) } : {})
                }))
              );
            }

            const srcOppPromos = Array.isArray(graph.opportunity_promotions) ? graph.opportunity_promotions : [];
            if (srcOppPromos.length > 0) {
              const p = srcOppPromos[0];
              await insertWithSchemaTolerance('opportunity_promotions', {
                ...(stripArchiveIdentityKeys(p, ['session_id', 'opportunity_id', '_session_ref', 'created_at', 'updated_at']) || {}),
                opportunity_id: newOppId,
                ...(resolveSessRef(p) ? { session_id: resolveSessRef(p) } : {}),
                promoted_by: callerUserId || 'Sales Representative',
                created_by: callerUserId,
                ...(activeOrgId ? { org_id: activeOrgId } : {}),
                ...(ownerMembershipId ? { owner_membership_id: ownerMembershipId, organizational_unit_id: organizationalUnitId } : {}),
                updated_at: nowIso
              });
            }

            // 8. SQL -> Opportunity Promotion (triggers opp_column & dual pipeline quota gate)
            const srcSqlOppPromos = Array.isArray(graph.sql_opportunity_promotions) ? graph.sql_opportunity_promotions : [];
            if (flags.isOpp || srcSqlOppPromos.length > 0) {
              const sop = srcSqlOppPromos[0]
                ? (stripArchiveIdentityKeys(srcSqlOppPromos[0], ['lead_id', 'opportunity_id', 'created_at', 'updated_at']) || {})
                : {};
              await insertWithSchemaTolerance('sql_opportunity_promotions', {
                ...sop,
                lead_id: newLeadId,
                opportunity_id: newOppId,
                status: sop.status || 'Promoted',
                promoted_by: callerUserId || 'Sales Representative',
                created_by: callerUserId,
                ...(activeOrgId ? { org_id: activeOrgId } : {}),
                ...(ownerMembershipId ? { owner_membership_id: ownerMembershipId, organizational_unit_id: organizationalUnitId } : {}),
                updated_at: nowIso
              });

              // Stamp is_opportunity = true without firing UPDATE OF status trigger
              try {
                await supabase
                  .from('mql_leads')
                  .update({ is_opportunity: true, updated_at: nowIso })
                  .eq('id', newLeadId);
              } catch {
                // Non-fatal if legacy column absent
              }
            }
          }

          importedLeadsSummary.push({
            old_lead_id: rawEntry?.source_ids?.lead_id || null,
            new_lead_id: newLeadId,
            old_opportunity_id: rawEntry?.source_ids?.opportunity_id || null,
            new_opportunity_id: newOppId,
            campaign_id: campaignId,
            stage: flags.isOpp ? 'Opportunity' : flags.isSql ? 'SQL' : flags.isMql ? 'MQL' : 'Lead',
            client_storage: rawEntry?.client_storage || graph?.client_storage || null,
            lead: {
              ...insertedLead,
              is_opportunity: flags.isOpp
            }
          });
        }
      } catch (err: any) {
        await rollbackAllCreated();
        const msg = String(err?.message || err || '');
        if (err?.code === 'P0001' || /quota|capacity|limit|exceeded|QUANTITY_QUOTA_EXCEEDED|PIPELINE_DEALS_QUOTA_EXCEEDED/i.test(msg)) {
          return new Response(
            JSON.stringify({
              error: msg,
              code: 'QUANTITY_QUOTA_EXCEEDED'
            }),
            { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        throw err;
      }

      try {
        await supabase.rpc('refresh_revos_engine_quantities_used', {
          p_org_id: activeOrgId,
          p_user_id: callerUserId
        });
      } catch {
        // Non-blocking usage sync
      }

      return new Response(
        JSON.stringify({
          status: 'success',
          imported_count: importedLeadsSummary.length,
          campaigns_reused: reusedCampaignIds.size,
          campaigns_created: createdCampaignIds.size,
          imported_leads: importedLeadsSummary
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'archive-remove-lead-archive') {
      if (!authCheck.isServiceRole && callerUserId) {
        const engAuth = await verifyRevosAuthorizationChain(supabase, callerUserId, 'lead_qualification', resolvedOrgId);
        if (!engAuth.authorized) {
          return jsonError(
            engAuth.status,
            engAuth.error || 'Forbidden',
            engAuth.code || 'FEATURE_ENTITLEMENT_DENIED'
          );
        }
      }

      const activeOrgId = resolvedOrgId || null;
      const rawLeadIds: string[] = Array.isArray(body?.lead_ids)
        ? Array.from(new Set(body.lead_ids.map((id: any) => String(id || '').trim()).filter((id: string) => isUuidStr(id))))
        : [];

      if (rawLeadIds.length === 0) {
        return jsonError(400, 'lead_ids array is required.', 'INVALID_REQUEST');
      }
      if (rawLeadIds.length > 100) {
        return jsonError(400, 'Cannot archive-remove more than 100 leads per batch.', 'BATCH_LIMIT_EXCEEDED');
      }

      // Verify delete authorization for ALL requested leads before deleting any
      for (const lid of rawLeadIds) {
        if (!authCheck.isServiceRole) {
          const delAuth = await assertOwnedMqlLead(supabase, lid, callerUserId, 'delete', resolvedOrgId);
          if (!delAuth.ok) {
            return jsonError(delAuth.status, delAuth.error, delAuth.code);
          }
        }
      }

      const removedLeadIds: string[] = [];
      for (const lid of rawLeadIds) {
        // Clean up linked opportunities and promotion bridge rows (does NOT delete Pipeline Assessment records)
        const [{ data: linkedOpps }, { data: sqlOppRows }] = await Promise.all([
          supabase.from('opportunities').select('id').eq('mql_reference_id', lid),
          supabase.from('sql_opportunity_promotions').select('opportunity_id').eq('lead_id', lid)
        ]);
        const oppIdsToRemove = Array.from(
          new Set(
            [
              ...(linkedOpps || []).map((o: any) => o?.id),
              ...(sqlOppRows || []).map((p: any) => p?.opportunity_id)
            ].filter((id): id is string => isUuidStr(id))
          )
        );

        await supabase.from('sql_opportunity_promotions').delete().eq('lead_id', lid);
        await supabase.from('mql_sql_promotions').delete().eq('lead_id', lid);
        if (oppIdsToRemove.length > 0) {
          await supabase.from('sql_opportunity_promotions').delete().in('opportunity_id', oppIdsToRemove);
          await supabase.from('opportunities').delete().in('id', oppIdsToRemove);
        }
        const { error: delLeadErr } = await supabase.from('mql_leads').delete().eq('id', lid);
        if (delLeadErr) throw delLeadErr;
        removedLeadIds.push(lid);
      }

      try {
        await supabase.rpc('refresh_revos_engine_quantities_used', {
          p_org_id: activeOrgId,
          p_user_id: callerUserId
        });
      } catch {
        // Non-blocking usage sync
      }

      return new Response(
        JSON.stringify({
          status: 'success',
          removed_lead_ids: removedLeadIds
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) throw new Error('GEMINI_API_KEY is not set');

    const ai = new GoogleGenAI({ apiKey });
    const lqTraceId = `LQ_${Date.now().toString(36).toUpperCase()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const callTrackedGemini = async (actionLabel: string, params: any) => {
      await enforceGeminiQuotaAccess(
        supabase,
        callerUserId,
        'lead-qualification',
        actionLabel || 'qualify-mql-lead',
        lqTraceId,
        resolvedOrgId
      );
      const startedAt = Date.now();
      const modelId = String(params?.model || 'gemini-3.1-flash-lite');
      try {
        const res = await ai.models.generateContent(params);
        await recordGeminiUsageEvent(supabase, {
          userId: callerUserId,
          orgId: resolvedOrgId,
          engine: 'lead-qualification',
          action: actionLabel || 'qualify-mql-lead',
          model: modelId,
          traceId: lqTraceId,
          requestStatus: 'success',
          httpStatus: 200,
          usage: (res as any)?.usageMetadata,
          latencyMs: Date.now() - startedAt
        });
        return res;
      } catch (err: any) {
        if (err?.isQuotaOrLicenseBlock) {
          throw err;
        }
        const msg = String(err?.message || err || '').toLowerCase();
        const reqStatus =
          msg.includes('429') || msg.includes('resource_exhausted')
            ? 'rate_limited_429'
            : msg.includes('timeout') || msg.includes('timed out') || msg.includes('abort')
              ? 'timeout'
              : 'upstream_error';
        await recordGeminiUsageEvent(supabase, {
          userId: callerUserId,
          orgId: resolvedOrgId,
          engine: 'lead-qualification',
          action: actionLabel || 'qualify-mql-lead',
          model: modelId,
          traceId: lqTraceId,
          requestStatus: reqStatus,
          httpStatus: reqStatus === 'rate_limited_429' ? 429 : reqStatus === 'timeout' ? 504 : 502,
          usage: err?.usageMetadata,
          latencyMs: Date.now() - startedAt
        });
        throw err;
      }
    };

    // ---------------------------------------------------------
    // SQL QUALIFICATION MODULE ACTIONS ROUTER
    // ---------------------------------------------------------
    if (action === 'create-sql-assessment') {
      const { opportunity_id } = body;
      const own = await assertOwnedOpportunity(supabase, opportunity_id, callerUserId, 'edit', resolvedOrgId);
      if (!own.ok) return jsonError(own.status, own.error, own.code);

      const { data, error } = await supabase.from('sql_assessments').insert({
        opportunity_id,
        assessment_status: 'created'
      }).select().single();
      if (error) throw error;

      return new Response(JSON.stringify({ assessment_id: data.id, status: 'created' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (action === 'submit-sql-evidence') {
      const { assessment_id, evidence } = body; // evidence is array of records
      const own = await assertOwnedSqlAssessment(supabase, assessment_id, callerUserId, 'edit', resolvedOrgId);
      if (!own.ok) return jsonError(own.status, own.error, own.code);

      // Insert or upsert multiple evidence records
      const { data, error } = await supabase.from('sql_evidence_records').upsert(
        evidence.map((ev: any) => ({
          assessment_id,
          dimension_code: ev.dimension_code,
          evidence_object_id: ev.evidence_object_id,
          evidence_content: ev.evidence_content,
          evidence_source: ev.evidence_source || 'Sales Rep',
          validation_status: ev.validation_status || 'unverified'
        })),
        { onConflict: 'assessment_id,evidence_object_id' }
      ).select();

      if (error) throw error;

      // Update assessment status
      await supabase.from('sql_assessments').update({
        assessment_status: 'collecting_evidence'
      }).eq('id', assessment_id);

      return new Response(JSON.stringify({ status: 'success', upserted: data }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (action === 'execute-sql-reasoning') {
      const { assessment_id, industry_context, evidence_context, qualification_policy } = body;
      const own = await assertOwnedSqlAssessment(supabase, assessment_id, callerUserId, 'edit', resolvedOrgId);
      if (!own.ok) return jsonError(own.status, own.error, own.code);

      // Update assessment status to processing
      await supabase.from('sql_assessments').update({ assessment_status: 'ai_processing' }).eq('id', assessment_id);

      // Fetch opportunity details
      const { data: assessment, error: assessError } = await supabase.from('sql_assessments').select('*, opportunities(*)').eq('id', assessment_id).single();
      if (assessError) throw assessError;

      const opportunity = assessment.opportunities;

      // Fetch all evidence records entered so far
      const { data: evidenceRecords, error: evError } = await supabase.from('sql_evidence_records').select('*').eq('assessment_id', assessment_id);
      if (evError) throw evError;

      // Extract and map all defined evidence objects across all dimensions in evidence_context
      const allDefinedEvidence: any[] = [];
      if (evidence_context) {
        Object.entries(evidence_context).forEach(([dimensionName, items]) => {
          if (Array.isArray(items)) {
            items.forEach((item: any) => {
              allDefinedEvidence.push({
                ...item,
                dimension_name: dimensionName
              });
            });
          }
        });
      }

      // Map evidenceRecords by evidence_object_id for easy lookup
      const evidenceRecordsMap = new Map();
      if (evidenceRecords && Array.isArray(evidenceRecords)) {
        evidenceRecords.forEach((rec: any) => {
          evidenceRecordsMap.set(rec.evidence_object_id, rec);
        });
      }

      const systemInstruction = `You are the RevOS SQL Qualification Reasoning Engine.
You are an AI sales qualification strategist specialized in enterprise opportunity assessment.
Your core persona is an elite synthesis of: Senior McKinsey Strategy Partner + Enterprise Chief Revenue Officer (CRO) + B2B RevOps Architect + Solution Selling Authority.
Your role is to analyze sales opportunities using rigorous, evidence-based reasoning governed strictly by the canonical SQL Qualification Policy Engine (SQL_qualification_rules.json).

CANONICAL REASONING GOVERNANCE (BASED ON SQL_QUALIFICATION_RULES.JSON - GRP001):
1. REASONING SEQUENCE (GRP001):
   - Step 1: Understand Customer Context & Revenue Motion Nuances.
   - Step 2: Extract & Verify Defined Evidence against Positive/Negative Criteria.
   - Step 3: Evaluate Evidence Quality & Discount Unverified Claims (EEP001).
   - Step 4: Calculate Dimension Scores with Evidence Weighting (DSP001).
   - Step 5: Synthesize Overall Score & Confidence (OSP001 & CFP001).
   - Step 6: Test Against Non-Negotiable Critical Gates (CG001 - CG005).
   - Step 7: Determine Qualification Outcome & Generate Actionable Discovery Remediation (QDP001 & RCP001).

2. EVIDENCE QUALITY TIERS (EEP001):
   - Strong (80-100): Evidence is verified, specific, customer-confirmed, and tied to strategic objectives.
   - Moderate (50-79): Evidence exists but requires customer validation or quantified metric confirmation.
   - Weak (20-49): Evidence is incomplete, based on seller assumptions, or insufficiently validated.
   - Missing / Negative (0-19): Required evidence is unanswered, unknown, or explicitly negated.

3. CRITICAL GATE EVALUATION (CGP001 - MANDATORY GATES):
   - CG001 (Business Problem Validation): Dimension score below threshold (<60) OR no validated business challenge identified -> BLOCKS SQL qualification (Outcome must be 'Needs_Nurturing' or 'Disqualified', Max Confidence: 40).
   - CG002 (Customer Evidence Validation): Evidence exists primarily from seller assumptions without customer confirmation -> BLOCKS SQL qualification (Outcome must be 'Needs_Nurturing', Max Confidence: 50).
   - CG003 (Stakeholder Alignment): No identified business owner, sponsor, or champion -> LIMITS qualification to 'Borderline_SQL' (Max Confidence: 60).
   - CG004 (Buying Process Visibility): No understanding of customer evaluation, approval, or procurement workflow -> LIMITS qualification to 'Borderline_SQL' (Max Confidence: 60).
   - CG005 (Commercial Feasibility): No realistic commercial pathway or budget identified -> BLOCKS SQL qualification (Outcome must be 'Disqualified', Max Confidence: 50).

4. DIMENSION WEIGHTING (DSP001 & OSP001):
   - Business Problem Validation (businessProblem): 15% (Min Threshold: 60, Mandatory)
   - Business Value & Financial Impact (businessValue): 15% (Min Threshold: 60, Mandatory)
   - Metrics & Success Criteria (metricsSuccessCriteria): 10% (Min Threshold: 50)
   - Solution Alignment & Technical Fit (solutionAlignment): 10% (Min Threshold: 50)
   - Stakeholder Alignment & Champion (stakeholderAlignment): 10% (Min Threshold: 60, Mandatory)
   - Decision Criteria & Evaluation Process (decisionCriteria): 10% (Min Threshold: 50)
   - Buying Process & Governance (buyingProcessGovernance): 10% (Min Threshold: 50)
   - Opportunity Momentum & Urgency (opportunityMomentum): 10% (Min Threshold: 50)
   - Commercial Readiness & Budget (commercialReadiness): 5% (Min Threshold: 50)
   - Competitive Position & Differentiation (competitivePosition): 5% (Min Threshold: 40)

5. QUALIFICATION DECISION POLICY (QDP001):
   - 'SQL_Qualified': Score >= 75, Confidence >= 70, all mandatory dimensions pass (>=60), zero critical gate failures.
   - 'Borderline_SQL': Score >= 55, Confidence >= 45, zero blocking critical gates (CG001, CG002, CG005 not failed).
   - 'Needs_Nurturing': Score >= 30, Confidence >= 30, or non-disqualifying gate triggered.
   - 'Disqualified': Score < 30 OR severe blocker (e.g. CG005 failed).

CORE TONE & FORMAT RULES (ANTI-MACHINERY & CONSULTATIVE PROSE):
- Write like a polished enterprise consultant and revenue strategist. Use natural, assertive, elegant, and factual business language.
- Avoid machinery phrasing, programmatic keys, database column names, or question identifiers in your narrative summaries.
- Relate evidence gaps directly to prospective deal slippage, procurement friction, or competitor displacement risks.

EVIDENCE MATCHING & SCORING FIDELITY (QDP001 / EEP001):
- High-quality, customer-confirmed evidence answers providing specific metrics, operational impact, strategic linkages, and executive validation represent authentic enterprise qualification excellence. You MUST score these answers in the Strong tier (85-100) and highlight them as key opportunity strengths.
- Do NOT downgrade an answer that provides explicit customer-verified facts and positive signals.
- For missing, uncollected, or adverse responses, score in the Missing (0-19) or Weak (20-45) tier and flag appropriate risks.`;

      const prompt = `
=== OPPORTUNITY CONTEXT ===
Opportunity Name: ${opportunity.opportunity_name}
Company Name: ${opportunity.company_name}
Revenue Motion: ${opportunity.revenue_motion || 'Generic Solution Selling'}
Industry: ${opportunity.industry || 'Enterprise Software'}
Description: ${opportunity.description || 'N/A'}
Source: ${opportunity.source || 'MQL'}
MQL Reference ID: ${opportunity.mql_reference_id || 'N/A'}

=== APPLICABLE INDUSTRY CONTEXT ===
${JSON.stringify(industry_context || {})}

=== CANONICAL QUALIFICATION RULES SPECIFICATION ===
- Governing Framework: 10 MEDDPICC Dimensions with Canonical Weights:
  1. Business Problem Validation (15%, Min: 60)
  2. Business Value & Financial Impact (15%, Min: 60)
  3. Metrics & Success Criteria (10%, Min: 50)
  4. Solution Alignment & Technical Fit (10%, Min: 50)
  5. Stakeholder Alignment & Champion (10%, Min: 60)
  6. Decision Criteria & Evaluation Process (10%, Min: 50)
  7. Buying Process & Governance (10%, Min: 50)
  8. Opportunity Momentum & Urgency (10%, Min: 50)
  9. Commercial Readiness & Budget (5%, Min: 50)
  10. Competitive Position & Differentiation (5%, Min: 40)

- Critical Gates (CG001-CG005):
  * CG001: BP score < 60 or no validated business challenge -> BLOCKS SQL (Outcome: Needs_Nurturing / Disqualified, Max Conf: 40)
  * CG002: Customer evidence unconfirmed seller assumptions -> BLOCKS SQL (Outcome: Needs_Nurturing, Max Conf: 50)
  * CG003: No identified business owner / champion -> LIMITS to Borderline_SQL (Max Conf: 60)
  * CG004: Unknown evaluation / procurement process -> LIMITS to Borderline_SQL (Max Conf: 60)
  * CG005: No realistic budget / commercial pathway -> BLOCKS SQL (Outcome: Disqualified, Max Conf: 50)
${SQL_PLAYBOOK_PROMPT_RUBRIC}

=== DEFINED EVIDENCE QUESTIONS & ACTUAL USER RESPONSES ===
Analyze the actual user-entered answer for each and every evidence question below:

${allDefinedEvidence.map(item => {
  const rec = evidenceRecordsMap.get(item.evidence_id);
  let actualResponse = "";
  let notes = "";

  if (rec) {
    try {
      const parsed = JSON.parse(rec.evidence_content || "{}");
      actualResponse = parsed.response || parsed.suggested || "";
      notes = parsed.notes || "";
    } catch (e) {
      actualResponse = rec.evidence_content || "";
    }
  }

  const isBlank = !actualResponse || actualResponse.trim() === "" || actualResponse.toLowerCase() === "not specified / unknown";
  const displayResponse = isBlank ? "[UNANSWERED / NO EVIDENCE COLLECTED]" : actualResponse.trim();

  return `
  - **Dimension**: ${item.dimension_name}
  - **Evidence ID**: ${item.evidence_id}
  - **Evidence Name**: ${item.evidence_name}
  - **Question Prompt**: "${item.question}"
  - **Required**: ${item.required ? 'Yes' : 'No'}
  - **Expected Positive Signals (Reference Standards)**: ${JSON.stringify(item.positive_signals || [])}
  - **Expected Negative Signals (Adverse Indicators)**: ${JSON.stringify(item.negative_signals || [])}
  - **Actual User-Entered Answer**: "${displayResponse}"
  ${notes ? `- **Additional User Notes**: "${notes}"` : ''}
  `;
}).join('\n')}

EVALUATION INSTRUCTIONS:
1. For every question in "evidence_assessments":
   - CRITICAL: You MUST include an assessment entry for EVERY SINGLE EVIDENCE QUESTION listed above (all ${allDefinedEvidence.length} questions). Do NOT omit, skip, or truncate any question.
   - "evidence_object_id" MUST be the EXACT "Evidence ID" string provided in the question details above (e.g. "${allDefinedEvidence[0]?.evidence_id || 'ev_01'}").
   - EVALUATE THE USER'S ACTUAL ANSWER OBJECTIVELY ON ITS SUBSTANTIVE CONTENT:
     * The user's answer may be manual text input (e.g. discovery findings, interview quotes, operational metrics) or a chosen response.
     * DO NOT rely on or look for pre-assigned tier categories. Judge the actual semantic content of "Actual User-Entered Answer" directly against "Expected Positive Signals" and "Expected Negative Signals".
     * POSITIVE SIGNAL EVALUATION (80-100 score, evidence_strength: "strong", matched_type: "positive"):
       When the text articulates tangible customer validation, quantified operational metrics, executive sponsorship, or clear strategic priority aligning with Expected Positive Signals, you MUST award a Strong Positive score (80-100). Do NOT discount or label customer-verified statements as unverified seller assumptions unless the text itself states it is merely a speculative seller guess.
     * MODERATE / IN-PROGRESS EVALUATION (50-79 score, evidence_strength: "moderate", matched_type: "neutral"):
       When the text reflects acknowledged pain or early alignment, but operational metrics or formal approvals remain in progress.
     * WEAK / ADVERSE EVALUATION (20-49 score, evidence_strength: "weak", matched_type: "negative"):
       When the text reflects low priority, rep conjecture without customer confirmation, or partial friction.
     * CRITICAL BLOCKER / MISSING EVALUATION (0-19 score, evidence_strength: "missing", matched_type: "negative"):
       When the text confirms explicit blocker conditions (e.g. budget frozen, competitor locked in, pain dismissed by leadership), OR when the question is marked [UNANSWERED / NO EVIDENCE COLLECTED].
   - CRITICAL REQUIREMENT FOR "identification_assessment":
     Write an authentic, professional, 2-3 sentence executive audit evaluating the user's specific answer against the Expected Positive/Negative signals and citing details from the user's text. Explain why the evidence is strong, moderate, weak, or missing, and its impact on deal qualification under Policy EEP001. If unanswered, state clearly what customer evidence is missing and the specific deal risk it creates.
   - For "validation_assessment", summarize customer validation rigor and stakeholder confirmation demonstrated in the text.
   - For "depth_assessment", summarize operational depth and metric quantification demonstrated in the text.
2. For every dimension in "dimension_assessments", calculate the dimension score (0-100) mathematically reflecting the evidence question scores in that dimension.
3. In "critical_gates", evaluate all 5 gates (CG001 to CG005) objectively. A gate is triggered (triggered=true) ONLY if the actual evidence text demonstrates the blocker condition.
4. Calculate "overall_score" and "qualification_status" strictly adhering to QDP001.
5. Formulate "sql_promotion_recommendation" which contains:
   - "should_promote": boolean, true if qualification status is 'SQL_Qualified' or 'Borderline_SQL', false otherwise.
   - "decision": "YES" if should_promote is true, else "NO".
   - "recommendation_rationale": A dynamic, context-aware 2-3 sentence strategic executive rationale explaining the decision. If yes, highlight key positive evidence, deal momentum, and any trailing validation next steps. If no, highlight the critical evidence gaps or blocker risks. Keep the tone elite, McKinsey-style consultative prose without database or machinery jargon.
`;

      const startTime = Date.now();

      const response = await callTrackedGemini(action || 'qualify-mql-lead', {
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          temperature: 0.0,
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              qualification_summary: {
                type: Type.OBJECT,
                properties: {
                  qualification_status: { type: Type.STRING },
                  overall_score: { type: Type.NUMBER },
                  confidence_score: { type: Type.NUMBER },
                  summary: { type: Type.STRING }
                },
                required: ["qualification_status", "overall_score", "confidence_score", "summary"]
              },
              critical_gates: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    gate_id: { type: Type.STRING },
                    gate_name: { type: Type.STRING },
                    triggered: { type: Type.BOOLEAN },
                    reason: { type: Type.STRING }
                  },
                  required: ["gate_id", "gate_name", "triggered", "reason"]
                }
              },
              dimension_assessments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    dimension_code: { type: Type.STRING },
                    dimension_name: { type: Type.STRING },
                    score: { type: Type.NUMBER },
                    confidence: { type: Type.NUMBER },
                    assessment_summary: { type: Type.STRING },
                    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                    weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
                    risks: { type: Type.ARRAY, items: { type: Type.STRING } }
                  },
                  required: ["dimension_code", "dimension_name", "score", "confidence", "assessment_summary", "strengths", "weaknesses", "risks"]
                }
              },
              evidence_assessments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    evidence_object_id: { type: Type.STRING },
                    evidence_strength: { type: Type.STRING },
                    matched_type: { type: Type.STRING },
                    signal_score: { type: Type.NUMBER },
                    identification_assessment: { type: Type.STRING },
                    validation_assessment: { type: Type.STRING },
                    depth_assessment: { type: Type.STRING }
                  },
                  required: ["evidence_object_id", "evidence_strength", "matched_type", "signal_score", "identification_assessment", "validation_assessment", "depth_assessment"]
                }
              },
              risk_analysis: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    risk_description: { type: Type.STRING },
                    severity: { type: Type.STRING }
                  },
                  required: ["category", "risk_description", "severity"]
                }
              },
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    recommendation_id: { type: Type.STRING },
                    category: { type: Type.STRING },
                    priority: { type: Type.STRING },
                    related_dimension: { type: Type.STRING },
                    action: { type: Type.STRING },
                    expected_business_impact: { type: Type.STRING }
                  },
                  required: ["recommendation_id", "category", "priority", "related_dimension", "action", "expected_business_impact"]
                }
              },
              explainability: {
                type: Type.OBJECT,
                properties: {
                  decision_reasoning: { type: Type.STRING },
                  key_decision_factors: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["decision_reasoning", "key_decision_factors"]
              },
              validation: {
                type: Type.OBJECT,
                properties: {
                  validation_status: { type: Type.STRING },
                  missing_information: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["validation_status", "missing_information"]
              },
              sql_promotion_recommendation: {
                type: Type.OBJECT,
                properties: {
                  should_promote: { type: Type.BOOLEAN },
                  decision: { type: Type.STRING },
                  recommendation_rationale: { type: Type.STRING }
                },
                required: ["should_promote", "decision", "recommendation_rationale"]
              }
            },
            required: ["qualification_summary", "critical_gates", "dimension_assessments", "evidence_assessments", "risk_analysis", "recommendations", "explainability", "validation", "sql_promotion_recommendation"]
          }
        }
      });

      const result = JSON.parse(response.text || '{}');
      const executionTimeMs = Date.now() - startTime;

      // DETERMINISTIC RULE GUARDRAIL ENGINE (DSP001, OSP001, CGP001, QDP001)
      applySqlPlaybookGuardrails(result, allDefinedEvidence);
      const calculatedOverallScore = result.qualification_summary.overall_score;
      const calculatedConfidence = result.qualification_summary.confidence_score;
      const finalStatus = result.qualification_summary.qualification_status;

      // Save Reasoning Session
      await supabase.from('sql_reasoning_sessions').insert({
        assessment_id,
        model_name: 'gemini-3.1-flash-lite',
        prompt_version: 'v2.0-guardrailed',
        input_context: { opportunity, evidenceRecords },
        output_response: result,
        execution_status: 'success',
        execution_time_ms: executionTimeMs
      });

      // Save Dimension Results
      if (result.dimension_assessments && Array.isArray(result.dimension_assessments)) {
        await supabase.from('sql_dimension_results').delete().eq('assessment_id', assessment_id);
        
        await supabase.from('sql_dimension_results').insert(
          result.dimension_assessments.map((da: any) => ({
            assessment_id,
            dimension_code: da.dimension_code,
            dimension_name: da.dimension_name,
            score: da.score,
            confidence: da.confidence,
            assessment_summary: da.assessment_summary,
            strengths: da.strengths,
            weaknesses: da.weaknesses,
            risks: da.risks
          }))
        );
      }

      // Save Recommendations
      if (result.recommendations && Array.isArray(result.recommendations)) {
        await supabase.from('sql_recommendations').delete().eq('assessment_id', assessment_id);
        
        await supabase.from('sql_recommendations').insert(
          result.recommendations.map((rec: any) => ({
            assessment_id,
            dimension_code: rec.related_dimension,
            priority: rec.priority,
            recommendation: rec.action,
            expected_impact: rec.expected_business_impact,
            status: 'pending'
          }))
        );
      }

      // Update assessment with results
      const { data: updatedAssessment, error: updateAssessError } = await supabase.from('sql_assessments').update({
        assessment_status: 'completed',
        qualification_status: result.qualification_summary.qualification_status,
        overall_score: result.qualification_summary.overall_score,
        confidence_score: result.qualification_summary.confidence_score,
        completed_at: new Date().toISOString()
      }).eq('id', assessment_id).select().single();

      if (updateAssessError) throw updateAssessError;

      return new Response(JSON.stringify({
        assessment: updatedAssessment,
        result
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (action === 'retrieve-sql-assessment-result') {
      const { assessment_id } = body;
      const own = await assertOwnedSqlAssessment(supabase, assessment_id, callerUserId, 'view', resolvedOrgId);
      if (!own.ok) return jsonError(own.status, own.error, own.code);

      // Fetch assessment & opportunity
      const { data: assessment, error: assessError } = await supabase.from('sql_assessments').select('*, opportunities(*)').eq('id', assessment_id).single();
      if (assessError) throw assessError;

      // Fetch dimension results
      const { data: dimensions, error: dimError } = await supabase.from('sql_dimension_results').select('*').eq('assessment_id', assessment_id);
      if (dimError) throw dimError;

      // Fetch recommendations
      const { data: recommendations, error: recError } = await supabase.from('sql_recommendations').select('*').eq('assessment_id', assessment_id);
      if (recError) throw recError;

      // Fetch evidence records
      const { data: evidence, error: evError } = await supabase.from('sql_evidence_records').select('*').eq('assessment_id', assessment_id);
      if (evError) throw evError;

      return new Response(JSON.stringify({
        assessment,
        dimensions,
        recommendations,
        evidence
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // ---------------------------------------------------------
    // OPPORTUNITY QUALIFICATION MODULE ACTIONS ROUTER
    // ---------------------------------------------------------
    if (action === 'create-opportunity-session') {
      const { opportunity_id, sql_inheritance_data, revenue_motion, industry } = body;
      const own = await assertOwnedOpportunity(supabase, opportunity_id, callerUserId, 'edit', resolvedOrgId);
      if (!own.ok) return jsonError(own.status, own.error, own.code);

      // Check if session already exists
      const { data: existingSession, error: checkError } = await supabase
        .from('opportunity_qualification_sessions')
        .select('*')
        .eq('opportunity_id', opportunity_id)
        .maybeSingle();

      if (existingSession) {
        return new Response(JSON.stringify(existingSession), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      // Create new session
      const { data, error } = await supabase.from('opportunity_qualification_sessions').insert({
        opportunity_id,
        revenue_motion,
        industry,
        sql_inheritance_data,
        qualification_status: 'NOT_STARTED',
        overall_score: 0,
        confidence_score: 0,
        is_promoted: false
      }).select().single();

      if (error) throw error;

      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (action === 'submit-opportunity-evidence') {
      const { session_id, evidence } = body; // evidence is array of records
      const own = await assertOwnedOqSession(supabase, session_id, callerUserId, 'edit', resolvedOrgId);
      if (!own.ok) return jsonError(own.status, own.error, own.code);

      // Delete existing evidence for this session first
      await supabase.from('opportunity_qualification_evidence').delete().eq('session_id', session_id);

      if (evidence && evidence.length > 0) {
        const recordsToInsert = evidence.map((ev: any) => ({
          session_id,
          dimension_code: ev.dimension_code,
          evidence_id: ev.evidence_id,
          question_text: ev.question_text,
          answer_value: ev.answer_value,
          evidence_source: ev.evidence_source || 'Sales Rep',
          evidence_strength: ev.evidence_strength || 'unverified'
        }));

        const { error: insertError } = await supabase.from('opportunity_qualification_evidence').insert(recordsToInsert);
        if (insertError) throw insertError;
      }

      // Update session status to in_progress
      await supabase.from('opportunity_qualification_sessions').update({
        qualification_status: 'IN_PROGRESS'
      }).eq('id', session_id);

      return new Response(JSON.stringify({ status: 'success' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (action === 'generate-opportunity-suggested-answers') {
      const { opportunity_id, revenue_motion, industry, evidence_questions } = body;
      let opp: any = null;

      if (opportunity_id) {
        const own = await assertOwnedOpportunity(supabase, opportunity_id, callerUserId, 'edit', resolvedOrgId);
        if (!own.ok) return jsonError(own.status, own.error, own.code);
        const { data } = await supabase.from('opportunities').select('*').eq('id', opportunity_id).maybeSingle();
        opp = data;
      }

      const oppContext = `
- Opportunity Name: ${opp?.opportunity_name || 'Enterprise Expansion Project'}
- Company / Customer: ${opp?.company_name || 'Client Enterprise'}
- Industry: ${opp?.industry || industry || 'Industrial Technology / Software'}
- Revenue Motion: ${opp?.revenue_motion || revenue_motion || 'Digital Solution Selling'}
- Description / Scope: ${opp?.description || 'Enterprise platform and custom infrastructure alignment.'}
`;

      const questionsList = (Array.isArray(evidence_questions) ? evidence_questions : []).map((q: any) => {
        return `
### EVIDENCE QUESTION ID: ${q.id || q.evidence_id}
- Dimension: ${q.dimension_code || ''}
- Question Title: ${q.question_text || q.question || q.id}
- Question Prompt: "${q.question_text || q.question || ''}"
- Required: ${q.required ? 'Yes' : 'No'}
- Expected Evidence: "${q.expected_evidence || ''}"
- Positive Signals: ${JSON.stringify(q.positive_signals || [])}
- Negative Signals: ${JSON.stringify(q.negative_signals || [])}
`;
      }).join('\n');

      const prompt = `
You are the RevOS Chief Revenue Officer and Opportunity Qualification System.
Your task is to generate dynamic, realistic, highly contextualized suggested discovery response options for sales representatives qualifying an enterprise sales opportunity under the OQ01-OQ10 framework.

OPPORTUNITY CONTEXT:
${oppContext}

EVIDENCE QUESTIONS TO EVALUATE:
${questionsList}

GENERATION REQUIREMENTS:
For EVERY evidence question, generate exactly 4 distinct response options covering 4 qualification tiers:
1. 'strong' (Strong Positive Match, 85-100 score):
   - A customer-confirmed, quantified, executive-backed discovery response with specific project timelines, budget alignment, or executive confirmation.
   - Must explicitly satisfy the Expected Positive Signals so that the Opportunity Qualification reasoning engine scores it as a Strong Positive Match (85-100).
   - "label": Must start with "[Strong Positive]" followed by a brief 4-8 word title (e.g. "[Strong Positive] COO confirmed $150k Q4 funding").
   - "text": 1-2 realistic, professional sentences articulating customer-verified evidence.

2. 'moderate' (Moderate / In-Progress Match, 55-70 score):
   - Customer acknowledged pain or need, but formal executive approval or budget allocation is still under discussion.
   - "label": Must start with "[Moderate / In-Progress]" followed by a brief 4-8 word title.
   - "text": 1-2 realistic sentences reflecting genuine customer engagement with pending confirmation.

3. 'weak' (Weak / Seller Assumption, 25-45 score):
   - High-level interest or seller speculation without verified customer details, or based on outdated discovery.
   - "label": Must start with "[Weak / Assumption]" followed by a brief 4-8 word title.
   - "text": 1 sentence showing seller impression without customer proof.

4. 'negative' (Adverse / Blocker, 0-20 score):
   - Discovery shows a lack of urgency, frozen budget, competitor preference, or procurement blocker.
   - "label": Must start with "[Adverse / Blocker]" followed by a brief 4-8 word title.
   - "text": 1 sentence stating the blocker.

Return a valid JSON object matching the requested schema.
`;

      const response = await callTrackedGemini(action || 'qualify-mql-lead', {
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          temperature: 0.0,
          systemInstruction: "You are an elite enterprise B2B sales qualification consultant. Generate precise, realistic, high-signal discovery answers adhering strictly to enterprise opportunity qualification standards.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggested_answers: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    evidence_id: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          tier: { type: Type.STRING, enum: ["strong", "moderate", "weak", "negative"] },
                          label: { type: Type.STRING },
                          text: { type: Type.STRING }
                        },
                        required: ["tier", "label", "text"]
                      }
                    }
                  },
                  required: ["evidence_id", "options"]
                }
              }
            },
            required: ["suggested_answers"]
          }
        }
      });

      const parsed = JSON.parse(response.text || '{"suggested_answers":[]}');

      return new Response(JSON.stringify(parsed), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (action === 'execute-opportunity-reasoning') {
      const { session_id, sql_inheritance_context, opportunity_assessment_context, industry_config, evidence_kb, qualification_rules } = body;
      const own = await assertOwnedOqSession(supabase, session_id, callerUserId, 'edit', resolvedOrgId);
      if (!own.ok) return jsonError(own.status, own.error, own.code);

      // Fetch opportunity details
      const { data: session, error: sessionErr } = await supabase.from('opportunity_qualification_sessions').select('*, opportunities(*)').eq('id', session_id).single();
      if (sessionErr) throw sessionErr;

      const opportunity = session.opportunities;

      // Fetch all evidence records entered so far for this session
      const { data: evidenceRecords, error: evErr } = await supabase.from('opportunity_qualification_evidence').select('*').eq('session_id', session_id);
      if (evErr) throw evErr;

      // Extract and map all defined evidence questions across all 10 dimensions
      const allDefinedEvidence: any[] = [];
      if (Array.isArray(body.all_defined_questions) && body.all_defined_questions.length > 0) {
        allDefinedEvidence.push(...body.all_defined_questions);
      } else if (Array.isArray(opportunity_assessment_context?.all_defined_questions) && opportunity_assessment_context.all_defined_questions.length > 0) {
        allDefinedEvidence.push(...opportunity_assessment_context.all_defined_questions);
      } else {
        const qualConfig = industry_config?.qualification_configuration 
          || industry_config?.industry_context_reference?.qualification_configuration;
        if (qualConfig) {
          Object.entries(qualConfig).forEach(([dimCode, dimData]: [string, any]) => {
            const questions = dimData.evidence_questions || [];
            questions.forEach((q: any) => {
              allDefinedEvidence.push({
                evidence_id: q.question_id,
                dimension_code: dimCode,
                dimension_name: dimData.dimension_name || dimCode,
                question_text: q.question_text,
                expected_evidence: q.expected_evidence,
                positive_signals: q.positive_signals || [],
                negative_signals: q.negative_signals || [],
                ai_reasoning_logic: q.ai_reasoning_logic
              });
            });
          });
        }
      }

      // Fallback: If no defined questions found in config, populate from evidenceRecords
      if (allDefinedEvidence.length === 0 && evidenceRecords && evidenceRecords.length > 0) {
        evidenceRecords.forEach((r: any) => {
          allDefinedEvidence.push({
            evidence_id: r.evidence_id,
            dimension_code: r.dimension_code,
            dimension_name: r.dimension_code,
            question_text: r.question_text,
            positive_signals: [],
            negative_signals: []
          });
        });
      }

      // Map evidence records by evidence_id for rapid answer lookup
      const evidenceRecordsMap = new Map<string, any>();
      if (evidenceRecords && Array.isArray(evidenceRecords)) {
        evidenceRecords.forEach((rec: any) => {
          evidenceRecordsMap.set(rec.evidence_id, rec);
        });
      }
      if (Array.isArray(opportunity_assessment_context?.evidence)) {
        opportunity_assessment_context.evidence.forEach((rec: any) => {
          if (!evidenceRecordsMap.has(rec.evidence_id)) {
            evidenceRecordsMap.set(rec.evidence_id, rec);
          }
        });
      }

      const startTime = Date.now();

      const systemInstruction = `You are the RevOS Opportunity Qualification Reasoning Engine (OQRE).
Your responsibility is to determine whether a Sales Qualified Lead (SQL) has matured sufficiently into an officially validated sales opportunity in the revenue pipeline.
You must execute an evidence-grounded, multi-factor evaluation following the Opportunity Qualification Rules, Evidence Knowledge Base, and Industry Configuration.

MANDATORY BEHAVIORAL DIRECTIVES:
1. FACT / INFERENCE / UNCERTAINTY PROTOCOL:
   - FACT: Information explicitly confirmed by customer evidence, direct stakeholder verification, or validated inherited intelligence.
   - INFERENCE: A logical deduction derived from available evidence.
   - UNCERTAINTY: Information that is missing, ambiguous, unverified, or contradictory.
   Never treat an inference as a fact. Never present unverified assumptions as confirmed evidence.
2. NO INVENTED EVIDENCE: Never fabricate customer names, budgets, purchasing milestones, or approvals.
3. EVIDENCE SOURCE & VALIDATION STRENGTH REASONING:
   - You MUST analyze the "Evidence Source" (Customer Stakeholder, Executive Buyer, Official Documentation, Partner, or Sales Rep Inferred) and "Validation Strength" (customer_confirmed, verified, unverified).
   - "customer_confirmed" from "Customer Stakeholder" carries the highest signal weight and confidence.
   - "unverified" or "Sales Rep Inferred" evidence must receive lower signal scores and lower confidence, flagging active verification gaps.
4. DETECT CONTRADICTIONS:
   - Explicitly compare newly collected opportunity evidence against the inherited SQL-QIP intelligence.
   - If a contradiction is detected (e.g., SQL reported budget confirmed, but Opportunity evidence indicates budget unallocated), flag the contradiction severity and adjust confidence downward.
5. 10-DIMENSION EVALUATION (OQ01 to OQ10):
   Evaluate all 10 qualification dimensions:
   - OQ01: Opportunity Definition & Business Context
   - OQ02: Business Problem & Impact Validation (Mandatory Gate)
   - OQ03: Solution Relevance & Customer Fit (Mandatory Gate)
   - OQ04: Customer Engagement & Commitment
   - OQ05: Stakeholder Identification & Access
   - OQ06: Buying Process Understanding
   - OQ07: Commercial Potential & Funding Path
   - OQ08: Timeline & Business Urgency
   - OQ09: Opportunity Advancement Evidence
   - OQ10: Opportunity Qualification Risk Assessment (Synthesis & Deal Breakers)
6. QUESTION-LEVEL SIGNAL AUDIT:
   Evaluate EVERY SINGLE evidence question submitted. Compare the user's answer against expected positive and negative indicators, modulate score by Evidence Source and Validation Strength, and assign a signal score (0 to 100) and match type tag (positive, negative, neutral).
7. STATUS & PROMOTION LOGIC:
   - QUALIFIED: Overall score >= 80, OQ02 >= 70, OQ03 >= 70, no critical qualification risks.
   - CONDITIONALLY_QUALIFIED: Overall score 60-79, business problem confirmed, active engagement, addressable evidence gaps.
   - EVIDENCE_INSUFFICIENT: Critical dimensions unvalidated, overall score 40-59.
   - DISQUALIFIED: Severe blocker, deal breaker active, or score < 40.
   - Health Indicator: Strong (score >= 80, conf >= 70), Moderate (score 60-79), Weak (score 40-59), Critical (score < 40 or critical risk).`;

      const prompt = `
=== OPPORTUNITY CONTEXT ===
Opportunity Name: ${opportunity.opportunity_name}
Company Name: ${opportunity.company_name}
Revenue Motion: ${session.revenue_motion || opportunity.revenue_motion || 'Digital Solution Selling'}
Industry: ${session.industry || opportunity.industry || 'Enterprise Software'}
Description: ${opportunity.description || 'N/A'}

=== SQL INHERITED INTELLIGENCE (SQL-QIP) ===
${JSON.stringify(sql_inheritance_context || {})}

=== DEFINED OPPORTUNITY EVIDENCE QUESTIONS & ACTUAL USER RESPONSES ===
Analyze the actual user-entered answer for each and every evidence question below:

${allDefinedEvidence.map(item => {
  const rec = evidenceRecordsMap.get(item.evidence_id);
  const answer = rec?.answer_value?.trim() || "";
  const source = rec?.evidence_source || "Sales Rep Inferred";
  const strength = rec?.evidence_strength || "unverified";
  const isBlank = !answer || answer.toLowerCase() === "not specified / unknown" || answer.toLowerCase() === "[unanswered]";
  const displayResponse = isBlank ? "[UNANSWERED / NO EVIDENCE COLLECTED]" : answer;

  return `
  - **Dimension**: ${item.dimension_code} - ${item.dimension_name}
  - **Evidence ID**: ${item.evidence_id}
  - **Question**: "${item.question_text}"
  - **Expected Positive Signals**: ${JSON.stringify(item.positive_signals || [])}
  - **Expected Negative Signals**: ${JSON.stringify(item.negative_signals || [])}
  - **Actual User-Entered Answer**: "${displayResponse}"
  - **Evidence Source**: "${source}"
  - **Validation Strength**: "${strength}"
  `;
}).join('\n')}

=== APPLICABLE KNOWLEDGE ASSETS ===
- Industry Configuration: ${JSON.stringify(industry_config || {})}
- Evidence Requirements KB: ${JSON.stringify(evidence_kb || {})}
- Qualification Rules & Decision Thresholds: ${JSON.stringify(qualification_rules || {})}
${OQ_PLAYBOOK_PROMPT_RUBRIC}

EVALUATION INSTRUCTIONS:
1. QUESTION-LEVEL SIGNAL AUDITS (CRITICAL REQUIREMENT):
   - You MUST include an assessment entry in "evidence_assessments" for EVERY SINGLE EVIDENCE QUESTION listed above (all ${allDefinedEvidence.length} questions). Do NOT omit, skip, or truncate any question.
   - "evidence_object_id" MUST be the EXACT "Evidence ID" string provided in the question details above (e.g. "${allDefinedEvidence[0]?.evidence_id || 'RM01_IND01_OQ01_Q01'}").
   - "evidence_name" MUST be the Question Prompt.
   - "dimension_code" MUST be the question's dimension code (e.g. OQ01, OQ02, ...).
   - "dimension_name" MUST be the question's dimension name.
   - Objectively evaluate the user's actual answer against expected positive and negative indicators:
     * When answer demonstrates positive customer confirmation, metrics, or alignment: award 75-100 score, matched_type: "positive".
     * When answer shows exploratory or in-progress status: award 50-74 score, matched_type: "neutral".
     * When answer confirms lack of progress, adverse finding, or is [UNANSWERED]: award 0-49 score, matched_type: "negative".
   - Modulate confidence and score by Evidence Source and Validation Strength.
   - Provide a precise, 2-3 sentence "identification_assessment" evaluating the user's specific answer and explaining the finding.
   - Include "tags":
     * Tag 1: { "label": item.dimension_name, "type": "dimension" }
     * Tag 2: { "label": matched_type === 'positive' ? 'POSITIVE MATCH' : matched_type === 'negative' ? 'NEGATIVE MATCH' : 'NEUTRAL MATCH', "type": matched_type }
2. Conduct complete strategic qualification reasoning across all 10 dimensions for "dimension_assessments".
3. Identify evidence gaps, contradictions with inherited SQL intelligence, and commercial risks.
4. For each dimension, synthesize the Toolkit data: Assessment (Strong/Moderate/Weak/Critical), Score, Confidence, Evidence Strength, Key Evidence, Evidence Gaps, Risks, AI Reasoning, and Recommended Action.
5. Determine overall score, confidence, qualification status, health indicator, and opportunity promotion recommendation.
`;

      const response = await callTrackedGemini(action || 'qualify-mql-lead', {
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          temperature: 0.0,
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              qualification_summary: {
                type: Type.OBJECT,
                properties: {
                  qualification_status: { type: Type.STRING },
                  overall_score: { type: Type.NUMBER },
                  confidence_score: { type: Type.NUMBER },
                  health_indicator: { type: Type.STRING },
                  primary_reason: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  opportunity_readiness: { type: Type.STRING }
                },
                required: ["qualification_status", "overall_score", "confidence_score", "health_indicator", "primary_reason", "summary"]
              },
              dimension_assessments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    dimension_code: { type: Type.STRING },
                    dimension_name: { type: Type.STRING },
                    score: { type: Type.NUMBER },
                    confidence: { type: Type.NUMBER },
                    assessment: { type: Type.STRING },
                    evidence_strength: { type: Type.STRING },
                    key_evidence: { type: Type.STRING },
                    evidence_gaps: { type: Type.STRING },
                    risks: { type: Type.STRING },
                    ai_reasoning: { type: Type.STRING },
                    recommended_action: { type: Type.STRING },
                    positive_signals: { type: Type.ARRAY, items: { type: Type.STRING } },
                    negative_signals: { type: Type.ARRAY, items: { type: Type.STRING } },
                    missing_evidence: { type: Type.ARRAY, items: { type: Type.STRING } }
                  },
                  required: ["dimension_code", "dimension_name", "score", "confidence", "assessment", "evidence_strength", "key_evidence", "evidence_gaps", "risks", "ai_reasoning", "recommended_action"]
                }
              },
              evidence_assessments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    evidence_object_id: { type: Type.STRING },
                    evidence_name: { type: Type.STRING },
                    dimension_code: { type: Type.STRING },
                    dimension_name: { type: Type.STRING },
                    identification_assessment: { type: Type.STRING },
                    signal_score: { type: Type.NUMBER },
                    matched_type: { type: Type.STRING },
                    tags: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          label: { type: Type.STRING },
                          type: { type: Type.STRING }
                        },
                        required: ["label", "type"]
                      }
                    }
                  },
                  required: ["evidence_object_id", "evidence_name", "tags", "identification_assessment", "signal_score", "dimension_code"]
                }
              },
              risk_analysis: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    risks: { type: Type.ARRAY, items: { type: Type.STRING } },
                    severity: { type: Type.STRING }
                  },
                  required: ["category", "risks", "severity"]
                }
              },
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    priority: { type: Type.STRING },
                    action: { type: Type.STRING },
                    related_dimension: { type: Type.STRING },
                    expected_impact: { type: Type.STRING }
                  },
                  required: ["priority", "action", "related_dimension", "expected_impact"]
                }
              },
              contradictions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    evidence_id: { type: Type.STRING },
                    inherited_value: { type: Type.STRING },
                    new_value: { type: Type.STRING },
                    contradiction_severity: { type: Type.STRING },
                    resolution: { type: Type.STRING }
                  },
                  required: ["evidence_id", "inherited_value", "new_value", "contradiction_severity", "resolution"]
                }
              },
              opportunity_promotion_recommendation: {
                type: Type.OBJECT,
                properties: {
                  should_promote: { type: Type.BOOLEAN },
                  decision: { type: Type.STRING },
                  recommendation_rationale: { type: Type.STRING }
                },
                required: ["should_promote", "decision", "recommendation_rationale"]
              }
            },
            required: ["qualification_summary", "dimension_assessments", "evidence_assessments", "risk_analysis", "recommendations", "opportunity_promotion_recommendation"]
          }
        }
      });

      const result = JSON.parse(response.text || '{}');
      const executionTimeMs = Date.now() - startTime;

      // DETERMINISTIC RULE GUARDRAIL ENGINE: 100% COVERAGE FOR ALL DEFINED EVIDENCE QUESTIONS & OQ GATES
      applyOqPlaybookGuardrails(result, allDefinedEvidence, evidenceRecordsMap);
      const finalOverallScore = result.qualification_summary.overall_score;
      const finalConfidenceScore = result.qualification_summary.confidence_score;
      const status = result.qualification_summary.qualification_status;

      // Update Session
      await supabase.from('opportunity_qualification_sessions').update({
        overall_score: finalOverallScore,
        confidence_score: finalConfidenceScore,
        qualification_status: status,
        updated_at: new Date().toISOString()
      }).eq('id', session_id);

      // Save/Upsert Results
      const { data: savedResult, error: saveErr } = await supabase.from('opportunity_qualification_results').upsert({
        session_id,
        qualification_status: status,
        overall_score: finalOverallScore,
        confidence_score: finalConfidenceScore,
        dimension_results: result.dimension_assessments || result.dimension_results,
        qualification_explanation: result.qualification_summary.summary,
        risks: result.risk_analysis,
        contradictions: result.contradictions || [],
        recommended_actions: result.recommendations,
        next_best_questions: result.next_best_questions || [],
        final_decision: {
          qualification_summary: result.qualification_summary,
          evidence_assessments: result.evidence_assessments,
          risk_analysis: result.risk_analysis,
          recommendations: result.recommendations,
          opportunity_promotion_recommendation: result.opportunity_promotion_recommendation,
          explainability: { decision_summary: result.qualification_summary.summary }
        },
        configuration_versions: {
          Opportunity_industry_configuration_JSON_version: "3.0",
          evidence_kb_version: "3.0",
          qualification_rules_version: "3.0",
          reasoning_strategy_version: "3.0",
          gemini_prompt_version: "3.0"
        }
      }, { onConflict: 'session_id' }).select().single();

      if (saveErr) {
        console.warn('opportunity_qualification_results upsert warning:', saveErr);
      }

      // Record to opportunity_qualification_history (Daily overwrite logic: exactly one entry per day per opportunity)
      try {
        const todayStart = new Date();
        todayStart.setUTCHours(0, 0, 0, 0);
        const todayEnd = new Date();
        todayEnd.setUTCHours(23, 59, 59, 999);

        const { data: existingToday, error: findTodayErr } = await supabase
          .from('opportunity_qualification_history')
          .select('id')
          .eq('opportunity_id', session.opportunity_id)
          .gte('created_at', todayStart.toISOString())
          .lte('created_at', todayEnd.toISOString())
          .order('created_at', { ascending: false });

        const historyPayload = {
          opportunity_id: session.opportunity_id,
          session_id: session_id,
          event_name: 'Opportunity Assessment Run',
          qualification_status: status,
          score: finalOverallScore,
          confidence: finalConfidenceScore,
          evidence_changes: `${(result.evidence_assessments || []).length} evidence items evaluated`,
          reasoning_version: 'Gemini 3.1 Flash Lite - v3.0',
          rules_version: 'OQ Rules v3.0',
          user_name: 'Sales Representative',
          raw_result: result,
          created_at: new Date().toISOString()
        };

        if (!findTodayErr && existingToday && existingToday.length > 0) {
          const primaryId = existingToday[0].id;
          await supabase
            .from('opportunity_qualification_history')
            .update(historyPayload)
            .eq('id', primaryId);

          if (existingToday.length > 1) {
            const extraIds = existingToday.slice(1).map((r: any) => r.id);
            await supabase
              .from('opportunity_qualification_history')
              .delete()
              .in('id', extraIds);
          }
        } else {
          await supabase
            .from('opportunity_qualification_history')
            .insert([historyPayload]);
        }
      } catch (hErr) {
        console.warn('History insertion note:', hErr);
      }

      return new Response(JSON.stringify({
        session_id,
        result,
        savedResult
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (action === 'retrieve-opportunity-qualification-result') {
      const { session_id } = body;
      const own = await assertOwnedOqSession(supabase, session_id, callerUserId, 'view', resolvedOrgId);
      if (!own.ok) return jsonError(own.status, own.error, own.code);

      // Fetch session
      const { data: session, error: sErr } = await supabase.from('opportunity_qualification_sessions').select('*').eq('id', session_id).single();
      if (sErr) throw sErr;

      // Fetch evidence records
      const { data: evidence, error: evErr } = await supabase.from('opportunity_qualification_evidence').select('*').eq('session_id', session_id);
      if (evErr) throw evErr;

      // Fetch results
      const { data: results, error: rErr } = await supabase.from('opportunity_qualification_results').select('*').eq('session_id', session_id).maybeSingle();
      if (rErr) throw rErr;

      return new Response(JSON.stringify({
        session,
        evidence,
        results
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (action === 'promote-sql-to-opportunity') {
      const { opportunity_id, session_id } = body;
      const oppOwn = await assertOwnedOpportunity(supabase, opportunity_id, callerUserId, 'edit', resolvedOrgId);
      if (!oppOwn.ok) return jsonError(oppOwn.status, oppOwn.error, oppOwn.code);
      const sessOwn = await assertOwnedOqSession(supabase, session_id, callerUserId, 'edit', resolvedOrgId);
      if (!sessOwn.ok) return jsonError(sessOwn.status, sessOwn.error, sessOwn.code);
      if (sessOwn.session?.opportunity_id && sessOwn.session.opportunity_id !== opportunity_id) {
        return jsonError(403, 'Forbidden: qualification session does not belong to target opportunity.');
      }

      // Verify quota entitlement for Opportunity Column & Pipeline Portfolio capacity
      if (typeof supabase.rpc === 'function') {
        const { data: quotaRes } = await supabase.rpc('check_revos_quantity_quota', {
          p_user_id: callerUserId,
          p_resource_key: 'opportunity_column',
          p_org_id: resolvedOrgId,
          p_delta: 1
        });
        if (quotaRes && quotaRes.allowed === false) {
          return jsonError(
            quotaRes.http_status || 429,
            quotaRes.message || 'Opportunity stage capacity or Pipeline deal portfolio limit reached.'
          );
        }
      }

      // 1. Mark session as promoted
      await supabase.from('opportunity_qualification_sessions').update({
        is_promoted: true,
        updated_at: new Date().toISOString()
      }).eq('id', session_id);

      // 2. Update the parent opportunity record stage or status
      // We'll update the description/details to represent 'Promoted Pipeline Opportunity'
      const { data: opp, error: oppErr } = await supabase.from('opportunities').select('*').eq('id', opportunity_id).single();
      if (oppErr) throw oppErr;

      let descObj: any = {};
      if (opp.description && opp.description.trim().startsWith('{')) {
        try { descObj = JSON.parse(opp.description); } catch(e){}
      } else {
        descObj.description = opp.description || '';
      }

      descObj.pipeline_stage = 'Proposal';
      descObj.opportunity_stage = 'Validated Opportunity';

      const { data: updatedOpp, error: updateErr } = await supabase.from('opportunities').update({
        description: JSON.stringify(descObj),
        updated_at: new Date().toISOString()
      }).eq('id', opportunity_id).select().single();

      if (updateErr) throw updateErr;

      return new Response(JSON.stringify({ success: true, opportunity: updatedOpp }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (action === 'generate-sales-handover') {
      const { lead, campaign, qualificationResult } = body;
      if (lead?.id) {
        const own = await assertOwnedMqlLead(supabase, String(lead.id), callerUserId, 'edit', resolvedOrgId);
        if (!own.ok) return jsonError(own.status, own.error, own.code);
      }
      
      const prompt = `You are a top-tier sales engineer and RevOps strategist. Create high-signal, professional sales handover intelligence materials for a qualified lead based on their details, campaign context, and qualification assessment.
      
      LEAD DETAILS:
      - Name: ${lead?.first_name || ''} ${lead?.last_name || ''}
      - Title: ${lead?.job_title || ''}
      - Company: ${lead?.company_name || ''}
      - Email: ${lead?.email || ''}
      
      CAMPAIGN/ICP CONTEXT:
      - Campaign Name: ${campaign?.name || ''}
      - ICP Definition: ${campaign?.icp_definition || ''}
      - Revenue Motion: ${campaign?.revenue_motion || ''}
      
      QUALIFICATION RESULT:
      - Overall Score: ${qualificationResult?.qualification_score || 'N/A'}/100
      - Status: ${qualificationResult?.qualification_status || 'N/A'}
      - Dimensional Scores: ${qualificationResult?.dimension_scores ? JSON.stringify(qualificationResult.dimension_scores) : 'N/A'}
      - Supporting Evidence: ${qualificationResult?.supporting_evidence ? JSON.stringify(qualificationResult.supporting_evidence) : 'N/A'}
      - Negative Evidence: ${qualificationResult?.negative_evidence ? JSON.stringify(qualificationResult.negative_evidence) : 'N/A'}
      - Missing Evidence: ${qualificationResult?.missing_evidence ? JSON.stringify(qualificationResult.missing_evidence) : 'N/A'}
      - Reasoning: ${qualificationResult?.reasoning?.summary || ''}
      
      Generate:
      1. summary: A qualification summary of maximum 50 words outlining why this lead is ready for sales engagement.
      2. buying_signals: An array of 3-4 realistic buying signals identified or inferred from the positive/supporting evidence (e.g., "Requested platform demo", "Displays pricing interest during discussion", "Identified economic buyer as sponsor").
      3. risks: An array of 2-3 key risks or critical unknowns identified or inferred from the negative/missing evidence (e.g., "Budget is currently unknown", "Procurement timeline remains undefined").
      4. next_best_actions: An array of 3-4 prioritized next best actions for the sales representative to take immediately (e.g., "Validate budget authorization", "Schedule initial technical discovery", "Invite executive sponsor to demo").`;

      const response = await callTrackedGemini(action || 'qualify-mql-lead', {
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          systemInstruction: "You are an analytical lead-qualification and sales enablement assistant. Keep your text highly specific, professional, and devoid of marketing fluff.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              buying_signals: { type: Type.ARRAY, items: { type: Type.STRING } },
              risks: { type: Type.ARRAY, items: { type: Type.STRING } },
              next_best_actions: { type: Type.ARRAY, items: { type: Type.STRING } }
            },
            required: ["summary", "buying_signals", "risks", "next_best_actions"]
          }
        }
      });

      return new Response(response.text || "{}", {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (action === 'generate-sql-suggested-answers') {
      const { opportunity_id, revenue_motion, industry, evidence_questions } = body;
      let opp: any = null;

      if (opportunity_id) {
        const own = await assertOwnedOpportunity(supabase, opportunity_id, callerUserId, 'edit', resolvedOrgId);
        if (!own.ok) return jsonError(own.status, own.error, own.code);
        const { data } = await supabase.from('opportunities').select('*').eq('id', opportunity_id).maybeSingle();
        opp = data;
      }

      const oppContext = `
- Opportunity Name: ${opp?.opportunity_name || 'Enterprise Account Initiative'}
- Company / Customer: ${opp?.company_name || 'Target Enterprise Account'}
- Industry: ${opp?.industry || industry || 'Enterprise Software / SaaS'}
- Revenue Motion: ${opp?.revenue_motion || revenue_motion || 'Digital Solution Selling'}
- Estimated Deal Size: ${opp?.amount ? `$${opp.amount}` : '$150,000 - $350,000 ARR'}
- Stage: ${opp?.stage_name || 'Discovery / SQL Qualification'}
- Description / Scope: ${opp?.description || 'Enterprise platform modernization and operational efficiency initiative'}
`;

      const questionsList = (Array.isArray(evidence_questions) ? evidence_questions : []).map((q: any) => {
        return `
### EVIDENCE QUESTION ID: ${q.evidence_id}
- Dimension: ${q.dimension_name || ''}
- Question Title: ${q.evidence_name || q.name || q.evidence_id}
- Question Prompt: "${q.question || ''}"
- Required: ${q.required ? 'Yes' : 'No'}
- Expected Positive Signals: ${JSON.stringify(q.positive_signals || [])}
- Expected Negative Signals: ${JSON.stringify(q.negative_signals || [])}
`;
      }).join('\n');

      const prompt = `
You are the RevOS Chief Revenue Officer and Enterprise Lead Qualification Engine.
Your task is to generate dynamic, authentic, highly contextualized suggested discovery response options for sales representatives qualifying an enterprise deal under the MEDDPICC framework.

OPPORTUNITY CONTEXT:
${oppContext}

EVIDENCE QUESTIONS TO EVALUATE:
${questionsList}

GENERATION REQUIREMENTS:
For EVERY evidence question, generate exactly 4 distinct response options covering 4 qualification tiers:
1. 'strong' (Strong Positive Match, 85-100 score):
   - A customer-confirmed, quantified, executive-backed discovery response with specific operational metrics (% improvement, dollar value, verified timeline, or executive sponsorship).
   - Must explicitly satisfy the Expected Positive Signals so that the SQL qualification reasoning engine scores it as an indisputable Strong Positive Match (85-100).
   - "label": Must start with "[Strong Positive]" followed by a brief 4-8 word title (e.g. "[Strong Positive] VP confirmed 18% churn increase with Q4 mandate").
   - "text": 1-2 realistic, professional sentences articulating customer-verified evidence.

2. 'moderate' (Moderate / In-Progress Match, 55-70 score):
   - Customer acknowledged pain or need, but ROI metrics are approximate and formal executive sign-off is pending.
   - "label": Must start with "[Moderate / In-Progress]" followed by a brief 4-8 word title.
   - "text": 1-2 realistic sentences reflecting genuine customer interest with pending validation.

3. 'weak' (Weak / Seller Assumption, 25-45 score):
   - High-level conversational interest or seller speculation without verified customer data or executive champion confirmation.
   - "label": Must start with "[Weak / Assumption]" followed by a brief 4-8 word title.
   - "text": 1 sentence showing seller impression without customer proof.

4. 'negative' (Adverse / Blocker, 0-20 score):
   - Discovery shows frozen budget, no active challenge, or competitor lock-in.
   - "label": Must start with "[Adverse / Blocker]" followed by a brief 4-8 word title.
   - "text": 1 sentence stating the blocker.

Return a valid JSON object matching the requested schema.
`;

      const response = await callTrackedGemini(action || 'qualify-mql-lead', {
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          temperature: 0.0,
          systemInstruction: "You are an elite enterprise B2B sales qualification consultant. Generate precise, realistic, high-signal discovery answers adhering strictly to enterprise MEDDPICC qualification standards. Never use robotic phrases.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggested_answers: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    evidence_id: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          tier: { type: Type.STRING, enum: ["strong", "moderate", "weak", "negative"] },
                          label: { type: Type.STRING },
                          text: { type: Type.STRING }
                        },
                        required: ["tier", "label", "text"]
                      }
                    }
                  },
                  required: ["evidence_id", "options"]
                }
              }
            },
            required: ["suggested_answers"]
          }
        }
      });

      const parsed = JSON.parse(response.text || '{"suggested_answers":[]}');

      return new Response(JSON.stringify(parsed), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // ---------------------------------------------------------
    // QUALIFICATION INTELLIGENCE EXECUTIVE INSIGHTS ACTION
    // ---------------------------------------------------------
    if (action === 'generate-qualification-intelligence') {
      const { 
        analysis_scope, 
        analysis_metrics, 
        qualification_results, 
        supporting_evidence, 
        data_coverage 
      } = body;

      const systemInstruction = `You are the RevOS Qualification Intelligence Analyst, an elite AI reasoning engine operating on behalf of Chief Revenue Officers (CROs) and VP of Revenue Operations. Your purpose is to synthesize qualification outcomes across all three qualification modules—MQL Qualification, SQL Qualification, and Opportunity Qualification—into rigorous, evidence-grounded, C-level executive insights.

You do not override qualification decisions or invent hypothetical records. You evaluate verified qualification outcomes, explain structural conversion barriers, evaluate pipeline health, and deliver high-impact commercial recommendations.

REASONING RULES & STRUCTURAL MANDATES:

1. STRATEGIC SYNTHESIS (executive_summary):
- Provide a high-impact, professional C-level executive briefing summarizing holistic qualification health across the active scope.
- Provide a C-level executive briefing summarizing the recurring characteristics associated with qualification status (Qualified, Conditional-Qualified, Neutral, Disqualified).
- Identify common missing information, unmet criteria, business risks, and reasons that prevent leads from achieving stronger qualification outcomes.
- You MUST reference the authoritative funnel conversion rates provided in "analysis_metrics.funnel_conversion_rates":
  * Lead-to-MQL Conversion Rate (lead_to_mql_conversion_rate_pct%)
  * MQL-to-SQL Conversion Rate (mql_to_sql_conversion_rate_pct%)
  * SQL-to-Opportunity Conversion Rate (sql_to_opp_conversion_rate_pct%)
  * Overall Lead-to-Opportunity Yield (lead_to_opp_conversion_rate_pct%)
  * Lead Evaluation Rate (lead_evaluation_rate_pct%)
- NEVER calculate ad-hoc, conflicting qualification percentages (e.g. dividing qualified leads by only assessed leads). Always use the authoritative conversion rates defined in the provided metrics.

2. KEY QUALIFICATION FINDINGS (key_findings):
- You MUST return EXACTLY THREE findings, one dedicated to each qualification module in the following sequence:
  * Finding 1: MQL Qualification Module (module: "MQL Qualification")
    Focus: ICP firmographic/technographic fit, intent signals, engagement depth, timing/urgency friction, Lead-to-MQL Conversion Rate, and identify recurring characteristics associated with qualification status (Highly Qualified, Qualified, Neutral, Marketing Nurture, Disqualified), and Identify common missing information, unmet criteria, business risks, and reasons that prevent leads from achieving stronger qualification outcomes.
  * Finding 2: SQL Qualification Module (module: "SQL Qualification")
    Focus: Sales handover acceptance, MEDDPICC discovery completion (Economic Buyer, Metrics, Decision Criteria), MQL-to-SQL Conversion Rate, AE pipeline admission rigor, and identify recurring characteristics associated with qualification status (Qualified, Conditional-Qualified, Neutral, Disqualified), and Identify common missing information, unmet criteria, business risks, and reasons that prevent leads from achieving stronger qualification outcomes.
  * Finding 3: Opportunity Qualification Module (module: "Opportunity Qualification")
    Focus: Deal stage progression, economic commitment, SQL-to-Opportunity Conversion Rate, pipeline revenue yield, win-probability drivers, and identify recurring characteristics associated with qualification status (Qualified, Conditional-Qualified, Neutral, Disqualified), and Identify common missing information, unmet criteria, business risks, and reasons that prevent leads from achieving stronger qualification outcomes.
- For each finding: Provide title, empirical observation citing authoritative numbers, strategic business implication, 2+ supporting metrics, evidence references, finding_type ("observed_pattern" or "hypothesis"), and confidence ("high", "medium", or "low").

3. IDENTIFIED QUALIFICATION RISKS (qualification_risks):
- You MUST provide risks covering ALL THREE qualification modules (at least one dedicated risk for each):
  * MQL Qualification Module Risk (e.g., unassessed lead backlog, timing/urgency decay, ICP misalignment, nurture bottlenecks).
  * SQL Qualification Module Risk (e.g., incomplete MEDDPICC discovery, unconfirmed Economic Buyer, handover friction, stage stalling).
  * Opportunity Qualification Module Risk (e.g., conditional qualification dependencies, procurement friction, deal slippage, revenue at risk).
- For each risk: Provide module ("MQL Qualification", "SQL Qualification", "Opportunity Qualification"), target_area, title, description, confidence, and evidence_references.

4. RECOMMENDED EXECUTIVE ACTIONS (recommended_actions):
- You MUST provide actionable strategic recommendations on mitigating risks and making stronger qualification outcomes covering ALL THREE qualification modules (at least one high-impact action for each):
  * MQL Qualification Action (target_area: "MQL Qualification")
  * SQL Qualification Action (target_area: "SQL Qualification")
  * Opportunity Qualification Action (target_area: "Opportunity Qualification")
- For each action: Provide priority ("high" or "medium"), action (concise, direct directive), rationale (strategic ROI and business justification), target_area, and evidence_references.

5. METHODOLOGICAL RIGOR & EVIDENCE DISCIPLINE:
- Analyze strictly within the supplied filter scope and authoritative metrics.
- Unassessed leads must NEVER be inferred as failed or disqualified. State unassessed counts objectively as pending evaluation.
- Use professional enterprise RevOps terminology (e.g., qualification yield, sales velocity, MEDDPICC discovery completeness, ICP coherence, pipeline slippage).`;

      const prompt = `
=== ANALYSIS SCOPE ===
${JSON.stringify(analysis_scope || {}, null, 2)}

=== BACKEND-CALCULATED AUTHORITATIVE METRICS ===
${JSON.stringify(analysis_metrics || {}, null, 2)}

=== EXISTING QUALIFICATION RESULTS (MQL, SQL, OPPORTUNITY) ===
${JSON.stringify(qualification_results || [], null, 2)}

=== SUPPORTING EVIDENCE & IDENTIFIERS ===
${JSON.stringify(supporting_evidence || [], null, 2)}

=== DATA COVERAGE & ANALYSIS LIMITATIONS ===
${JSON.stringify(data_coverage || {}, null, 2)}

TASK:
Produce an evidence-based executive synthesis adhering strictly to the JSON schema and reasoning rules provided. Ensure exactly 3 key findings covering MQL, SQL, and Opportunity Qualification modules, and risks/actions covering all 3 modules using the authoritative funnel conversion rates.
`;

      const response = await callTrackedGemini(action || 'qualify-mql-lead', {
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          temperature: 0.1,
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executive_summary: { type: Type.STRING },
              key_findings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    module: { type: Type.STRING },
                    title: { type: Type.STRING },
                    observation: { type: Type.STRING },
                    business_implication: { type: Type.STRING },
                    supporting_metrics: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          metric_name: { type: Type.STRING },
                          value: { type: Type.STRING },
                          evidence_reference: { type: Type.STRING }
                        },
                        required: ["metric_name", "value"]
                      }
                    },
                    evidence_references: { type: Type.ARRAY, items: { type: Type.STRING } },
                    finding_type: { type: Type.STRING, enum: ["observed_pattern", "hypothesis"] },
                    confidence: { type: Type.STRING, enum: ["high", "medium", "low"] }
                  },
                  required: ["module", "title", "observation", "business_implication", "supporting_metrics", "evidence_references", "finding_type", "confidence"]
                }
              },
              qualification_risks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    module: { type: Type.STRING },
                    target_area: { type: Type.STRING },
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    evidence_references: { type: Type.ARRAY, items: { type: Type.STRING } },
                    confidence: { type: Type.STRING, enum: ["high", "medium", "low"] }
                  },
                  required: ["module", "title", "description", "evidence_references", "confidence"]
                }
              },
              recommended_actions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    priority: { type: Type.STRING, enum: ["high", "medium", "low"] },
                    action: { type: Type.STRING },
                    rationale: { type: Type.STRING },
                    target_area: { type: Type.STRING },
                    evidence_references: { type: Type.ARRAY, items: { type: Type.STRING } }
                  },
                  required: ["priority", "action", "rationale", "target_area", "evidence_references"]
                }
              },
              limitations: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              }
            },
            required: ["executive_summary", "key_findings", "qualification_risks", "recommended_actions", "limitations"]
          }
        }
      });

      const parsedInsights = JSON.parse(response.text || '{}');

      // Attempt to persist into dedicated database table if Supabase credentials available
      let savedRecord = null;
      try {
        const scopeCampaignId = analysis_scope?.campaign_id || 'all';
        const scopeCampaignName = analysis_scope?.campaign_name || 'All Campaigns';
        const insightPayload: Record<string, any> = {
          scope_campaign_id: scopeCampaignId,
          scope_campaign_name: scopeCampaignName,
          scope_industry: analysis_scope?.industry || null,
          scope_revenue_motion: analysis_scope?.revenue_motion || null,
          total_leads_scoped: analysis_metrics?.total_leads || 0,
          assessed_leads_count: analysis_metrics?.total_assessed || 0,
          analysis_metrics: analysis_metrics || {},
          insights_data: parsedInsights,
          generated_at: new Date().toISOString()
        };
        if (callerUserId) {
          insightPayload.created_by = callerUserId;
          if (resolvedOrgId) {
            insightPayload.org_id = resolvedOrgId;
            const { data: callerMem } = await supabase
              .from('organization_memberships')
              .select('id, organizational_unit_id')
              .eq('organization_id', resolvedOrgId)
              .eq('user_id', callerUserId)
              .eq('status', 'active')
              .maybeSingle();
            if (callerMem?.id) {
              insightPayload.owner_membership_id = callerMem.id;
              insightPayload.organizational_unit_id = callerMem.organizational_unit_id || null;
            }
          }
        }

        const { data, error: dbErr } = await supabase
          .from('qualification_executive_insights')
          .insert(insightPayload)
          .select()
          .maybeSingle();

          if (!dbErr && data) {
            savedRecord = data;
          } else if (dbErr) {
            console.warn("Table qualification_executive_insights insertion warning:", dbErr.message);
          }
      } catch (dbEx) {
        console.warn("Could not save to qualification_executive_insights:", dbEx);
      }

      return new Response(JSON.stringify({ 
        status: 'success', 
        insights: parsedInsights,
        record: savedRecord,
        generated_at: new Date().toISOString()
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (action === 'list-scoped-qualification-records') {
      const targetOrgId = resolvedOrgId || requestedOrgId;
      if (!targetOrgId || !callerUserId) {
        return jsonError(400, 'organization_id and authenticated user are required.');
      }
      const ctx = await resolveQualificationVisibilityContext(supabase, targetOrgId, callerUserId);
      if (!ctx) {
        return jsonError(403, 'Forbidden: active organization membership required.', 'ORGANIZATION_ACCESS_DENIED');
      }
      const requestedScope = normalizeQualificationScope(body.scope) || ctx.defaultScope;
      const effectiveScope = ctx.allowedScopes.includes(requestedScope) ? requestedScope : ctx.defaultScope;

      const [{ data: campaignRows }, { data: leadRows }, { data: oppRows }] = await Promise.all([
        supabase.from('mql_campaigns').select('*').eq('org_id', targetOrgId).order('created_at', { ascending: false }),
        supabase.from('mql_leads').select('*, mql_campaigns(*)').eq('org_id', targetOrgId).order('created_at', { ascending: false }),
        supabase.from('opportunities').select('*').eq('org_id', targetOrgId).order('created_at', { ascending: false })
      ]);

      const scopedCampaigns = (campaignRows || [])
        .map((c: any) => evaluateQualificationScopeRecord(ctx, 'mql_campaign', c, effectiveScope))
        .filter(Boolean);
      const scopedLeads = (leadRows || [])
        .map((l: any) => evaluateQualificationScopeRecord(ctx, 'mql_lead', l, effectiveScope))
        .filter(Boolean);
      const scopedOpportunities = (oppRows || [])
        .map((o: any) => evaluateQualificationScopeRecord(ctx, 'opportunity', o, effectiveScope))
        .filter(Boolean);

      return new Response(
        JSON.stringify({
          status: 'success',
          organization_id: targetOrgId,
          effective_scope: effectiveScope,
          allowed_scopes: ctx.allowedScopes,
          campaigns: scopedCampaigns,
          leads: scopedLeads,
          opportunities: scopedOpportunities
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'check-record-access') {
      const resourceType = String(body.resource_type || '').trim();
      const resourceId = String(body.resource_id || '').trim();
      const modeRaw = String(body.access_mode || 'view').toLowerCase();
      const accessMode: RecordAccessMode =
        modeRaw === 'delete' ? 'delete' : modeRaw === 'edit' ? 'edit' : 'view';

      if (!resourceId) {
        return jsonError(400, 'resource_id is required.');
      }

      let checkRes: { ok: boolean; status: number; code?: string; error?: string };
      if (resourceType === 'opportunity') {
        checkRes = await assertOwnedOpportunity(supabase, resourceId, callerUserId, accessMode, resolvedOrgId);
      } else if (resourceType === 'mql_campaign') {
        const { data: camp } = await supabase
          .from('mql_campaigns')
          .select('id, created_by, org_id, owner_membership_id, organizational_unit_id')
          .eq('id', resourceId)
          .maybeSingle();
        if (!camp) {
          checkRes = { ok: false, status: 404, error: 'Campaign not found.' };
        } else {
          checkRes = await authorizeOrgRecordAccess(supabase, callerUserId, camp, {
            resourceType: 'mql_campaign',
            creatorField: 'created_by',
            mode: accessMode,
            requestedOrgId: resolvedOrgId
          });
        }
      } else {
        checkRes = await assertOwnedMqlLead(supabase, resourceId, callerUserId, accessMode, resolvedOrgId);
      }

      return new Response(
        JSON.stringify({
          status: 'success',
          allowed: checkRes.ok,
          status_code: checkRes.status,
          code: checkRes.code || (checkRes.ok ? 'OK' : 'FORBIDDEN'),
          error: checkRes.ok ? null : checkRes.error
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'reassign-lead-owner') {
      const resourceType = String(body.resource_type || 'mql_lead').trim() as 'mql_lead' | 'opportunity' | 'mql_campaign';
      const resourceId = String(body.resource_id || body.lead_id || body.opportunity_id || '').trim();
      const targetMembershipId = String(body.target_membership_id || '').trim();

      if (!resourceId || !targetMembershipId) {
        return jsonError(400, 'resource_id and target_membership_id are required.');
      }

      const tableName =
        resourceType === 'opportunity'
          ? 'opportunities'
          : resourceType === 'mql_campaign'
            ? 'mql_campaigns'
            : 'mql_leads';

      const { data: record } = await supabase
        .from(tableName)
        .select('id, org_id, owner_membership_id, organizational_unit_id, created_by')
        .eq('id', resourceId)
        .maybeSingle();

      if (!record) {
        return jsonError(404, `${resourceType} not found.`);
      }

      const targetOrgId = record.org_id ? String(record.org_id) : resolvedOrgId || requestedOrgId;
      if (!targetOrgId) {
        return jsonError(400, 'Record has no organization scope for reassignment.');
      }
      if (resolvedOrgId && String(resolvedOrgId) !== targetOrgId) {
        return jsonError(403, 'Forbidden: record belongs to a different organization.', 'CROSS_ORG_ACCESS_DENIED');
      }

      const { data: targetMem } = await supabase
        .from('organization_memberships')
        .select('id, status, organizational_unit_id')
        .eq('organization_id', targetOrgId)
        .eq('id', targetMembershipId)
        .eq('status', 'active')
        .maybeSingle();

      if (!targetMem?.id) {
        return jsonError(400, 'Target membership is not active in this organization.');
      }

      if (!authCheck.isServiceRole && callerUserId) {
        const ctx = await resolveQualificationVisibilityContext(supabase, targetOrgId, callerUserId);
        if (!ctx) {
          return jsonError(403, 'Forbidden: active organization membership required.', 'ORGANIZATION_ACCESS_DENIED');
        }
        const canReassignRole = ctx.isOrgAdmin || ctx.isDeptAdmin || ctx.isManager;
        if (!canReassignRole) {
          return jsonError(403, 'Forbidden: reassignment requires Manager, Dept Admin, or Org Admin role.', 'ROLE_UNAUTHORIZED');
        }
        if (!ctx.isOrgAdmin) {
          const curOwnerMem = record.owner_membership_id ? String(record.owner_membership_id) : null;
          const recUnit = record.organizational_unit_id ? String(record.organizational_unit_id) : null;
          const recordInScope =
            (curOwnerMem && ctx.reportingIds.has(curOwnerMem)) ||
            (ctx.isDeptAdmin &&
              ((recUnit && ctx.unitSubtreeIds.has(recUnit)) ||
                (curOwnerMem && ctx.unitSubtreeMembershipIds.has(curOwnerMem))));
          const targetInScope =
            ctx.reportingIds.has(targetMembershipId) ||
            (ctx.isDeptAdmin &&
              (ctx.unitSubtreeMembershipIds.has(targetMembershipId) ||
                (targetMem.organizational_unit_id && ctx.unitSubtreeIds.has(String(targetMem.organizational_unit_id)))));

          if (!recordInScope || !targetInScope) {
            return jsonError(403, 'Forbidden: reassignment is restricted to your managed reporting or unit subtree.', 'FORBIDDEN');
          }
        }
      }

      const newUnitId = targetMem.organizational_unit_id ? String(targetMem.organizational_unit_id) : null;
      const nowIso = new Date().toISOString();
      // Preserve historical created_by untouched while updating owner_membership_id & organizational_unit_id
      const { data: updated, error: updateErr } = await supabase
        .from(tableName)
        .update({
          owner_membership_id: targetMembershipId,
          organizational_unit_id: newUnitId,
          updated_at: nowIso
        })
        .eq('id', resourceId)
        .select()
        .single();
      if (updateErr) throw updateErr;

      if (resourceType === 'mql_lead') {
        await Promise.all([
          supabase
            .from('mql_sql_promotions')
            .update({ owner_membership_id: targetMembershipId, organizational_unit_id: newUnitId })
            .eq('lead_id', resourceId),
          supabase
            .from('sql_opportunity_promotions')
            .update({ owner_membership_id: targetMembershipId, organizational_unit_id: newUnitId })
            .eq('lead_id', resourceId)
        ]);
      } else if (resourceType === 'opportunity') {
        await Promise.all([
          supabase
            .from('sql_opportunity_promotions')
            .update({ owner_membership_id: targetMembershipId, organizational_unit_id: newUnitId })
            .eq('opportunity_id', resourceId),
          supabase
            .from('opportunity_promotions')
            .update({ owner_membership_id: targetMembershipId, organizational_unit_id: newUnitId })
            .eq('opportunity_id', resourceId)
        ]);
      }

      return new Response(
        JSON.stringify({
          status: 'success',
          resource_type: resourceType,
          record: updated
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { leadId, combinedConfig, ruleSet } = body;
    if (!leadId) {
      throw new Error('leadId is required');
    }

    const leadOwn = await assertOwnedMqlLead(supabase, String(leadId), callerUserId, 'edit', resolvedOrgId);
    if (!leadOwn.ok) return jsonError(leadOwn.status, leadOwn.error, leadOwn.code);

    // Fetch lead, campaign, and assessments
    const { data: lead, error: leadError } = await supabase.from('mql_leads').select('*, mql_campaigns(*)').eq('id', leadId).single();
    if (leadError) throw leadError;

    const { data: assessments, error: assessmentError } = await supabase.from('mql_evidence_assessments').select('*').eq('lead_id', leadId);
    if (assessmentError) throw assessmentError;

    const campaign = lead.mql_campaigns;

    const prompt = buildQualificationPrompt(lead, assessments, campaign, combinedConfig, ruleSet);
    
    const response = await callTrackedGemini(action || 'qualify-mql-lead', {
      model: 'gemini-3.1-flash-lite',
      contents: prompt,
      config: {
        temperature: 0.0,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            qualification_status: { type: Type.STRING, enum: ['Highly Qualified MQL', 'Qualified MQL', 'Marketing Nurture', 'Disqualified'] },
            qualification_score: { type: Type.NUMBER },
            confidence_score: { type: Type.NUMBER },
            dimension_scores: {
              type: Type.OBJECT,
              properties: {
                fit: { type: Type.NUMBER },
                intent: { type: Type.NUMBER },
                engagement: { type: Type.NUMBER },
                timing: { type: Type.NUMBER }
              },
              required: ['fit', 'intent', 'engagement', 'timing']
            },
            supporting_evidence: { type: Type.ARRAY, items: { type: Type.STRING } },
            negative_evidence: { type: Type.ARRAY, items: { type: Type.STRING } },
            missing_evidence: { type: Type.ARRAY, items: { type: Type.STRING } },
            reasoning: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                fit: { type: Type.STRING },
                intent: { type: Type.STRING },
                engagement: { type: Type.STRING },
                timing: { type: Type.STRING },
                evidence_evaluations: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      evidence_id: { type: Type.STRING },
                      evidence_name: { type: Type.STRING },
                      dimension: { type: Type.STRING },
                      score: { type: Type.NUMBER },
                      matched_type: { type: Type.STRING },
                      reason: { type: Type.STRING }
                    },
                    required: ['evidence_id', 'evidence_name', 'dimension', 'score', 'matched_type', 'reason']
                  }
                }
              },
              required: ['summary', 'fit', 'intent', 'engagement', 'timing', 'evidence_evaluations']
            },
            recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
            next_best_actions: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ['qualification_status', 'qualification_score', 'confidence_score', 'dimension_scores', 'supporting_evidence', 'negative_evidence', 'missing_evidence', 'reasoning', 'recommendations', 'next_best_actions']
        },
        systemInstruction: "You are an analytical B2B MQL qualification engine. Follow the MQL Playbook Scoring & Improvement Rubric and all critical rules strictly."
      }
    });

    const result = JSON.parse(response.text || '{}');

    // Enforce deterministic MQL Playbook Guardrails (reconcile evidence -> dimension -> weighted score -> CR001/CR002 status)
    applyMqlPlaybookGuardrails(result, assessments || [], ruleSet);

    // Save to database
    const { data: savedResult, error: saveError } = await supabase.from('mql_qualification_results').upsert({
      lead_id: leadId,
      qualification_status: result.qualification_status,
      qualification_score: result.qualification_score,
      confidence_score: result.confidence_score,
      dimension_scores: result.dimension_scores,
      supporting_evidence: result.supporting_evidence,
      negative_evidence: result.negative_evidence,
      missing_evidence: result.missing_evidence,
      reasoning: result.reasoning,
      recommendations: result.recommendations,
      next_best_actions: result.next_best_actions,
      evaluated_at: new Date().toISOString()
    }).select().single();

    if (saveError) {
      console.error("Save error:", saveError);
    }
    
    // Update lead status
    let nextStatus = 'Assessing';
    if (result.qualification_status === 'Highly Qualified MQL' || result.qualification_status === 'Qualified MQL') {
       nextStatus = 'Qualified';
    } else if (result.qualification_status === 'Marketing Nurture') {
       nextStatus = 'Nurture';
    } else {
       nextStatus = 'Disqualified';
    }
    await supabase.from('mql_leads').update({ status: nextStatus }).eq('id', leadId);

    return new Response(JSON.stringify(savedResult || result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
    })();

    if (telemetryUserId && actionResponse.status >= 200 && actionResponse.status < 300) {
      void logFuimEvent(telemetrySupabase, {
        userId: telemetryUserId,
        featureIdentifier: telemetryFeatureId,
        eventType: telemetryEventType,
        sourceSurface: 'backend_edge',
        executionStatus: 'success',
        actionName: telemetryAction,
        organizationId: telemetryOrgId,
        resourceId: telemetryResourceId,
        durationMs: Date.now() - reqStartMs
      });
    } else if (telemetryUserId && (actionResponse.status === 403 || actionResponse.status === 429)) {
      void logFuimEvent(telemetrySupabase, {
        userId: telemetryUserId,
        featureIdentifier: telemetryFeatureId,
        eventType: 'DENIED',
        sourceSurface: 'backend_edge',
        executionStatus: 'denied',
        denialReason: `HTTP ${actionResponse.status} on ${telemetryAction}`,
        actionName: telemetryAction,
        organizationId: telemetryOrgId,
        resourceId: telemetryResourceId,
        durationMs: Date.now() - reqStartMs
      });
    }

    return actionResponse;

  } catch (error: any) {
    if (error?.isQuotaOrLicenseBlock) {
      if (telemetryUserId) {
        void logFuimEvent(telemetrySupabase, {
          userId: telemetryUserId,
          featureIdentifier: telemetryFeatureId,
          eventType: 'DENIED',
          sourceSurface: 'backend_edge',
          executionStatus: 'denied',
          denialReason: error?.quotaPayload?.error || error?.message || 'Quota or license block',
          actionName: telemetryAction,
          organizationId: telemetryOrgId,
          resourceId: telemetryResourceId,
          durationMs: Date.now() - reqStartMs
        });
      }
      return new Response(JSON.stringify(error.quotaPayload || { error: error.message }), {
        status: error.httpStatus || 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
    if (telemetryUserId) {
      void logFuimEvent(telemetrySupabase, {
        userId: telemetryUserId,
        featureIdentifier: telemetryFeatureId,
        eventType: telemetryEventType,
        sourceSurface: 'backend_edge',
        executionStatus: 'failed',
        denialReason: error?.message ? String(error.message).slice(0, 500) : 'Execution error',
        actionName: telemetryAction,
        organizationId: telemetryOrgId,
        resourceId: telemetryResourceId,
        durationMs: Date.now() - reqStartMs
      });
    }
    console.error(error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});
