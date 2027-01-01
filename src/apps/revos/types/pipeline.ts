/**
 * RevOS Pipeline Assessment Engine - Core TypeScript Types
 * Governed by:
 *   - Pipeline Technical Design Specification v1.1
 *   - Pipeline Assessment Data Inheritance Framework v1.0 (PADIF)
 *   - Pipeline SWOT Intelligence Master Schema v1.0
 *   - Pipeline Assessment Rules v1.1
 */

export type CanonicalRevenueMotionId = 
  | 'RM01_Digital_Solution_Selling'
  | 'RM02_Professional_Solution_Services'
  | 'RM03_Digital_Transformation_OT'
  | 'RM04_Engineering_Project_Solutions'
  | 'RM05_Project_Procurement'
  | 'RM06_Generic_Solution_Selling';

export type PADFDimensionId =
  | 'PA1_Customer_Value_and_Urgency'
  | 'PA2_Buying_Center_and_Influence'
  | 'PA3_Buying_Process_and_Decision_Control'
  | 'PA4_Solution_and_Value_Proposition'
  | 'PA5_Competitive_Position'
  | 'PA6_Commercial_and_Deal_Structure'
  | 'PA7_Sales_Execution_and_Deal_Readiness'
  | 'PA8_Deal_Momentum_Risk_and_Closeability';

export type SWOTCategory = 'strength' | 'weakness' | 'opportunity' | 'threat';

export type TOWSType = 'SO' | 'WO' | 'ST' | 'WT';

export type RuntimeRelationshipType = 
  | 'SUPPORTS'
  | 'CONTRADICTS'
  | 'QUALIFIES'
  | 'CONTEXTUALIZES'
  | 'GAP_SIGNAL'
  | 'CHANGE_SIGNAL';

export type RuntimePolarityType =
  | 'POSITIVE'
  | 'NEGATIVE'
  | 'MIXED'
  | 'NEUTRAL'
  | 'UNDETERMINED';

export type EvidenceGapType =
  | 'missing_evidence'
  | 'insufficient_evidence'
  | 'conflicting_evidence'
  | 'outdated_evidence'
  | 'unverified_assumption';

export interface PipelineOpportunity {
  id?: string;
  pipeline_id: string;
  lead_id?: string;
  opportunity_id?: string;
  tenant_id?: string;
  customer_id?: string;
  customer_name: string;
  opportunity_name: string;
  industry_id: string;
  industry_name: string;
  revenue_motion_id: CanonicalRevenueMotionId | string;
  revenue_motion_name: string;
  deal_value: number;
  currency: string;
  sales_stage: string;
  pipeline_stage: string;
  forecast_category?: string;
  expected_close_date?: string;
  opportunity_owner: string;
  country?: string;
  campaign_assignment?: string;
  business_segment?: string;
  product_solution?: string;
  commercial_model?: string;
  creation_date?: string;
  initial_context?: CreatedOpportunityContextPayload;
  created_by?: string;
  org_id?: string | null;
  owner_membership_id?: string | null;
  organizational_unit_id?: string | null;
  access_mode?: 'view' | 'edit';
  can_edit?: boolean;
  can_delete?: boolean;
  can_reassign?: boolean;
  owner_email?: string;
  lifecycle_status: 'ACTIVE' | 'ON_HOLD' | 'CLOSED_WON' | 'CLOSED_LOST';
  source?: string;
  source_system?: string;
  metadata?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

export interface PipelineInheritance {
  id?: string;
  inheritance_id: string;
  pipeline_id: string;
  opportunity_id?: string;
  lead_id?: string;
  source_qualification_id?: string;
  source?: string;
  source_module: string;
  framework_version: string;
  qualification_decision?: string;
  qualification_score?: number;
  qualification_confidence?: number;
  inherited_payload: Record<string, unknown>;
  validation_status: 'VALIDATED' | 'REQUIRES_REVALIDATION' | 'SUPERSEDED';
  inherited_at?: string;
  revalidated_at?: string;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PipelineEvidence {
  id?: string;
  evidence_instance_id: string;
  pipeline_id: string;
  evidence_object_id?: string;
  evidence_type: string;
  evidence_statement: string;
  source_type: string;
  source_reference?: string;
  source_date?: string;
  recorded_by?: string;
  verification_status: 'VERIFIED' | 'UNVERIFIED' | 'CONTRADICTED' | 'STALE';
  evidence_quality: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
  evidence_confidence: number; // 0 - 100 Knowledge Base scale
  customer_confirmed: boolean;
  freshness_days?: number;
  notes?: string;
  metadata?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

export interface PipelineEvidenceRelationship {
  id?: string;
  relationship_id: string;
  evidence_instance_id: string;
  pipeline_id: string;
  target_factor_id?: string;
  target_dimension_id?: PADFDimensionId | string;
  mapping_source?: string;
  mapping_relevance: 'DIRECT' | 'SUPPORTING' | 'INDIRECT';
  runtime_relationship: RuntimeRelationshipType;
  runtime_polarity: RuntimePolarityType;
  runtime_interpretation?: string;
  evaluation_reference?: string;
  created_at?: string;
}

export type PipelineHealthIndicator = 'Strong' | 'Moderate' | 'Weak' | 'Critical';

export interface PipelineWhyAssessmentChain {
  evidence: string;
  interpretation: string;
  assessment: string;
  business_implication: string;
}

export interface PipelineExecutiveSummary {
  overall_assessment?: string;
  qualification_continuity_summary?: string;
  primary_reason?: string;
  current_strengths?: string[];
  key_constraints?: string[];
  key_risks?: string[];
  evidence_gaps?: string[];
  priority_actions?: string[];
  why_this_assessment?: PipelineWhyAssessmentChain;
  longitudinal_trend?: string;
  reasoning_duration_ms?: number;
  source_category?: 'Inherited' | 'Created' | string;
  initial_intelligence_provenance?: InitialIntelligenceProvenance;
}

export interface PipelinePADFDimensionAudit {
  dimension_code: string;
  dimension_name: string;
  score: number;
  confidence: number;
  assessment: string;
  evidence_strength: string;
  short_interpretation?: string;
  strengths: string[];
  weaknesses: string[];
  contradictory_qualifying_evidence?: string[];
  related_swot_factors?: string[];
  evidence_gaps?: string[];
  business_impact?: string;
  risks?: string[];
  ai_reasoning?: string;
  improvement_direction?: string;
  recommended_actions?: string[];
  historical_score?: number;
  score_delta?: number;
}

export interface PipelineQuestionSignalAudit {
  evidence_instance_id?: string;
  evidence_object_id: string;
  evidence_name: string;
  question_text?: string;
  dimension_code: string;
  dimension_name?: string;
  signal_score: number;
  matched_type: 'positive' | 'negative' | 'neutral';
  identification_assessment: string;
  evidence_statement: string;
  evidence_type: string;
  source_type: string;
  verification_status: string;
  evidence_quality: string;
  evidence_confidence: number;
  customer_confirmed?: boolean;
  mapping_relevance: 'DIRECT' | 'SUPPORTING' | 'INDIRECT' | string;
  runtime_relationship: RuntimeRelationshipType | string;
  runtime_polarity: RuntimePolarityType | string;
  linked_swot_factors: string[];
  linked_padf_dimensions: string[];
  tags?: Array<{
    label: string;
    type: 'positive' | 'negative' | 'neutral' | 'dimension';
  }>;
}

export interface PipelineObservedEvidenceItem {
  evidence_object_id?: string;
  title: string;
  dimension_code?: string;
  source_type?: string;
  verification_status?: string;
  finding_summary: string;
}

export interface PipelineAICognitiveReasoning {
  decision_summary: string;
  dimensional_diagnostics?: Array<{
    dimension_code: string;
    dimension_name: string;
    diagnostic: string;
  }>;
}

export interface PipelineRecommendedActionItem {
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | string;
  action: string;
  related_dimension: string;
  expected_impact: string;
  owner?: string;
  timeframe?: string;
  source_attribution?: PaCiSourceAttribution;
  ci_reference_ids?: string[];
  ve_reference_ids?: string[];
}

export type WinningStrategyExecutionStatus =
  | 'PROPOSED'
  | 'APPROVED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'SUPERSEDED';

export interface WinningStrategyCausalChain {
  assessment_weakness_or_threat: string;
  evidence_and_business_implication: string;
  strategic_objective: string;
  tows_response: string;
  existing_risk_and_winability_context: string;
  recommended_action: string;
  expected_evidence_of_improvement: string;
}

export interface WinningStrategySupportingSWOT {
  factor_id: string;
  factor_name: string;
  classification?: string;
}

export interface WinningStrategySupportingEvidence {
  evidence_object_id: string;
  title: string;
  dimension_code?: string;
  signal_score?: number;
  evidence_snippet?: string;
}

export interface WinningStrategyRelatedRisk {
  risk_id: string;
  risk_title: string;
  severity?: string;
}

export interface WinningStrategyActionItem {
  action_title: string;
  action_description: string;
  owner_role?: string;
  timeframe?: string;
  expected_outcome?: string;
  source_attribution?: PaCiSourceAttribution;
  ci_reference_ids?: string[];
  target_competitor?: string;
}

export interface PipelineWinningStrategy {
  strategy_id: string;
  title: string;
  strategic_objective: string; // Q1
  condition_to_change: string; // Q2
  why_condition_important: string; // Q3
  tows_category?: TOWSType | 'NONE' | string;
  linked_tows_strategy_ids?: string[];
  linked_padf_dimensions?: string[];
  supporting_swot_factors: WinningStrategySupportingSWOT[];
  supporting_evidence: WinningStrategySupportingEvidence[]; // Q4
  related_formal_risks: WinningStrategyRelatedRisk[];
  strategic_rationale: string;
  expected_impact: string; // Strictly directional unless deterministically computed
  probability_and_quality_influence: string; // Q8 (strictly directional)
  feasibility: 'HIGH' | 'MODERATE' | 'CHALLENGING' | string;
  feasibility_notes?: string;
  dependencies: string[]; // Q6
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | string;
  recommended_actions: WinningStrategyActionItem[]; // Q5
  expected_evidence_of_improvement: string[]; // Q7
  execution_status: WinningStrategyExecutionStatus;
  causal_chain: WinningStrategyCausalChain;
  source_attribution?: PaCiSourceAttribution;
  source_provenance?: string;
  claim_reliability?: 'Evidence-Backed' | 'Assumption' | 'Hypothesis' | string;
  ve_reference_ids?: string[];
  bva_dimension_ids?: string[];
  ci_reference_ids?: string[];
  ci_findings?: Record<string, unknown> | null;
}

export interface PipelineWinningStrategySummary {
  customer_objectives_and_outcomes: string;
  opportunity_business_conditions: string;
  competitive_circumstances: string;
  primary_winning_thesis: string;
  top_strategy_id?: string;
  winability_context_note?: string;
}

export interface PipelineAssessment {
  id?: string;
  assessment_id: string;
  pipeline_id: string;
  assessment_sequence: number;
  assessment_status: 'INITIALIZING' | 'IN_PROGRESS' | 'COMPLETED' | 'PARTIALLY_COMPLETED' | 'FAILED';
  trigger_type: 'INITIAL_ASSESSMENT' | 'EVIDENCE_UPDATE' | 'REASSESSMENT' | 'STAGE_CHANGE';
  base_winability: number; // 0 - 100 deterministic
  risk_adjusted_winability: number; // 0 - 100 deterministic
  pipeline_health: 'STRONG' | 'HEALTHY' | 'MODERATE' | 'AT_RISK' | 'CRITICAL';
  assessment_confidence: number; // 0 - 100
  configuration_version: string;
  evidence_kb_version: string;
  rules_version: string;
  reasoning_prompt_version: string;
  model_identifier: string;
  raw_reasoning_output?: {
    primary_reason?: string;
    health_indicator?: PipelineHealthIndicator;
    opportunity_source_category?: 'Inherited' | 'Created' | string;
    initial_intelligence_provenance?: InitialIntelligenceProvenance;
    executive_summary_v2?: PipelineExecutiveSummary;
    padf_dimension_narratives?: PipelinePADFDimensionAudit[];
    evidence_assessments?: PipelineQuestionSignalAudit[];
    observed_supporting_evidence?: PipelineObservedEvidenceItem[];
    ai_cognitive_reasoning?: PipelineAICognitiveReasoning;
    recommended_next_actions?: PipelineRecommendedActionItem[];
    winning_strategies?: PipelineWinningStrategy[];
    winning_strategy_summary?: PipelineWinningStrategySummary;
    [key: string]: unknown;
  };
  opportunity_source_category?: 'Inherited' | 'Created' | string | null;
  initial_intelligence_source_type?:
    | 'inherited_lead_qualification'
    | 'initial_opportunity_context_summary'
    | 'unavailable'
    | string
    | null;
  initial_intelligence_source_id?: string | null;
  initial_intelligence_summary_version?: number | null;
  initial_intelligence_status?: string | null;
  initial_intelligence_provenance?: InitialIntelligenceProvenance | null;
  reasoning_mode?: PipelineReasoningMode;
  business_case_used?: boolean;
  business_case_provenance?: BciProvenanceSummary | null;
  bva_summary?: BciBvaSummary | null;
  ci_used?: boolean;
  competitive_intelligence_used?: boolean;
  ci_snapshot_id?: string | null;
  ci_provenance?: CiProvenanceSummary | null;
  ci_findings?: Record<string, unknown> | null;
  executive_summary?: PipelineExecutiveSummary;
  created_by?: string;
  completed_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface InitialIntelligenceProvenance {
  opportunity_source_category: 'Inherited' | 'Created';
  initial_intelligence_source_type:
    | 'inherited_lead_qualification'
    | 'initial_opportunity_context_summary'
    | 'unavailable';
  intended_source_type?:
    | 'inherited_lead_qualification'
    | 'initial_opportunity_context_summary';
  availability_status:
    | 'AVAILABLE'
    | 'READY'
    | 'READY_STALE_WARNING'
    | 'UNAVAILABLE_FAILED'
    | 'UNAVAILABLE_MISSING';
  source_record_id?: string | null;
  summary_version?: number | null;
  summary_generated_at?: string | null;
  summary_input_hash?: string | null;
  summary_model_identifier?: string | null;
  summary_prompt_version?: string | null;
  summary_error?: string | null;
  is_stale?: boolean;
  is_independently_verified_evidence: boolean;
  client_override_ignored?: boolean;
  provenance_note: string;
}

export interface PipelinePADFResult {
  id?: string;
  assessment_id: string;
  pipeline_id: string;
  dimension_id: PADFDimensionId | string;
  dimension_name: string;
  dimension_score: number; // 0 - 100 deterministic
  assessment_state: 'STRONG' | 'HEALTHY' | 'MODERATE' | 'VULNERABLE' | 'UNKNOWN';
  evidence_coverage: 'COMPLETE' | 'PARTIAL' | 'MINIMAL' | 'NONE';
  key_strengths?: string[];
  key_weaknesses?: string[];
  evidence_references?: string[];
  business_implications?: string;
  recommended_actions?: string[];
  created_at?: string;
}

export interface PipelineSWOTResult {
  id?: string;
  assessment_id: string;
  pipeline_id: string;
  factor_id: string;
  factor_name: string;
  factor_type: SWOTCategory;
  factor_layer: 'universal_baseline' | 'revenue_motion_override' | 'industry_override';
  strategic_impact: number; // 1 - 5 ordinal
  evidence_confidence: number; // 1 - 5 ordinal
  relevance: number; // 1 - 5 ordinal
  urgency: number; // 1 - 5 ordinal
  manageability: number; // 1 - 5 ordinal
  winability_influence: number; // 1 - 5 ordinal
  priority_level: 'critical' | 'high' | 'medium' | 'low';
  assessment_state: 'EVALUATED' | 'PARTIALLY_SUPPORTED' | 'CONTRADICTED' | 'INSUFFICIENT_EVIDENCE';
  evaluation_rationale?: string;
  supporting_evidence_ids?: string[];
  contradicting_evidence_ids?: string[];
  related_padf_dimensions?: string[];
  source_attribution?: PaCiSourceAttribution;
  source_provenance?: string;
  claim_reliability?: 'Evidence-Backed' | 'Assumption' | 'Hypothesis' | string;
  ve_reference_ids?: string[];
  ci_reference_ids?: string[];
  ci_findings?: Record<string, unknown> | null;
  created_at?: string;
}

export interface PipelineRisk {
  id?: string;
  risk_instance_id: string;
  assessment_id: string;
  pipeline_id: string;
  risk_id: string;
  risk_category: string;
  risk_description: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  likelihood: 'HIGH' | 'MODERATE' | 'LOW';
  impact: 'SEVERE' | 'MODERATE' | 'MINOR';
  triggering_evidence?: string[];
  risk_status: 'ACTIVE' | 'MITIGATING' | 'RESOLVED' | 'ACCEPTED';
  mitigation_strategy?: string;
  mitigation_actions?: string[];
  owner?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PipelineStrategy {
  id?: string;
  strategy_instance_id: string;
  assessment_id: string;
  pipeline_id: string;
  strategy_id: string;
  strategy_type: TOWSType | 'WINNING_PLAYBOOK';
  tows_category?: string;
  strategic_objective: string;
  strategic_rationale: string;
  supporting_swot_factor_ids?: string[];
  supporting_evidence_ids?: string[];
  related_risk_ids?: string[];
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  expected_impact: string;
  feasibility: 'HIGH' | 'MODERATE' | 'CHALLENGING';
  dependencies?: string[];
  strategy_status: 'PROPOSED' | 'APPROVED' | 'IN_PROGRESS' | 'COMPLETED' | 'SUPERSEDED';
  source_attribution?: PaCiSourceAttribution;
  source_provenance?: string;
  claim_reliability?: 'Evidence-Backed' | 'Assumption' | 'Hypothesis' | string;
  ve_reference_ids?: string[];
  ci_reference_ids?: string[];
  ci_findings?: Record<string, unknown> | null;
  created_at?: string;
  updated_at?: string;
}

export interface PipelineAction {
  id?: string;
  action_id: string;
  strategy_instance_id?: string;
  pipeline_id: string;
  action_description: string;
  strategic_objective?: string;
  action_owner: string;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  target_date?: string;
  action_status: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'BLOCKED' | 'CANCELLED';
  completion_notes?: string;
  source_attribution?: PaCiSourceAttribution;
  source_provenance?: string;
  claim_reliability?: 'Evidence-Backed' | 'Assumption' | 'Hypothesis' | string;
  ve_reference_ids?: string[];
  ci_reference_ids?: string[];
  created_at?: string;
  updated_at?: string;
}

export interface PipelineAssessmentSnapshot {
  id?: string;
  snapshot_id: string;
  assessment_id: string;
  pipeline_id: string;
  snapshot_sequence: number;
  snapshot_timestamp: string;
  full_snapshot_payload: {
    opportunity?: PipelineOpportunity;
    inheritance?: PipelineInheritance;
    evidence?: PipelineEvidence[];
    padf_results?: Array<
      Pick<
        PipelinePADFResult,
        'dimension_id' | 'dimension_name' | 'dimension_score' | 'assessment_state'
      > &
        Partial<PipelinePADFResult>
    >;
    swot_results?: PipelineSWOTResult[];
    risks?: PipelineRisk[];
    strategies?: PipelineStrategy[];
    actions?: PipelineAction[];
    assessment?: Partial<PipelineAssessment>;
    reasoning_mode?: PipelineReasoningMode;
    business_case_used?: boolean;
    business_case_provenance?: BciProvenanceSummary | null;
    bva_summary?: BciBvaSummary | null;
    ci_used?: boolean;
    competitive_intelligence_used?: boolean;
    ci_snapshot_id?: string | null;
    ci_provenance?: CiProvenanceSummary | null;
    ci_findings?: Record<string, unknown> | null;
  };
  created_at?: string;
}

export interface PADIFEvidenceProvenanceItem {
  evidence_id: string;
  evidence_type: string;
  dimension_code: string;
  question_text: string;
  evidence_value: string;
  source_module: string;
  source_assessment: string;
  source_user: string;
  captured_at: string;
  validated_at: string;
  confidence: string;
  evidence_status: 'Validated' | 'INHERITED' | 'Revalidated' | 'Superseded';
  freshness_days: number;
}

export interface PADIFDimensionMappingItem {
  padf_code: string;
  padf_dimension_name: string;
  padif_mapping_scope: string;
  inherited_baseline_signals: string[];
  upstream_source_dimensions: string[];
  baseline_status: 'Inherited Baseline' | 'Partial Signal' | 'Requires Verification';
}

export interface OpportunityHandoverQualificationContinuity {
  qualification_decision: string;
  qualification_score: number;
  qualification_confidence: number;
  qualification_date: string;
  qualified_by: string;
  qualification_model_version: string;
  framework_version: string;
  lifecycle_state: 'INHERITED' | 'REVALIDATED' | 'SUPERSEDED' | 'INVALIDATED';
  health_indicator: string;
  opportunity_readiness: string;
  narrative_summary: string;
  primary_reason: string;
  promotion_recommendation?: {
    should_promote: boolean;
    decision: string;
    recommendation_rationale: string;
  };
  oq_dimension_results: Array<{
    dimension_code: string;
    dimension_name: string;
    score: number;
    confidence: number;
    assessment: string;
    evidence_strength: string;
    ai_reasoning: string;
    key_evidence?: string;
    evidence_gaps?: string;
  }>;
  non_inherited_truths: string[];
  qualification_history: Array<{
    event: string;
    date: string;
    status: string;
    score: number;
    confidence: string;
    user: string;
  }>;
}

export interface OpportunityHandoverCanonicalClassification {
  opportunity_identity: {
    opportunity_id: string;
    pipeline_id: string;
    opportunity_name: string;
    account_name: string;
    contacts: Array<{ name: string; title?: string; role?: string }>;
    opportunity_owner: string;
    creation_date: string;
    qualification_date: string;
  };
  commercial_context: {
    canonical_revenue_motion_id: string;
    revenue_motion_name: string;
    canonical_industry_id: string;
    industry_name: string;
    geography_region: string;
    estimated_value: number;
    currency: string;
    expected_close_date: string;
  };
  lifecycle_context: {
    current_opportunity_stage: string;
    pipeline_stage: string;
    source_system: string;
    lead_origin: string;
    sql_origin: string;
  };
  configuration_context: {
    revenue_motion_config_id: string;
    industry_config_id: string;
    qualification_framework_version: string;
    assessment_framework_version: string;
    inheritance_framework_version: string;
  };
  padf_dimension_mapping: PADIFDimensionMappingItem[];
}

export interface OpportunityHandoverUpstreamRisks {
  validated_evidence: PADIFEvidenceProvenanceItem[];
  evidence_strength_summary: string;
  qualification_risks: Array<{
    category: string;
    risk_name: string;
    severity: string;
    description: string;
  }>;
  evidence_gaps: string[];
  confidence_limitations: string[];
  recommended_actions: Array<{
    priority: string;
    action: string;
    related_dimension: string;
    expected_impact: string;
  }>;
  handover_notes: string;
  inheritance_priority_order: string[];
}

export type InitialSummaryStatus = 'NOT_GENERATED' | 'GENERATING' | 'READY' | 'FAILED';

export interface InitialOpportunityContextSummarySections {
  opportunity_overview: string;
  customer_context: string;
  business_problem_and_customer_needs: string;
  proposed_solution_and_value_proposition: string;
  expected_business_outcomes: string;
  commercial_context: string;
  customer_engagement_and_stakeholder_context: string;
  competitive_context: string;
  known_constraints_and_challenges: string;
  missing_or_unconfirmed_information: string;
}

export interface InitialOpportunityContextSummaryMetadata {
  summary_type: 'initial_opportunity_context_summary';
  generation_status: 'ready';
  generated_at: string;
  source_category: 'Created';
  opportunity_id: string;
  version: number;
  prompt_version: string;
  model_identifier: string;
  input_hash: string;
  evidence_status: 'not_independent_verified_evidence';
  provenance_note: string;
  industry?: string;
  industry_id?: string;
  revenue_motion?: string;
  revenue_motion_id?: string;
}

export interface InitialOpportunityContextSummaryPayload {
  summary_metadata: InitialOpportunityContextSummaryMetadata;
  summary_sections: InitialOpportunityContextSummarySections;
}

export interface InitialOpportunityContextSummaryHistoryEntry {
  version: number;
  generated_at: string;
  input_hash: string;
  model_identifier: string;
  prompt_version: string;
  summary: InitialOpportunityContextSummaryPayload;
}

export interface CreatedOpportunityContextPayload {
  source: 'Created';
  // Section A — Opportunity Identity
  opportunity_name: string;
  company_name: string;
  industry: string;
  industry_id?: string;
  revenue_motion: string;
  revenue_motion_id?: string;
  opportunity_owner: string;
  country: string;
  business_segment?: string;
  creation_date?: string;
  // Section B — Opportunity Description
  opportunity_overview: string;
  customer_business_problem: string;
  proposed_solution: string;
  expected_business_outcomes?: string;
  opportunity_origin_background?: string;
  // Section C — Commercial Information
  estimated_revenue: number;
  currency: string;
  currency_symbol: string;
  expected_closing_date: string;
  pipeline_stage: string;
  opportunity_stage: string;
  commercial_model?: string;
  // Section D — Customer Engagement & Stakeholders
  current_engagement_status?: string;
  known_customer_stakeholders?: string;
  known_decision_maker?: string;
  internal_champion?: string;
  recent_customer_interaction?: string;
  known_competitors?: string;
  // Section E — Additional Context
  known_customer_priorities?: string;
  known_constraints_challenges?: string;
  additional_information?: string;
}

export interface CreatedOpportunityFormInput extends CreatedOpportunityContextPayload {
  pipeline_id?: string;
  is_draft?: boolean;
  last_saved_section?: 'A' | 'B' | 'C' | 'D' | 'E';
  saved_sections?: Array<'A' | 'B' | 'C' | 'D' | 'E'>;
}

export interface CreatedOpportunityDraftRecord {
  pipeline_id: string;
  updated_at: string;
  company_name: string;
  opportunity_name: string;
  last_saved_section?: 'A' | 'B' | 'C' | 'D' | 'E';
  saved_sections?: Array<'A' | 'B' | 'C' | 'D' | 'E'>;
  initial_context: Partial<CreatedOpportunityContextPayload>;
  summary_status: InitialSummaryStatus;
  assessment_started?: boolean;
  assessment_locked?: boolean;
}

export interface PipelineOpportunityHandoverDetail {
  id?: string;
  pipeline_id: string;
  opportunity_id?: string;
  lead_id?: string;
  source?: string;
  source_session_id?: string;
  source_result_id?: string;
  source_module: string;
  framework_version: string;
  handover_lifecycle_state: 'INHERITED' | 'REVALIDATED' | 'SUPERSEDED' | 'INVALIDATED' | 'CREATED';
  industry?: string | null;
  industry_id?: string | null;
  revenue_motion?: string | null;
  revenue_motion_id?: string | null;
  qualification_continuity: OpportunityHandoverQualificationContinuity;
  canonical_classification: OpportunityHandoverCanonicalClassification;
  upstream_handover_risks: OpportunityHandoverUpstreamRisks;
  padif_package: Record<string, unknown>;
  initial_opportunity_context?: CreatedOpportunityContextPayload;
  initial_opportunity_context_summary?: InitialOpportunityContextSummaryPayload | Record<string, unknown> | null;
  summary_status?: InitialSummaryStatus;
  summary_error?: string | null;
  summary_generated_at?: string | null;
  summary_version?: number;
  summary_history?: InitialOpportunityContextSummaryHistoryEntry[];
  summary_input_hash?: string | null;
  summary_model_identifier?: string | null;
  summary_prompt_version?: string | null;
  is_stale?: boolean;
  owner_notes?: string;
  inherited_at?: string;
  revalidated_at?: string;
  created_at?: string;
  updated_at?: string;
  persisted_in_db?: boolean;
}

export interface PipelineFormRecord {
  id?: string;
  pipeline_id: string;
  opportunity_id?: string;
  lead_id?: string;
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
  commercial_model?: string;
  creation_date?: string;
  initial_context?: CreatedOpportunityContextPayload;
  source?: string;
  industry: string;
  revenue_motion: string;
  form_status?: 'Draft' | 'Saved';
  created_at?: string;
  updated_at?: string;
}

// =========================================================================
// BUSINESS CASE INTELLIGENCE INTEGRATION (VE -> PIPELINE ASSESSMENT)
// =========================================================================

export type PipelineReasoningMode =
  | 'standard'
  | 'business_case_enhanced'
  | 'competitive_enhanced'
  | 'bci_and_competitive_enhanced';

export type PaCiSourceAttribution =
  | 'PA Evidence'
  | 'VE Business Case'
  | 'PA Evidence + VE Business Case'
  | 'Competitive Intelligence'
  | 'PA Evidence + Competitive Intelligence'
  | 'Combined'
  | string;

export type VeBusinessCaseStatus = 'approved' | 'in_review' | 'draft' | 'outdated' | 'archived';

export type BciCustomerMatchMethod = 'customer_id' | 'normalized_customer_name';

export interface BciAuthoritativeFinancialSummary {
  currency: string;
  total_benefits?: number | null;
  net_benefit?: number | null;
  total_cost_of_ownership?: number | null;
  roi?: number | null;
  npv?: number | null;
  irr?: number | null;
  payback_period?: number | null;
  calculation_run_id?: string | null;
  calculation_status: 'valid' | 'unavailable' | string;
  calculated_at?: string | null;
  interpretation_notes?: string;
}

export interface EligibleVeBusinessCaseItem {
  ve_project_id: string;
  ve_project_name: string;
  ve_project_status?: string;
  business_case_id: string;
  business_case_name: string;
  business_case_status: VeBusinessCaseStatus;
  is_approved: boolean;
  reliability_warning?: string | null;
  current_version?: number;
  latest_version_id: string;
  latest_version_number?: number;
  version_status?: string;
  calculation_run_id?: string | null;
  calculation_run_number?: number | null;
  calculation_status: string;
  has_valid_financial_run: boolean;
  financial_preview: BciAuthoritativeFinancialSummary;
  customer_match_method: BciCustomerMatchMethod;
  updated_at?: string;
}

export interface BciBusinessContextSection {
  business_segment?: string;
  revenue_motion?: string;
  solution_category?: string;
  business_objectives: string[];
  strategic_priorities: string[];
  business_situation_summary?: string;
}

export interface BciBusinessProblemItem {
  problem_id: string;
  description: string;
  root_causes: string[];
  evidence_references: string[];
  validation_status?: string;
  epistemic_classification?: string;
}

export interface BciValueDriverItem {
  value_driver_id: string;
  name: string;
  description: string;
  associated_dimensions: string[];
  expected_improvements: string[];
  epistemic_classification?: string;
}

export interface BciBusinessBenefitItem {
  benefit_id: string;
  benefit_type: string;
  description: string;
  value?: number;
  currency?: string;
  frequency?: string;
  validation_status?: string;
  epistemic_classification?: string;
}

export interface BciStakeholderValueItem {
  stakeholder_role?: string;
  business_priority?: string;
  expected_value?: string;
  validation_status?: string;
  epistemic_classification?: string;
}

export interface BciSolutionAlignmentItem {
  solution_capability: string;
  associated_value_drivers: string[];
  differentiation_evidence: string[];
  differentiation_status: string;
  epistemic_classification?: string;
}

export interface BciValueRealizationSection {
  expected_improvements: string[];
  milestones: string[];
  dependencies: string[];
  assumptions: string[];
  risks: string[];
}

export interface BciExtractedIntelligence {
  integration_enabled?: boolean;
  pipeline_id?: string;
  opportunity_id?: string;
  customer_id?: string;
  customer_name?: string;
  customer_match_method?: BciCustomerMatchMethod;
  ve_project_id?: string;
  ve_project_name?: string;
  business_case_id?: string;
  business_case_name?: string;
  business_case_version_id?: string;
  business_case_version?: string;
  financial_calculation_run_id?: string;
  business_case_status?: string;
  is_approved?: boolean;
  reliability_warning?: string | null;
  has_valid_financial_run?: boolean;
  retrieved_at?: string;
  business_context?: BciBusinessContextSection;
  business_problems?: BciBusinessProblemItem[];
  value_drivers?: BciValueDriverItem[];
  business_benefits?: BciBusinessBenefitItem[];
  financial_summary?: BciAuthoritativeFinancialSummary;
  stakeholder_value?: BciStakeholderValueItem[];
  solution_alignment?: BciSolutionAlignmentItem[];
  value_realization?: BciValueRealizationSection;
  source_references?: Record<string, unknown>;
}

export interface BciExtractionMetadata {
  prompt_version?: string;
  model_used?: string;
  extracted_at?: string;
  latency_ms?: number;
  business_case_status?: string;
  is_approved?: boolean;
  reliability_warning?: string | null;
  calculation_status?: string;
  has_valid_financial_run?: boolean;
  source_record_counts?: Record<string, number>;
}

export interface BciIntegrationRecord {
  id?: string;
  pipeline_id: string;
  org_id?: string | null;
  is_enabled: boolean;
  ve_project_id?: string | null;
  ve_business_case_id?: string | null;
  ve_business_case_version_id?: string | null;
  ve_business_case_version_number?: number | null;
  ve_calculation_run_id?: string | null;
  business_case_name?: string | null;
  business_case_status?: string | null;
  customer_match_method?: BciCustomerMatchMethod | null;
  source_fingerprint?: string | null;
  extracted_intelligence?: BciExtractedIntelligence | Record<string, unknown>;
  extraction_metadata?: BciExtractionMetadata | Record<string, unknown>;
  is_stale?: boolean;
  stale_reason?: string | null;
  extracted_at?: string | null;
  updated_at?: string | null;
}

export interface BciStalenessInfo {
  available: boolean;
  ve_access_revoked: boolean;
  is_stale: boolean;
  stale_reason?: string | null;
  live_fingerprint?: string | null;
  latest_version_number?: number | null;
  latest_version_id?: string | null;
  latest_calculation_run_id?: string | null;
  latest_calculation_status?: string | null;
  reliability_warning?: string | null;
}

export interface BciBvaDimensionResult {
  dimension_id: 'BVA-01' | 'BVA-02' | 'BVA-03' | 'BVA-04' | 'BVA-05' | 'BVA-06' | string;
  dimension_name: string;
  confidence: 'High' | 'Medium' | 'Low' | 'Unknown' | 'high' | 'medium' | 'low' | string;
  finding: string;
  strengths?: string[];
  weaknesses?: string[];
  evidence_references?: string[];
  assumptions?: string[];
  supporting_evidence_ids?: string[];
  ve_reference_ids?: string[];
  information_gaps: string[];
  strategic_implications?: string[];
  financial_calculation_run_id?: string | null;
  authoritative_financial_summary?: BciAuthoritativeFinancialSummary;
}

export interface BciBvaSummary {
  prompt_module_id?: string;
  prompt_module_version?: string;
  overall_alignment_summary: string;
  alignment_confidence: string;
  key_value_strengths: string[];
  key_value_weaknesses: string[];
  critical_validation_requirements: string[];
  evidence_conflicts: string[];
  authoritative_financial_summary?: BciAuthoritativeFinancialSummary | null;
  dimensions: BciBvaDimensionResult[];
}

export interface BciProvenanceSummary {
  snapshot_id?: string | null;
  reasoning_mode?: PipelineReasoningMode;
  business_case_used?: boolean;
  ve_project_id?: string | null;
  ve_project_name?: string | null;
  ve_business_case_id?: string | null;
  business_case_id?: string | null;
  business_case_name?: string | null;
  ve_business_case_version_id?: string | null;
  ve_business_case_version_number?: number | null;
  business_case_version?: string | number | null;
  business_case_status?: string | null;
  ve_calculation_run_id?: string | null;
  customer_match_method?: BciCustomerMatchMethod | null;
  source_fingerprint?: string | null;
  prompt_module_version?: string | null;
  extracted_at?: string | null;
  captured_at?: string | null;
  reliability_warning?: string | null;
  bva_summary?: BciBvaSummary | null;
  authoritative_financial_summary?: BciAuthoritativeFinancialSummary | null;
  verified_evidence_references?: Record<string, unknown>;
  snapshot_note?: string;
}

export interface PipelineBusinessCaseSnapshotRecord {
  id: string;
  pipeline_id?: string;
  assessment_id: string;
  ve_project_id?: string | null;
  ve_business_case_id?: string | null;
  ve_business_case_version_id?: string | null;
  ve_business_case_version_number?: number | null;
  ve_calculation_run_id?: string | null;
  business_case_name?: string | null;
  business_case_status?: string | null;
  reasoning_mode: PipelineReasoningMode | string;
  prompt_module_version?: string | null;
  source_fingerprint?: string | null;
  intelligence_payload?: BciExtractedIntelligence | null;
  bva_findings?: BciBvaDimensionResult[] | null;
  provenance_summary?: BciProvenanceSummary | null;
  captured_at: string;
}

export interface BciCustomerIdentity {
  customer_id: string | null;
  customer_name: string;
}

export interface ListEligibleBusinessCasesResponse {
  status: string;
  pipeline_id: string;
  customer: BciCustomerIdentity;
  eligible_business_cases: EligibleVeBusinessCaseItem[];
  excluded_count: number;
  diagnostic_summary?: {
    accessible_matching_projects: number;
    excluded_deleted_or_archived_projects: number;
    excluded_ineligible_business_cases: number;
  };
}

export interface GetBusinessCaseIntegrationResponse {
  status: string;
  pipeline_id: string;
  customer: BciCustomerIdentity;
  integration: BciIntegrationRecord;
  staleness: BciStalenessInfo;
  snapshots: PipelineBusinessCaseSnapshotRecord[];
}

export interface SaveBusinessCaseSelectionResponse {
  status: string;
  pipeline_id: string;
  selection_changed?: boolean;
  integration: BciIntegrationRecord;
  eligibility?: {
    status: VeBusinessCaseStatus;
    isApproved: boolean;
    reliabilityWarning?: string | null;
    calculationStatus: string;
    hasValidFinancialRun: boolean;
  };
}

export interface ExtractBusinessCaseIntelligenceResponse {
  status: string;
  action: string;
  pipeline_id: string;
  integration: BciIntegrationRecord;
  extracted_intelligence: BciExtractedIntelligence;
  extraction_metadata: BciExtractionMetadata;
  eligibility?: {
    status: VeBusinessCaseStatus;
    isApproved: boolean;
    reliabilityWarning?: string | null;
    calculationStatus: string;
    hasValidFinancialRun: boolean;
  };
  staleness: BciStalenessInfo;
  usage_recorded?: Record<string, unknown>;
}

// =========================================================================
// COMPETITIVE INTELLIGENCE & BATTLECARD (PIPE-007)
// =========================================================================

export const CI_FEATURE_ID = 'PIPE-007' as const;
export const CI_FEATURE_KEY = 'pipe.competitive_intelligence' as const;

export const CI_COMPETITOR_TYPES = [
  'Direct Competitor',
  'Indirect / Substitute Solution',
  'Incumbent Vendor',
  'Status Quo / No Decision',
  'Internal / Build-in-House Alternative',
  'Emerging / Disruptive Entrant'
] as const;
export type CiCompetitorType = (typeof CI_COMPETITOR_TYPES)[number];

export const CI_THREAT_TIERS = ['Primary', 'Secondary', 'Emerging', 'Monitor'] as const;
export type CiThreatTier = (typeof CI_THREAT_TIERS)[number];

export const CI_THREAT_PRIORITY_LEVELS = ['Low', 'Moderate', 'High', 'Critical'] as const;
export type CiThreatPriorityLevel = (typeof CI_THREAT_PRIORITY_LEVELS)[number];

export const CI_EVIDENCE_TIERS = ['E1', 'E2', 'E3', 'E4', 'E5'] as const;
export type CiEvidenceTier = (typeof CI_EVIDENCE_TIERS)[number];

export const CI_VALIDATION_STATUSES = ['Verified', 'Unverified', 'Contradicted'] as const;
export type CiValidationStatus = (typeof CI_VALIDATION_STATUSES)[number];

export const CI_PROVENANCE_TYPES = ['User Input', 'AI Extracted', 'System Imported'] as const;
export type CiProvenanceType = (typeof CI_PROVENANCE_TYPES)[number];

export const CI_SCORE_STATES = ['Scored', 'Unknown', 'N/A'] as const;
export type CiScoreState = (typeof CI_SCORE_STATES)[number];

export const CI_CUSTOMER_PRIORITY_LEVELS = ['Critical', 'High', 'Medium', 'Low'] as const;
export type CiCustomerPriorityLevel = (typeof CI_CUSTOMER_PRIORITY_LEVELS)[number];

export const CI_EVIDENCE_SUBJECT_TYPES = [
  'competitor',
  'our_company',
  'our_solution',
  'comparison',
  'swot',
  'general'
] as const;
export type CiEvidenceSubjectType = (typeof CI_EVIDENCE_SUBJECT_TYPES)[number];

export const CI_COMPARISON_LEVELS = ['company', 'solution'] as const;
export type CiComparisonLevel = (typeof CI_COMPARISON_LEVELS)[number];

export const CI_REVIEW_STATUSES = [
  'AI Generated',
  'User Reviewed',
  'User Approved',
  'Requires Review'
] as const;
export type CiReviewStatus = (typeof CI_REVIEW_STATUSES)[number];

export const CI_PROFILE_REVIEW_STATUSES = [
  'Not Started',
  'Initial Information Entered',
  'AI Generated',
  'User Reviewed',
  'User Approved',
  'Requires Review'
] as const;
export type CiProfileReviewStatus = (typeof CI_PROFILE_REVIEW_STATUSES)[number];

export const CI_STALENESS_STATUSES = ['Current', 'Requires Update'] as const;
export type CiStalenessStatus = (typeof CI_STALENESS_STATUSES)[number];

export const CI_AI_GENERATION_STATUSES = [
  'Not Generated',
  'Generating',
  'Generated',
  'Partial',
  'Failed'
] as const;
export type CiAiGenerationStatus = (typeof CI_AI_GENERATION_STATUSES)[number];

export const CI_OVERALL_WORKSPACE_STATUSES = [
  'Not Started',
  'In Progress',
  'Ready',
  'Requires Update',
  'Failed'
] as const;
export type CiOverallWorkspaceStatus = (typeof CI_OVERALL_WORKSPACE_STATUSES)[number];

export const CI_INTELLIGENCE_COMPLETENESS_LEVELS = [
  'Comprehensive',
  'Substantial',
  'Partial',
  'Limited',
  'Insufficient'
] as const;
export type CiIntelligenceCompletenessLevel =
  (typeof CI_INTELLIGENCE_COMPLETENESS_LEVELS)[number];

export const CI_SWOT_ASSESSMENT_LEVELS = [
  'Company-Level',
  'Solution-Level',
  'Combined Company and Solution',
  'Opportunity/Market-Level'
] as const;
export type CiSwotAssessmentLevel = (typeof CI_SWOT_ASSESSMENT_LEVELS)[number];

export const CI_CANONICAL_INDUSTRIES = [
  'SaaS / Software',
  'Enterprise Software',
  'AI Solutions',
  'Cloud Transformation',
  'Consulting',
  'Professional Services',
  'System Integration',
  'Managed Services',
  'Digital Transformation',
  'OT/IT Solutions',
  'Engineering Solutions',
  'Infrastructure Projects',
  'EPC / EP Projects',
  'Enterprise Procurement',
  'Solution-Selling Organizations',
  'Other Solutions'
] as const;

export const CI_COMPETITOR_PROFILE_DIMENSION_KEYS = [
  'company_positioning',
  'products_solutions',
  'industry_expertise',
  'technical_competence',
  'implementation_delivery',
  'commercial_positioning',
  'service_support',
  'customer_relationship',
  'business_value',
  'strategic_positioning'
] as const;
export type CiCompetitorProfileDimensionKey =
  (typeof CI_COMPETITOR_PROFILE_DIMENSION_KEYS)[number];

export const CI_COMPETITOR_PROFILE_DIMENSIONS: Array<{
  key: CiCompetitorProfileDimensionKey;
  label: string;
  focus: string;
}> = [
  {
    key: 'company_positioning',
    label: 'Company and Market Positioning',
    focus: 'Market presence, target customers, industry positioning, and reputation.'
  },
  {
    key: 'products_solutions',
    label: 'Products and Solutions',
    focus: 'Functional coverage, technical capabilities, and solution maturity.'
  },
  {
    key: 'industry_expertise',
    label: 'Industry and Domain Expertise',
    focus: 'Relevant industry knowledge, domain experience, and customer references.'
  },
  {
    key: 'technical_competence',
    label: 'Technical Competence',
    focus: 'Architecture, performance, integration, scalability, and technology.'
  },
  {
    key: 'implementation_delivery',
    label: 'Implementation and Delivery',
    focus: 'Deployment approach, implementation capability, and delivery experience.'
  },
  {
    key: 'commercial_positioning',
    label: 'Commercial Positioning',
    focus: 'Pricing approach, contractual flexibility, and commercial model.'
  },
  {
    key: 'service_support',
    label: 'Service and Support',
    focus: 'Support model, service capabilities, and ongoing customer assistance.'
  },
  {
    key: 'customer_relationship',
    label: 'Customer Relationship',
    focus: 'Existing relationships, customer familiarity, and incumbent advantages.'
  },
  {
    key: 'business_value',
    label: 'Business Value Proposition',
    focus: 'Ability to demonstrate measurable customer outcomes.'
  },
  {
    key: 'strategic_positioning',
    label: 'Strategic Positioning',
    focus: 'Long-term relevance and alignment with customer objectives.'
  }
];

export const CI_OUR_COMPANY_PROFILE_DIMENSION_KEYS = [
  'company_identity_overview',
  'industry_market_positioning',
  'industry_expertise',
  'core_organizational_competencies',
  'technology_capabilities',
  'implementation_delivery',
  'customer_support_services',
  'commercial_positioning',
  'customer_experience_track_record',
  'strategic_advantages_limitations'
] as const;
export type CiOurCompanyProfileDimensionKey =
  (typeof CI_OUR_COMPANY_PROFILE_DIMENSION_KEYS)[number];

export const CI_OUR_COMPANY_PROFILE_DIMENSIONS: Array<{
  key: CiOurCompanyProfileDimensionKey;
  label: string;
  focus: string;
}> = [
  {
    key: 'company_identity_overview',
    label: 'Company Identity & Overview',
    focus: 'Official identity, corporate background, mission, scale, and market presence.'
  },
  {
    key: 'industry_market_positioning',
    label: 'Industry & Market Positioning',
    focus: 'Target customer segments, vertical standing, and analyst/market reputation.'
  },
  {
    key: 'industry_expertise',
    label: 'Industry & Domain Expertise',
    focus: 'Deep sector expertise, regulatory/domain fluency, and specialized knowledge.'
  },
  {
    key: 'core_organizational_competencies',
    label: 'Core Organizational Competencies',
    focus: 'R&D engineering strength, partner ecosystem, and operational execution excellence.'
  },
  {
    key: 'technology_capabilities',
    label: 'Technology & Platform Capabilities',
    focus: 'Broad R&D platform depth, AI/data foundations, security, and enterprise readiness.'
  },
  {
    key: 'implementation_delivery',
    label: 'Implementation & Delivery Capability',
    focus: 'Professional services methodology, time-to-value track record, and delivery governance.'
  },
  {
    key: 'customer_support_services',
    label: 'Customer Support & Success Services',
    focus: 'SLA responsiveness, CSM/TAM coverage, ongoing enablement, and escalation reliability.'
  },
  {
    key: 'commercial_positioning',
    label: 'Commercial Positioning & Flexibility',
    focus: 'Contracting agility, licensing transparency, and executive commercial sponsorship.'
  },
  {
    key: 'customer_experience_track_record',
    label: 'Customer Experience & Track Record',
    focus: 'Verifiable referenceable deployments, retention, and measurable customer outcomes.'
  },
  {
    key: 'strategic_advantages_limitations',
    label: 'Strategic Advantages & Limitations',
    focus: 'Honest enterprise advantages paired with known organizational gaps or constraints.'
  }
];

export const CI_OUR_SOLUTION_PROFILE_DIMENSION_KEYS = [
  'solution_identity_description',
  'core_functions_capabilities',
  'technical_architecture',
  'customer_problem_requirement_coverage',
  'business_value_proposition',
  'differentiating_capabilities',
  'industry_applicability',
  'integration_interoperability',
  'implementation_deployment',
  'scalability_flexibility',
  'commercial_positioning',
  'solution_limitations'
] as const;
export type CiOurSolutionProfileDimensionKey =
  (typeof CI_OUR_SOLUTION_PROFILE_DIMENSION_KEYS)[number];

export const CI_OUR_SOLUTION_PROFILE_DIMENSIONS: Array<{
  key: CiOurSolutionProfileDimensionKey;
  label: string;
  focus: string;
}> = [
  {
    key: 'solution_identity_description',
    label: 'Solution Identity & Overview',
    focus: 'Proposed offering scope, core modules, and positioning for this deal.'
  },
  {
    key: 'core_functions_capabilities',
    label: 'Core Functions & Capabilities',
    focus: 'Primary functional workflows, automation depth, and end-user feature coverage.'
  },
  {
    key: 'technical_architecture',
    label: 'Technical Architecture & Security',
    focus: 'Cloud/data architecture, security posture, compliance, and reliability.'
  },
  {
    key: 'customer_problem_requirement_coverage',
    label: 'Customer Problem & Requirement Coverage',
    focus: 'Direct fit against stated customer pain points, RFPs, and technical criteria.'
  },
  {
    key: 'business_value_proposition',
    label: 'Business Value Proposition',
    focus: 'Quantifiable ROI, cost reduction, productivity, or revenue acceleration levers.'
  },
  {
    key: 'differentiating_capabilities',
    label: 'Differentiating Capabilities',
    focus: 'Unique solution capabilities that competitors cannot easily replicate.'
  },
  {
    key: 'industry_applicability',
    label: 'Industry Applicability & Best Practices',
    focus: 'Pre-built vertical templates, compliance packs, and sector workflow alignment.'
  },
  {
    key: 'integration_interoperability',
    label: 'Integration & Interoperability',
    focus: 'APIs, pre-built connectors, ERP/CRM/data warehouse sync, and open standards.'
  },
  {
    key: 'implementation_deployment',
    label: 'Implementation & Deployment Effort',
    focus: 'Deployment speed, onboarding effort, change-management friction, and IT lift.'
  },
  {
    key: 'scalability_flexibility',
    label: 'Scalability, Configurability & Roadmap',
    focus: 'Enterprise transaction scale, no-code adaptability, and future extensibility.'
  },
  {
    key: 'commercial_positioning',
    label: 'Commercial Positioning & TCO',
    focus: 'Packaging structure, TCO profile, and value-for-money vs alternatives.'
  },
  {
    key: 'solution_limitations',
    label: 'Known Limitations & Dependencies',
    focus: 'Feature gaps, prerequisites, or integration constraints requiring mitigation.'
  }
];

export interface CiDimensionProfileEntry {
  summary?: string;
  supported_findings?: string[];
  evidence_references?: string[];
  evidence_classification?: string;
  information_gaps?: string[];
  user_locked?: boolean;
  user_edited?: boolean;
  strengths?: string[];
  weaknesses?: string[];
  evidence_ids?: string[];
  confidence?: number | null;
  unknown_gaps?: string[];
  [key: string]: unknown;
}

export interface CiSynthesizedDimensionsProfile {
  competitor_overview?: string;
  profile_dimensions?: Partial<
    Record<CiCompetitorProfileDimensionKey, CiDimensionProfileEntry>
  > &
    Record<string, unknown>;
  supported_strengths?: string[];
  supported_vulnerabilities?: string[];
  intelligence_completeness?: string;
  information_gaps?: string[];
  recommended_validation_questions?: string[];
  evidence_references?: string[];
  overall_confidence?: number | null;
  [key: string]: unknown;
}

export interface CiEvidenceHygieneAudit {
  evidence_id?: string;
  recommended_tier?: CiEvidenceTier | string;
  credibility_assessment?: number | null;
  contradiction_risk?: string;
  validation_next_step?: string;
  prompt_version?: string | null;
  model_used?: string | null;
  evaluated_at?: string | null;
  [key: string]: unknown;
}

export interface CiAmbiguousDiscoveryFlag {
  candidate_name: string;
  matched_target?: 'our_company' | 'our_solution';
  matched_value?: string;
  match_reason?: string;
  competitor_type?: CiCompetitorType | string;
  threat_tier?: CiThreatTier | string;
  likelihood_score?: number;
  impact_score?: number;
  rationale?: string;
  key_differentiator_risk?: string;
  evidence_references?: string[];
  information_gaps?: string[];
  status: 'pending' | 'resolved_confirmed_competitor' | 'resolved_excluded_own_entity' | string;
  detected_at?: string | null;
  resolved_at?: string | null;
  resolved_by?: string | null;
}

export interface CiExcludedOwnEntity {
  candidate_name: string;
  matched_target?: 'our_company' | 'our_solution';
  matched_value?: string;
  reason: string;
}

export interface CiWorkspaceRecord {
  pipeline_id: string;
  org_id: string;
  use_competitive_intelligence: boolean;
  overall_status: CiOverallWorkspaceStatus;
  source_fingerprint?: string | null;
  last_ai_run_id?: string | null;
  deactivated_at?: string | null;
  ambiguous_discovery_flags?: CiAmbiguousDiscoveryFlag[];
  metadata?: Record<string, unknown>;
  updated_at?: string;
}

export interface CiOurCompanyProfileRecord {
  id?: string;
  pipeline_id: string;
  org_id?: string;
  company_name?: string | null;
  official_website?: string | null;
  company_overview?: string | null;
  known_aliases?: string[];
  profile_dimensions?: Partial<
    Record<CiOurCompanyProfileDimensionKey, CiDimensionProfileEntry>
  > &
    Record<string, unknown>;
  key_capabilities?: string[];
  potential_company_strengths?: string[];
  potential_company_limitations?: string[];
  opportunity_relevance?: string[];
  validation_requirements?: string[];
  evidence_references?: string[];
  overall_completeness?: CiIntelligenceCompletenessLevel | string;
  overall_confidence?: number | null;
  generation_status: CiAiGenerationStatus;
  review_status: CiProfileReviewStatus;
  pending_ai_draft?: Record<string, unknown> | null;
  draft_generated_at?: string | null;
  user_edits?: Record<string, unknown>;
  prompt_version?: string | null;
  model_used?: string | null;
  generated_at?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  updated_at?: string;
}

export interface CiOurCompanyProfileInput {
  company_name?: string;
  official_website?: string;
  company_overview?: string;
  known_aliases?: string[];
  profile_dimensions?: Record<string, unknown>;
  key_capabilities?: string[];
  potential_company_strengths?: string[];
  potential_company_limitations?: string[];
  opportunity_relevance?: string[];
  validation_requirements?: string[];
  evidence_references?: string[];
  overall_completeness?: CiIntelligenceCompletenessLevel | string;
  overall_confidence?: number | null;
  review_status?: CiProfileReviewStatus;
}

export interface CiOurSolutionProfileRecord {
  id?: string;
  pipeline_id: string;
  org_id?: string;
  solution_name?: string | null;
  solution_category?: string | null;
  solution_category_code?: string | null;
  solution_description?: string | null;
  target_industry_segment?: string | null;
  target_industry_id?: string | null;
  known_aliases?: string[];
  profile_dimensions?: Partial<
    Record<CiOurSolutionProfileDimensionKey, CiDimensionProfileEntry>
  > &
    Record<string, unknown>;
  customer_requirement_coverage?: string[];
  business_value_proposition?: string[];
  potential_differentiators?: string[];
  known_limitations?: string[];
  integration_dependencies?: string[];
  validation_requirements?: string[];
  evidence_references?: string[];
  overall_completeness?: CiIntelligenceCompletenessLevel | string;
  overall_confidence?: number | null;
  generation_status: CiAiGenerationStatus;
  review_status: CiProfileReviewStatus;
  pending_ai_draft?: Record<string, unknown> | null;
  draft_generated_at?: string | null;
  user_edits?: Record<string, unknown>;
  prompt_version?: string | null;
  model_used?: string | null;
  generated_at?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  updated_at?: string;
}

export interface CiOurSolutionProfileInput {
  solution_name?: string;
  solution_category?: string;
  solution_category_code?: string | null;
  solution_description?: string;
  target_industry_segment?: string;
  target_industry_id?: string | null;
  known_aliases?: string[];
  profile_dimensions?: Record<string, unknown>;
  customer_requirement_coverage?: string[];
  business_value_proposition?: string[];
  potential_differentiators?: string[];
  known_limitations?: string[];
  integration_dependencies?: string[];
  validation_requirements?: string[];
  evidence_references?: string[];
  overall_completeness?: CiIntelligenceCompletenessLevel | string;
  overall_confidence?: number | null;
  review_status?: CiProfileReviewStatus;
}

export interface CiCompetitiveSwotFindingItem {
  id?: string;
  title: string;
  description: string;
  assessment_level: CiSwotAssessmentLevel;
  related_competitor?: string | null;
  supporting_evidence_ids?: string[];
  confidence_level?: number | null;
  validation_status?: CiValidationStatus;
  impact_priority?: 'Critical' | 'High' | 'Medium' | 'Low' | string;
  action_implication?: string | null;
}

export interface CiCompetitiveSwotRecord {
  id?: string;
  pipeline_id: string;
  org_id?: string;
  version_number?: number;
  analysis_completeness?: CiIntelligenceCompletenessLevel | string;
  swot_findings: {
    strengths: CiCompetitiveSwotFindingItem[];
    weaknesses: CiCompetitiveSwotFindingItem[];
    opportunities: CiCompetitiveSwotFindingItem[];
    threats: CiCompetitiveSwotFindingItem[];
  };
  strategic_response_mapping: {
    SO: string[];
    WO: string[];
    ST: string[];
    WT: string[];
  };
  priority_findings?: string[];
  critical_information_gaps?: string[];
  overall_competitive_assessment?: string | null;
  analytical_limitations?: string[];
  user_edits?: Record<string, unknown>;
  ai_status: CiAiGenerationStatus;
  review_status: CiReviewStatus;
  staleness_status: CiStalenessStatus;
  stale_reasons?: string[];
  pending_ai_draft?: Record<string, unknown> | null;
  draft_generated_at?: string | null;
  evidence_ids?: string[];
  source_fingerprint?: string | null;
  prompt_version?: string | null;
  model_used?: string | null;
  generated_at?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  updated_at?: string;
}

export interface CiCompetitiveSwotInput {
  analysis_completeness?: CiIntelligenceCompletenessLevel | string;
  swot_findings: {
    strengths: CiCompetitiveSwotFindingItem[];
    weaknesses: CiCompetitiveSwotFindingItem[];
    opportunities: CiCompetitiveSwotFindingItem[];
    threats: CiCompetitiveSwotFindingItem[];
  };
  strategic_response_mapping: {
    SO: string[];
    WO: string[];
    ST: string[];
    WT: string[];
  };
  priority_findings?: string[];
  critical_information_gaps?: string[];
  overall_competitive_assessment?: string | null;
  analytical_limitations?: string[];
  evidence_ids?: string[];
  user_edits?: Record<string, unknown>;
  review_status?: CiReviewStatus;
}

export interface CiReadinessSummary {
  our_company_profile: {
    status: CiProfileReviewStatus | string;
    generation_status: CiAiGenerationStatus | string;
    has_pending_draft: boolean;
    is_approved: boolean;
    is_ready: boolean;
  };
  our_solution_profile: {
    status: CiProfileReviewStatus | string;
    generation_status: CiAiGenerationStatus | string;
    has_pending_draft: boolean;
    is_approved: boolean;
    is_ready: boolean;
  };
  competitors: {
    total_count: number;
    confirmed_count: number;
    approved_count: number;
    stale_count: number;
    pending_ambiguities_count: number;
  };
  comparisons: {
    company_criteria_count: number;
    solution_criteria_count: number;
    scored_count: number;
    stale_count: number;
    company_our_score: number | null;
    solution_our_score: number | null;
  };
  competitive_swot: {
    ai_status: CiAiGenerationStatus | string;
    review_status: CiReviewStatus | string;
    staleness_status: CiStalenessStatus | string;
    has_pending_draft: boolean;
    is_approved: boolean;
  };
  battlecards: {
    total_count: number;
    approved_count: number;
    stale_count: number;
  };
  win_strategy: {
    ai_status: CiAiGenerationStatus | string;
    review_status: CiReviewStatus | string;
    staleness_status: CiStalenessStatus | string;
    is_approved: boolean;
  };
}

export interface CiCompetitorRecord {
  id: string;
  pipeline_id: string;
  competitor_name: string;
  competitor_type: CiCompetitorType;
  threat_tier: CiThreatTier;
  likelihood_score?: number | null;
  impact_score?: number | null;
  threat_priority_score?: number | null;
  is_confirmed: boolean;
  review_status: CiReviewStatus;
  staleness_status: CiStalenessStatus;
  ai_generation_status: CiAiGenerationStatus;
  stale_reasons?: string[];
  dimensions_profile?: CiSynthesizedDimensionsProfile &
    Partial<Record<CiCompetitorProfileDimensionKey, CiDimensionProfileEntry>> &
    Record<string, unknown>;
  notes?: string | null;
  source_metadata?: Record<string, unknown>;
  prompt_version?: string | null;
  model_used?: string | null;
  display_order?: number;
  updated_at?: string;
}

export interface CiCompetitorInput {
  id?: string;
  competitor_name: string;
  competitor_type: CiCompetitorType;
  threat_tier?: CiThreatTier;
  likelihood_score?: number | null;
  impact_score?: number | null;
  is_confirmed?: boolean;
  review_status?: CiReviewStatus;
  dimensions_profile?: Partial<Record<CiCompetitorProfileDimensionKey, CiDimensionProfileEntry>> &
    Record<string, unknown>;
  notes?: string | null;
  source_metadata?: Record<string, unknown>;
  display_order?: number;
}

export interface CiEvidenceRecord {
  id: string;
  pipeline_id: string;
  competitor_id?: string | null;
  subject_type?: CiEvidenceSubjectType;
  dimension_key?: string | null;
  title: string;
  excerpt: string;
  evidence_tier: CiEvidenceTier;
  source_type: string;
  source_reference?: string | null;
  evidence_date?: string | null;
  credibility_rating: number;
  validation_status: CiValidationStatus;
  customer_confirmed: boolean;
  provenance_type: CiProvenanceType;
  metadata?: Record<string, unknown>;
  updated_at?: string;
}

export interface CiEvidenceInput {
  id?: string;
  competitor_id?: string | null;
  subject_type?: CiEvidenceSubjectType;
  dimension_key?: string | null;
  title: string;
  excerpt: string;
  evidence_tier: CiEvidenceTier;
  source_type: string;
  source_reference?: string | null;
  evidence_date?: string | null;
  credibility_rating?: number;
  validation_status?: CiValidationStatus;
  customer_confirmed?: boolean;
  provenance_type?: CiProvenanceType;
  metadata?: Record<string, unknown>;
}

export interface CiEvidenceSummary {
  total_count: number;
  verified_count: number;
  unverified_count: number;
  contradicted_count: number;
  customer_confirmed_count: number;
  by_tier?: Record<string, number>;
  stale_count?: number;
  [key: string]: unknown;
}

export interface CiComparisonCriterionRecord {
  id: string;
  pipeline_id: string;
  comparison_level?: CiComparisonLevel;
  dimension_key: string;
  dimension_name: string;
  weight_pct: number;
  customer_priority_level: CiCustomerPriorityLevel;
  is_custom?: boolean;
  display_order?: number;
  description?: string | null;
  updated_at?: string;
}

export interface CiComparisonScoreRecord {
  id?: string;
  pipeline_id: string;
  criterion_id: string;
  competitor_id: string | null;
  is_our_solution: boolean;
  score_value: number | null;
  score_state: CiScoreState;
  rationale?: string | null;
  evidence_ids?: string[];
  confidence_score?: number;
  review_status?: CiReviewStatus;
  staleness_status?: CiStalenessStatus;
  stale_reasons?: string[];
  prompt_version?: string | null;
  model_used?: string | null;
  updated_at?: string;
}

export interface CiBattlecardObjectionResponse {
  objection?: string;
  response?: string;
  proof_point?: string;
  [key: string]: unknown;
}

export interface CiBattlecardCompetitivePositioning {
  company_level_advantages?: string[];
  solution_level_advantages?: string[];
  combined_advantages?: string[];
}

export interface CiBattlecardPayload {
  battlecard_title?: string;
  executive_summary?: string;
  competitor_overview?: string;
  why_customer_considers_them?: string;
  threat_summary?: string;
  competitor_strengths?: string[];
  competitor_weaknesses?: string[];
  competitor_vulnerabilities?: string[];
  where_we_win?: string[];
  our_competitive_advantages?: string[];
  where_we_are_vulnerable?: string[];
  competitive_positioning?: CiBattlecardCompetitivePositioning;
  swot_based_responses?: string[];
  evidence_requirements?: string[];
  validation_requirements?: string[];
  key_differentiators?: string[];
  likely_competitor_arguments?: string[];
  recommended_counterarguments?: string[];
  customer_facing_messages?: string[];
  landmines_to_set?: string[];
  trap_questions?: string[];
  landmines_to_defuse?: string[];
  discovery_questions?: string[];
  objection_handling?: Array<CiBattlecardObjectionResponse | string>;
  proof_points_required?: string[];
  proof_points?: string[];
  recommended_sales_actions?: string[];
  talk_tracks?: string[];
  cost_of_inaction_framing?: string | Record<string, unknown> | null;
  build_vs_buy_framing?: string | Record<string, unknown> | null;
  unknown_gaps?: string[];
  information_gaps?: string[];
  evidence_references?: string[];
  overall_confidence?: number | null;
  confidence_note?: string;
  [key: string]: unknown;
}

export interface CiBattlecardRecord {
  id?: string;
  pipeline_id: string;
  competitor_id: string;
  version_number?: number;
  ai_status: CiAiGenerationStatus;
  review_status: CiReviewStatus;
  staleness_status: CiStalenessStatus;
  stale_reasons?: string[];
  prompt_version?: string | null;
  model_used?: string | null;
  battlecard_payload: CiBattlecardPayload;
  user_edits?: Record<string, unknown>;
  evidence_ids?: string[];
  source_fingerprint?: string | null;
  generated_at?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  updated_at?: string;
}

export interface CiWinStrategyAction {
  action: string;
  strategic_rationale?: string;
  priority?: string;
  owner_role?: string;
  timeframe?: string;
  expected_outcome?: string;
  target_competitor?: string;
  [key: string]: unknown;
}

export interface CiWinStrategyPosition {
  overall_stance?: string;
  strongest_anchors?: string[];
  critical_vulnerabilities?: string[];
}

export interface CiWinStrategyPayload {
  // Canonical CI-P07 backend fields
  competitive_win_strategy_summary?: string;
  competitive_situation?: string;
  primary_competitive_threat?: string;
  customer_decision_priorities?: string[];
  our_competitive_position?: CiWinStrategyPosition;
  priority_differentiators?: string[];
  priority_threats?: string[];
  competitive_positioning?: string;
  competitive_positioning_breakdown?: {
    company_level_positioning?: string[];
    solution_level_positioning?: string[];
    combined_positioning?: string[];
  };
  company_level_positioning?: string[];
  solution_level_positioning?: string[];
  combined_positioning?: string[];
  competitive_response_strategies?: string[];
  weakness_mitigation?: string[];
  commercial_strategy?: string;
  status_quo_defeat_plan?: string;
  build_vs_buy_counter_plan?: string;
  risk_mitigation_actions?: string[];
  recommended_sales_actions?: CiWinStrategyAction[];
  outstanding_intelligence_gaps?: string[];
  strategic_limitations?: string[];
  evidence_references?: string[];
  overall_confidence?: number | null;
  // Legacy optional fields
  executive_win_thesis?: string;
  primary_battlegrounds?: string[];
  defensive_plays?: string[];
  offensive_plays?: string[];
  proof_and_validation_plan?: string[];
  pricing_and_commercial_strategy?: string;
  stakeholder_alignment_plan?: string[];
  recommended_actions?: CiWinStrategyAction[];
  key_risks_and_contingencies?: string[];
  unknown_gaps?: string[];
  [key: string]: unknown;
}

export interface CiWinStrategyRecord {
  id?: string;
  pipeline_id: string;
  version_number?: number;
  ai_status: CiAiGenerationStatus;
  review_status: CiReviewStatus;
  staleness_status: CiStalenessStatus;
  stale_reasons?: string[];
  prompt_version?: string | null;
  model_used?: string | null;
  win_strategy_payload: CiWinStrategyPayload;
  user_edits?: Record<string, unknown>;
  evidence_ids?: string[];
  source_fingerprint?: string | null;
  generated_at?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  updated_at?: string;
}

export interface CiEntityScorecard {
  entity_id: string;
  entity_name: string;
  is_our_solution: boolean;
  competitor_type?: CiCompetitorType | null;
  weighted_score: number | null;
  is_provisional: boolean;
  scored_criteria_count: number;
  unknown_criteria_count: number;
  na_criteria_count: number;
  total_applicable_criteria: number;
  scored_coverage_pct: number;
  evidence_coverage_pct: number;
  verified_evidence_pct: number;
  unknown_weight_pct: number;
  confidence_score: number;
  confidence_label: 'Very High' | 'High' | 'Moderate' | 'Low' | 'Very Low' | string;
  confidence_penalty_reasons: string[];
  missing_criteria: string[];
  unsubstantiated_scored_criteria: string[];
}

export interface CiComparativeDifferenceCell {
  criterion_id: string;
  comparison_level?: CiComparisonLevel;
  dimension_key: string;
  dimension_name: string;
  customer_priority_level: CiCustomerPriorityLevel;
  raw_weight_pct: number;
  normalized_weight_pct: number;
  our_score_state: CiScoreState;
  our_score_value: number | null;
  competitor_id: string;
  competitor_name: string;
  competitor_score_state: CiScoreState;
  competitor_score_value: number | null;
  comparative_difference: number | null;
  difference_classification:
    | 'Significant Advantage'
    | 'Advantage'
    | 'Competitive Parity'
    | 'Disadvantage'
    | 'Significant Disadvantage'
    | 'Insufficient Information'
    | string;
}

export interface CiLevelScorecard {
  comparison_level: CiComparisonLevel;
  normalized_criteria: Array<{
    criterion_id: string;
    comparison_level: CiComparisonLevel;
    dimension_key: string;
    dimension_name: string;
    customer_priority_level: CiCustomerPriorityLevel;
    raw_weight_pct: number;
    normalized_weight_pct: number;
  }>;
  our_entity: CiEntityScorecard;
  competitors: CiEntityScorecard[];
  comparative_matrix: CiComparativeDifferenceCell[];
  leading_entity_id: string | null;
  leading_entity_name: string | null;
  our_win_margin_vs_top_competitor: number | null;
  overall_evidence_coverage_pct: number;
  has_incomplete_data: boolean;
}

export interface CiComparisonSummary {
  normalized_criteria: Array<{
    criterion_id: string;
    comparison_level?: CiComparisonLevel;
    dimension_key: string;
    dimension_name: string;
    customer_priority_level: CiCustomerPriorityLevel;
    raw_weight_pct: number;
    normalized_weight_pct: number;
  }>;
  our_solution: CiEntityScorecard;
  competitors: CiEntityScorecard[];
  comparative_matrix: CiComparativeDifferenceCell[];
  leading_entity_id: string | null;
  leading_entity_name: string | null;
  our_win_margin_vs_top_competitor: number | null;
  overall_evidence_coverage_pct: number;
  has_incomplete_data: boolean;
  company_scorecard?: CiLevelScorecard;
  solution_scorecard?: CiLevelScorecard;
}

export interface CiIntegrationEligibility {
  eligible?: boolean;
  included?: boolean;
  ci_used?: boolean;
  reason?: string | null;
  exclusion_reason?: string | null;
  workspace_status?: CiOverallWorkspaceStatus | string | null;
  has_stale_inputs?: boolean;
  has_partial_inputs?: boolean;
  conditions?: {
    entitled_pipe_007?: boolean;
    activated_checkbox?: boolean;
    verified_access?: boolean;
    usable_outputs_exist?: boolean;
  };
  usable_counts?: {
    competitors?: number;
    evidence?: number;
    battlecards?: number;
    has_win_strategy?: boolean;
    [key: string]: unknown;
  };
  caveats?: string[];
  [key: string]: unknown;
}

export interface CiSnapshotRecord {
  id: string;
  pipeline_id: string;
  assessment_id?: string | null;
  source_fingerprint?: string | null;
  overall_status?: CiOverallWorkspaceStatus | string | null;
  snapshot_payload?: Record<string, unknown>;
  competitor_count?: number;
  battlecard_count?: number;
  created_at?: string;
  captured_at?: string;
}

export interface CiProvenanceSummary {
  ci_used: boolean;
  snapshot_id?: string | null;
  reason?: string | null;
  workspace_status?: CiOverallWorkspaceStatus | string | null;
  source_fingerprint?: string | null;
  prompt_module_version?: string | null;
  competitor_count?: number;
  battlecard_count?: number;
  has_win_strategy?: boolean;
  stale_count?: number;
  caveats?: string[];
  captured_at?: string | null;
  [key: string]: unknown;
}

export interface CiBaseResponse {
  status: string;
  action: string;
  pipeline_id: string;
}

export interface CiGetWorkspaceResponse extends CiBaseResponse {
  workspace: CiWorkspaceRecord;
  our_company_profile: CiOurCompanyProfileRecord | null;
  our_solution_profile: CiOurSolutionProfileRecord | null;
  competitors: CiCompetitorRecord[];
  evidence: CiEvidenceRecord[];
  criteria: CiComparisonCriterionRecord[];
  scores: CiComparisonScoreRecord[];
  competitive_swot: CiCompetitiveSwotRecord | null;
  battlecards: CiBattlecardRecord[];
  win_strategy: CiWinStrategyRecord | null;
  snapshots: CiSnapshotRecord[];
  scorecard: CiComparisonSummary;
  evidence_summary: CiEvidenceSummary;
  ambiguous_discovery_flags?: CiAmbiguousDiscoveryFlag[];
  readiness_summary?: CiReadinessSummary;
  computed_overall_status: CiOverallWorkspaceStatus;
  source_fingerprint: string | null;
  eligibility: CiIntegrationEligibility;
}

export interface CiToggleActivationResponse extends CiBaseResponse {
  workspace: CiWorkspaceRecord;
  our_company_profile?: CiOurCompanyProfileRecord | null;
  our_solution_profile?: CiOurSolutionProfileRecord | null;
  competitors: CiCompetitorRecord[];
  criteria: CiComparisonCriterionRecord[];
  competitive_swot?: CiCompetitiveSwotRecord | null;
  scorecard: CiComparisonSummary;
  readiness_summary?: CiReadinessSummary;
  eligibility: CiIntegrationEligibility;
  use_competitive_intelligence: boolean;
}

export interface CiSaveCompetitorResponse extends CiBaseResponse {
  competitor: CiCompetitorRecord;
  workspace: CiWorkspaceRecord;
  competitors: CiCompetitorRecord[];
  computed_overall_status: CiOverallWorkspaceStatus;
  source_fingerprint: string | null;
}

export interface CiDeleteCompetitorResponse extends CiBaseResponse {
  deleted_competitor_id: string;
  workspace: CiWorkspaceRecord;
  competitors: CiCompetitorRecord[];
  scorecard: CiComparisonSummary;
}

export interface CiSaveEvidenceResponse extends CiBaseResponse {
  evidence_item: CiEvidenceRecord;
  evidence_summary: CiEvidenceSummary;
  workspace: CiWorkspaceRecord;
  scorecard: CiComparisonSummary;
}

export interface CiDeleteEvidenceResponse extends CiBaseResponse {
  deleted_evidence_id: string;
  evidence_summary: CiEvidenceSummary;
  workspace: CiWorkspaceRecord;
}

export interface CiSaveComparisonResponse extends CiBaseResponse {
  criteria: CiComparisonCriterionRecord[];
  scores: CiComparisonScoreRecord[];
  scorecard: CiComparisonSummary;
  workspace: CiWorkspaceRecord;
}

export interface CiApproveArtifactResponse extends CiBaseResponse {
  artifact_type:
    | 'competitor'
    | 'battlecard'
    | 'win_strategy'
    | 'score'
    | 'our_company'
    | 'our_solution'
    | 'competitive_swot';
  artifact_id?: string | null;
  review_status: CiReviewStatus | CiProfileReviewStatus;
  our_company_profile?: CiOurCompanyProfileRecord | null;
  our_solution_profile?: CiOurSolutionProfileRecord | null;
  competitive_swot?: CiCompetitiveSwotRecord | null;
  workspace?: CiWorkspaceRecord;
  readiness_summary?: CiReadinessSummary;
  [key: string]: unknown;
}

export interface CiDiscoverLandscapeResponse extends CiBaseResponse {
  landscape_summary?: string;
  discovered_candidates?: Array<Record<string, unknown>>;
  excluded_own_entities?: CiExcludedOwnEntity[];
  ambiguous_discovery_flags?: CiAmbiguousDiscoveryFlag[];
  competitors: CiCompetitorRecord[];
  workspace: CiWorkspaceRecord;
  readiness_summary?: CiReadinessSummary;
  prompt_version?: string | null;
  model_used?: string | null;
}

export interface CiSynthesizeProfileResponse extends CiBaseResponse {
  competitor: CiCompetitorRecord;
  workspace: CiWorkspaceRecord;
  prompt_version?: string | null;
  model_used?: string | null;
}

export interface CiEvaluateEvidenceResponse extends CiBaseResponse {
  ledger_hygiene_summary?: string;
  evidence_assessments?: CiEvidenceHygieneAudit[];
  missing_evidence_priorities?: string[];
  ledger_gaps?: string[];
  evidence: CiEvidenceRecord[];
  evidence_summary: CiEvidenceSummary;
  prompt_version?: string | null;
  model_used?: string | null;
}

export interface CiScoreComparisonResponse extends CiBaseResponse {
  criteria: CiComparisonCriterionRecord[];
  scores: CiComparisonScoreRecord[];
  scorecard: CiComparisonSummary;
  workspace: CiWorkspaceRecord;
  preserved_user_scores_count?: number;
  ai_updated_scores_count?: number;
  prompt_version?: string | null;
  model_used?: string | null;
}

export interface CiGenerateBattlecardResponse extends CiBaseResponse {
  battlecard: CiBattlecardRecord;
  preserved_user_fields?: string[];
  workspace: CiWorkspaceRecord;
  prompt_version?: string | null;
  model_used?: string | null;
}

export interface CiRefreshStaleBattlecardsResponse extends CiBaseResponse {
  refreshed_count: number;
  refreshed_battlecards: CiBattlecardRecord[];
  preserved_user_fields_by_competitor?: Record<string, string[]>;
  workspace: CiWorkspaceRecord;
}

export interface CiGenerateWinStrategyResponse extends CiBaseResponse {
  win_strategy: CiWinStrategyRecord;
  preserved_user_fields?: string[];
  workspace: CiWorkspaceRecord;
  readiness_summary?: CiReadinessSummary;
  computed_overall_status: CiOverallWorkspaceStatus;
  prompt_version?: string | null;
  model_used?: string | null;
}

export interface CiSyncPaIntegrationResponse extends CiBaseResponse {
  eligibility: CiIntegrationEligibility;
  readiness_summary?: CiReadinessSummary;
  synced_actions_count: number;
  synced_actions: PipelineAction[];
  workspace: CiWorkspaceRecord;
}

export interface CiSaveOurCompanyProfileResponse extends CiBaseResponse {
  our_company_profile: CiOurCompanyProfileRecord;
  workspace: CiWorkspaceRecord;
  readiness_summary?: CiReadinessSummary;
  computed_overall_status: CiOverallWorkspaceStatus;
}

export interface CiAutofillOurCompanyProfileResponse extends CiBaseResponse {
  has_pending_draft: boolean;
  skipped_all_filled?: boolean;
  filled_dimension_keys?: string[];
  preserved_dimension_keys?: string[];
  our_company_profile: CiOurCompanyProfileRecord;
  workspace: CiWorkspaceRecord;
  readiness_summary?: CiReadinessSummary;
  prompt_version?: string | null;
  model_used?: string | null;
}

export interface CiSaveOurSolutionProfileResponse extends CiBaseResponse {
  our_solution_profile: CiOurSolutionProfileRecord;
  workspace: CiWorkspaceRecord;
  readiness_summary?: CiReadinessSummary;
  computed_overall_status: CiOverallWorkspaceStatus;
}

export interface CiAutofillOurSolutionProfileResponse extends CiBaseResponse {
  has_pending_draft: boolean;
  skipped_all_filled?: boolean;
  filled_dimension_keys?: string[];
  preserved_dimension_keys?: string[];
  our_solution_profile: CiOurSolutionProfileRecord;
  workspace: CiWorkspaceRecord;
  readiness_summary?: CiReadinessSummary;
  prompt_version?: string | null;
  model_used?: string | null;
}

export interface CiGenerateCompetitiveSwotResponse extends CiBaseResponse {
  has_pending_draft: boolean;
  competitive_swot: CiCompetitiveSwotRecord;
  workspace: CiWorkspaceRecord;
  readiness_summary?: CiReadinessSummary;
  computed_overall_status?: CiOverallWorkspaceStatus;
  prompt_version?: string | null;
  model_used?: string | null;
}

export interface CiSaveCompetitiveSwotResponse extends CiBaseResponse {
  competitive_swot: CiCompetitiveSwotRecord;
  workspace: CiWorkspaceRecord;
  readiness_summary?: CiReadinessSummary;
  computed_overall_status: CiOverallWorkspaceStatus;
}

export interface CiResolveDiscoveryAmbiguityResponse extends CiBaseResponse {
  resolution: 'confirm_competitor' | 'exclude_own_entity';
  candidate_name: string;
  competitor: CiCompetitorRecord | null;
  ambiguous_discovery_flags: CiAmbiguousDiscoveryFlag[];
  competitors: CiCompetitorRecord[];
  workspace: CiWorkspaceRecord;
  readiness_summary?: CiReadinessSummary;
}



