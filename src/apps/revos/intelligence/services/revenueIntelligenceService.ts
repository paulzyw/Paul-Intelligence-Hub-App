import { supabase } from '../../../../lib/supabase';
import { getActiveRevOSOrganizationId, getScopedStorageItem } from '../../utils/userIsolation';
import {
  clearRevenueIntelligenceScopedState,
  isValidAuthenticatedRevOSUserId,
  readRevenueIntelligenceScopedState,
  resolveRevenueIntelligenceUserScope,
  writeRevenueIntelligenceScopedState
} from './revenueIntelligenceLayerService';
import type {
  RIActionOutcomeRecord,
  RIActionRecord,
  RIActionStatus,
  RIAnalysisConfigInput,
  RIAnalysisRun,
  RIAnalysisRunListItem,
  RIClientCanvasContext,
  RIDataMaturityEvaluation,
  RIDeterministicKPIs,
  RIFeedbackType,
  RIIsolatedPipelineCardEdit,
  RIOutcomeClassification,
  RIPriority,
  RIRecommendationDecisionStatus,
  RIRecommendationRecord,
  RIScopeType,
  RITargetDomain,
  RIUserFeedbackRecord
} from '../types/revenueIntelligence.types';

const PREVIEW_RUN_STORAGE_KEY = 'unsaved_preview_run_v2';
const ACTIVE_TAB_STORAGE_KEY = 'active_tab_v2';

export type RITabId =
  | 'overview'
  | 'strategic'
  | 'qualification'
  | 'pipeline'
  | 'outcomes'
  | 'cross_engine'
  | 'recommendations'
  | 'history';

function parseStringArrayJson(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((x) => String(x || '').trim()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

export function collectUserScopedCanvasContext(userId?: string | null): RIClientCanvasContext {
  if (!isValidAuthenticatedRevOSUserId(userId)) return {};
  if (typeof window === 'undefined' || !window.localStorage) return {};

  const deletedLeadIds = parseStringArrayJson(getScopedStorageItem('mql_deleted_lead_ids', userId));
  const deletedOppIds = parseStringArrayJson(
    getScopedStorageItem('sql_opportunity_table_deleted_ids', userId)
  );
  const scopedSqlPromoted = new Set<string>(
    parseStringArrayJson(getScopedStorageItem('revos_cached_promoted_lead_ids', userId))
  );
  const scopedSqlOppPromoted = new Set<string>(
    parseStringArrayJson(getScopedStorageItem('sql_opportunity_promoted_lead_ids', userId))
  );
  const scopedHandoverLeadIds: string[] = [];
  const isolatedPipelineCardEdits: Record<string, RIIsolatedPipelineCardEdit> = {};
  const mqlLeadExtraIndustries: Record<string, string> = {};

  const userPrefix = `revos_u_${userId}__`;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const fullKey = window.localStorage.key(i);
      if (!fullKey || !fullKey.startsWith(userPrefix)) continue;
      const baseKey = fullKey.slice(userPrefix.length);
      const rawVal = window.localStorage.getItem(fullKey);
      if (!rawVal) continue;

      if (baseKey.startsWith('mql_handover_')) {
        const lid = baseKey.slice('mql_handover_'.length).trim();
        if (lid) scopedHandoverLeadIds.push(lid);
      } else if (baseKey.startsWith('sql_opp_promoted_lead_')) {
        const lid = baseKey.slice('sql_opp_promoted_lead_'.length).trim();
        if (lid && rawVal === 'true') scopedSqlOppPromoted.add(lid);
      } else if (baseKey.startsWith('pipeline_isolated_card_edits_')) {
        const itemId = baseKey.slice('pipeline_isolated_card_edits_'.length).trim();
        if (!itemId) continue;
        try {
          const parsed = JSON.parse(rawVal);
          if (parsed && typeof parsed === 'object') {
            isolatedPipelineCardEdits[itemId] = {
              ...(parsed.company_name !== undefined ? { company_name: String(parsed.company_name) } : {}),
              ...(parsed.opportunity_name !== undefined
                ? { opportunity_name: String(parsed.opportunity_name) }
                : {}),
              ...(parsed.estimated_value !== undefined && Number.isFinite(Number(parsed.estimated_value))
                ? { estimated_value: Number(parsed.estimated_value) }
                : {}),
              ...(parsed.pipeline_stage !== undefined
                ? { pipeline_stage: String(parsed.pipeline_stage) }
                : {}),
              ...(parsed.opportunity_stage !== undefined
                ? { opportunity_stage: String(parsed.opportunity_stage) }
                : {})
            };
          }
        } catch {
          // Ignore malformed edit entry
        }
      } else if (baseKey.startsWith('mql_lead_extra_')) {
        const lid = baseKey.slice('mql_lead_extra_'.length).trim();
        if (!lid) continue;
        try {
          const parsed = JSON.parse(rawVal);
          const ind = parsed?.lead_industry || parsed?.industry;
          if (typeof ind === 'string' && ind.trim()) {
            mqlLeadExtraIndustries[lid] = ind.trim();
          }
        } catch {
          // Ignore malformed extra entry
        }
      }
    }
  } catch {
    // Ignore storage enumeration errors
  }

  return {
    deleted_lead_ids: deletedLeadIds,
    deleted_opp_ids: deletedOppIds,
    scoped_mql_handover_lead_ids: Array.from(new Set(scopedHandoverLeadIds)),
    scoped_sql_promoted_lead_ids: Array.from(scopedSqlPromoted),
    scoped_sql_opp_promoted_lead_ids: Array.from(scopedSqlOppPromoted),
    isolated_pipeline_card_edits: isolatedPipelineCardEdits,
    mql_lead_extra_industries: mqlLeadExtraIndustries
  };
}

async function extractEdgeFunctionError(error: unknown, data: unknown): Promise<string> {
  if (data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string') {
    return (data as { error: string }).error;
  }
  const errObj = error as { message?: string; context?: Response } | null;
  if (errObj?.context && typeof errObj.context.json === 'function') {
    try {
      const parsed = await errObj.context.clone().json();
      if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
        return parsed.error;
      }
    } catch {
      // Ignore JSON parsing failure
    }
  }
  if (errObj?.message) {
    return errObj.message;
  }
  return 'Revenue Intelligence request failed.';
}

async function invokeRevenueIntelligence<T>(
  action: string,
  payload: Record<string, unknown> = {},
  expectedUserId?: string | null,
  includeCanvasContext = false
): Promise<T> {
  const scope = await resolveRevenueIntelligenceUserScope(expectedUserId);
  if (!scope.authorized || !scope.userId) {
    throw new Error('Authentication required: sign in to access Revenue Intelligence.');
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (!accessToken) {
    throw new Error('Active authenticated session token is required.');
  }

  const activeOrgId = getActiveRevOSOrganizationId();
  const bodyPayload: Record<string, unknown> = {
    action,
    ...payload,
    ...(activeOrgId && !('organization_id' in payload) ? { organization_id: activeOrgId } : {})
  };
  if (includeCanvasContext) {
    bodyPayload.client_context = collectUserScopedCanvasContext(scope.userId);
  }

  const { data, error } = await supabase.functions.invoke('revenue-intelligence', {
    body: bodyPayload,
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (error || (data && typeof data === 'object' && 'error' in data && (data as { error?: unknown }).error)) {
    const message = await extractEdgeFunctionError(error, data);
    throw new Error(message);
  }

  return data as T;
}

export const revenueIntelligenceService = {
  async evaluateReadiness(
    config?: Partial<RIAnalysisConfigInput>,
    expectedUserId?: string | null,
    scopeType?: RIScopeType
  ): Promise<{
    kpis: RIDeterministicKPIs;
    maturity: RIDataMaturityEvaluation;
    scope_type?: RIScopeType;
    allowed_scope_types?: RIScopeType[];
  }> {
    const resolvedScope = scopeType || config?.scope_type;
    const resp = await invokeRevenueIntelligence<{
      status: string;
      kpis: RIDeterministicKPIs;
      maturity: RIDataMaturityEvaluation;
      scope_type?: RIScopeType;
      allowed_scope_types?: RIScopeType[];
    }>(
      'evaluate_readiness',
      {
        config: config || {},
        ...(resolvedScope ? { scope_type: resolvedScope } : {})
      },
      expectedUserId,
      true
    );
    return {
      kpis: resp.kpis,
      maturity: resp.maturity,
      scope_type: resp.scope_type,
      allowed_scope_types: resp.allowed_scope_types
    };
  },

  async runAnalysis(
    config: RIAnalysisConfigInput,
    expectedUserId?: string | null,
    scopeType?: RIScopeType
  ): Promise<RIAnalysisRun> {
    const resolvedScope = scopeType || config.scope_type;
    const resp = await invokeRevenueIntelligence<{ status: string; run: RIAnalysisRun }>(
      'run_analysis',
      {
        config: {
          ...config,
          ...(resolvedScope ? { scope_type: resolvedScope } : {})
        },
        ...(resolvedScope ? { scope_type: resolvedScope } : {})
      },
      expectedUserId,
      true
    );
    return resp.run;
  },

  async saveAnalysis(
    run: RIAnalysisRun,
    customTitle?: string,
    expectedUserId?: string | null,
    scopeType?: RIScopeType
  ): Promise<RIAnalysisRun> {
    const resolvedScope = scopeType || run.scope_type;
    const payloadRun: RIAnalysisRun = {
      ...run,
      ...(customTitle?.trim() ? { analysis_title: customTitle.trim() } : {}),
      ...(resolvedScope ? { scope_type: resolvedScope } : {})
    };
    const resp = await invokeRevenueIntelligence<{ status: string; run: RIAnalysisRun }>(
      'save_analysis',
      {
        run: payloadRun,
        ...(resolvedScope ? { scope_type: resolvedScope } : {})
      },
      expectedUserId
    );
    return resp.run;
  },

  async listSavedAnalyses(
    expectedUserId?: string | null,
    scopeType?: RIScopeType
  ): Promise<RIAnalysisRunListItem[]> {
    const resp = await invokeRevenueIntelligence<{ status: string; analyses: RIAnalysisRunListItem[] }>(
      'list_saved_analyses',
      scopeType ? { scope_type: scopeType } : {},
      expectedUserId
    );
    return resp.analyses || [];
  },

  async getAnalysisDetail(
    analysisId: string,
    expectedUserId?: string | null
  ): Promise<RIAnalysisRun> {
    const resp = await invokeRevenueIntelligence<{ status: string; run: RIAnalysisRun }>(
      'get_analysis_detail',
      { analysis_id: analysisId },
      expectedUserId
    );
    return resp.run;
  },

  async deleteAnalysis(
    analysisId: string,
    expectedUserId?: string | null
  ): Promise<string> {
    const resp = await invokeRevenueIntelligence<{ status: string; deleted_analysis_id: string }>(
      'delete_analysis',
      { analysis_id: analysisId },
      expectedUserId
    );
    return resp.deleted_analysis_id;
  },

  async updateRecommendationDecision(
    params: {
      recommendation_uid: string;
      decision_status: RIRecommendationDecisionStatus;
      modified_text?: string;
      decision_notes?: string;
    },
    expectedUserId?: string | null
  ): Promise<RIRecommendationRecord> {
    const resp = await invokeRevenueIntelligence<{
      status: string;
      recommendation: RIRecommendationRecord;
    }>('update_recommendation', params, expectedUserId);
    return resp.recommendation;
  },

  async listActions(
    expectedUserId?: string | null,
    scopeType?: RIScopeType
  ): Promise<RIActionRecord[]> {
    const resp = await invokeRevenueIntelligence<{ status: string; actions: RIActionRecord[] }>(
      'list_actions',
      scopeType ? { scope_type: scopeType } : {},
      expectedUserId
    );
    return resp.actions || [];
  },

  async createAction(
    params: {
      analysis_id?: string | null;
      recommendation_uid?: string | null;
      title: string;
      description?: string;
      target_domain: RITargetDomain;
      owner: string;
      due_date?: string | null;
      priority: RIPriority;
    },
    expectedUserId?: string | null
  ): Promise<RIActionRecord> {
    const resp = await invokeRevenueIntelligence<{ status: string; action: RIActionRecord }>(
      'create_action',
      params,
      expectedUserId
    );
    return resp.action;
  },

  async updateActionStatus(
    params: {
      action_uid: string;
      status: RIActionStatus;
      note?: string;
      completion_notes?: string;
    },
    expectedUserId?: string | null
  ): Promise<RIActionRecord> {
    const resp = await invokeRevenueIntelligence<{ status: string; action: RIActionRecord }>(
      'update_action',
      params,
      expectedUserId
    );
    return resp.action;
  },

  async deleteAction(
    actionUid: string,
    expectedUserId?: string | null
  ): Promise<string> {
    const resp = await invokeRevenueIntelligence<{ status: string; deleted_action_uid: string }>(
      'delete_action',
      { action_uid: actionUid },
      expectedUserId
    );
    return resp.deleted_action_uid;
  },

  async recordActionOutcome(
    params: {
      action_uid: string;
      outcome_classification: RIOutcomeClassification;
      observed_result: string;
      observed_metrics?: Record<string, string | number>;
      notes?: string;
    },
    expectedUserId?: string | null
  ): Promise<RIActionOutcomeRecord> {
    const resp = await invokeRevenueIntelligence<{ status: string; outcome: RIActionOutcomeRecord }>(
      'record_action_outcome',
      params,
      expectedUserId
    );
    return resp.outcome;
  },

  async submitFeedback(
    params: {
      insight_uid: string;
      analysis_id: string;
      feedback_type: RIFeedbackType;
      comment?: string;
      context_note?: string;
    },
    expectedUserId?: string | null
  ): Promise<RIUserFeedbackRecord> {
    const resp = await invokeRevenueIntelligence<{ status: string; feedback: RIUserFeedbackRecord }>(
      'submit_feedback',
      params,
      expectedUserId
    );
    return resp.feedback;
  },

  readUnsavedPreviewRun(userId?: string | null): RIAnalysisRun | null {
    if (!isValidAuthenticatedRevOSUserId(userId)) return null;
    return readRevenueIntelligenceScopedState<RIAnalysisRun>(PREVIEW_RUN_STORAGE_KEY, userId);
  },

  writeUnsavedPreviewRun(userId: string | null | undefined, run: RIAnalysisRun): void {
    if (!isValidAuthenticatedRevOSUserId(userId)) return;
    writeRevenueIntelligenceScopedState(PREVIEW_RUN_STORAGE_KEY, run, userId);
  },

  clearUnsavedPreviewRun(userId?: string | null): void {
    if (!isValidAuthenticatedRevOSUserId(userId)) return;
    clearRevenueIntelligenceScopedState(PREVIEW_RUN_STORAGE_KEY, userId);
  },

  readLastActiveTab(userId?: string | null): RITabId | null {
    if (!isValidAuthenticatedRevOSUserId(userId)) return null;
    return readRevenueIntelligenceScopedState<RITabId>(ACTIVE_TAB_STORAGE_KEY, userId);
  },

  writeLastActiveTab(userId: string | null | undefined, tab: RITabId): void {
    if (!isValidAuthenticatedRevOSUserId(userId)) return;
    writeRevenueIntelligenceScopedState(ACTIVE_TAB_STORAGE_KEY, tab, userId);
  }
};
