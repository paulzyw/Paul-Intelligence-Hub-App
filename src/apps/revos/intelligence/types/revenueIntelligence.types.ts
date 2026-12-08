/**
 * RevOS Revenue Intelligence Layer — Canonical TypeScript Contracts
 * Aligned with:
 *   - Phase 4: Analytical Model & Intelligence Taxonomy v1.0
 *   - Phase 6: Revenue Intelligence Technical Design Specification v1.0
 *   - Phase 7: Implementation Master Prompt v2.1
 *   - Phase 8: Reasoning Strategy Specification v2.0 (RI_RS_2.0)
 *   - Phase 9: Prompt Architecture & Prompt Specification v2.0 (RI_PA_2.0)
 */

export type RIDomainId =
  | 'strategic'
  | 'qualification'
  | 'pipeline'
  | 'outcomes'
  | 'cross_engine';

export type RIInsightDomain = 'summary' | RIDomainId;

export type RIAnalysisScope = 'full' | 'selected_domain';

export type RIScopeType =
  | 'personal'
  | 'reporting_subtree'
  | 'unit_subtree'
  | 'organization';

export type RIExecutionStatus =
  | 'completed'
  | 'partially_completed'
  | 'insufficient_data'
  | 'failed';

export type RIMaturityLevel = 'Initial' | 'Developing' | 'Established' | 'Mature';

export type RIAnalyticalReadinessStatus =
  | 'ready'
  | 'ready_with_limitations'
  | 'limited'
  | 'insufficient_data'
  | 'not_applicable';

export type RIConfidenceLevel = 'High' | 'Moderate' | 'Low' | 'Insufficient Data';

export type RISupportLevel = 'strong' | 'mixed' | 'limited';

export type RITimePeriod =
  | 'Last 30 Days'
  | 'Last 90 Days'
  | 'Last 180 Days'
  | 'All Time'
  | 'Custom';

export type RITargetDomain =
  | 'GTMOS'
  | 'Lead Qualification'
  | 'Pipeline Assessment'
  | 'Process / Leadership'
  | 'Cross-Engine';

export type RIRecommendationDecisionStatus =
  | 'Proposed'
  | 'Accepted'
  | 'Modified'
  | 'Rejected';

export type RIActionStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Blocked'
  | 'Completed'
  | 'Cancelled';

export type RIPriority = 'Critical' | 'High' | 'Medium' | 'Low';

export type RIFeedbackType = 'Useful' | 'Not Useful' | 'Challenge Finding';

export type RIOutcomeClassification =
  | 'Positive'
  | 'Neutral'
  | 'Negative'
  | 'Mixed'
  | 'Inconclusive';

export interface RIAnalysisFilters {
  industry?: string;
  segment?: string;
  revenue_motion?: string;
  gtm_strategy_id?: string;
}

export interface RIIsolatedPipelineCardEdit {
  company_name?: string;
  opportunity_name?: string;
  estimated_value?: number;
  pipeline_stage?: string;
  opportunity_stage?: string;
}

export interface RIClientCanvasContext {
  deleted_lead_ids?: string[];
  deleted_opp_ids?: string[];
  scoped_mql_handover_lead_ids?: string[];
  scoped_sql_promoted_lead_ids?: string[];
  scoped_sql_opp_promoted_lead_ids?: string[];
  isolated_pipeline_card_edits?: Record<string, RIIsolatedPipelineCardEdit>;
  mql_lead_extra_industries?: Record<string, string>;
}

export interface RIAnalysisConfigInput {
  analysis_title?: string;
  analysis_scope: RIAnalysisScope;
  scope_type?: RIScopeType;
  selected_domains: RIDomainId[];
  time_period: RITimePeriod;
  date_from?: string | null;
  date_to?: string | null;
  filters: RIAnalysisFilters;
  follow_up_question?: string;
}

export interface RIMaturityDimensionScore {
  dimension_id:
    | 'gtmos_maturity'
    | 'lead_qualification_maturity'
    | 'pipeline_maturity'
    | 'outcome_maturity'
    | 'cross_engine_traceability'
    | 'historical_maturity'
    | 'evidence_quality';
  label: string;
  weight: number;
  score: number; // 0..100
  level: RIMaturityLevel;
  summary: string;
  criteria_met: string[];
  gaps: string[];
}

export interface RIDomainReadinessInfo {
  domain: RIDomainId;
  label: string;
  selected: boolean;
  readiness_status: RIAnalyticalReadinessStatus;
  maturity_level: RIMaturityLevel;
  maturity_score: number;
  usable_record_count: number;
  reason: string;
  limitations: string[];
}

export interface RISampleRepresentativeness {
  gtmos_strategy_count: number;
  mql_lead_count: number;
  sql_assessment_count: number;
  oq_session_count: number;
  pipeline_opportunity_count: number;
  derived_pipeline_count: number;
  direct_created_pipeline_count: number;
  closed_won_count: number;
  closed_lost_count: number;
  total_evidence_count: number;
  verified_evidence_count: number;
  sufficiency_summary: string;
  representativeness_warnings: string[];
}

export interface RIDataMaturityEvaluation {
  snapshot_id: string;
  evaluated_at: string;
  overall_maturity_score: number; // 0..100
  overall_maturity_level: RIMaturityLevel;
  dimensions: RIMaturityDimensionScore[];
  domain_readiness: Record<RIDomainId, RIDomainReadinessInfo>;
  sample_representativeness: RISampleRepresentativeness;
  readiness_notes: string[];
  recommended_execution_status: RIExecutionStatus;
}

export interface RICurrencyTotal {
  currency: string;
  open_value: number;
  open_count: number;
  closed_won_value: number;
  closed_won_count: number;
  closed_lost_value: number;
  closed_lost_count: number;
  weighted_win_rate_pct: number | null;
}

export interface RIDeterministicKPIs {
  scope_summary: {
    time_period: string;
    applied_filters: RIAnalysisFilters;
    has_mixed_currencies: boolean;
    currencies_present: string[];
  };
  strategic: {
    strategy_count: number;
    completed_strategies: number;
    avg_readiness_score: number | null;
    pillar_coverage_pct: number | null;
    pillar_scores: Array<{
      pillar_id: string;
      pillar_name: string;
      avg_completion_pct: number;
      populated_count: number;
    }>;
    strategies: Array<{
      id: string;
      title: string;
      market_segment: string;
      strategic_objective: string;
      current_step: number;
      readiness_score: number | null;
      revenue_motion?: string;
      action_count: number;
      completed_action_count: number;
      target_url: string;
    }>;
  };
  qualification: {
    total_leads: number;
    active_leads: number;
    mql_qualified_count: number;
    mql_handover_count: number;
    mql_nurture_count: number;
    mql_disqualified_count: number;
    sql_stage_count?: number;
    sql_assessed_count: number;
    sql_qualified_count: number;
    oq_assessed_count: number;
    oq_qualified_count: number;
    oq_promoted_count: number;
    opportunity_column_count?: number;
    lead_to_mql_rate_pct?: number | null;
    mql_to_sql_rate_pct: number | null;
    sql_to_opp_rate_pct?: number | null;
    sql_to_oq_rate_pct: number | null;
    oq_to_pipeline_rate_pct: number | null;
    avg_mql_score: number | null;
    avg_sql_score: number | null;
    avg_oq_score: number | null;
    by_industry: Array<{ label: string; leads: number; qualified: number; promoted: number }>;
    by_revenue_motion: Array<{ label: string; opps: number; qualified: number; promoted: number }>;
  };
  pipeline: {
    total_opportunities: number;
    active_opportunities: number;
    assessed_active_opportunities: number;
    derived_count: number;
    direct_created_count: number;
    active_derived_count?: number;
    active_direct_count?: number;
    avg_base_winability: number | null;
    avg_confidence_adjusted_winability: number | null;
    avg_risk_adjusted_winability: number | null;
    critical_or_at_risk_count: number;
    open_risk_count: number;
    critical_risk_count: number;
    total_actions_count: number;
    completed_actions_count: number;
    overdue_actions_count: number;
    currency_totals: RICurrencyTotal[];
    padf_dimension_averages: Array<{
      dimension_id: string;
      dimension_name: string;
      avg_score: number | null;
      evaluated_count: number;
    }>;
    stage_breakdown: Array<{
      stage: string;
      count: number;
      by_currency: Array<{ currency: string; value: number }>;
    }>;
  };
  outcomes: {
    closed_total_count: number;
    closed_won_count: number;
    closed_lost_count: number;
    count_win_rate_pct: number | null;
    currency_outcomes: RICurrencyTotal[];
    avg_sales_cycle_days_won: number | null;
    avg_sales_cycle_days_lost: number | null;
    median_sales_cycle_days_closed: number | null;
    won_avg_winability: number | null;
    lost_avg_winability: number | null;
    won_vs_lost_origin: {
      derived_won: number;
      derived_lost: number;
      direct_created_won: number;
      direct_created_lost: number;
    };
    recent_closed_deals: Array<{
      pipeline_id: string;
      opportunity_name: string;
      customer_name: string;
      outcome: 'Closed Won' | 'Closed Lost';
      origin: 'Derived' | 'Direct-Created';
      deal_value: number;
      currency: string;
      industry: string;
      revenue_motion: string;
      last_winability: number | null;
      cycle_days: number | null;
      closure_reason?: string;
      closed_at?: string;
      target_url: string;
    }>;
  };
  cross_engine: {
    linked_full_chain_count: number;
    derived_pipeline_count: number;
    direct_created_pipeline_count: number;
    traceability_coverage_pct: number | null;
    action_feedback_loop: {
      total_ri_actions: number;
      completed_ri_actions: number;
      outcomes_recorded: number;
    };
  };
  available_filter_options: {
    industries: string[];
    segments: string[];
    revenue_motions: string[];
    gtm_strategies: Array<{ id: string; title: string }>;
  };
}

export interface RIEvidenceRegistryItem {
  evidence_id: string;
  source_engine: 'gtmos' | 'mql' | 'sql' | 'oq' | 'pipeline' | 'outcomes' | 'revenue_intelligence';
  record_id: string;
  record_label: string;
  summary: string;
  verification_status?: string;
  target_url: string;
}

export interface RIHypothesisItem {
  hypothesis: string;
  supporting_signals: string[];
  counter_signals: string[];
  confidence: RIConfidenceLevel;
}

export interface RIInsightRecord {
  insight_uid: string;
  insight_code: string;
  domain: RIInsightDomain;
  insight_category: string;
  title: string;
  summary: string;
  why_this_matters: string;
  business_impact: string;
  supporting_findings: string[];
  possible_explanations: RIHypothesisItem[];
  counter_evidence: string[];
  data_limitations: string[];
  evidence_ids: string[];
  affected_records: Array<{
    record_id: string;
    record_label: string;
    engine: string;
    target_url: string;
  }>;
  confidence: RIConfidenceLevel;
  support_level: RISupportLevel;
  maturity_context: string;
  user_feedback?: RIUserFeedbackRecord | null;
}

export interface RIRecommendationRecord {
  recommendation_uid: string;
  recommendation_code: string;
  insight_uid?: string | null;
  title: string;
  recommendation_text: string;
  original_recommendation_text: string;
  modified_text?: string | null;
  target_domain: RITargetDomain;
  priority: RIPriority;
  rationale: string;
  expected_impact: string;
  evidence_ids: string[];
  decision_status: RIRecommendationDecisionStatus;
  decision_notes?: string | null;
  decided_at?: string | null;
  created_at?: string;
}

export interface RIActionStatusHistoryEntry {
  status: RIActionStatus;
  changed_at: string;
  note?: string;
}

export interface RIActionOutcomeRecord {
  outcome_uid: string;
  action_uid: string;
  outcome_classification: RIOutcomeClassification;
  observed_result: string;
  observed_metrics: Record<string, string | number>;
  notes?: string;
  recorded_at: string;
}

export interface RIActionRecord {
  action_uid: string;
  analysis_id?: string | null;
  recommendation_uid?: string | null;
  title: string;
  description: string;
  target_domain: RITargetDomain;
  owner: string;
  due_date?: string | null;
  priority: RIPriority;
  status: RIActionStatus;
  status_history: RIActionStatusHistoryEntry[];
  completion_notes?: string | null;
  outcomes?: RIActionOutcomeRecord[];
  created_at: string;
  updated_at: string;
}

export interface RIUserFeedbackRecord {
  feedback_uid: string;
  insight_uid: string;
  analysis_id: string;
  feedback_type: RIFeedbackType;
  comment?: string;
  context_note?: string;
  created_at: string;
  updated_at: string;
}

export interface RIExecutiveSummary {
  headline: string;
  summary: string;
  strongest_signal: string;
  primary_bottleneck: string;
  highest_leverage_focus: string;
  maturity_caveat: string;
}

export interface RIMaturityInterpretation {
  overall_assessment: string;
  what_data_supports_now: string[];
  what_data_cannot_support_yet: string[];
  highest_value_data_improvements: string[];
}

export interface RIValidationReport {
  validation_status: 'passed' | 'passed_with_warnings' | 'failed';
  stripped_invalid_evidence_ids: string[];
  warnings: string[];
  checked_at: string;
}

export interface RIAnalysisRun {
  id?: string | null;
  analysis_id: string;
  analysis_title: string;
  analysis_scope: RIAnalysisScope;
  scope_type?: RIScopeType;
  scope_unit_id?: string | null;
  scope_membership_id?: string | null;
  org_id?: string | null;
  owner_membership_id?: string | null;
  organizational_unit_id?: string | null;
  created_by?: string | null;
  can_edit?: boolean;
  can_delete?: boolean;
  selected_domains: RIDomainId[];
  time_period: RITimePeriod | string;
  date_from?: string | null;
  date_to?: string | null;
  filters: RIAnalysisFilters;
  execution_status: RIExecutionStatus;
  maturity: RIDataMaturityEvaluation;
  executive_summary: RIExecutiveSummary;
  maturity_interpretation: RIMaturityInterpretation;
  domain_summaries: Partial<Record<RIDomainId, string>>;
  kpi_snapshot: RIDeterministicKPIs;
  insights: RIInsightRecord[];
  recommendations: RIRecommendationRecord[];
  evidence_registry: RIEvidenceRegistryItem[];
  methodology_notes: string[];
  data_limitations: string[];
  follow_up_questions: string[];
  validation_report: RIValidationReport;
  prompt_architecture_version: string;
  reasoning_strategy_version: string;
  master_prompt_version: string;
  schema_version: string;
  model_identifier: string;
  is_saved: boolean;
  generated_at: string;
  saved_at?: string | null;
}

export interface RIAnalysisRunListItem {
  id?: string | null;
  analysis_id: string;
  analysis_title: string;
  analysis_scope: RIAnalysisScope;
  scope_type?: RIScopeType;
  scope_unit_id?: string | null;
  scope_membership_id?: string | null;
  org_id?: string | null;
  owner_membership_id?: string | null;
  organizational_unit_id?: string | null;
  created_by?: string | null;
  can_edit?: boolean;
  can_delete?: boolean;
  selected_domains: RIDomainId[];
  time_period: string;
  filters: RIAnalysisFilters;
  execution_status: RIExecutionStatus;
  overall_maturity_score: number;
  overall_maturity_level: RIMaturityLevel;
  insight_count: number;
  recommendation_count: number;
  prompt_architecture_version: string;
  reasoning_strategy_version: string;
  master_prompt_version: string;
  model_identifier: string;
  generated_at: string;
  saved_at: string;
}

export type RIVersionCompatibilityStatus =
  | 'Compatible'
  | 'Partially Compatible'
  | 'Incompatible';
