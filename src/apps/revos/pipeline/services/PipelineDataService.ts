import { supabase } from '../../../../lib/supabase';
import { 
  PipelineOpportunity, 
  PipelineInheritance, 
  PipelineEvidence, 
  PipelineEvidenceRelationship,
  PipelineAssessment,
  PipelineAssessmentSnapshot,
  PipelinePADFResult,
  PipelineSWOTResult,
  PipelineRisk,
  PipelineStrategy,
  PipelineAction,
  RuntimeRelationshipType,
  RuntimePolarityType,
  PipelineOpportunityHandoverDetail,
  PADIFEvidenceProvenanceItem,
  PADIFDimensionMappingItem,
  OpportunityHandoverQualificationContinuity,
  OpportunityHandoverCanonicalClassification,
  OpportunityHandoverUpstreamRisks,
  PipelineFormRecord,
  PipelineWinningStrategy,
  WinningStrategyExecutionStatus,
  CreatedOpportunityFormInput,
  CreatedOpportunityContextPayload,
  ListEligibleBusinessCasesResponse,
  GetBusinessCaseIntegrationResponse,
  SaveBusinessCaseSelectionResponse,
  ExtractBusinessCaseIntelligenceResponse
} from '../../types/pipeline';
import { PipelineConfigService } from './PipelineConfigService';
import { checkRevosQuantityQuotaBackend } from '../../services/authAdminService';
import { parseLegacyLocationToCountryAndState } from '../../leads/constants/countries';
import {
  getActiveRevOSOrganizationId,
  getScopedStorageItem,
  removeScopedStorageItem,
  resolveAuthenticatedRevOSUser,
  resolveAuthenticatedRevOSUserId,
  scopedStorageKey,
  setScopedStorageItem,
  subscribeRevOSOrgChange
} from '../../utils/userIsolation';
import {
  canEditRevOSRecordClient,
  isRecordVisibleInScope,
  loadRevOSVisibilityContext,
  RevOSVisibilityContext,
  RevOSVisibilityScope,
  verifyRecordAccessRpc
} from '../../utils/visibilityScope';
import {
  isCreatedOpportunitySource,
  isSyntheticShadowPipelineOpportunity,
  resolveOpportunitySourceCategory
} from '../utils/sourceCategory';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isValidUuid = (id?: string | null): id is string => typeof id === 'string' && UUID_REGEX.test(id);

const ASSESSMENT_STAGE_PLACEHOLDERS = new Set([
  'Assessment Completed',
  'Evidence Populated',
  'Active Assessment'
]);

export class PipelineDataService {
  private static pendingGetOrCreate = new Map<
    string,
    Promise<{
      opportunity: PipelineOpportunity;
      inheritance: PipelineInheritance;
      isNew: boolean;
    }>
  >();

  private static readonly _orgChangeUnsub = subscribeRevOSOrgChange(() => {
    PipelineDataService.pendingGetOrCreate.clear();
  });

  public static emitPortfolioUpdated(): void {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pipeline_portfolio_updated'));
    }
  }

  private static async resolveActiveMembershipOwnership(
    userId: string,
    orgId: string | null
  ): Promise<{ owner_membership_id?: string; organizational_unit_id?: string | null }> {
    if (!userId || !orgId) return {};
    try {
      const { data: mem } = await supabase
        .from('organization_memberships')
        .select('id, organizational_unit_id')
        .eq('organization_id', orgId)
        .eq('user_id', userId)
        .eq('status', 'active')
        .maybeSingle();
      if (!mem?.id) return {};
      return {
        owner_membership_id: String(mem.id),
        organizational_unit_id: mem.organizational_unit_id ? String(mem.organizational_unit_id) : null
      };
    } catch {
      return {};
    }
  }

  static async canAccessPipelineRecord(
    pipelineIdOrUuid: string,
    mode: 'view' | 'edit' | 'delete' = 'view'
  ): Promise<boolean> {
    const userId = await resolveAuthenticatedRevOSUserId();
    if (!userId || !pipelineIdOrUuid) return false;

    const activeOrgId = getActiveRevOSOrganizationId();
    const isUuid = isValidUuid(pipelineIdOrUuid);
    let query = supabase
      .from('pipeline_opportunities')
      .select('id, pipeline_id, org_id, owner_membership_id, organizational_unit_id, created_by');
    query = isUuid ? query.eq('id', pipelineIdOrUuid) : query.eq('pipeline_id', pipelineIdOrUuid);
    if (activeOrgId) {
      query = query.eq('org_id', activeOrgId);
    }

    const { data: oppRow, error } = await query.maybeSingle();
    if (error || !oppRow) return false;

    if (mode === 'view') {
      return true;
    }

    if (oppRow.id && isValidUuid(String(oppRow.id))) {
      const rpcAllowed = await verifyRecordAccessRpc({
        resourceType: 'pipeline_opportunity',
        resourceId: String(oppRow.id),
        accessMode: mode,
        organizationId: activeOrgId || oppRow.org_id || null
      });
      if (!rpcAllowed) return false;
    }

    const ctx = await loadRevOSVisibilityContext({
      userId,
      organizationId: activeOrgId || oppRow.org_id || null
    });
    if (mode === 'edit') {
      return canEditRevOSRecordClient(oppRow, ctx, 'pipeline_opportunity');
    }
    if (mode === 'delete') {
      if (!ctx) return String(oppRow.created_by || '') === userId;
      if (ctx.isOrgWide) return true;
      return oppRow.owner_membership_id
        ? String(oppRow.owner_membership_id) === ctx.membershipId
        : String(oppRow.created_by || '') === userId;
    }
    return false;
  }

  static async reassignPipelineOwner(
    pipelineIdOrUuid: string,
    newOwnerMembershipId: string
  ): Promise<{
    opportunity: PipelineOpportunity;
    previous_owner_membership_id: string | null;
    new_owner_membership_id: string;
    preserved_created_by: string | null;
  }> {
    const userId = await resolveAuthenticatedRevOSUserId();
    if (!userId) {
      throw new Error('Authentication required to reassign Pipeline Opportunity owner.');
    }
    const activeOrgId = getActiveRevOSOrganizationId();
    const isUuid = isValidUuid(pipelineIdOrUuid);

    const { data, error } = await supabase.functions.invoke('pipeline-assessment', {
      body: {
        action: 'reassign-pipeline-owner',
        ...(isUuid ? { resource_id: pipelineIdOrUuid } : { pipeline_id: pipelineIdOrUuid }),
        new_owner_membership_id: newOwnerMembershipId,
        ...(activeOrgId ? { organization_id: activeOrgId } : {})
      }
    });

    if (error) {
      let msg = error.message || 'Failed to reassign pipeline opportunity owner.';
      try {
        if ((error as any)?.context?.json) {
          const parsed = await (error as any).context.json();
          if (parsed?.error) msg = String(parsed.error);
        }
      } catch {}
      throw new Error(msg);
    }

    if (data?.error) {
      throw new Error(String(data.error));
    }

    this.emitPortfolioUpdated();
    return data;
  }

  private static async assertOwnedPipeline(
    pipelineId: string,
    mode: 'view' | 'edit' = 'edit'
  ): Promise<string> {
    const userId = await resolveAuthenticatedRevOSUserId();
    if (!userId) {
      throw new Error('Authentication required to access Pipeline Assessment records.');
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
      throw new Error('Unauthorized: This pipeline opportunity is not accessible to your account.');
    }

    if (mode === 'edit') {
      const canEdit = await this.canAccessPipelineRecord(data.pipeline_id || pipelineId, 'edit');
      if (!canEdit) {
        throw new Error(
          'Forbidden: Managers have read-only visibility on subordinate records unless explicitly granted edit permission.'
        );
      }
    }
    return userId;
  }

  private static async resolveCommercialPipelineStage(pipeRow: any): Promise<any> {
    if (!pipeRow) return pipeRow;
    const currentStage = String(pipeRow.pipeline_stage || '').trim();
    if (currentStage && !ASSESSMENT_STAGE_PLACEHOLDERS.has(currentStage)) {
      return pipeRow;
    }

    const isRealStage = (val?: string | null): val is string =>
      typeof val === 'string' &&
      val.trim().length > 0 &&
      !ASSESSMENT_STAGE_PLACEHOLDERS.has(val.trim());

    let recoveredStage: string | null = null;

    try {
      const { data: pipeForm } = await supabase
        .from('pipeline_form_records')
        .select('pipeline_stage')
        .eq('pipeline_id', pipeRow.pipeline_id)
        .maybeSingle();
      if (isRealStage(pipeForm?.pipeline_stage)) {
        recoveredStage = pipeForm.pipeline_stage.trim();
      }
    } catch (_e) {}

    if (!recoveredStage) {
      try {
        const { data: handoverRow } = await supabase
          .from('pipeline_opportunity_handover_details')
          .select('canonical_classification')
          .eq('pipeline_id', pipeRow.pipeline_id)
          .maybeSingle();
        const handoverStage = (handoverRow as any)?.canonical_classification?.lifecycle_context
          ?.pipeline_stage;
        if (isRealStage(handoverStage)) {
          recoveredStage = handoverStage.trim();
        }
      } catch (_e) {}
    }

    const oppId =
      pipeRow.opportunity_id || (pipeRow.metadata as any)?.original_opportunity_id || '';
    if (!recoveredStage && isValidUuid(oppId)) {
      try {
        const [{ data: oppForm }, { data: oppRow }] = await Promise.all([
          supabase
            .from('opportunity_form_records')
            .select('pipeline_stage')
            .eq('opportunity_id', oppId)
            .maybeSingle(),
          supabase.from('opportunities').select('description').eq('id', oppId).maybeSingle()
        ]);
        if (isRealStage(oppForm?.pipeline_stage)) {
          recoveredStage = oppForm.pipeline_stage.trim();
        } else if (
          oppRow?.description &&
          typeof oppRow.description === 'string' &&
          oppRow.description.trim().startsWith('{')
        ) {
          const parsed = JSON.parse(oppRow.description);
          if (isRealStage(parsed?.pipeline_stage)) {
            recoveredStage = parsed.pipeline_stage.trim();
          }
        }
      } catch (_e) {}
    }

    if (!recoveredStage) {
      return pipeRow;
    }

    // Heal pipeline_opportunities.pipeline_stage in Supabase so DB reflects the real commercial stage
    try {
      await supabase
        .from('pipeline_opportunities')
        .update({ pipeline_stage: recoveredStage, updated_at: new Date().toISOString() })
        .eq('pipeline_id', pipeRow.pipeline_id);
    } catch (_e) {}

    return {
      ...pipeRow,
      pipeline_stage: recoveredStage
    };
  }

  /**
   * 1. Retrieve or Initialize Pipeline Opportunity from Upstream Opportunity Record
   * Implements PADIF v1.0 (Pipeline Assessment Data Inheritance Framework)
   */
  static async getOrCreatePipelineOpportunity(
    opportunityOrLeadId: string,
    leadIdHint?: string
  ): Promise<{
    opportunity: PipelineOpportunity;
    inheritance: PipelineInheritance;
    isNew: boolean;
  }> {
    if (!opportunityOrLeadId && !leadIdHint) {
      throw new Error('Opportunity ID or Lead ID is required to initialize Pipeline Assessment.');
    }

    const userId = await resolveAuthenticatedRevOSUserId();
    if (!userId) {
      throw new Error('Authentication required to initialize Pipeline Assessment.');
    }

    const rawPrimary = opportunityOrLeadId || leadIdHint || '';
    const primaryId = rawPrimary.startsWith('virtual_opp_') ? rawPrimary.replace('virtual_opp_', '') : rawPrimary;
    const inflightKey = `${userId}::${primaryId}::${leadIdHint || ''}`;

    const existingPromise = this.pendingGetOrCreate.get(inflightKey);
    if (existingPromise) {
      return existingPromise;
    }

    const runPromise = this.executeGetOrCreatePipelineOpportunity(primaryId, leadIdHint).finally(() => {
      this.pendingGetOrCreate.delete(inflightKey);
    });
    this.pendingGetOrCreate.set(inflightKey, runPromise);
    return runPromise;
  }

  private static async executeGetOrCreatePipelineOpportunity(
    primaryId: string,
    leadIdHint?: string
  ): Promise<{
    opportunity: PipelineOpportunity;
    inheritance: PipelineInheritance;
    isNew: boolean;
  }> {
    const userId = await resolveAuthenticatedRevOSUserId();
    if (!userId) {
      throw new Error('Authentication required to access Pipeline Opportunities.');
    }

    // 1. Check if pipeline_opportunities already has this record for the active user
    //    Always prioritize an exact pipeline_id match before falling back to opportunity_id / lead_id,
    //    so synthetic shadow rows that stored a PIPE_DIRECT_* ID in opportunity_id/lead_id cannot hijack lookup.
    let existingPipe: any = null;
    const { data: exactPipe, error: exactPipeErr } = await supabase
      .from('pipeline_opportunities')
      .select('*')
      .eq('pipeline_id', primaryId)
      .maybeSingle();

    if (exactPipeErr) {
      throw new Error(`Failed to load pipeline opportunity (${primaryId}): ${exactPipeErr.message}`);
    }

    if (exactPipe && !isSyntheticShadowPipelineOpportunity(exactPipe)) {
      existingPipe = exactPipe;
    }

    if (!existingPipe) {
      const lookupFilters = [`opportunity_id.eq.${primaryId}`];
      if (leadIdHint) {
        lookupFilters.push(`lead_id.eq.${leadIdHint}`);
      } else {
        lookupFilters.push(`lead_id.eq.${primaryId}`);
      }

      const { data: pipeMatches, error: pipeErr } = await supabase
        .from('pipeline_opportunities')
        .select('*')
        .or(lookupFilters.join(','))
        .order('created_at', { ascending: false });

      if (pipeErr) {
        throw new Error(`Failed to resolve pipeline opportunity (${primaryId}): ${pipeErr.message}`);
      }

      const validMatches = (pipeMatches || []).filter(
        (row: any) => !isSyntheticShadowPipelineOpportunity(row)
      );
      if (validMatches.length > 0) {
        existingPipe =
          validMatches.find((row: any) => isCreatedOpportunitySource({ opportunity: row })) ||
          validMatches[0];
      }
    }

    if (existingPipe) {
      const resolvedPipeSource = resolveOpportunitySourceCategory({ opportunity: existingPipe });
      const [healedPipe, inheritanceRes] = await Promise.all([
        this.resolveCommercialPipelineStage(existingPipe),
        resolvedPipeSource === 'Created'
          ? Promise.resolve({ data: null })
          : supabase
              .from('pipeline_inheritance')
              .select('*')
              .eq('pipeline_id', existingPipe.pipeline_id)
              .maybeSingle()
      ]);

      const finalSource = resolveOpportunitySourceCategory({ opportunity: healedPipe });

      return {
        opportunity: {
          ...healedPipe,
          source: finalSource
        } as PipelineOpportunity,
        inheritance: (finalSource === 'Created' ? null : inheritanceRes.data) as PipelineInheritance,
        isNew: false
      };
    }

    // Direct pipeline IDs (e.g., PIPE_DIRECT_*) belong exclusively to pipeline_opportunities and must never
    // fall through into upstream OQ/SQL lookup or synthetic Inherited shadow row creation.
    if (primaryId.startsWith('PIPE_')) {
      throw new Error(
        `Pipeline opportunity "${primaryId}" was not found for your account. Please refresh the Pipeline Canvas and try again.`
      );
    }

    // 2. Resolve true owned opportunities row (primaryId might be opportunities.id OR mql_leads.id)
    let oppDb: any = null;
    if (isValidUuid(primaryId)) {
      const { data: directOpp } = await supabase
        .from('opportunities')
        .select('*')
        .eq('id', primaryId)
        .maybeSingle();

      if (directOpp) {
        oppDb = directOpp;
      }
    }
    if (!oppDb) {
      const candidateLeadId = leadIdHint || primaryId;
      if (isValidUuid(candidateLeadId)) {
        const { data: byMqlOpp } = await supabase
          .from('opportunities')
          .select('*')
          .eq('mql_reference_id', candidateLeadId)
          .order('created_at', { ascending: false })
          .limit(1);

        if (byMqlOpp && byMqlOpp.length > 0) {
          oppDb = byMqlOpp[0];
        }
      }
    }

    const resolvedOppId = oppDb?.id || primaryId;
    const resolvedLeadId = leadIdHint || oppDb?.mql_reference_id || (oppDb ? null : primaryId);

    // Stage 7 Deduplication Guard: Re-check pipeline_opportunities using resolved opportunity_id / lead_id for this user
    const resolvedFilters = [`opportunity_id.eq.${resolvedOppId}`];
    if (resolvedLeadId) {
      resolvedFilters.push(`lead_id.eq.${resolvedLeadId}`);
    }
    const { data: dedupeMatches, error: dedupeErr } = await supabase
      .from('pipeline_opportunities')
      .select('*')
      .or(resolvedFilters.join(','))
      .order('created_at', { ascending: false });

    if (dedupeErr) {
      throw new Error(`Failed to verify existing pipeline opportunity (${resolvedOppId}): ${dedupeErr.message}`);
    }

    const validDedupeMatches = (dedupeMatches || []).filter(
      (row: any) => !isSyntheticShadowPipelineOpportunity(row)
    );

    if (validDedupeMatches.length > 0) {
      const matchedPipe =
        validDedupeMatches.find((row: any) => isCreatedOpportunitySource({ opportunity: row })) ||
        validDedupeMatches[0];
      const matchedSource = resolveOpportunitySourceCategory({ opportunity: matchedPipe });
      const [healedPipe, matchedInhRes] = await Promise.all([
        this.resolveCommercialPipelineStage(matchedPipe),
        matchedSource === 'Created'
          ? Promise.resolve({ data: null })
          : supabase
              .from('pipeline_inheritance')
              .select('*')
              .eq('pipeline_id', matchedPipe.pipeline_id)
              .maybeSingle()
      ]);

      const finalSource = resolveOpportunitySourceCategory({ opportunity: healedPipe });

      return {
        opportunity: {
          ...healedPipe,
          source: finalSource
        } as PipelineOpportunity,
        inheritance: (finalSource === 'Created' ? null : matchedInhRes.data) as PipelineInheritance,
        isNew: false
      };
    }

    // 3. Fetch upstream qualification & handover records in parallel (UUID columns guarded)
    const emptyRes = { data: null };
    const [oppFormRes, sessionRes, handoverRes, oppResultRes, mqlLeadRes] = await Promise.all([
      isValidUuid(resolvedOppId)
        ? supabase.from('opportunity_form_records').select('*').eq('opportunity_id', resolvedOppId).maybeSingle()
        : Promise.resolve(emptyRes),
      isValidUuid(resolvedOppId)
        ? supabase.from('opportunity_qualification_sessions').select('*').eq('opportunity_id', resolvedOppId).maybeSingle()
        : Promise.resolve(emptyRes),
      isValidUuid(resolvedOppId)
        ? supabase.from('opportunity_sql_handover_details').select('*').eq('opportunity_id', resolvedOppId).maybeSingle()
        : Promise.resolve(emptyRes),
      isValidUuid(resolvedOppId)
        ? supabase
            .from('opportunity_qualification_results')
            .select('*')
            .eq('opportunity_id', resolvedOppId)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
        : Promise.resolve(emptyRes),
      isValidUuid(resolvedLeadId)
        ? supabase.from('mql_leads').select('*').eq('id', resolvedLeadId).maybeSingle()
        : Promise.resolve(emptyRes)
    ]);

    if (
      !oppDb &&
      !oppFormRes.data &&
      !handoverRes.data &&
      !oppResultRes.data &&
      !mqlLeadRes.data
    ) {
      throw new Error(
        `Upstream Opportunity or Lead record ("${primaryId}") was not found for your account.`
      );
    }

    const formRecord = oppFormRes.data || {};
    const session = sessionRes.data || {};
    const handover = handoverRes.data || {};
    const oqResult = oppResultRes.data || {};
    const mqlLead = mqlLeadRes.data || {};

    let oppDesc: any = {};
    if (oppDb?.description && typeof oppDb.description === 'string' && oppDb.description.trim().startsWith('{')) {
      try {
        oppDesc = JSON.parse(oppDb.description);
      } catch (_e) {}
    }

    // 4. Extract normalized company, opportunity name, revenue motion, industry, deal value
    const customerName =
      formRecord.company_name ||
      oppDb?.company_name ||
      handover?.editable_fields?.company_name ||
      mqlLead?.company_name ||
      'Enterprise Customer';

    const opportunityName =
      formRecord.opportunity_name ||
      oppDb?.opportunity_name ||
      handover?.editable_fields?.opportunity_name ||
      oppDesc?.opportunity_name ||
      `${customerName} Opportunity`;

    const rawRevenueMotion =
      formRecord.revenue_motion ||
      oppDb?.revenue_motion ||
      session.revenue_motion ||
      handover?.revenue_motion_context?.revenue_motion ||
      'Digital Solution Selling';

    const rawIndustry =
      formRecord.industry ||
      oppDb?.industry ||
      session.industry ||
      mqlLead?.lead_industry ||
      'Enterprise Software';

    const canonicalMotion = PipelineConfigService.normalizeRevenueMotionId(rawRevenueMotion);
    const { canonicalId: canonicalIndustry, name: industryDisplayName } = PipelineConfigService.normalizeIndustryId(rawIndustry);

    const revCandidate =
      formRecord.estimated_revenue ||
      handover?.editable_fields?.estimated_revenue ||
      oppDesc?.estimated_revenue ||
      oppDb?.expected_revenue ||
      '150000';
    let dealValue = 0;
    if (revCandidate !== null && revCandidate !== undefined) {
      const cleaned = String(revCandidate).replace(/[^0-9.]/g, '');
      if (cleaned) dealValue = parseFloat(cleaned) || 0;
    }

    const shortSlug = resolvedOppId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'OPP';
    const pipelineId = `PIPE_${shortSlug}_${Date.now()}`;

    const isMissingColErr = (err: any) =>
      Boolean(
        err &&
        (err.code === 'PGRST204' ||
          /column .* does not exist/i.test(err.message || '') ||
          /could not find the .* column/i.test(err.message || ''))
      );

    const baseOpportunity: PipelineOpportunity = {
      pipeline_id: pipelineId,
      opportunity_id: resolvedOppId,
      lead_id: resolvedLeadId || undefined,
      customer_name: customerName,
      opportunity_name: opportunityName,
      industry_id: canonicalIndustry,
      industry_name: industryDisplayName,
      revenue_motion_id: canonicalMotion,
      revenue_motion_name: rawRevenueMotion,
      deal_value: dealValue,
      currency: 'USD',
      sales_stage: formRecord.opportunity_stage || oppDesc?.opportunity_stage || 'Discovery & Solutioning',
      pipeline_stage: formRecord.pipeline_stage || oppDesc?.pipeline_stage || 'Qualification',
      forecast_category: 'Pipeline',
      expected_close_date: formRecord.expected_close_date || oppDesc?.expected_close_date || undefined,
      opportunity_owner: formRecord.opportunity_owner || oppDesc?.opportunity_owner || oppDb?.owner_id || 'Senior Enterprise AE',
      lifecycle_status: 'ACTIVE',
      source_system: 'RevOS_Opportunity_Qualification',
      metadata: {
        upstream_source: 'PADIF_v1.0_Inheritance',
        source: 'Inherited',
        original_opportunity_id: resolvedOppId,
        original_lead_id: resolvedLeadId,
        original_created_at: oppDb?.created_at || new Date().toISOString()
      }
    };

    const activeOrgId = getActiveRevOSOrganizationId();
    const ownership = await this.resolveActiveMembershipOwnership(userId, activeOrgId);
    const newOpportunity: PipelineOpportunity & {
      created_by?: string;
      org_id?: string;
      owner_membership_id?: string;
      organizational_unit_id?: string | null;
    } = {
      ...baseOpportunity,
      source: 'Inherited',
      created_by: userId,
      ...(activeOrgId ? { org_id: activeOrgId } : {}),
      ...ownership
    };

    let { data: savedOpp, error: insertOppErr } = await supabase
      .from('pipeline_opportunities')
      .insert([newOpportunity])
      .select()
      .single();

    if (insertOppErr && isMissingColErr(insertOppErr)) {
      const fallbackInsertOpp = await supabase
        .from('pipeline_opportunities')
        .insert([baseOpportunity])
        .select()
        .single();
      savedOpp = fallbackInsertOpp.data;
      insertOppErr = fallbackInsertOpp.error;
    }

    if (insertOppErr) {
      console.error('Failed to insert pipeline_opportunity:', insertOppErr);
    }

    // 5. Build PADIF v1.0 Inheritance Baseline Package
    const activePipeId = savedOpp?.pipeline_id || pipelineId;
    const inheritanceId = `INH_${activePipeId}`;

    const oqDecision =
      oqResult.qualification_status ||
      session.qualification_status ||
      session.status ||
      'QUALIFIED';

    const oqScore = Number(
      oqResult.overall_score ??
      session.overall_score ??
      session.score ??
      82
    );

    const oqConfidence = Number(
      oqResult.confidence_score ??
      session.confidence_score ??
      session.confidence ??
      85
    );

    const inheritedPayload: Record<string, unknown> = {
      sql_qip_package: session.sql_inheritance_data || handover.sql_qip_package || {},
      opportunity_qualification: {
        session_id: session.id || null,
        qualification_status: oqDecision,
        overall_score: oqScore,
        confidence_score: oqConfidence,
        explanation: oqResult.qualification_explanation || '',
        dimension_results: oqResult.dimension_results || [],
        risks: oqResult.risks || [],
        recommended_actions: oqResult.recommended_actions || []
      },
      handover_notes: formRecord.strategic_note || handover.editable_fields?.strategic_note || '',
      upstream_lead: {
        lead_id: resolvedLeadId,
        contact_name: mqlLead?.first_name ? `${mqlLead.first_name} ${mqlLead.last_name || ''}`.trim() : undefined,
        job_title: mqlLead?.job_title,
        company: customerName,
        industry: rawIndustry,
        canonical_industry_id: canonicalIndustry,
        revenue_motion: rawRevenueMotion,
        canonical_revenue_motion_id: canonicalMotion
      }
    };

    const baseInheritance: PipelineInheritance = {
      inheritance_id: inheritanceId,
      pipeline_id: activePipeId,
      opportunity_id: resolvedOppId,
      lead_id: resolvedLeadId || undefined,
      source_qualification_id: oqResult.id || session.id || resolvedOppId,
      source_module: 'Opportunity_Qualification_SQL_QIP',
      framework_version: 'PADIF_v1.0',
      qualification_decision: oqDecision,
      qualification_score: oqScore,
      qualification_confidence: oqConfidence,
      inherited_payload: inheritedPayload,
      validation_status: 'VALIDATED',
      inherited_at: new Date().toISOString()
    };

    const newInheritance: PipelineInheritance = {
      ...baseInheritance,
      source: 'Inherited'
    };

    let { data: savedInh, error: insertInhErr } = await supabase
      .from('pipeline_inheritance')
      .insert([newInheritance])
      .select()
      .single();

    if (insertInhErr && isMissingColErr(insertInhErr)) {
      const fallbackInhRes = await supabase
        .from('pipeline_inheritance')
        .insert([baseInheritance])
        .select()
        .single();
      savedInh = fallbackInhRes.data;
      insertInhErr = fallbackInhRes.error;
    }

    if (insertInhErr) {
      console.error('Failed to insert pipeline_inheritance:', insertInhErr);
    }

    return {
      opportunity: {
        ...(savedOpp || newOpportunity),
        source: (savedOpp as any)?.source || 'Inherited'
      } as PipelineOpportunity,
      inheritance: {
        ...(savedInh || newInheritance),
        source: (savedInh as any)?.source || 'Inherited'
      } as PipelineInheritance,
      isNew: true
    };
  }

  /**
   * 2. List All Pipeline Opportunities for Active User & Optional Visibility Scope
   */
  static async listPipelineOpportunities(
    scope?: RevOSVisibilityScope,
    visibilityCtx?: RevOSVisibilityContext | null
  ): Promise<Array<PipelineOpportunity & {
    latest_assessment?: PipelineAssessment;
  }>> {
    const userId = await resolveAuthenticatedRevOSUserId();
    if (!userId) return [];

    const activeOrgId = getActiveRevOSOrganizationId();
    let query = supabase
      .from('pipeline_opportunities')
      .select('*');
    if (activeOrgId) {
      query = query.eq('org_id', activeOrgId);
    }
    const { data: opportunities, error } = await query
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching pipeline opportunities:', error);
      return [];
    }

    if (!opportunities || opportunities.length === 0) {
      return [];
    }

    let cleanOpportunities = opportunities.filter(
      (opp: any) => !isSyntheticShadowPipelineOpportunity(opp)
    );
    if (scope && activeOrgId) {
      const ctx = visibilityCtx || (await loadRevOSVisibilityContext({ userId, organizationId: activeOrgId }));
      if (ctx) {
        cleanOpportunities = cleanOpportunities.filter((opp: any) =>
          isRecordVisibleInScope(opp, scope, ctx, 'pipeline_opportunity')
        );
      }
    }
    if (cleanOpportunities.length === 0) {
      return [];
    }

    const pipeIds = cleanOpportunities.map((o: any) => o.pipeline_id).filter(Boolean);
    const pipeIdsSet = new Set(pipeIds);
    const { data: assessRows } = await supabase
      .from('pipeline_assessments')
      .select('*')
      .in('pipeline_id', pipeIds)
      .order('assessment_sequence', { ascending: false });

    const assessmentMap = new Map<string, PipelineAssessment>();
    (assessRows || []).forEach(a => {
      if (pipeIdsSet.has(a.pipeline_id) && !assessmentMap.has(a.pipeline_id)) {
        assessmentMap.set(a.pipeline_id, a as PipelineAssessment);
      }
    });

    return cleanOpportunities.map(opp => ({
      ...opp,
      latest_assessment: assessmentMap.get(opp.pipeline_id)
    }));
  }

  /**
   * 3. Get Pipeline Assessment by Pipeline ID (Owner-Verified)
   */
  static async getLatestAssessment(pipelineId: string): Promise<{
    assessment: PipelineAssessment | null;
    padf_results: PipelinePADFResult[];
    swot_results: PipelineSWOTResult[];
    risks: PipelineRisk[];
    strategies: PipelineStrategy[];
    actions: PipelineAction[];
    business_case_snapshot: import('../../types/pipeline').PipelineBusinessCaseSnapshotRecord | null;
    business_case_snapshots: import('../../types/pipeline').PipelineBusinessCaseSnapshotRecord[];
  }> {
    const empty = {
      assessment: null,
      padf_results: [],
      swot_results: [],
      risks: [],
      strategies: [],
      actions: [],
      business_case_snapshot: null,
      business_case_snapshots: []
    };
    try {
      const userId = await resolveAuthenticatedRevOSUserId();
      if (!userId) return empty;

      const { data: ownedOpp } = await supabase
        .from('pipeline_opportunities')
        .select('pipeline_id')
        .eq('pipeline_id', pipelineId)
        .maybeSingle();
      if (!ownedOpp) return empty;

      const { data: assessment, error: assessErr } = await supabase
        .from('pipeline_assessments')
        .select('*')
        .eq('pipeline_id', pipelineId)
        .order('assessment_sequence', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (assessErr || !assessment) {
        return empty;
      }

      const assessmentId = assessment.assessment_id;

      const [padfRes, swotRes, risksRes, stratRes, actRes, bciSnaps] = await Promise.all([
        supabase.from('pipeline_padf_results').select('*').eq('assessment_id', assessmentId),
        supabase.from('pipeline_swot_results').select('*').eq('assessment_id', assessmentId),
        supabase.from('pipeline_risks').select('*').eq('assessment_id', assessmentId),
        supabase.from('pipeline_strategies').select('*').eq('assessment_id', assessmentId),
        supabase.from('pipeline_actions').select('*').eq('pipeline_id', pipelineId),
        this.listBusinessCaseSnapshots(pipelineId)
      ]);

      const activeBciSnap =
        bciSnaps.find((s) => String(s.assessment_id) === String(assessmentId)) || null;
      const rawOutput = ((assessment as any).raw_reasoning_output || {}) as Record<string, any>;
      const resolvedReasoningMode =
        (assessment as any).reasoning_mode === 'business_case_enhanced' ||
        rawOutput.reasoning_mode === 'business_case_enhanced' ||
        activeBciSnap?.reasoning_mode === 'business_case_enhanced'
          ? 'business_case_enhanced'
          : 'standard';
      const resolvedBcUsed = Boolean(
        resolvedReasoningMode === 'business_case_enhanced' ||
          (assessment as any).business_case_used ||
          rawOutput.business_case_used
      );
      const resolvedBvaSummary = resolvedBcUsed
        ? rawOutput.bva_summary ||
          activeBciSnap?.provenance_summary?.bva_summary ||
          (Array.isArray(activeBciSnap?.bva_findings) && activeBciSnap.bva_findings.length > 0
            ? {
                overall_alignment_summary: '',
                alignment_confidence: 'medium',
                key_value_strengths: [],
                key_value_weaknesses: [],
                critical_validation_requirements: [],
                evidence_conflicts: [],
                dimensions: activeBciSnap.bva_findings
              }
            : null)
        : null;
      const resolvedBciProv = resolvedBcUsed
        ? ((assessment as any).business_case_provenance &&
            Object.keys((assessment as any).business_case_provenance).length > 0
            ? (assessment as any).business_case_provenance
            : rawOutput.business_case_provenance || activeBciSnap?.provenance_summary || null)
        : null;

      const hydratedAssessment: PipelineAssessment = {
        ...(assessment as PipelineAssessment),
        reasoning_mode: resolvedReasoningMode,
        business_case_used: resolvedBcUsed,
        business_case_provenance: resolvedBciProv,
        bva_summary: resolvedBvaSummary
      };

      return {
        assessment: hydratedAssessment,
        padf_results: (padfRes.data || []) as PipelinePADFResult[],
        swot_results: (swotRes.data || []) as PipelineSWOTResult[],
        risks: (risksRes.data || []) as PipelineRisk[],
        strategies: (stratRes.data || []) as PipelineStrategy[],
        actions: (actRes.data || []) as PipelineAction[],
        business_case_snapshot: resolvedBcUsed ? activeBciSnap : null,
        business_case_snapshots: bciSnaps
      };
    } catch (e) {
      console.warn('getLatestAssessment network warning:', e);
      return empty;
    }
  }

  /**
   * 3b. List Immutable Business Case Snapshots for a Pipeline Opportunity
   */
  static async listBusinessCaseSnapshots(
    pipelineId: string
  ): Promise<import('../../types/pipeline').PipelineBusinessCaseSnapshotRecord[]> {
    try {
      const userId = await resolveAuthenticatedRevOSUserId();
      if (!userId || !pipelineId) return [];
      const { data, error } = await supabase
        .from('pipeline_business_case_snapshots')
        .select('*')
        .eq('pipeline_id', pipelineId)
        .order('captured_at', { ascending: false });
      if (error || !Array.isArray(data)) return [];
      return data as import('../../types/pipeline').PipelineBusinessCaseSnapshotRecord[];
    } catch {
      return [];
    }
  }

  /**
   * 4. Evidence Management: Add Single Evidence Record
   */
  static async addEvidence(evidence: Omit<PipelineEvidence, 'id' | 'created_at' | 'updated_at'>): Promise<PipelineEvidence> {
    await this.assertOwnedPipeline(evidence.pipeline_id);
    const { data, error } = await supabase
      .from('pipeline_evidence')
      .insert(evidence)
      .select()
      .single();

    if (error) {
      console.error('Error inserting pipeline_evidence:', error);
      throw error;
    }
    return data as PipelineEvidence;
  }

  /**
   * 5. Evidence Management: List Evidence for Pipeline Opportunity
   */
  static async listEvidence(pipelineId: string): Promise<PipelineEvidence[]> {
    try {
      const userId = await resolveAuthenticatedRevOSUserId();
      if (!userId) return [];
      const { data: ownedOpp } = await supabase
        .from('pipeline_opportunities')
        .select('pipeline_id')
        .eq('pipeline_id', pipelineId)
        .maybeSingle();
      if (!ownedOpp) return [];

      const { data, error } = await supabase
        .from('pipeline_evidence')
        .select('*')
        .eq('pipeline_id', pipelineId)
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('Error fetching pipeline_evidence:', error.message || error);
        return [];
      }
      return (data || []) as PipelineEvidence[];
    } catch (e) {
      console.warn('listEvidence network warning:', e);
      return [];
    }
  }

  /**
   * 6. Historical Assessment Snapshots Retrieval
   */
  static async getAssessmentSnapshots(pipelineId: string): Promise<PipelineAssessmentSnapshot[]> {
    try {
      const userId = await resolveAuthenticatedRevOSUserId();
      if (!userId) return [];
      const { data: ownedOpp } = await supabase
        .from('pipeline_opportunities')
        .select('pipeline_id')
        .eq('pipeline_id', pipelineId)
        .maybeSingle();
      if (!ownedOpp) return [];

      const { data, error } = await supabase
        .from('pipeline_assessment_snapshots')
        .select('*')
        .eq('pipeline_id', pipelineId)
        .order('snapshot_sequence', { ascending: true });

      if (error) {
        console.warn('Error fetching pipeline_assessment_snapshots:', error.message || error);
        return [];
      }
      return (data || []) as PipelineAssessmentSnapshot[];
    } catch (e) {
      console.warn('getAssessmentSnapshots network warning:', e);
      return [];
    }
  }

  /**
   * 7. Update Action Status
   */
  static async updateActionStatus(actionId: string, status: PipelineAction['action_status'], notes?: string): Promise<boolean> {
    const { data: actionRow } = await supabase
      .from('pipeline_actions')
      .select('pipeline_id')
      .eq('action_id', actionId)
      .maybeSingle();
    if (!actionRow?.pipeline_id) return false;
    await this.assertOwnedPipeline(actionRow.pipeline_id);

    const { error } = await supabase
      .from('pipeline_actions')
      .update({
        action_status: status,
        completion_notes: notes || null,
        updated_at: new Date().toISOString()
      })
      .eq('action_id', actionId);

    if (error) {
      console.error('Error updating pipeline_action status:', error);
      return false;
    }
    this.emitPortfolioUpdated();
    return true;
  }

  /**
   * 7b. Update Pipeline Opportunity Stage & Lifecycle Outcome (Closed Won / Closed Lost)
   */
  static async updatePipelineStage(
    pipelineId: string,
    updates: {
      pipeline_stage?: string;
      sales_stage?: string;
      customer_name?: string;
      opportunity_name?: string;
      deal_value?: number;
      lifecycle_status?: PipelineOpportunity['lifecycle_status'];
      closure_outcome?: {
        outcome: 'CLOSED_WON' | 'CLOSED_LOST' | 'ACTIVE';
        primary_reason?: string;
        competitor?: string;
        lessons_learned?: string;
        closed_at?: string;
      };
    }
  ): Promise<PipelineOpportunity | null> {
    await this.assertOwnedPipeline(pipelineId);
    const { data: currentRow } = await supabase
      .from('pipeline_opportunities')
      .select('metadata')
      .eq('pipeline_id', pipelineId)
      .maybeSingle();

    const mergedMetadata = {
      ...((currentRow?.metadata as Record<string, unknown>) || {}),
      ...(updates.closure_outcome ? { closure_outcome: updates.closure_outcome } : {})
    };

    const payload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
      metadata: mergedMetadata
    };

    if (updates.pipeline_stage !== undefined) payload.pipeline_stage = updates.pipeline_stage;
    if (updates.sales_stage !== undefined) payload.sales_stage = updates.sales_stage;
    if (updates.customer_name !== undefined) payload.customer_name = updates.customer_name;
    if (updates.opportunity_name !== undefined) payload.opportunity_name = updates.opportunity_name;
    if (updates.deal_value !== undefined) payload.deal_value = updates.deal_value;
    if (updates.lifecycle_status !== undefined) payload.lifecycle_status = updates.lifecycle_status;

    const { data, error } = await supabase
      .from('pipeline_opportunities')
      .update(payload)
      .eq('pipeline_id', pipelineId)
      .select()
      .maybeSingle();

    if (error) {
      console.error('Error updating pipeline_opportunity stage:', error);
      return null;
    }
    this.emitPortfolioUpdated();
    return (data as PipelineOpportunity) || null;
  }

  /**
   * 7c. Update Risk Status & Owner
   */
  static async updateRiskStatus(
    riskInstanceId: string,
    riskStatus: PipelineRisk['risk_status'],
    owner?: string
  ): Promise<boolean> {
    const { data: riskRow } = await supabase
      .from('pipeline_risks')
      .select('pipeline_id')
      .eq('risk_instance_id', riskInstanceId)
      .maybeSingle();
    if (!riskRow?.pipeline_id) return false;
    await this.assertOwnedPipeline(riskRow.pipeline_id);

    const payload: Record<string, unknown> = {
      risk_status: riskStatus,
      updated_at: new Date().toISOString()
    };
    if (owner !== undefined) {
      payload.owner = owner;
    }

    const { error } = await supabase
      .from('pipeline_risks')
      .update(payload)
      .eq('risk_instance_id', riskInstanceId);

    if (error) {
      console.error('Error updating pipeline_risk status:', error);
      return false;
    }
    return true;
  }

  /**
   * 7d. Update TOWS Strategy Status
   */
  static async updateStrategyStatus(
    strategyInstanceId: string,
    strategyStatus: PipelineStrategy['strategy_status']
  ): Promise<boolean> {
    const { data: stratRow } = await supabase
      .from('pipeline_strategies')
      .select('pipeline_id')
      .eq('strategy_instance_id', strategyInstanceId)
      .maybeSingle();
    if (!stratRow?.pipeline_id) return false;
    await this.assertOwnedPipeline(stratRow.pipeline_id);

    const { error } = await supabase
      .from('pipeline_strategies')
      .update({
        strategy_status: strategyStatus,
        updated_at: new Date().toISOString()
      })
      .eq('strategy_instance_id', strategyInstanceId);

    if (error) {
      console.error('Error updating pipeline_strategy status:', error);
      return false;
    }
    return true;
  }

  /**
   * 7e. Update Winning Strategy Execution Status inside Assessment raw_reasoning_output
   */
  static async updateWinningStrategyStatus(
    pipelineId: string,
    assessment: PipelineAssessment,
    strategyId: string,
    status: WinningStrategyExecutionStatus
  ): Promise<PipelineAssessment | null> {
    if (!pipelineId || !assessment?.assessment_id) return null;
    const currentList: PipelineWinningStrategy[] = Array.isArray(
      assessment.raw_reasoning_output?.winning_strategies
    )
      ? (assessment.raw_reasoning_output!.winning_strategies as PipelineWinningStrategy[])
      : [];

    const updatedList = currentList.map((ws) =>
      ws.strategy_id === strategyId ? { ...ws, execution_status: status } : ws
    );

    const updatedRaw = {
      ...(assessment.raw_reasoning_output || {}),
      winning_strategies: updatedList
    };

    return this.saveAssessmentResult(pipelineId, assessment.assessment_id, {
      executive_summary: assessment.executive_summary,
      raw_reasoning_output: updatedRaw
    });
  }

  /**
   * 8. Query Evidence Questions (Pure Static Frontend JSON Layers + Supabase existing_evidence)
   */
  static async queryEvidenceQuestions(
    pipelineId?: string,
    revenueMotion?: string,
    industry?: string
  ): Promise<{
    dimensions: any[];
    grouped_questions: Record<string, any[]>;
    existing_evidence: PipelineEvidence[];
  }> {
    const existingEvidence = pipelineId ? await this.listEvidence(pipelineId) : [];
    const canonicalDims = PipelineConfigService.getCanonicalPADFDimensions();
    const kbGrouped = PipelineConfigService.getEvidenceObjectsByPADF();

    const staticGrouped: Record<string, any[]> = {};
    canonicalDims.forEach(dim => {
      const kbItems = kbGrouped[dim.id] || [];
      staticGrouped[dim.id] = kbItems.map((kbObj: any) => {
        const evId = kbObj.evidenceId;
        const contextualSignals = PipelineConfigService.getContextualEvidenceSignalsForObject(
          kbObj,
          revenueMotion,
          industry
        );
        const synthesizedAnswers = PipelineConfigService.synthesizeSuggestedAnswers(
          kbObj,
          revenueMotion,
          industry
        );

        const positiveSignals = [
          ...(Array.isArray(kbObj.strongEvidenceIndicators) ? kbObj.strongEvidenceIndicators : []),
          ...contextualSignals.motionHighValueSignals,
          ...contextualSignals.industryValidationRequirements
        ];
        const negativeSignals = [
          ...(Array.isArray(kbObj.weakEvidenceIndicators) ? kbObj.weakEvidenceIndicators : []),
          ...contextualSignals.motionWeakSignals,
          ...contextualSignals.industryNegativeSignals
        ];

        return {
          ...kbObj,
          id: evId,
          dimension: dim.id,
          question: kbObj.validationQuestions?.[0] || kbObj.definition,
          positiveSignals: [...new Set(positiveSignals)],
          negativeSignals: [...new Set(negativeSignals)],
          contextualSignals,
          suggestedAnswers: synthesizedAnswers
        };
      });
    });

    return {
      dimensions: canonicalDims,
      grouped_questions: staticGrouped,
      existing_evidence: existingEvidence
    };
  }

  /**
   * 9. Submit Evidence Batch (Edge Function + Resilient Direct SQL Fallback)
   */
  static async submitEvidenceBatch(pipelineId: string, evidenceRecords: any[]): Promise<{
    status: string;
    pipeline_id: string;
    evidence_count: number;
    evidence: PipelineEvidence[];
  }> {
    await this.assertOwnedPipeline(pipelineId);
    const activeOrgId = getActiveRevOSOrganizationId();
    const { data: preOpp } = await supabase
      .from('pipeline_opportunities')
      .select('pipeline_stage')
      .eq('pipeline_id', pipelineId)
      .maybeSingle();

    const preserveStage = Boolean(
      preOpp?.pipeline_stage &&
        preOpp.pipeline_stage !== 'Active Assessment'
    );

    try {
      const { data, error } = await supabase.functions.invoke('pipeline-assessment', {
        body: {
          action: 'submit-pipeline-evidence',
          pipeline_id: pipelineId,
          pipeline_opportunity_id: pipelineId,
          evidence_records: evidenceRecords,
          ...(activeOrgId ? { organization_id: activeOrgId } : {})
        }
      });
      if (!error && data?.status === 'success') {
        if (preserveStage && preOpp?.pipeline_stage) {
          await supabase
            .from('pipeline_opportunities')
            .update({ pipeline_stage: preOpp.pipeline_stage })
            .eq('pipeline_id', pipelineId);
        }
        try {
          await this.syncEvidenceRelationships(pipelineId, (data.evidence || []) as PipelineEvidence[]);
        } catch (_relErr) {}
        return data;
      }
    } catch (err) {
      console.warn('Edge function submit-pipeline-evidence unavailable, persisting directly to Supabase:', err);
    }

    // Direct Supabase Data API fallback preserving exact SQL column contract
    const rowsToInsert = evidenceRecords.map((ev: any) => {
      const statement = String(ev.evidence_statement || ev.content || '').trim();
      const confidence = Number(ev.evidence_confidence ?? ev.confidence_score ?? 85);
      const quality: 'HIGH' | 'MEDIUM' | 'LOW' = confidence >= 80 ? 'HIGH' : confidence >= 55 ? 'MEDIUM' : 'LOW';
      const instanceId = ev.evidence_instance_id || `EVI_${pipelineId}_${ev.evidence_object_id}`;

      return {
        evidence_instance_id: instanceId,
        pipeline_id: pipelineId,
        evidence_object_id: ev.evidence_object_id,
        evidence_type: ev.evidence_type || 'customer_statement',
        evidence_statement: statement,
        source_type: ev.source_type || 'ES03_Customer_Meeting_Notes',
        source_reference: ev.source_reference || 'Pipeline Assessment Form',
        recorded_by: ev.recorded_by || 'Sales Representative',
        verification_status: ev.customer_confirmed ? 'VERIFIED' : 'UNVERIFIED',
        evidence_quality: quality,
        evidence_confidence: confidence,
        customer_confirmed: Boolean(ev.customer_confirmed),
        freshness_days: 0,
        notes: ev.notes || null,
        metadata: {
          ...(ev.metadata || {}),
          dimension_code: ev.dimension_code,
          suggested_selection: ev.suggested_selection || null
        },
        updated_at: new Date().toISOString()
      };
    });

    const objectIds = rowsToInsert.map(r => r.evidence_object_id).filter(Boolean);
    if (objectIds.length > 0) {
      await supabase
        .from('pipeline_evidence')
        .delete()
        .eq('pipeline_id', pipelineId)
        .in('evidence_object_id', objectIds);
    }

    const { data: inserted, error: insertError } = await supabase
      .from('pipeline_evidence')
      .insert(rowsToInsert)
      .select();

    if (insertError) throw insertError;

    if (!preserveStage) {
      await supabase
        .from('pipeline_opportunities')
        .update({
          updated_at: new Date().toISOString()
        })
        .eq('pipeline_id', pipelineId);
    }

    const persistedEvidence = (inserted || []) as PipelineEvidence[];
    try {
      await this.syncEvidenceRelationships(pipelineId, persistedEvidence);
    } catch (_relErr) {}

    return {
      status: 'success',
      pipeline_id: pipelineId,
      evidence_count: persistedEvidence.length,
      evidence: persistedEvidence
    };
  }

  /**
   * 10. Validate Evidence Readiness (Gemini Validation via Edge Function + Local Coverage Audit Fallback)
   */
  static async validateEvidence(pipelineId: string, evidenceRecords: any[]): Promise<{
    status: 'VALIDATED' | 'NEEDS_ATTENTION';
    ready_for_assessment: boolean;
    populated_count: number;
    total_questions: number;
    unconfirmed_count: number;
    missing_mandatory_dimensions: string[];
    dimension_coverage: Record<string, { answered: number; total: number; status: string }>;
    ai_validation_verdict: string;
  }> {
    try {
      const activeOrgId = getActiveRevOSOrganizationId();
      const { data, error } = await supabase.functions.invoke('pipeline-assessment', {
        body: {
          action: 'validate-evidence',
          pipeline_id: pipelineId,
          pipeline_opportunity_id: pipelineId,
          evidence_records: evidenceRecords,
          ...(activeOrgId ? { organization_id: activeOrgId } : {})
        }
      });
      if (!error && data && data.dimension_coverage) {
        return data;
      }
    } catch (err) {
      console.warn('Edge function validate-evidence fallback to local deterministic check:', err);
    }

    const dims = PipelineConfigService.getCanonicalPADFDimensions();
    const grouped = PipelineConfigService.getEvidenceObjectsByPADF();
    const populatedSet = new Set(
      (evidenceRecords || [])
        .filter((r: any) => String(r.evidence_statement || '').trim().length > 0)
        .map((r: any) => r.evidence_object_id)
    );

    const dimensionCoverage: Record<string, { answered: number; total: number; status: string }> = {};
    let totalQuestions = 0;
    dims.forEach(d => {
      const items = grouped[d.id] || [];
      totalQuestions += items.length;
      const answered = items.filter((i: any) => populatedSet.has(i.evidenceId)).length;
      dimensionCoverage[d.id] = {
        answered,
        total: items.length,
        status: answered === items.length ? 'COMPLETE' : answered > 0 ? 'PARTIAL' : 'MISSING'
      };
    });

    const missingMandatory = dims
      .filter(d => d.mandatory && (dimensionCoverage[d.id]?.answered || 0) === 0)
      .map(d => `${d.shortCode}: ${d.name}`);

    const unconfirmedCount = (evidenceRecords || []).filter((r: any) => !r.customer_confirmed).length;
    const ready = populatedSet.size >= 8 && missingMandatory.length === 0;

    return {
      status: ready ? 'VALIDATED' : 'NEEDS_ATTENTION',
      ready_for_assessment: ready,
      populated_count: populatedSet.size,
      total_questions: totalQuestions || 48,
      unconfirmed_count: unconfirmedCount,
      missing_mandatory_dimensions: missingMandatory,
      dimension_coverage: dimensionCoverage,
      ai_validation_verdict: ready
        ? `Validated ${populatedSet.size} of ${totalQuestions || 48} evidence points across all mandatory PADF dimensions (PA1–PA4). Ready to execute Gemini Pipeline Assessment.`
        : `Collected ${populatedSet.size} of ${totalQuestions || 48} evidence items. Mandatory dimension coverage gaps: ${missingMandatory.join(', ') || 'Populate at least 8 evidence responses across PA1–PA4'}.`
    };
  }

  /**
   * 11. Edge Function: Run Pipeline Assessment (Deterministic + Gemini Reasoning)
   * Stage 7 Enhancement: Preserves active commercial Kanban stage and syncs pipeline_evidence_relationships
   */
  static async runPipelineAssessment(pipelineId: string): Promise<any> {
    await this.assertOwnedPipeline(pipelineId);
    // Capture prior commercial stage before Edge Function executes
    const { data: preOpp } = await supabase
      .from('pipeline_opportunities')
      .select('pipeline_stage, lifecycle_status')
      .eq('pipeline_id', pipelineId)
      .maybeSingle();

    const extractErrorInfo = (rawMsg: string, httpStatus?: number, rawCode?: string) => {
      let cleanMsg = String(rawMsg || 'Pipeline Assessment execution failed.');
      let detectedCode = rawCode || 'PIPELINE_ASSESSMENT_FAILED';
      let statusNum = httpStatus || 0;

      try {
        const jsonMatch = cleanMsg.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const nested = JSON.parse(jsonMatch[0]);
          if (nested?.error) {
            cleanMsg = String(nested.error.message || cleanMsg);
            statusNum = Number(nested.error.code || statusNum) || statusNum;
            if (nested.error.status === 'UNAVAILABLE') {
              detectedCode = 'MODEL_UNAVAILABLE';
            }
          }
        }
      } catch {
        // Keep cleanMsg as-is
      }

      const lower = cleanMsg.toLowerCase();
      const isTransient =
        statusNum === 503 ||
        statusNum === 429 ||
        statusNum === 502 ||
        statusNum === 504 ||
        detectedCode === 'MODEL_UNAVAILABLE' ||
        lower.includes('high demand') ||
        lower.includes('unavailable') ||
        lower.includes('503') ||
        lower.includes('resource_exhausted') ||
        lower.includes('429');

      if (isTransient) {
        detectedCode = 'MODEL_UNAVAILABLE';
        if (cleanMsg.trim().startsWith('{') || lower.includes('spikes in demand')) {
          cleanMsg =
            'The AI assessment model is temporarily experiencing high demand (503 UNAVAILABLE). Automatic retries did not clear the spike — please wait a few seconds and click Run Assessment again.';
        }
      }

      return { cleanMsg, detectedCode, isTransient, statusNum };
    };

    const MAX_ATTEMPTS = 3;
    let data: any = null;

    const activeOrgId = getActiveRevOSOrganizationId();
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const { data: invokeData, error } = await supabase.functions.invoke('pipeline-assessment', {
        body: {
          action: 'run-pipeline-assessment',
          pipeline_id: pipelineId,
          pipeline_opportunity_id: pipelineId,
          ...(activeOrgId ? { organization_id: activeOrgId } : {})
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
        } catch {}

        const rawMsg =
          parsedErr?.error ||
          parsedErr?.message ||
          (error as any).message ||
          'Pipeline Assessment execution failed.';
        const httpStatus = (error as any)?.context?.status;
        const info = extractErrorInfo(rawMsg, httpStatus, parsedErr?.code);

        if (info.isTransient && attempt < MAX_ATTEMPTS) {
          await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
          continue;
        }

        const wrapped: any = new Error(info.cleanMsg);
        wrapped.code = info.detectedCode;
        wrapped.retryable = Boolean(parsedErr?.retryable) || info.isTransient;
        wrapped.summary_status = parsedErr?.summary_status;
        wrapped.source_category = parsedErr?.source_category;
        wrapped.httpStatus = info.statusNum || httpStatus;
        throw wrapped;
      }

      if (invokeData?.error) {
        const info = extractErrorInfo(invokeData.error, undefined, invokeData.code);
        if (info.isTransient && attempt < MAX_ATTEMPTS) {
          await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
          continue;
        }

        const wrapped: any = new Error(info.cleanMsg);
        wrapped.code = info.detectedCode;
        wrapped.retryable = Boolean(invokeData.retryable) || info.isTransient;
        wrapped.summary_status = invokeData.summary_status;
        wrapped.source_category = invokeData.source_category;
        throw wrapped;
      }

      data = invokeData;
      break;
    }

    // Preserve any real commercial Pipeline Stage so evidence intake / reassessment never overwrites it
    if (
      preOpp?.pipeline_stage &&
      !ASSESSMENT_STAGE_PLACEHOLDERS.has(preOpp.pipeline_stage)
    ) {
      await supabase
        .from('pipeline_opportunities')
        .update({ pipeline_stage: preOpp.pipeline_stage })
        .eq('pipeline_id', pipelineId);
    }

    // Materialize evidence-to-SWOT relationships cleanly for full 11-table lineage
    try {
      const evList = await this.listEvidence(pipelineId);
      await this.syncEvidenceRelationships(pipelineId, evList);
    } catch (relErr) {
      console.warn('Non-blocking warning syncing pipeline_evidence_relationships:', relErr);
    }

    return data;
  }

  /**
   * 12. Edge Function: Retrieve Assessment Result
   */
  static async retrieveAssessmentResult(pipelineId: string, assessmentId?: string): Promise<any> {
    const activeOrgId = getActiveRevOSOrganizationId();
    const { data, error } = await supabase.functions.invoke('pipeline-assessment', {
      body: {
        action: 'retrieve-assessment',
        pipeline_id: pipelineId,
        pipeline_opportunity_id: pipelineId,
        assessment_id: assessmentId,
        ...(activeOrgId ? { organization_id: activeOrgId } : {})
      }
    });
    if (error) throw error;
    return data;
  }

  /**
   * 12b. Save / Persist Full Assessment Result & Create Audit Snapshot in Supabase
   */
  static async saveAssessmentResult(
    pipelineId: string,
    assessmentId: string,
    payload: {
      executive_summary?: PipelineAssessment['executive_summary'];
      raw_reasoning_output?: PipelineAssessment['raw_reasoning_output'];
      pipeline_health?: PipelineAssessment['pipeline_health'];
      base_winability?: number;
      risk_adjusted_winability?: number;
      assessment_confidence?: number;
    }
  ): Promise<PipelineAssessment | null> {
    if (!pipelineId || !assessmentId) return null;
    await this.assertOwnedPipeline(pipelineId);
    const activeOrgId = getActiveRevOSOrganizationId();

    try {
      const { data, error } = await supabase.functions.invoke('pipeline-assessment', {
        body: {
          action: 'save-assessment-result',
          pipeline_id: pipelineId,
          assessment_id: assessmentId,
          executive_summary: payload.executive_summary,
          raw_reasoning_output: payload.raw_reasoning_output,
          ...(activeOrgId ? { organization_id: activeOrgId } : {})
        }
      });
      if (!error && data?.assessment) {
        return data.assessment as PipelineAssessment;
      }
    } catch (err) {
      console.warn('Edge function save-assessment-result unavailable, persisting directly to Supabase:', err);
    }

    const nowIso = new Date().toISOString();
    const updateBody: Record<string, unknown> = {
      updated_at: nowIso
    };
    if (payload.executive_summary) updateBody.executive_summary = payload.executive_summary;
    if (payload.raw_reasoning_output) updateBody.raw_reasoning_output = payload.raw_reasoning_output;

    const { data: updatedAssessment, error: updError } = await supabase
      .from('pipeline_assessments')
      .update(updateBody)
      .eq('assessment_id', assessmentId)
      .select()
      .maybeSingle();

    if (updError) {
      console.error('Error saving assessment result to Supabase:', updError);
      throw updError;
    }

    if (updatedAssessment) {
      const typedAssessment = updatedAssessment as PipelineAssessment;
      const { data: existingSnaps } = await supabase
        .from('pipeline_assessment_snapshots')
        .select('*')
        .eq('assessment_id', assessmentId)
        .order('created_at', { ascending: true });

      const primarySnap =
        (existingSnaps || []).find(
          (s: any) =>
            Array.isArray(s.full_snapshot_payload?.padf_results) &&
            s.full_snapshot_payload.padf_results.length > 0
        ) || existingSnaps?.[0];

      let currentPadfRows: any[] = primarySnap?.full_snapshot_payload?.padf_results || [];
      if (currentPadfRows.length === 0) {
        const { data: dbPadfRows } = await supabase
          .from('pipeline_padf_results')
          .select('dimension_id, dimension_name, dimension_score, assessment_state')
          .eq('assessment_id', assessmentId);
        currentPadfRows = dbPadfRows || [];
      }

      const trimmedPayload = {
        assessment: {
          assessment_id: typedAssessment.assessment_id,
          pipeline_id: typedAssessment.pipeline_id,
          assessment_sequence: typedAssessment.assessment_sequence,
          assessment_status: typedAssessment.assessment_status,
          trigger_type: typedAssessment.trigger_type,
          base_winability: typedAssessment.base_winability,
          risk_adjusted_winability: typedAssessment.risk_adjusted_winability,
          pipeline_health: typedAssessment.pipeline_health,
          assessment_confidence: typedAssessment.assessment_confidence,
          configuration_version: typedAssessment.configuration_version,
          evidence_kb_version: typedAssessment.evidence_kb_version,
          rules_version: typedAssessment.rules_version,
          reasoning_prompt_version: typedAssessment.reasoning_prompt_version,
          reasoning_mode:
            typedAssessment.reasoning_mode ||
            (typedAssessment.raw_reasoning_output?.reasoning_mode as any) ||
            'standard',
          business_case_used: Boolean(
            typedAssessment.business_case_used ||
              typedAssessment.raw_reasoning_output?.business_case_used
          ),
          business_case_provenance:
            typedAssessment.business_case_provenance ||
            (typedAssessment.raw_reasoning_output?.business_case_provenance as any) ||
            null,
          ...(typedAssessment.business_case_used &&
          (typedAssessment.bva_summary || typedAssessment.raw_reasoning_output?.bva_summary)
            ? {
                bva_summary:
                  typedAssessment.bva_summary ||
                  (typedAssessment.raw_reasoning_output?.bva_summary as any)
              }
            : {}),
          opportunity_source_category:
            typedAssessment.opportunity_source_category ||
            typedAssessment.raw_reasoning_output?.initial_intelligence_provenance?.opportunity_source_category ||
            null,
          initial_intelligence_source_type:
            typedAssessment.initial_intelligence_source_type ||
            typedAssessment.raw_reasoning_output?.initial_intelligence_provenance?.initial_intelligence_source_type ||
            null,
          initial_intelligence_summary_version:
            typedAssessment.initial_intelligence_summary_version ??
            typedAssessment.raw_reasoning_output?.initial_intelligence_provenance?.summary_version ??
            null,
          initial_intelligence_provenance:
            typedAssessment.initial_intelligence_provenance ||
            typedAssessment.raw_reasoning_output?.initial_intelligence_provenance ||
            null,
          completed_at: typedAssessment.completed_at,
          updated_at: nowIso
        },
        padf_results: currentPadfRows.map((pr: any) => ({
          dimension_id: pr.dimension_id,
          dimension_name: pr.dimension_name,
          dimension_score: pr.dimension_score,
          assessment_state: pr.assessment_state
        }))
      };

      if (primarySnap) {
        await supabase
          .from('pipeline_assessment_snapshots')
          .update({
            snapshot_timestamp: nowIso,
            full_snapshot_payload: trimmedPayload
          })
          .eq('snapshot_id', primarySnap.snapshot_id);

        const extraSnapIds = (existingSnaps || [])
          .filter((s: any) => s.snapshot_id !== primarySnap.snapshot_id)
          .map((s: any) => s.snapshot_id);
        if (extraSnapIds.length > 0) {
          await supabase
            .from('pipeline_assessment_snapshots')
            .delete()
            .in('snapshot_id', extraSnapIds);
        }
      } else {
        await supabase.from('pipeline_assessment_snapshots').insert({
          snapshot_id: `SNAP_${assessmentId}`,
          pipeline_id: pipelineId,
          assessment_id: assessmentId,
          snapshot_sequence: typedAssessment.assessment_sequence || 1,
          snapshot_timestamp: nowIso,
          full_snapshot_payload: trimmedPayload
        });
      }
    }

    this.emitPortfolioUpdated();
    return (updatedAssessment as PipelineAssessment) || null;
  }

  /**
   * 13. Stage 7: Revalidate Upstream PADIF Inheritance Record
   */
  static async revalidateInheritance(
    inheritanceId: string,
    status: PipelineInheritance['validation_status'] = 'VALIDATED',
    notes?: string
  ): Promise<PipelineInheritance | null> {
    const { data: inhRow } = await supabase
      .from('pipeline_inheritance')
      .select('pipeline_id')
      .eq('inheritance_id', inheritanceId)
      .maybeSingle();
    if (!inhRow?.pipeline_id) return null;
    await this.assertOwnedPipeline(inhRow.pipeline_id);

    const { data, error } = await supabase
      .from('pipeline_inheritance')
      .update({
        validation_status: status,
        revalidated_at: new Date().toISOString(),
        notes: notes || 'Revalidated by Deal Owner during Pipeline Governance Audit',
        updated_at: new Date().toISOString()
      })
      .eq('inheritance_id', inheritanceId)
      .select()
      .maybeSingle();

    if (error) {
      console.error('Error revalidating pipeline_inheritance:', error);
      return null;
    }
    return (data as PipelineInheritance) || null;
  }

  /**
   * 14. Stage 7: List & Sync Evidence Relationships (pipeline_evidence_relationships)
   */
  static async listEvidenceRelationships(pipelineId: string): Promise<PipelineEvidenceRelationship[]> {
    const userId = await resolveAuthenticatedRevOSUserId();
    if (!userId) return [];
    const { data: ownedOpp } = await supabase
      .from('pipeline_opportunities')
      .select('pipeline_id')
      .eq('pipeline_id', pipelineId)
      .maybeSingle();
    if (!ownedOpp) return [];

    const { data, error } = await supabase
      .from('pipeline_evidence_relationships')
      .select('*')
      .eq('pipeline_id', pipelineId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching pipeline_evidence_relationships:', error);
      return [];
    }
    return (data || []) as PipelineEvidenceRelationship[];
  }

  static async syncEvidenceRelationships(
    pipelineId: string,
    evidenceList: PipelineEvidence[]
  ): Promise<PipelineEvidenceRelationship[]> {
    if (!evidenceList || evidenceList.length === 0) return [];
    await this.assertOwnedPipeline(pipelineId);

    const allKbObjs = PipelineConfigService.getAllEvidenceObjects();
    const kbDimMap = new Map<string, string>();
    allKbObjs.forEach((obj: any) => {
      if (obj.evidenceId) {
        kbDimMap.set(
          obj.evidenceId,
          PipelineConfigService.normalizePADFDimensionId(obj.primaryPADFDimension || 'PA1')
        );
      }
    });

    const relRows: Array<Omit<PipelineEvidenceRelationship, 'id' | 'created_at'>> = [];

    evidenceList.forEach((ev) => {
      if (!ev.evidence_object_id) return;
      const approvedMappings = PipelineConfigService.getMappingsForEvidenceObject(ev.evidence_object_id);
      const primaryDim =
        kbDimMap.get(ev.evidence_object_id) ||
        PipelineConfigService.normalizePADFDimensionId(
          String((ev.metadata as any)?.dimension_code || 'PA1')
        );

      const lowerStmt = (ev.evidence_statement || '').toLowerCase();
      const conf = Number(ev.evidence_confidence ?? 70);

      let runtimeRel: RuntimeRelationshipType = 'CONTEXTUALIZES';
      let runtimePol: RuntimePolarityType = 'NEUTRAL';

      if (lowerStmt.includes('gap') || lowerStmt.includes('unknown') || lowerStmt.includes('not yet') || conf <= 40) {
        runtimeRel = 'GAP_SIGNAL';
        runtimePol = 'NEGATIVE';
      } else if (lowerStmt.includes('rejected') || lowerStmt.includes('veto') || lowerStmt.includes('competitor') || conf < 55) {
        runtimeRel = 'CONTRADICTS';
        runtimePol = 'NEGATIVE';
      } else if (ev.customer_confirmed || conf >= 75) {
        runtimeRel = 'SUPPORTS';
        runtimePol = 'POSITIVE';
      } else {
        runtimeRel = 'QUALIFIES';
        runtimePol = 'MIXED';
      }

      if (approvedMappings.length > 0) {
        approvedMappings.forEach((m) => {
          relRows.push({
            relationship_id: `REL_${pipelineId}_${ev.evidence_object_id}_${m.factorId}`,
            evidence_instance_id: ev.evidence_instance_id,
            pipeline_id: pipelineId,
            target_factor_id: m.factorId,
            target_dimension_id: primaryDim,
            mapping_source: `EvidenceKB_v1.1:${m.mappingId}`,
            mapping_relevance: m.mappingStrength,
            runtime_relationship: runtimeRel,
            runtime_polarity: runtimePol,
            runtime_interpretation: `${ev.customer_confirmed ? 'Confirmed' : 'Unconfirmed'} (${conf}% KB confidence) via ${ev.source_type}`
          });
        });
      } else {
        // Explicit PADF dimension link even when factor mapping is intentionally unmapped
        relRows.push({
          relationship_id: `REL_${pipelineId}_${ev.evidence_object_id}_${primaryDim}`,
          evidence_instance_id: ev.evidence_instance_id,
          pipeline_id: pipelineId,
          target_factor_id: undefined,
          target_dimension_id: primaryDim,
          mapping_source: 'PADF_Dimension_Registry',
          mapping_relevance: 'DIRECT',
          runtime_relationship: runtimeRel,
          runtime_polarity: runtimePol,
          runtime_interpretation: `${ev.customer_confirmed ? 'Confirmed' : 'Unconfirmed'} (${conf}% KB confidence)`
        });
      }
    });

    if (relRows.length === 0) return [];

    await supabase.from('pipeline_evidence_relationships').delete().eq('pipeline_id', pipelineId);
    const { data, error } = await supabase
      .from('pipeline_evidence_relationships')
      .insert(relRows)
      .select();

    if (error) {
      console.error('Error syncing pipeline_evidence_relationships:', error);
      return [];
    }
    return (data || []) as PipelineEvidenceRelationship[];
  }

  /**
   * 15. Stage 7: Continuous Monitoring & Material Change Reassessment Audit
   */
  static evaluateReassessmentNeeds(params: {
    opportunity: PipelineOpportunity;
    inheritance: PipelineInheritance | null;
    assessment: PipelineAssessment | null;
    evidence: PipelineEvidence[];
    risks: PipelineRisk[];
    actions: PipelineAction[];
  }): {
    reassessmentRequired: boolean;
    reasons: string[];
    staleEvidenceIds: string[];
    updatedEvidenceCount: number;
    updatedRiskCount: number;
    updatedActionCount: number;
    unconfirmedEvidenceCount: number;
  } {
    const { inheritance, assessment, evidence, risks, actions } = params;
    const reasons: string[] = [];

    const nowMs = Date.now();
    const staleThresholdMs = 30 * 24 * 60 * 60 * 1000;
    const staleEvidenceIds = evidence
      .filter((ev) => {
        if (ev.verification_status === 'STALE') return true;
        const ts = ev.updated_at || ev.created_at;
        return ts ? nowMs - new Date(ts).getTime() > staleThresholdMs : false;
      })
      .map((ev) => ev.evidence_instance_id);

    const unconfirmedEvidenceCount = evidence.filter((ev) => !ev.customer_confirmed).length;

    if (!assessment) {
      return {
        reassessmentRequired: evidence.length > 0,
        reasons: evidence.length > 0 ? ['Evidence collected — initial Pipeline Assessment has not been run yet.'] : [],
        staleEvidenceIds,
        updatedEvidenceCount: evidence.length,
        updatedRiskCount: 0,
        updatedActionCount: 0,
        unconfirmedEvidenceCount
      };
    }

    const assessTimeMs = new Date(assessment.completed_at || assessment.created_at || 0).getTime();

    const updatedEvidenceCount = evidence.filter((ev) => {
      const ts = new Date(ev.updated_at || ev.created_at || 0).getTime();
      return ts > assessTimeMs + 5000;
    }).length;

    const updatedRiskCount = risks.filter((r) => {
      const ts = new Date(r.updated_at || r.created_at || 0).getTime();
      return ts > assessTimeMs + 5000;
    }).length;

    const updatedActionCount = actions.filter((a) => {
      const ts = new Date(a.updated_at || a.created_at || 0).getTime();
      return ts > assessTimeMs + 5000;
    }).length;

    if (updatedEvidenceCount > 0) {
      reasons.push(`${updatedEvidenceCount} evidence record(s) added or updated since Assessment #${assessment.assessment_sequence}.`);
    }
    if (updatedRiskCount > 0) {
      reasons.push(`${updatedRiskCount} formal risk status/mitigation change(s) logged since last assessment.`);
    }
    if (updatedActionCount > 0) {
      reasons.push(`${updatedActionCount} execution action(s) progressed since last assessment.`);
    }
    if (staleEvidenceIds.length > 0) {
      reasons.push(`${staleEvidenceIds.length} evidence item(s) exceed 30-day freshness threshold.`);
    }
    if (inheritance?.validation_status === 'REQUIRES_REVALIDATION') {
      reasons.push('Upstream PADIF qualification context requires owner revalidation.');
    }

    return {
      reassessmentRequired: reasons.length > 0,
      reasons,
      staleEvidenceIds,
      updatedEvidenceCount,
      updatedRiskCount,
      updatedActionCount,
      unconfirmedEvidenceCount
    };
  }

  /**
   * 16. Isolated Opportunity Handover Detail (PADIF v1.0) Persistence & Read-Only Upstream Hydration
   * Reads upstream Opportunity Qualification records strictly read-only and persists the
   * Opportunity Handover Detail payload exclusively inside `pipeline_opportunity_handover_details`.
   */
  static async getOpportunityHandoverDetail(
    pipelineId: string
  ): Promise<PipelineOpportunityHandoverDetail | null> {
    if (!pipelineId) return null;
    const userId = await resolveAuthenticatedRevOSUserId();
    if (!userId) return null;

    const { data: ownedOpp } = await supabase
      .from('pipeline_opportunities')
      .select('pipeline_id')
      .eq('pipeline_id', pipelineId)
      .maybeSingle();
    if (!ownedOpp) return null;

    try {
      const { data, error } = await supabase
        .from('pipeline_opportunity_handover_details')
        .select('*')
        .eq('pipeline_id', pipelineId)
        .maybeSingle();

      if (!error && data) {
        return {
          ...(data as PipelineOpportunityHandoverDetail),
          persisted_in_db: true
        };
      }
    } catch (e) {
      console.warn('pipeline_opportunity_handover_details read note:', e);
    }

    if (typeof window !== 'undefined') {
      try {
        const cached = getScopedStorageItem(`pipeline_handover_detail_${pipelineId}`, userId);
        if (cached) {
          return {
            ...(JSON.parse(cached) as PipelineOpportunityHandoverDetail),
            persisted_in_db: false
          };
        }
      } catch {}
    }

    return null;
  }

  static async getOrSyncOpportunityHandoverDetail(
    opportunity: PipelineOpportunity,
    inheritance?: PipelineInheritance | null,
    forceRefresh = false
  ): Promise<PipelineOpportunityHandoverDetail> {
    const userId = await this.assertOwnedPipeline(opportunity.pipeline_id, 'view');
    const existing = await this.getOpportunityHandoverDetail(opportunity.pipeline_id);
    const isCreatedSource = isCreatedOpportunitySource({
      opportunity,
      handoverDetail: existing
    });

    if (isCreatedSource) {
      if (existing) {
        return existing;
      }
      const createdCtx =
        (opportunity.initial_context as CreatedOpportunityContextPayload | undefined) ||
        ((opportunity.metadata as any)?.initial_context as CreatedOpportunityContextPayload | undefined);
      return {
        pipeline_id: opportunity.pipeline_id,
        source: 'Created',
        source_module: 'RevOS_Pipeline_Direct_Creation',
        framework_version: 'DIRECT_CREATION_v1.0',
        handover_lifecycle_state: 'CREATED',
        industry: opportunity.industry_name || null,
        industry_id: opportunity.industry_id || null,
        revenue_motion: opportunity.revenue_motion_name || null,
        revenue_motion_id: opportunity.revenue_motion_id || null,
        initial_opportunity_context: createdCtx,
        summary_status: 'NOT_GENERATED',
        padif_package: {},
        qualification_continuity: {} as OpportunityHandoverQualificationContinuity,
        canonical_classification: {} as OpportunityHandoverCanonicalClassification,
        upstream_handover_risks: {} as OpportunityHandoverUpstreamRisks,
        persisted_in_db: false
      };
    }

    const isObservedSupportingMode =
      (existing?.padif_package as any)?.evidence_source_mode === 'observed_supporting_evidence';
    const isImportedArchiveOpp =
      opportunity.source_system === 'RevOS_Pipeline_Archive_Import' ||
      Boolean((opportunity.metadata as any)?.imported_archive);
    if (
      existing &&
      !forceRefresh &&
      (isObservedSupportingMode || isImportedArchiveOpp) &&
      existing.qualification_continuity &&
      existing.canonical_classification &&
      existing.upstream_handover_risks
    ) {
      return existing;
    }

    if (existing && isImportedArchiveOpp && !opportunity.opportunity_id && !opportunity.lead_id) {
      return existing;
    }

    const oppId =
      opportunity.opportunity_id ||
      inheritance?.opportunity_id ||
      (opportunity.metadata as any)?.original_opportunity_id ||
      '';
    const leadId =
      opportunity.lead_id ||
      inheritance?.lead_id ||
      (opportunity.metadata as any)?.original_lead_id ||
      '';

    const emptySingle = Promise.resolve({ data: null });
    const emptyList = Promise.resolve({ data: [] });

    // Read upstream Opportunity Qualification intelligence strictly read-only via RLS
    const [oppRes, formRes, sessionRes, handoverRes, historyRes, leadRes] =
      await Promise.all([
        isValidUuid(oppId)
          ? supabase.from('opportunities').select('*').eq('id', oppId).maybeSingle()
          : emptySingle,
        isValidUuid(oppId)
          ? supabase.from('opportunity_form_records').select('*').eq('opportunity_id', oppId).maybeSingle()
          : emptySingle,
        isValidUuid(oppId)
          ? supabase
              .from('opportunity_qualification_sessions')
              .select('*')
              .eq('opportunity_id', oppId)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle()
          : emptySingle,
        isValidUuid(oppId)
          ? supabase
              .from('opportunity_sql_handover_details')
              .select('*')
              .eq('opportunity_id', oppId)
              .maybeSingle()
          : emptySingle,
        isValidUuid(oppId)
          ? supabase
              .from('opportunity_qualification_history')
              .select('*')
              .eq('opportunity_id', oppId)
              .order('created_at', { ascending: false })
              .limit(10)
          : emptyList,
        isValidUuid(leadId)
          ? supabase.from('mql_leads').select('*').eq('id', leadId).maybeSingle()
          : emptySingle
      ]);

    const upstreamOpp: any = oppRes.data || {};
    const formRecord: any = formRes.data || {};
    const session: any = sessionRes.data || {};
    const sqlHandover: any = handoverRes.data || {};
    const leadRow: any = leadRes.data || {};
    let oqResult: any = null;

    if (session?.id && isValidUuid(session.id)) {
      const { data: resBySession } = await supabase
        .from('opportunity_qualification_results')
        .select('*')
        .eq('session_id', session.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (resBySession) oqResult = resBySession;
    }

    if (!oqResult && typeof window !== 'undefined' && oppId) {
      try {
        const cachedOq = getScopedStorageItem(`oq_result_${oppId}`, userId);
        if (cachedOq) {
          oqResult = JSON.parse(cachedOq);
        }
      } catch {}
    }

    const inhPayload = (inheritance?.inherited_payload || {}) as any;
    const inhOq = inhPayload.opportunity_qualification || {};
    const inhLead = inhPayload.upstream_lead || {};
    const sqlQip = session?.sql_inheritance_data || sqlHandover?.sql_qip_package || inhPayload.sql_qip_package || {};

    let oppDesc: any = {};
    if (upstreamOpp?.description && typeof upstreamOpp.description === 'string' && upstreamOpp.description.trim().startsWith('{')) {
      try {
        oppDesc = JSON.parse(upstreamOpp.description);
      } catch {}
    }

    // --- Build Section 1: Qualification Continuity (I3 + I4) ---
    const finalDecisionSum = oqResult?.final_decision?.qualification_summary || {};
    const rawDimList: any[] = Array.isArray(oqResult?.dimension_results)
      ? oqResult.dimension_results
      : Array.isArray(inhOq.dimension_results)
        ? inhOq.dimension_results
        : [];

    const qDecision =
      oqResult?.qualification_status ||
      finalDecisionSum.qualification_status ||
      session?.qualification_status ||
      inheritance?.qualification_decision ||
      inhOq.qualification_status ||
      'QUALIFIED';

    const qScore = Number(
      oqResult?.overall_score ??
        finalDecisionSum.overall_score ??
        session?.overall_score ??
        inheritance?.qualification_score ??
        inhOq.overall_score ??
        82
    );

    const qConfidence = Number(
      oqResult?.confidence_score ??
        finalDecisionSum.confidence_score ??
        session?.confidence_score ??
        inheritance?.qualification_confidence ??
        inhOq.confidence_score ??
        85
    );

    const qDate =
      oqResult?.created_at ||
      session?.updated_at ||
      inheritance?.inherited_at ||
      opportunity.created_at ||
      new Date().toISOString();

    const lifecycleState: PipelineOpportunityHandoverDetail['handover_lifecycle_state'] =
      existing?.handover_lifecycle_state === 'REVALIDATED' || inheritance?.validation_status === 'VALIDATED' && existing?.revalidated_at
        ? 'REVALIDATED'
        : 'INHERITED';

    const oqDimensionResults = rawDimList.map((d: any, idx: number) => ({
      dimension_code: d.dimension_code || d.code || `OQ-D${idx + 1}`,
      dimension_name: d.dimension_name || d.name || `Qualification Dimension ${idx + 1}`,
      score: Number(d.score ?? 75),
      confidence: Number(d.confidence ?? qConfidence),
      assessment: d.assessment || d.status || (Number(d.score ?? 75) >= 75 ? 'Strong' : 'Moderate'),
      evidence_strength: d.evidence_strength || 'Direct Evidence',
      ai_reasoning: d.ai_reasoning || d.assessment_summary || d.summary || 'Evaluated in Opportunity Qualification.',
      key_evidence: d.key_evidence || '',
      evidence_gaps: d.evidence_gaps || ''
    }));

    const qHistory = ((historyRes.data || []) as any[]).map((h: any) => ({
      event: h.event_name || 'Opportunity Qualification Evaluation',
      date: h.created_at ? new Date(h.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Recorded',
      status: h.qualification_status || qDecision,
      score: Number(h.score ?? qScore),
      confidence: `${Number(h.confidence ?? qConfidence)}%`,
      user: h.user_name || opportunity.opportunity_owner || 'Sales Representative'
    }));

    const qualificationContinuity: OpportunityHandoverQualificationContinuity = {
      qualification_decision: qDecision,
      qualification_score: qScore,
      qualification_confidence: qConfidence,
      qualification_date: qDate,
      qualified_by: 'RevOS Opportunity Qualification Engine',
      qualification_model_version:
        oqResult?.configuration_versions?.rules_version ||
        oqResult?.configuration_versions?.qualification_rules_version ||
        'OQ Rules v3.0',
      framework_version: 'PADIF_v1.0',
      lifecycle_state:
        existing?.handover_lifecycle_state && existing.handover_lifecycle_state !== 'CREATED'
          ? existing.handover_lifecycle_state
          : 'INHERITED',
      health_indicator: finalDecisionSum.health_indicator || (qScore >= 75 ? 'Strong' : 'Moderate'),
      opportunity_readiness: finalDecisionSum.opportunity_readiness || 'Pipeline Ready',
      narrative_summary:
        oqResult?.qualification_explanation ||
        finalDecisionSum.summary ||
        inhOq.explanation ||
        sqlQip?.sql_summary?.narrative_summary ||
        'Validated Opportunity Qualification state inherited under PADIF v1.0 as baseline intelligence for Pipeline Assessment.',
      primary_reason:
        finalDecisionSum.primary_reason ||
        inhPayload.handover_notes ||
        formRecord?.strategic_note ||
        'Qualification thresholds satisfied across commercial legitimacy, stakeholder commitment, and solution fit.',
      promotion_recommendation:
        oqResult?.final_decision?.opportunity_promotion_recommendation || {
          should_promote: true,
          decision: 'YES',
          recommendation_rationale:
            'Opportunity passed upstream qualification gate and initialized its Pipeline Assessment Baseline Snapshot.'
        },
      oq_dimension_results: oqDimensionResults,
      non_inherited_truths: [
        'Prior win probability is NOT inherited — calculated fresh by PADF v1.1',
        'Current pipeline health & closeability must be verified with new pipeline evidence',
        'Upstream AI rationale is contextual intelligence (I3), never ground-truth evidence',
        'Qualification scores & decisions remain historically immutable in OQ'
      ],
      qualification_history: qHistory
    };

    // --- Build Section 2: Canonical Classification (I1 Context + PADIF -> PADF Mapping) ---
    const contacts: Array<{ name: string; title?: string; role?: string }> = [];
    if (leadRow?.first_name || inhLead?.contact_name) {
      contacts.push({
        name: leadRow?.first_name
          ? `${leadRow.first_name} ${leadRow.last_name || ''}`.trim()
          : inhLead.contact_name,
        title: leadRow?.job_title || inhLead?.job_title || 'Primary Stakeholder',
        role: 'Lead Origin Contact'
      });
    }
    const sqlContacts = sqlHandover?.stakeholder_context?.known_contacts || sqlQip?.stakeholder_context?.known_contacts;
    if (Array.isArray(sqlContacts)) {
      sqlContacts.forEach((c: any) => {
        if (c?.name && !contacts.some((x) => x.name === c.name)) {
          contacts.push({ name: c.name, title: c.title, role: c.influence });
        }
      });
    }

    const matchOqDims = (keywords: string[]) =>
      oqDimensionResults.filter((d) =>
        keywords.some((k) => `${d.dimension_name} ${d.dimension_code}`.toLowerCase().includes(k))
      );

    const padfDefinitions: Array<{
      code: string;
      name: string;
      scope: string;
      keywords: string[];
    }> = [
      {
        code: 'PA1',
        name: 'Customer Value & Urgency',
        scope: 'Business problem, pain, quantified impact, strategic initiative & urgency',
        keywords: ['problem', 'pain', 'value', 'metric', 'urgency']
      },
      {
        code: 'PA2',
        name: 'Buying Center & Influence',
        scope: 'Known stakeholders, economic buyer, champion & committee engagement',
        keywords: ['stakeholder', 'champion', 'buyer', 'alignment']
      },
      {
        code: 'PA3',
        name: 'Buying Process & Decision Control',
        scope: 'Decision criteria, procurement milestones, paper process & timeline',
        keywords: ['process', 'criteria', 'buying', 'governance']
      },
      {
        code: 'PA4',
        name: 'Solution & Value Proposition',
        scope: 'Customer requirements, solution fit & technical integration context',
        keywords: ['solution', 'fit', 'technical', 'scope']
      },
      {
        code: 'PA5',
        name: 'Competitive Position',
        scope: 'Competitors, incumbent baseline, differentiation & status quo friction',
        keywords: ['compet', 'different', 'position']
      },
      {
        code: 'PA6',
        name: 'Commercial & Deal Structure',
        scope: 'Budget envelope, deal value, ROI case & procurement structure',
        keywords: ['commercial', 'budget', 'value', 'roi']
      },
      {
        code: 'PA7',
        name: 'Sales Execution & Deal Readiness',
        scope: 'Qualification activities, workshops, POC readiness & multi-threading',
        keywords: ['readiness', 'execution', 'solution', 'engagement']
      },
      {
        code: 'PA8',
        name: 'Momentum, Risk & Closeability',
        scope: 'Qualification confidence, risk exposure, timeline & closeability blockers',
        keywords: ['momentum', 'risk', 'timeline', 'close']
      }
    ];

    const padfDimensionMapping: PADIFDimensionMappingItem[] = padfDefinitions.map((def) => {
      const matched = matchOqDims(def.keywords);
      const signals: string[] = matched.map(
        (m) => `${m.dimension_code} (${m.score}/100): ${m.ai_reasoning}`
      );
      if (def.code === 'PA1' && sqlHandover?.business_context?.business_problem && signals.length === 0) {
        signals.push(sqlHandover.business_context.business_problem);
      }
      if (def.code === 'PA6' && opportunity.deal_value > 0 && signals.length === 0) {
        signals.push(`Estimated commercial value: ${opportunity.currency || 'USD'} $${opportunity.deal_value.toLocaleString('en-US')}`);
      }
      return {
        padf_code: def.code,
        padf_dimension_name: def.name,
        padif_mapping_scope: def.scope,
        inherited_baseline_signals:
          signals.length > 0
            ? signals.slice(0, 2)
            : ['Baseline metadata mapped; capture current Pipeline Assessment evidence to score.'],
        upstream_source_dimensions: matched.map((m) => m.dimension_code),
        baseline_status:
          matched.length > 0
            ? 'Inherited Baseline'
            : signals.length > 0
              ? 'Partial Signal'
              : 'Requires Verification'
      };
    });

    const canonicalClassification: OpportunityHandoverCanonicalClassification = {
      opportunity_identity: {
        opportunity_id: oppId || opportunity.pipeline_id,
        pipeline_id: opportunity.pipeline_id,
        opportunity_name: opportunity.opportunity_name,
        account_name: opportunity.customer_name,
        contacts,
        opportunity_owner:
          formRecord?.opportunity_owner || oppDesc?.opportunity_owner || opportunity.opportunity_owner || 'Senior Enterprise AE',
        creation_date: upstreamOpp?.created_at || opportunity.created_at || new Date().toISOString(),
        qualification_date: qDate
      },
      commercial_context: {
        canonical_revenue_motion_id: opportunity.revenue_motion_id,
        revenue_motion_name: opportunity.revenue_motion_name,
        canonical_industry_id: opportunity.industry_id,
        industry_name: opportunity.industry_name,
        geography_region:
          leadRow?.location || sqlHandover?.customer_context?.location || sqlQip?.customer_context?.location || 'North America',
        estimated_value: opportunity.deal_value || 0,
        currency: opportunity.currency || 'USD',
        expected_close_date:
          formRecord?.expected_close_date || oppDesc?.expected_close_date || opportunity.expected_close_date || 'Not Set'
      },
      lifecycle_context: {
        current_opportunity_stage: formRecord?.opportunity_stage || opportunity.sales_stage || 'Validated Opportunity',
        pipeline_stage: formRecord?.pipeline_stage || opportunity.pipeline_stage || 'Qualification',
        source_system: opportunity.source_system || 'RevOS_Opportunity_Qualification',
        lead_origin: leadId || 'Direct',
        sql_origin: sqlHandover?.id || session?.id || 'SQL_Handover'
      },
      configuration_context: {
        revenue_motion_config_id: opportunity.revenue_motion_id,
        industry_config_id: opportunity.industry_id,
        qualification_framework_version: qualificationContinuity.qualification_model_version,
        assessment_framework_version: 'PADF_v1.1',
        inheritance_framework_version: 'PADIF_v1.0'
      },
      padf_dimension_mapping: padfDimensionMapping
    };

    // --- Build Section 3: Upstream Handover & Risks (I2 Observed Supporting Evidence from OQ Result + Risks + Gaps + Actions) ---
    const nowMs = Date.now();
    const rawEvAudits: any[] = Array.isArray(oqResult?.final_decision?.evidence_assessments)
      ? oqResult.final_decision.evidence_assessments
      : Array.isArray(oqResult?.evidence_assessments)
        ? oqResult.evidence_assessments
        : [];

    const observedSupportingItems = rawEvAudits
      .filter((ev: any) => {
        const score = typeof ev.signal_score === 'number' ? ev.signal_score : 50;
        const hasPositiveTag =
          Array.isArray(ev.tags) && ev.tags.some((t: any) => t.type === 'positive');
        return ev.matched_type === 'positive' || score >= 75 || hasPositiveTag;
      })
      .slice(0, 6);

    const validatedEvidence: PADIFEvidenceProvenanceItem[] = observedSupportingItems.map(
      (ev: any, idx: number) => {
        const dimCode =
          ev.dimension_code ||
          (typeof ev.evidence_object_id === 'string' && ev.evidence_object_id.includes('_OQ')
            ? ev.evidence_object_id.split('_').find((part: string) => part.startsWith('OQ'))
            : 'OQ01') ||
          'OQ01';
        const score = typeof ev.signal_score === 'number' ? ev.signal_score : 80;
        const freshnessDays = Math.max(
          0,
          Math.floor((nowMs - new Date(qDate).getTime()) / (1000 * 60 * 60 * 24))
        );
        return {
          evidence_id: ev.evidence_object_id || ev.evidence_id || `EV0${idx + 1}`,
          evidence_type: 'Observed Supporting Evidence',
          dimension_code: dimCode,
          question_text:
            ev.evidence_name || ev.question_text || ev.question || 'Qualification Evidence Finding',
          evidence_value:
            ev.identification_assessment ||
            ev.ai_reasoning ||
            ev.explanation ||
            'Semantic alignment validated against target indicators.',
          source_module: 'Opportunity Qualification (Observed Supporting Evidence)',
          source_assessment: session?.id || 'OQ Assessment',
          source_user:
            ev.evidence_source || canonicalClassification.opportunity_identity.opportunity_owner,
          captured_at: qDate,
          validated_at: qDate,
          confidence: score >= 75 ? 'High' : 'Medium',
          evidence_status:
            existing?.handover_lifecycle_state === 'REVALIDATED' ? 'Revalidated' : 'Validated',
          freshness_days: freshnessDays
        };
      }
    );

    const rawRisks: any[] = Array.isArray(oqResult?.risks)
      ? oqResult.risks
      : Array.isArray(inhOq.risks)
        ? inhOq.risks
        : [];
    const normalizedRisks: Array<{
      category: string;
      risk_name: string;
      severity: string;
      description: string;
    }> = [];

    rawRisks.forEach((r: any) => {
      if (Array.isArray(r.risks) && r.risks.length > 0) {
        r.risks.forEach((desc: string) => {
          normalizedRisks.push({
            category: r.category || 'Qualification Risk',
            risk_name: r.risk_name || r.category || 'Upstream Qualification Risk',
            severity: r.severity || 'Medium',
            description: desc
          });
        });
      } else {
        normalizedRisks.push({
          category: r.category || 'Qualification Risk',
          risk_name: r.risk_name || r.category || 'Upstream Qualification Risk',
          severity: r.severity || 'Medium',
          description: r.risk_description || r.description || r.risk || 'Risk identified during Opportunity Qualification.'
        });
      }
    });

    const evidenceGaps: string[] = [];
    oqDimensionResults.forEach((d) => {
      if (d.evidence_gaps && String(d.evidence_gaps).trim() && !String(d.evidence_gaps).toLowerCase().includes('none')) {
        evidenceGaps.push(`${d.dimension_code}: ${d.evidence_gaps}`);
      }
    });
    const handoverGaps = sqlHandover?.qualification_risks?.missing_information;
    if (Array.isArray(handoverGaps)) {
      handoverGaps.forEach((g: string) => {
        if (g && !evidenceGaps.includes(g)) evidenceGaps.push(g);
      });
    }

    const confidenceLimitations: string[] = Array.isArray(sqlHandover?.qualification_risks?.confidence_limitations)
      ? sqlHandover.qualification_risks.confidence_limitations
      : [
          'Inherited qualification evidence acts as baseline until confirmed in live Pipeline Assessment interactions.',
          'Deal execution & competitive risks require current buyer validation.'
        ];

    const rawActions: any[] = Array.isArray(oqResult?.recommended_actions)
      ? oqResult.recommended_actions
      : Array.isArray(inhOq.recommended_actions)
        ? inhOq.recommended_actions
        : [];
    const recommendedActions = rawActions.map((rc: any) => ({
      priority: rc.priority || 'High',
      action: rc.action || rc.recommendation || 'Verify stakeholder buying process & decision governance',
      related_dimension: rc.related_dimension || rc.dimension_id || 'Buying Process & Governance',
      expected_impact: rc.expected_impact || rc.reason || rc.focus || 'Reduce late-stage deal slippage and strengthen winability.'
    }));

    const upstreamHandoverRisks: OpportunityHandoverUpstreamRisks = {
      validated_evidence: validatedEvidence,
      evidence_strength_summary:
        validatedEvidence.length > 0
          ? `${validatedEvidence.length} Observed Supporting Evidence item(s) inherited from Opportunity Qualification Result.`
          : 'No significant positive evidence observed yet in Opportunity Qualification Result.',
      qualification_risks: normalizedRisks,
      evidence_gaps: evidenceGaps,
      confidence_limitations: confidenceLimitations,
      recommended_actions: recommendedActions,
      handover_notes:
        formRecord?.strategic_note ||
        sqlHandover?.editable_fields?.strategic_note ||
        inhPayload.handover_notes ||
        'Strategic handover context captured during Opportunity Qualification promotion.',
      inheritance_priority_order: [
        '1. Current Verified Pipeline Evidence',
        '2. Recent Pipeline Assessment Evidence',
        '3. Inherited Opportunity Qualification Evidence',
        '4. Historical / SQL Evidence',
        '5. Upstream AI Interpretation (Contextual Only)',
        '6. Assumption / Unknown'
      ]
    };

    const record: PipelineOpportunityHandoverDetail = {
      pipeline_id: opportunity.pipeline_id,
      opportunity_id: oppId || undefined,
      lead_id: leadId || undefined,
      source_session_id: session?.id || undefined,
      source_result_id: oqResult?.id || undefined,
      source_module: 'RevOS_Opportunity_Qualification',
      framework_version: 'PADIF_v1.0',
      handover_lifecycle_state: lifecycleState,
      qualification_continuity: qualificationContinuity,
      canonical_classification: canonicalClassification,
      upstream_handover_risks: upstreamHandoverRisks,
      padif_package: {
        framework: 'Pipeline_Assessment_Data_Inheritance_Framework_v1.0',
        evidence_source_mode: 'observed_supporting_evidence',
        generated_at: new Date().toISOString(),
        classes: {
          I1_opportunity_context: canonicalClassification,
          I2_validated_evidence: upstreamHandoverRisks.validated_evidence,
          I3_qualification_intelligence: {
            narrative_summary: qualificationContinuity.narrative_summary,
            oq_dimension_results: qualificationContinuity.oq_dimension_results,
            risks: upstreamHandoverRisks.qualification_risks,
            recommended_actions: upstreamHandoverRisks.recommended_actions
          },
          I4_qualification_state: {
            decision: qualificationContinuity.qualification_decision,
            score: qualificationContinuity.qualification_score,
            confidence: qualificationContinuity.qualification_confidence,
            date: qualificationContinuity.qualification_date,
            model_version: qualificationContinuity.qualification_model_version
          }
        }
      },
      owner_notes: existing?.owner_notes || upstreamHandoverRisks.handover_notes,
      inherited_at: existing?.inherited_at || new Date().toISOString(),
      revalidated_at: existing?.revalidated_at,
      updated_at: new Date().toISOString()
    };

    // Cache locally for immediate reactivity (user-scoped)
    if (typeof window !== 'undefined') {
      try {
        setScopedStorageItem(`pipeline_handover_detail_${opportunity.pipeline_id}`, JSON.stringify(record), userId);
      } catch {}
    }

    // Persist to dedicated isolated Supabase table: public.pipeline_opportunity_handover_details
    try {
      const dbPayload = {
        pipeline_id: record.pipeline_id,
        created_by: userId,
        opportunity_id: record.opportunity_id || null,
        lead_id: record.lead_id || null,
        source_session_id: record.source_session_id || null,
        source_result_id: record.source_result_id || null,
        source_module: record.source_module,
        framework_version: record.framework_version,
        handover_lifecycle_state: record.handover_lifecycle_state,
        qualification_continuity: record.qualification_continuity,
        canonical_classification: record.canonical_classification,
        upstream_handover_risks: record.upstream_handover_risks,
        padif_package: record.padif_package,
        owner_notes: record.owner_notes || '',
        inherited_at: record.inherited_at,
        revalidated_at: record.revalidated_at || null,
        updated_at: record.updated_at
      };

      const { data: savedRow, error: upsertErr } = await supabase
        .from('pipeline_opportunity_handover_details')
        .upsert(dbPayload, { onConflict: 'pipeline_id' })
        .select()
        .maybeSingle();

      if (!upsertErr && savedRow) {
        return {
          ...(savedRow as PipelineOpportunityHandoverDetail),
          persisted_in_db: true
        };
      }
      if (upsertErr) {
        console.warn(
          'pipeline_opportunity_handover_details upsert note (run 20261116_pipeline_opportunity_handover.sql in Supabase):',
          upsertErr.message
        );
      }
    } catch (e) {
      console.warn('pipeline_opportunity_handover_details persistence note:', e);
    }

    return {
      ...record,
      persisted_in_db: false
    };
  }

  static async revalidateOpportunityHandover(
    pipelineId: string,
    notes?: string
  ): Promise<PipelineOpportunityHandoverDetail | null> {
    if (!pipelineId) return null;
    const userId = await this.assertOwnedPipeline(pipelineId);
    const nowIso = new Date().toISOString();

    const existing = await this.getOpportunityHandoverDetail(pipelineId);
    if (existing) {
      const updated: PipelineOpportunityHandoverDetail = {
        ...existing,
        handover_lifecycle_state: 'REVALIDATED',
        revalidated_at: nowIso,
        owner_notes: notes ?? existing.owner_notes,
        qualification_continuity: {
          ...existing.qualification_continuity,
          lifecycle_state: 'REVALIDATED'
        },
        upstream_handover_risks: {
          ...existing.upstream_handover_risks,
          validated_evidence: (existing.upstream_handover_risks?.validated_evidence || []).map((ev) => ({
            ...ev,
            evidence_status: 'Revalidated',
            validated_at: nowIso,
            freshness_days: 0
          }))
        },
        updated_at: nowIso
      };

      if (typeof window !== 'undefined') {
        try {
          setScopedStorageItem(`pipeline_handover_detail_${pipelineId}`, JSON.stringify(updated), userId);
        } catch {}
      }

      try {
        const { data, error } = await supabase
          .from('pipeline_opportunity_handover_details')
          .update({
            handover_lifecycle_state: 'REVALIDATED',
            revalidated_at: nowIso,
            owner_notes: updated.owner_notes || '',
            qualification_continuity: updated.qualification_continuity,
            upstream_handover_risks: updated.upstream_handover_risks,
            updated_at: nowIso
          })
          .eq('pipeline_id', pipelineId)
          .select()
          .maybeSingle();

        // Also keep pipeline_inheritance validation_status synchronized
        await this.revalidateInheritance(`INH_${pipelineId}`, 'VALIDATED', notes);

        if (!error && data) {
          return {
            ...(data as PipelineOpportunityHandoverDetail),
            persisted_in_db: true
          };
        }
      } catch (e) {
        console.warn('revalidateOpportunityHandover db note:', e);
      }

      return updated;
    }

    return null;
  }

  /**
   * 13. Pipeline Form Persistence (Supabase Only — Dedicated public.pipeline_form_records + pipeline_opportunities sync)
   */
  static async getPipelineFormData(
    opportunity: PipelineOpportunity,
    handoverDetail?: PipelineOpportunityHandoverDetail | null
  ): Promise<PipelineFormRecord> {
    const oppId =
      opportunity.opportunity_id ||
      handoverDetail?.opportunity_id ||
      (opportunity.metadata as any)?.original_opportunity_id ||
      '';
    const leadId =
      opportunity.lead_id ||
      handoverDetail?.lead_id ||
      (opportunity.metadata as any)?.original_lead_id ||
      '';
    const oppMeta = (opportunity.metadata as any) || {};

    const currencyCodeToSymbol = (code?: string): string => {
      const c = String(code || '').toUpperCase();
      if (c === 'EUR' || c.startsWith('€')) return '€';
      if (c === 'GBP' || c.startsWith('£')) return '£';
      if (c === 'JPY' || c === 'CNY' || c.startsWith('¥')) return '¥';
      return '$';
    };

    const normalizeDateStr = (val?: string | null): string => {
      if (!val || val === 'Not Set') return '';
      const trimmed = String(val).trim();
      if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
      const parsed = new Date(trimmed);
      return isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
    };

    const userId = await this.assertOwnedPipeline(opportunity.pipeline_id, 'view');

    // 1. Check dedicated pipeline_form_records, pipeline_opportunities, and pipeline_opportunity_handover_details
    const [{ data: existingForm, error: formErr }, { data: dbPipeRow, error: pipeRowErr }] =
      await Promise.all([
        supabase
          .from('pipeline_form_records')
          .select('*')
          .eq('pipeline_id', opportunity.pipeline_id)
          .maybeSingle(),
        supabase
          .from('pipeline_opportunities')
          .select('*')
          .eq('pipeline_id', opportunity.pipeline_id)
          .maybeSingle()
      ]);

    const effectivePipeRow = (!pipeRowErr && dbPipeRow ? dbPipeRow : opportunity) as PipelineOpportunity;
    const effectiveFormRow = (!formErr && existingForm ? existingForm : null) as PipelineFormRecord | null;
    const preliminaryCreated = isCreatedOpportunitySource({
      opportunity: effectivePipeRow,
      handoverDetail,
      formRecord: effectiveFormRow
    });

    let resolvedHandover: PipelineOpportunityHandoverDetail | null = handoverDetail || null;
    if (preliminaryCreated && !resolvedHandover) {
      resolvedHandover = await this.getOpportunityHandoverDetail(opportunity.pipeline_id).catch(
        () => null
      );
    }

    const isCreatedSource = isCreatedOpportunitySource({
      opportunity: effectivePipeRow,
      handoverDetail: resolvedHandover,
      formRecord: effectiveFormRow
    });

    const resolvedSource = resolveOpportunitySourceCategory({
      opportunity: effectivePipeRow,
      handoverDetail: resolvedHandover,
      formRecord: effectiveFormRow
    });

    const createdInitialCtx: Record<string, any> = isCreatedSource
      ? {
          ...(typeof (resolvedHandover as any)?.padif_package?.initial_opportunity_context === 'object'
            ? (resolvedHandover as any).padif_package.initial_opportunity_context
            : {}),
          ...(typeof oppMeta?.initial_context === 'object' ? oppMeta.initial_context : {}),
          ...(typeof (dbPipeRow as any)?.metadata?.initial_context === 'object'
            ? (dbPipeRow as any).metadata.initial_context
            : {}),
          ...(typeof (opportunity as any)?.initial_context === 'object'
            ? (opportunity as any).initial_context
            : {}),
          ...(typeof (dbPipeRow as any)?.initial_context === 'object'
            ? (dbPipeRow as any).initial_context
            : {}),
          ...(typeof (existingForm as any)?.initial_context === 'object'
            ? (existingForm as any).initial_context
            : {}),
          ...(typeof (resolvedHandover as any)?.initial_opportunity_context === 'object'
            ? (resolvedHandover as any).initial_opportunity_context
            : {})
        }
      : {};

    let resolvedCountry =
      (!formErr && existingForm?.country) ||
      (isCreatedSource
        ? createdInitialCtx.country ||
          (dbPipeRow as any)?.country ||
          (dbPipeRow as any)?.metadata?.country ||
          ''
        : '') ||
      opportunity.country ||
      oppMeta.country ||
      '';
    let resolvedCampaign =
      (!formErr && existingForm?.campaign_assignment) ||
      opportunity.campaign_assignment ||
      oppMeta.campaign_assignment ||
      '';
    let resolvedSegment =
      (!formErr && existingForm?.business_segment) ||
      (isCreatedSource
        ? createdInitialCtx.business_segment ||
          (dbPipeRow as any)?.business_segment ||
          (dbPipeRow as any)?.metadata?.business_segment ||
          ''
        : '') ||
      opportunity.business_segment ||
      oppMeta.business_segment ||
      '';
    let resolvedProduct =
      (!formErr && existingForm?.product_solution) ||
      (isCreatedSource
        ? createdInitialCtx.proposed_solution ||
          (dbPipeRow as any)?.product_solution ||
          (dbPipeRow as any)?.metadata?.product_solution ||
          ''
        : '') ||
      opportunity.product_solution ||
      oppMeta.product_solution ||
      '';

    // Only retrieve upstream Opportunity Qualification / SQL Qualification records when Source is NOT Created
    const needsUpstreamContext =
      !isCreatedSource &&
      (Boolean(formErr || !existingForm) ||
        !resolvedCountry ||
        !resolvedCampaign ||
        !resolvedSegment ||
        !resolvedProduct);

    let upstreamForm: any = {};
    let sqlEditable: any = {};
    let oppRow: any = null;
    let parsedOppDesc: any = {};

    if (needsUpstreamContext) {
      // 2. Retrieve initial baseline from Opportunity Qualification / SQL Qualification
      const emptyRes = Promise.resolve({ data: null });
      const [oppFormRes, sqlHandoverRes, oppRes] = await Promise.all([
        isValidUuid(oppId)
          ? supabase.from('opportunity_form_records').select('*').eq('opportunity_id', oppId).maybeSingle()
          : emptyRes,
        isValidUuid(oppId)
          ? supabase.from('opportunity_sql_handover_details').select('*').eq('opportunity_id', oppId).maybeSingle()
          : emptyRes,
        isValidUuid(oppId)
          ? supabase.from('opportunities').select('*').eq('id', oppId).maybeSingle()
          : emptyRes
      ]);

      upstreamForm = oppFormRes.data || {};
      sqlEditable = (sqlHandoverRes.data as any)?.editable_fields || {};
      oppRow = oppRes.data || null;

      if (typeof oppRow?.description === 'string' && oppRow.description.trim().startsWith('{')) {
        try {
          parsedOppDesc = JSON.parse(oppRow.description);
        } catch {}
      }

      if (!resolvedCountry) {
        resolvedCountry =
          upstreamForm.country ||
          sqlEditable.country ||
          oppRow?.country ||
          parsedOppDesc.country ||
          '';
      }
      if (!resolvedCampaign) {
        resolvedCampaign =
          upstreamForm.campaign_assignment ||
          sqlEditable.campaign_assignment ||
          oppRow?.campaign_assignment ||
          parsedOppDesc.campaign_assignment ||
          '';
      }
      if (!resolvedSegment) {
        resolvedSegment =
          upstreamForm.business_segment ||
          sqlEditable.business_segment ||
          oppRow?.business_segment ||
          parsedOppDesc.business_segment ||
          '';
      }
      if (!resolvedProduct) {
        resolvedProduct =
          upstreamForm.product_solution ||
          sqlEditable.product_solution ||
          oppRow?.product_solution ||
          parsedOppDesc.product_solution ||
          '';
      }

      // 3. Final fallback to MQL Lead / Campaign if still missing
      const effectiveLeadId = leadId || oppRow?.mql_reference_id || '';
      if ((!resolvedCountry || !resolvedCampaign || !resolvedSegment || !resolvedProduct) && isValidUuid(effectiveLeadId)) {
        let mqlExtra: any = {};
        if (typeof window !== 'undefined') {
          try {
            const rawExtra = getScopedStorageItem(`mql_lead_extra_${effectiveLeadId}`, userId);
            if (rawExtra) mqlExtra = JSON.parse(rawExtra);
          } catch {}
        }
        try {
          const { data: mqlLead } = await supabase
            .from('mql_leads')
            .select('*')
            .eq('id', effectiveLeadId)
            .maybeSingle();

          let campaignName = '';
          if (mqlLead?.campaign_id) {
            const { data: campRow } = await supabase
              .from('mql_campaigns')
              .select('name')
              .eq('id', mqlLead.campaign_id)
              .maybeSingle();
            campaignName = campRow?.name || '';
          }

          if (!resolvedCountry) {
            resolvedCountry =
              mqlLead?.country ||
              mqlExtra?.country ||
              parseLegacyLocationToCountryAndState(mqlLead?.location || mqlExtra?.location).country ||
              '';
          }
          if (!resolvedCampaign) {
            resolvedCampaign = campaignName;
          }
          if (!resolvedSegment) {
            resolvedSegment = mqlLead?.lead_industry || mqlExtra?.lead_industry || '';
          }
          if (!resolvedProduct) {
            resolvedProduct = mqlLead?.product_solution || mqlExtra?.product_solution || '';
          }
        } catch {}
      }
    }

    if (isCreatedSource && !resolvedProduct) {
      let createdProposedSolution =
        resolvedHandover?.initial_opportunity_context?.proposed_solution ||
        (resolvedHandover?.padif_package as any)?.initial_opportunity_context?.proposed_solution ||
        (!pipeRowErr && (dbPipeRow as any)?.initial_context?.proposed_solution) ||
        (!pipeRowErr && (dbPipeRow as any)?.metadata?.initial_context?.proposed_solution) ||
        (!formErr && (existingForm as any)?.initial_context?.proposed_solution) ||
        (opportunity as any)?.initial_context?.proposed_solution ||
        oppMeta?.initial_context?.proposed_solution ||
        '';

      if (!createdProposedSolution) {
        try {
          const { data: handoverRow } = await supabase
            .from('pipeline_opportunity_handover_details')
            .select('initial_opportunity_context, padif_package')
            .eq('pipeline_id', opportunity.pipeline_id)
            .maybeSingle();
          createdProposedSolution =
            (handoverRow as any)?.initial_opportunity_context?.proposed_solution ||
            (handoverRow as any)?.padif_package?.initial_opportunity_context?.proposed_solution ||
            '';
        } catch {}
      }

      if (createdProposedSolution) {
        resolvedProduct = String(createdProposedSolution).trim();
      }
    }

    if (!formErr && existingForm) {
      const revNum =
        typeof existingForm.deal_value === 'number'
          ? existingForm.deal_value
          : parseFloat(String(existingForm.estimated_revenue || '0').replace(/[^0-9.]/g, '')) || 0;
      const effectiveDealVal =
        revNum > 0
          ? revNum
          : isCreatedSource
            ? Number(createdInitialCtx.estimated_revenue ?? (dbPipeRow as any)?.deal_value ?? opportunity.deal_value ?? 0) || 0
            : 0;
      const effectiveCurrencySymbol =
        existingForm.currency_symbol ||
        (isCreatedSource ? createdInitialCtx.currency_symbol : '') ||
        currencyCodeToSymbol(
          existingForm.estimated_revenue ||
            (isCreatedSource ? createdInitialCtx.currency : undefined) ||
            (dbPipeRow as any)?.currency ||
            opportunity.currency
        );
      return {
        ...(existingForm as PipelineFormRecord),
        company_name:
          existingForm.company_name ||
          (isCreatedSource ? createdInitialCtx.company_name || (dbPipeRow as any)?.customer_name : '') ||
          opportunity.customer_name ||
          '',
        opportunity_name:
          existingForm.opportunity_name ||
          (isCreatedSource ? createdInitialCtx.opportunity_name || (dbPipeRow as any)?.opportunity_name : '') ||
          opportunity.opportunity_name ||
          '',
        opportunity_owner:
          existingForm.opportunity_owner ||
          (isCreatedSource ? createdInitialCtx.opportunity_owner || (dbPipeRow as any)?.opportunity_owner : '') ||
          opportunity.opportunity_owner ||
          'Senior Enterprise AE',
        opportunity_stage:
          existingForm.opportunity_stage ||
          (isCreatedSource ? createdInitialCtx.opportunity_stage || (dbPipeRow as any)?.sales_stage : '') ||
          opportunity.sales_stage ||
          'Emerging Opportunity',
        pipeline_stage:
          existingForm.pipeline_stage ||
          (isCreatedSource ? createdInitialCtx.pipeline_stage || (dbPipeRow as any)?.pipeline_stage : '') ||
          opportunity.pipeline_stage ||
          'Qualification',
        industry:
          existingForm.industry ||
          (isCreatedSource ? createdInitialCtx.industry || (dbPipeRow as any)?.industry_name : '') ||
          opportunity.industry_name ||
          'Enterprise Software',
        revenue_motion:
          existingForm.revenue_motion ||
          (isCreatedSource ? createdInitialCtx.revenue_motion || (dbPipeRow as any)?.revenue_motion_name : '') ||
          opportunity.revenue_motion_name ||
          'Digital Solution Selling',
        currency_symbol: effectiveCurrencySymbol,
        deal_value: effectiveDealVal,
        expected_close_date: normalizeDateStr(
          existingForm.expected_close_date ||
            (isCreatedSource ? createdInitialCtx.expected_closing_date || (dbPipeRow as any)?.expected_close_date : '')
        ),
        country: resolvedCountry,
        campaign_assignment: resolvedCampaign,
        business_segment: resolvedSegment,
        product_solution: resolvedProduct,
        source: resolvedSource
      };
    }

    if (isCreatedSource) {
      const createdDealValue =
        Number(
          createdInitialCtx.estimated_revenue ??
            (dbPipeRow as any)?.deal_value ??
            opportunity.deal_value ??
            0
        ) || 0;
      const createdCurrencySymbol =
        (typeof createdInitialCtx.currency_symbol === 'string' && createdInitialCtx.currency_symbol.trim()) ||
        currencyCodeToSymbol(
          createdInitialCtx.currency || (dbPipeRow as any)?.currency || opportunity.currency
        );
      const formattedCreatedRevenue = `${createdCurrencySymbol}${new Intl.NumberFormat('en-US').format(createdDealValue)}`;

      return {
        pipeline_id: opportunity.pipeline_id,
        company_name:
          createdInitialCtx.company_name ||
          (dbPipeRow as any)?.customer_name ||
          opportunity.customer_name ||
          '',
        opportunity_name:
          createdInitialCtx.opportunity_name ||
          (dbPipeRow as any)?.opportunity_name ||
          opportunity.opportunity_name ||
          '',
        opportunity_owner:
          createdInitialCtx.opportunity_owner ||
          (dbPipeRow as any)?.opportunity_owner ||
          opportunity.opportunity_owner ||
          'Senior Enterprise AE',
        opportunity_stage:
          createdInitialCtx.opportunity_stage ||
          (dbPipeRow as any)?.sales_stage ||
          opportunity.sales_stage ||
          'Emerging Opportunity',
        estimated_revenue: formattedCreatedRevenue,
        currency_symbol: createdCurrencySymbol,
        deal_value: createdDealValue,
        pipeline_stage:
          createdInitialCtx.pipeline_stage ||
          (dbPipeRow as any)?.pipeline_stage ||
          opportunity.pipeline_stage ||
          'Qualification',
        expected_close_date: normalizeDateStr(
          createdInitialCtx.expected_closing_date ||
            (dbPipeRow as any)?.expected_close_date ||
            opportunity.expected_close_date
        ),
        country: resolvedCountry,
        campaign_assignment: resolvedCampaign,
        business_segment: resolvedSegment,
        product_solution: resolvedProduct,
        source: 'Created',
        industry:
          createdInitialCtx.industry ||
          resolvedHandover?.industry ||
          (dbPipeRow as any)?.industry_name ||
          opportunity.industry_name ||
          'Enterprise Software',
        revenue_motion:
          createdInitialCtx.revenue_motion ||
          resolvedHandover?.revenue_motion ||
          (dbPipeRow as any)?.revenue_motion_name ||
          opportunity.revenue_motion_name ||
          'Digital Solution Selling',
        form_status: 'Saved'
      };
    }

    const cc = resolvedHandover?.canonical_classification;

    const rawEstimated =
      upstreamForm.estimated_revenue ||
      sqlEditable.estimated_revenue ||
      '';
    const dealValue =
      Number(
        cc?.commercial_context?.estimated_value ??
          opportunity.deal_value ??
          (rawEstimated ? parseFloat(String(rawEstimated).replace(/[^0-9.]/g, '')) : 0)
      ) || 0;

    const currencySymbol =
      rawEstimated && /^[€£¥$]/.test(String(rawEstimated).trim())
        ? String(rawEstimated).trim().charAt(0)
        : currencyCodeToSymbol(cc?.commercial_context?.currency || opportunity.currency);

    const formattedRevenue = `${currencySymbol}${new Intl.NumberFormat('en-US').format(dealValue)}`;

    return {
      pipeline_id: opportunity.pipeline_id,
      opportunity_id: oppId || undefined,
      lead_id: leadId || undefined,
      company_name:
        cc?.opportunity_identity?.account_name ||
        opportunity.customer_name ||
        upstreamForm.company_name ||
        sqlEditable.company_name ||
        '',
      opportunity_name:
        cc?.opportunity_identity?.opportunity_name ||
        opportunity.opportunity_name ||
        upstreamForm.opportunity_name ||
        sqlEditable.opportunity_name ||
        '',
      opportunity_owner:
        cc?.opportunity_identity?.opportunity_owner ||
        opportunity.opportunity_owner ||
        upstreamForm.opportunity_owner ||
        sqlEditable.opportunity_owner ||
        'Senior Enterprise AE',
      opportunity_stage:
        upstreamForm.opportunity_stage ||
        cc?.lifecycle_context?.current_opportunity_stage ||
        opportunity.sales_stage ||
        sqlEditable.opportunity_stage ||
        'Emerging Opportunity',
      estimated_revenue: formattedRevenue,
      currency_symbol: currencySymbol,
      deal_value: dealValue,
      pipeline_stage:
        upstreamForm.pipeline_stage ||
        cc?.lifecycle_context?.pipeline_stage ||
        opportunity.pipeline_stage ||
        sqlEditable.pipeline_stage ||
        'Qualification',
      expected_close_date: normalizeDateStr(
        cc?.commercial_context?.expected_close_date ||
          opportunity.expected_close_date ||
          upstreamForm.expected_close_date ||
          sqlEditable.expected_close_date
      ),
      country: resolvedCountry,
      campaign_assignment: resolvedCampaign,
      business_segment: resolvedSegment,
      product_solution: resolvedProduct,
      source: resolvedSource,
      industry:
        cc?.commercial_context?.industry_name ||
        opportunity.industry_name ||
        upstreamForm.industry ||
        'Enterprise Software',
      revenue_motion:
        cc?.commercial_context?.revenue_motion_name ||
        opportunity.revenue_motion_name ||
        upstreamForm.revenue_motion ||
        'Digital Solution Selling',
      form_status: 'Saved'
    };
  }

  static async savePipelineFormData(
    opportunity: PipelineOpportunity,
    formInput: {
      company_name: string;
      opportunity_name: string;
      opportunity_owner: string;
      opportunity_stage: string;
      estimated_revenue: string;
      currency_symbol: string;
      deal_value: number;
      pipeline_stage: string;
      expected_close_date: string;
      country?: string;
      campaign_assignment?: string;
      business_segment?: string;
      product_solution?: string;
      source?: string;
      industry: string;
      revenue_motion: string;
      form_status: 'Draft' | 'Saved';
      assessment_started?: boolean;
    }
  ): Promise<{
    formRecord: PipelineFormRecord;
    updatedOpportunity: PipelineOpportunity;
  }> {
    const userId = await this.assertOwnedPipeline(opportunity.pipeline_id);
    const nowIso = new Date().toISOString();
    const oppId =
      opportunity.opportunity_id ||
      (opportunity.metadata as any)?.original_opportunity_id ||
      null;
    const leadId =
      opportunity.lead_id ||
      (opportunity.metadata as any)?.original_lead_id ||
      null;

    const isMissingColumnError = (err: any) =>
      Boolean(
        err &&
        (err.code === 'PGRST204' ||
          /column .* does not exist/i.test(err.message || '') ||
          /could not find the .* column/i.test(err.message || ''))
      );

    const baseDbFormPayload = {
      pipeline_id: opportunity.pipeline_id,
      opportunity_id: oppId,
      lead_id: leadId,
      company_name: formInput.company_name,
      opportunity_name: formInput.opportunity_name,
      opportunity_owner: formInput.opportunity_owner,
      opportunity_stage: formInput.opportunity_stage,
      estimated_revenue: formInput.estimated_revenue,
      currency_symbol: formInput.currency_symbol,
      deal_value: formInput.deal_value,
      pipeline_stage: formInput.pipeline_stage,
      expected_close_date: formInput.expected_close_date || null,
      industry: formInput.industry,
      revenue_motion: formInput.revenue_motion,
      form_status: formInput.form_status,
      updated_at: nowIso
    };

    const resolvedSourceVal = isCreatedOpportunitySource({ opportunity })
      ? 'Created'
      : formInput.source?.trim() ||
        resolveOpportunitySourceCategory({ opportunity }) ||
        'Inherited';

    const { data: existingFormOwner } = await supabase
      .from('pipeline_form_records')
      .select('created_by')
      .eq('pipeline_id', opportunity.pipeline_id)
      .maybeSingle();

    const fullDbFormPayload = {
      ...baseDbFormPayload,
      created_by: (existingFormOwner as any)?.created_by || (opportunity as any)?.created_by || userId,
      country: formInput.country || null,
      campaign_assignment: formInput.campaign_assignment || null,
      business_segment: formInput.business_segment || null,
      product_solution: formInput.product_solution || null,
      source: resolvedSourceVal || null
    };

    // 1. Upsert into dedicated Supabase table public.pipeline_form_records
    let { data: savedForm, error: formError } = await supabase
      .from('pipeline_form_records')
      .upsert(fullDbFormPayload, { onConflict: 'pipeline_id' })
      .select()
      .single();

    if (formError && isMissingColumnError(formError)) {
      const fallbackRes = await supabase
        .from('pipeline_form_records')
        .upsert(baseDbFormPayload, { onConflict: 'pipeline_id' })
        .select()
        .single();
      savedForm = fallbackRes.data;
      formError = fallbackRes.error;
    }

    if (formError) {
      throw new Error(
        `Failed to save Pipeline Form to Supabase (ensure migration 20261117_pipeline_form_records.sql has been executed): ${formError.message}`
      );
    }

    // 2. Synchronize isolated pipeline_opportunities row in Supabase
    const symbolToCurrency = (sym: string): string => {
      if (sym === '€') return 'EUR';
      if (sym === '£') return 'GBP';
      if (sym === '¥') return 'CNY';
      return 'USD';
    };
    const nextLifecycle: PipelineOpportunity['lifecycle_status'] =
      formInput.pipeline_stage === 'Closed Won'
        ? 'CLOSED_WON'
        : formInput.pipeline_stage === 'Closed Lost'
          ? 'CLOSED_LOST'
          : 'ACTIVE';

    const existingAssessmentStarted = Boolean((opportunity.metadata as any)?.assessment_started);
    const assessmentStarted = Boolean(formInput.assessment_started || existingAssessmentStarted);
    const assessmentStartedAt =
      (opportunity.metadata as any)?.assessment_started_at ||
      (assessmentStarted ? nowIso : undefined);

    const nextMetadata: Record<string, unknown> = {
      ...(opportunity.metadata || {}),
      country: formInput.country || '',
      campaign_assignment: formInput.campaign_assignment || '',
      business_segment: formInput.business_segment || '',
      product_solution: formInput.product_solution || '',
      source: resolvedSourceVal,
      ...(assessmentStarted
        ? {
            assessment_started: true,
            assessment_started_at: assessmentStartedAt || nowIso
          }
        : {})
    };

    const baseOppUpdatePayload: Record<string, unknown> = {
      customer_name: formInput.company_name,
      opportunity_name: formInput.opportunity_name,
      opportunity_owner: formInput.opportunity_owner,
      sales_stage: formInput.opportunity_stage,
      deal_value: formInput.deal_value,
      currency: symbolToCurrency(formInput.currency_symbol),
      pipeline_stage: formInput.pipeline_stage,
      expected_close_date: formInput.expected_close_date || null,
      lifecycle_status: nextLifecycle,
      metadata: nextMetadata,
      updated_at: nowIso
    };

    const fullOppUpdatePayload: Record<string, unknown> = {
      ...baseOppUpdatePayload,
      country: formInput.country || null,
      campaign_assignment: formInput.campaign_assignment || null,
      business_segment: formInput.business_segment || null,
      product_solution: formInput.product_solution || null,
      source: resolvedSourceVal || null
    };

    let { data: updatedOppRow, error: oppUpdateError } = await supabase
      .from('pipeline_opportunities')
      .update(fullOppUpdatePayload)
      .eq('pipeline_id', opportunity.pipeline_id)
      .select()
      .maybeSingle();

    if (oppUpdateError && isMissingColumnError(oppUpdateError)) {
      const fallbackOppRes = await supabase
        .from('pipeline_opportunities')
        .update(baseOppUpdatePayload)
        .eq('pipeline_id', opportunity.pipeline_id)
        .select()
        .maybeSingle();
      updatedOppRow = fallbackOppRes.data;
      oppUpdateError = fallbackOppRes.error;
    }

    if (oppUpdateError) {
      console.warn('pipeline_opportunities sync warning:', oppUpdateError.message);
    }

    // 3. Synchronize canonical summary fields inside pipeline_opportunity_handover_details if present
    try {
      const { data: existingHandover } = await supabase
        .from('pipeline_opportunity_handover_details')
        .select('canonical_classification')
        .eq('pipeline_id', opportunity.pipeline_id)
        .maybeSingle();

      if (existingHandover?.canonical_classification) {
        const cc = existingHandover.canonical_classification as OpportunityHandoverCanonicalClassification;
        const updatedClassification: OpportunityHandoverCanonicalClassification = {
          ...cc,
          opportunity_identity: {
            ...cc.opportunity_identity,
            account_name: formInput.company_name,
            opportunity_name: formInput.opportunity_name,
            opportunity_owner: formInput.opportunity_owner
          },
          commercial_context: {
            ...cc.commercial_context,
            estimated_value: formInput.deal_value,
            currency: symbolToCurrency(formInput.currency_symbol),
            expected_close_date: formInput.expected_close_date || cc.commercial_context.expected_close_date
          },
          lifecycle_context: {
            ...cc.lifecycle_context,
            current_opportunity_stage: formInput.opportunity_stage,
            pipeline_stage: formInput.pipeline_stage
          }
        };

        await supabase
          .from('pipeline_opportunity_handover_details')
          .update({
            canonical_classification: updatedClassification,
            updated_at: nowIso
          })
          .eq('pipeline_id', opportunity.pipeline_id);
      }
    } catch (syncErr) {
      console.warn('Handover canonical classification sync warning:', syncErr);
    }

    const updatedOpportunity: PipelineOpportunity = (updatedOppRow as PipelineOpportunity) || {
      ...opportunity,
      customer_name: formInput.company_name,
      opportunity_name: formInput.opportunity_name,
      opportunity_owner: formInput.opportunity_owner,
      sales_stage: formInput.opportunity_stage,
      deal_value: formInput.deal_value,
      currency: symbolToCurrency(formInput.currency_symbol),
      pipeline_stage: formInput.pipeline_stage,
      expected_close_date: formInput.expected_close_date || opportunity.expected_close_date,
      country: formInput.country || '',
      campaign_assignment: formInput.campaign_assignment || '',
      business_segment: formInput.business_segment || '',
      product_solution: formInput.product_solution || '',
      source: resolvedSourceVal,
      metadata: nextMetadata,
      lifecycle_status: nextLifecycle,
      updated_at: nowIso
    };

    this.emitPortfolioUpdated();

    return {
      formRecord: {
        ...(savedForm as PipelineFormRecord),
        country: (savedForm as any)?.country ?? formInput.country ?? '',
        campaign_assignment: (savedForm as any)?.campaign_assignment ?? formInput.campaign_assignment ?? '',
        business_segment: (savedForm as any)?.business_segment ?? formInput.business_segment ?? '',
        product_solution: (savedForm as any)?.product_solution ?? formInput.product_solution ?? '',
        source: (savedForm as any)?.source ?? resolvedSourceVal
      },
      updatedOpportunity
    };
  }

  /**
   * 14. Save Direct Opportunity Creation Form (Source = 'Created')
   * Persists to public.pipeline_opportunities, public.pipeline_form_records, and
   * public.pipeline_opportunity_handover_details (where Initial Opportunity Context Summary will be stored).
   * Reuses existing pipeline_id on subsequent saves to prevent duplicate records.
   */
  static async saveCreatedOpportunity(
    input: CreatedOpportunityFormInput,
    authUser?: { id?: string; email?: string } | null
  ): Promise<{
    opportunity: PipelineOpportunity;
    formRecord: PipelineFormRecord;
    isNew: boolean;
  }> {
    const resolvedAuth = authUser?.id ? authUser : await resolveAuthenticatedRevOSUser();
    const activeUserId = resolvedAuth?.id && isValidUuid(resolvedAuth.id) ? resolvedAuth.id : null;
    if (!activeUserId) {
      throw new Error('Authentication required to save opportunity.');
    }
    const nowIso = new Date().toISOString();
    const isNew = !input.pipeline_id;
    const rawSlug = `${input.company_name}_${input.opportunity_name}`
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 8) || 'OPP';
    const pipelineId = input.pipeline_id || `PIPE_DIRECT_${rawSlug}_${Date.now()}`;

    const { canonicalId: canonicalIndustryId, name: canonicalIndustryName } =
      PipelineConfigService.normalizeIndustryId(input.industry);
    const canonicalMotionId = PipelineConfigService.normalizeRevenueMotionId(input.revenue_motion);

    const industryDisplayName = input.industry?.trim() || canonicalIndustryName;
    const motionDisplayName = input.revenue_motion?.trim() || 'Digital Solution Selling';

    const numericDealValue = Number(input.estimated_revenue) || 0;
    const currencyCode = (input.currency || 'USD').trim().toUpperCase();
    const currencySymbol = (input.currency_symbol || '$').trim() || '$';

    const nextLifecycle: PipelineOpportunity['lifecycle_status'] =
      input.pipeline_stage === 'Closed Won'
        ? 'CLOSED_WON'
        : input.pipeline_stage === 'Closed Lost'
          ? 'CLOSED_LOST'
          : 'ACTIVE';

    const initialContextPayload: CreatedOpportunityContextPayload = {
      source: 'Created',
      opportunity_name: input.opportunity_name.trim(),
      company_name: input.company_name.trim(),
      industry: industryDisplayName,
      industry_id: canonicalIndustryId,
      revenue_motion: motionDisplayName,
      revenue_motion_id: canonicalMotionId,
      opportunity_owner: input.opportunity_owner.trim(),
      country: input.country.trim(),
      business_segment: input.business_segment?.trim() || '',
      creation_date: input.creation_date?.trim() || '',
      opportunity_overview: input.opportunity_overview.trim(),
      customer_business_problem: input.customer_business_problem.trim(),
      proposed_solution: input.proposed_solution.trim(),
      expected_business_outcomes: input.expected_business_outcomes?.trim() || '',
      opportunity_origin_background: input.opportunity_origin_background?.trim() || '',
      estimated_revenue: numericDealValue,
      currency: currencyCode,
      currency_symbol: currencySymbol,
      expected_closing_date: input.expected_closing_date.trim(),
      pipeline_stage: input.pipeline_stage.trim(),
      opportunity_stage: input.opportunity_stage.trim(),
      commercial_model: input.commercial_model?.trim() || '',
      current_engagement_status: input.current_engagement_status?.trim() || '',
      known_customer_stakeholders: input.known_customer_stakeholders?.trim() || '',
      known_decision_maker: input.known_decision_maker?.trim() || '',
      internal_champion: input.internal_champion?.trim() || '',
      recent_customer_interaction: input.recent_customer_interaction?.trim() || '',
      known_competitors: input.known_competitors?.trim() || '',
      known_customer_priorities: input.known_customer_priorities?.trim() || '',
      known_constraints_challenges: input.known_constraints_challenges?.trim() || '',
      additional_information: input.additional_information?.trim() || ''
    };

    const isMissingColumnOrSchemaErr = (err: any) =>
      Boolean(
        err &&
        (err.code === 'PGRST204' ||
          err.code === '42703' ||
          /column .* does not exist/i.test(err.message || '') ||
          /could not find the .* column/i.test(err.message || ''))
      );

    const dbCompanyName = initialContextPayload.company_name || 'Draft Account';
    const dbOpportunityName = initialContextPayload.opportunity_name || 'Draft Opportunity';
    const isDraftSave = Boolean(input.is_draft);

    let existingOppMeta: Record<string, unknown> = {};
    if (!isNew) {
      const [{ data: existingOppRow }, { data: existingAssessRows }, { data: existingEvidenceRows }] =
        await Promise.all([
          supabase
            .from('pipeline_opportunities')
            .select('metadata, created_by')
            .eq('pipeline_id', pipelineId)
            .maybeSingle(),
          supabase
            .from('pipeline_assessments')
            .select('pipeline_id')
            .eq('pipeline_id', pipelineId)
            .limit(1),
          supabase
            .from('pipeline_evidence')
            .select('pipeline_id')
            .eq('pipeline_id', pipelineId)
            .limit(1)
        ]);

      existingOppMeta = ((existingOppRow as any)?.metadata || {}) as Record<string, unknown>;
      const isLocked =
        Boolean(existingOppMeta.assessment_started) ||
        (Array.isArray(existingAssessRows) && existingAssessRows.length > 0) ||
        (Array.isArray(existingEvidenceRows) && existingEvidenceRows.length > 0);

      if (isLocked) {
        throw new Error(
          'This Created opportunity has already entered the assessment process ("Start Assessment" clicked) and is locked from editing.'
        );
      }
    }

    // 1. Upsert into public.pipeline_opportunities (canonical listing & lifecycle record)
    const oppMetadata: Record<string, unknown> = {
      ...existingOppMeta,
      source: 'Created',
      creation_origin: 'RevOS_Pipeline_Direct_Creation',
      is_draft: isDraftSave,
      last_saved_section: input.last_saved_section || 'A',
      saved_sections: Array.isArray(input.saved_sections) ? input.saved_sections : [],
      country: initialContextPayload.country,
      business_segment: initialContextPayload.business_segment || '',
      creation_date: initialContextPayload.creation_date || '',
      commercial_model: initialContextPayload.commercial_model || '',
      product_solution: initialContextPayload.proposed_solution || '',
      initial_context: initialContextPayload
    };

    const baseOppPayload: Record<string, unknown> = {
      pipeline_id: pipelineId,
      customer_name: dbCompanyName,
      opportunity_name: dbOpportunityName,
      industry_id: canonicalIndustryId,
      industry_name: industryDisplayName,
      revenue_motion_id: canonicalMotionId,
      revenue_motion_name: motionDisplayName,
      deal_value: numericDealValue,
      currency: currencyCode,
      sales_stage: initialContextPayload.opportunity_stage || 'Emerging Opportunity',
      pipeline_stage: initialContextPayload.pipeline_stage || 'Qualification',
      forecast_category:
        nextLifecycle === 'CLOSED_WON'
          ? 'Closed'
          : nextLifecycle === 'CLOSED_LOST'
            ? 'Omitted'
            : 'Pipeline',
      expected_close_date: initialContextPayload.expected_closing_date || null,
      opportunity_owner: initialContextPayload.opportunity_owner || 'Senior Enterprise AE',
      lifecycle_status: nextLifecycle,
      source_system: 'RevOS_Pipeline_Direct_Creation',
      metadata: oppMetadata,
      updated_at: nowIso
    };

    const activeOrgId = getActiveRevOSOrganizationId();
    const preservedCreatedBy = isNew ? activeUserId : (existingOppMeta as any)?.created_by;
    const { data: existingCreatedRow } = !isNew
      ? await supabase
          .from('pipeline_opportunities')
          .select('created_by, org_id, owner_membership_id, organizational_unit_id')
          .eq('pipeline_id', pipelineId)
          .maybeSingle()
      : { data: null };
    const effectiveCreatedBy = (existingCreatedRow as any)?.created_by || preservedCreatedBy || activeUserId;
    const effectiveOrgId = (existingCreatedRow as any)?.org_id || activeOrgId;
    if (isNew) {
      const quotaRes = await checkRevosQuantityQuotaBackend(
        'pipeline_opportunities_quantity',
        effectiveOrgId,
        1
      );
      if (!quotaRes.allowed) {
        throw new Error(
          quotaRes.message ||
            `Pipeline opportunities quota exceeded (${quotaRes.used} / ${quotaRes.limit}).`
        );
      }
    }
    const defaultOwnership = isNew
      ? await this.resolveActiveMembershipOwnership(activeUserId, effectiveOrgId)
      : {
          owner_membership_id: (existingCreatedRow as any)?.owner_membership_id || undefined,
          organizational_unit_id: (existingCreatedRow as any)?.organizational_unit_id ?? undefined
        };

    const fullOppPayload: Record<string, unknown> = {
      ...baseOppPayload,
      source: 'Created',
      country: initialContextPayload.country || null,
      business_segment: initialContextPayload.business_segment || null,
      creation_date: initialContextPayload.creation_date || null,
      commercial_model: initialContextPayload.commercial_model || null,
      product_solution: initialContextPayload.proposed_solution || null,
      initial_context: initialContextPayload,
      created_by: effectiveCreatedBy,
      ...(effectiveOrgId ? { org_id: effectiveOrgId } : {}),
      ...(defaultOwnership.owner_membership_id
        ? { owner_membership_id: defaultOwnership.owner_membership_id }
        : {}),
      ...(defaultOwnership.organizational_unit_id !== undefined
        ? { organizational_unit_id: defaultOwnership.organizational_unit_id }
        : {}),
      ...(resolvedAuth?.email && isNew ? { owner_email: resolvedAuth.email } : {})
    };

    let { data: savedOppRow, error: oppErr } = await supabase
      .from('pipeline_opportunities')
      .upsert(fullOppPayload, { onConflict: 'pipeline_id' })
      .select()
      .single();

    if (oppErr && isMissingColumnOrSchemaErr(oppErr)) {
      const fallbackOppPayload: Record<string, unknown> = {
        ...baseOppPayload,
        created_by: effectiveCreatedBy,
        ...(effectiveOrgId ? { org_id: effectiveOrgId } : {}),
        source: 'Created',
        country: initialContextPayload.country || null,
        business_segment: initialContextPayload.business_segment || null,
        product_solution: initialContextPayload.proposed_solution || null
      };
      const retry1 = await supabase
        .from('pipeline_opportunities')
        .upsert(fallbackOppPayload, { onConflict: 'pipeline_id' })
        .select()
        .single();
      savedOppRow = retry1.data;
      oppErr = retry1.error;

      if (oppErr && isMissingColumnOrSchemaErr(oppErr)) {
        const retry2 = await supabase
          .from('pipeline_opportunities')
          .upsert(
            {
              ...baseOppPayload,
              created_by: effectiveCreatedBy,
              source: 'Created'
            },
            { onConflict: 'pipeline_id' }
          )
          .select()
          .single();
        savedOppRow = retry2.data;
        oppErr = retry2.error;

        if (oppErr && isMissingColumnOrSchemaErr(oppErr)) {
          const retry3 = await supabase
            .from('pipeline_opportunities')
            .upsert(baseOppPayload, { onConflict: 'pipeline_id' })
            .select()
            .single();
          savedOppRow = retry3.data;
          oppErr = retry3.error;
        }
      }
    }

    if (oppErr) {
      throw new Error(`Failed to save opportunity to Supabase: ${oppErr.message}`);
    }

    // 2. Upsert into public.pipeline_form_records so Pipeline Form reflects Created values immediately
    const formattedRevenue = `${currencySymbol}${new Intl.NumberFormat('en-US').format(numericDealValue)}`;
    const baseFormPayload: Record<string, unknown> = {
      pipeline_id: pipelineId,
      company_name: dbCompanyName,
      opportunity_name: dbOpportunityName,
      opportunity_owner: initialContextPayload.opportunity_owner || 'Senior Enterprise AE',
      opportunity_stage: initialContextPayload.opportunity_stage || 'Emerging Opportunity',
      estimated_revenue: formattedRevenue,
      currency_symbol: currencySymbol,
      deal_value: numericDealValue,
      pipeline_stage: initialContextPayload.pipeline_stage || 'Qualification',
      expected_close_date: initialContextPayload.expected_closing_date || null,
      industry: industryDisplayName,
      revenue_motion: motionDisplayName,
      form_status: isDraftSave ? 'Draft' : 'Saved',
      updated_at: nowIso
    };

    const fullFormPayload: Record<string, unknown> = {
      ...baseFormPayload,
      created_by: effectiveCreatedBy,
      source: 'Created',
      country: initialContextPayload.country || null,
      business_segment: initialContextPayload.business_segment || null,
      creation_date: initialContextPayload.creation_date || null,
      commercial_model: initialContextPayload.commercial_model || null,
      product_solution: initialContextPayload.proposed_solution || null,
      initial_context: initialContextPayload
    };

    let { data: savedFormRow, error: formErr } = await supabase
      .from('pipeline_form_records')
      .upsert(fullFormPayload, { onConflict: 'pipeline_id' })
      .select()
      .single();

    if (formErr && isMissingColumnOrSchemaErr(formErr)) {
      const retryForm = await supabase
        .from('pipeline_form_records')
        .upsert(
          {
            ...baseFormPayload,
            created_by: effectiveCreatedBy,
            source: 'Created',
            country: initialContextPayload.country || null,
            business_segment: initialContextPayload.business_segment || null,
            product_solution: initialContextPayload.proposed_solution || null
          },
          { onConflict: 'pipeline_id' }
        )
        .select()
        .single();
      savedFormRow = retryForm.data;
      formErr = retryForm.error;

      if (formErr && isMissingColumnOrSchemaErr(formErr)) {
        const retryForm2 = await supabase
          .from('pipeline_form_records')
          .upsert(
            {
              ...baseFormPayload,
              created_by: effectiveCreatedBy,
              source: 'Created'
            },
            { onConflict: 'pipeline_id' }
          )
          .select()
          .single();
        savedFormRow = retryForm2.data;
        formErr = retryForm2.error;

        if (formErr && isMissingColumnOrSchemaErr(formErr)) {
          const retryForm3 = await supabase
            .from('pipeline_form_records')
            .upsert(baseFormPayload, { onConflict: 'pipeline_id' })
            .select()
            .single();
          savedFormRow = retryForm3.data;
          formErr = retryForm3.error;
        }
      }
    }

    if (formErr) {
      console.warn('pipeline_form_records upsert note:', formErr.message);
    }

    // 3. Store initial opportunity context in public.pipeline_opportunity_handover_details
    //    (the same table where inherited context & Initial Opportunity Context Summary are stored)
    const canonicalClassification = {
      opportunity_identity: {
        opportunity_id: pipelineId,
        pipeline_id: pipelineId,
        opportunity_name: initialContextPayload.opportunity_name,
        account_name: initialContextPayload.company_name,
        contacts: [],
        opportunity_owner: initialContextPayload.opportunity_owner,
        creation_date: initialContextPayload.creation_date || nowIso,
        qualification_date: nowIso
      },
      commercial_context: {
        canonical_revenue_motion_id: canonicalMotionId,
        revenue_motion_name: motionDisplayName,
        canonical_industry_id: canonicalIndustryId,
        industry_name: industryDisplayName,
        geography_region: initialContextPayload.country,
        estimated_value: numericDealValue,
        currency: currencyCode,
        expected_close_date: initialContextPayload.expected_closing_date
      },
      lifecycle_context: {
        current_opportunity_stage: initialContextPayload.opportunity_stage,
        pipeline_stage: initialContextPayload.pipeline_stage,
        source_system: 'RevOS_Pipeline_Direct_Creation',
        lead_origin: 'Direct_Creation',
        sql_origin: 'Direct_Creation'
      },
      configuration_context: {
        revenue_motion_config_id: canonicalMotionId,
        industry_config_id: canonicalIndustryId,
        qualification_framework_version: 'Direct_Creation_v1.0',
        assessment_framework_version: 'PADF_v1.1',
        inheritance_framework_version: 'N/A'
      },
      padf_dimension_mapping: []
    };

    let persistedSummaryStatus: import('../../types/pipeline').InitialSummaryStatus = 'NOT_GENERATED';
    try {
      const existingHandover = !isNew
        ? await this.getOpportunityHandoverDetail(pipelineId)
        : null;

      const preservedStatus =
        existingHandover?.summary_status && existingHandover.summary_status !== 'NOT_GENERATED'
          ? existingHandover.summary_status
          : 'NOT_GENERATED';
      persistedSummaryStatus = preservedStatus as import('../../types/pipeline').InitialSummaryStatus;

      const handoverPayload: Record<string, unknown> = {
        pipeline_id: pipelineId,
        created_by: (existingHandover as any)?.created_by || effectiveCreatedBy,
        source: 'Created',
        source_module: 'RevOS_Pipeline_Direct_Creation',
        framework_version: 'DIRECT_CREATION_v1.0',
        handover_lifecycle_state: 'CREATED',
        industry: initialContextPayload.industry || null,
        industry_id: canonicalIndustryId || null,
        revenue_motion: initialContextPayload.revenue_motion || null,
        revenue_motion_id: canonicalMotionId || null,
        business_segment: initialContextPayload.business_segment || null,
        creation_date: initialContextPayload.creation_date || null,
        canonical_classification: canonicalClassification,
        initial_opportunity_context: initialContextPayload,
        summary_status: preservedStatus,
        updated_at: nowIso
      };

      let { error: handoverErr } = await supabase
        .from('pipeline_opportunity_handover_details')
        .upsert(handoverPayload, { onConflict: 'pipeline_id' });

      if (handoverErr && isMissingColumnOrSchemaErr(handoverErr)) {
        const retryCoreHandover = await supabase
          .from('pipeline_opportunity_handover_details')
          .upsert(
            {
              pipeline_id: pipelineId,
              created_by: (existingHandover as any)?.created_by || effectiveCreatedBy,
              source: 'Created',
              source_module: 'RevOS_Pipeline_Direct_Creation',
              framework_version: 'DIRECT_CREATION_v1.0',
              handover_lifecycle_state: 'CREATED',
              canonical_classification: canonicalClassification,
              initial_opportunity_context: initialContextPayload,
              summary_status: preservedStatus,
              updated_at: nowIso
            },
            { onConflict: 'pipeline_id' }
          );
        handoverErr = retryCoreHandover.error;
      }

      if (handoverErr && isMissingColumnOrSchemaErr(handoverErr)) {
        await supabase
          .from('pipeline_opportunity_handover_details')
          .upsert(
            {
              pipeline_id: pipelineId,
              created_by: (existingHandover as any)?.created_by || effectiveCreatedBy,
              source_module: 'RevOS_Pipeline_Direct_Creation',
              framework_version: 'DIRECT_CREATION_v1.0',
              handover_lifecycle_state: 'CREATED',
              canonical_classification: canonicalClassification,
              padif_package: {
                ...(existingHandover?.padif_package || {}),
                source: 'Created',
                initial_opportunity_context: initialContextPayload
              },
              updated_at: nowIso
            },
            { onConflict: 'pipeline_id' }
          );
      }
    } catch (e) {
      console.warn('pipeline_opportunity_handover_details created context note:', e);
    }

    this.emitPortfolioUpdated();

    const savedOpportunity: PipelineOpportunity = {
      ...(savedOppRow as PipelineOpportunity),
      source: 'Created',
      country: initialContextPayload.country,
      business_segment: initialContextPayload.business_segment,
      creation_date: initialContextPayload.creation_date,
      commercial_model: initialContextPayload.commercial_model,
      initial_context: initialContextPayload
    };

    const formRecord: PipelineFormRecord = {
      ...(savedFormRow as PipelineFormRecord),
      pipeline_id: pipelineId,
      company_name: initialContextPayload.company_name,
      opportunity_name: initialContextPayload.opportunity_name,
      opportunity_owner: initialContextPayload.opportunity_owner,
      opportunity_stage: initialContextPayload.opportunity_stage,
      estimated_revenue: formattedRevenue,
      currency_symbol: currencySymbol,
      deal_value: numericDealValue,
      pipeline_stage: initialContextPayload.pipeline_stage,
      expected_close_date: initialContextPayload.expected_closing_date,
      country: initialContextPayload.country,
      business_segment: initialContextPayload.business_segment,
      creation_date: initialContextPayload.creation_date,
      commercial_model: initialContextPayload.commercial_model,
      initial_context: initialContextPayload,
      source: 'Created',
      industry: industryDisplayName,
      revenue_motion: motionDisplayName,
      form_status: isDraftSave ? 'Draft' : 'Saved'
    };

    if (typeof window !== 'undefined') {
      try {
        if (persistedSummaryStatus === 'READY') {
          this.clearCreatedOpportunityDraftCache(pipelineId);
        } else {
          setScopedStorageItem(
            `revos_created_opp_draft_${pipelineId}`,
            JSON.stringify({
              pipeline_id: pipelineId,
              created_by: activeUserId,
              updated_at: nowIso,
              company_name: initialContextPayload.company_name,
              opportunity_name: initialContextPayload.opportunity_name,
              last_saved_section: input.last_saved_section || 'A',
              saved_sections: Array.isArray(input.saved_sections) ? input.saved_sections : [],
              initial_context: initialContextPayload,
              summary_status: persistedSummaryStatus
            }),
            activeUserId
          );
          localStorage.setItem('revos_latest_created_draft_id', pipelineId);
        }
      } catch {}
    }

    return {
      opportunity: savedOpportunity,
      formRecord,
      isNew
    };
  }

  /**
   * List in-progress Created opportunity drafts saved section-by-section before final Submit
   */
  static async listCreatedOpportunityDrafts(
    authUser?: { id?: string; email?: string } | null
  ): Promise<import('../../types/pipeline').CreatedOpportunityDraftRecord[]> {
    const resolvedAuth = authUser?.id ? authUser : await resolveAuthenticatedRevOSUser();
    const userId = resolvedAuth?.id || '';
    if (!userId) return [];

    const draftsById = new Map<
      string,
      import('../../types/pipeline').CreatedOpportunityDraftRecord
    >();
    const excludedPipelineIds = new Set<string>();

    try {
      const activeOrgId = getActiveRevOSOrganizationId();
      let draftQuery = supabase
        .from('pipeline_opportunities')
        .select('*');
      if (activeOrgId) {
        draftQuery = draftQuery.eq('org_id', activeOrgId);
      }
      let { data: oppRows, error: oppListErr } = await draftQuery
        .or('source_system.eq.RevOS_Pipeline_Direct_Creation,source.eq.Created')
        .order('updated_at', { ascending: false })
        .limit(50);

      if (oppListErr) {
        let fallbackDraftQuery = supabase
          .from('pipeline_opportunities')
          .select('*');
        if (activeOrgId) {
          fallbackDraftQuery = fallbackDraftQuery.eq('org_id', activeOrgId);
        }
        const fallbackOppRes = await fallbackDraftQuery
          .eq('source_system', 'RevOS_Pipeline_Direct_Creation')
          .order('updated_at', { ascending: false })
          .limit(50);
        oppRows = fallbackOppRes.data;
      }

      const candidateIds = (oppRows || []).map((o: any) => o?.pipeline_id).filter(Boolean);
      const handoverMap = new Map<string, any>();
      const formMap = new Map<string, any>();
      const assessedIdSet = new Set<string>();
      const evidenceIdSet = new Set<string>();

      if (candidateIds.length > 0) {
        const [{ data: handoverRows }, { data: formRows }, { data: assessRows }, { data: evRows }] =
          await Promise.all([
            supabase
              .from('pipeline_opportunity_handover_details')
              .select('*')
              .in('pipeline_id', candidateIds),
            supabase
              .from('pipeline_form_records')
              .select('*')
              .in('pipeline_id', candidateIds),
            supabase
              .from('pipeline_assessments')
              .select('pipeline_id')
              .in('pipeline_id', candidateIds),
            supabase
              .from('pipeline_evidence')
              .select('pipeline_id')
              .in('pipeline_id', candidateIds)
          ]);

        (handoverRows || []).forEach((h: any) => {
          if (h?.pipeline_id) handoverMap.set(h.pipeline_id, h);
        });
        (formRows || []).forEach((f: any) => {
          if (f?.pipeline_id) formMap.set(f.pipeline_id, f);
        });
        (assessRows || []).forEach((r: any) => {
          if (r?.pipeline_id) assessedIdSet.add(r.pipeline_id);
        });
        (evRows || []).forEach((r: any) => {
          if (r?.pipeline_id) evidenceIdSet.add(r.pipeline_id);
        });
      }

      (oppRows || []).forEach((opp: any) => {
        if (!opp?.pipeline_id) return;

        const handover = handoverMap.get(opp.pipeline_id);
        const form = formMap.get(opp.pipeline_id);
        const summaryStatus = (handover?.summary_status ||
          handover?.padif_package?.initial_context_summary_lifecycle?.summary_status ||
          (handover?.initial_opportunity_context_summary?.summary_sections
            ? 'READY'
            : 'NOT_GENERATED')) as any;
        const meta = (opp.metadata || {}) as Record<string, any>;
        const rawCtx = {
          ...(form?.initial_context && typeof form.initial_context === 'object'
            ? form.initial_context
            : {}),
          ...(handover?.padif_package?.initial_opportunity_context &&
          typeof handover.padif_package.initial_opportunity_context === 'object'
            ? handover.padif_package.initial_opportunity_context
            : {}),
          ...(meta.initial_context && typeof meta.initial_context === 'object'
            ? meta.initial_context
            : {}),
          ...(opp.initial_context && typeof opp.initial_context === 'object'
            ? opp.initial_context
            : {}),
          ...(handover?.initial_opportunity_context &&
          typeof handover.initial_opportunity_context === 'object'
            ? handover.initial_opportunity_context
            : {})
        } as Record<string, any>;

        const ctx = {
          company_name: opp.customer_name === 'Draft Account' ? '' : opp.customer_name || '',
          opportunity_name:
            opp.opportunity_name === 'Draft Opportunity' ? '' : opp.opportunity_name || '',
          industry: opp.industry_name || '',
          revenue_motion: opp.revenue_motion_name || '',
          opportunity_owner: opp.opportunity_owner || '',
          country: opp.country || meta.country || '',
          business_segment: opp.business_segment || meta.business_segment || '',
          creation_date: opp.creation_date || meta.creation_date || '',
          estimated_revenue: Number(opp.deal_value) || 0,
          currency: opp.currency || 'USD',
          expected_closing_date: opp.expected_close_date || '',
          pipeline_stage: opp.pipeline_stage || '',
          opportunity_stage: opp.sales_stage || '',
          commercial_model: opp.commercial_model || meta.commercial_model || '',
          proposed_solution: opp.product_solution || meta.product_solution || '',
          ...rawCtx
        };

        const assessmentStarted = Boolean(meta.assessment_started);
        const assessmentLocked =
          assessmentStarted ||
          assessedIdSet.has(opp.pipeline_id) ||
          evidenceIdSet.has(opp.pipeline_id);

        draftsById.set(opp.pipeline_id, {
          pipeline_id: opp.pipeline_id,
          updated_at: opp.updated_at || handover?.updated_at || new Date().toISOString(),
          company_name: ctx.company_name ?? (opp.customer_name === 'Draft Account' ? '' : opp.customer_name || ''),
          opportunity_name:
            ctx.opportunity_name ??
            (opp.opportunity_name === 'Draft Opportunity' ? '' : opp.opportunity_name || ''),
          last_saved_section: meta.last_saved_section || 'A',
          saved_sections: Array.isArray(meta.saved_sections) ? meta.saved_sections : [],
          initial_context: ctx,
          summary_status: summaryStatus,
          assessment_started: assessmentStarted,
          assessment_locked: assessmentLocked
        });
      });
    } catch (err) {
      console.warn('Error listing created opportunity drafts from Supabase:', err);
    }

    // Merge any locally cached draft snapshots belonging to this user (skipping READY or non-owned records)
    if (typeof window !== 'undefined' && userId) {
      try {
        const scopedDraftPrefix = scopedStorageKey('revos_created_opp_draft_', userId);
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (!key || !key.startsWith(scopedDraftPrefix)) continue;
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (
            parsed?.pipeline_id &&
            parsed.summary_status !== 'READY' &&
            !excludedPipelineIds.has(parsed.pipeline_id) &&
            !draftsById.has(parsed.pipeline_id)
          ) {
            draftsById.set(parsed.pipeline_id, parsed);
          }
        }
      } catch {}
    }

    return Array.from(draftsById.values()).sort((a, b) =>
      String(b.updated_at || '').localeCompare(String(a.updated_at || ''))
    );
  }

  /**
   * Retrieve a single saved Created Opportunity draft by pipeline_id (Owner-Verified)
   */
  static async getCreatedOpportunityDraft(
    pipelineId: string
  ): Promise<import('../../types/pipeline').CreatedOpportunityDraftRecord | null> {
    if (!pipelineId) return null;
    const userId = await resolveAuthenticatedRevOSUserId();
    if (!userId) return null;

    try {
      const [{ data: opp }, { data: handover }, { data: form }, { data: assessRows }, { data: evRows }] =
        await Promise.all([
          supabase
            .from('pipeline_opportunities')
            .select('*')
            .eq('pipeline_id', pipelineId)
            .maybeSingle(),
          supabase
            .from('pipeline_opportunity_handover_details')
            .select('*')
            .eq('pipeline_id', pipelineId)
            .maybeSingle(),
          supabase
            .from('pipeline_form_records')
            .select('*')
            .eq('pipeline_id', pipelineId)
            .maybeSingle(),
          supabase
            .from('pipeline_assessments')
            .select('pipeline_id')
            .eq('pipeline_id', pipelineId)
            .limit(1),
          supabase
            .from('pipeline_evidence')
            .select('pipeline_id')
            .eq('pipeline_id', pipelineId)
            .limit(1)
        ]);

      if (opp || handover || form) {
        const meta = ((opp as any)?.metadata || {}) as Record<string, any>;
        const rawCtx = {
          ...((form as any)?.initial_context && typeof (form as any).initial_context === 'object'
            ? (form as any).initial_context
            : {}),
          ...((handover as any)?.padif_package?.initial_opportunity_context &&
          typeof (handover as any).padif_package.initial_opportunity_context === 'object'
            ? (handover as any).padif_package.initial_opportunity_context
            : {}),
          ...(meta.initial_context && typeof meta.initial_context === 'object'
            ? meta.initial_context
            : {}),
          ...((opp as any)?.initial_context && typeof (opp as any).initial_context === 'object'
            ? (opp as any).initial_context
            : {}),
          ...((handover as any)?.initial_opportunity_context &&
          typeof (handover as any).initial_opportunity_context === 'object'
            ? (handover as any).initial_opportunity_context
            : {})
        };
        const ctx = {
          ...(opp
            ? {
                company_name:
                  (opp as any).customer_name === 'Draft Account'
                    ? ''
                    : (opp as any).customer_name || '',
                opportunity_name:
                  (opp as any).opportunity_name === 'Draft Opportunity'
                    ? ''
                    : (opp as any).opportunity_name || '',
                industry: (opp as any).industry_name || '',
                revenue_motion: (opp as any).revenue_motion_name || '',
                opportunity_owner: (opp as any).opportunity_owner || '',
                country: (opp as any).country || meta.country || '',
                business_segment: (opp as any).business_segment || meta.business_segment || '',
                creation_date: (opp as any).creation_date || meta.creation_date || '',
                estimated_revenue: Number((opp as any).deal_value) || 0,
                currency: (opp as any).currency || 'USD',
                expected_closing_date: (opp as any).expected_close_date || '',
                pipeline_stage: (opp as any).pipeline_stage || '',
                opportunity_stage: (opp as any).sales_stage || '',
                commercial_model: (opp as any).commercial_model || meta.commercial_model || '',
                proposed_solution: (opp as any).product_solution || meta.product_solution || ''
              }
            : {}),
          ...rawCtx
        };
        const assessmentStarted = Boolean(meta.assessment_started);
        const assessmentLocked =
          assessmentStarted ||
          (Array.isArray(assessRows) && assessRows.length > 0) ||
          (Array.isArray(evRows) && evRows.length > 0);
        const resolvedSummaryStatus = ((handover as any)?.summary_status ||
          (handover as any)?.padif_package?.initial_context_summary_lifecycle?.summary_status ||
          ((handover as any)?.initial_opportunity_context_summary?.summary_sections
            ? 'READY'
            : 'NOT_GENERATED')) as any;
        return {
          pipeline_id: pipelineId,
          updated_at:
            (opp as any)?.updated_at ||
            (handover as any)?.updated_at ||
            new Date().toISOString(),
          company_name:
            ctx.company_name ??
            ((opp as any)?.customer_name === 'Draft Account'
              ? ''
              : (opp as any)?.customer_name || ''),
          opportunity_name:
            ctx.opportunity_name ??
            ((opp as any)?.opportunity_name === 'Draft Opportunity'
              ? ''
              : (opp as any)?.opportunity_name || ''),
          last_saved_section: meta.last_saved_section || 'A',
          saved_sections: Array.isArray(meta.saved_sections) ? meta.saved_sections : [],
          initial_context: ctx,
          summary_status: resolvedSummaryStatus,
          assessment_started: assessmentStarted,
          assessment_locked: assessmentLocked
        };
      }
    } catch (err) {
      console.warn('Error fetching created opportunity draft:', err);
    }

    if (typeof window !== 'undefined') {
      try {
        const raw = getScopedStorageItem(`revos_created_opp_draft_${pipelineId}`, userId);
        if (raw) return JSON.parse(raw);
      } catch {}
    }
    return null;
  }

  static clearCreatedOpportunityDraftCache(pipelineId?: string | null): void {
    if (typeof window === 'undefined') return;
    try {
      const latest = localStorage.getItem('revos_latest_created_draft_id');
      if (!pipelineId || latest === pipelineId) {
        localStorage.removeItem('revos_latest_created_draft_id');
      }
      removeScopedStorageItem('revos_latest_created_draft_id');
      if (pipelineId) {
        removeScopedStorageItem(`revos_created_opp_draft_${pipelineId}`);
        localStorage.removeItem(`revos_created_opp_draft_${pipelineId}`);
      }
    } catch {}
  }

  /**
   * 15. Edge Function: Generate Initial Opportunity Context Summary ("Created" Opportunities Only)
   * Invokes dedicated action inside `/supabase/functions/pipeline-assessment/index.ts`.
   */
  static async generateInitialOpportunityContextSummary(
    pipelineId: string,
    options?: { forceRegenerate?: boolean; retry?: boolean }
  ): Promise<{
    status: string;
    from_cache?: boolean;
    is_stale?: boolean;
    pipeline_id: string;
    source_category: 'Created';
    summary_status: 'NOT_GENERATED' | 'GENERATING' | 'READY' | 'FAILED';
    summary_version: number;
    summary_generated_at?: string | null;
    model_identifier?: string;
    summary?: import('../../types/pipeline').InitialOpportunityContextSummaryPayload | null;
    summary_history?: import('../../types/pipeline').InitialOpportunityContextSummaryHistoryEntry[];
  }> {
    if (!pipelineId) {
      throw new Error('pipeline_id is required to generate Initial Opportunity Context Summary.');
    }
    await this.assertOwnedPipeline(pipelineId);
    const activeOrgId = getActiveRevOSOrganizationId();

    const { data, error } = await supabase.functions.invoke('pipeline-assessment', {
      body: {
        action: 'generate-initial-opportunity-context-summary',
        pipeline_id: pipelineId,
        pipeline_opportunity_id: pipelineId,
        force_regenerate: Boolean(options?.forceRegenerate),
        retry: Boolean(options?.retry),
        ...(activeOrgId ? { organization_id: activeOrgId } : {})
      }
    });

    if (error) {
      let parsedErr: any = null;
      try {
        if (error.context && typeof error.context.json === 'function') {
          parsedErr = await error.context.json();
        } else if (error.context && typeof error.context.text === 'function') {
          const txt = await error.context.text();
          parsedErr = JSON.parse(txt);
        }
      } catch {}

      const msg =
        parsedErr?.error ||
        parsedErr?.message ||
        error.message ||
        'Initial Opportunity Context Summary generation failed.';
      const wrapped: any = new Error(msg);
      wrapped.code = parsedErr?.code || 'SUMMARY_GENERATION_FAILED';
      wrapped.summary_status = parsedErr?.summary_status || 'FAILED';
      wrapped.retryable = parsedErr?.retryable !== false;
      wrapped.httpStatus = error?.context?.status;
      throw wrapped;
    }

    if (data?.error) {
      const wrapped: any = new Error(data.error);
      wrapped.code = data.code || 'SUMMARY_GENERATION_FAILED';
      wrapped.summary_status = data.summary_status || 'FAILED';
      wrapped.retryable = data.retryable !== false;
      throw wrapped;
    }

    if (data?.summary_status === 'READY') {
      this.emitPortfolioUpdated();
    }

    return data;
  }

  /**
   * 16. Edge Function: Get Initial Opportunity Context Summary Status & Staleness
   */
  static async getInitialOpportunityContextSummaryStatus(pipelineId: string): Promise<{
    pipeline_id: string;
    summary_status: 'NOT_GENERATED' | 'GENERATING' | 'READY' | 'FAILED';
    summary_version: number;
    is_stale: boolean;
    summary_generated_at?: string | null;
    summary_error?: string | null;
    summary?: import('../../types/pipeline').InitialOpportunityContextSummaryPayload | null;
    summary_history?: import('../../types/pipeline').InitialOpportunityContextSummaryHistoryEntry[];
  }> {
    if (!pipelineId) {
      return {
        pipeline_id: '',
        summary_status: 'NOT_GENERATED',
        summary_version: 0,
        is_stale: false,
        summary: null,
        summary_history: []
      };
    }

    try {
      const activeOrgId = getActiveRevOSOrganizationId();
      const { data, error } = await supabase.functions.invoke('pipeline-assessment', {
        body: {
          action: 'get-initial-opportunity-context-summary',
          pipeline_id: pipelineId,
          pipeline_opportunity_id: pipelineId,
          ...(activeOrgId ? { organization_id: activeOrgId } : {})
        }
      });
      if (!error && data && !data.error) {
        return data;
      }
    } catch (e) {
      console.warn('getInitialOpportunityContextSummaryStatus edge fallback:', e);
    }

    const handover = await this.getOpportunityHandoverDetail(pipelineId);
    return {
      pipeline_id: pipelineId,
      summary_status: (handover?.summary_status as any) || 'NOT_GENERATED',
      summary_version: Number(handover?.summary_version || 0),
      is_stale: Boolean(handover?.is_stale),
      summary_generated_at: handover?.summary_generated_at || null,
      summary_error: handover?.summary_error || null,
      summary: (handover?.initial_opportunity_context_summary as any) || null,
      summary_history: []
    };
  }

  /**
   * 17. Manually persist / re-save generated Initial Opportunity Context Summary into Supabase
   *     (`public.pipeline_opportunity_handover_details`).
   */
  static async saveInitialOpportunityContextSummary(
    pipelineId: string,
    summaryPayload: import('../../types/pipeline').InitialOpportunityContextSummaryPayload,
    options?: {
      summaryVersion?: number;
      summaryGeneratedAt?: string | null;
      summaryHistory?: import('../../types/pipeline').InitialOpportunityContextSummaryHistoryEntry[];
      industry?: string;
      industryId?: string;
      revenueMotion?: string;
      revenueMotionId?: string;
    }
  ): Promise<{ savedAt: string; summaryVersion: number }> {
    if (!pipelineId) {
      throw new Error('pipeline_id is required to save Initial Opportunity Context Summary.');
    }
    if (!summaryPayload || !summaryPayload.summary_sections) {
      throw new Error('Generated summary content is required before saving.');
    }
    const userId = await this.assertOwnedPipeline(pipelineId);

    const nowIso = new Date().toISOString();
    const effectiveVersion =
      Number(options?.summaryVersion ?? summaryPayload.summary_metadata?.version ?? 1) || 1;
    const effectiveGeneratedAt =
      options?.summaryGeneratedAt || summaryPayload.summary_metadata?.generated_at || nowIso;

    const existingHandover = await this.getOpportunityHandoverDetail(pipelineId);

    const resolvedIndustry =
      (options?.industry || summaryPayload.summary_metadata?.industry || existingHandover?.industry || '').trim();
    const resolvedRevenueMotion =
      (
        options?.revenueMotion ||
        summaryPayload.summary_metadata?.revenue_motion ||
        existingHandover?.revenue_motion ||
        ''
      ).trim();

    const canonicalIndustryId =
      options?.industryId ||
      summaryPayload.summary_metadata?.industry_id ||
      existingHandover?.industry_id ||
      (resolvedIndustry ? PipelineConfigService.normalizeIndustryId(resolvedIndustry).canonicalId : '');
    const canonicalMotionId =
      options?.revenueMotionId ||
      summaryPayload.summary_metadata?.revenue_motion_id ||
      existingHandover?.revenue_motion_id ||
      (resolvedRevenueMotion
        ? PipelineConfigService.normalizeRevenueMotionId(resolvedRevenueMotion)
        : '');

    const enrichedSummaryPayload: import('../../types/pipeline').InitialOpportunityContextSummaryPayload = {
      ...summaryPayload,
      summary_metadata: {
        ...summaryPayload.summary_metadata,
        ...(resolvedIndustry ? { industry: resolvedIndustry } : {}),
        ...(canonicalIndustryId ? { industry_id: canonicalIndustryId } : {}),
        ...(resolvedRevenueMotion ? { revenue_motion: resolvedRevenueMotion } : {}),
        ...(canonicalMotionId ? { revenue_motion_id: canonicalMotionId } : {})
      }
    };

    const fullPayload: Record<string, unknown> = {
      pipeline_id: pipelineId,
      created_by: (existingHandover as any)?.created_by || userId,
      source: 'Created',
      source_module: existingHandover?.source_module || 'RevOS_Pipeline_Direct_Creation',
      framework_version: existingHandover?.framework_version || 'DIRECT_CREATION_v1.0',
      handover_lifecycle_state: existingHandover?.handover_lifecycle_state || 'CREATED',
      industry: resolvedIndustry || null,
      industry_id: canonicalIndustryId || null,
      revenue_motion: resolvedRevenueMotion || null,
      revenue_motion_id: canonicalMotionId || null,
      initial_opportunity_context_summary: enrichedSummaryPayload,
      summary_status: 'READY',
      summary_error: null,
      summary_generated_at: effectiveGeneratedAt,
      summary_version: effectiveVersion,
      summary_history: [],
      summary_input_hash: enrichedSummaryPayload.summary_metadata?.input_hash || null,
      summary_model_identifier: enrichedSummaryPayload.summary_metadata?.model_identifier || null,
      summary_prompt_version: enrichedSummaryPayload.summary_metadata?.prompt_version || null,
      updated_at: nowIso
    };

    let { error } = await supabase
      .from('pipeline_opportunity_handover_details')
      .upsert(fullPayload, { onConflict: 'pipeline_id' });

    const isMissingColumnErr = (err: any) =>
      Boolean(
        err &&
          (err.code === 'PGRST204' ||
            err.code === '42703' ||
            /column .* does not exist/i.test(err.message || '') ||
            /could not find the .* column/i.test(err.message || ''))
      );

    if (error && isMissingColumnErr(error)) {
      const retryCore = await supabase
        .from('pipeline_opportunity_handover_details')
        .upsert(
          {
            pipeline_id: pipelineId,
            created_by: userId,
            source: 'Created',
            source_module: existingHandover?.source_module || 'RevOS_Pipeline_Direct_Creation',
            framework_version: existingHandover?.framework_version || 'DIRECT_CREATION_v1.0',
            handover_lifecycle_state: existingHandover?.handover_lifecycle_state || 'CREATED',
            initial_opportunity_context_summary: enrichedSummaryPayload,
            summary_status: 'READY',
            summary_error: null,
            summary_generated_at: effectiveGeneratedAt,
            padif_package: {
              ...(existingHandover?.padif_package || {}),
              source: 'Created',
              initial_context_summary_lifecycle: {
                summary_status: 'READY',
                summary_version: effectiveVersion,
                summary_history: [],
                summary_input_hash: enrichedSummaryPayload.summary_metadata?.input_hash || null,
                summary_model_identifier:
                  enrichedSummaryPayload.summary_metadata?.model_identifier || null,
                summary_prompt_version:
                  enrichedSummaryPayload.summary_metadata?.prompt_version || null,
                industry: resolvedIndustry || null,
                industry_id: canonicalIndustryId || null,
                revenue_motion: resolvedRevenueMotion || null,
                revenue_motion_id: canonicalMotionId || null
              }
            },
            updated_at: nowIso
          },
          { onConflict: 'pipeline_id' }
        );
      error = retryCore.error;
    }

    if (error) {
      throw new Error(
        `Failed to save Initial Opportunity Context Summary to Supabase: ${error.message}`
      );
    }

    this.emitPortfolioUpdated();
    return { savedAt: nowIso, summaryVersion: effectiveVersion };
  }

  /**
   * 18. Business Case Intelligence Integration (VE -> Pipeline Assessment)
   */
  private static async invokePipelineBciAction<T>(
    pipelineId: string,
    action: string,
    accessMode: 'view' | 'edit',
    payload: Record<string, unknown> = {}
  ): Promise<T> {
    if (!pipelineId) {
      const err: any = new Error('pipeline_id is required.');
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
      } catch {}

      const cleanMessage =
        parsedErr?.error ||
        parsedErr?.message ||
        (error as any)?.message ||
        `Failed to execute ${action}.`;
      const wrapped: any = new Error(cleanMessage);
      wrapped.code = parsedErr?.code || 'PIPELINE_BCI_ERROR';
      wrapped.httpStatus = (error as any)?.context?.status || parsedErr?.status;
      wrapped.details = parsedErr?.details;
      throw wrapped;
    }

    if (data?.error) {
      const wrapped: any = new Error(String(data.error));
      wrapped.code = data.code || 'PIPELINE_BCI_ERROR';
      wrapped.details = data.details;
      throw wrapped;
    }

    return data as T;
  }

  static async listEligibleBusinessCases(
    pipelineId: string
  ): Promise<ListEligibleBusinessCasesResponse> {
    return this.invokePipelineBciAction<ListEligibleBusinessCasesResponse>(
      pipelineId,
      'list-eligible-business-cases',
      'view'
    );
  }

  static async getBusinessCaseIntegration(
    pipelineId: string
  ): Promise<GetBusinessCaseIntegrationResponse> {
    return this.invokePipelineBciAction<GetBusinessCaseIntegrationResponse>(
      pipelineId,
      'get-business-case-integration',
      'view'
    );
  }

  static async saveBusinessCaseSelection(
    pipelineId: string,
    params: {
      is_enabled: boolean;
      ve_business_case_id?: string | null;
      ve_business_case_version_id?: string | null;
      clear_selection?: boolean;
    }
  ): Promise<SaveBusinessCaseSelectionResponse> {
    return this.invokePipelineBciAction<SaveBusinessCaseSelectionResponse>(
      pipelineId,
      'save-business-case-selection',
      'edit',
      {
        is_enabled: params.is_enabled,
        ...(params.ve_business_case_id !== undefined
          ? { ve_business_case_id: params.ve_business_case_id }
          : {}),
        ...(params.ve_business_case_version_id !== undefined
          ? { ve_business_case_version_id: params.ve_business_case_version_id }
          : {}),
        ...(params.clear_selection ? { clear_selection: true } : {})
      }
    );
  }

  static async extractBusinessCaseIntelligence(
    pipelineId: string,
    params?: {
      ve_business_case_id?: string;
      ve_business_case_version_id?: string;
    }
  ): Promise<ExtractBusinessCaseIntelligenceResponse> {
    return this.invokePipelineBciAction<ExtractBusinessCaseIntelligenceResponse>(
      pipelineId,
      'extract-business-case-intelligence',
      'edit',
      {
        ...(params?.ve_business_case_id ? { ve_business_case_id: params.ve_business_case_id } : {}),
        ...(params?.ve_business_case_version_id
          ? { ve_business_case_version_id: params.ve_business_case_version_id }
          : {})
      }
    );
  }

  static async refreshBusinessCaseIntelligence(
    pipelineId: string,
    params?: {
      ve_business_case_id?: string;
      ve_business_case_version_id?: string;
    }
  ): Promise<ExtractBusinessCaseIntelligenceResponse> {
    return this.invokePipelineBciAction<ExtractBusinessCaseIntelligenceResponse>(
      pipelineId,
      'refresh-business-case-intelligence',
      'edit',
      {
        ...(params?.ve_business_case_id ? { ve_business_case_id: params.ve_business_case_id } : {}),
        ...(params?.ve_business_case_version_id
          ? { ve_business_case_version_id: params.ve_business_case_version_id }
          : {})
      }
    );
  }
}


