// ============================================================================
// RevOS Pipeline Assessment — Competitive Intelligence & Battlecard (PIPE-007)
// Shared Types, Enums & Canonical Constants
// ============================================================================

export const CI_FEATURE_ID = 'PIPE-007' as const;
export const CI_FEATURE_KEY = 'pipe.competitive_intelligence' as const;

export const COMPETITOR_TYPES = [
  'Direct Competitor',
  'Indirect / Substitute Solution',
  'Incumbent Vendor',
  'Status Quo / No Decision',
  'Internal / Build-in-House Alternative',
  'Emerging / Disruptive Entrant'
] as const;
export type CompetitorType = (typeof COMPETITOR_TYPES)[number];

export const THREAT_TIERS = ['Primary', 'Secondary', 'Emerging', 'Monitor'] as const;
export type ThreatTier = (typeof THREAT_TIERS)[number];

export const THREAT_PRIORITY_LEVELS = ['Low', 'Moderate', 'High', 'Critical'] as const;
export type ThreatPriorityLevel = (typeof THREAT_PRIORITY_LEVELS)[number];

export const EVIDENCE_TIERS = ['E1', 'E2', 'E3', 'E4', 'E5'] as const;
export type EvidenceTier = (typeof EVIDENCE_TIERS)[number];

export const VALIDATION_STATUSES = ['Verified', 'Unverified', 'Contradicted'] as const;
export type ValidationStatus = (typeof VALIDATION_STATUSES)[number];

export const PROVENANCE_TYPES = ['User Input', 'AI Extracted', 'System Imported'] as const;
export type ProvenanceType = (typeof PROVENANCE_TYPES)[number];

export const SCORE_STATES = ['Scored', 'Unknown', 'N/A'] as const;
export type ScoreState = (typeof SCORE_STATES)[number];

export const CUSTOMER_PRIORITY_LEVELS = ['Critical', 'High', 'Medium', 'Low'] as const;
export type CustomerPriorityLevel = (typeof CUSTOMER_PRIORITY_LEVELS)[number];

export const REVIEW_STATUSES = [
  'AI Generated',
  'User Reviewed',
  'User Approved',
  'Requires Review'
] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const STALENESS_STATUSES = ['Current', 'Requires Update'] as const;
export type StalenessStatus = (typeof STALENESS_STATUSES)[number];

export const AI_GENERATION_STATUSES = [
  'Not Generated',
  'Generating',
  'Generated',
  'Partial',
  'Failed'
] as const;
export type AiGenerationStatus = (typeof AI_GENERATION_STATUSES)[number];

export const OVERALL_WORKSPACE_STATUSES = [
  'Not Started',
  'In Progress',
  'Ready',
  'Requires Update',
  'Failed'
] as const;
export type OverallWorkspaceStatus = (typeof OVERALL_WORKSPACE_STATUSES)[number];

export const INTELLIGENCE_COMPLETENESS_LEVELS = [
  'Comprehensive',
  'Substantial',
  'Partial',
  'Limited',
  'Insufficient'
] as const;
export type IntelligenceCompletenessLevel = (typeof INTELLIGENCE_COMPLETENESS_LEVELS)[number];

export const PIPELINE_REASONING_MODES = [
  'standard',
  'business_case_enhanced',
  'competitive_enhanced',
  'bci_and_competitive_enhanced'
] as const;
export type PipelineReasoningMode = (typeof PIPELINE_REASONING_MODES)[number];

export const PA_ACTION_PROVENANCE_TAGS = [
  'PA Evidence',
  'Competitive Intelligence',
  'PA Evidence + Competitive Intelligence',
  'Combined'
] as const;
export type PaActionProvenanceTag = (typeof PA_ACTION_PROVENANCE_TAGS)[number];

export const COMPETITOR_PROFILE_DIMENSION_KEYS = [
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
export type CompetitorProfileDimensionKey = (typeof COMPETITOR_PROFILE_DIMENSION_KEYS)[number];

export const COMPETITOR_PROFILE_DIMENSIONS: Array<{
  key: CompetitorProfileDimensionKey;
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

export const DEFAULT_COMPARISON_DIMENSIONS: Array<{
  dimension_key: string;
  dimension_name: string;
  weight_pct: number;
  customer_priority_level: CustomerPriorityLevel;
  description: string;
}> = [
  {
    dimension_key: 'functional_capabilities',
    dimension_name: 'Functional Capabilities',
    weight_pct: 15,
    customer_priority_level: 'Critical',
    description: 'Core functional breadth and fit against customer workflow requirements.'
  },
  {
    dimension_key: 'technical_capabilities',
    dimension_name: 'Technical Capabilities & Architecture',
    weight_pct: 12,
    customer_priority_level: 'High',
    description: 'Technical robustness, security, reliability, and architectural fit.'
  },
  {
    dimension_key: 'integration_capabilities',
    dimension_name: 'Integration Capabilities',
    weight_pct: 12,
    customer_priority_level: 'High',
    description: 'Interoperability with customer ERP, CRM, data, and identity infrastructure.'
  },
  {
    dimension_key: 'implementation_capabilities',
    dimension_name: 'Implementation Speed & Delivery Risk',
    weight_pct: 12,
    customer_priority_level: 'High',
    description: 'Time to value, deployment effort, and delivery track record.'
  },
  {
    dimension_key: 'business_value',
    dimension_name: 'Quantified Business Value',
    weight_pct: 15,
    customer_priority_level: 'Critical',
    description: 'Measurable financial, productivity, and operational outcomes.'
  },
  {
    dimension_key: 'commercial_competitiveness',
    dimension_name: 'Commercial Competitiveness & TCO',
    weight_pct: 12,
    customer_priority_level: 'High',
    description: 'Pricing competitiveness, total cost of ownership, and commercial flexibility.'
  },
  {
    dimension_key: 'industry_expertise',
    dimension_name: 'Industry & Domain Expertise',
    weight_pct: 10,
    customer_priority_level: 'Medium',
    description: 'Relevant sector track record, domain depth, and peer customer proof.'
  },
  {
    dimension_key: 'service_support',
    dimension_name: 'Service, Support & Strategic Fit',
    weight_pct: 12,
    customer_priority_level: 'Medium',
    description: 'Post-go-live support responsiveness and long-term roadmap alignment.'
  }
];

export interface CiWorkspaceRecord {
  pipeline_id: string;
  org_id: string;
  use_competitive_intelligence: boolean;
  overall_status: OverallWorkspaceStatus;
  source_fingerprint?: string | null;
  last_ai_run_id?: string | null;
  deactivated_at?: string | null;
  metadata?: Record<string, any>;
  updated_at?: string;
}

export interface CiCompetitorRecord {
  id: string;
  pipeline_id: string;
  competitor_name: string;
  competitor_type: CompetitorType;
  threat_tier: ThreatTier;
  likelihood_score?: number | null;
  impact_score?: number | null;
  threat_priority_score?: number | null;
  is_confirmed: boolean;
  review_status: ReviewStatus;
  staleness_status: StalenessStatus;
  ai_generation_status: AiGenerationStatus;
  stale_reasons?: string[];
  dimensions_profile?: Record<string, any>;
  notes?: string | null;
  source_metadata?: Record<string, any>;
  prompt_version?: string | null;
  model_used?: string | null;
  display_order?: number;
  updated_at?: string;
}

export interface CiEvidenceRecord {
  id: string;
  pipeline_id: string;
  competitor_id?: string | null;
  dimension_key?: string | null;
  title: string;
  excerpt: string;
  evidence_tier: EvidenceTier;
  source_type: string;
  source_reference?: string | null;
  evidence_date?: string | null;
  credibility_rating: number;
  validation_status: ValidationStatus;
  customer_confirmed: boolean;
  provenance_type: ProvenanceType;
  metadata?: Record<string, any>;
  updated_at?: string;
}

export interface CiComparisonCriterionRecord {
  id: string;
  pipeline_id: string;
  dimension_key: string;
  dimension_name: string;
  weight_pct: number;
  customer_priority_level: CustomerPriorityLevel;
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
  score_state: ScoreState;
  rationale?: string | null;
  evidence_ids?: string[];
  confidence_score?: number;
  review_status?: ReviewStatus;
  staleness_status?: StalenessStatus;
  stale_reasons?: string[];
  prompt_version?: string | null;
  model_used?: string | null;
  updated_at?: string;
}

export interface CiBattlecardRecord {
  id?: string;
  pipeline_id: string;
  competitor_id: string;
  version_number?: number;
  ai_status: AiGenerationStatus;
  review_status: ReviewStatus;
  staleness_status: StalenessStatus;
  stale_reasons?: string[];
  prompt_version?: string | null;
  model_used?: string | null;
  battlecard_payload: Record<string, any>;
  user_edits?: Record<string, any>;
  evidence_ids?: string[];
  source_fingerprint?: string | null;
  generated_at?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  updated_at?: string;
}

export interface CiWinStrategyRecord {
  id?: string;
  pipeline_id: string;
  version_number?: number;
  ai_status: AiGenerationStatus;
  review_status: ReviewStatus;
  staleness_status: StalenessStatus;
  stale_reasons?: string[];
  prompt_version?: string | null;
  model_used?: string | null;
  win_strategy_payload: Record<string, any>;
  user_edits?: Record<string, any>;
  evidence_ids?: string[];
  source_fingerprint?: string | null;
  generated_at?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  updated_at?: string;
}

export interface DeterministicEntityScorecard {
  entity_id: string;
  entity_name: string;
  is_our_solution: boolean;
  competitor_type?: CompetitorType | null;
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
  confidence_label: 'Very High' | 'High' | 'Moderate' | 'Low' | 'Very Low';
  confidence_penalty_reasons: string[];
  missing_criteria: string[];
  unsubstantiated_scored_criteria: string[];
}

export interface ComparativeDifferenceCell {
  criterion_id: string;
  dimension_key: string;
  dimension_name: string;
  customer_priority_level: CustomerPriorityLevel;
  raw_weight_pct: number;
  normalized_weight_pct: number;
  our_score_state: ScoreState;
  our_score_value: number | null;
  competitor_id: string;
  competitor_name: string;
  competitor_score_state: ScoreState;
  competitor_score_value: number | null;
  comparative_difference: number | null;
  difference_classification:
    | 'Significant Advantage'
    | 'Advantage'
    | 'Competitive Parity'
    | 'Disadvantage'
    | 'Significant Disadvantage'
    | 'Insufficient Information';
}

export interface DeterministicComparisonSummary {
  normalized_criteria: Array<{
    criterion_id: string;
    dimension_key: string;
    dimension_name: string;
    customer_priority_level: CustomerPriorityLevel;
    raw_weight_pct: number;
    normalized_weight_pct: number;
  }>;
  our_solution: DeterministicEntityScorecard;
  competitors: DeterministicEntityScorecard[];
  comparative_matrix: ComparativeDifferenceCell[];
  leading_entity_id: string | null;
  leading_entity_name: string | null;
  our_win_margin_vs_top_competitor: number | null;
  overall_evidence_coverage_pct: number;
  has_incomplete_data: boolean;
}
