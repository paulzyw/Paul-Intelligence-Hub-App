import type {
  VEResolvedClassification
} from './config/types';

export type VEPhaseId = 'PHASE_1' | 'PHASE_2' | 'PHASE_3' | 'PHASE_4';

export type VEWorkflowStatus =
  | 'not_started'
  | 'in_progress'
  | 'ai_analysis_available'
  | 'requires_review'
  | 'requires_additional_evidence'
  | 'ready'
  | 'completed'
  | 'revisit_required'
  | 'not_applicable'
  | 'archived';

export type VEClassificationStatus = 'incomplete' | 'partial' | 'confirmed';
export type VEProjectHealth = 'on_track' | 'attention_required' | 'blocked' | 'completed';

export interface VEProjectSummaryCounts {
  business_cases: number;
  open_flags: number;
  completed_steps: number;
}

export interface VEProjectRecord {
  id: string;
  org_id: string;
  owner_membership_id: string | null;
  organizational_unit_id: string | null;
  created_by: string;
  updated_by: string | null;
  project_name: string;
  customer_organization_name: string;
  customer_organization_reference: string | null;
  project_description: string;
  project_objective: string;
  customer_background: string;
  primary_opportunity_id: string | null;
  primary_opportunity_source: 'opportunities' | 'pipeline_opportunities' | null;
  opportunity_context: Record<string, unknown>;
  customer_business_segment_id: string;
  secondary_segment_ids: string[];
  solution_engagement_motion_id: string;
  customer_growth_motion_id: string;
  primary_solution_category_id: string;
  secondary_solution_category_ids: string[];
  classification_status: VEClassificationStatus;
  classification_source: string;
  configuration_version: string;
  current_context_version_id: string | null;
  current_phase: VEPhaseId;
  workflow_status: VEWorkflowStatus;
  project_health: VEProjectHealth;
  archived_at: string | null;
  archived_by: string | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  created_at: string;
  updated_at: string;
  summary_counts?: VEProjectSummaryCounts;
}

export interface VEContextSnapshotRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  version_number: number;
  context_profile: Record<string, unknown>;
  classification_config_versions: Record<string, string>;
  intelligence_config_versions: Record<string, string>;
  completeness_status: 'incomplete' | 'partial' | 'complete';
  changed_fields: string[];
  change_summary: string;
  created_by: string;
  created_at: string;
}

export interface VESolutionProfileRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  solution_name: string;
  vendor_name: string;
  solution_description: string;
  solution_category_id: string;
  solution_form: string;
  deployment_model: string;
  expected_operational_improvements?: string[];
  expected_business_benefits?: string[];
  expected_business_value?: Record<string, unknown>;
  profile_status: 'draft' | 'in_review' | 'confirmed' | 'requires_review' | string;
  version_number?: number;
  created_at: string;
  updated_at: string;
}

export type VECapabilityValidationStatus =
  | 'user_provided'
  | 'documented'
  | 'customer_confirmed'
  | 'requires_verification'
  | 'not_supported'
  | 'excluded';

export interface VESolutionCapabilityRecord {
  id: string;
  org_id?: string;
  ve_project_id: string;
  solution_profile_id?: string;
  capability_name: string;
  capability_description: string;
  functional_mechanism?: string;
  affected_business_process?: string;
  expected_operational_improvement?: string;
  validation_status: VECapabilityValidationStatus | string;
  source_type?: string;
  evidence_record_id?: string | null;
  ai_confidence?: string | null;
  created_at: string;
  updated_at?: string;
}

export type VEEvidenceType =
  | 'verified_evidence'
  | 'customer_reported'
  | 'user_confirmed'
  | 'documented_solution_capability'
  | 'user_assumption'
  | 'external_benchmark'
  | 'ai_hypothesis'
  | 'unknown_unvalidated';

export type VEEvidenceValidationStatus =
  | 'unreviewed'
  | 'requires_verification'
  | 'validated'
  | 'rejected'
  | 'superseded';

export type VEConfidenceLevel = 'high' | 'medium' | 'low' | 'unvalidated';

export type VEEvidenceLinkObjectType =
  | 'workshop_response'
  | 'solution_capability'
  | 'business_problem'
  | 'root_cause'
  | 'business_impact'
  | 'value_driver'
  | 'value_hypothesis'
  | 'kpi_baseline'
  | 'assumption'
  | 'benefit_stream'
  | 'cost_stream'
  | 'realization_measurement';

export type VEEvidenceRelationshipType =
  | 'supports'
  | 'contradicts'
  | 'quantifies'
  | 'validates'
  | 'contextualizes';

export interface VEEvidenceLinkRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  evidence_id: string;
  related_object_type: VEEvidenceLinkObjectType | string;
  related_object_id: string;
  relationship_type: VEEvidenceRelationshipType | string;
  created_by: string;
  created_at: string;
}

export interface VEEvidenceRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  evidence_name: string;
  evidence_description: string;
  evidence_type: VEEvidenceType;
  source_type: string;
  source_reference: string | null;
  storage_path: string | null;
  original_file_name: string | null;
  mime_type: string | null;
  file_size_bytes: number | null;
  validation_status: VEEvidenceValidationStatus;
  validated_by: string | null;
  validated_at: string | null;
  confidence_level: VEConfidenceLevel;
  confidence_rationale: string;
  workshop_id: string | null;
  evidence_date: string | null;
  entered_by: string;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  links?: VEEvidenceLinkRecord[];
  signed_download_url?: string | null;
}

export interface VEWorkflowStepRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  step_number: number;
  workflow_step_id: string;
  workflow_phase_id: VEPhaseId;
  step_name: string;
  workflow_status: VEWorkflowStatus;
  notes?: string | null;
  updated_at: string;
}

export type VEWorkshopType = 'WS-01' | 'WS-02' | 'WS-03' | 'WS-04' | 'WS-05' | 'WS-06';

export interface VEWorkshopRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  workshop_type: VEWorkshopType;
  workshop_name: string;
  description: string;
  status: 'not_started' | 'in_progress' | 'requires_review' | 'completed' | string;
  questionnaire_completion?: number;
  evidence_completeness?: 'complete' | 'partial' | 'insufficient' | string;
  critical_gap_count?: number;
  analytical_readiness?: 'ready' | 'preliminary' | 'not_ready' | string;
  started_at?: string | null;
  completed_at?: string | null;
  updated_at: string;
}

export interface VEWorkshopQuestionRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  workshop_id: string;
  question_code: string | null;
  question_text: string;
  question_description: string;
  question_type: 'text' | 'long_text' | 'numeric' | 'percentage' | 'currency' | string;
  question_level: 'standard' | 'contextual' | 'ai_follow_up' | 'user_custom' | string;
  source_config_id?: string | null;
  source_config_version?: string | null;
  generated_by_reasoning_run_id?: string | null;
  is_required: boolean;
  display_order: number;
  question_metadata?: {
    why_it_matters?: string;
    target_gap?: string;
    assessment_domain_ids?: string[];
  };
  status: 'active' | 'answered' | 'dismissed' | 'archived' | string;
  created_at: string;
}

export interface VEWorkshopResponseRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  workshop_id: string;
  question_id: string;
  response_text: string | null;
  response_value: Record<string, unknown> | null;
  response_status: 'draft' | 'submitted' | 'confirmed' | 'requires_clarification';
  entered_by: string;
  updated_at: string;
}

export interface VEWorkshopReportCandidateProblem {
  problem_name: string;
  problem_description: string;
  affected_business_process: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  evidence_references: string[];
  rationale: string;
}

export interface VEAIWorkshopAnalysisResult {
  workshop_summary: string;
  customer_statements: string[];
  identified_findings: string[];
  potential_business_problems: VEWorkshopReportCandidateProblem[];
  potential_root_causes: string[];
  business_impact_observations: string[];
  evidence_gaps: string[];
  contradictions: string[];
  outstanding_questions: string[];
  recommended_next_actions: string[];
  evidence_references: string[];
  confidence: VEConfidenceLevel;
  component_id?: 'VE-AI-03' | 'VE-AI-04';
  user_confirmation_required: true;
}

export interface VEWorkshopReportRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  workshop_id: string;
  reasoning_run_id: string | null;
  report_version: number;
  report_content: VEAIWorkshopAnalysisResult;
  review_status: 'pending_review' | 'accepted' | 'edited' | 'rejected' | 'superseded';
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_by: string;
  created_at: string;
}

export interface VEBusinessProblemRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  problem_name: string;
  problem_description: string;
  affected_business_process: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  dimension_ids?: string[];
  source_workshop_id: string | null;
  confidence_level: VEConfidenceLevel;
  validation_status: 'ai_proposed' | 'identified' | 'customer_reported' | 'evidence_available' | 'confirmed' | 'rejected' | string;
  reasoning_run_id: string | null;
  created_at: string;
  updated_at: string;
}

export type VECauseCategory =
  | 'process'
  | 'system_technology'
  | 'data_visibility'
  | 'people_skills'
  | 'governance_policy'
  | 'external_partner';

export type VERootCauseValidationStatus =
  | 'ai_proposed'
  | 'under_investigation'
  | 'confirmed'
  | 'rejected'
  | 'superseded';

export interface VERootCauseRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  business_problem_id: string;
  root_cause_name: string;
  root_cause_description: string;
  cause_category: VECauseCategory | string;
  supporting_evidence_summary: string;
  contradictory_evidence_summary: string;
  confidence_level: VEConfidenceLevel;
  validation_status: VERootCauseValidationStatus | string;
  reasoning_run_id: string | null;
  created_at: string;
  updated_at: string;
}

export type VEBusinessImpactType =
  | 'operational'
  | 'financial'
  | 'customer'
  | 'risk'
  | 'strategic'
  | 'environmental';

export interface VEBusinessImpactRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  business_problem_id: string;
  root_cause_id: string | null;
  impact_name: string;
  impact_description: string;
  impact_type: VEBusinessImpactType | string;
  related_dimension_id: string | null;
  related_kpi_id: string | null;
  impact_value: {
    severity?: string;
    recurrence?: string;
    affected_scope?: string;
    [key: string]: unknown;
  };
  confidence_level: VEConfidenceLevel;
  validation_status: 'ai_proposed' | 'under_review' | 'confirmed' | 'rejected' | string;
  reasoning_run_id: string | null;
  created_at: string;
  updated_at: string;
}

export type VEDimensionRelevanceLevel = 'high' | 'medium' | 'low' | 'excluded';
export type VEDimensionPriorityLevel = 'high' | 'medium' | 'low';
export type VEDimensionAssessmentStatus =
  | 'not_assessed'
  | 'recommended'
  | 'selected'
  | 'under_investigation'
  | 'evidence_available'
  | 'analyzed'
  | 'validated'
  | 'excluded';

export interface VEDimensionAssessmentRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  dimension_id: string;
  relevant_subdimension_ids: string[];
  relevance_level: VEDimensionRelevanceLevel;
  priority_level: VEDimensionPriorityLevel;
  assessment_status: VEDimensionAssessmentStatus;
  assessment_summary: string;
  reasoning_run_id: string | null;
  assessed_by: string | null;
  assessed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface VEValueDriverRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  value_driver_code: string;
  driver_family_id: string;
  value_driver_name: string;
  value_driver_description: string;
  driver_category: string;
  parent_value_driver_id: string | null;
  calculation_method_id: string | null;
  related_dimension_ids: string[];
  confidence_level: VEConfidenceLevel;
  validation_status: 'ai_proposed' | 'under_review' | 'confirmed' | 'rejected' | string;
  reasoning_run_id: string | null;
  created_at: string;
  updated_at: string;
}

export type VESolutionMappingStatus =
  | 'proposed'
  | 'directly_addressed'
  | 'partially_addressed'
  | 'indirectly_influenced'
  | 'not_addressed'
  | 'requires_validation'
  | 'rejected';

export interface VESolutionMappingRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  business_problem_id: string | null;
  root_cause_id: string | null;
  solution_capability_id: string;
  operational_improvement: string;
  value_driver_id: string | null;
  expected_benefit_summary: string;
  mapping_status: VESolutionMappingStatus | string;
  reasoning_run_id: string | null;
  user_confirmed_by: string | null;
  confirmed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type VETreeNodeType =
  | 'business_problem'
  | 'root_cause'
  | 'solution_capability'
  | 'operational_improvement'
  | 'value_driver'
  | 'benefit_stream'
  | 'non_financial_benefit';

export interface VEValueDriverRelationshipRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  source_object_type: VETreeNodeType | string;
  source_object_id: string;
  target_object_type: VETreeNodeType | string;
  target_object_id: string;
  relationship_type: string;
  relationship_status: 'proposed' | 'confirmed' | 'requires_validation' | 'rejected' | string;
  created_by: string;
  created_at: string;
}

export interface VEValueHypothesisRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  hypothesis_title: string;
  hypothesis_statement: string;
  business_problem_id: string | null;
  root_cause_id: string | null;
  solution_capability_id: string | null;
  value_driver_id: string | null;
  related_kpi_id: string | null;
  expected_improvement: {
    direction?: 'increase' | 'decrease' | 'avoid_delay' | 'stabilize' | string;
    expected_range?: string;
    verification_criteria?: string;
    related_kpi_name?: string;
    [key: string]: unknown;
  };
  required_assumptions: string[];
  confidence_level: VEConfidenceLevel;
  validation_status: 'ai_proposed' | 'under_review' | 'confirmed' | 'rejected' | string;
  review_status: 'pending_review' | 'accepted' | 'edited' | 'rejected' | string;
  reasoning_run_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface VEAIRootCauseAnalysisResult {
  analysis_kind: 'root_cause_analysis';
  analysis_summary: string;
  candidate_root_causes: Array<{
    business_problem_id: string;
    root_cause_name: string;
    root_cause_description: string;
    cause_category: VECauseCategory | string;
    supporting_evidence_summary: string;
    contradictory_evidence_summary: string;
    evidence_references: string[];
    confidence: VEConfidenceLevel;
  }>;
  investigation_questions: string[];
  evidence_gaps: string[];
  evidence_references: string[];
  confidence: VEConfidenceLevel;
  user_confirmation_required: true;
}

export interface VEAIImpactAndDimensionResult {
  analysis_kind: 'impact_and_dimension_analysis';
  analysis_summary: string;
  recommended_dimensions: Array<{
    dimension_id: string;
    relevant_subdimension_ids: string[];
    relevance_level: VEDimensionRelevanceLevel;
    priority_level: VEDimensionPriorityLevel;
    assessment_summary: string;
  }>;
  candidate_business_impacts: Array<{
    business_problem_id: string;
    root_cause_id: string | null;
    impact_name: string;
    impact_description: string;
    impact_type: VEBusinessImpactType | string;
    related_dimension_id: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
    recurrence: 'recurring' | 'one_time' | 'milestone';
    evidence_references: string[];
    confidence: VEConfidenceLevel;
  }>;
  evidence_gaps: string[];
  evidence_references: string[];
  confidence: VEConfidenceLevel;
  user_confirmation_required: true;
}

export interface VEAIValueDriverTreeResult {
  analysis_kind: 'value_driver_tree_analysis';
  analysis_summary: string;
  recommended_value_drivers: Array<{
    value_driver_code: string;
    rationale: string;
    related_dimension_ids: string[];
    overlap_risk_with_codes: string[];
    confidence: VEConfidenceLevel;
  }>;
  recommended_solution_mappings: Array<{
    business_problem_id: string;
    root_cause_id: string | null;
    solution_capability_id: string;
    operational_improvement: string;
    value_driver_code: string;
    expected_benefit_summary: string;
    mapping_status: VESolutionMappingStatus | string;
    rationale: string;
  }>;
  double_counting_warnings: string[];
  unaddressed_gaps: string[];
  evidence_references: string[];
  confidence: VEConfidenceLevel;
  user_confirmation_required: true;
}

export interface VEAIValueHypothesisResult {
  analysis_kind: 'value_hypothesis_analysis';
  analysis_summary: string;
  candidate_hypotheses: Array<{
    hypothesis_title: string;
    hypothesis_statement: string;
    business_problem_id: string | null;
    root_cause_id: string | null;
    solution_capability_id: string | null;
    value_driver_id: string | null;
    related_kpi_name: string;
    expected_direction: string;
    expected_improvement_summary: string;
    verification_criteria: string;
    required_assumptions: string[];
    evidence_references: string[];
    confidence: VEConfidenceLevel;
  }>;
  critical_validation_questions: string[];
  evidence_references: string[];
  confidence: VEConfidenceLevel;
  user_confirmation_required: true;
}

export interface VEWorkshopDetailPayload {
  workshop: VEWorkshopRecord;
  questions: VEWorkshopQuestionRecord[];
  responses: VEWorkshopResponseRecord[];
  evidence_links: VEEvidenceLinkRecord[];
  reports: VEWorkshopReportRecord[];
  ai_runs: VEAIReasoningRunRecord[];
  business_problems: VEBusinessProblemRecord[];
}

export interface VEImpactFlagRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  source_object_type: string;
  source_object_id: string;
  change_type: string;
  change_summary: string;
  affected_object_type: string;
  severity: string;
  flag_status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
  created_at: string;
}

export interface VEAIContextAnalysisResult {
  analysis_summary: string;
  customer_context: {
    business_segment_id: string;
    business_context: string;
    operating_characteristics: string[];
    relevant_business_processes: string[];
  };
  revenue_motion_context: {
    solution_engagement_motion_id: string;
    customer_growth_motion_id: string;
    interpretation: string;
  };
  solution_context: {
    solution_category_id: string;
    actual_proposed_solution: string;
    documented_capabilities: string[];
    unverified_capability_claims: string[];
    missing_solution_information: string[];
  };
  discovery_priorities: string[];
  classification_inconsistencies: string[];
  information_gaps: string[];
  evidence_references: string[];
  confidence: VEConfidenceLevel;
  recommended_actions: string[];
  user_confirmation_required: true;
}

export interface VEAISolutionAnalysisResult {
  analysis_summary: string;
  documented_capabilities: string[];
  unsupported_claims: string[];
  capability_gaps: string[];
  potential_problem_alignment: string[];
  verification_questions: string[];
  evidence_references: string[];
  confidence: VEConfidenceLevel;
  recommended_actions: string[];
  user_confirmation_required: true;
}

export interface VEAIWorkshopQuestionProposal {
  question_text: string;
  question_description: string;
  question_type: 'text' | 'long_text' | 'numeric' | 'percentage' | 'currency';
  why_it_matters: string;
  target_gap: string;
}

export interface VEAIWorkshopQuestionsResult {
  analysis_summary: string;
  follow_up_questions: VEAIWorkshopQuestionProposal[];
  priority_evidence_gaps: string[];
  contradictions: string[];
  confidence: VEConfidenceLevel;
  user_confirmation_required: true;
}

export interface VEAIReasoningRunRecord<TPayload = Record<string, any>> {
  id: string;
  org_id: string;
  ve_project_id: string;
  reasoning_component_id: string;
  model_provider: string;
  model_identifier: string;
  prompt_version: string;
  output_schema_version: string;
  context_version_id: string | null;
  output_payload: TPayload | null;
  output_status: 'pending' | 'completed' | 'failed' | 'validation_failed';
  review_status: string;
  token_usage?: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  } | null;
  started_at: string;
  completed_at: string | null;
}

export interface VELinkableOpportunity {
  id: string;
  source: 'opportunities' | 'pipeline_opportunities';
  pipeline_id: string | null;
  opportunity_name: string;
  customer_name: string;
  industry: string | null;
  revenue_motion: string | null;
  deal_value: number | null;
  currency: string | null;
  sales_stage: string | null;
  lifecycle_status: string | null;
  expected_close_date: string | null;
  updated_at: string;
}

export interface VEQuotaStatus {
  resource_key: string;
  counting_rule: string;
  allowed: boolean;
  used: number;
  limit: number | null;
  remaining: number | null;
  org_id: string | null;
  code: string | null;
  message: string | null;
}

export type VEKPIDirectionality =
  | 'increase_is_better'
  | 'decrease_is_better'
  | 'target_range'
  | 'context_dependent';

export type VEKPIValidationStatus =
  | 'unreviewed'
  | 'requires_verification'
  | 'validated'
  | 'rejected';

export interface VEBaselineKPIRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  kpi_code: string | null;
  kpi_name: string;
  definition: string;
  unit: string;
  measurement_period: string;
  directionality: VEKPIDirectionality;
  baseline_value: number | null;
  target_value: number | null;
  actual_value: number | null;
  currency_code: string | null;
  evidence_record_id: string | null;
  validation_status: VEKPIValidationStatus;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export type VEAssumptionCategory =
  | 'operational'
  | 'financial'
  | 'technical'
  | 'market'
  | 'organizational';

export interface VEAssumptionRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  assumption_name: string;
  assumption_description: string;
  assumption_category: VEAssumptionCategory;
  assumption_value: Record<string, unknown>;
  unit: string | null;
  applicable_period: string | null;
  rationale: string;
  evidence_record_id: string | null;
  confidence_level: VEConfidenceLevel;
  validation_status: 'unreviewed' | 'requires_verification' | 'validated' | 'rejected' | string;
  sensitivity_importance: 'high' | 'medium' | 'low';
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface VEFinancialModelRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  model_name: string;
  reporting_currency: string;
  analysis_period_count: number;
  analysis_period_unit: 'year' | 'month';
  annual_discount_rate: number;
  cash_flow_timing: 'end_of_period' | 'start_of_period';
  price_basis: string;
  tax_basis: string;
  model_status: 'draft' | 'ready' | 'calculated' | 'stale' | 'approved';
  current_version: number;
  latest_calculation_run_id: string | null;
  financial_config_version: string;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export type VEBenefitType =
  | 'BT-01'
  | 'BT-02'
  | 'BT-03'
  | 'BT-04'
  | 'BT-05'
  | 'BT-06'
  | 'BT-07'
  | 'BT-08'
  | 'BT-09'
  | 'BT-10'
  | 'BT-11';

export interface VEBenefitStreamRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  financial_model_id: string;
  benefit_name: string;
  benefit_description: string;
  benefit_type: VEBenefitType | string;
  value_driver_id: string | null;
  hypothesis_id: string | null;
  calculation_method_id: string;
  calculation_inputs: Record<string, unknown>;
  full_run_rate_value: number;
  currency_code: string;
  start_period: number;
  duration_periods: number | null;
  recurrence_type: 'one_time' | 'recurring' | 'milestone';
  ramp_profile: Record<string, number>;
  annual_amounts?: Record<number, number>;
  dependency_ids: string[];
  assumption_ids: string[];
  evidence_ids: string[];
  overlap_group_id?: string | null;
  overlap_status: 'none' | 'potential_overlap' | 'reconciled' | 'excluded';
  validation_status: 'unreviewed' | 'requires_verification' | 'validated' | 'excluded';
  is_active: boolean;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export type VECostCategory = 'initial_investment' | 'recurring_cost';

export interface VECostStreamRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  financial_model_id: string;
  cost_name: string;
  cost_description: string;
  cost_category: VECostCategory;
  cost_type: string;
  amount: number;
  currency_code: string;
  start_period: number;
  duration_periods: number | null;
  recurrence_type: 'one_time' | 'recurring';
  cost_attribution: string;
  annual_amounts?: Record<number, number>;
  assumption_ids: string[];
  evidence_ids: string[];
  validation_status: 'unreviewed' | 'requires_verification' | 'validated' | 'excluded';
  is_active: boolean;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface VEFinancialScenarioRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  financial_model_id: string;
  scenario_name: string;
  scenario_type: 'conservative' | 'base' | 'upside';
  scenario_assumptions: Record<string, any>;
  status: 'active' | 'archived';
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface VECashFlowPeriodResult {
  period: number;
  year_label: string;
  gross_benefit: number;
  cost: number;
  net_cash_flow: number;
  cumulative_cash_flow: number;
  cumulative_discounted_cash_flow?: number;
  discount_factor: number;
  discounted_cash_flow: number;
  discounted_benefit: number;
  discounted_cost: number;
}

export interface VEFinancialMetricResults {
  total_initial_investment: number;
  total_recurring_costs: number;
  total_tco: number;
  total_gross_benefits: number;
  total_net_benefit: number;
  present_value_benefits?: number;
  present_value_costs?: number;
  roi_percentage: number;
  npv: number;
  irr_percentage: number | null;
  payback_period_months: number | null;
  standard_payback_months?: number | null;
  discounted_payback_months?: number | null;
  standard_discounted_payback_months?: number | null;
  launch_delay_months?: number;
  annual_discount_rate: number;
  periodic_discount_rate?: number;
  analysis_period_count: number;
  analysis_period_unit?: 'year' | 'month';
  benefit_to_cost_ratio: number;
  benefit_breakdown?: Array<{
    label: string;
    benefit_type: string;
    value_driver_id: string | null;
    total: number;
  }>;
  is_viable: boolean;
}

export interface VEFinancialValidationCheck {
  rule_id: string;
  name: string;
  severity?: 'error' | 'warning' | string;
  passed: boolean;
  detail: string;
}

export interface VEFinancialCalculationRunRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  financial_model_id: string;
  run_number: number;
  model_version: number;
  calculation_engine_version: string;
  financial_config_version: string;
  input_snapshot: Record<string, any>;
  cash_flow_results: VECashFlowPeriodResult[];
  metric_results: VEFinancialMetricResults;
  scenario_results: {
    conservative: Record<string, any>;
    base: Record<string, any>;
    upside: Record<string, any>;
  };
  sensitivity_results: Array<{
    variable_code: string;
    variable_name: string;
    test_values: Array<any>;
  }>;
  validation_results: {
    status: string;
    has_initial_investment: boolean;
    has_gross_benefits: boolean;
    has_recurring_costs: boolean;
    is_positive_roi: boolean;
    warnings: string[];
    val_checks?: VEFinancialValidationCheck[];
    rec_checks?: VEFinancialValidationCheck[];
    summary?: {
      passed_val: number;
      total_val: number;
      passed_rec: number;
      total_rec: number;
    };
  };
  calculation_status: 'pending' | 'completed' | 'completed_with_warnings' | 'failed' | 'stale';
  calculated_by?: string | null;
  created_by?: string | null;
  calculated_at: string;
}

export interface VEFinancialSensitivityRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  financial_model_id: string;
  calculation_run_id: string;
  variable_code: string;
  variable_name: string;
  test_values: Array<any>;
  result_summary: Record<string, any>;
  created_by?: string | null;
  created_at: string;
}

export type VEBusinessCaseStatus =
  | 'draft'
  | 'in_review'
  | 'approved'
  | 'outdated'
  | 'archived';

export interface VEBusinessCaseRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  business_case_name: string;
  business_case_status: VEBusinessCaseStatus;
  current_version: number;
  selected_calculation_run_id: string | null;
  output_template_version: string;
  executive_summary: Record<string, any>;
  business_case_content: Record<string, any>;
  generated_by_reasoning_run_id?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
  archived_at?: string | null;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface VEBusinessCaseVersionRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  business_case_id: string;
  version_number: number;
  content_snapshot: Record<string, any>;
  selected_calculation_run_id?: string | null;
  source_analysis_versions?: Record<string, any>;
  configuration_versions?: Record<string, any>;
  version_status: 'draft' | 'approved' | 'superseded' | 'archived';
  created_by?: string | null;
  created_at: string;
}

export type VEExecutiveAudience =
  | 'CEO'
  | 'CFO'
  | 'COO'
  | 'CIO_CTO'
  | 'BUSINESS_UNIT_LEADER'
  | 'OTHER';

export type VEExecutiveCommReviewStatus =
  | 'pending_review'
  | 'accepted'
  | 'edited'
  | 'rejected';

export interface VEExecutiveCommunicationRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  business_case_id: string | null;
  calculation_run_id: string | null;
  target_audience: VEExecutiveAudience;
  communication_objective: string;
  narrative_content: {
    headline?: string;
    executive_opening?: string;
    key_takeaways?: string[];
    audience_specific_value_narrative?: string;
    financial_proof_points?: string[];
    anticipated_objections_and_responses?: Array<{ objection: string; response: string }>;
    recommended_next_steps?: string[];
    confidence?: string;
    rich_html?: string;
    [key: string]: any;
  };
  reasoning_run_id?: string | null;
  version_number: number;
  review_status: VEExecutiveCommReviewStatus;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export type VERealizationPlanStatus =
  | 'draft'
  | 'active'
  | 'in_execution'
  | 'completed'
  | 'archived';

export interface VERealizationPlanRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  business_case_id: string | null;
  plan_name: string;
  plan_status: VERealizationPlanStatus;
  plan_content: Record<string, any>;
  version_number: number;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export type VERealizationActivityStatus =
  | 'planned'
  | 'in_progress'
  | 'at_risk'
  | 'completed'
  | 'blocked';

export interface VERealizationActivityRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  realization_plan_id: string;
  activity_name: string;
  activity_description: string;
  related_value_driver_id: string | null;
  related_benefit_stream_id: string | null;
  related_solution_capability_id: string | null;
  process_change_summary: string;
  owner_name: string;
  owner_user_id?: string | null;
  start_date: string | null;
  due_date: string | null;
  expected_realization_date: string | null;
  milestone: boolean;
  activity_status: VERealizationActivityStatus;
  measurement_frequency: string;
  dependencies: string[];
  risks: string[];
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface VERealizationMeasurementRecord {
  id: string;
  org_id: string;
  ve_project_id: string;
  realization_activity_id: string;
  benefit_stream_id: string | null;
  kpi_baseline_id: string | null;
  measurement_date: string;
  measurement_period: string;
  target_value: number | null;
  actual_value: number | null;
  currency_code: string | null;
  measurement_evidence_id: string | null;
  measurement_notes: string;
  recorded_by?: string | null;
  created_by?: string | null;
  created_at: string;
}

export interface VEProjectDetailPayload {
  project: VEProjectRecord;
  latest_snapshot: VEContextSnapshotRecord | null;
  snapshots: VEContextSnapshotRecord[];
  solution_profile: VESolutionProfileRecord | null;
  solution_capabilities: VESolutionCapabilityRecord[];
  workflow_steps: VEWorkflowStepRecord[];
  workshops: VEWorkshopRecord[];
  open_impact_flags: VEImpactFlagRecord[];
  latest_ai_context_runs: VEAIReasoningRunRecord<VEAIContextAnalysisResult>[];
  latest_ai_solution_runs?: VEAIReasoningRunRecord<VEAISolutionAnalysisResult>[];
  business_problems?: VEBusinessProblemRecord[];
  root_causes?: VERootCauseRecord[];
  business_impacts?: VEBusinessImpactRecord[];
  dimension_assessments?: VEDimensionAssessmentRecord[];
  value_drivers?: VEValueDriverRecord[];
  solution_mappings?: VESolutionMappingRecord[];
  value_driver_relationships?: VEValueDriverRelationshipRecord[];
  value_hypotheses?: VEValueHypothesisRecord[];
  evidence_links?: VEEvidenceLinkRecord[];
  latest_ai_analytical_runs?: VEAIReasoningRunRecord<Record<string, any>>[];
  resolved_classification: VEResolvedClassification;
  baselines_kpis?: VEBaselineKPIRecord[];
  assumptions?: VEAssumptionRecord[];
  financial_model?: VEFinancialModelRecord | null;
  benefit_streams?: VEBenefitStreamRecord[];
  cost_streams?: VECostStreamRecord[];
  financial_scenarios?: VEFinancialScenarioRecord[];
  calculation_runs?: VEFinancialCalculationRunRecord[];
  latest_calculation_run?: VEFinancialCalculationRunRecord | null;
  financial_sensitivities?: VEFinancialSensitivityRecord[];
  business_cases?: VEBusinessCaseRecord[];
  business_case_versions?: VEBusinessCaseVersionRecord[];
  latest_business_case?: VEBusinessCaseRecord | null;
  executive_communications?: VEExecutiveCommunicationRecord[];
  realization_plans?: VERealizationPlanRecord[];
  latest_realization_plan?: VERealizationPlanRecord | null;
  realization_activities?: VERealizationActivityRecord[];
  realization_measurements?: VERealizationMeasurementRecord[];
  latest_ai_financial_runs?: VEAIReasoningRunRecord<Record<string, any>>[];
  counts: {
    evidence: number;
    business_cases: number;
  };
}

export interface CreateVEProjectInput {
  project_name: string;
  customer_organization_name: string;
  customer_organization_reference?: string | null;
  project_description?: string;
  project_objective?: string;
  customer_background?: string;
  primary_opportunity_id?: string | null;
  primary_opportunity_source?: 'opportunities' | 'pipeline_opportunities' | null;
  customer_business_segment_id?: string;
  secondary_segment_ids?: string[];
  solution_engagement_motion_id?: string;
  customer_growth_motion_id?: string;
  primary_solution_category_id?: string;
  secondary_solution_category_ids?: string[];
  classification_source?: 'manual' | 'opportunity_prefill' | 'hybrid';
  analysis_horizon_years?: number;
  initial_solution_profile?: {
    solution_name: string;
    vendor_name?: string;
    solution_description?: string;
    solution_form?: string;
    deployment_model?: string;
  } | null;
}

export interface UpdateVEProjectInput {
  ve_project_id: string;
  project_name?: string;
  customer_organization_name?: string;
  customer_organization_reference?: string | null;
  project_description?: string;
  project_objective?: string;
  customer_background?: string;
  customer_business_segment_id?: string;
  secondary_segment_ids?: string[];
  solution_engagement_motion_id?: string;
  customer_growth_motion_id?: string;
  primary_solution_category_id?: string;
  secondary_solution_category_ids?: string[];
}

export type VEAppViewMode = 'dashboard' | 'projects' | 'workspace';

export type VEWorkspaceSection =
  | 'overview'
  | 'evidence'
  | 'workshops'
  | 'step_1'
  | 'step_2'
  | 'step_3'
  | 'step_4'
  | 'step_5'
  | 'step_6'
  | 'step_7'
  | 'step_8'
  | 'step_9'
  | 'step_10'
  | 'step_11'
  | 'step_12'
  | 'step_13'
  | 'step_14';

export interface VEPhaseMetadata {
  id: VEPhaseId;
  shortLabel: string;
  title: string;
  stepRange: string;
}

export const VE_PHASES: ReadonlyArray<VEPhaseMetadata> = [
  {
    id: 'PHASE_1',
    shortLabel: 'Phase 1',
    title: 'Project Context & Solution Definition',
    stepRange: 'Steps 1–2'
  },
  {
    id: 'PHASE_2',
    shortLabel: 'Phase 2',
    title: 'Customer Discovery & Value Architecture',
    stepRange: 'Steps 3–8'
  },
  {
    id: 'PHASE_3',
    shortLabel: 'Phase 3',
    title: 'Baseline, Quantification & Financial Modeling',
    stepRange: 'Steps 9–11'
  },
  {
    id: 'PHASE_4',
    shortLabel: 'Phase 4',
    title: 'Business Case & Value Realization',
    stepRange: 'Steps 12–14'
  }
];

export const VE_STEP_UNLOCK_INFO: Record<
  number,
  {
    unlockedInPhase: 'Phase 3 (Active)' | 'Phase 4 (Active)' | 'Phase 5 (Active)' | 'Phase 6 (Active)';
    summary: string;
    capabilities: string[];
  }
> = {
  1: {
    unlockedInPhase: 'Phase 3 (Active)',
    summary: 'Initial project configuration, 3D classification, RevOS opportunity linkage, versioned context snapshots, and VE-AI-01 analysis.',
    capabilities: [
      'Customer Business Segment, Revenue Motion (SEM + CGM), and Solution Category editor',
      'Cross-dimensional VE dimensions & value drivers contextual intelligence preview',
      'VE-AI-01 Customer Context Analyzer with human review & confirmation gate'
    ]
  },
  2: {
    unlockedInPhase: 'Phase 4 (Active)',
    summary: 'Define the actual proposed solution profile independently from the solution category and validate documented capabilities.',
    capabilities: [
      'Solution overview, form factor, deployment model & vendor profile editor',
      'Structured Solution Capabilities registry with evidence validation status',
      'VE-AI-06 Solution Capability Analysis (no inferred claims without documentation)'
    ]
  },
  3: {
    unlockedInPhase: 'Phase 4 (Active)',
    summary: 'Structured Discovery Workshop WS-01 with contextual questions, evidence attachment, and live AI gap analysis.',
    capabilities: [
      'WS-01 Business Context Discovery interactive workshop workspace',
      'Private ve-evidence repository upload & provenance classification',
      'VE-AI-02 Contextual Discovery Question Generator & follow-ups'
    ]
  },
  4: {
    unlockedInPhase: 'Phase 4 (Active)',
    summary: 'Capture, verify, and prioritize customer business problems surfaced during Discovery Workshop WS-02.',
    capabilities: [
      'WS-02 Business Problem Discovery & evidence linking',
      'Problem registry separating customer-reported vs verified problems',
      'VE-AI-03 Discovery Synthesis with human accept/edit/reject workflow'
    ]
  },
  5: {
    unlockedInPhase: 'Phase 5 (Active)',
    summary: 'Investigate operational, structural, and technical root causes driving prioritized business problems (WS-03).',
    capabilities: [
      'Structured Business Problems & Root Causes causal diagnosis registry',
      'Supporting vs contradictory evidence tracking per Root Cause',
      'VE-AI-03 Root Cause Analyzer with explicit human draft adoption'
    ]
  },
  6: {
    unlockedInPhase: 'Phase 5 (Active)',
    summary: 'Assess operational, financial, compliance, and customer experience impacts across VE Dimensions VE-D01 through VE-D08.',
    capabilities: [
      'Interactive 8 VE Dimensions & 65 Subdimensions assessment workspace',
      'Business Impacts severity & recurrence classification tied to root causes',
      'VE-AI-05 Multi-Dimensional VE & Impact Analyzer with human confirmation'
    ]
  },
  7: {
    unlockedInPhase: 'Phase 5 (Active)',
    summary: 'Select from the 29 canonical Value Drivers across 6 families and construct a traceable Value Driver Tree.',
    capabilities: [
      'Value Driver Tree visual builder (Problem → Root Cause → Capability → Driver)',
      'Double-counting overlap risk checks & causal traceability validation',
      'VE-AI-07 Value Driver Tree Architect'
    ]
  },
  8: {
    unlockedInPhase: 'Phase 5 (Active)',
    summary: 'Formulate explicit, testable Value Hypotheses linking solution mechanisms to expected operational and economic improvements.',
    capabilities: [
      'Structured hypothesis records with expected improvement range & conditions',
      'Confidence scoring, required assumptions & verification criteria review gate',
      'VE-AI-08 Value Hypothesis Proposals with accept/edit/reject review'
    ]
  },
  9: {
    unlockedInPhase: 'Phase 6 (Active)',
    summary: 'Establish verified current-state operational baselines, target KPIs, and transparent financial assumptions (WS-06).',
    capabilities: [
      'WS-06 Baseline & KPI Discovery structured input tables',
      'Assumption governance distinguishing evidence vs user assumptions vs benchmarks',
      'Confidence-tiered conservative/base/upside assumption bounds'
    ]
  },
  10: {
    unlockedInPhase: 'Phase 6 (Active)',
    summary: 'Quantify benefit streams deterministically in TypeScript across FM-001 through FM-015 and BT-01 through BT-11.',
    capabilities: [
      'Deterministic benefit ramp, realization curve & adoption modeling',
      'Full formula & input audit trail per value driver',
      'VE-AI-09 Quantitative & Financial Framing Assistant (non-authoritative)'
    ]
  },
  11: {
    unlockedInPhase: 'Phase 6 (Active)',
    summary: 'Model initial implementation, recurring TCO, multi-year cash flows, ROI, NPV, IRR, payback period, and sensitivity scenarios.',
    capabilities: [
      'Multi-year cash-flow schedule, discount rate & scenario sensitivity matrix',
      'Immutable ve_financial_calculation_runs audit snapshots',
      'Financial Model visual summary & KPI breakdown'
    ]
  },
  12: {
    unlockedInPhase: 'Phase 6 (Active)',
    summary: 'Compile the 13-section executive Business Case (BC-01 through BC-13) grounded in the authoritative financial run.',
    capabilities: [
      'ENT-005 quota-governed Business Case generation & immutable versioning',
      'VE-AI-10 Executive Business Case Synthesizer',
      'Approval workflow & stale-upstream impact detection'
    ]
  },
  13: {
    unlockedInPhase: 'Phase 6 (Active)',
    summary: 'Generate stakeholder-tailored executive narratives and printable/exportable decision briefs.',
    capabilities: [
      'CFO / COO / Sponsor / Technical stakeholder communication views',
      'VE-AI-11 Executive Value Communication Builder',
      'Print-ready Executive Decision Page & evidence appendix'
    ]
  },
  14: {
    unlockedInPhase: 'Phase 6 (Active)',
    summary: 'Establish post-sale Value Realization milestones, KPI measurement cadence, and target-vs-actual tracking.',
    capabilities: [
      '5-phase Value Realization Plan (Baseline → Deploy → Adopt → Realize → Optimize)',
      'Periodic KPI measurement tracking & variance analysis',
      'VE-AI-12 Value Realization Insights'
    ]
  }
};
