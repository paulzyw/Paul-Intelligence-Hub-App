import { supabase } from '../../../../lib/supabase';
import {
  CiApproveArtifactResponse,
  CiAutofillOurCompanyProfileResponse,
  CiAutofillOurSolutionProfileResponse,
  CiBattlecardPayload,
  CiComparisonCriterionRecord,
  CiComparisonScoreRecord,
  CiCompetitiveSwotInput,
  CiCompetitorInput,
  CiDeleteCompetitorResponse,
  CiDeleteEvidenceResponse,
  CiDiscoverLandscapeResponse,
  CiEvaluateEvidenceResponse,
  CiEvidenceInput,
  CiGenerateBattlecardResponse,
  CiGenerateCompetitiveSwotResponse,
  CiGenerateWinStrategyResponse,
  CiGetWorkspaceResponse,
  CiOurCompanyProfileInput,
  CiOurSolutionProfileInput,
  CiRefreshStaleBattlecardsResponse,
  CiResolveDiscoveryAmbiguityResponse,
  CiReviewStatus,
  CiSaveComparisonResponse,
  CiSaveCompetitiveSwotResponse,
  CiSaveCompetitorResponse,
  CiSaveEvidenceResponse,
  CiSaveOurCompanyProfileResponse,
  CiSaveOurSolutionProfileResponse,
  CiScoreComparisonResponse,
  CiSyncPaIntegrationResponse,
  CiSynthesizeProfileResponse,
  CiToggleActivationResponse
} from '../../types/pipeline';
import {
  getActiveRevOSOrganizationId,
  resolveAuthenticatedRevOSUserId
} from '../../utils/userIsolation';
import { PipelineDataService } from './PipelineDataService';

export type CiActionName =
  | 'ci-get-workspace'
  | 'ci-toggle-activation'
  | 'ci-save-competitor'
  | 'ci-delete-competitor'
  | 'ci-save-evidence'
  | 'ci-delete-evidence'
  | 'ci-save-comparison'
  | 'ci-approve-artifact'
  | 'ci-discover-landscape'
  | 'ci-synthesize-profile'
  | 'ci-evaluate-evidence'
  | 'ci-score-comparison'
  | 'ci-generate-battlecard'
  | 'ci-refresh-stale-battlecards'
  | 'ci-generate-win-strategy'
  | 'ci-sync-pa-integration'
  | 'ci-save-our-company-profile'
  | 'ci-autofill-our-company-profile'
  | 'ci-save-our-solution-profile'
  | 'ci-autofill-our-solution-profile'
  | 'ci-generate-competitive-swot'
  | 'ci-save-competitive-swot'
  | 'ci-resolve-discovery-ambiguity';

export interface CiServiceError extends Error {
  code?: string;
  httpStatus?: number;
  details?: unknown;
}

export interface CiApproveArtifactParams {
  artifact_type:
    | 'competitor'
    | 'battlecard'
    | 'win_strategy'
    | 'score'
    | 'our_company'
    | 'our_solution'
    | 'competitive_swot';
  artifact_id?: string | null;
  review_status?: Extract<CiReviewStatus, 'User Reviewed' | 'User Approved'>;
  clear_stale?: boolean;
  accept_draft?: boolean;
  discard_draft?: boolean;
  user_edits?: Record<string, unknown>;
  battlecard_payload?: CiBattlecardPayload;
  win_strategy_payload?: Record<string, unknown>;
}

export interface CiSaveComparisonParams {
  criteria?: Array<
    Partial<CiComparisonCriterionRecord> & {
      dimension_key?: string;
      dimension_name: string;
      weight_pct: number;
    }
  >;
  scores?: Array<Partial<CiComparisonScoreRecord>>;
}

export class CompetitiveIntelligenceService {
  /**
   * Mirrors PipelineDataService.assertOwnedPipeline to enforce strict
   * authenticated user, active organization, and view/edit record access
   * before invoking any Competitive Intelligence Edge Function action.
   */
  public static async assertOwnedPipeline(
    pipelineId: string,
    mode: 'view' | 'edit' = 'edit'
  ): Promise<string> {
    if (!pipelineId) {
      const err: CiServiceError = new Error('pipeline_id is required.');
      err.code = 'MISSING_PIPELINE_ID';
      throw err;
    }

    const userId = await resolveAuthenticatedRevOSUserId();
    if (!userId) {
      const err: CiServiceError = new Error(
        'Authentication required to access Competitive Intelligence records.'
      );
      err.code = 'UNAUTHENTICATED';
      err.httpStatus = 401;
      throw err;
    }

    const activeOrgId = getActiveRevOSOrganizationId();
    let query = supabase
      .from('pipeline_opportunities')
      .select('id, pipeline_id, org_id, owner_membership_id, organizational_unit_id, created_by')
      .eq('pipeline_id', pipelineId);
    if (activeOrgId) {
      query = query.eq('org_id', activeOrgId);
    }

    const { data, error } = await query.maybeSingle();
    if (error || !data) {
      const err: CiServiceError = new Error(
        'Unauthorized: This pipeline opportunity is not accessible to your account.'
      );
      err.code = 'FORBIDDEN';
      err.httpStatus = 403;
      throw err;
    }

    if (mode === 'edit') {
      const canEdit = await PipelineDataService.canAccessPipelineRecord(
        data.pipeline_id || pipelineId,
        'edit'
      );
      if (!canEdit) {
        const err: CiServiceError = new Error(
          'Forbidden: You have read-only visibility on this opportunity.'
        );
        err.code = 'FORBIDDEN_READ_ONLY';
        err.httpStatus = 403;
        throw err;
      }
    }

    return userId;
  }

  private static async invokeCiAction<T>(
    pipelineId: string,
    action: CiActionName,
    accessMode: 'view' | 'edit',
    payload: Record<string, unknown> = {}
  ): Promise<T> {
    if (!pipelineId) {
      const err: CiServiceError = new Error('pipeline_id is required.');
      err.code = 'MISSING_PIPELINE_ID';
      throw err;
    }

    await this.assertOwnedPipeline(pipelineId, accessMode);
    const activeOrgId = getActiveRevOSOrganizationId();

    const { data, error } = await supabase.functions.invoke('pipeline-assessment', {
      body: {
        action,
        pipeline_id: pipelineId,
        pipeline_opportunity_id: pipelineId,
        ...(activeOrgId ? { organization_id: activeOrgId } : {}),
        ...payload
      }
    });

    if (error) {
      let parsedErr: any = null;
      try {
        if ((error as any).context && typeof (error as any).context.json === 'function') {
          parsedErr = await (error as any).context.json();
        } else if ((error as any).context && typeof (error as any).context.text === 'function') {
          const txt = await (error as any).context.text();
          parsedErr = JSON.parse(txt);
        }
      } catch {
        // Ignore body parse errors and fall back to error.message
      }

      const cleanMessage =
        parsedErr?.error ||
        parsedErr?.message ||
        (error as any)?.message ||
        `Failed to execute ${action}.`;
      const wrapped: CiServiceError = new Error(cleanMessage);
      wrapped.code = parsedErr?.code || 'PIPELINE_CI_ERROR';
      wrapped.httpStatus = (error as any)?.context?.status || parsedErr?.status;
      wrapped.details = parsedErr?.details;
      throw wrapped;
    }

    if (data?.error) {
      const wrapped: CiServiceError = new Error(String(data.error));
      wrapped.code = data.code || 'PIPELINE_CI_ERROR';
      wrapped.httpStatus = data.status;
      wrapped.details = data.details;
      throw wrapped;
    }

    return data as T;
  }

  public static async getWorkspace(pipelineId: string): Promise<CiGetWorkspaceResponse> {
    return this.invokeCiAction<CiGetWorkspaceResponse>(pipelineId, 'ci-get-workspace', 'view');
  }

  public static async toggleActivation(
    pipelineId: string,
    useCompetitiveIntelligence: boolean
  ): Promise<CiToggleActivationResponse> {
    return this.invokeCiAction<CiToggleActivationResponse>(
      pipelineId,
      'ci-toggle-activation',
      'edit',
      { use_competitive_intelligence: Boolean(useCompetitiveIntelligence) }
    );
  }

  public static async saveCompetitor(
    pipelineId: string,
    competitor: CiCompetitorInput
  ): Promise<CiSaveCompetitorResponse> {
    // Strip generated column if accidentally passed
    const { ...safeCompetitor } = competitor as CiCompetitorInput & {
      threat_priority_score?: unknown;
    };
    delete safeCompetitor.threat_priority_score;

    return this.invokeCiAction<CiSaveCompetitorResponse>(
      pipelineId,
      'ci-save-competitor',
      'edit',
      { competitor: safeCompetitor }
    );
  }

  public static async deleteCompetitor(
    pipelineId: string,
    competitorId: string
  ): Promise<CiDeleteCompetitorResponse> {
    return this.invokeCiAction<CiDeleteCompetitorResponse>(
      pipelineId,
      'ci-delete-competitor',
      'edit',
      { competitor_id: competitorId }
    );
  }

  public static async saveEvidence(
    pipelineId: string,
    evidence: CiEvidenceInput
  ): Promise<CiSaveEvidenceResponse> {
    return this.invokeCiAction<CiSaveEvidenceResponse>(
      pipelineId,
      'ci-save-evidence',
      'edit',
      { evidence }
    );
  }

  public static async deleteEvidence(
    pipelineId: string,
    evidenceId: string
  ): Promise<CiDeleteEvidenceResponse> {
    return this.invokeCiAction<CiDeleteEvidenceResponse>(
      pipelineId,
      'ci-delete-evidence',
      'edit',
      { evidence_id: evidenceId }
    );
  }

  public static async saveComparison(
    pipelineId: string,
    params: CiSaveComparisonParams
  ): Promise<CiSaveComparisonResponse> {
    return this.invokeCiAction<CiSaveComparisonResponse>(
      pipelineId,
      'ci-save-comparison',
      'edit',
      {
        ...(params.criteria ? { criteria: params.criteria } : {}),
        ...(params.scores ? { scores: params.scores } : {})
      }
    );
  }

  public static async approveArtifact(
    pipelineId: string,
    params: CiApproveArtifactParams
  ): Promise<CiApproveArtifactResponse> {
    return this.invokeCiAction<CiApproveArtifactResponse>(
      pipelineId,
      'ci-approve-artifact',
      'edit',
      { ...params }
    );
  }

  public static async discoverLandscape(
    pipelineId: string
  ): Promise<CiDiscoverLandscapeResponse> {
    return this.invokeCiAction<CiDiscoverLandscapeResponse>(
      pipelineId,
      'ci-discover-landscape',
      'edit'
    );
  }

  public static async synthesizeProfile(
    pipelineId: string,
    competitorId: string,
    preserveLocked = true
  ): Promise<CiSynthesizeProfileResponse> {
    return this.invokeCiAction<CiSynthesizeProfileResponse>(
      pipelineId,
      'ci-synthesize-profile',
      'edit',
      {
        competitor_id: competitorId,
        preserve_locked: preserveLocked
      }
    );
  }

  public static async evaluateEvidence(pipelineId: string): Promise<CiEvaluateEvidenceResponse> {
    return this.invokeCiAction<CiEvaluateEvidenceResponse>(
      pipelineId,
      'ci-evaluate-evidence',
      'edit'
    );
  }

  public static async scoreComparison(pipelineId: string): Promise<CiScoreComparisonResponse> {
    return this.invokeCiAction<CiScoreComparisonResponse>(
      pipelineId,
      'ci-score-comparison',
      'edit'
    );
  }

  public static async generateBattlecard(
    pipelineId: string,
    competitorId: string,
    overwriteUserEdits = false
  ): Promise<CiGenerateBattlecardResponse> {
    return this.invokeCiAction<CiGenerateBattlecardResponse>(
      pipelineId,
      'ci-generate-battlecard',
      'edit',
      {
        competitor_id: competitorId,
        overwrite_user_edits: overwriteUserEdits
      }
    );
  }

  public static async refreshStaleBattlecards(
    pipelineId: string,
    options: { include_missing?: boolean; overwrite_user_edits?: boolean } = {}
  ): Promise<CiRefreshStaleBattlecardsResponse> {
    return this.invokeCiAction<CiRefreshStaleBattlecardsResponse>(
      pipelineId,
      'ci-refresh-stale-battlecards',
      'edit',
      {
        include_missing: Boolean(options.include_missing),
        overwrite_user_edits: Boolean(options.overwrite_user_edits)
      }
    );
  }

  public static async generateWinStrategy(
    pipelineId: string
  ): Promise<CiGenerateWinStrategyResponse> {
    return this.invokeCiAction<CiGenerateWinStrategyResponse>(
      pipelineId,
      'ci-generate-win-strategy',
      'edit'
    );
  }

  public static async syncPaIntegration(
    pipelineId: string,
    syncActionsToPipeline = false
  ): Promise<CiSyncPaIntegrationResponse> {
    return this.invokeCiAction<CiSyncPaIntegrationResponse>(
      pipelineId,
      'ci-sync-pa-integration',
      'edit',
      { sync_actions_to_pipeline: Boolean(syncActionsToPipeline) }
    );
  }

  public static async saveOurCompanyProfile(
    pipelineId: string,
    profile: CiOurCompanyProfileInput
  ): Promise<CiSaveOurCompanyProfileResponse> {
    return this.invokeCiAction<CiSaveOurCompanyProfileResponse>(
      pipelineId,
      'ci-save-our-company-profile',
      'edit',
      { our_company_profile: profile }
    );
  }

  public static async autofillOurCompanyProfile(
    pipelineId: string,
    profile: CiOurCompanyProfileInput,
    overwriteApproved = false
  ): Promise<CiAutofillOurCompanyProfileResponse> {
    return this.invokeCiAction<CiAutofillOurCompanyProfileResponse>(
      pipelineId,
      'ci-autofill-our-company-profile',
      'edit',
      {
        our_company_profile: profile,
        overwrite_approved: Boolean(overwriteApproved)
      }
    );
  }

  public static async saveOurSolutionProfile(
    pipelineId: string,
    profile: CiOurSolutionProfileInput
  ): Promise<CiSaveOurSolutionProfileResponse> {
    return this.invokeCiAction<CiSaveOurSolutionProfileResponse>(
      pipelineId,
      'ci-save-our-solution-profile',
      'edit',
      { our_solution_profile: profile }
    );
  }

  public static async autofillOurSolutionProfile(
    pipelineId: string,
    profile: CiOurSolutionProfileInput,
    overwriteApproved = false
  ): Promise<CiAutofillOurSolutionProfileResponse> {
    return this.invokeCiAction<CiAutofillOurSolutionProfileResponse>(
      pipelineId,
      'ci-autofill-our-solution-profile',
      'edit',
      {
        our_solution_profile: profile,
        overwrite_approved: Boolean(overwriteApproved)
      }
    );
  }

  public static async generateCompetitiveSwot(
    pipelineId: string,
    overwriteApproved = false
  ): Promise<CiGenerateCompetitiveSwotResponse> {
    return this.invokeCiAction<CiGenerateCompetitiveSwotResponse>(
      pipelineId,
      'ci-generate-competitive-swot',
      'edit',
      { overwrite_approved: Boolean(overwriteApproved) }
    );
  }

  public static async saveCompetitiveSwot(
    pipelineId: string,
    competitiveSwot: CiCompetitiveSwotInput
  ): Promise<CiSaveCompetitiveSwotResponse> {
    return this.invokeCiAction<CiSaveCompetitiveSwotResponse>(
      pipelineId,
      'ci-save-competitive-swot',
      'edit',
      { competitive_swot: competitiveSwot }
    );
  }

  public static async resolveDiscoveryAmbiguity(
    pipelineId: string,
    candidateName: string,
    resolution: 'confirm_competitor' | 'exclude_own_entity'
  ): Promise<CiResolveDiscoveryAmbiguityResponse> {
    return this.invokeCiAction<CiResolveDiscoveryAmbiguityResponse>(
      pipelineId,
      'ci-resolve-discovery-ambiguity',
      'edit',
      {
        candidate_name: candidateName,
        resolution
      }
    );
  }
}

export default CompetitiveIntelligenceService;
