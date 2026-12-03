import {
  PipelineFormRecord,
  PipelineOpportunity,
  PipelineOpportunityHandoverDetail
} from '../../types/pipeline';

export function isCreatedOpportunitySource(params: {
  opportunity?: Partial<PipelineOpportunity> | null;
  handoverDetail?: Partial<PipelineOpportunityHandoverDetail> | null;
  formRecord?: Partial<PipelineFormRecord> | null;
}): boolean {
  const { opportunity, handoverDetail, formRecord } = params;
  if (!opportunity && !handoverDetail && !formRecord) return false;

  const oppMeta = (opportunity?.metadata as Record<string, any> | undefined) || {};
  const padifPkg = (handoverDetail?.padif_package as Record<string, any> | undefined) || {};

  // Authoritative Direct Creation markers take precedence over a defaulted 'Inherited' column value
  if (
    opportunity?.source_system === 'RevOS_Pipeline_Direct_Creation' ||
    oppMeta.creation_origin === 'RevOS_Pipeline_Direct_Creation' ||
    handoverDetail?.source_module === 'RevOS_Pipeline_Direct_Creation' ||
    handoverDetail?.handover_lifecycle_state === 'CREATED' ||
    handoverDetail?.framework_version === 'DIRECT_CREATION_v1.0' ||
    String(padifPkg.source || '').trim().toLowerCase() === 'created' ||
    (String(opportunity?.pipeline_id || '').startsWith('PIPE_DIRECT_') &&
      !opportunity?.opportunity_id &&
      !opportunity?.lead_id)
  ) {
    return true;
  }

  const rawCandidates = [
    opportunity?.source,
    oppMeta.source,
    handoverDetail?.source,
    formRecord?.source
  ];

  return rawCandidates.some((val) => String(val || '').trim().toLowerCase() === 'created');
}

export function resolveOpportunitySourceCategory(params: {
  opportunity?: Partial<PipelineOpportunity> | null;
  handoverDetail?: Partial<PipelineOpportunityHandoverDetail> | null;
  formRecord?: Partial<PipelineFormRecord> | null;
}): 'Created' | 'Inherited' | '' {
  if (isCreatedOpportunitySource(params)) {
    return 'Created';
  }

  const { opportunity, handoverDetail, formRecord } = params;
  const oppMeta = (opportunity?.metadata as Record<string, any> | undefined) || {};
  const rawSource = String(
    opportunity?.source ||
      oppMeta.source ||
      handoverDetail?.source ||
      formRecord?.source ||
      ''
  )
    .trim()
    .toLowerCase();

  if (
    rawSource === 'inherited' ||
    Boolean(opportunity?.opportunity_id) ||
    Boolean(opportunity?.lead_id) ||
    opportunity?.source_system === 'RevOS_Opportunity_Qualification' ||
    Boolean(oppMeta.upstream_source)
  ) {
    return 'Inherited';
  }

  return '';
}

/**
 * Identifies corrupted synthetic fallback rows previously inserted into `pipeline_opportunities`
 * when an invalid/unmatched `PIPE_*` (e.g., `PIPE_DIRECT_*`) ID fell through Step 4 in
 * `getOrCreatePipelineOpportunity`. Real `Created` and real `Inherited` rows never satisfy this check.
 */
export function isSyntheticShadowPipelineOpportunity(
  opp?: Partial<PipelineOpportunity> | null
): boolean {
  if (!opp || isCreatedOpportunitySource({ opportunity: opp })) return false;

  const oppId = String(opp.opportunity_id || '').trim();
  const leadId = String(opp.lead_id || '').trim();
  const pipeId = String(opp.pipeline_id || '').trim();
  const pointsToPipelineId =
    oppId.startsWith('PIPE_') ||
    leadId.startsWith('PIPE_') ||
    pipeId.startsWith('PIPE_PIPEDIRE_');

  if (!pointsToPipelineId) return false;

  const isDirectPipelinePointer =
    oppId.startsWith('PIPE_DIRECT_') ||
    leadId.startsWith('PIPE_DIRECT_') ||
    pipeId.startsWith('PIPE_PIPEDIRE_');

  const isSyntheticFallbackCopy =
    String(opp.customer_name || '').trim() === 'Enterprise Customer' &&
    String(opp.opportunity_name || '').trim() === 'Enterprise Customer Opportunity' &&
    opp.source_system === 'RevOS_Opportunity_Qualification';

  return isDirectPipelinePointer || isSyntheticFallbackCopy;
}

