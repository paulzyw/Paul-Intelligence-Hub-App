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

export const EVIDENCE_SUBJECT_TYPES = [
  'competitor',
  'our_company',
  'our_solution',
  'comparison',
  'swot',
  'general'
] as const;
export type EvidenceSubjectType = (typeof EVIDENCE_SUBJECT_TYPES)[number];

export const COMPARISON_LEVELS = ['company', 'solution'] as const;
export type ComparisonLevel = (typeof COMPARISON_LEVELS)[number];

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

export const PROFILE_REVIEW_STATUSES = [
  'Not Started',
  'Initial Information Entered',
  'AI Generated',
  'User Reviewed',
  'User Approved',
  'Requires Review'
] as const;
export type ProfileReviewStatus = (typeof PROFILE_REVIEW_STATUSES)[number];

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

export const SWOT_ASSESSMENT_LEVELS = [
  'Company-Level',
  'Solution-Level',
  'Combined Company and Solution',
  'Opportunity/Market-Level'
] as const;
export type SwotAssessmentLevel = (typeof SWOT_ASSESSMENT_LEVELS)[number];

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

export const OUR_COMPANY_PROFILE_DIMENSION_KEYS = [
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
export type OurCompanyProfileDimensionKey = (typeof OUR_COMPANY_PROFILE_DIMENSION_KEYS)[number];

export const OUR_COMPANY_PROFILE_DIMENSIONS: Array<{
  key: OurCompanyProfileDimensionKey;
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

export const OUR_SOLUTION_PROFILE_DIMENSION_KEYS = [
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
export type OurSolutionProfileDimensionKey = (typeof OUR_SOLUTION_PROFILE_DIMENSION_KEYS)[number];

export const OUR_SOLUTION_PROFILE_DIMENSIONS: Array<{
  key: OurSolutionProfileDimensionKey;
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

export interface DefaultComparisonCriterionSeed {
  dimension_key: string;
  dimension_name: string;
  comparison_level: ComparisonLevel;
  weight_pct: number;
  customer_priority_level: CustomerPriorityLevel;
  description: string;
}

export const DEFAULT_COMPANY_COMPARISON_DIMENSIONS: DefaultComparisonCriterionSeed[] = [
  {
    dimension_key: 'market_credibility_scale',
    dimension_name: 'Market Credibility & Scale',
    comparison_level: 'company',
    weight_pct: 25,
    customer_priority_level: 'High',
    description: 'Corporate stability, market leadership, financial durability, and enterprise reputation.'
  },
  {
    dimension_key: 'industry_expertise',
    dimension_name: 'Industry Track Record & Proof',
    comparison_level: 'company',
    weight_pct: 25,
    customer_priority_level: 'High',
    description: 'Relevant sector track record, domain depth, and verifiable peer customer references.'
  },
  {
    dimension_key: 'implementation_capabilities',
    dimension_name: 'Implementation & Delivery Capability',
    comparison_level: 'company',
    weight_pct: 25,
    customer_priority_level: 'High',
    description: 'Services delivery capacity, time-to-value methodology, and execution risk track record.'
  },
  {
    dimension_key: 'service_support',
    dimension_name: 'Support & Strategic Fit',
    comparison_level: 'company',
    weight_pct: 25,
    customer_priority_level: 'Medium',
    description: 'Post-go-live support responsiveness, executive partnership, and long-term roadmap fit.'
  }
];

export const DEFAULT_SOLUTION_COMPARISON_DIMENSIONS: DefaultComparisonCriterionSeed[] = [
  {
    dimension_key: 'functional_capabilities',
    dimension_name: 'Functional Capabilities',
    comparison_level: 'solution',
    weight_pct: 25,
    customer_priority_level: 'Critical',
    description: 'Core functional breadth and fit against customer workflow requirements.'
  },
  {
    dimension_key: 'technical_capabilities',
    dimension_name: 'Technical Capabilities & Architecture',
    comparison_level: 'solution',
    weight_pct: 20,
    customer_priority_level: 'High',
    description: 'Technical robustness, security, reliability, and architectural fit.'
  },
  {
    dimension_key: 'integration_capabilities',
    dimension_name: 'Integration Capabilities',
    comparison_level: 'solution',
    weight_pct: 20,
    customer_priority_level: 'High',
    description: 'Interoperability with customer ERP, CRM, data, and identity infrastructure.'
  },
  {
    dimension_key: 'business_value',
    dimension_name: 'Quantified Business Value',
    comparison_level: 'solution',
    weight_pct: 20,
    customer_priority_level: 'Critical',
    description: 'Measurable financial, productivity, and operational outcomes.'
  },
  {
    dimension_key: 'commercial_competitiveness',
    dimension_name: 'Commercial Competitiveness & TCO',
    comparison_level: 'solution',
    weight_pct: 15,
    customer_priority_level: 'High',
    description: 'Pricing competitiveness, total cost of ownership, and commercial flexibility.'
  }
];

export const DEFAULT_COMPARISON_DIMENSIONS: DefaultComparisonCriterionSeed[] = [
  ...DEFAULT_COMPANY_COMPARISON_DIMENSIONS,
  ...DEFAULT_SOLUTION_COMPARISON_DIMENSIONS
];

export interface CiAmbiguousDiscoveryFlag {
  candidate_name: string;
  matched_target: 'our_company' | 'our_solution';
  matched_value: string;
  match_reason: string;
  suggested_competitor_type?: CompetitorType;
  rationale?: string;
  status: 'pending' | 'confirmed_competitor' | 'excluded_own_entity';
  resolved_at?: string | null;
}

export interface CiWorkspaceRecord {
  pipeline_id: string;
  org_id: string;
  use_competitive_intelligence: boolean;
  overall_status: OverallWorkspaceStatus;
  source_fingerprint?: string | null;
  last_ai_run_id?: string | null;
  deactivated_at?: string | null;
  ambiguous_discovery_flags?: CiAmbiguousDiscoveryFlag[];
  metadata?: Record<string, any>;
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
  profile_dimensions?: Record<string, any>;
  key_capabilities?: string[];
  potential_company_strengths?: string[];
  potential_company_limitations?: string[];
  opportunity_relevance?: string[];
  validation_requirements?: string[];
  overall_completeness?: IntelligenceCompletenessLevel;
  overall_confidence?: number | null;
  generation_status: AiGenerationStatus;
  review_status: ProfileReviewStatus;
  pending_ai_draft?: Record<string, any> | null;
  draft_generated_at?: string | null;
  evidence_ids?: string[];
  user_edits?: Record<string, any>;
  prompt_version?: string | null;
  model_used?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  updated_at?: string;
}

export interface CiOurSolutionProfileRecord {
  id?: string;
  pipeline_id: string;
  org_id?: string;
  solution_name?: string | null;
  solution_category?: string | null;
  solution_description?: string | null;
  target_industry_segment?: string | null;
  target_industry_id?: string | null;
  known_aliases?: string[];
  profile_dimensions?: Record<string, any>;
  customer_requirement_coverage?: string[];
  business_value_proposition?: string[];
  potential_differentiators?: string[];
  known_limitations?: string[];
  integration_dependencies?: string[];
  validation_requirements?: string[];
  overall_completeness?: IntelligenceCompletenessLevel;
  overall_confidence?: number | null;
  generation_status: AiGenerationStatus;
  review_status: ProfileReviewStatus;
  pending_ai_draft?: Record<string, any> | null;
  draft_generated_at?: string | null;
  evidence_ids?: string[];
  user_edits?: Record<string, any>;
  prompt_version?: string | null;
  model_used?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  updated_at?: string;
}

export interface CiCompetitiveSwotFindingItem {
  id?: string;
  title: string;
  description: string;
  assessment_level: SwotAssessmentLevel;
  related_competitor?: string | null;
  supporting_evidence_ids?: string[];
  confidence_level?: number | null;
  validation_status?: ValidationStatus;
  impact_priority?: 'Critical' | 'High' | 'Medium' | 'Low';
  action_implication?: string | null;
}

export interface CiCompetitiveSwotRecord {
  id?: string;
  pipeline_id: string;
  org_id?: string;
  version_number?: number;
  analysis_completeness?: IntelligenceCompletenessLevel;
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
  user_edits?: Record<string, any>;
  ai_status: AiGenerationStatus;
  review_status: ReviewStatus;
  staleness_status: StalenessStatus;
  stale_reasons?: string[];
  pending_ai_draft?: Record<string, any> | null;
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
  subject_type?: EvidenceSubjectType;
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
  comparison_level?: ComparisonLevel;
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
  comparison_level?: ComparisonLevel;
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

export interface DeterministicLevelScorecard {
  comparison_level: ComparisonLevel;
  normalized_criteria: Array<{
    criterion_id: string;
    comparison_level: ComparisonLevel;
    dimension_key: string;
    dimension_name: string;
    customer_priority_level: CustomerPriorityLevel;
    raw_weight_pct: number;
    normalized_weight_pct: number;
  }>;
  our_entity: DeterministicEntityScorecard;
  competitors: DeterministicEntityScorecard[];
  comparative_matrix: ComparativeDifferenceCell[];
  leading_entity_id: string | null;
  leading_entity_name: string | null;
  our_win_margin_vs_top_competitor: number | null;
  overall_evidence_coverage_pct: number;
  has_incomplete_data: boolean;
}

export interface DeterministicComparisonSummary {
  normalized_criteria: Array<{
    criterion_id: string;
    comparison_level?: ComparisonLevel;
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
  company_scorecard?: DeterministicLevelScorecard;
  solution_scorecard?: DeterministicLevelScorecard;
}
