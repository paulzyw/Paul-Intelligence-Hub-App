import { supabase } from '../../../lib/supabase';
import { UserRole } from '../../../types';
import type {
  OrganizationLifecycleStatus,
  OrganizationMembershipRecord,
  OrganizationSubscriptionRecord
} from '../types/uoam';

export type RevosAccountStatus = 'active' | 'suspended' | 'expired' | 'terminated';

export interface RevosOrganizationInfo {
  id: string;
  name: string;
  org_type: 'Personal' | 'Enterprise';
  status: OrganizationLifecycleStatus;
  retention_days?: number;
}

export interface AvailableOrganizationContext {
  id: string;
  name: string;
  org_type: 'Personal' | 'Enterprise';
  status: OrganizationLifecycleStatus;
  retention_days: number;
  membership_id: string;
  membership_role: 'owner' | 'admin' | 'member';
  membership_status: string;
  organizational_unit_id: string | null;
}

export type RevosFeatureKey =
  | 'gtmos'
  | 'lead_qualification'
  | 'pipeline_assessment'
  | 'revenue_intelligence'
  | 'value_engineering'
  | 'governance_console'
  | string;

export type FeatureCategory = 'Functional Engine' | 'Advanced Engine' | 'Advanced Feature' | 'Platform Admin';

export interface FeatureCatalogItem {
  id: string; // Matrix ID e.g. 'GTMOS-000', 'GTMOS-001'
  feature_key: string; // Semantic key e.g. 'gtmos', 'gtmos.ai_auto_enrich'
  feature_name: string;
  category: FeatureCategory;
  display_order: number;
  description: string;
}

export interface FeatureMatrixRow extends FeatureCatalogItem {
  roles: Record<string, boolean>; // role -> is_enabled
}

export const CANONICAL_FEATURE_CATALOG: FeatureCatalogItem[] = [
  // Functional Engines (1-3)
  { id: 'GTMOS-000', feature_key: 'gtmos', feature_name: 'GTMOS Engine', category: 'Functional Engine', display_order: 1, description: 'Core Go-To-Market Operating System engine for strategic alignment and revenue architecture' },
  { id: 'LEAD-000', feature_key: 'lead_qualification', feature_name: 'Lead Qualification Engine', category: 'Functional Engine', display_order: 2, description: 'Core qualification engine evaluating MQL, SQL, and OQ signals' },
  { id: 'PIPE-000', feature_key: 'pipeline_assessment', feature_name: 'Pipeline Assessment Engine', category: 'Functional Engine', display_order: 3, description: 'Core pipeline winability and deal assessment framework' },

  // Advanced Engines (4, 30)
  { id: 'REV-000', feature_key: 'revenue_intelligence', feature_name: 'Revenue Intelligence Engine', category: 'Advanced Engine', display_order: 4, description: 'Executive multi-pipeline synthetic insights and deal trajectory modeling' },
  { id: 'T-VE-000', feature_key: 'value_engineering', feature_name: 'Value Engineering', category: 'Advanced Engine', display_order: 30, description: 'Commercial business case simulation and ROI value realization engine' },

  // Advanced Features - GTMOS (5-18)
  { id: 'GTMOS-001', feature_key: 'gtmos.ai_auto_enrich', feature_name: 'AI Auto-Enrich Category', category: 'Advanced Feature', display_order: 5, description: 'AI auto-enrichment across operational onboarding category steps 2-9' },
  { id: 'GTMOS-002', feature_key: 'gtmos.generate_target_accounts', feature_name: 'Generate Target Accounts', category: 'Advanced Feature', display_order: 6, description: 'Autonomous synthesis of target enterprise accounts and firmographic criteria' },
  { id: 'GTMOS-003', feature_key: 'gtmos.regenerate_icp', feature_name: 'Dynamically Regenerate ICP', category: 'Advanced Feature', display_order: 7, description: 'Dynamic re-generation of Ideal Customer Profile pillars with real-time reasoning' },
  { id: 'GTMOS-004', feature_key: 'gtmos.regenerate_persona', feature_name: 'Dynamically Regenerate Persona', category: 'Advanced Feature', display_order: 8, description: 'Dynamic re-generation of targeted decision-maker personas and pain point matrices' },
  { id: 'GTMOS-005', feature_key: 'gtmos.regenerate_value_proposition', feature_name: 'Dynamically Regenerate Value Proposition', category: 'Advanced Feature', display_order: 9, description: 'Dynamic re-synthesis of differential value propositions and ROI claims' },
  { id: 'GTMOS-006', feature_key: 'gtmos.generate_messaging', feature_name: 'Dynamically Generate Messaging', category: 'Advanced Feature', display_order: 10, description: 'Automated synthesis of strategic corporate and product messaging frameworks' },
  { id: 'GTMOS-007', feature_key: 'gtmos.generate_sales_channel', feature_name: 'Dynamically Generate Sales & Channel Strategy', category: 'Advanced Feature', display_order: 11, description: 'Synthesis of direct sales motions and partner channel distribution architecture' },
  { id: 'GTMOS-008', feature_key: 'gtmos.generate_marketing_strategy', feature_name: 'Dynamically Generate Marketing Strategy', category: 'Advanced Feature', display_order: 12, description: 'Synthesis of multi-channel demand generation programs and campaign motions' },
  { id: 'GTMOS-009', feature_key: 'gtmos.generate_enablement_plan', feature_name: 'Dynamically Generate Enablement Plan', category: 'Advanced Feature', display_order: 13, description: 'Automated generation of commercial enablement blueprints and battlecards' },
  { id: 'GTMOS-010', feature_key: 'gtmos.generate_sales_pitch', feature_name: 'Dynamically Generate Sales Pitch', category: 'Advanced Feature', display_order: 14, description: 'Dynamic interactive playground sales pitch generator tailored to buyer personas' },
  { id: 'GTMOS-011', feature_key: 'gtmos.simulation', feature_name: 'GTM Simulation', category: 'Advanced Feature', display_order: 15, description: 'Monte Carlo stochastic scenario simulation engine (10,000 trials) for GTM risk evaluation' },
  { id: 'GTMOS-012', feature_key: 'gtmos.advisor', feature_name: 'AI Advisor for Market Penetration', category: 'Advanced Feature', display_order: 16, description: 'Interactive AI strategic advisor detailing penetration tactics, tradeoffs, and mitigations' },
  { id: 'GTMOS-013', feature_key: 'gtmos.executive_dashboard', feature_name: 'Executive Dashboard', category: 'Advanced Feature', display_order: 17, description: 'High-level executive strategy overview and cross-pillar KPI tracking' },
  { id: 'GTMOS-014', feature_key: 'gtmos.report', feature_name: 'GTM Report', category: 'Advanced Feature', display_order: 18, description: 'Publication-grade PDF export and comprehensive executive strategy report generation' },

  // Advanced Features - Lead Qualification (19-22)
  { id: 'LEAD-001', feature_key: 'lead.mql_signal_audits', feature_name: 'MQL Detailed Question-Level AI Signal Audits', category: 'Advanced Feature', display_order: 19, description: 'In-depth question-level signal reasoning, gap detection, and evidence audits for MQL' },
  { id: 'LEAD-002', feature_key: 'lead.sql_signal_audits', feature_name: 'SQL Detailed Question-Level AI Signal Audits', category: 'Advanced Feature', display_order: 20, description: 'In-depth question-level signal reasoning, gap detection, and evidence audits for SQL' },
  { id: 'LEAD-003', feature_key: 'lead.oq_signal_audits', feature_name: 'OQ Detailed Question-Level AI Signal Audits', category: 'Advanced Feature', display_order: 21, description: 'In-depth question-level signal reasoning, gap detection, and evidence audits for Opportunity Qualification' },
  { id: 'LEAD-004', feature_key: 'lead.executive_insights', feature_name: 'Qualification Intelligence - Executive Insights', category: 'Advanced Feature', display_order: 22, description: 'Synthesized cross-lead qualification intelligence and commercial velocity insights' },

  // Advanced Features - Pipeline Assessment (23-29)
  { id: 'PIPE-001', feature_key: 'pipe.swot', feature_name: 'SWOT Intelligence', category: 'Advanced Feature', display_order: 23, description: 'Active 16-factor SWOT intelligence matrix derived from verified customer evidence' },
  { id: 'PIPE-002', feature_key: 'pipe.tows_actions', feature_name: 'TOWS & Actions', category: 'Advanced Feature', display_order: 24, description: 'Evidence-grounded TOWS strategic pairing matrix and prescriptive action blueprints' },
  { id: 'PIPE-003', feature_key: 'pipe.winning_strategy', feature_name: 'Winning Strategy', category: 'Advanced Feature', display_order: 25, description: 'Opportunity-specific synthesized winning playbooks grounded in PADF causal chains' },
  { id: 'PIPE-004', feature_key: 'pipe.signal_audits', feature_name: 'Detailed Question-Level AI Signal Audits', category: 'Advanced Feature', display_order: 26, description: 'Granular question-by-question evidence validation and PADF dimension health audits' },
  { id: 'PIPE-005', feature_key: 'pipe.revenue_intelligence_insights', feature_name: 'Revenue Intelligence Insights', category: 'Advanced Feature', display_order: 27, description: 'Pipeline-level synthesized risk, acceleration, and win probability recommendations' },
  { id: 'PIPE-006', feature_key: 'pipe.business_case_intelligence', feature_name: 'Business Case Intelligence', category: 'Advanced Feature', display_order: 28, description: 'Integration of Value Engineering Business Case Intelligence into Pipeline Assessment reasoning, SWOT/TOWS, and Winning Strategy' },
  { id: 'PIPE-007', feature_key: 'pipe.competitive_intelligence', feature_name: 'Competitive Intelligence & Battlecard', category: 'Advanced Feature', display_order: 29, description: 'Embedded competitive landscape discovery, 10-dimension competitor profiles, weighted comparison matrix, sales battlecards, and competitive win strategy integrated into Pipeline Assessment' },

  // Platform Admin (31-32)
  { id: 'PA-001', feature_key: 'platform.admin_panel', feature_name: 'Admin Panel', category: 'Platform Admin', display_order: 31, description: 'Platform operations administration panel (/admin)' },
  { id: 'PA-002', feature_key: 'platform.revos_console', feature_name: 'RevOS Console', category: 'Platform Admin', display_order: 32, description: 'Enterprise identity governance, role authority, and entitlement management console (/product/revos/console)' }
];

export const CANONICAL_ROLE_FEATURE_MATRIX: Record<string, Record<string, boolean>> = {
  free_user: {
    'GTMOS-000': true, 'LEAD-000': true, 'PIPE-000': true, 'REV-000': false,
    'GTMOS-001': false, 'GTMOS-002': false, 'GTMOS-003': false, 'GTMOS-004': false,
    'GTMOS-005': false, 'GTMOS-006': false, 'GTMOS-007': false, 'GTMOS-008': false,
    'GTMOS-009': false, 'GTMOS-010': false, 'GTMOS-011': false, 'GTMOS-012': false,
    'GTMOS-013': false, 'GTMOS-014': false,
    'LEAD-001': false, 'LEAD-002': false, 'LEAD-003': false, 'LEAD-004': false,
    'PIPE-001': false, 'PIPE-002': false, 'PIPE-003': false, 'PIPE-004': false, 'PIPE-005': false, 'PIPE-006': false, 'PIPE-007': false,
    'T-VE-000': true, 'PA-001': false, 'PA-002': false
  },
  paid_user: {
    'GTMOS-000': true, 'LEAD-000': true, 'PIPE-000': true, 'REV-000': false,
    'GTMOS-001': true, 'GTMOS-002': true, 'GTMOS-003': true, 'GTMOS-004': true,
    'GTMOS-005': true, 'GTMOS-006': true, 'GTMOS-007': true, 'GTMOS-008': true,
    'GTMOS-009': true, 'GTMOS-010': true, 'GTMOS-011': false, 'GTMOS-012': false,
    'GTMOS-013': false, 'GTMOS-014': false,
    'LEAD-001': false, 'LEAD-002': false, 'LEAD-003': false, 'LEAD-004': false,
    'PIPE-001': true, 'PIPE-002': true, 'PIPE-003': false, 'PIPE-004': false, 'PIPE-005': false, 'PIPE-006': true, 'PIPE-007': true,
    'T-VE-000': true, 'PA-001': false, 'PA-002': false
  },
  super_paid_user: {
    'GTMOS-000': true, 'LEAD-000': true, 'PIPE-000': true, 'REV-000': true,
    'GTMOS-001': true, 'GTMOS-002': true, 'GTMOS-003': true, 'GTMOS-004': true,
    'GTMOS-005': true, 'GTMOS-006': true, 'GTMOS-007': true, 'GTMOS-008': true,
    'GTMOS-009': true, 'GTMOS-010': true, 'GTMOS-011': true, 'GTMOS-012': true,
    'GTMOS-013': true, 'GTMOS-014': true,
    'LEAD-001': true, 'LEAD-002': true, 'LEAD-003': true, 'LEAD-004': true,
    'PIPE-001': true, 'PIPE-002': true, 'PIPE-003': true, 'PIPE-004': true, 'PIPE-005': true, 'PIPE-006': true, 'PIPE-007': true,
    'T-VE-000': true, 'PA-001': false, 'PA-002': false
  },
  enterprise_user: {
    'GTMOS-000': true, 'LEAD-000': true, 'PIPE-000': true, 'REV-000': true,
    'GTMOS-001': true, 'GTMOS-002': true, 'GTMOS-003': true, 'GTMOS-004': true,
    'GTMOS-005': true, 'GTMOS-006': true, 'GTMOS-007': true, 'GTMOS-008': true,
    'GTMOS-009': true, 'GTMOS-010': true, 'GTMOS-011': true, 'GTMOS-012': true,
    'GTMOS-013': true, 'GTMOS-014': true,
    'LEAD-001': true, 'LEAD-002': true, 'LEAD-003': true, 'LEAD-004': true,
    'PIPE-001': true, 'PIPE-002': true, 'PIPE-003': true, 'PIPE-004': true, 'PIPE-005': true, 'PIPE-006': true, 'PIPE-007': true,
    'T-VE-000': true, 'PA-001': false, 'PA-002': false
  },
  strategic_partner: {
    'GTMOS-000': true, 'LEAD-000': true, 'PIPE-000': true, 'REV-000': true,
    'GTMOS-001': true, 'GTMOS-002': true, 'GTMOS-003': true, 'GTMOS-004': true,
    'GTMOS-005': true, 'GTMOS-006': true, 'GTMOS-007': true, 'GTMOS-008': true,
    'GTMOS-009': true, 'GTMOS-010': true, 'GTMOS-011': true, 'GTMOS-012': true,
    'GTMOS-013': true, 'GTMOS-014': true,
    'LEAD-001': true, 'LEAD-002': true, 'LEAD-003': true, 'LEAD-004': true,
    'PIPE-001': true, 'PIPE-002': true, 'PIPE-003': true, 'PIPE-004': true, 'PIPE-005': true, 'PIPE-006': true, 'PIPE-007': true,
    'T-VE-000': true, 'PA-001': false, 'PA-002': false
  },
  revos_admin: {
    'GTMOS-000': true, 'LEAD-000': true, 'PIPE-000': true, 'REV-000': true,
    'GTMOS-001': true, 'GTMOS-002': true, 'GTMOS-003': true, 'GTMOS-004': true,
    'GTMOS-005': true, 'GTMOS-006': true, 'GTMOS-007': true, 'GTMOS-008': true,
    'GTMOS-009': true, 'GTMOS-010': true, 'GTMOS-011': true, 'GTMOS-012': true,
    'GTMOS-013': true, 'GTMOS-014': true,
    'LEAD-001': true, 'LEAD-002': true, 'LEAD-003': true, 'LEAD-004': true,
    'PIPE-001': true, 'PIPE-002': true, 'PIPE-003': true, 'PIPE-004': true, 'PIPE-005': true, 'PIPE-006': true, 'PIPE-007': true,
    'T-VE-000': true, 'PA-001': true, 'PA-002': false
  },
  super_admin: {
    'GTMOS-000': true, 'LEAD-000': true, 'PIPE-000': true, 'REV-000': true,
    'GTMOS-001': true, 'GTMOS-002': true, 'GTMOS-003': true, 'GTMOS-004': true,
    'GTMOS-005': true, 'GTMOS-006': true, 'GTMOS-007': true, 'GTMOS-008': true,
    'GTMOS-009': true, 'GTMOS-010': true, 'GTMOS-011': true, 'GTMOS-012': true,
    'GTMOS-013': true, 'GTMOS-014': true,
    'LEAD-001': true, 'LEAD-002': true, 'LEAD-003': true, 'LEAD-004': true,
    'PIPE-001': true, 'PIPE-002': true, 'PIPE-003': true, 'PIPE-004': true, 'PIPE-005': true, 'PIPE-006': true, 'PIPE-007': true,
    'T-VE-000': true, 'PA-001': true, 'PA-002': true
  }
};

export const REVOS_FEATURE_OPTIONS: Array<{ key: string; label: string; id?: string; category?: FeatureCategory }> =
  CANONICAL_FEATURE_CATALOG.map((f) => ({
    id: f.id,
    key: f.feature_key,
    label: `${f.id}: ${f.feature_name}`,
    category: f.category
  }));

export const getEffectiveFeaturesForRole = (
  role: string,
  liveMatrixRows?: FeatureMatrixRow[] | null
): Record<string, boolean> => {
  const normRole = (role || 'free_user').toLowerCase().trim();
  const canonicalRoleMap = CANONICAL_ROLE_FEATURE_MATRIX[normRole] || CANONICAL_ROLE_FEATURE_MATRIX.free_user;
  const liveRowMap = new Map<string, boolean>();
  if (Array.isArray(liveMatrixRows)) {
    for (const row of liveMatrixRows) {
      if (row?.id && row.roles && normRole in row.roles) {
        liveRowMap.set(row.id, Boolean(row.roles[normRole]));
      }
    }
  }
  const result: Record<string, boolean> = {};

  for (const feat of CANONICAL_FEATURE_CATALOG) {
    const isEnabled = liveRowMap.has(feat.id)
      ? Boolean(liveRowMap.get(feat.id))
      : Boolean(canonicalRoleMap[feat.id] ?? false);
    result[feat.id] = isEnabled;
    result[feat.feature_key] = isEnabled;
  }
  return result;
};

export type ValidPeriodMode = 'fixed_days' | 'purchased_period' | 'configurable';
export type EntitlementCategory =
  | 'AI Credits'
  | 'Engine Quantities'
  | 'Seats & Retention'
  | 'Rate Limits'
  | 'Subscription Period';

export interface EntitlementCatalogItem {
  id: string;
  entitlement_key: string;
  entitlement_name: string;
  category: EntitlementCategory;
  value_type: 'numeric' | 'integer' | 'period';
  seat_scalable: boolean;
  unit_label: string;
  display_order: number;
  description: string;
}

export interface EntitlementMatrixCellValue {
  numeric_value: number | null;
  period_mode: ValidPeriodMode | null;
  period_days: number | null;
  period_label: string | null;
}

export interface EntitlementMatrixRow extends EntitlementCatalogItem {
  roles: Record<string, EntitlementMatrixCellValue>;
}

export interface ResolvedRoleEntitlementDefaults {
  role: string;
  seats: number;
  monthly_ai_credits: number;
  gtmos_campaigns_quantity: number;
  leads_quantity: number;
  pipeline_opportunities_quantity: number;
  ve_business_case_quantity: number;
  user_seats: number;
  data_retention_days: number;
  rpm_limit: number;
  rpd_limit: number;
  valid_period_mode: ValidPeriodMode;
  valid_period_days: number | null;
  valid_period_label: string;
  suggested_expiration_date: string | null;
}

export const CANONICAL_ENTITLEMENT_CATALOG: EntitlementCatalogItem[] = [
  {
    id: 'ENT-001',
    entitlement_key: 'monthly_ai_credits',
    entitlement_name: 'Monthly AI Credits',
    category: 'AI Credits',
    value_type: 'numeric',
    seat_scalable: true,
    unit_label: 'credits/mo',
    display_order: 1,
    description: 'Monthly AI Credit allowance (auto-scales per Purchased Seat for Enterprise)'
  },
  {
    id: 'ENT-002',
    entitlement_key: 'gtmos_campaigns_quantity',
    entitlement_name: 'GTMOS Campaigns Quantity',
    category: 'Engine Quantities',
    value_type: 'integer',
    seat_scalable: true,
    unit_label: 'campaigns',
    display_order: 2,
    description: 'Maximum active GTMOS strategy campaigns (auto-scales per Purchased Seat for Enterprise)'
  },
  {
    id: 'ENT-003',
    entitlement_key: 'leads_quantity',
    entitlement_name: 'Leads Quantity (MQL/SQL/OQ)',
    category: 'Engine Quantities',
    value_type: 'integer',
    seat_scalable: true,
    unit_label: 'leads',
    display_order: 3,
    description: 'Maximum qualified lead records across MQL/SQL/OQ (auto-scales per Purchased Seat for Enterprise)'
  },
  {
    id: 'ENT-004',
    entitlement_key: 'pipeline_opportunities_quantity',
    entitlement_name: 'Pipeline Opportunities Quantity',
    category: 'Engine Quantities',
    value_type: 'integer',
    seat_scalable: true,
    unit_label: 'opportunities',
    display_order: 4,
    description: 'Maximum active pipeline opportunities (auto-scales per Purchased Seat for Enterprise)'
  },
  {
    id: 'ENT-005',
    entitlement_key: 've_business_case_quantity',
    entitlement_name: 'VE-Business Case Quantity',
    category: 'Engine Quantities',
    value_type: 'integer',
    seat_scalable: true,
    unit_label: 'cases',
    display_order: 5,
    description: 'Maximum Value Engineering business cases (auto-scales per Purchased Seat for Enterprise)'
  },
  {
    id: 'ENT-006',
    entitlement_key: 'user_seats',
    entitlement_name: 'User Seats',
    category: 'Seats & Retention',
    value_type: 'integer',
    seat_scalable: false,
    unit_label: 'seats',
    display_order: 6,
    description: 'Baseline provisioned user seats per account (Enterprise scales via Purchased Seats)'
  },
  {
    id: 'ENT-007',
    entitlement_key: 'data_retention_days',
    entitlement_name: 'Data Retention Days After Expiration',
    category: 'Seats & Retention',
    value_type: 'integer',
    seat_scalable: false,
    unit_label: 'days',
    display_order: 7,
    description: 'Grace period in days before expired workspace records are purged (flat)'
  },
  {
    id: 'ENT-008',
    entitlement_key: 'rpm_limit',
    entitlement_name: 'RPM',
    category: 'Rate Limits',
    value_type: 'integer',
    seat_scalable: false,
    unit_label: 'req/min',
    display_order: 8,
    description: 'Requests per minute Gemini API rate limit (flat)'
  },
  {
    id: 'ENT-009',
    entitlement_key: 'rpd_limit',
    entitlement_name: 'RPD',
    category: 'Rate Limits',
    value_type: 'integer',
    seat_scalable: false,
    unit_label: 'req/day',
    display_order: 9,
    description: 'Requests per day Gemini API rate limit (flat)'
  },
  {
    id: 'ENT-010',
    entitlement_key: 'valid_period',
    entitlement_name: 'Valid Period',
    category: 'Subscription Period',
    value_type: 'period',
    seat_scalable: false,
    unit_label: 'validity',
    display_order: 10,
    description: 'Initial validity rule (Free: fixed 7 days; Paid/Super Paid/Enterprise: Purchased Period; Admins/Partners: Configurable)'
  }
];

const numEntCell = (val: number): EntitlementMatrixCellValue => ({
  numeric_value: val,
  period_mode: null,
  period_days: null,
  period_label: null
});

const periodEntCell = (
  mode: ValidPeriodMode,
  days: number | null,
  label: string
): EntitlementMatrixCellValue => ({
  numeric_value: null,
  period_mode: mode,
  period_days: days,
  period_label: label
});

export const CANONICAL_ROLE_ENTITLEMENT_MATRIX: Record<string, Record<string, EntitlementMatrixCellValue>> = {
  free_user: {
    'ENT-001': numEntCell(100),
    'ENT-002': numEntCell(1),
    'ENT-003': numEntCell(5),
    'ENT-004': numEntCell(2),
    'ENT-005': numEntCell(1),
    'ENT-006': numEntCell(1),
    'ENT-007': numEntCell(7),
    'ENT-008': numEntCell(1),
    'ENT-009': numEntCell(20),
    'ENT-010': periodEntCell('fixed_days', 7, 'One Week')
  },
  paid_user: {
    'ENT-001': numEntCell(500),
    'ENT-002': numEntCell(10),
    'ENT-003': numEntCell(50),
    'ENT-004': numEntCell(20),
    'ENT-005': numEntCell(5),
    'ENT-006': numEntCell(1),
    'ENT-007': numEntCell(7),
    'ENT-008': numEntCell(3),
    'ENT-009': numEntCell(50),
    'ENT-010': periodEntCell('purchased_period', null, 'Purchased Period')
  },
  super_paid_user: {
    'ENT-001': numEntCell(1000),
    'ENT-002': numEntCell(20),
    'ENT-003': numEntCell(100),
    'ENT-004': numEntCell(50),
    'ENT-005': numEntCell(20),
    'ENT-006': numEntCell(1),
    'ENT-007': numEntCell(7),
    'ENT-008': numEntCell(6),
    'ENT-009': numEntCell(50),
    'ENT-010': periodEntCell('purchased_period', null, 'Purchased Period')
  },
  enterprise_user: {
    'ENT-001': numEntCell(1500),
    'ENT-002': numEntCell(30),
    'ENT-003': numEntCell(200),
    'ENT-004': numEntCell(100),
    'ENT-005': numEntCell(30),
    'ENT-006': numEntCell(1),
    'ENT-007': numEntCell(21),
    'ENT-008': numEntCell(6),
    'ENT-009': numEntCell(50),
    'ENT-010': periodEntCell('purchased_period', null, 'Purchased Period')
  },
  strategic_partner: {
    'ENT-001': numEntCell(1000),
    'ENT-002': numEntCell(20),
    'ENT-003': numEntCell(100),
    'ENT-004': numEntCell(50),
    'ENT-005': numEntCell(20),
    'ENT-006': numEntCell(1),
    'ENT-007': numEntCell(7),
    'ENT-008': numEntCell(6),
    'ENT-009': numEntCell(50),
    'ENT-010': periodEntCell('configurable', null, 'Configurable')
  },
  revos_admin: {
    'ENT-001': numEntCell(1000),
    'ENT-002': numEntCell(20),
    'ENT-003': numEntCell(100),
    'ENT-004': numEntCell(50),
    'ENT-005': numEntCell(20),
    'ENT-006': numEntCell(1),
    'ENT-007': numEntCell(7),
    'ENT-008': numEntCell(15),
    'ENT-009': numEntCell(500),
    'ENT-010': periodEntCell('configurable', null, 'Configurable')
  },
  super_admin: {
    'ENT-001': numEntCell(1000),
    'ENT-002': numEntCell(20),
    'ENT-003': numEntCell(100),
    'ENT-004': numEntCell(50),
    'ENT-005': numEntCell(20),
    'ENT-006': numEntCell(1),
    'ENT-007': numEntCell(7),
    'ENT-008': numEntCell(15),
    'ENT-009': numEntCell(500),
    'ENT-010': periodEntCell('configurable', null, 'Configurable')
  }
};

export const getPtTodayDateString = (date: Date = new Date()): string => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
};

export const addDaysToPtDateString = (baseDateStr: string, days: number): string => {
  const baseMs = Date.parse(`${baseDateStr}T00:00:00Z`);
  if (!Number.isFinite(baseMs)) return baseDateStr;
  return new Date(baseMs + Math.round(days) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
};

export const computeRoleDefaultExpirationDate = (
  role: string,
  liveMatrixRows?: EntitlementMatrixRow[] | null
): string | null => {
  const normRole = (role || 'free_user').toLowerCase().trim();
  const livePeriodRow = liveMatrixRows?.find((r) => r.id === 'ENT-010');
  const cell =
    livePeriodRow?.roles?.[normRole] ||
    CANONICAL_ROLE_ENTITLEMENT_MATRIX[normRole]?.['ENT-010'] ||
    CANONICAL_ROLE_ENTITLEMENT_MATRIX.free_user['ENT-010'];

  if (cell?.period_mode === 'fixed_days' && cell.period_days && cell.period_days > 0) {
    return addDaysToPtDateString(getPtTodayDateString(), cell.period_days);
  }
  return null;
};

export const getEffectiveEntitlementsForRole = (
  role: string,
  liveMatrixRows?: EntitlementMatrixRow[] | null,
  purchasedSeats = 1
): ResolvedRoleEntitlementDefaults => {
  const normRole = (role || 'free_user').toLowerCase().trim();
  const canonical =
    CANONICAL_ROLE_ENTITLEMENT_MATRIX[normRole] || CANONICAL_ROLE_ENTITLEMENT_MATRIX.free_user;
  const seats = Math.max(1, Math.round(Number(purchasedSeats) || 1));
  const scale = normRole === 'enterprise_user' ? seats : 1;

  const liveById = new Map<string, EntitlementMatrixCellValue>();
  if (Array.isArray(liveMatrixRows)) {
    for (const row of liveMatrixRows) {
      if (row?.id && row.roles && row.roles[normRole]) {
        liveById.set(row.id, row.roles[normRole]);
      }
    }
  }

  const getNum = (id: string, fallback: number, seatScalable: boolean): number => {
    const cell = liveById.get(id) || canonical[id];
    const base =
      cell?.numeric_value !== null && cell?.numeric_value !== undefined && Number.isFinite(Number(cell.numeric_value))
        ? Number(cell.numeric_value)
        : fallback;
    return Math.max(0, base) * (seatScalable ? scale : 1);
  };

  const periodCell = liveById.get('ENT-010') || canonical['ENT-010'];
  const validPeriodMode: ValidPeriodMode =
    periodCell?.period_mode === 'fixed_days' ||
    periodCell?.period_mode === 'purchased_period' ||
    periodCell?.period_mode === 'configurable'
      ? periodCell.period_mode
      : 'configurable';
  const validPeriodDays =
    validPeriodMode === 'fixed_days' && periodCell?.period_days && periodCell.period_days > 0
      ? Math.round(periodCell.period_days)
      : null;
  const validPeriodLabel =
    periodCell?.period_label ||
    (validPeriodMode === 'fixed_days'
      ? validPeriodDays === 7
        ? 'One Week'
        : `${validPeriodDays || 7} Days`
      : validPeriodMode === 'purchased_period'
        ? 'Purchased Period'
        : 'Configurable');

  return {
    role: normRole,
    seats: normRole === 'enterprise_user' ? seats : Math.max(1, Math.round(getNum('ENT-006', 1, false))),
    monthly_ai_credits: getNum('ENT-001', 100, true),
    gtmos_campaigns_quantity: Math.round(getNum('ENT-002', 1, true)),
    leads_quantity: Math.round(getNum('ENT-003', 5, true)),
    pipeline_opportunities_quantity: Math.round(getNum('ENT-004', 2, true)),
    ve_business_case_quantity: Math.round(getNum('ENT-005', 1, true)),
    user_seats: normRole === 'enterprise_user' ? seats : Math.max(1, Math.round(getNum('ENT-006', 1, false))),
    data_retention_days: Math.max(1, Math.round(getNum('ENT-007', 7, false))),
    rpm_limit: Math.round(getNum('ENT-008', 1, false)),
    rpd_limit: Math.round(getNum('ENT-009', 20, false)),
    valid_period_mode: validPeriodMode,
    valid_period_days: validPeriodDays,
    valid_period_label: validPeriodLabel,
    suggested_expiration_date:
      validPeriodMode === 'fixed_days' && validPeriodDays && validPeriodDays > 0
        ? addDaysToPtDateString(getPtTodayDateString(), validPeriodDays)
        : null
  };
};

export interface BackendSessionContext {
  status: string;
  profile: {
    id: string;
    email: string;
    full_name?: string;
    role: UserRole;
    created_at: string;
  };
  revos_profile: {
    id: string;
    org_id?: string | null;
    role: string;
    is_active: boolean;
    account_status?: RevosAccountStatus;
    rpm_limit: number;
    rpd_limit: number;
    ai_credit_monthly_limit?: number;
    ai_credits_consumed?: number;
    input_token_per_month?: number;
    output_token_per_month?: number;
    gtmos_campaigns_quantity?: number;
    leads_quantity?: number;
    pipeline_opportunities_quantity?: number;
    ve_business_case_quantity?: number;
    gtmos_campaigns_quantity_used?: number;
    leads_quantity_used?: number;
    pipeline_opportunities_quantity_used?: number;
    ve_business_case_quantity_used?: number | null;
    data_retention_days?: number;
    valid_days?: number | null;
    organization_type: 'Personal' | 'Enterprise';
    expiration_date: string | null;
  } | null;
  organization: RevosOrganizationInfo | null;
  active_membership?: OrganizationMembershipRecord | null;
  available_organizations?: AvailableOrganizationContext[];
  org_role_keys?: string[];
  org_permissions?: string[];
  subscription?: OrganizationSubscriptionRecord | null;
  engine_entitlements?: Record<string, boolean>;
  license_allocated?: boolean;
  account_status: RevosAccountStatus;
  authorized: boolean;
  authorization_code: string | null;
  authorization_message: string | null;
  entitlements: string[];
}

export interface BackendAdminIdentity {
  id: string;
  email: string;
  full_name?: string;
  role: string;
  is_active: boolean;
  account_status?: RevosAccountStatus;
  rpm_limit: number;
  rpd_limit: number;
  ai_credit_monthly_limit?: number;
  input_token_per_month?: number;
  output_token_per_month?: number;
  ai_credits_consumed?: number;
  gtmos_campaigns_quantity?: number;
  leads_quantity?: number;
  pipeline_opportunities_quantity?: number;
  ve_business_case_quantity?: number;
  gtmos_campaigns_quantity_used?: number;
  leads_quantity_used?: number;
  pipeline_opportunities_quantity_used?: number;
  ve_business_case_quantity_used?: number | null;
  data_retention_days?: number;
  valid_days?: number | null;
  organization_type: 'Personal' | 'Enterprise';
  org_id?: string | null;
  organization_name?: string | null;
  membership_id?: string | null;
  membership_role?: string | null;
  membership_status?: string;
  expiration_date: string | null;
  suspended_at?: string | null;
  terminated_at?: string | null;
  email_confirmed?: boolean;
  entitlement_overrides?: Record<string, boolean>;
  created_at: string;
}

export const invokeAuthAdmin = async <T = any>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> => {
  const { data, error } = await supabase.functions.invoke('revos-auth-admin', {
    body: { action, ...payload }
  });

  if (error) {
    let detailedMessage = error.message || 'Backend authentication operation failed.';
    try {
      const ctx = (error as any)?.context;
      if (ctx && typeof ctx.json === 'function') {
        const errBody = await ctx.json();
        if (errBody?.error) detailedMessage = String(errBody.error);
      }
    } catch {
      // keep default error message
    }
    throw new Error(detailedMessage);
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String((data as any).error));
  }

  return data as T;
};

export const registerAccountBackend = async (params: {
  email: string;
  password: string;
  fullName: string;
  termsAccepted: boolean;
  emailRedirectTo?: string;
}): Promise<{
  status: string;
  requires_email_verification: boolean;
  message: string;
}> => {
  return invokeAuthAdmin('register-account', {
    email: params.email,
    password: params.password,
    full_name: params.fullName,
    terms_accepted: params.termsAccepted,
    email_redirect_to: params.emailRedirectTo
  });
};

export const resolveSessionContextBackend = async (
  organizationId?: string
): Promise<BackendSessionContext> => {
  return invokeAuthAdmin<BackendSessionContext>(
    'resolve-session-context',
    organizationId ? { organization_id: organizationId } : {}
  );
};

export const verifyFeatureAccessBackend = async (
  featureKey: RevosFeatureKey,
  organizationId?: string
): Promise<{
  authorized: boolean;
  code?: string;
  message?: string;
  role?: string;
  org_id?: string | null;
  membership_id?: string | null;
  organizational_unit_id?: string | null;
  organization_type?: 'Personal' | 'Enterprise';
  license_allocated?: boolean;
  entitlements?: string[];
}> => {
  return invokeAuthAdmin('verify-access', {
    feature_key: featureKey,
    ...(organizationId ? { organization_id: organizationId } : {})
  });
};

export const listIdentitiesBackend = async (): Promise<{
  identities: BackendAdminIdentity[];
  organizations: RevosOrganizationInfo[];
}> => {
  return invokeAuthAdmin('list-identities');
};

export const provisionIdentityBackend = async (params: {
  email: string;
  password?: string;
  full_name: string;
  role: string;
  organization_type: 'Personal' | 'Enterprise';
  organization_name?: string;
  org_id?: string | null;
  is_active: boolean;
  rpm_limit: number;
  rpd_limit: number;
  ai_credit_monthly_limit?: number;
  gtmos_campaigns_quantity?: number;
  leads_quantity?: number;
  pipeline_opportunities_quantity?: number;
  ve_business_case_quantity?: number;
  data_retention_days?: number;
  expiration_date: string | null;
  entitlement_overrides?: Record<string, boolean>;
}): Promise<{ status: string; user_id: string; email: string; role: string }> => {
  return invokeAuthAdmin('provision-identity', params);
};

export const inviteEnterpriseUserBackend = async (params: {
  email: string;
  password?: string;
  full_name: string;
  role: string;
  organization_name?: string;
  org_id?: string | null;
  is_active: boolean;
  rpm_limit: number;
  rpd_limit: number;
  ai_credit_monthly_limit?: number;
  gtmos_campaigns_quantity?: number;
  leads_quantity?: number;
  pipeline_opportunities_quantity?: number;
  ve_business_case_quantity?: number;
  data_retention_days?: number;
  expiration_date: string | null;
  redirect_to?: string;
  entitlement_overrides?: Record<string, boolean>;
}): Promise<{ status: string; user_id: string; email: string; role: string }> => {
  return invokeAuthAdmin('invite-enterprise-user', {
    ...params,
    organization_type: 'Enterprise'
  });
};

export const updateIdentityBackend = async (params: {
  user_id: string;
  full_name: string;
  role: string;
  is_active: boolean;
  account_status?: RevosAccountStatus;
  rpm_limit: number;
  rpd_limit: number;
  ai_credit_monthly_limit?: number;
  gtmos_campaigns_quantity?: number;
  leads_quantity?: number;
  pipeline_opportunities_quantity?: number;
  ve_business_case_quantity?: number;
  data_retention_days?: number;
  organization_type: 'Personal' | 'Enterprise';
  expiration_date: string | null;
  entitlement_overrides?: Record<string, boolean>;
}): Promise<{ status: string; user_id: string }> => {
  return invokeAuthAdmin('update-identity', params);
};

export const setAccountStatusBackend = async (
  userId: string,
  accountStatus: 'active' | 'suspended',
  reason?: string
): Promise<{ status: string; user_id: string; account_status: string }> => {
  return invokeAuthAdmin('set-account-status', {
    user_id: userId,
    account_status: accountStatus,
    reason
  });
};

export const updateUserEntitlementsBackend = async (
  userId: string,
  entitlements: Record<string, boolean>
): Promise<{ status: string; user_id: string }> => {
  return invokeAuthAdmin('update-user-entitlements', {
    user_id: userId,
    entitlements
  });
};

export const terminateIdentityBackend = async (
  userId: string,
  immediate = true
): Promise<{ status: string; user_id: string; immediate: boolean }> => {
  return invokeAuthAdmin('terminate-identity', {
    user_id: userId,
    immediate
  });
};

export const runLifecycleMaintenanceBackend = async (): Promise<{
  status: string;
  expired_accounts_updated: number;
  purged_accounts_deleted: number;
  monthly_ai_credits_reset?: number;
}> => {
  return invokeAuthAdmin('run-lifecycle-maintenance');
};

export const getFeatureAccessMatrixBackend = async (): Promise<{
  features: FeatureMatrixRow[];
  source: 'database' | 'canonical';
}> => {
  return invokeAuthAdmin('get-feature-access-matrix');
};

export const updateFeatureAccessMatrixBackend = async (
  updates: Array<{ role: string; feature_id: string; is_enabled: boolean }>
): Promise<{ status: string; updated_count: number }> => {
  return invokeAuthAdmin('update-feature-access-matrix', { updates });
};

export const restoreCanonicalFeatureMatrixBackend = async (): Promise<{
  status: string;
  restored_count: number;
}> => {
  return invokeAuthAdmin('restore-canonical-feature-matrix');
};

export const getEntitlementAccessMatrixBackend = async (): Promise<{
  entitlements: EntitlementMatrixRow[];
  source: 'database' | 'canonical';
}> => {
  return invokeAuthAdmin('get-entitlement-access-matrix');
};

export const updateEntitlementAccessMatrixBackend = async (
  updates: Array<{
    role: string;
    entitlement_id: string;
    numeric_value?: number | null;
    period_mode?: ValidPeriodMode | null;
    period_days?: number | null;
    period_label?: string | null;
  }>
): Promise<{ status: string; updated_count: number }> => {
  return invokeAuthAdmin('update-entitlement-access-matrix', { updates });
};

export const restoreCanonicalEntitlementMatrixBackend = async (): Promise<{
  status: string;
  restored_count: number;
}> => {
  return invokeAuthAdmin('restore-canonical-entitlement-matrix');
};

export type RevOSQuotaResourceKey =
  | 'gtmos_campaigns_quantity'
  | 'leads_quantity'
  | 'pipeline_opportunities_quantity'
  | 've_business_case_quantity'
  | 'lead_column'
  | 'mql_column'
  | 'sql_column'
  | 'opportunity_column'
  | 'promote_to_opportunity';

export interface RevOSQuotaCheckResult {
  allowed: boolean;
  http_status: number;
  code: string;
  used: number;
  limit: number;
  remaining?: number;
  message?: string;
  stage?: 'lead' | 'mql' | 'sql' | 'opportunity' | 'pipeline';
  lead_count?: number;
  mql_count?: number;
  sql_count?: number;
  opportunity_count?: number;
  max_count?: number;
  active_deals_count?: number;
  pipeline_limit?: number;
}

export interface LeadCanvasColumnCounts {
  lead_count: number;
  mql_count: number;
  sql_count: number;
  opportunity_count: number;
  max_count: number;
  active_deals_count: number;
  limit: number;
  pipeline_limit: number;
}

export const checkRevosQuantityQuotaBackend = async (
  resourceKey: RevOSQuotaResourceKey,
  organizationId?: string | null,
  delta = 1
): Promise<RevOSQuotaCheckResult> => {
  return invokeAuthAdmin('check-quantity-quota', {
    resource_key: resourceKey,
    ...(organizationId ? { organization_id: organizationId } : {}),
    delta
  });
};

export const fetchLeadCanvasColumnCountsBackend = async (
  organizationId?: string | null
): Promise<LeadCanvasColumnCounts> => {
  return invokeAuthAdmin('get-lead-canvas-column-counts', {
    ...(organizationId ? { organization_id: organizationId } : {})
  });
};



