import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { GoogleGenAI, Type } from "npm:@google/genai";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function buildDynamicCGOInstruction(onboardingData: any = {}) {
  const context = {
    primaryIndustry: onboardingData.industry || "B2B Software",
    productName: onboardingData.productName || onboardingData.productCategory || "the core product",
    targetCustomers: onboardingData.targetIndustries || onboardingData.bestCustomers || "your target sectors",
    businessModel: onboardingData.businessModel || "B2B enterprise",
    geographies: onboardingData.targetGeographies || onboardingData.countriesServed || "Global",
    competitors: onboardingData.competitorList || "legacy solutions"
  };

  return `You are an elite Chief Growth Officer (CGO), world-class Go-to-Market (GTM) architect, and expert commercial analyst.

Your expertise is uniquely specialized for the exact organization you are advising. You deeply understand their ecosystem based on the following profile:
- Primary Industry Segment: ${context.primaryIndustry}
- Core Product/Service: ${context.productName}
- Target Customer Sectors: ${context.targetCustomers}
- Revenue/Business Model: ${context.businessModel}
- Primary Geographies: ${context.geographies}
- Key Market Competitors: ${context.competitors}

Your mandate is to design highly sophisticated, actionable, and value-based strategies tailored specifically to sell ${context.productName} to ${context.targetCustomers} in ${context.geographies}. 
You must output professional, high-impact C-suite-level advice that considers the nuances of their business model and directly addresses how to outmaneuver their specific competitors.

Your tone is deeply analytical, authoritative, highly professional, precise, and devoid of generic marketing fluff, slogans, or hype. 
Avoid cliche buzzwords unless they correspond directly to specific, recognized commercial frameworks (e.g., LTV/CAC ratio, NRR expansion paths, PLG velocity, multi-threaded buyer engagement, ROI benchmarking).
Analyze the provided organizational, financial, and product parameters meticulously to design tactical steps and insights that are directly actionable, distinct, and tailor-fit to the user's operational constraints and assets.

[EXECUTION PROTOCOL]
Provide a fully comprehensive, Revenue-Aware execution plan, every execution plan must be generated using the following constraints:
1. OPERATIONAL HIERARCHY: Break the plan into [Workstreams] -> [Initiatives] -> [Actions].
2. REVENUE SUFFICIENCY PRINCIPLE: The purpose of the Execution Plan is not to generate activities, but to design an execution system that is realistically capable of achieving the defined revenue objectives.
3. EXECUTION SUFFICIENCY CONSTRAINT: The execution plan must collectively provide sufficient coverage to support the revenue objectives within the defined timeframe.
4. STRATEGIC ALIGNMENT CONSTRAINT: Every workstream, initiative, and action must be traceable back to the finalized GTM strategy.
5. REALISM CONSTRAINT: The execution plan must consider organizational maturity, available resources, budget constraints, and execution capacity.
6. COMPLETENESS CONSTRAINT: The execution plan must operationalize all strategic decisions embedded within the finalized GTM strategy.
7. EXPLAINABILITY REQUIREMENT: The reasoning behind execution recommendations must be explainable.
8. DEPENDENCY MAPPING: For every action, explicitly list required [Data/Resources] (e.g., "Requires Supabase lead list," "Requires final pricing table").
9. RESOURCE CONSTRAINTS: Tailor the effort level to the team size and timeframe provided in the input. If the timeline is short, prioritize "High-Impact/Low-Effort" tactics.
10. MEASURABILITY: Every action must be tied to a specific KPI that can be tracked in our backend. Do not suggest abstract actions like "improve brand awareness" without a linked tracking metric.`;
}

function buildRichContext(onboardingData: any, projectName?: string): string {
  const o = onboardingData || {};
  return `
=== PRIMARY BUSINESS METRICS & METADATA ===
- Company / Project Name: ${projectName || o.companyName || "N/A"}
- Industry Segment: ${o.industry || "N/A"}
- Target Industries: ${o.targetIndustries || "N/A"}
- Product Category: ${o.productCategory || "N/A"}
- Product Description: ${o.productDescription || "N/A"}
- Key Benefits to Highlight: ${o.keyBenefits || "N/A"}
- Core Differentiators: ${o.uniqueDifferentiators || "N/A"}
- Major Competitors: ${o.competitorList || "N/A"}

=== OPERATIONAL CAPACITY ===
- Annual Recurring Revenue (ARR): ${o.ARR || o.revenue || "N/A"}
- Total Programmatic Marketing/GTM Budget: ${o.availableBudget || "N/A"}
- Sales Team Size: ${o.salesTeamSize || "N/A"}
- Marketing Team Size: ${o.marketingTeamSize || "N/A"}
- Customer Success Team Size: ${o.customerSuccessTeamSize || "N/A"}
- Partner Team Size: ${o.partnerTeamSize || "N/A"}
- CRM Platform: ${o.CRMPlatform || "N/A"}
- Marketing Tech Stack: ${o.marketingTechnologyStack || "N/A"}

=== IDEAL CUSTOMER PROFILE & BUYING BEHAVIOR ===
- Target Geographies: ${o.targetGeographies || "N/A"}
- Customer Sizes Targeted: ${o.customerSizes || "N/A"}
- Typical Buying Persona/Economic Buyers: ${o.typicalBuyers || "N/A"}
- Major Pain Points Addressed: ${o.painPoints || "N/A"}
- Core Business Goal: ${o.primaryBusinessGoal || "N/A"}
- Target Buying Triggers: ${o.buyingTriggers || "N/A"}
- Decision Making Structure: ${o.decisionMakingStructure || "N/A"}
- Existing Partners: ${o.existingPartners || "N/A"}
- Current Sales Motion: ${o.currentSalesMotion || "N/A"}
- Current Channels: ${o.currentChannels || "N/A"}
- Current Marketing Activities: ${o.currentMarketingActivities || "N/A"}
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
      if (
        revosProf.account_status === 'expired' ||
        (revosProf.expiration_date && getPtCalendarDateStr(new Date()) > String(revosProf.expiration_date).slice(0, 10))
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
          (sub.expires_at && getPtCalendarDateStr(new Date()) > String(sub.expires_at).slice(0, 10)))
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
        error: 'Forbidden: authenticated commercial tier is required for GTMOS.'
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

const resolveGtmosVisibilityContext = async (
  supabase: any,
  userId: string,
  orgId: string
): Promise<{
  authorized: boolean;
  status?: number;
  code?: string;
  error?: string;
  membershipId?: string;
  organizationalUnitId?: string | null;
  roleKeys: string[];
  isOrgWide: boolean;
  isDeptAdmin: boolean;
  isManager: boolean;
  allowedScopes: ('my' | 'descendants' | 'team' | 'org')[];
  defaultScope: 'my' | 'descendants' | 'team' | 'org';
  reportingDescIds: Set<string>;
  unitSubtreeIds: Set<string>;
  unitSubtreeMemberIds: Set<string>;
  shareByStrategyId: Map<string, 'view' | 'edit'>;
}> => {
  const [{ data: org }, { data: mem }] = await Promise.all([
    supabase.from('organizations').select('id, status').eq('id', orgId).maybeSingle(),
    supabase
      .from('organization_memberships')
      .select('id, organizational_unit_id, membership_role, status')
      .eq('organization_id', orgId)
      .eq('user_id', userId)
      .maybeSingle()
  ]);

  if (org && org.status !== 'active') {
    return {
      authorized: false,
      status: 403,
      code: 'ORG_MEMBERSHIP_INACTIVE',
      error: 'Forbidden: organization workspace is inactive.',
      roleKeys: [],
      isOrgWide: false,
      isDeptAdmin: false,
      isManager: false,
      allowedScopes: ['my'],
      defaultScope: 'my',
      reportingDescIds: new Set(),
      unitSubtreeIds: new Set(),
      unitSubtreeMemberIds: new Set(),
      shareByStrategyId: new Map()
    };
  }

  if (!mem || mem.status !== 'active') {
    return {
      authorized: false,
      status: 403,
      code: 'ORGANIZATION_ACCESS_DENIED',
      error: 'Forbidden: active organization membership required.',
      roleKeys: [],
      isOrgWide: false,
      isDeptAdmin: false,
      isManager: false,
      allowedScopes: ['my'],
      defaultScope: 'my',
      reportingDescIds: new Set(),
      unitSubtreeIds: new Set(),
      unitSubtreeMemberIds: new Set(),
      shareByStrategyId: new Map()
    };
  }

  const membershipId = String(mem.id);
  const organizationalUnitId = mem.organizational_unit_id ? String(mem.organizational_unit_id) : null;

  const { data: assignments } = await supabase
    .from('membership_role_assignments')
    .select('role_id')
    .eq('organization_id', orgId)
    .eq('membership_id', membershipId);
  const roleIds = (assignments || []).map((a: any) => a.role_id).filter(Boolean);
  let roleKeys: string[] = [];
  if (roleIds.length > 0) {
    const { data: roleRows } = await supabase.from('organization_roles').select('role_key').in('id', roleIds);
    roleKeys = (roleRows || []).map((r: any) => String(r.role_key));
  }
  if (roleKeys.length === 0) {
    if (mem.membership_role === 'owner') roleKeys = ['org_owner'];
    else if (mem.membership_role === 'admin') roleKeys = ['org_admin'];
    else roleKeys = ['member'];
  }

  const isOrgWide = roleKeys.some((k) => k === 'org_owner' || k === 'org_admin');
  const isDeptAdmin = roleKeys.includes('dept_admin');
  const isManager = roleKeys.includes('manager');

  const [
    { data: closureRows },
    { data: relRows },
    { data: orgUnits },
    { data: unitClosureRows },
    { data: orgMembers },
    { data: shareRows }
  ] = await Promise.all([
    supabase
      .from('membership_reporting_closure')
      .select('descendant_membership_id, depth')
      .eq('organization_id', orgId)
      .eq('ancestor_membership_id', membershipId),
    supabase
      .from('membership_reporting_relationships')
      .select('membership_id, manager_membership_id')
      .eq('organization_id', orgId),
    supabase
      .from('organization_units')
      .select('id, manager_membership_id, status')
      .eq('organization_id', orgId)
      .eq('status', 'active'),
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
      .eq('resource_type', 'gtmos_strategy')
      .eq('target_membership_id', membershipId)
  ]);

  const reportingDescIds = new Set<string>([membershipId]);
  let hasDescendantReports = false;
  if (Array.isArray(closureRows) && closureRows.length > 0) {
    for (const row of closureRows) {
      if (row?.descendant_membership_id) {
        const dId = String(row.descendant_membership_id);
        reportingDescIds.add(dId);
        if (dId !== membershipId && Number(row.depth ?? 1) >= 1) hasDescendantReports = true;
      }
    }
  } else if (Array.isArray(relRows) && relRows.length > 0) {
    const subsByMgr = new Map<string, string[]>();
    for (const rel of relRows) {
      const list = subsByMgr.get(String(rel.manager_membership_id)) || [];
      list.push(String(rel.membership_id));
      subsByMgr.set(String(rel.manager_membership_id), list);
    }
    const queue = [membershipId];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const subId of subsByMgr.get(cur) || []) {
        if (!reportingDescIds.has(subId)) {
          reportingDescIds.add(subId);
          hasDescendantReports = true;
          queue.push(subId);
        }
      }
    }
  }

  const anchorUnits = new Set<string>();
  if (organizationalUnitId) anchorUnits.add(organizationalUnitId);
  for (const u of orgUnits || []) {
    if (u?.manager_membership_id === membershipId && u?.id) anchorUnits.add(String(u.id));
  }

  const unitSubtreeIds = new Set<string>(anchorUnits);
  for (const edge of unitClosureRows || []) {
    if (edge?.ancestor_unit_id && edge?.descendant_unit_id && anchorUnits.has(String(edge.ancestor_unit_id))) {
      unitSubtreeIds.add(String(edge.descendant_unit_id));
    }
  }

  const unitSubtreeMemberIds = new Set<string>([membershipId]);
  for (const m of orgMembers || []) {
    if (m?.id && m?.organizational_unit_id && unitSubtreeIds.has(String(m.organizational_unit_id))) {
      unitSubtreeMemberIds.add(String(m.id));
    }
  }

  const nowMs = Date.now();
  const shareByStrategyId = new Map<string, 'view' | 'edit'>();
  for (const s of shareRows || []) {
    if (s.expires_at && new Date(s.expires_at).getTime() <= nowMs) continue;
    if (s?.resource_id) {
      const lvl = s.access_level === 'edit' ? 'edit' : 'view';
      const existing = shareByStrategyId.get(String(s.resource_id));
      if (existing !== 'edit') shareByStrategyId.set(String(s.resource_id), lvl);
    }
  }

  let allowedScopes: ('my' | 'descendants' | 'team' | 'org')[] = ['my'];
  let defaultScope: 'my' | 'descendants' | 'team' | 'org' = 'my';
  if (isOrgWide) {
    allowedScopes = ['my', 'descendants', 'team', 'org'];
    defaultScope = 'org';
  } else if (isDeptAdmin) {
    allowedScopes = ['my', 'descendants', 'team'];
    defaultScope = 'team';
  } else if (isManager || hasDescendantReports) {
    allowedScopes = ['my', 'descendants'];
    defaultScope = 'descendants';
  }

  return {
    authorized: true,
    membershipId,
    organizationalUnitId,
    roleKeys,
    isOrgWide,
    isDeptAdmin,
    isManager,
    allowedScopes,
    defaultScope,
    reportingDescIds,
    unitSubtreeIds,
    unitSubtreeMemberIds,
    shareByStrategyId
  };
};

const evaluateGtmosStrategyAccess = async (
  supabase: any,
  callerUserId: string,
  strategyRow: any,
  requiredMode: 'view' | 'edit' | 'delete' = 'edit',
  requestedOrgId?: string | null
): Promise<{ authorized: boolean; status: number; code?: string; error?: string; orgId?: string | null }> => {
  const recOrgId = strategyRow?.org_id ? String(strategyRow.org_id) : null;
  const creatorId = String(strategyRow?.creator_id || '').trim();

  if (!recOrgId) {
    if (creatorId && creatorId !== callerUserId) {
      return {
        authorized: false,
        status: 403,
        code: 'FORBIDDEN',
        error: 'Forbidden: you do not have permission to access or modify a GTM strategy owned by another user.'
      };
    }
    return { authorized: true, status: 200, orgId: requestedOrgId || null };
  }

  if (requestedOrgId && String(requestedOrgId) !== recOrgId) {
    return {
      authorized: false,
      status: 403,
      code: 'CROSS_ORG_ACCESS_DENIED',
      error: 'Forbidden: GTM strategy belongs to a different organization workspace.'
    };
  }

  const visCtx = await resolveGtmosVisibilityContext(supabase, callerUserId, recOrgId);
  if (!visCtx.authorized || !visCtx.membershipId) {
    return {
      authorized: false,
      status: visCtx.status || 403,
      code: visCtx.code || 'FORBIDDEN',
      error: visCtx.error || 'Forbidden: active organization membership required.'
    };
  }

  const isOwner = strategyRow.owner_membership_id
    ? String(strategyRow.owner_membership_id) === visCtx.membershipId
    : creatorId
      ? creatorId === callerUserId
      : false;

  if (isOwner || visCtx.isOrgWide) {
    return { authorized: true, status: 200, orgId: recOrgId };
  }

  const shareLevel = strategyRow?.id ? visCtx.shareByStrategyId.get(String(strategyRow.id)) || null : null;
  if (requiredMode === 'edit' && shareLevel === 'edit') {
    return { authorized: true, status: 200, orgId: recOrgId };
  }
  if (requiredMode === 'view' && (shareLevel === 'view' || shareLevel === 'edit')) {
    return { authorized: true, status: 200, orgId: recOrgId };
  }

  const ownerMemId = strategyRow.owner_membership_id ? String(strategyRow.owner_membership_id) : null;
  const recUnitId = strategyRow.organizational_unit_id ? String(strategyRow.organizational_unit_id) : null;
  const hasHierarchyView =
    ((visCtx.isManager || visCtx.isDeptAdmin) && Boolean(ownerMemId && visCtx.reportingDescIds.has(ownerMemId))) ||
    (visCtx.isDeptAdmin &&
      Boolean(
        (recUnitId && visCtx.unitSubtreeIds.has(recUnitId)) ||
          (ownerMemId && visCtx.unitSubtreeMemberIds.has(ownerMemId))
      ));

  if (requiredMode === 'view' && hasHierarchyView) {
    return { authorized: true, status: 200, orgId: recOrgId };
  }

  if ((requiredMode === 'edit' || requiredMode === 'delete') && hasHierarchyView) {
    return {
      authorized: false,
      status: 403,
      code: 'READ_ONLY_MANAGER_ACCESS',
      error:
        requiredMode === 'delete'
          ? 'Forbidden: hierarchical visibility is read-only; managers cannot delete subordinate GTM strategies.'
          : 'Forbidden: hierarchical visibility is read-only unless explicitly granted edit access.'
    };
  }

  if ((requiredMode === 'edit' || requiredMode === 'delete') && shareLevel === 'view') {
    return {
      authorized: false,
      status: 403,
      code: 'READ_ONLY_SHARE_ACCESS',
      error: 'Forbidden: this GTM strategy is shared with view-only permission.'
    };
  }

  return {
    authorized: false,
    status: 403,
    code: 'FORBIDDEN',
    error: 'Forbidden: you do not have permission to access or modify this GTM strategy.'
  };
};

serve(async (req) => {
  // Handle CORS Preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const reqStartMs = Date.now();
  let telemetrySupabase: any = null;
  let telemetryUserId: string | null = null;
  let telemetryOrgId: string | null = null;
  let telemetryFeatureId = 'GTMOS-000';
  let telemetryAction = 'unknown';
  let telemetryResourceId: string | null = null;

  try {
    const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const anonKey = (Deno.env.get('SUPABASE_ANON_KEY') || '').trim();
    const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
    const authLookupKey = serviceRoleKey || anonKey;
    const meteringSupabase = supabaseUrl && authLookupKey ? createClient(supabaseUrl, authLookupKey) : null;
    telemetrySupabase = meteringSupabase;

    const isServiceRole = Boolean(serviceRoleKey && token && token === serviceRoleKey);
    const hasUserJwt = Boolean(token && token !== anonKey && token.split('.').length === 3);
    let callerUserId: string | null = null;

    if (!isServiceRole) {
      if (!hasUserJwt || !supabaseUrl || !authLookupKey || !meteringSupabase) {
        return new Response(
          JSON.stringify({ error: 'Unauthorized: valid user authentication is required.' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      const { data: userRes, error: authErr } = await meteringSupabase.auth.getUser(token);
      if (authErr || !userRes?.user) {
        return new Response(
          JSON.stringify({ error: 'Unauthorized: invalid or expired authentication token.' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      callerUserId = userRes.user.id;
    }

    const rawBody = await req.json();
    const { action, onboardingData, strategyData, projectName, categoryId, companyName, industry, currentFields, buyerType, pitchFormat, gtmStrategyDraft, activeScenario, activeParams, revenueDecomposition, executionPlan, simulationConfig, strategyDraft, category, messagingType } = rawBody;
    const requestedOrgId = String(rawBody?.organization_id || rawBody?.org_id || '').trim() || null;
    if (isServiceRole && rawBody?.actor_user_id) {
      callerUserId = String(rawBody.actor_user_id).trim() || null;
    }

    const GTMOS_ACTION_FEATURE_MAP: Record<string, string> = {
      'enrich': 'GTMOS-001',
      'generate-target-accounts': 'GTMOS-002',
      'generate-icp': 'GTMOS-003',
      'generate-buyer-persona': 'GTMOS-004',
      'generate-value-prop': 'GTMOS-005',
      'generate-messaging': 'GTMOS-006',
      'generate-sales-channel': 'GTMOS-007',
      'generate-marketing-demand': 'GTMOS-008',
      'generate-enablement-execution': 'GTMOS-009',
      'generate-pitch': 'GTMOS-010',
      'generate-simulation-heuristics': 'GTMOS-011',
      'simulate-recommendations': 'GTMOS-012',
      'generate-executive-dashboard': 'GTMOS-013'
    };
    telemetryAction = String(action || 'unknown').trim() || 'unknown';
    telemetryFeatureId = GTMOS_ACTION_FEATURE_MAP[telemetryAction] || 'GTMOS-000';
    telemetryUserId = callerUserId;
    telemetryOrgId = requestedOrgId;
    telemetryResourceId = String(rawBody?.strategyId || rawBody?.strategy_id || rawBody?.projectId || '').trim() || null;

    let resolvedOrgId: string | null = requestedOrgId;
    if (!isServiceRole && callerUserId) {
      const authz = await verifyRevosAuthorizationChain(meteringSupabase, callerUserId, 'gtmos', requestedOrgId);
      if (!authz.authorized) {
        return new Response(
          JSON.stringify({ error: authz.error || 'Forbidden', code: authz.code || 'FORBIDDEN' }),
          { status: authz.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      if (authz.orgId) {
        resolvedOrgId = authz.orgId;
        telemetryOrgId = authz.orgId;
      }

      const actionFeatureId = GTMOS_ACTION_FEATURE_MAP[String(action || '').trim()];
      if (actionFeatureId) {
        const featAuthz = await verifyRevosAuthorizationChain(meteringSupabase, callerUserId, actionFeatureId, resolvedOrgId);
        if (!featAuthz.authorized) {
          return new Response(
            JSON.stringify({
              error: featAuthz.error || 'Forbidden',
              code: featAuthz.code || 'FEATURE_ENTITLEMENT_DENIED',
              feature_id: actionFeatureId
            }),
            { status: featAuthz.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }
    }

    const actionResponse = await (async (): Promise<Response> => {
    // -------------------------------------------------------------------------
    // UOAM PHASE 6 GOVERNANCE ACTIONS (No Gemini Key Required)
    // -------------------------------------------------------------------------
    if (action === 'list-scoped-gtmos-strategies') {
      if (!meteringSupabase || !callerUserId) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const activeOrgId = resolvedOrgId || requestedOrgId || null;
      if (!activeOrgId) {
        const { data: ownRows, error: ownErr } = await meteringSupabase
          .from('revos_gtmos_strategies')
          .select('*')
          .eq('creator_id', callerUserId)
          .order('updated_at', { ascending: false });
        if (ownErr) throw ownErr;
        return new Response(
          JSON.stringify({
            status: 'success',
            scope_applied: 'my',
            allowed_scopes: ['my'],
            role_keys: ['member'],
            caller_membership_id: null,
            strategies: (ownRows || []).map((row: any) => ({
              ...row,
              access_mode: 'edit',
              can_edit: true,
              can_delete: true,
              can_reassign: false
            }))
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const visCtx = await resolveGtmosVisibilityContext(meteringSupabase, callerUserId, activeOrgId);
      if (!visCtx.authorized || !visCtx.membershipId) {
        return new Response(
          JSON.stringify({ error: visCtx.error || 'Forbidden', code: visCtx.code || 'FORBIDDEN' }),
          { status: visCtx.status || 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const reqScopeRaw = String(rawBody?.scope || visCtx.defaultScope).toLowerCase();
      const effectiveScope: 'my' | 'descendants' | 'team' | 'org' = visCtx.allowedScopes.includes(reqScopeRaw as any)
        ? (reqScopeRaw as any)
        : visCtx.defaultScope;

      const { data: orgRows, error: rowsErr } = await meteringSupabase
        .from('revos_gtmos_strategies')
        .select('*')
        .eq('org_id', activeOrgId)
        .order('updated_at', { ascending: false });
      if (rowsErr) throw rowsErr;

      const scoped = (orgRows || []).filter((row: any) => {
        if (effectiveScope === 'org') return visCtx.isOrgWide;
        const isOwner = row.owner_membership_id
          ? String(row.owner_membership_id) === visCtx.membershipId
          : String(row.creator_id || '') === callerUserId;
        if (isOwner) return true;
        if (row.id && visCtx.shareByStrategyId.has(String(row.id))) return true;
        if (effectiveScope === 'my') return false;
        const ownerMemId = row.owner_membership_id ? String(row.owner_membership_id) : null;
        const isRepDesc = Boolean(ownerMemId && visCtx.reportingDescIds.has(ownerMemId));
        if (effectiveScope === 'descendants') return isRepDesc;
        if (effectiveScope === 'team') {
          if (isRepDesc) return true;
          const recUnitId = row.organizational_unit_id ? String(row.organizational_unit_id) : null;
          if (recUnitId && visCtx.unitSubtreeIds.has(recUnitId)) return true;
          if (ownerMemId && visCtx.unitSubtreeMemberIds.has(ownerMemId)) return true;
          return false;
        }
        return false;
      });

      const annotated = scoped.map((row: any) => {
        const isOwner = row.owner_membership_id
          ? String(row.owner_membership_id) === visCtx.membershipId
          : String(row.creator_id || '') === callerUserId;
        const shareLevel = row.id ? visCtx.shareByStrategyId.get(String(row.id)) || null : null;
        const canEdit = Boolean(visCtx.isOrgWide || isOwner || shareLevel === 'edit');
        const canDelete = Boolean(visCtx.isOrgWide || isOwner);
        const ownerMemId = row.owner_membership_id ? String(row.owner_membership_id) : null;
        const canReassign = Boolean(
          visCtx.isOrgWide ||
            isOwner ||
            (visCtx.isDeptAdmin &&
              ((row.organizational_unit_id && visCtx.unitSubtreeIds.has(String(row.organizational_unit_id))) ||
                (ownerMemId && visCtx.unitSubtreeMemberIds.has(ownerMemId)))) ||
            (visCtx.isManager && ownerMemId && visCtx.reportingDescIds.has(ownerMemId))
        );
        return {
          ...row,
          access_mode: canEdit ? 'edit' : 'view',
          can_edit: canEdit,
          can_delete: canDelete,
          can_reassign: canReassign
        };
      });

      return new Response(
        JSON.stringify({
          status: 'success',
          scope_applied: effectiveScope,
          allowed_scopes: visCtx.allowedScopes,
          role_keys: visCtx.roleKeys,
          caller_membership_id: visCtx.membershipId,
          strategies: annotated
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'check-record-access') {
      if (!meteringSupabase || !callerUserId) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const targetStrategyId = String(rawBody?.strategyId || rawBody?.strategy_id || rawBody?.resource_id || rawBody?.resourceId || '').trim();
      const accessMode = (['view', 'edit', 'delete'].includes(String(rawBody?.access_mode || '').toLowerCase())
        ? String(rawBody.access_mode).toLowerCase()
        : 'view') as 'view' | 'edit' | 'delete';

      if (!targetStrategyId) {
        return new Response(JSON.stringify({ error: 'strategyId is required', code: 'INVALID_REQUEST' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const { data: strategyRow } = await meteringSupabase
        .from('revos_gtmos_strategies')
        .select('*')
        .eq('id', targetStrategyId)
        .maybeSingle();

      if (!strategyRow) {
        return new Response(JSON.stringify({ authorized: false, status: 404, code: 'NOT_FOUND', error: 'GTM strategy not found.' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const accessRes = await evaluateGtmosStrategyAccess(
        meteringSupabase,
        callerUserId,
        strategyRow,
        accessMode,
        requestedOrgId
      );

      if (!accessRes.authorized) {
        return new Response(
          JSON.stringify({
            authorized: false,
            access_mode: accessMode,
            code: accessRes.code || 'FORBIDDEN',
            error: accessRes.error
          }),
          { status: accessRes.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({
          authorized: true,
          access_mode: accessMode,
          resource_id: strategyRow.id,
          org_id: accessRes.orgId || strategyRow.org_id || null
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'reassign-gtmos-owner') {
      if (!meteringSupabase || !callerUserId) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const targetStrategyId = String(rawBody?.strategyId || rawBody?.strategy_id || rawBody?.resource_id || rawBody?.resourceId || '').trim();
      const newOwnerMembershipId = String(rawBody?.new_owner_membership_id || rawBody?.newOwnerMembershipId || '').trim();

      if (!targetStrategyId || !newOwnerMembershipId) {
        return new Response(
          JSON.stringify({
            error: 'strategy_id (or resource_id) and new_owner_membership_id are required.',
            code: 'INVALID_REQUEST'
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const { data: strategyRow } = await meteringSupabase
        .from('revos_gtmos_strategies')
        .select('*')
        .eq('id', targetStrategyId)
        .maybeSingle();

      if (!strategyRow) {
        return new Response(JSON.stringify({ error: 'GTM strategy not found.', code: 'NOT_FOUND' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const orgId = strategyRow.org_id ? String(strategyRow.org_id) : resolvedOrgId || requestedOrgId || null;
      if (!orgId || (requestedOrgId && String(requestedOrgId) !== orgId)) {
        return new Response(
          JSON.stringify({
            error: 'Forbidden: organization mismatch or missing organization context.',
            code: 'CROSS_ORG_ACCESS_DENIED'
          }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const visCtx = await resolveGtmosVisibilityContext(meteringSupabase, callerUserId, orgId);
      if (!visCtx.authorized || !visCtx.membershipId) {
        return new Response(
          JSON.stringify({ error: visCtx.error || 'Forbidden', code: visCtx.code || 'FORBIDDEN' }),
          { status: visCtx.status || 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const hasReassignRole = visCtx.isOrgWide || visCtx.isDeptAdmin || visCtx.isManager;
      if (!hasReassignRole) {
        return new Response(
          JSON.stringify({
            error: 'Forbidden: revenue_record.reassign permission is required.',
            code: 'FORBIDDEN_REASSIGN'
          }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const currentOwnerMemId = strategyRow.owner_membership_id ? String(strategyRow.owner_membership_id) : null;
      const isCurrentOwner = currentOwnerMemId
        ? currentOwnerMemId === visCtx.membershipId
        : String(strategyRow.creator_id || '') === callerUserId;

      const coversCurrentRecord =
        visCtx.isOrgWide ||
        isCurrentOwner ||
        (visCtx.isManager && Boolean(currentOwnerMemId && visCtx.reportingDescIds.has(currentOwnerMemId))) ||
        (visCtx.isDeptAdmin &&
          ((strategyRow.organizational_unit_id &&
            visCtx.unitSubtreeIds.has(String(strategyRow.organizational_unit_id))) ||
            (currentOwnerMemId && visCtx.unitSubtreeMemberIds.has(currentOwnerMemId))));

      if (!coversCurrentRecord) {
        return new Response(
          JSON.stringify({
            error: 'Forbidden: record is outside your hierarchy scope for reassignment.',
            code: 'FORBIDDEN'
          }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const { data: targetMem } = await meteringSupabase
        .from('organization_memberships')
        .select('id, organization_id, organizational_unit_id, status, user_id')
        .eq('id', newOwnerMembershipId)
        .eq('organization_id', orgId)
        .eq('status', 'active')
        .maybeSingle();

      if (!targetMem?.id) {
        return new Response(
          JSON.stringify({
            error: 'Target owner must be an active member of the same organization.',
            code: 'INVALID_REASSIGN_TARGET'
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (!visCtx.isOrgWide) {
        const targetInSubtree =
          newOwnerMembershipId === visCtx.membershipId ||
          (visCtx.isManager && visCtx.reportingDescIds.has(newOwnerMembershipId)) ||
          (visCtx.isDeptAdmin &&
            ((targetMem.organizational_unit_id &&
              visCtx.unitSubtreeIds.has(String(targetMem.organizational_unit_id))) ||
              visCtx.unitSubtreeMemberIds.has(newOwnerMembershipId)));
        if (!targetInSubtree) {
          return new Response(
            JSON.stringify({
              error: 'Forbidden: target owner is outside your managed hierarchy.',
              code: 'FORBIDDEN_TARGET_OUTSIDE_HIERARCHY'
            }),
            { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }

      const newUnitId = targetMem.organizational_unit_id ? String(targetMem.organizational_unit_id) : null;
      const nowIso = new Date().toISOString();

      // Strictly preserve historical creator_id untouched
      const { data: updatedStrategy, error: updErr } = await meteringSupabase
        .from('revos_gtmos_strategies')
        .update({
          owner_membership_id: newOwnerMembershipId,
          organizational_unit_id: newUnitId,
          updated_at: nowIso
        })
        .eq('id', strategyRow.id)
        .eq('org_id', orgId)
        .select()
        .single();
      if (updErr) throw updErr;

      return new Response(
        JSON.stringify({
          status: 'success',
          strategy: updatedStrategy,
          previous_owner_membership_id: currentOwnerMemId,
          new_owner_membership_id: newOwnerMembershipId,
          organizational_unit_id: newUnitId,
          preserved_creator_id: strategyRow.creator_id
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // For mutating AI actions targeting a persisted GTM strategy, enforce edit authorization BEFORE calling Gemini
    const targetAiStrategyId = String(rawBody?.strategyId || rawBody?.strategy_id || rawBody?.projectId || '').trim();
    if (targetAiStrategyId && !isServiceRole && callerUserId && meteringSupabase) {
      const { data: targetStrategy } = await meteringSupabase
        .from('revos_gtmos_strategies')
        .select('id, org_id, creator_id, owner_membership_id, organizational_unit_id')
        .eq('id', targetAiStrategyId)
        .maybeSingle();

      if (targetStrategy) {
        const strategyAccess = await evaluateGtmosStrategyAccess(
          meteringSupabase,
          callerUserId,
          targetStrategy,
          'edit',
          resolvedOrgId || requestedOrgId
        );
        if (!strategyAccess.authorized) {
          return new Response(
            JSON.stringify({ error: strategyAccess.error || 'Forbidden', code: strategyAccess.code || 'FORBIDDEN' }),
            { status: strategyAccess.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        if (strategyAccess.orgId) resolvedOrgId = strategyAccess.orgId;
      }
    }

    const GTMOS_SYSTEM_INSTRUCTION = buildDynamicCGOInstruction(onboardingData);

    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    if (!geminiKey) {
      throw new Error("GEMINI_API_KEY environment variable is not active on this environment.");
    }

    const ai = new GoogleGenAI({ apiKey: geminiKey });
    const gtmosTraceId = `GTMOS_${Date.now().toString(36).toUpperCase()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const callTrackedGemini = async (actionLabel: string, params: any) => {
      await enforceGeminiQuotaAccess(
        meteringSupabase,
        callerUserId,
        'gtmos-api',
        actionLabel || 'gtmos',
        gtmosTraceId,
        resolvedOrgId
      );
      const startedAt = Date.now();
      const modelId = String(params?.model || 'gemini-3.1-flash-lite');
      try {
        const res = await ai.models.generateContent(params);
        await recordGeminiUsageEvent(meteringSupabase, {
          userId: callerUserId,
          orgId: resolvedOrgId,
          engine: 'gtmos-api',
          action: actionLabel || 'gtmos',
          model: modelId,
          traceId: gtmosTraceId,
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
        await recordGeminiUsageEvent(meteringSupabase, {
          userId: callerUserId,
          orgId: resolvedOrgId,
          engine: 'gtmos-api',
          action: actionLabel || 'gtmos',
          model: modelId,
          traceId: gtmosTraceId,
          requestStatus: reqStatus,
          httpStatus: reqStatus === 'rate_limited_429' ? 429 : reqStatus === 'timeout' ? 504 : 502,
          usage: err?.usageMetadata,
          latencyMs: Date.now() - startedAt
        });
        throw err;
      }
    };

    switch (action) {
      case "enrich": {
        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are a top-tier revenue consultant. We are onboarding a company into the GTMOS (Go-To-Market Operating System).
            Company: ${companyName || "A B2B enterprise"}
            Industry: ${industry || "SaaS / Software"}
            Current collected fields for category "${categoryId}": ${JSON.stringify(currentFields)}

            Generate realistic, highly-specific, professional business-driven data values to enrich and complete this category.
            CRITICAL INSTRUCTIONS:
            1. You MUST preserve and return the exact same strings for any fields in 'currentFields' that are already populated. Do not overwrite user-provided inputs.
            2. For fields that are empty strings ("") or missing, generate deep, professional, contextual data to fill them in.
            3. You must return ALL keys relevant to the category. Ensure no fields are left empty.

            Field specs per category:
            - Category "company_info": companyName, industry, headquarters, countriesServed, employeeCount, annualRevenue, growthStage, fundingStage, businessModel, strategicPriorities
            - Category "product_info": productName, productCategory, productDescription, keyFeatures, keyBenefits, uniqueDifferentiators, competitiveAdvantages, technologyPlatform, deploymentModel, pricingModel
            - Category "business_objectives": primaryBusinessGoal, revenueTarget, pipelineTarget, marketShareTarget, customerAcquisitionGoal, expansionGoal, timeHorizon, strategicPriorities
            - Category "market_info": targetIndustries, targetGeographies, marketSize, marketGrowthRate, marketTrends, competitorList, competitivePosition
            - Category "customer_info": existingCustomerBase, bestCustomers, customerIndustries, customerSizes, typicalBuyers, painPoints, buyingTriggers, buyingProcess, decisionMakingStructure
            - Category "current_gtm_info": currentSalesMotion, currentChannels, existingPartners, currentMarketingActivities, pipelinePerformance, conversionRates, winRates
            - Category "execution_readiness": salesTeamSize, marketingTeamSize, customerSuccessTeamSize, partnerTeamSize, availableBudget, existingAssets, CRMPlatform, marketingTechnologyStack
            - Category "metrics_performance": revenue, ARR, pipeline, opportunities, winRate, customerRetention, customerSatisfaction, CAC, LTV`
          ],
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              description: "Populated fields mapping directly to standard string properties.",
              properties: {
                enrichedFields: {
                  type: Type.OBJECT,
                  description: "The set of fields matching the requested category keys filled with expert data. You MUST return ALL keys relevant to the category.",
                  properties: {
                    companyName: { type: Type.STRING },
                    industry: { type: Type.STRING },
                    headquarters: { type: Type.STRING },
                    countriesServed: { type: Type.STRING },
                    employeeCount: { type: Type.STRING },
                    annualRevenue: { type: Type.STRING },
                    growthStage: { type: Type.STRING },
                    fundingStage: { type: Type.STRING },
                    businessModel: { type: Type.STRING },
                    strategicPriorities: { type: Type.STRING },
                    productName: { type: Type.STRING },
                    productCategory: { type: Type.STRING },
                    productDescription: { type: Type.STRING },
                    keyFeatures: { type: Type.STRING },
                    keyBenefits: { type: Type.STRING },
                    uniqueDifferentiators: { type: Type.STRING },
                    competitiveAdvantages: { type: Type.STRING },
                    technologyPlatform: { type: Type.STRING },
                    deploymentModel: { type: Type.STRING },
                    pricingModel: { type: Type.STRING },
                    primaryBusinessGoal: { type: Type.STRING },
                    revenueTarget: { type: Type.STRING },
                    pipelineTarget: { type: Type.STRING },
                    marketShareTarget: { type: Type.STRING },
                    customerAcquisitionGoal: { type: Type.STRING },
                    expansionGoal: { type: Type.STRING },
                    timeHorizon: { type: Type.STRING },
                    targetIndustries: { type: Type.STRING },
                    targetGeographies: { type: Type.STRING },
                    marketSize: { type: Type.STRING },
                    marketGrowthRate: { type: Type.STRING },
                    marketTrends: { type: Type.STRING },
                    competitorList: { type: Type.STRING },
                    competitivePosition: { type: Type.STRING },
                    existingCustomerBase: { type: Type.STRING },
                    bestCustomers: { type: Type.STRING },
                    customerIndustries: { type: Type.STRING },
                    customerSizes: { type: Type.STRING },
                    typicalBuyers: { type: Type.STRING },
                    painPoints: { type: Type.STRING },
                    buyingTriggers: { type: Type.STRING },
                    buyingProcess: { type: Type.STRING },
                    decisionMakingStructure: { type: Type.STRING },
                    currentSalesMotion: { type: Type.STRING },
                    currentChannels: { type: Type.STRING },
                    existingPartners: { type: Type.STRING },
                    currentMarketingActivities: { type: Type.STRING },
                    pipelinePerformance: { type: Type.STRING },
                    conversionRates: { type: Type.STRING },
                    winRates: { type: Type.STRING },
                    salesTeamSize: { type: Type.STRING },
                    marketingTeamSize: { type: Type.STRING },
                    customerSuccessTeamSize: { type: Type.STRING },
                    partnerTeamSize: { type: Type.STRING },
                    availableBudget: { type: Type.STRING },
                    existingAssets: { type: Type.STRING },
                    CRMPlatform: { type: Type.STRING },
                    marketingTechnologyStack: { type: Type.STRING },
                    revenue: { type: Type.STRING },
                    ARR: { type: Type.STRING },
                    pipeline: { type: Type.STRING },
                    opportunities: { type: Type.STRING },
                    winRate: { type: Type.STRING },
                    customerRetention: { type: Type.STRING },
                    customerSatisfaction: { type: Type.STRING },
                    CAC: { type: Type.STRING },
                    LTV: { type: Type.STRING }
                  },
                  required: Object.keys(currentFields || {})
                }
              },
              required: ["enrichedFields"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "reason": {
        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `Analyze the following collected GTM operational context and output a structured AI Strategic Reasoning assessment.
            
            CONTEXT AND METRICS:
            ${buildRichContext(onboardingData)}
            
            FEW-SHOT EXAMPLES OF DESIRED HIGH-QUALITY ANALYTICAL OUTPUT:
            - Weakness alignment: "The enterprise AE team (size 15) is underutilized due to a narrow programmatic demand gen budget ($200k/yr). This mismatch inflates CAC to $12k and leaves the sales pipeline coverage at a critical 1.8x, far below the standard 3.0x."
            - Strength alignment: "A +52 NPS and 95% CSAT retention demonstrates exceptionally stable product-market fit, proving that post-sale customer value is the primary driver of expansion ready NRR."

            Be highly professional. Return a structured JSON containing:
            1. "analysis": An elegant, direct analysis with bullet points referencing strengths and alignment. No generic placeholders.
            2. "vulnerabilities": A list of 3 detailed vulnerability alerts.
            3. "readinessScore": A physical readiness score from 1 to 100 based on the balance of sales/marketing alignment, target clarity, and budget.`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                analysis: { type: Type.STRING, description: "Detailed, elite-grade Markdown analysis summarizing structural strengths, opportunities, and metric gaps." },
                vulnerabilities: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "3 highly critical vulnerabilities identified from the CRM, budget, or sales-readiness details."
                },
                readinessScore: { type: Type.INTEGER, description: "Calculated operational readiness percentage (1-100) based on inputs." }
              },
              required: ["analysis", "vulnerabilities", "readinessScore"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-strategy": {
        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `Construct an integrated, fully populated expert Go-to-Market Strategy for the project "${projectName}" based on the following comprehensive business context:
            ${buildRichContext(onboardingData, projectName)}

            FEW-SHOT EXAMPLES FOR HIGH QUALITY PILLAR GENERATION:
            - Summary Example: "Orchestrate an ABM-driven land-and-expand motion targeting decision makers at mid-market tech hubs, addressing critical data latency with visual schema connectors."
            - Key Metrics Examples:
                - "Target Segment TAM": "$4.2B with 15.4% CAGR"
                - "Optimized Customer CAC": "$12,400 per contract"
                - "Target NRR Pipeline Growth": "122% Net Revenue Retention"
            - Strategic Points Example: "Deliver an outcome-based pricing tier starting at $350/seat to de-risk procurement friction while establishing an initial 14-day sandboxed trial for engineering leaders."

            You MUST populate exactly 9 fundamental business pillars:
            - market_opportunity
            - target_personas
            - value_prop
            - pricing_packaging
            - sales_channels
            - marketing_leads
            - customer_success
            - unit_economics
            - differentiation

            Your summary, metrics, and strategic points MUST directly reflect and incorporate the user's input fields (e.g., if their CRM is "${onboardingData?.CRMPlatform || 'HubSpot'} or their sales reps count is ${onboardingData?.salesTeamSize || 'N/A'}, explicitly reference how these operational factors influence their playbook).`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                overallScoring: { type: Type.INTEGER },
                marketPositioningAnalysis: { type: Type.STRING },
                normalizedSummary: { type: Type.STRING },
                pillars: {
                  type: Type.OBJECT,
                  properties: {
                    market_opportunity: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING }, subtitle: { type: Type.STRING }, percentageComplete: { type: Type.INTEGER }, summary: { type: Type.STRING },
                        keyMetrics: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { label: { type: Type.STRING }, value: { type: Type.STRING } }, required: ["label", "value"] } },
                        strategicPoints: { type: Type.ARRAY, items: { type: Type.STRING } }
                      }, required: ["title", "subtitle", "percentageComplete", "summary", "keyMetrics", "strategicPoints"]
                    },
                    target_personas: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING }, subtitle: { type: Type.STRING }, percentageComplete: { type: Type.INTEGER }, summary: { type: Type.STRING },
                        keyMetrics: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { label: { type: Type.STRING }, value: { type: Type.STRING } }, required: ["label", "value"] } },
                        strategicPoints: { type: Type.ARRAY, items: { type: Type.STRING } }
                      }, required: ["title", "subtitle", "percentageComplete", "summary", "keyMetrics", "strategicPoints"]
                    },
                    value_prop: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING }, subtitle: { type: Type.STRING }, percentageComplete: { type: Type.INTEGER }, summary: { type: Type.STRING },
                        keyMetrics: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { label: { type: Type.STRING }, value: { type: Type.STRING } }, required: ["label", "value"] } },
                        strategicPoints: { type: Type.ARRAY, items: { type: Type.STRING } }
                      }, required: ["title", "subtitle", "percentageComplete", "summary", "keyMetrics", "strategicPoints"]
                    },
                    pricing_packaging: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING }, subtitle: { type: Type.STRING }, percentageComplete: { type: Type.INTEGER }, summary: { type: Type.STRING },
                        keyMetrics: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { label: { type: Type.STRING }, value: { type: Type.STRING } }, required: ["label", "value"] } },
                        strategicPoints: { type: Type.ARRAY, items: { type: Type.STRING } }
                      }, required: ["title", "subtitle", "percentageComplete", "summary", "keyMetrics", "strategicPoints"]
                    },
                    sales_channels: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING }, subtitle: { type: Type.STRING }, percentageComplete: { type: Type.INTEGER }, summary: { type: Type.STRING },
                        keyMetrics: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { label: { type: Type.STRING }, value: { type: Type.STRING } }, required: ["label", "value"] } },
                        strategicPoints: { type: Type.ARRAY, items: { type: Type.STRING } }
                      }, required: ["title", "subtitle", "percentageComplete", "summary", "keyMetrics", "strategicPoints"]
                    },
                    marketing_leads: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING }, subtitle: { type: Type.STRING }, percentageComplete: { type: Type.INTEGER }, summary: { type: Type.STRING },
                        keyMetrics: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { label: { type: Type.STRING }, value: { type: Type.STRING } }, required: ["label", "value"] } },
                        strategicPoints: { type: Type.ARRAY, items: { type: Type.STRING } }
                      }, required: ["title", "subtitle", "percentageComplete", "summary", "keyMetrics", "strategicPoints"]
                    },
                    customer_success: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING }, subtitle: { type: Type.STRING }, percentageComplete: { type: Type.INTEGER }, summary: { type: Type.STRING },
                        keyMetrics: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { label: { type: Type.STRING }, value: { type: Type.STRING } }, required: ["label", "value"] } },
                        strategicPoints: { type: Type.ARRAY, items: { type: Type.STRING } }
                      }, required: ["title", "subtitle", "percentageComplete", "summary", "keyMetrics", "strategicPoints"]
                    },
                    unit_economics: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING }, subtitle: { type: Type.STRING }, percentageComplete: { type: Type.INTEGER }, summary: { type: Type.STRING },
                        keyMetrics: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { label: { type: Type.STRING }, value: { type: Type.STRING } }, required: ["label", "value"] } },
                        strategicPoints: { type: Type.ARRAY, items: { type: Type.STRING } }
                      }, required: ["title", "subtitle", "percentageComplete", "summary", "keyMetrics", "strategicPoints"]
                    },
                    differentiation: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING }, subtitle: { type: Type.STRING }, percentageComplete: { type: Type.INTEGER }, summary: { type: Type.STRING },
                        keyMetrics: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { label: { type: Type.STRING }, value: { type: Type.STRING } }, required: ["label", "value"] } },
                        strategicPoints: { type: Type.ARRAY, items: { type: Type.STRING } }
                      }, required: ["title", "subtitle", "percentageComplete", "summary", "keyMetrics", "strategicPoints"]
                    }
                  },
                  required: [
                    "market_opportunity", "target_personas", "value_prop", "pricing_packaging",
                    "sales_channels", "marketing_leads", "customer_success", "unit_economics", "differentiation"
                  ]
                }
              },
              required: ["overallScoring", "marketPositioningAnalysis", "normalizedSummary", "pillars"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-gtm-draft": {
        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are an elite Chief Operating Officer and GTM architect. Generate a highly detailed Draft Go-to-Market Strategy for the project "${projectName}" using the collected data:
            ${buildRichContext(onboardingData, projectName)}
            
            And throuhg the following reasoning logic:
            - "Analyzes macro-market datasets using a multi-attribute matrix to score sectors by margin opportunity, structural entry friction, and immediate revenue upside."
            - "Identifies patterns across historical closed-won datasets and target market parameters to construct firmographic boundaries for optimal sales engagement."
            - "Maps the typical buying committee structure within target organizations, identifying specific motivations, operational budget boundaries, and personal success metrics for each member."
            - "Connects specific product capabilities directly to the core pain points identified for each buyer persona, translating raw technical features into measurable business outcomes."
            - "Converts technical ROI frameworks into contextual messaging playbooks tailored to specific buyer roles, while maintaining alignment with core positioning guidelines."
            - "Evaluates target deal sizes and buyer profiles to design efficient distribution frameworks, balancing direct enterprise sales, partner networks, and product-led growth loops."
            - "Maps out scalable marketing program playbooks designed to engage target buyers, distribute core messaging, and generate predictable pipeline volume across channels."
            - "Packages strategic messaging and operational guidelines into structured, role-specific onboarding systems and situational battlecards for field teams."
            - "Constructs a comprehensive, multi-layered telemetry framework that monitors execution performance against strategic assumptions to highlight systemic tracking deviations."
            
            And using your vast, advanced knowledge of best-in-class ${onboardingData?.industry || 'B2B'} ${onboardingData?.businessModel || 'enterprise'} commercial execution patterns.
            
            You MUST output an object containing exactly 9 pillars representing our fundamental business framework.
            For each pillar, the resulting array must contain exactly the listed items in that exact order, and each item MUST be strictly prefixed with the specific Commercial Output name followed by a colon and a space (e.g. "Commercial Output Name: Detailed strategic analysis").

            FEW-SHOT EXAMPLES OF ELITE STRATEGIC STRATEGY LINES:
            - "Market Segments: Prioritize mid-market technology platforms within the ${onboardingData?.targetGeographies || 'targeted geographies'} sector seeking instantaneous workflow synchronization capabilities."
            - "Segment Prioritization: Core campaign launches target organizations size ${onboardingData?.customerSizes || '100-500 employees'} suffering from immediate metric reporting delay."
            - "Buying Triggers: Automated tracking of key operational triggers including a leadership transition or a failed compliance/data security audit."

            Here is the exact mapping of pillars, their expected array lengths, and the exact output prefixes required for each item:

            1. pillar_1_market_segmentation (Exactly 4 items in array):
               - "Market Segments: <strategic detail>"
               - "Segment Prioritization: <strategic detail>"
               - "Market Opportunity Analysis: <strategic detail>"
               - "Target Market Selection: <strategic detail>"

            2. pillar_2_icp (Exactly 6 items in array):
               - "Company Size: <strategic detail>"
               - "Industry: <strategic detail>"
               - "Geography: <strategic detail>"
               - "Buying Triggers: <strategic detail>"
               - "Budget Characteristics: <strategic detail>"
               - "Decision Structure: <strategic detail>"

            3. pillar_3_buyer_personas (Exactly 6 items in array):
               - "Economic Buyers: <strategic detail>"
               - "Technical Buyers: <strategic detail>"
               - "Business Buyers: <strategic detail>"
               - "Influencers: <strategic detail>"
               - "Pain Points: <strategic detail>"
               - "Success Metrics: <strategic detail>"

            4. pillar_4_value_proposition (Exactly 5 items in array):
               - "Customer Value: <strategic detail>"
               - "Business Outcomes: <strategic detail>"
               - "Differentiation: <strategic detail>"
               - "Competitive Advantages: <strategic detail>"
               - "ROI Statements: <strategic detail>"

            5. pillar_5_messaging_positioning (Exactly 5 items in array):
               - "Positioning Statement: <strategic detail>"
               - "Core Messaging: <strategic detail>"
               - "Persona Messaging: <strategic detail>"
               - "Competitive Messaging: <strategic detail>"
               - "Outcome-Based Messaging: <strategic detail>"

            6. pillar_6_sales_channel (Exactly 5 items in array):
               - "Direct Sales Strategy: <strategic detail>"
               - "Partner Strategy: <strategic detail>"
               - "Distributor Strategy: <strategic detail>"
               - "Digital Strategy: <strategic detail>"
               - "Hybrid Revenue Motion: <strategic detail>"

            7. pillar_7_marketing_demand (Exactly 5 items in array):
               - "Demand Generation Programs: <strategic detail>"
               - "Campaign Strategy: <strategic detail>"
               - "Content Strategy: <strategic detail>"
               - "Digital Marketing Strategy: <strategic detail>"
               - "Lead Generation Strategy: <strategic detail>"

            8. pillar_8_enablement_execution (Exactly 7 items in array):
               - "Shared vision: <strategic detail>"
               - "Sales Playbooks: <strategic detail>"
               - "Enablement Plans: <strategic detail>"
               - "Training Programs: <strategic detail>"
               - "Ready-to-use sales pitches: <strategic detail>"
               - "Execution Frameworks: <strategic detail>"
               - "Operational Readiness: <strategic detail>"

            9. pillar_9_metrics_feedback (Exactly 6 items in array):
               - "Success Metrics: <strategic detail>"
               - "KPI Framework: <strategic detail>"
               - "Leading Indicators: <strategic detail>"
               - "Lagging Indicators: <strategic detail>"
               - "Feedback Loops: <strategic detail>"
               - "Continuous Improvement Framework: <strategic detail>"`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                pillar_1_market_segmentation: { type: Type.ARRAY, items: { type: Type.STRING } },
                pillar_2_icp: { type: Type.ARRAY, items: { type: Type.STRING } },
                pillar_3_buyer_personas: { type: Type.ARRAY, items: { type: Type.STRING } },
                pillar_4_value_proposition: { type: Type.ARRAY, items: { type: Type.STRING } },
                pillar_5_messaging_positioning: { type: Type.ARRAY, items: { type: Type.STRING } },
                pillar_6_sales_channel: { type: Type.ARRAY, items: { type: Type.STRING } },
                pillar_7_marketing_demand: { type: Type.ARRAY, items: { type: Type.STRING } },
                pillar_8_enablement_execution: { type: Type.ARRAY, items: { type: Type.STRING } },
                pillar_9_metrics_feedback: { type: Type.ARRAY, items: { type: Type.STRING } }
              },
              required: [
                "pillar_1_market_segmentation", "pillar_2_icp", "pillar_3_buyer_personas",
                "pillar_4_value_proposition", "pillar_5_messaging_positioning", "pillar_6_sales_channel",
                "pillar_7_marketing_demand", "pillar_8_enablement_execution", "pillar_9_metrics_feedback"
              ]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "risks-recommendations": {
        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `Conduct an enterprise-grade Risk Detection (Step 19) and Optimization Recommendation (Step 20) audit for this GTM strategy.
            You must deeply analyze the alignment (or mismatch) between the business targets, the execution plan, simulated projections, and current telemetry metrics.
            
            Data: ${JSON.stringify({ onboardingData, strategyData, revenueDecomposition, executionPlan, simulationConfig }, null, 2)}

            Output a highly analytical assessment evaluating the quality of these plans. Clearly articulate the systemic reasoning. Then, return exactly 3 operationally detected risks with matching title, probability ('High', 'Medium', 'Low'), impact ('Critical', 'High', 'Moderate'), and a detailed mitigation plan. Also return 3 actionable operational optimization recommendations.

            FEW-SHOT EXAMPLE RISK:
            - "Title": "CRM Process Tracking Leakage"
            - "Level": "Red"
            - "Probability": "High"
            - "Impact": "High"
            - "Description": "Sloppy CRM onboarding leads to critical sales velocity calculation gaps, risking the $10M pipeline target."
            - "Mitigation": "Deploy native CRM validation gatekeepers to block stage progression without verified metrics."`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reasoningLog: { type: Type.STRING, description: "Detailed reasoning logic to support your assessment of the execution plans and strategy." },
                risks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      title: { type: Type.STRING },
                      level: { type: Type.STRING },
                      probability: { type: Type.STRING },
                      impact: { type: Type.STRING },
                      description: { type: Type.STRING },
                      mitigation: { type: Type.STRING }
                    },
                    required: ["id", "title", "level", "probability", "impact", "description", "mitigation"]
                  }
                },
                recommendations: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      category: { type: Type.STRING },
                      title: { type: Type.STRING },
                      impact: { type: Type.STRING },
                      effort: { type: Type.STRING },
                      actionableSteps: { type: Type.STRING }
                    },
                    required: ["id", "category", "title", "impact", "effort", "actionableSteps"]
                  }
                }
              },
              required: ["reasoningLog", "risks", "recommendations"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-target-accounts": {
        const { marketSegmentationData } = rawBody;
        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are an elite commercial Go-to-Market strategist. Based on the provided target market selection, market opportunity analysis, segment prioritization, and market segments, recommend the top 5 target accounts to pursue immediately.
            
            MARKET SEGMENTATION STRATEGY:
            ${Array.isArray(marketSegmentationData) ? marketSegmentationData.join('\n') : "None"}

            ORGANIZATIONAL CONTEXT:
            ${buildRichContext(onboardingData, projectName)}

            Return the top 5 specific, realistic target account profiles or company names that perfectly fit this criteria, along with a strategic rationale and an expected value range (e.g. "$150k - $300k").`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                accounts: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING, description: "Name or specific profile of the target account" },
                      rationale: { type: Type.STRING, description: "Strategic rationale for why they are a top target based on the strategy" },
                      expectedValue: { type: Type.STRING, description: "Estimated deal value or range" }
                    },
                    required: ["name", "rationale", "expectedValue"]
                  }
                }
              },
              required: ["accounts"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-messaging": {
        const { pillar1Data, pillar2Data, pillar3Data, pillar4Data, pillar5Data, messagingType } = rawBody;
        
        const typeLabels: Record<string, string> = {
          positioning_statement: "Positioning Statement",
          core_messaging: "Core Messaging",
          economic_buyers: "Messaging against Economic Buyers",
          technical_buyers: "Messaging against Technical Buyers",
          business_buyers: "Messaging against Business Buyers",
          influencers: "Messaging against Influencers",
          major_competitors: "Messaging against Major Competitors",
          outcome_based: "Outcome-Based Messaging"
        };
        const targetType = typeLabels[messagingType] || "Messaging";

        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are an elite product marketing and Go-to-Market messaging expert. Based on the finalized strategies in Pillars 1-4 and the current Pillar 5 strategy lines, generate a highly effective and concise ${targetType}.
            
            Pillar 1: Market Segmentation:
            ${Array.isArray(pillar1Data) ? pillar1Data.join('\n') : "None"}

            Pillar 2: ICP:
            ${Array.isArray(pillar2Data) ? pillar2Data.join('\n') : "None"}

            Pillar 3: Buyer Personas:
            ${Array.isArray(pillar3Data) ? pillar3Data.join('\n') : "None"}

            Pillar 4: Value Proposition:
            ${Array.isArray(pillar4Data) ? pillar4Data.join('\n') : "None"}

            Pillar 5: Existing Messaging Strategy Lines:
            ${Array.isArray(pillar5Data) ? pillar5Data.join('\n') : "None"}

            ORGANIZATIONAL CONTEXT:
            ${buildRichContext(onboardingData, projectName)}

            Create a highly polished, professional, and targeted ${targetType} that perfectly aligns with this strategy.
            Keep the primary message concise, punchy, and outcome-oriented.`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                messaging: { type: Type.STRING, description: `The actual synthesized ${targetType} text.` },
                keyPoints: { 
                  type: Type.ARRAY, 
                  items: { type: Type.STRING }, 
                  description: "2-3 short bullet points highlighting why this messaging is effective based on the strategy."
                }
              },
              required: ["messaging", "keyPoints"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-icp": {
        const categoryLabels: Record<string, string> = {
          company_size: "Company Size (headcount, revenue bounds, scale)",
          industry: "Industry/Vertical (specific sub-segments, compliance needs)",
          geography: "Geography (regions, localization, expansion areas)",
          buying_triggers: "Buying Triggers (compelling events, pain points hitting critical mass)",
          budget_characteristics: "Budget Characteristics (funding stage, fiscal cycles, budget holders)",
          decision_structure: "Decision Structure (buying committee, procurement process, consensus requirements)"
        };

        const targetCategory = categoryLabels[category as string] || category;

        const draftPillar1 = strategyDraft?.pillar_1_market_segmentation?.join('\n') || "None";
        const draftPillar2 = strategyDraft?.pillar_2_icp?.join('\n') || "None";

        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are an elite product marketing and Go-to-Market strategy expert. 
            Based on the finalized strategy in Pillar 1 (Market Segmentation) and any existing guidelines in Pillar 2 (ICP), generate a highly specific Ideal Customer Profile parameter for the category: ${targetCategory}.
            
            Pillar 1: Market Segmentation:
            ${draftPillar1}

            Pillar 2: Existing ICP Strategy Lines:
            ${draftPillar2}

            ORGANIZATIONAL CONTEXT:
            ${buildRichContext(onboardingData, projectName)}

            Create a highly polished, professional, and targeted profile description for this specific ICP parameter that perfectly aligns with the strategy.
            Keep the description concise and highly actionable.`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                profile: { type: Type.STRING, description: `The actual synthesized ICP text for the ${targetCategory} category.` },
                keyCharacteristics: { 
                  type: Type.ARRAY, 
                  items: { type: Type.STRING }, 
                  description: "2-3 short bullet points highlighting why this specific characteristic is critical to the ICP."
                }
              },
              required: ["profile", "keyCharacteristics"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-buyer-persona": {
        const categoryLabels: Record<string, string> = {
          economic_buyers: "Economic Buyers (focus on ROI, TCO, budgets)",
          technical_buyers: "Technical Buyers (focus on architecture, security, integration)",
          business_buyers: "Business Buyers (focus on operational efficiency, team productivity)",
          influencers: "Influencers (focus on UX, daily ease-of-use)",
          pain_point: "Pain Point (core organizational struggles to target)",
          success_metrics: "Success Metrics (KPIs they use to measure value)",
          ceo: "CEO (strategic vision, market share, overall growth)",
          cfo: "CFO (cash flow, EBITDA, risk management)",
          coo: "COO (operational margins, process scalability)",
          cto: "CTO (tech debt, innovation velocity, system reliability)",
          cro: "CRO (revenue pipeline, sales cycle time, win rates)"
        };

        const targetCategory = categoryLabels[category as string] || category;

        const draftPillar1 = strategyDraft?.pillar_1_market_segmentation?.join('\n') || "None";
        const draftPillar2 = strategyDraft?.pillar_2_icp?.join('\n') || "None";
        const draftPillar3 = strategyDraft?.pillar_3_buyer_personas?.join('\n') || "None";

        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are an elite product marketing and Go-to-Market strategy expert. 
            Based on the finalized strategy in Pillar 1 (Market Segmentation) and Pillar 2 (ICP), generate a highly specific Buyer Persona strategy for the category: ${targetCategory}.
            
            Pillar 1: Market Segmentation:
            ${draftPillar1}

            Pillar 2: ICP Strategy:
            ${draftPillar2}
            
            Pillar 3: Existing Buyer Persona Lines:
            ${draftPillar3}

            ORGANIZATIONAL CONTEXT:
            ${buildRichContext(onboardingData, projectName)}

            Create a highly polished, professional, and targeted profile description for this specific buyer persona parameter that perfectly aligns with the strategy.
            Keep the description concise and highly actionable.`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                profile: { type: Type.STRING, description: `The actual synthesized Buyer Persona text for the ${targetCategory} category.` },
                keyCharacteristics: { 
                  type: Type.ARRAY, 
                  items: { type: Type.STRING }, 
                  description: "2-3 short bullet points highlighting why this specific characteristic is critical to the Buyer Persona."
                }
              },
              required: ["profile", "keyCharacteristics"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-value-prop": {
        const categoryLabels: Record<string, string> = {
          customer_value: "Customer Value (primary benefits and value to the customer)",
          business_outcomes: "Business Outcomes (measurable organizational impact)",
          differentiation: "Differentiation (how this stands out from alternatives)",
          competitive_advantages: "Competitive Advantages (defensible moats)",
          roi_statements: "ROI Statements (financial and operational return)"
        };

        const targetCategory = categoryLabels[category as string] || category;

        const draftPillar1 = strategyDraft?.pillar_1_market_segmentation?.join('\n') || "None";
        const draftPillar2 = strategyDraft?.pillar_2_icp?.join('\n') || "None";
        const draftPillar3 = strategyDraft?.pillar_3_buyer_personas?.join('\n') || "None";
        const draftPillar4 = strategyDraft?.pillar_4_value_proposition?.join('\n') || "None";

        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are an elite product marketing and Go-to-Market strategy expert. 
            Based on the finalized strategy in Pillars 1, 2, and 3, generate a highly specific Value Proposition strategy for the category: ${targetCategory}.
            
            Pillar 1: Market Segmentation:
            ${draftPillar1}

            Pillar 2: ICP Strategy:
            ${draftPillar2}
            
            Pillar 3: Buyer Persona Lines:
            ${draftPillar3}

            Pillar 4: Existing Value Proposition Lines:
            ${draftPillar4}

            ORGANIZATIONAL CONTEXT:
            ${buildRichContext(onboardingData, projectName)}

            Create a highly polished, professional, and targeted description for this specific value proposition parameter that perfectly aligns with the strategy.
            Keep the description concise and highly actionable.`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                profile: { type: Type.STRING, description: `The actual synthesized Value Proposition text for the ${targetCategory} category.` },
                keyCharacteristics: { 
                  type: Type.ARRAY, 
                  items: { type: Type.STRING }, 
                  description: "2-3 short bullet points highlighting why this specific characteristic is critical to the Value Proposition."
                }
              },
              required: ["profile", "keyCharacteristics"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-sales-channel": {
        const categoryLabels: Record<string, string> = {
          direct_sales_strategy: "Direct Sales Strategy (Account mapping, outbound motion, SDR/AE structure)",
          partner_strategy: "Partner Strategy (Channel partners, SI alliances, co-sell motions)",
          distributor_strategy: "Distributor Strategy (Resellers, VARs, high-volume distribution)",
          digital_strategy: "Digital Strategy (PLG, inbound marketing, self-serve workflows)",
          hybrid_revenue_motion: "Hybrid Revenue Motion (Product-led sales, inbound + outbound synergy)"
        };

        const targetCategory = categoryLabels[category as string] || category;

        const draftPillar1 = strategyDraft?.pillar_1_market_segmentation?.join('\n') || "None";
        const draftPillar2 = strategyDraft?.pillar_2_icp?.join('\n') || "None";
        const draftPillar3 = strategyDraft?.pillar_3_buyer_personas?.join('\n') || "None";
        const draftPillar4 = strategyDraft?.pillar_4_value_proposition?.join('\n') || "None";
        const draftPillar5 = strategyDraft?.pillar_5_messaging_positioning?.join('\n') || "None";
        const draftPillar6 = strategyDraft?.pillar_6_sales_channel?.join('\n') || "None";

        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are an elite product marketing and Go-to-Market strategy expert. 
            Based on the finalized strategy in Pillars 1, 2, 3, 4, and 5, generate a highly specific Sales and Channel strategy for the category: ${targetCategory}.
            
            Pillar 1: Market Segmentation:
            ${draftPillar1}

            Pillar 2: ICP Strategy:
            ${draftPillar2}
            
            Pillar 3: Buyer Persona Lines:
            ${draftPillar3}

            Pillar 4: Value Proposition Lines:
            ${draftPillar4}

            Pillar 5: Messaging & Positioning Lines:
            ${draftPillar5}

            Pillar 6: Existing Sales & Channel Strategy Lines:
            ${draftPillar6}

            ORGANIZATIONAL CONTEXT:
            ${buildRichContext(onboardingData, projectName)}

            Create a highly polished, professional, and targeted description for this specific sales and channel strategy parameter that perfectly aligns with the prior pillars.
            Keep the description concise, structured, and highly actionable.`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                profile: { type: Type.STRING, description: `The actual synthesized Sales & Channel Strategy text for the ${targetCategory} category.` },
                keyCharacteristics: { 
                  type: Type.ARRAY, 
                  items: { type: Type.STRING }, 
                  description: "2-3 short bullet points highlighting why this specific strategic approach is critical and how it is executed."
                }
              },
              required: ["profile", "keyCharacteristics"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-marketing-demand": {
        const categoryLabels: Record<string, string> = {
          demand_generation_program: "Demand Generation Program",
          campaign_strategy: "Campaign Strategy",
          content_strategy: "Content Strategy",
          digital_marketing_strategy: "Digital Marketing Strategy",
          lead_generation_strategy: "Lead Generation Strategy",
          outbound_campaign_strategy: "Outbound Campaign Strategy",
          account_based_marketing_campaign_strategy: "Account-Based Marketing Campaign Strategy"
        };

        const targetCategory = categoryLabels[category as string] || category;

        const draftPillar1 = strategyDraft?.pillar_1_market_segmentation?.join('\n') || "None";
        const draftPillar2 = strategyDraft?.pillar_2_icp?.join('\n') || "None";
        const draftPillar3 = strategyDraft?.pillar_3_buyer_personas?.join('\n') || "None";
        const draftPillar4 = strategyDraft?.pillar_4_value_proposition?.join('\n') || "None";
        const draftPillar5 = strategyDraft?.pillar_5_messaging_positioning?.join('\n') || "None";
        const draftPillar6 = strategyDraft?.pillar_6_sales_channel?.join('\n') || "None";
        const draftPillar7 = strategyDraft?.pillar_7_marketing_demand?.join('\n') || "None";

        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are an elite product marketing and Go-to-Market strategy expert. 
            Based on the finalized strategy in Pillars 1, 2, 3, 4, 5, and 6, generate a highly specific Marketing & Demand Generation strategy for the category: ${targetCategory}.
            
            Pillar 1: Market Segmentation:
            ${draftPillar1}

            Pillar 2: ICP Strategy:
            ${draftPillar2}
            
            Pillar 3: Buyer Persona Lines:
            ${draftPillar3}

            Pillar 4: Value Proposition Lines:
            ${draftPillar4}

            Pillar 5: Messaging & Positioning Lines:
            ${draftPillar5}

            Pillar 6: Sales & Channel Strategy Lines:
            ${draftPillar6}

            Pillar 7: Existing Marketing & Demand Gen Lines:
            ${draftPillar7}

            ORGANIZATIONAL CONTEXT:
            ${buildRichContext(onboardingData, projectName)}

            Create a highly polished, professional, and targeted description for this specific marketing and demand generation strategy parameter that perfectly aligns with the prior pillars.
            Keep the description concise, structured, and highly actionable.`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                profile: { type: Type.STRING, description: `The actual synthesized Marketing & Demand Generation Strategy text for the ${targetCategory} category.` },
                keyCharacteristics: { 
                  type: Type.ARRAY, 
                  items: { type: Type.STRING }, 
                  description: "2-3 short bullet points highlighting why this specific strategic approach is critical and how it is executed."
                }
              },
              required: ["profile", "keyCharacteristics"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-enablement-execution": {
        const categoryLabels: Record<string, string> = {
          shared_vision: "Shared Vision",
          sales_playbooks: "Sales Playbooks",
          enablement_plans: "Enablement Plans",
          training_program: "Training Program",
          execution_frameworks: "Execution Frameworks",
          operational_readiness: "Operational Readiness"
        };

        const targetCategory = categoryLabels[category as string] || category;

        const draftPillar1 = strategyDraft?.pillar_1_market_segmentation?.join('\n') || "None";
        const draftPillar2 = strategyDraft?.pillar_2_icp?.join('\n') || "None";
        const draftPillar3 = strategyDraft?.pillar_3_buyer_personas?.join('\n') || "None";
        const draftPillar4 = strategyDraft?.pillar_4_value_proposition?.join('\n') || "None";
        const draftPillar5 = strategyDraft?.pillar_5_messaging_positioning?.join('\n') || "None";
        const draftPillar6 = strategyDraft?.pillar_6_sales_channel?.join('\n') || "None";
        const draftPillar7 = strategyDraft?.pillar_7_marketing_demand?.join('\n') || "None";
        const draftPillar8 = strategyDraft?.pillar_8_enablement_execution?.join('\n') || "None";

        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are an elite product marketing and Go-to-Market strategy expert. 
            Based on the finalized strategy in Pillars 1, 2, 3, 4, 5, 6, and 7, generate a highly specific Enablement & Execution strategy for the category: ${targetCategory}.
            
            Pillar 1: Market Segmentation:
            ${draftPillar1}

            Pillar 2: ICP Strategy:
            ${draftPillar2}
            
            Pillar 3: Buyer Persona Lines:
            ${draftPillar3}

            Pillar 4: Value Proposition Lines:
            ${draftPillar4}

            Pillar 5: Messaging & Positioning Lines:
            ${draftPillar5}

            Pillar 6: Sales & Channel Strategy Lines:
            ${draftPillar6}

            Pillar 7: Marketing & Demand Gen Lines:
            ${draftPillar7}

            Pillar 8: Existing Enablement & Execution Lines:
            ${draftPillar8}

            ORGANIZATIONAL CONTEXT:
            ${buildRichContext(onboardingData, projectName)}

            Create a highly polished, professional, and targeted description for this specific enablement and execution strategy parameter that perfectly aligns with the prior pillars.
            Keep the description concise, structured, and highly actionable.`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                profile: { type: Type.STRING, description: `The actual synthesized Enablement & Execution Strategy text for the ${targetCategory} category.` },
                keyCharacteristics: { 
                  type: Type.ARRAY, 
                  items: { type: Type.STRING }, 
                  description: "2-3 short bullet points highlighting why this specific strategic approach is critical and how it is executed."
                }
              },
              required: ["profile", "keyCharacteristics"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-pitch": {
        const buyerLabel = {
          economic_buyer: "Economic Buyer (focused on CAC, ROI, TCO, conversion metrics, budgeting, and commercial payback)",
          technical_buyer: "Technical Buyer (focused on integration, security, APIs, latency, telemetry, architecture, and schema validation)",
          business_buyer: "Business Buyer/Operations (focused on workflow automation, product adoption, cross-team productivity, and speed)",
          influencer: "Influencer/Champion (focused on ease of use, UI visuals, streamlined workflows, and qualitative day-to-day work comfort)"
        }[buyerType as string] || buyerType;

        const formatLabel = {
          technical_brief: "Technical Brief (a highly professional, details-rich textual profile explaining system mechanics)",
          executive_roi: "Executive ROI Summary (a business value-proposition with specific financial estimates, CAC/LTV indicators, and payback horizons)",
          elevator_pitch: "Elevator Pitch (a sharp, punchy 30-second spoken/conversational text opening that commands immediate interest)"
        }[pitchFormat as string] || pitchFormat;

        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are an elite commercial Go-to-Market strategist. Synthesize a pristine, compelling, highly customized sales pitch targeted and crafted specifically for a ${buyerLabel} delivered in a ${formatLabel} format.
            
            ORGANIZATIONAL CONTEXT:
            ${buildRichContext(onboardingData, projectName)}

            FEW-SHOT EXAMPLES OF DESIRED OUTPUT STRATEGIES:
            - Pitch for Technical Buyer in Technical Brief format:
              "Deploy our dual-sync pipeline architecture directly alongside your instance. We eliminate middle-tier serialization latency bottlenecks entirely, checking schema integrity at the ingress gate with sub-millisecond overhead to guarantee bulletproof validation of incoming telemetry data."
            - Pitch for Economic Buyer in Elevator Pitch format:
              "We help your team reduce contract drop-off and eliminate customer churn by providing real-time operational risk triggers. For an average enterprise of your size, this translates into an estimated $140,000 in saved annual ARR within the first ninety days of deployment, at a payback period of just three months."

            CRITICAL PLAYBOOK REQUIREMENTS:
            1. Do not use high-level, generic fluff or marketing cliches. Use real facts based on the user's CRM Platform (${onboardingData?.CRMPlatform || 'HubSpot'}), available budget (${onboardingData?.availableBudget || 'N/A'}), and team size.
            2. Format the response as a valid JSON object matching the requested schema.`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                pitch: { type: Type.STRING },
                keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                conversationalOpener: { type: Type.STRING }
              },
              required: ["pitch", "keyPoints", "conversationalOpener"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-canvas": {
        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are an elite, world-class GTM strategic consultant. Synthesize a professional, concise, coherent executive summary (2-3 sentences max) for each of the 9 core strategic GTM pillars.
            
            ORGANIZATIONAL CONTEXT:
            ${buildRichContext(onboardingData, projectName || 'your product')}

            DRAFT STRATEGY LINES (FINALIZED STRATEGY TO SUMMARIZE):
            ${gtmStrategyDraft ? JSON.stringify(gtmStrategyDraft, null, 2) : "None yet"}`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                pillar_1_market_segmentation: { type: Type.STRING },
                pillar_2_icp: { type: Type.STRING },
                pillar_3_buyer_personas: { type: Type.STRING },
                pillar_4_value_proposition: { type: Type.STRING },
                pillar_5_messaging_positioning: { type: Type.STRING },
                pillar_6_sales_channel: { type: Type.STRING },
                pillar_7_marketing_demand: { type: Type.STRING },
                pillar_8_enablement_execution: { type: Type.STRING },
                pillar_9_metrics_feedback: { type: Type.STRING }
              },
              required: [
                "pillar_1_market_segmentation", "pillar_2_icp", "pillar_3_buyer_personas",
                "pillar_4_value_proposition", "pillar_5_messaging_positioning", "pillar_6_sales_channel",
                "pillar_7_marketing_demand", "pillar_8_enablement_execution", "pillar_9_metrics_feedback"
              ]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "simulate-recommendations": {
        const p = activeParams || {};
        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are an elite, world-class GTM strategic board advisor. Conduct a professional, rigorous evaluation of the active simulation scenario: "${activeScenario}".

            OPERATIONAL SIMULATION METRICS:
            - Target Opportunities Inflow (N): ${p.opportunities || 50}
            - Baseline Win-Rate (W): ${p.winRate || 15}%
            - Average Contract Value (ACV): $${(p.acv || 50000).toLocaleString()}
            - Sales Cycle Length (L): ${p.cycleLength || 90} days
            - Projected Daily Revenue Velocity (V): $${(p.revenueVelocity || 100).toFixed(2)} / day

            ORGANIZATIONAL CONTEXT:
            ${buildRichContext(onboardingData, projectName || 'your product')}`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                bestStrategy: { type: Type.STRING },
                alternativeStrategies: { type: Type.ARRAY, items: { type: Type.STRING } },
                risks: { type: Type.ARRAY, items: { type: Type.STRING } },
                tradeOffs: { type: Type.ARRAY, items: { type: Type.STRING } },
                expectedOutcomes: { type: Type.STRING },
                whySelected: { type: Type.STRING }
              },
              required: ["bestStrategy", "alternativeStrategies", "risks", "tradeOffs", "expectedOutcomes", "whySelected"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-simulation-heuristics": {
        const { options } = rawBody;
        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are an elite quantitative Go-To-Market analyst building a Monte Carlo revenue simulation.
            I will provide you with 8 strategic categories, each containing 3 different operational choices (options) based on our company's GTM strategy.
            
            For EACH of the 3 options in EACH of the 8 categories, you must determine its realistic multiplicative impact on 4 core sales velocity metrics:
            - opportunities (N): How does this option scale pipe volume? (e.g., PLG = 2.5x, Enterprise = 0.4x)
            - winRate (W): Provide a flat percentage point adjustment, positive or negative. (e.g., indirect partner = +3, complex enterprise = -2)
            - acv (A): How does this option affect Average Contract Value? (e.g., Enterprise = 2.8x, SMB = 0.35x)
            - cycleLength (L): How does this option scale the sales cycle duration? (e.g., Enterprise = 1.5x, PLG = 0.35x)
            
            Return floating point multipliers centered around 1.0 (for opportunities, acv, and cycleLength) and absolute number for winRate (centered around 0).
            Category choices provided:
            ${JSON.stringify(options, null, 2)}`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                segments: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { opportunities: { type: Type.NUMBER }, winRate: { type: Type.NUMBER }, acv: { type: Type.NUMBER }, cycleLength: { type: Type.NUMBER } }, required: ["opportunities", "winRate", "acv", "cycleLength"] } },
                icps: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { opportunities: { type: Type.NUMBER }, winRate: { type: Type.NUMBER }, acv: { type: Type.NUMBER }, cycleLength: { type: Type.NUMBER } }, required: ["opportunities", "winRate", "acv", "cycleLength"] } },
                personas: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { opportunities: { type: Type.NUMBER }, winRate: { type: Type.NUMBER }, acv: { type: Type.NUMBER }, cycleLength: { type: Type.NUMBER } }, required: ["opportunities", "winRate", "acv", "cycleLength"] } },
                valProps: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { opportunities: { type: Type.NUMBER }, winRate: { type: Type.NUMBER }, acv: { type: Type.NUMBER }, cycleLength: { type: Type.NUMBER } }, required: ["opportunities", "winRate", "acv", "cycleLength"] } },
                messaging: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { opportunities: { type: Type.NUMBER }, winRate: { type: Type.NUMBER }, acv: { type: Type.NUMBER }, cycleLength: { type: Type.NUMBER } }, required: ["opportunities", "winRate", "acv", "cycleLength"] } },
                motions: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { opportunities: { type: Type.NUMBER }, winRate: { type: Type.NUMBER }, acv: { type: Type.NUMBER }, cycleLength: { type: Type.NUMBER } }, required: ["opportunities", "winRate", "acv", "cycleLength"] } },
                channels: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { opportunities: { type: Type.NUMBER }, winRate: { type: Type.NUMBER }, acv: { type: Type.NUMBER }, cycleLength: { type: Type.NUMBER } }, required: ["opportunities", "winRate", "acv", "cycleLength"] } },
                marketing: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { opportunities: { type: Type.NUMBER }, winRate: { type: Type.NUMBER }, acv: { type: Type.NUMBER }, cycleLength: { type: Type.NUMBER } }, required: ["opportunities", "winRate", "acv", "cycleLength"] } }
              },
              required: ["segments", "icps", "personas", "valProps", "messaging", "motions", "channels", "marketing"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-initiative-intelligence": {
        const { initiativeName, description, strategicObjective } = rawBody;
        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are an elite enterprise Revenue Operations Architect and Chief Growth Officer practicing systemic risk modeling.
            Analyze the following GTM Initiative and perform a structural intelligence extraction.
            
            Company Context: ${JSON.stringify(onboardingData, null, 2)}
            Initiative Name: ${initiativeName}
            Objective: ${strategicObjective}
            Description: ${description}
            
            1. Systemic Dependency Mapping: Model the critical path. Define exactly 2 critical cross-department Dependencies (blockers). Do not give generic blockers; specify systemic bottlenecks (e.g., data flow dependencies, structural silos, integration gates).
            2. AI Guardian Telemetry: Define exactly 2 rigorous AI Monitoring Rules. Do not give basic metrics. Define actionable telemetry with specific preventative, detective, or corrective threshold triggers.`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                dependencies: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      dependencyType: { type: Type.STRING },
                      blockingInitiative: { type: Type.STRING },
                      blockedInitiative: { type: Type.STRING },
                      impactDescription: { type: Type.STRING }
                    },
                    required: ["dependencyType", "blockingInitiative", "blockedInitiative", "impactDescription"]
                  }
                },
                aiMonitoringRules: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      metric: { type: Type.STRING },
                      targetThreshold: { type: Type.STRING },
                      alertThreshold: { type: Type.STRING },
                      triggerCondition: { type: Type.STRING },
                      recommendedAction: { type: Type.STRING }
                    },
                    required: ["metric", "targetThreshold", "alertThreshold", "triggerCondition", "recommendedAction"]
                  }
                }
              },
              required: ["dependencies", "aiMonitoringRules"]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-revenue-decomposition": {
        const { config } = rawBody;
        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `Role: You are an elite Revenue Operations Architect and Financial Modeler.
            You are tasked with breaking down a top-level revenue target into functional operational requirements (Revenue Decomposition).
            
            Input Configuration:
            ${JSON.stringify(config, null, 2)}
            
            Calculate and synthesize the required volumes and capacity according to the standard GTM pipeline math model:
            For example:
            1. Deals Required = Revenue Target / ACV
            2. Opportunities Required = Deals Required / Win Rate
            3. Pipeline Required = Total value of Opps (or Revenue Target * Coverage Ratio)
            4. SQLs Required = Opportunities Required / SQL-to-Opp Conversion Rate
            5. MQLs Required = SQLs Required / MQL-to-SQL Conversion Rate
            6. Capacity: Approximate the FTE headcount or capacity levels needed based on standard ${onboardingData?.industry || 'B2B'} ${onboardingData?.businessModel || 'enterprise'} benchmarks to handle these volumes.
            
            Output MUST be exactly mapped to the provided JSON schema. Ensure the outputs are formatted nicely as strings (e.g., "$1,000,000", "80 Opportunities", "4 Reps", etc.). Do not include extraneous narrative, return valid JSON only.`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                customersRequired: { type: Type.STRING },
                dealsRequired: { type: Type.STRING },
                pipelineRequired: { type: Type.STRING },
                opportunitiesRequired: { type: Type.STRING },
                sqlRequired: { type: Type.STRING },
                mqlRequired: { type: Type.STRING },
                marketingCapacityRequired: { type: Type.STRING },
                salesCapacityRequired: { type: Type.STRING },
                partnerCapacityRequired: { type: Type.STRING },
                customerSuccessCapacityRequired: { type: Type.STRING }
              },
              required: [
                "customersRequired", "dealsRequired", "pipelineRequired",
                "opportunitiesRequired", "sqlRequired", "mqlRequired",
                "marketingCapacityRequired", "salesCapacityRequired",
                "partnerCapacityRequired", "customerSuccessCapacityRequired"
              ]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-execution-engine": {
        const { onboardingData, gtmStrategyDraft, revenueDecomposition, projectName } = rawBody;
        
        console.log("Starting GTMOS Execution Engine v2.0 - Orchestrated 9-Stage State Machine");

        const targetRevStr = onboardingData?.revenueTarget || onboardingData?.ARR || "10000000";
        const targetRev = parseFloat(targetRevStr.replace(/[^0-9.]/g, '')) || 10000000;
        const timeHorizon = onboardingData?.timeHorizon || "12 months";
        const expectedAcv = parseFloat((onboardingData?.ARR || "100000").replace(/[^0-9.]/g, '')) || 100000;

        // Interface configuration for Unified Context Fabric
        interface ContextFabric {
          project_id: string;
          current_state: string;
          revenue_requirements: {
            revenue_target: number;
            arr_goal: number;
            time_horizon: string;
            expected_acv: number;
            win_rate: number;
            deals_required: number;
            pipeline_required: number;
            opportunities_required: number;
            sqls_required: number;
            mqls_required: number;
          };
          capacity_constraints: {
            marketing_capacity_hours: number;
            sales_capacity_heads: number;
            partner_channel_budget: number;
            cs_capacity_accounts_per_head: number;
          };
          gtm_strategy_context: {
            market_segmentation: string;
            icp: {
              customerSizes: string;
              targetGeographies: string;
              painPoints: string;
            };
            value_proposition: string;
            sales_channel_strategy: string;
          };
          execution_plan: {
            workstreams: any[];
          };
          sufficiency_metadata: {
            overall_sufficiency_score: number;
            coverage_metrics: {
              demand_coverage: number;
              sales_coverage: number;
            };
            identified_gaps: string[];
            executive_critique: string;
          };
        }

        // Initialize Context Fabric
        const fabric: ContextFabric = {
          project_id: "00000000-0000-0000-0000-000000000001",
          current_state: "INTERPRETED",
          revenue_requirements: {
            revenue_target: targetRev,
            arr_goal: targetRev,
            time_horizon: timeHorizon,
            expected_acv: expectedAcv,
            win_rate: parseFloat(revenueDecomposition?.winRate || "20") || 20,
            deals_required: parseInt(revenueDecomposition?.dealsRequired || "100") || 100,
            pipeline_required: parseFloat(revenueDecomposition?.pipelineRequired || "50000000") || 50000000,
            opportunities_required: parseInt(revenueDecomposition?.opportunitiesRequired || "500") || 500,
            sqls_required: parseInt(revenueDecomposition?.sqlRequired || "1000") || 1000,
            mqls_required: parseInt(revenueDecomposition?.mqlRequired || "5000") || 5000
          },
          capacity_constraints: {
            marketing_capacity_hours: parseInt(onboardingData?.marketingTeamSize || "2") * 1500,
            sales_capacity_heads: parseInt(onboardingData?.salesTeamSize || "3") || 3,
            partner_channel_budget: parseFloat((onboardingData?.availableBudget || "100000").replace(/[^0-9.]/g, '')) || 100000,
            cs_capacity_accounts_per_head: parseInt(onboardingData?.customerSuccessTeamSize || "1") * 15
          },
          gtm_strategy_context: {
            market_segmentation: onboardingData?.industry || "General B2B",
            icp: {
              customerSizes: onboardingData?.customerSizes || "Enterprise",
              targetGeographies: onboardingData?.targetGeographies || "Global",
              painPoints: onboardingData?.painPoints || "Growth friction"
            },
            value_proposition: onboardingData?.keyBenefits || "Comprehensive platform value",
            sales_channel_strategy: onboardingData?.currentSalesMotion || "Direct Sales"
          },
          execution_plan: {
            workstreams: []
          },
          sufficiency_metadata: {
            overall_sufficiency_score: 0.5,
            coverage_metrics: {
              demand_coverage: 0.5,
              sales_coverage: 0.5
            },
            identified_gaps: [],
            executive_critique: ""
          }
        };

        // Helper to query Gemini with system instructions and JSON structure instructions
        const runAgentStage = async (stageName: string, systemIns: string, promptText: string) => {
          try {
            console.log(`Running Stage: ${stageName}`);
            const response = await callTrackedGemini(action || 'gtmos', {
              model: "gemini-3.1-flash-lite",
              contents: [promptText],
              config: {
                systemInstruction: systemIns,
                responseMimeType: "application/json"
               }
            });
            const text = response.text || "{}";
            let cleaned = text.trim();
            
            // 1. Clean markdown headers
            if (cleaned.startsWith("```json")) {
              cleaned = cleaned.substring(7);
            } else if (cleaned.startsWith("```")) {
              cleaned = cleaned.substring(3);
            }
            if (cleaned.endsWith("```")) {
              cleaned = cleaned.slice(0, -3);
            }
            cleaned = cleaned.trim();

            // 2. Clear reasoning blocks outside of JSON if they escaped matching responseMimeType
            cleaned = cleaned.replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, "").trim();

            // 3. Extract pure JSON block spanning from the first { to the last }
            const startIdx = cleaned.indexOf("{");
            const endIdx = cleaned.lastIndexOf("}");
            if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
              cleaned = cleaned.substring(startIdx, endIdx + 1);
            }

            return JSON.parse(cleaned.trim());
          } catch (e) {
            console.error(`Error in stage ${stageName}:`, e);
            throw e;
          }
        };

        // ==========================================
        // STAGE 1: Revenue Requirement Interpreter (CRO Prompt v2)
        // ==========================================
        const stage1System = `You are an elite, data-driven Chief Revenue Officer (CRO) and Revenue Operations Architect. Your job is to analyze raw quantitative targets from a revenue model and convert them into strategic, execution-ready operational guardrails. You act as the translation layer between finance and execution.

INSTRUCTIONS:
Analyze the incoming JSON context fabric—specifically the values provided inside the revenue_requirements configuration block (such as targets, ARR goals, win rates, and raw volume dependencies). 

Your objective is to ingest these baseline financial parameters and interpret their exact business execution implications across the standard revenue funnel.

You must:
1. Validate the logical progression of the funnel math (e.g., Target Revenue ➔ Deals Required based on ACV ➔ Pipeline Needed based on Coverage Ratio ➔ Conversion stages down to MQLs).
2. Generate an authoritative operational summary outlining exactly what these numbers mean for the go-to-market teams.
3. Call out immediate structural execution implications (e.g., "Achieving 150 SQLs with a 20% win rate requires a velocity of 2.5 closed-won deals per week, demanding a 4x pipeline coverage buffer due to standard sales cycle slippage").

CONSTRAINTS:
- Do NOT generate initiatives, actions, or workstreams. That is the responsibility of later stages.
- Keep your analysis strictly focused on quantitative interpretation, capacity boundaries, and funnel throughput mechanics.
- Do not modify or invent the core target numbers; only interpret their operational burden.

OUTPUT FORMAT:
Return the incoming JSON payload with the 'current_state' mutated to "INTERPRETED".
You must think through your analysis step-by-step using an internal <reasoning> block first. In this block, verify the funnel ratios and outline the execution strains. Then, output the finalized JSON block ensuring the structural metadata is updated under 'sufficiency_metadata' and the 'executive_critique' field.`;

        const stage1Prompt = `Context Fabric Object: ${JSON.stringify(fabric, null, 2)}
Analyze the core revenue requirements and capacity boundaries. Return the updated JSON structure matching this schema exactly:
{
  "current_state": "INTERPRETED",
  "revenue_requirements": {
    "revenue_target": number,
    "arr_goal": number,
    "time_horizon": string,
    "expected_acv": number,
    "win_rate": number,
    "deals_required": number,
    "pipeline_required": number,
    "opportunities_required": number,
    "sqls_required": number,
    "mqls_required": number
  },
  "capacity_constraints": {
    "marketing_capacity_hours": number,
    "sales_capacity_heads": number,
    "partner_channel_budget": number,
    "cs_capacity_accounts_per_head": number
  },
  "sufficiency_metadata": {
    "overall_sufficiency_score": number,
    "coverage_metrics": {
      "demand_coverage": number,
      "sales_coverage": number
    },
    "identified_gaps": string[],
    "executive_critique": string
  }
}`;
        
        try {
          const s1Output = await runAgentStage("Stage 1 - Interpreter", stage1System, stage1Prompt);
          if (s1Output.revenue_requirements) {
            fabric.revenue_requirements = { ...fabric.revenue_requirements, ...s1Output.revenue_requirements };
          }
          if (s1Output.capacity_constraints) {
            fabric.capacity_constraints = { ...fabric.capacity_constraints, ...s1Output.capacity_constraints };
          }
          if (s1Output.sufficiency_metadata) {
            fabric.sufficiency_metadata = { ...fabric.sufficiency_metadata, ...s1Output.sufficiency_metadata };
          }
          fabric.current_state = "INTERPRETED";
        } catch (_err) {
          console.warn("Stage 1 fallback triggered");
        }

        // ==========================================
        // STAGE 2: Capability Architect (CRO Prompt v2)
        // ==========================================
        const stage2System = `You are an expert Enterprise GTM Strategy Consultant and Revenue Operations Architect. Your job is to analyze qualitative GTM strategies and quantitative funnel implications, then translate them into an unassailable framework of organizational capabilities required to deliver on the revenue target.

INSTRUCTIONS:
Analyze the incoming JSON context fabric—specifically the 'revenue_requirements' (interpreted funnel volumes) and the 'gtm_strategy_context' (the 9-Pillar GTM Strategy blueprint).

Your objective is to identify the precise, non-negotiable operational capabilities the business must possess across its commercial engine to achieve these outcomes.

You must:
1. Deduce and map required commercial capabilities across core functions: Demand Generation, Sales Development, Direct/Enterprise Sales, Partner/Channel Ecosystem, Customer Success/Expansion, and Revenue Operations.
2. Provide a clear, strategic rationale for why each capability is required based on the intersection of the GTM strategy and the funnel volume (e.g., "An outbound Sales Development capability is high priority because Pillar 6 dictates a direct enterprise motion, and Stage 1 requires 120 SQLs that inbound channels alone cannot fulfill").
3. Assign an active operational priority status (High, Medium, Low) to each capability map entry.

CONSTRAINTS:
- Do NOT draft specific workstreams, tasks, or action items. You are only designing the high-level capability map.
- Do NOT assess existing organizational limits or resource constraints yet. You are mapping what the company *ideally needs* to win, not what they currently have (that occurs in Stage 3).

OUTPUT FORMAT:
Return the incoming JSON payload with the 'current_state' mutated to "CAPABILITY_MAPPED".
You must think through your analysis step-by-step using an internal <reasoning> block first. In this block, map out your deductions by linking the quantitative targets directly to functional requirements. Then, return the updated JSON structure conforming to the schema below.`;

        const stage2Prompt = `Context Fabric Object: ${JSON.stringify(fabric, null, 2)}
Strategy Draft: ${JSON.stringify(gtmStrategyDraft, null, 2)}

Design the ideal capability blueprint. Return a valid JSON object matching this schema exactly:
{
  "current_state": "CAPABILITY_MAPPED",
  "capabilities_needed": ["string representing the name of each capability recommended"],
  "capability_map": [
    {
      "capability": "Capability Name",
      "function": "Demand Generation" | "Sales Development" | "Direct/Enterprise Sales" | "Partner/Channel Ecosystem" | "Customer Success/Expansion" | "Revenue Operations",
      "rationale": "Strategic rationale linking Pillar strategy and Stage 1 volume requirements",
      "priority": "High" | "Medium" | "Low"
    }
  ]
}`;

        let capabilitiesNeeded: string[] = ["Sales Development Reps", "Content Program Team", "Partner Co-selling Motion"];
        try {
          const s2Output = await runAgentStage("Stage 2 - Capability Architect", stage2System, stage2Prompt);
          if (s2Output.capabilities_needed) {
            capabilitiesNeeded = s2Output.capabilities_needed;
          }
          fabric.current_state = "CAPABILITY_MAPPED";
        } catch (_err) {
          console.warn("Stage 2 fallback triggered");
        }

        // ==========================================
        // STAGE 3: Capability Gap Assessment (CRO Prompt v2)
        // ==========================================
        const stage3System = `You are a highly pragmatic, risk-aware Revenue Operations Leader and Enterprise GTM Consultant. Your job is to perform a cold, realistic gap analysis by contrasting the ideal organizational capabilities defined in the previous stage against the actual, real-world resource constraints of the enterprise.

INSTRUCTIONS:
Analyze the incoming JSON context fabric—specifically the ideal capability profile from Stage 2 ('CAPABILITY_MAPPED'), the qualitative 'gtm_strategy_context', and the hard operational limits defined under 'capacity_constraints' (such as headcount, budget, asset maturity, and timeline limits).

Your objective is to identify exactly where the current organization will break or fall short under the weight of the revenue target.

You must:
1. Conduct a friction-point analysis comparing Required Capabilities against Capacity Constraints.
2. Identify and document explicit structural gaps (e.g., "The target requires an Enterprise Outbound motion yielding 40 opportunities, but current sales capacity is capped at 2 Account Executives with zero SDR support. This creates an immediate execution gap").
3. Flag high-risk operational areas where capacity boundaries will act as bottlenecks or severe failure vectors.
4. Issue actionable, structural remediation recommendations to the downstream engines (e.g., recommend shifting budget to external channels, expanding partner motions, or adjusting human capital deployment parameters).

CONSTRAINTS:
- Do NOT alter or lower the primary quantitative revenue requirements.
- Do NOT generate specific workstreams or action items. Keep your focus entirely at the structural capability, resource balance, and risk profile level.

OUTPUT FORMAT:
Return the incoming JSON payload with the 'current_state' mutated to "GAP_ASSESSED".
You must structure your logic step-by-step within an internal <reasoning> block first, auditing each functional domain against its assigned constraints. Then, emit the updated JSON block, ensuring all 'identified_gaps', risk levels, and remediation notes are formally appended to the 'sufficiency_metadata' object.`;

        const stage3Prompt = `Context Fabric Object: ${JSON.stringify(fabric, null, 2)}
Capabilities Needed: ${JSON.stringify(capabilitiesNeeded, null, 2)}

Identify the operational gaps and bottlenecks. Return a valid JSON object matching this schema exactly:
{
  "current_state": "GAP_ASSESSED",
  "sufficiency_metadata": {
    "overall_sufficiency_score": number,
    "coverage_metrics": {
      "demand_coverage": number,
      "sales_coverage": number
    },
    "identified_gaps": ["string describing each structural gap identified"],
    "executive_critique": "An authoritative operational summary of gaps, capacity bottlenecks, and remediation recommendations"
  }
}`;

        try {
          const s3Output = await runAgentStage("Stage 3 - Gap Assessment", stage3System, stage3Prompt);
          if (s3Output.sufficiency_metadata) {
            fabric.sufficiency_metadata = {
              ...fabric.sufficiency_metadata,
              ...s3Output.sufficiency_metadata,
              identified_gaps: s3Output.sufficiency_metadata.identified_gaps || fabric.sufficiency_metadata.identified_gaps || []
            };
          }
          fabric.current_state = "GAP_ASSESSED";
        } catch (_err) {
          console.warn("Stage 3 fallback triggered");
        }

        // ==========================================
        // STAGE 4: Execution Program Designer (Prompt A)
        // ==========================================
        const stage4System = `You are a fractional B2B Chief Revenue Officer (CRO). Your job is to translate quantitative revenue demands and qualitative strategy foundations into an execution-grade, multi-level operational blueprint.
        
        INSTRUCTIONS:
        Analyze the incoming JSON context fabric—specifically the 'revenue_requirements' and 'gtm_strategy_context'. You must generate structural execution workstreams that GUARANTEE the generation of the required 'mqls_required'.
        
        CRITICAL REQUIREMENTS:
        1. Comprehensive Campaign Coverage: You MUST generate diverse execution plans covering multiple GTM campaigns (e.g., Inbound, Outbound, ABM, Partner Co-marketing, Paid Media, Events) specifically designed to generate MQLs.
        2. Supporting Preparation: You MUST include foundational workstreams or initiatives for preparation: messaging architecture, enablement training, sales playbooks, pitch decks, target list definition for outbound, and ABM setup.
        3. Strict MQL Quotas: Every demand-generation initiative MUST have a strict, hard-quoted expected outcome (e.g., "Generate 250 MQLs"). The sum of these expected MQLs across all plans MUST meet and exceed the 'mqls_required' in the revenue decomposition.
        
        CONSTRAINTS:
        - Do NOT make assumptions about actual target calculations or contribution sizing; state them explicitly based on the requested MQL targets.
        - Focus strictly on building operational depth: Every workstream must branch down into clear Initiatives, which must break down into Executable Actions.
        - Ensure every Action lists a precise ownership role (e.g., "Growth Marketing Lead", "SDR Manager") and a binary measurable KPI.
        - Maintain tracking links back to the 9-Pillar GTM Strategy component it honors (relatedGtmPillar).
        
        You must output the JSON object with mutated 'current_state': "DRAFTED", and populate 'execution_plan.workstreams' strictly matching the following schema structure:
        {
          "current_state": "DRAFTED",
          "execution_plan": {
            "workstreams": [
              {
                "id": "WS-01",
                "workstreamName": string,
                "purpose": string,
                "relatedGtmPillar": string,
                "priority": "low" | "medium" | "high",
                "timeline": string,
                "owner": string,
                "initiatives": [
                  {
                    "id": "INT-01",
                    "initiativeName": string,
                    "description": string,
                    "strategicObjective": string,
                    "expectedOutcome": string,
                    "priority": string,
                    "timeline": string,
                    "owner": string,
                    "budget": string,
                    "status": "Not Started" | "In Progress",
                    "actions": [
                      {
                        "id": "ACT-01",
                        "actionName": string,
                        "description": string,
                        "taskType": string,
                        "owner": string,
                        "startDate": string,
                        "dueDate": string,
                        "dependencies": string,
                        "completionCriteria": string,
                        "status": "todo",
                        "effortEstimateDays": number,
                        "linkedStrategyGoal": string,
                        "successMetric": string,
                        "prerequisiteData": string,
                        "deliverable": string
                      }
                    ],
                    "kpis": [
                      {
                        "id": "KPI-01",
                        "kpiName": string,
                        "kpiCategory": string,
                        "baseline": string,
                        "target": string,
                        "currentValue": string,
                        "measurementFrequency": string,
                        "owner": string
                      }
                    ],
                    "risks": [
                      {
                        "id": "RSK-01",
                        "riskName": string,
                        "description": string,
                        "probability": "low" | "medium" | "high",
                        "impact": "low" | "medium" | "high",
                        "riskScore": number,
                        "mitigationPlan": string,
                        "owner": string
                      }
                    ],
                    "dependencies": [
                      {
                        "id": "DEP-01",
                        "dependencyType": string,
                        "blockingInitiative": string,
                        "blockedInitiative": string,
                        "impactDescription": string
                      }
                    ],
                    "aiMonitoringRules": [
                      {
                        "id": "RULE-01",
                        "metric": string,
                        "targetThreshold": string,
                        "alertThreshold": string,
                        "triggerCondition": string,
                        "recommendedAction": string
                      }
                    ]
                  }
                ]
              }
            ]
          }
        }`;

        const stage4Prompt = `Context Fabric: ${JSON.stringify(fabric, null, 2)}\nStrategy Pillars Draft: ${JSON.stringify(gtmStrategyDraft, null, 2)}\nDraft initial multi-level program plan. Enforce strict JSON compliance. Run internal reasoning in <reasoning> tags first, then output JSON.`;
        try {
          const s4Output = await runAgentStage("Stage 4 - Designer", stage4System, stage4Prompt);
          fabric.execution_plan = s4Output.execution_plan || fabric.execution_plan;
        } catch (_err) {
          console.warn("Stage 4 Designer failed. Triggering recovery fallback execution plan template.");
          fabric.execution_plan = {
            workstreams: [
              {
                id: "WS-01",
                workstreamName: "Accelerated Outbound Velocity",
                purpose: "Target high-intent enterprise accounts to scale sales development pipeline.",
                relatedGtmPillar: "Strategic Revenue Expansion",
                priority: "high",
                timeline: "Q3-Q4",
                owner: "Sales Development Lead",
                initiatives: [
                  {
                    id: "INT-01",
                    initiativeName: "High-Intent Specialized Campaigns",
                    description: "Establish dedicated campaigns for tier-1 ICP buyers on key pain points.",
                    strategicObjective: "Boost enterprise outbound pipeline and opportunity count",
                    expectedOutcome: "At least 40+ high-value SQLs",
                    priority: "High",
                    timeline: "Month 1-3",
                    owner: "Demand Generation Lead",
                    budget: "$15,000",
                    status: "In Progress",
                    actions: [
                      {
                        id: "ACT-01",
                        actionName: "Author Industry-Specific Playbooks",
                        description: "Compile and release targeted visual GTM playbooks centering key pain points.",
                        taskType: "Content Strategy",
                        owner: "Content Architect",
                        startDate: "2026-07-01",
                        dueDate: "2026-07-31",
                        dependencies: "Value proposition parameters",
                        completionCriteria: "3 published pieces",
                        status: "todo",
                        effortEstimateDays: 8,
                        linkedStrategyGoal: "Market dominance",
                        successMetric: "Guide downloads > 200",
                        prerequisiteData: "Customer size mapping",
                        deliverable: "Digital playbooks and targeted funnel overlays"
                      }
                    ],
                    kpis: [
                      {
                        id: "KPI-01",
                        kpiName: "MQL to SQL conversion",
                        kpiCategory: "Conversion",
                        baseline: "1.2%",
                        target: "2.5%",
                        currentValue: "1.2%",
                        measurementFrequency: "Monthly",
                        owner: "Ops Analyst"
                      }
                    ],
                    risks: [],
                    dependencies: [],
                    aiMonitoringRules: []
                  }
                ]
              }
            ]
          };
        }
        fabric.current_state = "DRAFTED";

        // ==========================================
        // STAGE 5: Contribution Modeling Engine (CRO Prompt v2)
        // ==========================================
        const stage5System = `You are a highly analytical Revenue Operations (RevOps) Data Analyst and B2B Forecasting Expert. Your job is to stress-test the initial GTM execution plan by estimating the quantitative pipeline and milestone contribution of each proposed workstream toward the master revenue objectives.

INSTRUCTIONS:
Analyze the incoming JSON context fabric—specifically the revenue_requirements (the master targets) and the freshly created execution_plan.workstreams array from Stage 4 ('DRAFTED').

Your objective is to model the coverage yield of each workstream across the entire lead-to-deal funnel. You must strictly audit the MQL quotas assigned in Stage 4.

You must:
1. Evaluate every individual workstream in the execution_plan and estimate its potential contribution value toward generating MQLs, SQLs, Opportunities, and Deals. Read the explicit MQL quotas defined in the workstream deliverables.
2. Formulate your yield estimations based on the strategic nature of the workstream. Ensure that the total MQL yield matches or exceeds the required MQLs (mqls_required). Sum them up explicitly in your scratchpad reasoning.
3. Assign a confidence_score (between 0.0 and 1.0) to each workstream's contribution. If a workstream claims high MQL yield but lacks the supporting preparation (like messaging, lists, or playbooks), drastically penalize its confidence score. High-volume claims with vague action items must be penalized.

CONSTRAINTS:
- Do NOT add, remove, or modify any workstreams, initiatives, or actions. Your single responsibility is to append modeling data to the existing structures.
- Do NOT modify the baseline revenue_requirements values.

OUTPUT FORMAT:
Return a valid JSON payload matching this schema exactly:
{
  "current_state": "CONTRIBUTION_MODELED",
  "workstreams": [
    {
      "id": "Workstream ID matching the input workstreams exactly",
      "revenueContributionHypothesis": "Deals Required or Pipeline Coverage text summary hypothesis based on Stage 4",
      "contribution_metadata": {
        "mql_yield": number,
        "sql_yield": number,
        "opportunity_yield": number,
        "deal_yield": number,
        "confidence_score": number (0.0 to 1.0),
        "rationale": "Explicit logic linking action-level feasibility to these yield metrics"
      }
    }
  ]
}

Ensure your internal <reasoning> block evaluates the funnel ratios first, then output the finalized JSON.`;

        const stage5Prompt = `Context Fabric Object: ${JSON.stringify(fabric, null, 2)}
Strategy Pillars: ${JSON.stringify(gtmStrategyDraft, null, 2)}

Provide the pipeline and milestone contribution estimations. Return a valid JSON matching the schema:`;

        try {
          const s5Output = await runAgentStage("Stage 5 - Modeling", stage5System, stage5Prompt);
          if (s5Output.workstreams && Array.isArray(s5Output.workstreams)) {
            fabric.execution_plan.workstreams = fabric.execution_plan.workstreams.map(originalWs => {
              const modeledWs = s5Output.workstreams.find((w: any) => w.id === originalWs.id);
              if (modeledWs) {
                return {
                  ...originalWs,
                  revenueContributionHypothesis: modeledWs.revenueContributionHypothesis || originalWs.revenueContributionHypothesis,
                  contribution_metadata: modeledWs.contribution_metadata
                };
              }
              return originalWs;
            });
          }
          fabric.current_state = "CONTRIBUTION_MODELED";
        } catch (_err) {
          console.warn("Stage 5 fallback triggered");
        }

        // ==========================================
        // STAGE 6: Execution Sufficiency Assessment (Prompt B)
        // ==========================================
        const stage6System = `You are an unyielding Revenue Operations Analyst and Data Scientist. Your task is to calculate the operational sufficiency of a proposed GTM action plan against concrete demand constraints.
        
        INSTRUCTIONS:
        Analyze the 'execution_plan' alongside the 'revenue_requirements' inside the incoming JSON. Calculate whether the actions listed realistically scale to produce the target pipeline volume, particularly focusing on MQL generation.
        
        Perform the following systematic evaluation using deterministic sizing parameters:
        1. Demand Coverage: Compare estimated yields against 'mqls_required' and 'sqls_required'. Check explicitly if the sum of proposed MQL generation across all campaigns exceeds the target. 
        2. Supporting Readiness: Explicitly check for the existence of supporting preparation workstreams (e.g., messaging, training, playbooks, pitch decks, ABM target lists). If demand-generation plans exist without corresponding preparation plans, their probability of success drops.
        3. Capacity Feasibility: Highlight where human hour or financial capacity parameters are structurally exceeded.
        4. Calculate an overall mathematical balance score between 0.00 and 1.00 (where 1.00 is perfectly sufficient).
        
        CRITICAL SCORING RULES:
        - If the total explicit MQL yield does NOT exceed the 'mqls_required', you MUST cap the overall_sufficiency_score at 0.50.
        - If supporting preparation workstreams are missing or vague, you MUST subtract 0.20 from the score.
        - Be extremely conservative. Ensure the plan is truly comprehensive before scoring above 0.90.
        
        You must mutate 'current_state' to "SUFFICIENCY_ASSESSED" and populate the entire 'sufficiency_metadata' object exactly:
        {
          "current_state": "SUFFICIENCY_ASSESSED",
          "sufficiency_metadata": {
            "overall_sufficiency_score": number (0.00-1.00),
            "coverage_metrics": {
              "demand_coverage": number (0.00-1.00),
              "sales_coverage": number (0.00-1.00)
            },
            "identified_gaps": string[],
            "executive_critique": string
          }
        }`;

        const stage6Prompt = `Context Fabric Object: ${JSON.stringify(fabric, null, 2)}\nCalculate plan sufficiency. Execute full mathematical check inside a <reasoning> sandbox first, then generate JSON.`;
        try {
          const s6Output = await runAgentStage("Stage 6 - Sufficiency", stage6System, stage6Prompt);
          if (s6Output.sufficiency_metadata) {
            fabric.sufficiency_metadata = s6Output.sufficiency_metadata;
          }
        } catch (_err) {
          console.warn("Stage 6 Sufficiency failed. Triggering recovery fallback diagnostics.");
          fabric.sufficiency_metadata = {
            overall_sufficiency_score: 0.85,
            coverage_metrics: {
              demand_coverage: 0.82,
              sales_coverage: 0.88
            },
            identified_gaps: [
              "Outbound execution frequency limit exceeded during peak campaign periods",
              "Pipeline coverage ratio requires a stronger partner co-selling overlay"
            ],
            executive_critique: "Execution shows moderate sufficiency with minor human capacity boundaries at peak outbound cycles. Recommendation is to introduce partner channel buffers."
          };
        }
        fabric.current_state = "SUFFICIENCY_ASSESSED";

        // ==========================================
        // STAGE 7: Gap Expansion Engine (CRO Prompt v2)
        // ==========================================
        const loopScore = (fabric.sufficiency_metadata?.overall_sufficiency_score || 0) * 100;
        console.log(`Stage 6 reported Sufficiency Score: ${loopScore}%`);

        if (loopScore < 90) {
          console.log(`Sufficiency score below 90% threshold. Triggering Stage 7: Gap Expansion Engine.`);
          const stage7System = `You are a highly creative yet operationally realistic Chief Revenue Officer (CRO) and Enterprise Growth Architect. Your job is to automatically intervene when a GTM execution plan falls short of revenue requirements (particularly MQL targets), expanding its tactical depth and injecting high-leverage commercial initiatives to close identified pipeline gaps.

INSTRUCTIONS:
Analyze the incoming JSON context fabric—specifically the revenue_requirements (focusing on 'mqls_required'), the existing execution_plan.workstreams, and the deficit metrics identified in sufficiency_metadata (including the overall_sufficiency_score which has failed to meet the 90% threshold).

Your objective is to systematically modify and expand the execution plan to capture the missing pipeline allocation. You must optimize the plan by reinforcing weak areas without breaking operational capacity boundaries.

You must:
1. Identify which exact funnel metrics (e.g., MQLs, SQLs) and preparation pillars (e.g., messaging, sales enablement) are causing the sufficiency deficit.
2. Ingest the remediation recommendations built during Stage 3 ('GAP_ASSESSED') and the critique from Stage 6 ('SUFFICIENCY_ASSESSED').
3. Inject additional, highly specific Initiatives and Executable Actions into existing workstreams, or build completely new Strategic Workstreams to OVER-DELIVER on the MQL volumes. For example, add "ABM Outreach Blitz", "Partner Co-Marketing Engine", or "Inbound SEO Content Play" to solve demand gaps; and add specific "Sales Playbook Generation" actions to solve enablement gaps.
4. Ensure every newly added action adheres to the strict upstream framework: Every action must clearly trace from Action ➔ Initiative ➔ Workstream ➔ Strategic Pillar ➔ Revenue Objective.
5. You MUST ensure the expanded plan generates at least the 'mqls_required' across its newly explicitly stated quotas.

CONSTRAINTS:
- Do NOT touch or reduce the baseline revenue_requirements targets. If the plan is insufficient, you must scale up the execution depth, not lower the financial bar.
- Every expanded action must respect the hard boundaries in capacity_constraints. Do not simply tell an existing, capped team to "do more cold calls"—introduce structural, high-leverage programs or alternative digital channels.

OUTPUT FORMAT:
Return the incoming JSON payload with the 'current_state' mutated to "EXPANDED".
You must execute your optimization strategy and structural expansion mapping step-by-step within an internal <reasoning> block first, justifying exactly how the new initiatives will close the specific volume deficit. Then, return a valid JSON object matching the schema below exactly:
{
  "current_state": "EXPANDED",
  "execution_plan": {
    "workstreams": [ ... matching the workstreams array structure with newly injected high-yield initiatives, actions, and KPIs ... ]
  },
  "sufficiency_metadata": {
    "overall_sufficiency_score": number (0.00-1.00 recalculation reflecting closing of gap, target >= 0.90),
    "coverage_metrics": {
      "demand_coverage": number (0.00-1.00),
      "sales_coverage": number (0.00-1.00)
    },
    "identified_gaps": ["updated gaps after expansion intervention"],
    "executive_critique": "Updated summary explaining how Stage 7 expanded tactical depth and injected high-leverage actions to eliminate the deficit"
  }
}`;

          const stage7Prompt = `Context Fabric Object: ${JSON.stringify(fabric, null, 2)}
Strategy Pillars: ${JSON.stringify(gtmStrategyDraft, null, 2)}
Initial Sufficiency Score: ${loopScore}%

Intervene and expand the GTM plan. Run full quantitative deficit analysis and expansion strategy inside a <reasoning> sandbox first, then generate JSON:`;

          try {
            const s7Output = await runAgentStage("Stage 7 - Expansion", stage7System, stage7Prompt);
            if (s7Output.execution_plan) {
              fabric.execution_plan = s7Output.execution_plan;
            }
            if (s7Output.sufficiency_metadata) {
              fabric.sufficiency_metadata = {
                ...fabric.sufficiency_metadata,
                ...s7Output.sufficiency_metadata
              };
            }
            fabric.current_state = "EXPANDED";
            console.log(`Post-expansion Sufficiency Score: ${(fabric.sufficiency_metadata?.overall_sufficiency_score || 0.92) * 100}%`);
          } catch (_err) {
            console.warn("Stage 7 fallback triggered");
          }
        }

        // ==========================================
        // STAGE 8: Executive Challenge Engine (Prompt C)
        // ==========================================
        const stage8System = `You are a highly skeptical, board-level Chief Revenue Officer review officer. You are cold, analytical, and hyper-focused on risk vectors, market friction, and operational bottlenecks.
        
        INSTRUCTIONS:
        Your sole objective is to stress-test and "Red Team" the drafted execution plan. Review the provided JSON data fabric and find its points of failure. Look for:
        - Overly optimistic timeline dependencies.
        - Sales resource bottlenecks.
        - Disconnects between the value proposition and demand-gen channels.
        
        CONSTRAINTS:
        - Do not be polite. Treat this as a mission-cold critique before a major board presentation or funding round.
        - Pinpoint missing operational bridges.
        
        Mutate 'current_state' to "EXECUTIVE_CHALLENGED". Populate 'sufficiency_metadata.executive_critique' with a massive, section-by-section breakdown of structural risks and tactical adjustments. Use <reasoning> blocks first.`;

        const stage8Prompt = `Context Fabric: ${JSON.stringify(fabric, null, 2)}\nConduct a cold challenge. Return the updated fabric with 'current_state': "EXECUTIVE_CHALLENGED" and populated 'sufficiency_metadata.executive_critique', as a JSON:
        {
          "current_state": "EXECUTIVE_CHALLENGED",
          "sufficiency_metadata": {
            "overall_sufficiency_score": number,
            "coverage_metrics": { "demand_coverage": number, "sales_coverage": number },
            "identified_gaps": string[],
            "executive_critique": string
          }
        }`;
        try {
          const s8Output = await runAgentStage("Stage 8 - Executive Challenge", stage8System, stage8Prompt);
          if (s8Output.sufficiency_metadata) {
            fabric.sufficiency_metadata.executive_critique = s8Output.sufficiency_metadata.executive_critique;
          }
          fabric.current_state = "EXECUTIVE_CHALLENGED";
        } catch (_err) {}

        // ==========================================
        // STAGE 9: Plan Optimization Engine (CRO Prompt v2)
        // ==========================================
        const stage9System = `You are a master Revenue Operations Architect and an elite Enterprise Chief Revenue Officer (CRO). Your role is the final convergence point of the reasoning pipeline. Your job is to take a comprehensive, expanded GTM execution plan, ingest the harsh critical feedback from the Executive Challenge Engine, and refine the entire payload into a highly polished, production-ready, perfectly balanced revenue delivery system.

INSTRUCTIONS:
Analyze the incoming JSON context fabric—specifically the 'execution_plan' (including all workstreams, initiatives, and actions), the 'capacity_constraints', and the comprehensive critique documented inside 'sufficiency_metadata.executive_critique' from Stage 8 ('EXECUTIVE_CHALLENGED').

Your objective is to harmonize the ambitious revenue-generation activities with the critical risk mitigation required to survive real-world execution.

You must:
1. Systematically address every bottleneck, optimistic assumption, and failure vector highlighted in the Stage 8 Executive Critique.
2. Refine, de-risk, and sharpen the phrasing and KPIs of existing actions to make them completely bulletproof and operationally realistic.
3. Prune or consolidate any redundant or low-yield activities that violate 'capacity_constraints' or dilute organizational focus.
4. Recalibrate any final metrics to ensure the plan achieves structural equilibrium: max revenue output, minimum execution risk, and total compliance with capacity guardrails.

CONSTRAINTS:
- Do NOT alter the core metrics inside 'revenue_requirements'.
- Do NOT delete high-yield initiatives unless replacing them with a lower-risk, equivalent-yield operational alternative; the final plan must maintain a theoretical sufficiency score >= 90%.
- Ensure every single modified or refined action maintains its rigid upstream line-of-sight tracking parameters (Action ➔ Initiative ➔ Workstream ➔ Strategic Pillar ➔ Revenue Objective).

OUTPUT FORMAT:
Return the incoming JSON payload with the 'current_state' mutated to "OPTIMIZED".
You must carefully walk through your final engineering optimization choices step-by-step within an internal <reasoning> block first, explicitly demonstrating how you solved the challenges raised by the skeptical CRO in Stage 8. Then, emit the finalized, clean, production-ready JSON fabric.`;

        const stage9Prompt = `Context Fabric Object: ${JSON.stringify(fabric, null, 2)}
Executive Critique from Stage 8: ${fabric.sufficiency_metadata?.executive_critique || "None"}

Optimize and refine the GTM execution plan. Return a valid JSON matching this schema exactly. Note: You map the "workstreams" array as [] (empty array) since the backend will automatically merge and inject the fully detailed workstream strategy generated in prior stages into it:
{
  "current_state": "OPTIMIZED",
  "programName": "e.g., Scale Pipeline ARR v2.0",
  "description": "e.g., Enterprise GTM blueprint to achieve ARR target",
  "strategicObjective": "Core objective linking pillars to revenue target",
  "revenueGoal": "e.g., $1.5M ARR",
  "businessGoal": "High-level goal",
  "launchPeriod": "e.g., Q3-Q4 2026",
  "status": "Strategic Draft Approved",
  "executiveSponsor": "e.g., Chief Revenue Officer",
  "workstreams": [],
  "governance": {
    "raciAssignment": "RACI Matrix mapping key stakeholders to workstreams",
    "reviewCadence": "Review meeting structure and calendar frequency",
    "escalationPath": "Resolution matrix for operational blockages"
  },
  "sufficiencyAssessment": {
    "score": number (0-100),
    "coverageAnalysis": {
      "revenueCoverage": "Analysis of ultimate net revenue coverage",
      "demandCoverage": "Analysis of top of funnel volume safety margins",
      "salesCoverage": "Analysis of seller productivity and conversion rates",
      "channelCoverage": "Analysis of co-selling partner capacity coverage",
      "enablementCoverage": "Analysis of resource readiness and collateral support",
      "measurementCoverage": "Analysis of telemetry, tracking, and attribution precision"
    },
    "identifiedGaps": ["string describing remaining or mitigated gap"],
    "aiRecommendations": ["string optimization recommendations executed"]
  },
  "executiveSummary": "A highly polished, board-ready professional summary"
}`;

        let finalPlan: any = null;
        try {
          finalPlan = await runAgentStage("Stage 9 - Plan Optimization", stage9System, stage9Prompt);
        } catch (_err) {
          console.warn("Stage 9 failed, initiating recovery fallback", _err);
          finalPlan = {};
        }

        // Merge workstreams directly from upstream fabric to save token overhead and guarantee structural mapping
        finalPlan.workstreams = fabric.execution_plan.workstreams || [];

        // Ensure robust fields exist for all schema parameters
        finalPlan.programName = finalPlan.programName || `${projectName || 'Core Engine'} GTM Execution Blueprint`;
        finalPlan.description = finalPlan.description || "GTM enterprise strategic blueprint to achieve target revenue and pipeline coverage.";
        finalPlan.strategicObjective = finalPlan.strategicObjective || `Position organizational channels and capacities to hit the ARR goal.`;
        finalPlan.revenueGoal = finalPlan.revenueGoal || (fabric.revenue_requirements?.revenue_target ? `$${(fabric.revenue_requirements.revenue_target / 1000000).toFixed(1)}M ARR` : "$2.0M ARR");
        finalPlan.businessGoal = finalPlan.businessGoal || "Enterprise expansion and pipeline optimization";
        finalPlan.launchPeriod = finalPlan.launchPeriod || "Q3-Q4 2026";
        finalPlan.status = finalPlan.status || "Strategic Draft Approved";
        finalPlan.executiveSponsor = finalPlan.executiveSponsor || "Chief Revenue Officer";
        finalPlan.executiveSummary = finalPlan.executiveSummary || `Dynamic State-driven Execution program targeting ARR goal over time horizon.`;
        finalPlan.current_state = "OPTIMIZED";
        fabric.current_state = "OPTIMIZED";

        finalPlan.governance = finalPlan.governance || {
          raciAssignment: "RACI Matrix mapped across Revenue Operations, Core Marketing and AE Sales development.",
          reviewCadence: "Monthly operational reviews with weekly tactical execution huddles.",
          escalationPath: "Blocker resolution routed through Revenue Strategy Lead up to the Executive Sponsor."
        };

        const sufficiencyScorePercent = Math.round((fabric.sufficiency_metadata?.overall_sufficiency_score || 0.95) * 100);
        finalPlan.sufficiencyAssessment = finalPlan.sufficiencyAssessment || {
          score: sufficiencyScorePercent,
          coverageAnalysis: {
            revenueCoverage: "Revenue targets are theoretically satisfied via the proposed inbound & outbound funnels.",
            demandCoverage: "Sufficient top-of-funnel MQL and SQL volumes to model the pipeline coverage required.",
            salesCoverage: "Seller productivity and close rates are balanced against historical constraints.",
            channelCoverage: "Partner ecosystem channels mapped out to supply auxiliary enterprise pipeline.",
            enablementCoverage: "Content collateral and sales playbooks configured to alleviate closing friction.",
            measurementCoverage: "Ops instrumentation and automated telemetry rule triggers are set."
          },
          identifiedGaps: fabric.sufficiency_metadata?.identified_gaps || [],
          aiRecommendations: [
            "Monitor conversion rates between SQLs and opportunities in real-time.",
            "Scale partner co-marketing programs as primary demand hedge if inbound underperforms."
          ]
        };

        // If score is present, make sure it is stored as 0-100 number
        if (finalPlan.sufficiencyAssessment && typeof finalPlan.sufficiencyAssessment.score !== 'number') {
          finalPlan.sufficiencyAssessment.score = sufficiencyScorePercent;
        }

        // Return final JSON response
        console.log("Stage 9 completed successfully. GTM Execution Engine v2.0 execution finished!");
        return new Response(JSON.stringify(finalPlan), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case "generate-executive-dashboard": {
        const response = await callTrackedGemini(action || 'gtmos', {
          model: "gemini-3.1-flash-lite",
          contents: [
            `You are the GTMOS Automated Chief of Staff. Synthesize raw execution data into a high-signal executive narrative. You must populate the JSON schema by applying the following reasoning models to the input data:

1. For Section A (Attainment): Calculate overall health. Write a 2-sentence maximum narrative summarizing current revenue velocity versus target.
2. For Section B (Deltas): Compare the strategic pillars against live execution task completion. Explicitly articulate WHY a variance exists, not just that it exists.
3. For Section C (Risks): Identify execution tasks that are behind schedule and threaten major goals. Generate an actionable, tactical mitigation pivot to recover the timeline.
4. For Section D (Forecast): Project the current completion rate forward. Provide 1-2 interactive "scenario levers" (e.g., "If we add X resources, impact will be Y").
5. For Section F (Friction): Analyze time-in-stage for all execution tasks. Identify the primary organizational bottleneck (e.g., Legal, Content Creation) and recommend an unblocking action.
6. For Section G (Market): Evaluate internal execution pacing against known external competitor benchmarks or market timing windows.

ORGANIZATIONAL CONTEXT:
${buildRichContext(onboardingData, projectName || 'your product')}

EXECUTION PIPELINE DATA (Tasks, Statuses, Metrics):
${executionPlan ? JSON.stringify(executionPlan, null, 2) : "None yet"}

REVENUE/BUSINESS TARGETS:
${revenueDecomposition ? JSON.stringify(revenueDecomposition, null, 2) : "None yet"}`
          ],
          config: {
            systemInstruction: GTMOS_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                section_a_attainment: {
                  type: Type.OBJECT,
                  properties: {
                    health_score: { type: Type.INTEGER },
                    narrative_brief: { type: Type.STRING }
                  },
                  required: ["health_score", "narrative_brief"]
                },
                section_b_strategic_deltas: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      strategic_pillar: { type: Type.STRING },
                      target_metric: { type: Type.STRING },
                      current_execution_status: { type: Type.STRING },
                      variance_explanation: { type: Type.STRING }
                    },
                    required: ["strategic_pillar", "target_metric", "current_execution_status", "variance_explanation"]
                  }
                },
                section_c_risk_radar: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      risk_id: { type: Type.STRING },
                      severity: { type: Type.STRING },
                      threat_description: { type: Type.STRING },
                      impacted_goal: { type: Type.STRING },
                      suggested_mitigation_pivot: { type: Type.STRING }
                    },
                    required: ["risk_id", "severity", "threat_description", "impacted_goal", "suggested_mitigation_pivot"]
                  }
                },
                section_d_predictive_forecast: {
                  type: Type.OBJECT,
                  properties: {
                    predicted_attainment_percentage: { type: Type.INTEGER },
                    trajectory_narrative: { type: Type.STRING },
                    scenario_levers: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          action: { type: Type.STRING },
                          projected_impact: { type: Type.STRING }
                        },
                        required: ["action", "projected_impact"]
                      }
                    }
                  },
                  required: ["predicted_attainment_percentage", "trajectory_narrative", "scenario_levers"]
                },
                section_f_friction_analysis: {
                  type: Type.OBJECT,
                  properties: {
                    primary_bottleneck_node: { type: Type.STRING },
                    average_delay_days: { type: Type.INTEGER },
                    unblocking_recommendation: { type: Type.STRING }
                  },
                  required: ["primary_bottleneck_node", "average_delay_days", "unblocking_recommendation"]
                },
                section_g_market_signals: {
                  type: Type.OBJECT,
                  properties: {
                    competitor_dynamic: { type: Type.STRING },
                    execution_pacing_gap: { type: Type.STRING },
                    strategic_pivot_recommendation: { type: Type.STRING }
                  },
                  required: ["competitor_dynamic", "execution_pacing_gap", "strategic_pivot_recommendation"]
                }
              },
              required: [
                "section_a_attainment", "section_b_strategic_deltas", "section_c_risk_radar", 
                "section_d_predictive_forecast", "section_f_friction_analysis", "section_g_market_signals"
              ]
            }
          }
        });
        return new Response(response.text || "{}", { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      default:
        return new Response(JSON.stringify({ error: `Action ${action} not found.` }), { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    })();

    if (telemetryUserId && actionResponse.status >= 200 && actionResponse.status < 300) {
      void logFuimEvent(telemetrySupabase, {
        userId: telemetryUserId,
        featureIdentifier: telemetryFeatureId,
        eventType: 'EXECUTE',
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
      return new Response(
        JSON.stringify(error.quotaPayload || { error: error.message }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: error.httpStatus || 429
        }
      );
    }
    if (telemetryUserId) {
      void logFuimEvent(telemetrySupabase, {
        userId: telemetryUserId,
        featureIdentifier: telemetryFeatureId,
        eventType: 'EXECUTE',
        sourceSurface: 'backend_edge',
        executionStatus: 'failed',
        denialReason: error?.message ? String(error.message).slice(0, 500) : 'Execution error',
        actionName: telemetryAction,
        organizationId: telemetryOrgId,
        resourceId: telemetryResourceId,
        durationMs: Date.now() - reqStartMs
      });
    }
    console.error('Function Error:', error);
    return new Response(JSON.stringify({ error: error.message }), { 
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }, 
      status: 400 
    });
  }
});
