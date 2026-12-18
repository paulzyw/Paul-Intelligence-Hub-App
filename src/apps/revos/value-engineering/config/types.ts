export type VEConfigCanonicalKey =
  | 'customer_business_segment'
  | 'revenue_motion'
  | 'solution_category'
  | 'segment_intelligence'
  | 'revenue_motion_intelligence'
  | 'solution_category_intelligence'
  | 'cross_dimensional_intelligence'
  | 've_assessment_rules'
  | 'value_driver_configuration'
  | 've_dimensions_framework'
  | 'financial_calculation_rules'
  | 'business_case_template'
  | 'financial_model_template';

export type VEConfigLayer =
  | 'A_taxonomy'
  | 'B_intelligence'
  | 'C_cross_dimensional'
  | 'D_methodology'
  | 'E_financial'
  | 'F_outputs';

export type VEConfigType =
  | 'taxonomy'
  | 'intelligence'
  | 'cross_dimensional'
  | 'methodology'
  | 'financial'
  | 'output';

export type VEConfigLayout = 'content_wrapped' | 'root';
export type VEConfigMetadataIdPath = 'root.config_id' | 'metadata.config_id' | 'metadata.configuration_id';
export type VEConfigStatus = 'draft' | 'active' | 'baseline_v1' | 'deprecated';

export interface VEManifestBaselineCounts {
  v1_config_count: number;
  business_sectors: number;
  customer_business_segments: number;
  solution_engagement_motions: number;
  customer_growth_motions: number;
  solution_domains: number;
  solution_categories: number;
  ve_dimensions: number;
  value_driver_families: number;
  canonical_value_drivers: number;
  benefit_types: number;
  calculation_methods: number;
  financial_metrics: number;
  business_case_sections: number;
}

export interface VEManifestEntry {
  canonical_key: VEConfigCanonicalKey;
  config_id: string;
  aliases: string[];
  config_name: string;
  layer: VEConfigLayer;
  config_type: VEConfigType;
  file_path: string;
  schema_ref: string;
  layout: VEConfigLayout;
  metadata_id_path: VEConfigMetadataIdPath;
  version: string;
  schema_version: string;
  status: VEConfigStatus;
  sha256: string;
  dependencies: VEConfigCanonicalKey[];
}

export interface VEManifest {
  manifest_id: string;
  manifest_version: string;
  schema_version: string;
  application: string;
  status: string;
  generated_date: string;
  frozen_baseline: VEManifestBaselineCounts;
  schemas_directory: string;
  schemas: string[];
  configurations: VEManifestEntry[];
}

export interface VENormalizedMetadata {
  canonical_key: VEConfigCanonicalKey;
  config_id: string;
  config_name: string;
  config_type: string;
  version: string;
  schema_version: string;
  status: string;
  description: string;
  owner: string;
  source_layout: VEConfigLayout;
  source_id_path: VEConfigMetadataIdPath;
  dependencies: VEConfigCanonicalKey[];
  sha256?: string;
}

export interface VENormalizedConfig<TBody = Record<string, unknown>> {
  metadata: VENormalizedMetadata;
  body: TBody;
}

export interface VEBusinessSegment {
  id: string;
  name: string;
  description: string;
  status: string;
  sort_order?: number;
}

export interface VEBusinessSector {
  id: string;
  code: string;
  name: string;
  description: string;
  status: string;
  sort_order?: number;
  segments: VEBusinessSegment[];
}

export interface VERevenueMotionCategory {
  id: string;
  name: string;
  short_name?: string;
  definition: string;
  typical_characteristics?: string[];
  illustrative_examples?: string[];
  classification_guidance?: Record<string, unknown>;
  subtypes?: Array<Record<string, unknown>>;
}

export interface VESolutionCategory {
  id: string;
  name: string;
  description: string;
}

export interface VESolutionDomain {
  id: string;
  name: string;
  description: string;
  categories: VESolutionCategory[];
}

export interface VESegmentIntelligenceProfile {
  segment_id: string;
  segment_name: string;
  sector_id: string;
  business_overview: unknown;
  business_model?: unknown;
  operating_model?: unknown;
  key_processes?: unknown;
  critical_assets_and_resources?: unknown;
  common_business_challenges?: unknown;
  operational_challenges?: unknown;
  operational_kpis?: unknown;
  financial_indicators?: unknown;
  potential_value_areas?: unknown;
  discovery_themes?: unknown;
  segment_terminology?: unknown;
  intelligence_limitations?: unknown;
}

export interface VERevenueMotionProfile {
  profile_id: string;
  motion_id: string;
  motion_name: string;
  definition: string;
  [key: string]: unknown;
}

export interface VESolutionCategoryIntelligenceProfile {
  category_id: string;
  category_name: string;
  definition: string;
  typical_capability_areas?: unknown;
  problem_solving_mechanisms?: unknown;
  potential_operational_improvements?: unknown;
  potential_business_outcomes?: unknown;
  potential_value_dimensions?: unknown;
  typical_kpis_and_evidence?: unknown;
  discovery_themes?: unknown;
  financial_considerations?: unknown;
  implementation_risks?: unknown;
  ai_reasoning_guidance?: unknown;
  do_not_assume?: unknown;
  domain_id?: string;
  domain_name?: string;
}

export interface VEDimensionDefinition {
  dimension_id: string;
  dimension_name: string;
  definition: string;
  subdimensions: Array<{
    subdimension_id: string;
    subdimension_name: string;
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
}

export interface VECanonicalValueDriver {
  value_driver_id: string;
  value_driver_name: string;
  definition: string;
  value_creation_mechanism: string;
  primary_ve_dimensions: string[];
  typical_kpis: Array<{ kpi_name: string; unit?: string; direction?: string }>;
  potential_financial_benefit_types: string[];
  financial_conditions?: unknown;
  common_value_mechanisms?: unknown;
  typical_overlap_drivers?: string[];
  double_counting_review_required?: boolean;
  family_id?: string;
  family_name?: string;
}

export interface VEValueDriverFamily {
  family_id: string;
  family_code: string;
  family_name: string;
  description?: string;
  value_drivers: VECanonicalValueDriver[];
}

export interface VEBenefitTypeDefinition {
  benefit_type_id: string;
  benefit_type_name: string;
  description?: string;
  financial_effect?: string;
  [key: string]: unknown;
}

export interface VECalculationMethodDefinition {
  method_id: string;
  method_name: string;
  category?: string;
  formula_description?: string;
  [key: string]: unknown;
}

export interface VEFinancialMetricDefinition {
  metric_id: string;
  metric_name: string;
  unit?: string;
  [key: string]: unknown;
}

export interface VEBusinessCaseSectionTemplate {
  section_id: string;
  section_name: string;
  section_number?: number;
  purpose?: string;
  [key: string]: unknown;
}

export type NotYetDeterminedToken = 'not_yet_determined' | 'not_yet_classified';

export interface VEProjectClassificationInput {
  customer_business_segment_id?: string | null;
  secondary_segment_ids?: string[];
  solution_engagement_motion_id?: string | null;
  customer_growth_motion_id?: string | null;
  solution_category_id?: string | null;
  secondary_solution_category_ids?: string[];
}

export interface VEResolvedClassification {
  customer_business_segment: {
    status: 'determined' | NotYetDeterminedToken;
    sector?: Omit<VEBusinessSector, 'segments'>;
    segment?: VEBusinessSegment;
    secondary_segments: Array<{ sector_id: string; sector_name: string; segment: VEBusinessSegment }>;
  };
  revenue_motion: {
    solution_engagement_motion_status: 'determined' | NotYetDeterminedToken;
    solution_engagement_motion?: VERevenueMotionCategory;
    customer_growth_motion_status: 'determined' | NotYetDeterminedToken;
    customer_growth_motion?: VERevenueMotionCategory;
  };
  solution_category: {
    status: 'determined' | NotYetDeterminedToken;
    domain?: Omit<VESolutionDomain, 'categories'>;
    category?: VESolutionCategory;
    secondary_categories: Array<{ domain_id: string; domain_name: string; category: VESolutionCategory }>;
  };
  missing_classifications: string[];
  ready_for_discovery: boolean;
}

export interface VEConfigurationRequest {
  ve_project_id?: string;
  stage?:
    | 'initial_context'
    | 'solution_definition'
    | 'discovery'
    | 'assessment'
    | 'value_drivers'
    | 'financial'
    | 'business_case'
    | 'realization';
  classification: VEProjectClassificationInput;
  selected_dimension_ids?: string[];
  selected_value_driver_ids?: string[];
  include_output_templates?: boolean;
}

export interface VEConfigurationPackage {
  runtime_package_id: string;
  ve_project_id: string | null;
  manifest_version: string;
  configuration_versions: Partial<Record<VEConfigCanonicalKey, string>>;
  configuration_hashes: Partial<Record<VEConfigCanonicalKey, string>>;
  resolved_classification: VEResolvedClassification;
  contextual_intelligence: {
    segment_profile: VESegmentIntelligenceProfile | null;
    secondary_segment_profiles: VESegmentIntelligenceProfile[];
    solution_engagement_motion_profile: VERevenueMotionProfile | null;
    customer_growth_motion_profile: VERevenueMotionProfile | null;
    solution_category_profile: VESolutionCategoryIntelligenceProfile | null;
    secondary_solution_category_profiles: VESolutionCategoryIntelligenceProfile[];
    cross_dimensional_guidance: Record<string, unknown> | null;
  };
  methodology_slices: {
    dimensions: VEDimensionDefinition[];
    value_drivers: VECanonicalValueDriver[];
    assessment_rules_summary: Record<string, unknown> | null;
  };
  financial_rules_summary: {
    conventions: Record<string, unknown>;
    benefit_types: VEBenefitTypeDefinition[];
    metric_definitions: VEFinancialMetricDefinition[];
  } | null;
  output_templates: {
    business_case_sections?: VEBusinessCaseSectionTemplate[];
    financial_model_template?: Record<string, unknown>;
  } | null;
  created_at: string;
}

export interface VEAIContextPackage {
  task_key: string;
  configuration_versions: Partial<Record<VEConfigCanonicalKey, string>>;
  classification: VEResolvedClassification;
  evidence_boundary: {
    general_intelligence_is_not_customer_evidence: true;
    ai_cannot_auto_confirm_classifications: true;
    ai_cannot_perform_authoritative_financial_math: true;
  };
  relevant_intelligence: {
    segment_profile: VESegmentIntelligenceProfile | null;
    revenue_motion_sem_profile: VERevenueMotionProfile | null;
    revenue_motion_cgm_profile: VERevenueMotionProfile | null;
    solution_category_profile: VESolutionCategoryIntelligenceProfile | null;
    cross_dimensional_rules: Record<string, unknown> | null;
  };
  methodology_context: {
    dimensions: VEDimensionDefinition[];
    value_drivers: VECanonicalValueDriver[];
  };
  task_payload: Record<string, unknown>;
}

export interface VEValidationIssue {
  level: 1 | 2 | 3;
  severity: 'error' | 'warning';
  code: string;
  config_key?: string;
  message: string;
  path?: string;
}

export interface VEValidationReport {
  valid: boolean;
  checked_at: string;
  configs_checked: number;
  error_count: number;
  warning_count: number;
  issues: VEValidationIssue[];
}

export type VEConfigRegistryMap = Record<VEConfigCanonicalKey, Record<string, unknown>>;
