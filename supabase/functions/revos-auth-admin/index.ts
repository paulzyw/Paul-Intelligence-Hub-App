import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

const getEnv = (key: string): string => {
  try {
    return Deno.env.get(key) || "";
  } catch {
    return "";
  }
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });

const VALID_REVOS_ROLES = new Set([
  "free_user",
  "paid_user",
  "super_paid_user",
  "enterprise_user",
  "strategic_partner",
  "revos_admin",
  "super_admin"
]);

const CANONICAL_FEATURE_CATALOG = [
  // Functional Engines (1-3)
  { id: 'GTMOS-000', feature_key: 'gtmos', feature_name: 'GTMOS Engine', category: 'Functional Engine', display_order: 1 },
  { id: 'LEAD-000', feature_key: 'lead_qualification', feature_name: 'Lead Qualification Engine', category: 'Functional Engine', display_order: 2 },
  { id: 'PIPE-000', feature_key: 'pipeline_assessment', feature_name: 'Pipeline Assessment Engine', category: 'Functional Engine', display_order: 3 },

  // Advanced Engines (4, 30)
  { id: 'REV-000', feature_key: 'revenue_intelligence', feature_name: 'Revenue Intelligence Engine', category: 'Advanced Engine', display_order: 4 },
  { id: 'T-VE-000', feature_key: 'value_engineering', feature_name: 'Value Engineering', category: 'Advanced Engine', display_order: 30 },

  // Advanced Features - GTMOS (5-18)
  { id: 'GTMOS-001', feature_key: 'gtmos.ai_auto_enrich', feature_name: 'AI Auto-Enrich Category', category: 'Advanced Feature', display_order: 5 },
  { id: 'GTMOS-002', feature_key: 'gtmos.generate_target_accounts', feature_name: 'Generate Target Accounts', category: 'Advanced Feature', display_order: 6 },
  { id: 'GTMOS-003', feature_key: 'gtmos.regenerate_icp', feature_name: 'Dynamically Regenerate ICP', category: 'Advanced Feature', display_order: 7 },
  { id: 'GTMOS-004', feature_key: 'gtmos.regenerate_persona', feature_name: 'Dynamically Regenerate Persona', category: 'Advanced Feature', display_order: 8 },
  { id: 'GTMOS-005', feature_key: 'gtmos.regenerate_value_proposition', feature_name: 'Dynamically Regenerate Value Proposition', category: 'Advanced Feature', display_order: 9 },
  { id: 'GTMOS-006', feature_key: 'gtmos.generate_messaging', feature_name: 'Dynamically Generate Messaging', category: 'Advanced Feature', display_order: 10 },
  { id: 'GTMOS-007', feature_key: 'gtmos.generate_sales_channel', feature_name: 'Dynamically Generate Sales & Channel Strategy', category: 'Advanced Feature', display_order: 11 },
  { id: 'GTMOS-008', feature_key: 'gtmos.generate_marketing_strategy', feature_name: 'Dynamically Generate Marketing Strategy', category: 'Advanced Feature', display_order: 12 },
  { id: 'GTMOS-009', feature_key: 'gtmos.generate_enablement_plan', feature_name: 'Dynamically Generate Enablement Plan', category: 'Advanced Feature', display_order: 13 },
  { id: 'GTMOS-010', feature_key: 'gtmos.generate_sales_pitch', feature_name: 'Dynamically Generate Sales Pitch', category: 'Advanced Feature', display_order: 14 },
  { id: 'GTMOS-011', feature_key: 'gtmos.simulation', feature_name: 'GTM Simulation', category: 'Advanced Feature', display_order: 15 },
  { id: 'GTMOS-012', feature_key: 'gtmos.advisor', feature_name: 'AI Advisor for Market Penetration', category: 'Advanced Feature', display_order: 16 },
  { id: 'GTMOS-013', feature_key: 'gtmos.executive_dashboard', feature_name: 'Executive Dashboard', category: 'Advanced Feature', display_order: 17 },
  { id: 'GTMOS-014', feature_key: 'gtmos.report', feature_name: 'GTM Report', category: 'Advanced Feature', display_order: 18 },

  // Advanced Features - Lead Qualification (19-22)
  { id: 'LEAD-001', feature_key: 'lead.mql_signal_audits', feature_name: 'MQL Detailed Question-Level AI Signal Audits', category: 'Advanced Feature', display_order: 19 },
  { id: 'LEAD-002', feature_key: 'lead.sql_signal_audits', feature_name: 'SQL Detailed Question-Level AI Signal Audits', category: 'Advanced Feature', display_order: 20 },
  { id: 'LEAD-003', feature_key: 'lead.oq_signal_audits', feature_name: 'OQ Detailed Question-Level AI Signal Audits', category: 'Advanced Feature', display_order: 21 },
  { id: 'LEAD-004', feature_key: 'lead.executive_insights', feature_name: 'Qualification Intelligence - Executive Insights', category: 'Advanced Feature', display_order: 22 },

  // Advanced Features - Pipeline Assessment (23-29)
  { id: 'PIPE-001', feature_key: 'pipe.swot', feature_name: 'SWOT Intelligence', category: 'Advanced Feature', display_order: 23 },
  { id: 'PIPE-002', feature_key: 'pipe.tows_actions', feature_name: 'TOWS & Actions', category: 'Advanced Feature', display_order: 24 },
  { id: 'PIPE-003', feature_key: 'pipe.winning_strategy', feature_name: 'Winning Strategy', category: 'Advanced Feature', display_order: 25 },
  { id: 'PIPE-004', feature_key: 'pipe.signal_audits', feature_name: 'Detailed Question-Level AI Signal Audits', category: 'Advanced Feature', display_order: 26 },
  { id: 'PIPE-005', feature_key: 'pipe.revenue_intelligence_insights', feature_name: 'Revenue Intelligence Insights', category: 'Advanced Feature', display_order: 27 },
  { id: 'PIPE-006', feature_key: 'pipe.business_case_intelligence', feature_name: 'Business Case Intelligence', category: 'Advanced Feature', display_order: 28 },
  { id: 'PIPE-007', feature_key: 'pipe.competitive_intelligence', feature_name: 'Competitive Intelligence & Battlecard', category: 'Advanced Feature', display_order: 29 },

  // Platform Admin (31-32)
  { id: 'PA-001', feature_key: 'platform.admin_panel', feature_name: 'Admin Panel', category: 'Platform Admin', display_order: 31 },
  { id: 'PA-002', feature_key: 'platform.revos_console', feature_name: 'RevOS Console', category: 'Platform Admin', display_order: 32 }
];

const CANONICAL_ROLE_FEATURE_MATRIX: Record<string, Record<string, boolean>> = {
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

const buildDefaultRoleFeatures = (): Record<string, string[]> => {
  const map: Record<string, string[]> = { guest: [] };
  for (const role of Object.keys(CANONICAL_ROLE_FEATURE_MATRIX)) {
    const list: string[] = [];
    const roleCells = CANONICAL_ROLE_FEATURE_MATRIX[role] || {};
    for (const feat of CANONICAL_FEATURE_CATALOG) {
      if (roleCells[feat.id]) {
        list.push(feat.id);
        list.push(feat.feature_key);
      }
    }
    // Also add governance_console alias if super_admin / revos_admin
    if (role === 'super_admin' || role === 'revos_admin') {
      list.push('governance_console');
    }
    map[role] = Array.from(new Set(list));
  }
  return map;
};

const DEFAULT_ROLE_FEATURES: Record<string, string[]> = buildDefaultRoleFeatures();

const DEFAULT_LIMITS = {
  rpm_limit: 1,
  rpd_limit: 20,
  ai_credit_monthly_limit: 100,
  gtmos_campaigns_quantity: 1,
  leads_quantity: 5,
  pipeline_opportunities_quantity: 2,
  ve_business_case_quantity: 1,
  user_seats: 1,
  data_retention_days: 7
};

type ValidPeriodMode = "fixed_days" | "purchased_period" | "configurable";

interface CanonicalEntitlementItem {
  id: string;
  entitlement_key: string;
  entitlement_name: string;
  category: string;
  value_type: "numeric" | "integer" | "period";
  seat_scalable: boolean;
  unit_label: string;
  display_order: number;
  description: string;
}

interface CanonicalEntitlementCell {
  numeric_value: number | null;
  period_mode: ValidPeriodMode | null;
  period_days: number | null;
  period_label: string | null;
}

const CANONICAL_ENTITLEMENT_CATALOG: CanonicalEntitlementItem[] = [
  {
    id: "ENT-001",
    entitlement_key: "monthly_ai_credits",
    entitlement_name: "Monthly AI Credits",
    category: "AI Credits",
    value_type: "numeric",
    seat_scalable: true,
    unit_label: "credits/mo",
    display_order: 1,
    description: "Monthly AI Credit allowance (scales per purchased seat for Enterprise)"
  },
  {
    id: "ENT-002",
    entitlement_key: "gtmos_campaigns_quantity",
    entitlement_name: "GTMOS Campaigns Quantity",
    category: "Engine Quantities",
    value_type: "integer",
    seat_scalable: true,
    unit_label: "campaigns",
    display_order: 2,
    description: "Maximum GTMOS strategy campaigns allowed (scales per purchased seat for Enterprise)"
  },
  {
    id: "ENT-003",
    entitlement_key: "leads_quantity",
    entitlement_name: "Leads Quantity (MQL/SQL/OQ)",
    category: "Engine Quantities",
    value_type: "integer",
    seat_scalable: true,
    unit_label: "leads",
    display_order: 3,
    description: "Maximum lead records across MQL, SQL, and OQ stages (scales per seat for Enterprise)"
  },
  {
    id: "ENT-004",
    entitlement_key: "pipeline_opportunities_quantity",
    entitlement_name: "Pipeline Opportunities Quantity",
    category: "Engine Quantities",
    value_type: "integer",
    seat_scalable: true,
    unit_label: "opportunities",
    display_order: 4,
    description: "Maximum active pipeline opportunities allowed (scales per seat for Enterprise)"
  },
  {
    id: "ENT-005",
    entitlement_key: "ve_business_case_quantity",
    entitlement_name: "VE-Business Case Quantity",
    category: "Engine Quantities",
    value_type: "integer",
    seat_scalable: true,
    unit_label: "cases",
    display_order: 5,
    description: "Maximum Value Engineering business cases allowed (scales per seat for Enterprise)"
  },
  {
    id: "ENT-006",
    entitlement_key: "user_seats",
    entitlement_name: "User Seats",
    category: "Seats & Retention",
    value_type: "integer",
    seat_scalable: false,
    unit_label: "seats",
    display_order: 6,
    description: "Default provisioned user seats (1 per account; Enterprise scales via Purchased Seats)"
  },
  {
    id: "ENT-007",
    entitlement_key: "data_retention_days",
    entitlement_name: "Data Retention Days After Expiration",
    category: "Seats & Retention",
    value_type: "integer",
    seat_scalable: false,
    unit_label: "days",
    display_order: 7,
    description: "Grace period in days before expired workspace data is purged (flat)"
  },
  {
    id: "ENT-008",
    entitlement_key: "rpm_limit",
    entitlement_name: "RPM",
    category: "Rate Limits",
    value_type: "integer",
    seat_scalable: false,
    unit_label: "req/min",
    display_order: 8,
    description: "Requests per minute Gemini rate limit (flat)"
  },
  {
    id: "ENT-009",
    entitlement_key: "rpd_limit",
    entitlement_name: "RPD",
    category: "Rate Limits",
    value_type: "integer",
    seat_scalable: false,
    unit_label: "req/day",
    display_order: 9,
    description: "Requests per day Gemini rate limit (flat)"
  },
  {
    id: "ENT-010",
    entitlement_key: "valid_period",
    entitlement_name: "Valid Period",
    category: "Subscription Period",
    value_type: "period",
    seat_scalable: false,
    unit_label: "validity",
    display_order: 10,
    description: "Initial validity rule (Free: fixed 7 days; Paid/Super Paid/Enterprise: Purchased Period; Strategic Partner/Admins: Configurable)"
  }
];

const numCell = (val: number): CanonicalEntitlementCell => ({
  numeric_value: val,
  period_mode: null,
  period_days: null,
  period_label: null
});

const periodCell = (
  mode: ValidPeriodMode,
  days: number | null,
  label: string
): CanonicalEntitlementCell => ({
  numeric_value: null,
  period_mode: mode,
  period_days: days,
  period_label: label
});

const CANONICAL_ROLE_ENTITLEMENT_MATRIX: Record<string, Record<string, CanonicalEntitlementCell>> = {
  free_user: {
    "ENT-001": numCell(100),
    "ENT-002": numCell(1),
    "ENT-003": numCell(5),
    "ENT-004": numCell(2),
    "ENT-005": numCell(1),
    "ENT-006": numCell(1),
    "ENT-007": numCell(7),
    "ENT-008": numCell(1),
    "ENT-009": numCell(20),
    "ENT-010": periodCell("fixed_days", 7, "One Week")
  },
  paid_user: {
    "ENT-001": numCell(500),
    "ENT-002": numCell(10),
    "ENT-003": numCell(50),
    "ENT-004": numCell(20),
    "ENT-005": numCell(5),
    "ENT-006": numCell(1),
    "ENT-007": numCell(7),
    "ENT-008": numCell(3),
    "ENT-009": numCell(50),
    "ENT-010": periodCell("purchased_period", null, "Purchased Period")
  },
  super_paid_user: {
    "ENT-001": numCell(1000),
    "ENT-002": numCell(20),
    "ENT-003": numCell(100),
    "ENT-004": numCell(50),
    "ENT-005": numCell(20),
    "ENT-006": numCell(1),
    "ENT-007": numCell(7),
    "ENT-008": numCell(6),
    "ENT-009": numCell(50),
    "ENT-010": periodCell("purchased_period", null, "Purchased Period")
  },
  enterprise_user: {
    "ENT-001": numCell(1500),
    "ENT-002": numCell(30),
    "ENT-003": numCell(200),
    "ENT-004": numCell(100),
    "ENT-005": numCell(30),
    "ENT-006": numCell(1),
    "ENT-007": numCell(21),
    "ENT-008": numCell(6),
    "ENT-009": numCell(50),
    "ENT-010": periodCell("purchased_period", null, "Purchased Period")
  },
  strategic_partner: {
    "ENT-001": numCell(1000),
    "ENT-002": numCell(20),
    "ENT-003": numCell(100),
    "ENT-004": numCell(50),
    "ENT-005": numCell(20),
    "ENT-006": numCell(1),
    "ENT-007": numCell(7),
    "ENT-008": numCell(6),
    "ENT-009": numCell(50),
    "ENT-010": periodCell("configurable", null, "Configurable")
  },
  revos_admin: {
    "ENT-001": numCell(1000),
    "ENT-002": numCell(20),
    "ENT-003": numCell(100),
    "ENT-004": numCell(50),
    "ENT-005": numCell(20),
    "ENT-006": numCell(1),
    "ENT-007": numCell(7),
    "ENT-008": numCell(15),
    "ENT-009": numCell(500),
    "ENT-010": periodCell("configurable", null, "Configurable")
  },
  super_admin: {
    "ENT-001": numCell(1000),
    "ENT-002": numCell(20),
    "ENT-003": numCell(100),
    "ENT-004": numCell(50),
    "ENT-005": numCell(20),
    "ENT-006": numCell(1),
    "ENT-007": numCell(7),
    "ENT-008": numCell(15),
    "ENT-009": numCell(500),
    "ENT-010": periodCell("configurable", null, "Configurable")
  }
};

const getPtTodayDateStr = (date: Date = new Date()): string => {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Los_Angeles",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
};

const getPtMonthStr = (date: Date = new Date()): string => {
  return getPtTodayDateStr(date).slice(0, 7);
};

const addDaysToPtDateStr = (baseDateStr: string, days: number): string => {
  const baseMs = Date.parse(`${baseDateStr}T00:00:00Z`);
  if (!Number.isFinite(baseMs)) return baseDateStr;
  const target = new Date(baseMs + Math.round(days) * 24 * 60 * 60 * 1000);
  return target.toISOString().slice(0, 10);
};

interface ResolvedRoleEntitlementDefaults {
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

const resolveRoleEntitlementDefaultsBackend = async (
  adminSupabase: any,
  rawRole: string,
  purchasedSeats = 1
): Promise<ResolvedRoleEntitlementDefaults> => {
  const role = VALID_REVOS_ROLES.has(String(rawRole || "").trim().toLowerCase())
    ? String(rawRole).trim().toLowerCase()
    : "free_user";
  const seats = Math.max(1, Math.round(Number(purchasedSeats) || 1));
  const scale = role === "enterprise_user" ? seats : 1;

  const canonicalCells = CANONICAL_ROLE_ENTITLEMENT_MATRIX[role] || CANONICAL_ROLE_ENTITLEMENT_MATRIX.free_user;
  const cellMap: Record<string, CanonicalEntitlementCell> = { ...canonicalCells };

  try {
    const { data: dbRows } = await adminSupabase
      .from("role_entitlement_matrix")
      .select("entitlement_id, numeric_value, period_mode, period_days, period_label")
      .eq("role", role);

    if (Array.isArray(dbRows) && dbRows.length > 0) {
      for (const row of dbRows) {
        if (!row?.entitlement_id) continue;
        cellMap[row.entitlement_id] = {
          numeric_value:
            row.numeric_value !== null && row.numeric_value !== undefined
              ? Number(row.numeric_value)
              : null,
          period_mode: (row.period_mode as ValidPeriodMode | null) || null,
          period_days:
            row.period_days !== null && row.period_days !== undefined
              ? Math.max(1, Math.round(Number(row.period_days)))
              : null,
          period_label: row.period_label ? String(row.period_label) : null
        };
      }
    }
  } catch {
    // Fallback gracefully to canonical defaults if matrix table is absent in mocks
  }

  const getNum = (id: string, fallback: number, seatScalable: boolean): number => {
    const raw = cellMap[id]?.numeric_value;
    const base = raw !== null && raw !== undefined && Number.isFinite(Number(raw)) ? Number(raw) : fallback;
    return Math.max(0, base) * (seatScalable ? scale : 1);
  };

  const period = cellMap["ENT-010"] || canonicalCells["ENT-010"];
  const validPeriodMode: ValidPeriodMode =
    period?.period_mode === "fixed_days" ||
    period?.period_mode === "purchased_period" ||
    period?.period_mode === "configurable"
      ? period.period_mode
      : "configurable";
  const validPeriodDays =
    validPeriodMode === "fixed_days" && period?.period_days && period.period_days > 0
      ? Math.round(period.period_days)
      : null;
  const validPeriodLabel =
    period?.period_label ||
    (validPeriodMode === "fixed_days"
      ? validPeriodDays === 7
        ? "One Week"
        : `${validPeriodDays || 7} Days`
      : validPeriodMode === "purchased_period"
        ? "Purchased Period"
        : "Configurable");

  const suggestedExpiration =
    validPeriodMode === "fixed_days" && validPeriodDays && validPeriodDays > 0
      ? addDaysToPtDateStr(getPtTodayDateStr(), validPeriodDays)
      : null;

  return {
    role,
    seats: role === "enterprise_user" ? seats : Math.max(1, Math.round(getNum("ENT-006", 1, false))),
    monthly_ai_credits: getNum("ENT-001", 100, true),
    gtmos_campaigns_quantity: Math.round(getNum("ENT-002", 1, true)),
    leads_quantity: Math.round(getNum("ENT-003", 5, true)),
    pipeline_opportunities_quantity: Math.round(getNum("ENT-004", 2, true)),
    ve_business_case_quantity: Math.round(getNum("ENT-005", 1, true)),
    user_seats: role === "enterprise_user" ? seats : Math.max(1, Math.round(getNum("ENT-006", 1, false))),
    data_retention_days: Math.max(1, Math.round(getNum("ENT-007", 7, false))),
    rpm_limit: Math.round(getNum("ENT-008", 1, false)),
    rpd_limit: Math.round(getNum("ENT-009", 20, false)),
    valid_period_mode: validPeriodMode,
    valid_period_days: validPeriodDays,
    valid_period_label: validPeriodLabel,
    suggested_expiration_date: suggestedExpiration
  };
};

const computeValidDays = (
  expirationDate: string | null | undefined,
  createdAt: string | null | undefined
): number | null => {
  if (!expirationDate) return null;
  const expStr = String(expirationDate).slice(0, 10);
  const regStr = createdAt ? getPtTodayDateStr(new Date(createdAt)) : getPtTodayDateStr();
  const expMs = Date.parse(`${expStr}T00:00:00Z`);
  const regMs = Date.parse(`${regStr}T00:00:00Z`);
  if (!Number.isFinite(expMs) || !Number.isFinite(regMs)) return null;
  return Math.round((expMs - regMs) / (24 * 60 * 60 * 1000));
};

const calculateMonthlyAiCreditUsage = (
  sub: any,
  creditDefs: any[],
  currentPtMonth: string
): {
  inputTokens: number;
  outputTokens: number;
  creditsConsumed: number;
  isStaleMonth: boolean;
} => {
  const isStaleMonth = Boolean(sub?.ai_credit_reset_month && sub.ai_credit_reset_month !== currentPtMonth);
  const inputTokens = isStaleMonth ? 0 : Math.max(0, Number(sub?.input_token_per_month || 0));
  const outputTokens = isStaleMonth ? 0 : Math.max(0, Number(sub?.output_token_per_month || 0));

  const activeDef = (creditDefs || []).find((d: any) => Number(d?.one_unit_credit_equivalent || 0) > 0);
  if (activeDef && (inputTokens > 0 || outputTokens > 0)) {
    const inPrice = Math.max(0, Number(activeDef.input_token_price_per_million || 0));
    const outPrice = Math.max(0, Number(activeDef.output_token_price_per_million || 0));
    const oneUnitEq = Number(activeDef.one_unit_credit_equivalent);
    const totalUsdCost = (inPrice * inputTokens) / 1_000_000 + (outPrice * outputTokens) / 1_000_000;
    const creditsConsumed = Number((totalUsdCost / oneUnitEq).toFixed(4));
    return { inputTokens, outputTokens, creditsConsumed, isStaleMonth };
  }

  return {
    inputTokens,
    outputTokens,
    creditsConsumed: isStaleMonth ? 0 : Number(Number(sub?.org_ai_credits_used || 0).toFixed(4)),
    isStaleMonth
  };
};

const isCreatedPipeSource = (opp: any): boolean => {
  if (!opp) return false;
  const meta = (opp.metadata as Record<string, any> | undefined) || {};
  const pipeId = String(opp.pipeline_id || "").trim();
  const oppId = String(opp.opportunity_id || "").trim();
  const leadId = String(opp.lead_id || "").trim();
  return (
    String(opp.source || "").trim().toLowerCase() === "created" ||
    opp.source_system === "RevOS_Pipeline_Direct_Creation" ||
    meta.creation_origin === "RevOS_Pipeline_Direct_Creation" ||
    String(meta.source || "").trim().toLowerCase() === "created" ||
    (pipeId.startsWith("PIPE_DIRECT_") && !oppId && !leadId)
  );
};

const isSyntheticShadowPipe = (opp: any): boolean => {
  if (!opp || isCreatedPipeSource(opp)) return false;
  const oppId = String(opp.opportunity_id || "").trim();
  const leadId = String(opp.lead_id || "").trim();
  const pipeId = String(opp.pipeline_id || "").trim();
  const pointsToPipe =
    oppId.startsWith("PIPE_") || leadId.startsWith("PIPE_") || pipeId.startsWith("PIPE_PIPEDIRE_");
  if (!pointsToPipe) return false;
  const isDirectPointer =
    oppId.startsWith("PIPE_DIRECT_") ||
    leadId.startsWith("PIPE_DIRECT_") ||
    pipeId.startsWith("PIPE_PIPEDIRE_");
  const isSyntheticCopy =
    String(opp.customer_name || "").trim() === "Enterprise Customer" &&
    String(opp.opportunity_name || "").trim() === "Enterprise Customer Opportunity" &&
    opp.source_system === "RevOS_Opportunity_Qualification";
  return isDirectPointer || isSyntheticCopy;
};

const isClosedPipeDeal = (stage?: string | null, lifecycle?: string | null): boolean => {
  const s = String(stage || "").trim();
  const l = String(lifecycle || "").trim();
  return l === "CLOSED_WON" || l === "CLOSED_LOST" || s === "Closed Won" || s === "Closed Lost";
};

const resolvePipeCanvasColumn = (stage?: string | null, lifecycle?: string | null): string => {
  if (isClosedPipeDeal(stage, lifecycle)) return "Closed";
  const s = String(stage || "").trim();
  if (s === "Negotiation" || s === "Commit") return "Negotiation/Commit";
  if (s === "Proposal" || s === "Proposal & Negotiation" || s === "Evaluation") {
    return "Proposal/Evaluation";
  }
  return "Initial Pipeline";
};

const isCreatedPipeReady = (pipe: any, hasAssessment: boolean, handoverRow: any): boolean => {
  if (hasAssessment) return true;
  if (!handoverRow) return true;
  if (handoverRow.summary_status === "READY") return true;
  if (
    handoverRow.initial_opportunity_context_summary?.summary_sections ||
    handoverRow.padif_package?.initial_opportunity_context_summary?.summary_sections
  ) {
    return true;
  }
  if (
    handoverRow.summary_status === "NOT_GENERATED" ||
    handoverRow.summary_status === "GENERATING" ||
    handoverRow.summary_status === "FAILED"
  ) {
    return false;
  }
  return true;
};

interface EngineQuantitiesDatasets {
  strategies: any[];
  leads: any[];
  opps: any[];
  sqlPromos: any[];
  mqlPromos: any[];
  pipes: any[];
  assessments: any[];
  handovers: any[];
  mqlResults: any[];
  veBusinessCases: any[];
}

const safeFetchRows = async (queryPromise: Promise<any>): Promise<any[]> => {
  try {
    const res = await queryPromise;
    return Array.isArray(res?.data) ? res.data : [];
  } catch {
    return [];
  }
};

const fetchEngineQuantitiesDatasets = async (
  adminSupabase: any,
  orgId?: string | null
): Promise<EngineQuantitiesDatasets> => {
  const withOrgFilter = (table: string, cols: string) => {
    const q = adminSupabase.from(table).select(cols);
    return orgId ? q.eq("org_id", orgId) : q;
  };

  const [strategies, leads, opps, sqlPromos, mqlPromos, pipes, assessments, handovers, mqlResults, veBusinessCases] =
    await Promise.all([
      safeFetchRows(withOrgFilter("revos_gtmos_strategies", "id, org_id, creator_id")),
      safeFetchRows(withOrgFilter("mql_leads", "id, org_id, created_by, status")),
      safeFetchRows(withOrgFilter("opportunities", "id, org_id, created_by, mql_reference_id")),
      safeFetchRows(adminSupabase.from("sql_opportunity_promotions").select("lead_id, opportunity_id")),
      safeFetchRows(adminSupabase.from("mql_sql_promotions").select("lead_id, opportunity_id")),
      safeFetchRows(
        withOrgFilter(
          "pipeline_opportunities",
          "pipeline_id, org_id, created_by, opportunity_id, lead_id, source, source_system, metadata, customer_name, opportunity_name, pipeline_stage, lifecycle_status, created_at"
        )
      ),
      safeFetchRows(adminSupabase.from("pipeline_assessments").select("pipeline_id")),
      safeFetchRows(
        adminSupabase
          .from("pipeline_opportunity_handover_details")
          .select("pipeline_id, summary_status, initial_opportunity_context_summary, padif_package")
      ),
      safeFetchRows(adminSupabase.from("mql_qualification_results").select("lead_id, recommendations")),
      safeFetchRows(withOrgFilter("ve_business_cases", "id, org_id, created_by"))
    ]);

  return { strategies, leads, opps, sqlPromos, mqlPromos, pipes, assessments, handovers, mqlResults, veBusinessCases };
};

const computeEngineQuantitiesUsedForScope = (
  ds: EngineQuantitiesDatasets,
  scope: { orgId?: string | null; userId?: string | null }
): {
  gtmos_campaigns_quantity_used: number;
  leads_quantity_used: number;
  pipeline_opportunities_quantity_used: number;
  ve_business_case_quantity_used: number;
  lead_canvas_columns: {
    lead_count: number;
    mql_count: number;
    sql_count: number;
    opportunity_count: number;
  };
} => {
  const orgId = scope.orgId || null;
  const userId = scope.userId || null;
  if (!orgId && !userId) {
    return {
      gtmos_campaigns_quantity_used: 0,
      leads_quantity_used: 0,
      pipeline_opportunities_quantity_used: 0,
      ve_business_case_quantity_used: 0,
      lead_canvas_columns: {
        lead_count: 0,
        mql_count: 0,
        sql_count: 0,
        opportunity_count: 0
      }
    };
  }

  const matchesScope = (row: any, ownerField: "created_by" | "creator_id" = "created_by") =>
    orgId ? row?.org_id === orgId : Boolean(userId && row?.[ownerField] === userId);

  const scopedStrategies = ds.strategies.filter((s) => matchesScope(s, "creator_id"));
  const scopedVeBusinessCases = (ds.veBusinessCases || []).filter((bc) => matchesScope(bc, "created_by"));
  const scopedLeads = ds.leads.filter((l) => matchesScope(l, "created_by"));
  const scopedOpps = ds.opps.filter((o) => matchesScope(o, "created_by"));
  const scopedPipes = ds.pipes
    .filter((p) => matchesScope(p, "created_by") && !isSyntheticShadowPipe(p))
    .sort(
      (a, b) =>
        new Date(b?.created_at || 0).getTime() - new Date(a?.created_at || 0).getTime()
    );

  const assessmentPipeSet = new Set<string>(
    ds.assessments.map((a) => String(a?.pipeline_id || "")).filter(Boolean)
  );
  const handoverByPipeId = new Map<string, any>();
  for (const h of ds.handovers) {
    if (h?.pipeline_id) handoverByPipeId.set(String(h.pipeline_id), h);
  }

  const promoLeadByOppId = new Map<string, string>();
  const promoOppByLeadId = new Map<string, string>();
  const promoLeadIds = new Set<string>();
  for (const p of ds.sqlPromos) {
    if (p?.lead_id) promoLeadIds.add(String(p.lead_id));
    if (p?.opportunity_id && p?.lead_id) {
      promoLeadByOppId.set(String(p.opportunity_id), String(p.lead_id));
      promoOppByLeadId.set(String(p.lead_id), String(p.opportunity_id));
    }
  }
  const mqlPromoLeadByOppId = new Map<string, string>();
  const mqlPromoOppByLeadId = new Map<string, string>();
  for (const p of ds.mqlPromos) {
    if (p?.opportunity_id && p?.lead_id) {
      mqlPromoLeadByOppId.set(String(p.opportunity_id), String(p.lead_id));
      mqlPromoOppByLeadId.set(String(p.lead_id), String(p.opportunity_id));
    }
  }

  const oppColLeadIds = new Set<string>();
  const leadById = new Map<string, any>();
  for (const l of scopedLeads) {
    if (!l?.id) continue;
    const lid = String(l.id);
    leadById.set(lid, l);
    if (promoLeadIds.has(lid) || l.status === "Opportunity" || l.is_opportunity === true) {
      oppColLeadIds.add(lid);
    }
  }

  const pipeByKey = new Map<string, any>();
  const registerPipe = (key: string | undefined | null, candidate: any) => {
    if (!key) return;
    const k = String(key);
    const existing = pipeByKey.get(k);
    const existingAssessed = existing ? assessmentPipeSet.has(String(existing.pipeline_id)) : false;
    const candidateAssessed = assessmentPipeSet.has(String(candidate.pipeline_id));
    if (!existing || (!existingAssessed && candidateAssessed)) {
      pipeByKey.set(k, candidate);
    }
  };
  for (const p of scopedPipes) {
    registerPipe(p.pipeline_id, p);
    registerPipe(p.opportunity_id, p);
    registerPipe(p.lead_id, p);
  }

  const seenIds = new Set<string>();
  const seenItemIds = new Set<string>();
  const seenPipeIds = new Set<string>();
  let activeDealsCount = 0;

  const markMatchingPipesSeen = (oppId?: string | null, leadId?: string | null) => {
    for (const p of scopedPipes) {
      if (
        (oppId && (p.opportunity_id === oppId || p.pipeline_id === oppId)) ||
        (leadId && p.lead_id === leadId)
      ) {
        seenPipeIds.add(String(p.pipeline_id));
      }
    }
  };

  for (const opp of scopedOpps) {
    if (!opp?.id) continue;
    const oid = String(opp.id);
    if (seenItemIds.has(oid)) continue;
    const resolvedLeadId =
      opp.mql_reference_id || promoLeadByOppId.get(oid) || mqlPromoLeadByOppId.get(oid) || null;
    const linkedPipe =
      pipeByKey.get(oid) || (resolvedLeadId ? pipeByKey.get(String(resolvedLeadId)) : undefined);
    const isInOppCol = Boolean(resolvedLeadId && oppColLeadIds.has(String(resolvedLeadId)));
    if (!isInOppCol && !linkedPipe) continue;

    const stage = linkedPipe?.pipeline_stage;
    const lifecycle = linkedPipe?.lifecycle_status;
    if (resolvePipeCanvasColumn(stage, lifecycle) === "Initial Pipeline" && !isInOppCol) {
      continue;
    }

    seenIds.add(oid);
    seenItemIds.add(oid);
    if (resolvedLeadId) seenIds.add(String(resolvedLeadId));
    if (linkedPipe?.pipeline_id) seenPipeIds.add(String(linkedPipe.pipeline_id));
    markMatchingPipesSeen(oid, resolvedLeadId);

    if (!isClosedPipeDeal(stage, lifecycle)) {
      activeDealsCount += 1;
    }
  }

  for (const lid of oppColLeadIds) {
    if (seenIds.has(lid) || !leadById.has(lid)) continue;
    const promoOppId = promoOppByLeadId.get(lid) || mqlPromoOppByLeadId.get(lid);
    const linkedPipe = pipeByKey.get(lid) || (promoOppId ? pipeByKey.get(promoOppId) : undefined);
    const resolvedItemId = String(linkedPipe?.opportunity_id || promoOppId || lid);
    if (seenItemIds.has(resolvedItemId) || seenItemIds.has(lid)) {
      markMatchingPipesSeen(linkedPipe?.opportunity_id || promoOppId, lid);
      continue;
    }
    seenIds.add(lid);
    seenItemIds.add(resolvedItemId);
    if (linkedPipe?.pipeline_id) seenPipeIds.add(String(linkedPipe.pipeline_id));
    markMatchingPipesSeen(linkedPipe?.opportunity_id || promoOppId, lid);

    if (!isClosedPipeDeal(linkedPipe?.pipeline_stage, linkedPipe?.lifecycle_status)) {
      activeDealsCount += 1;
    }
  }

  for (const p of scopedPipes) {
    const pid = String(p.pipeline_id || "");
    const isCreated = isCreatedPipeSource(p);
    const candidateId = isCreated ? pid : String(p.opportunity_id || pid);
    const resolvedLeadId =
      p.lead_id ||
      (p.opportunity_id
        ? promoLeadByOppId.get(String(p.opportunity_id)) ||
          mqlPromoLeadByOppId.get(String(p.opportunity_id))
        : undefined);

    if (
      seenPipeIds.has(pid) ||
      seenItemIds.has(candidateId) ||
      (resolvedLeadId && seenIds.has(String(resolvedLeadId)))
    ) {
      continue;
    }

    const isInOppCol = Boolean(resolvedLeadId && oppColLeadIds.has(String(resolvedLeadId)));
    if (isCreated) {
      if (!isCreatedPipeReady(p, assessmentPipeSet.has(pid), handoverByPipeId.get(pid))) {
        continue;
      }
    } else if (
      resolvePipeCanvasColumn(p.pipeline_stage, p.lifecycle_status) === "Initial Pipeline" &&
      !isInOppCol
    ) {
      continue;
    }

    seenItemIds.add(candidateId);
    seenPipeIds.add(pid);
    markMatchingPipesSeen(p.opportunity_id, resolvedLeadId);

    if (!isClosedPipeDeal(p.pipeline_stage, p.lifecycle_status)) {
      activeDealsCount += 1;
    }
  }

  const handoverLeadIds = new Set<string>();
  for (const r of ds.mqlResults || []) {
    const rec = r?.recommendations;
    if (
      rec?.handover_ticket?.is_handed_over === true ||
      rec?.handover_ticket?.handed_over_at ||
      rec?.is_handed_over === "true" ||
      rec?.is_handed_over === true
    ) {
      if (r?.lead_id) handoverLeadIds.add(String(r.lead_id));
    }
  }

  const sqlPromoLeadIds = new Set<string>();
  for (const p of ds.mqlPromos || []) {
    if (p?.lead_id) sqlPromoLeadIds.add(String(p.lead_id));
  }

  const leadColCount = scopedLeads.length;
  let mqlColCount = 0;
  let sqlColCount = 0;
  let oppColCount = 0;

  for (const l of scopedLeads) {
    const lid = String(l?.id || "");
    if (!lid) continue;
    if (handoverLeadIds.has(lid) || l.handover_status === "Handover to Sales") {
      mqlColCount++;
    }
    if (l.status === "SQL" || sqlPromoLeadIds.has(lid)) {
      sqlColCount++;
    }
    if (oppColLeadIds.has(lid) || l.status === "Opportunity" || l.is_opportunity === true) {
      oppColCount++;
    }
  }

  const maxLeadCount = Math.max(leadColCount, mqlColCount, sqlColCount, oppColCount);

  return {
    gtmos_campaigns_quantity_used: scopedStrategies.length,
    leads_quantity_used: maxLeadCount,
    pipeline_opportunities_quantity_used: activeDealsCount,
    ve_business_case_quantity_used: scopedVeBusinessCases.length,
    lead_canvas_columns: {
      lead_count: leadColCount,
      mql_count: mqlColCount,
      sql_count: sqlColCount,
      opportunity_count: oppColCount,
      max_count: maxLeadCount,
      active_deals_count: activeDealsCount
    }
  };
};

const isBootstrapSuperAdminEmail = (email: string | null | undefined): boolean => {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  const configuredEnv = getEnv("BOOTSTRAP_SUPER_ADMIN_EMAILS")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const bootstrapList =
    configuredEnv.length > 0
      ? configuredEnv
      : ["paul.zy.wang@gmail.com", "paul.zy.wang@hotmail.com", "super.admin@revos.io", "paul@revos.io"];
  return bootstrapList.includes(clean);
};

const sanitizeRole = (rawRole: unknown, fallback = "free_user"): string => {
  const candidate = String(rawRole || "")
    .trim()
    .toLowerCase();
  return VALID_REVOS_ROLES.has(candidate) ? candidate : fallback;
};

const extractBearerToken = (req: Request): string => {
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  return authHeader.replace(/^Bearer\s+/i, "").trim();
};

const ENGINE_FEATURE_KEYS = [
  "gtmos",
  "lead_qualification",
  "pipeline_assessment",
  "revenue_intelligence",
  "value_engineering"
] as const;

const isEngineFeatureKey = (key: string): boolean =>
  (ENGINE_FEATURE_KEYS as readonly string[]).includes(key);

const recordAuthAudit = async (
  adminSupabase: any,
  entry: {
    actorUserId?: string | null;
    targetUserId?: string | null;
    action: string;
    details?: Record<string, unknown>;
  }
) => {
  try {
    await adminSupabase.from("revos_auth_audit_logs").insert({
      actor_user_id: entry.actorUserId || null,
      target_user_id: entry.targetUserId || null,
      action: entry.action,
      details: entry.details || {}
    });
  } catch {
    // Do not fail auth workflow if audit table is unmigrated
  }
};

const recordOrgAudit = async (
  adminSupabase: any,
  entry: {
    organizationId: string;
    actorUserId?: string | null;
    actorMembershipId?: string | null;
    eventType: string;
    resourceType: string;
    resourceId?: string | null;
    beforeData?: Record<string, unknown> | null;
    afterData?: Record<string, unknown> | null;
    metadata?: Record<string, unknown>;
  }
) => {
  try {
    await adminSupabase.from("organization_audit_events").insert({
      organization_id: entry.organizationId,
      actor_user_id: entry.actorUserId || null,
      actor_membership_id: entry.actorMembershipId || null,
      event_type: entry.eventType,
      resource_type: entry.resourceType,
      resource_id: entry.resourceId || null,
      before_data: entry.beforeData || null,
      after_data: entry.afterData || null,
      metadata: entry.metadata || {}
    });
  } catch {
    // Non-blocking if org audit table is absent in isolated mocks
  }
};

const resolvePlatformRetentionDefault = async (adminSupabase: any): Promise<number> => {
  try {
    const { data } = await adminSupabase
      .from("platform_entitlement_settings")
      .select("default_expiration_retention_days")
      .eq("setting_key", "global_defaults")
      .maybeSingle();
    const val = Number(data?.default_expiration_retention_days ?? 7);
    return Number.isFinite(val) && val >= 1 ? Math.round(val) : 7;
  } catch {
    return 7;
  }
};

const seedDefaultOrgEntitlements = async (
  adminSupabase: any,
  params: {
    organizationId: string;
    orgType: "Personal" | "Enterprise";
    ownerUserId?: string | null;
    membershipId?: string | null;
    isOwner?: boolean;
    retentionDays?: number;
    purchasedLicenses?: number;
    planCode?: string;
    planName?: string;
    rpmLimit?: number;
    rpdLimit?: number;
    aiCreditPool?: number;
    gtmosCampaignsQuantity?: number;
    leadsQuantity?: number;
    pipelineOpportunitiesQuantity?: number;
    veBusinessCaseQuantity?: number;
    expiresAt?: string | null;
    validPeriodMode?: ValidPeriodMode;
    validDays?: number | null;
    enabledEngines?: Record<string, boolean>;
  }
) => {
  const retention = Math.max(1, Math.round(params.retentionDays ?? 7));
  const purchasedLicenses =
    params.purchasedLicenses !== undefined
      ? Math.max(1, Math.round(params.purchasedLicenses))
      : 1;

  try {
    await adminSupabase.from("organization_subscriptions").upsert(
      {
        organization_id: params.organizationId,
        plan_code:
          params.planCode ||
          (params.orgType === "Enterprise" ? "enterprise_standard" : "personal_free"),
        plan_name:
          params.planName ||
          (params.orgType === "Enterprise" ? "Enterprise Standard" : "Personal Workspace"),
        status: "active",
        purchased_licenses: purchasedLicenses,
        retention_days: retention,
        org_rpm_limit: params.rpmLimit ?? DEFAULT_LIMITS.rpm_limit,
        org_rpd_limit: params.rpdLimit ?? DEFAULT_LIMITS.rpd_limit,
        org_ai_credit_pool:
          params.aiCreditPool ?? (params.orgType === "Enterprise" ? 1500 : DEFAULT_LIMITS.ai_credit_monthly_limit),
        gtmos_campaigns_quantity:
          params.gtmosCampaignsQuantity ?? (params.orgType === "Enterprise" ? 30 : DEFAULT_LIMITS.gtmos_campaigns_quantity),
        leads_quantity:
          params.leadsQuantity ?? (params.orgType === "Enterprise" ? 200 : DEFAULT_LIMITS.leads_quantity),
        pipeline_opportunities_quantity:
          params.pipelineOpportunitiesQuantity ??
          (params.orgType === "Enterprise" ? 100 : DEFAULT_LIMITS.pipeline_opportunities_quantity),
        ve_business_case_quantity:
          params.veBusinessCaseQuantity ?? (params.orgType === "Enterprise" ? 30 : DEFAULT_LIMITS.ve_business_case_quantity),
        expires_at: params.expiresAt ?? null,
        valid_period_mode: params.validPeriodMode ?? (params.orgType === "Enterprise" ? "purchased_period" : "configurable"),
        valid_days: params.validDays ?? (params.expiresAt ? computeValidDays(params.expiresAt, new Date().toISOString()) : null),
        created_by: params.ownerUserId || null,
        updated_at: new Date().toISOString()
      },
      { onConflict: "organization_id" }
    );

    for (const eng of ENGINE_FEATURE_KEYS) {
      const enabled =
        params.enabledEngines && eng in params.enabledEngines
          ? Boolean(params.enabledEngines[eng])
          : true;
      await adminSupabase.from("organization_engine_entitlements").upsert(
        {
          organization_id: params.organizationId,
          engine_key: eng,
          is_enabled: enabled,
          granted_by: params.ownerUserId || null,
          updated_at: new Date().toISOString()
        },
        { onConflict: "organization_id,engine_key" }
      );
    }

    if (params.membershipId) {
      await adminSupabase.from("membership_reporting_closure").upsert(
        {
          organization_id: params.organizationId,
          ancestor_membership_id: params.membershipId,
          descendant_membership_id: params.membershipId,
          depth: 0
        },
        { onConflict: "organization_id,ancestor_membership_id,descendant_membership_id" }
      );

      const targetRoleKey = params.isOwner ? "org_owner" : "member";
      const { data: roleTemplate } = await adminSupabase
        .from("organization_roles")
        .select("id")
        .is("organization_id", null)
        .eq("role_key", targetRoleKey)
        .maybeSingle();

      if (roleTemplate?.id) {
        await adminSupabase.from("membership_role_assignments").upsert(
          {
            organization_id: params.organizationId,
            membership_id: params.membershipId,
            role_id: roleTemplate.id
          },
          { onConflict: "organization_id,membership_id,role_id" }
        );
      }

      if (params.orgType === "Enterprise") {
        await adminSupabase.from("membership_license_allocations").upsert(
          {
            organization_id: params.organizationId,
            membership_id: params.membershipId,
            license_type: "revos_seat",
            status: "active",
            allocated_by: params.ownerUserId || null,
            allocated_at: new Date().toISOString(),
            revoked_at: null
          },
          { onConflict: "organization_id,membership_id,license_type" }
        );
      }
    }
  } catch {
    // Non-blocking if Phase 1/2 governance tables are mocked out in legacy unit tests
  }
};

/**
 * Ensures profiles, organizations, organization_memberships, and revos_profiles exist
 * strictly under backend authority.
 */
const ensureBackendProvisionedUser = async (
  adminSupabase: any,
  params: {
    userId: string;
    email: string;
    fullName?: string;
    roleOverride?: string;
    organizationType?: "Personal" | "Enterprise";
    orgId?: string | null;
    organizationName?: string;
    isActive?: boolean;
    accountStatus?: "active" | "suspended" | "expired" | "terminated";
    rpmLimit?: number;
    rpdLimit?: number;
    aiCreditMonthlyLimit?: number;
    gtmosCampaignsQuantity?: number;
    leadsQuantity?: number;
    pipelineOpportunitiesQuantity?: number;
    veBusinessCaseQuantity?: number;
    dataRetentionDays?: number;
    expirationDate?: string | null;
    invitedBy?: string | null;
    allowBootstrapAdmin?: boolean;
  }
) => {
  const { userId, email } = params;
  const { data: existingProfile } = await adminSupabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  const { data: existingRevos } = await adminSupabase
    .from("revos_profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  const derivedBootstrapRole =
    params.allowBootstrapAdmin && isBootstrapSuperAdminEmail(email) ? "super_admin" : "free_user";

  const effectiveRole = sanitizeRole(
    params.roleOverride || existingRevos?.role || existingProfile?.role || derivedBootstrapRole
  );
  const roleDefaults = await resolveRoleEntitlementDefaultsBackend(adminSupabase, effectiveRole, 1);
  const cleanFullName =
    params.fullName !== undefined
      ? params.fullName.trim()
      : existingProfile?.full_name || email.split("@")[0];

  const effectiveRpm = params.rpmLimit ?? roleDefaults.rpm_limit;
  const effectiveRpd = params.rpdLimit ?? roleDefaults.rpd_limit;
  const effectiveAiCredits = params.aiCreditMonthlyLimit ?? roleDefaults.monthly_ai_credits;
  const effectiveGtmos = params.gtmosCampaignsQuantity ?? roleDefaults.gtmos_campaigns_quantity;
  const effectiveLeads = params.leadsQuantity ?? roleDefaults.leads_quantity;
  const effectivePipeline = params.pipelineOpportunitiesQuantity ?? roleDefaults.pipeline_opportunities_quantity;
  const effectiveVe = params.veBusinessCaseQuantity ?? roleDefaults.ve_business_case_quantity;
  const effectiveRetention = params.dataRetentionDays ?? roleDefaults.data_retention_days;
  const effectiveExpiration =
    params.expirationDate !== undefined ? params.expirationDate : roleDefaults.suggested_expiration_date;
  const effectiveValidDays = computeValidDays(
    effectiveExpiration,
    existingProfile?.created_at || new Date().toISOString()
  );

  if (!existingProfile) {
    await adminSupabase.from("profiles").upsert(
      {
        id: userId,
        email,
        full_name: cleanFullName,
        role: effectiveRole,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      { onConflict: "id" }
    );
  }

  let resolvedOrgId: string | null = params.orgId || existingRevos?.org_id || null;
  const orgType: "Personal" | "Enterprise" =
    params.organizationType ||
    (existingRevos?.organization_type === "Enterprise" ? "Enterprise" : "Personal");

  let createdNewOrg = false;
  if (!resolvedOrgId) {
    const { data: existingMembership } = await adminSupabase
      .from("organization_memberships")
      .select("organization_id")
      .eq("user_id", userId)
      .neq("status", "removed")
      .limit(1)
      .maybeSingle();

    if (existingMembership?.organization_id) {
      resolvedOrgId = existingMembership.organization_id;
    } else {
      const workspaceName =
        params.organizationName?.trim() || `${cleanFullName || email.split("@")[0]} Workspace`;
      const { data: createdOrg } = await adminSupabase
        .from("organizations")
        .insert({
          name: workspaceName,
          org_type: orgType,
          status: "active",
          owner_user_id: userId,
          retention_days: effectiveRetention
        })
        .select("id")
        .single();
      if (createdOrg?.id) {
        resolvedOrgId = createdOrg.id;
        createdNewOrg = true;
      }
    }
  }

  let resolvedMembershipId: string | null = null;
  if (resolvedOrgId) {
    const { data: memRow } = await adminSupabase
      .from("organization_memberships")
      .upsert(
        {
          organization_id: resolvedOrgId,
          user_id: userId,
          membership_role: params.invitedBy ? "member" : "owner",
          status: "active",
          invited_by: params.invitedBy || null
        },
        { onConflict: "organization_id,user_id" }
      )
      .select("id")
      .maybeSingle();
    resolvedMembershipId = memRow?.id || null;

    if (createdNewOrg) {
      await seedDefaultOrgEntitlements(adminSupabase, {
        organizationId: resolvedOrgId,
        orgType,
        ownerUserId: params.invitedBy || userId,
        membershipId: resolvedMembershipId,
        isOwner: !params.invitedBy,
        retentionDays: effectiveRetention,
        purchasedLicenses: roleDefaults.user_seats,
        rpmLimit: effectiveRpm,
        rpdLimit: effectiveRpd,
        aiCreditPool: effectiveAiCredits,
        gtmosCampaignsQuantity: effectiveGtmos,
        leadsQuantity: effectiveLeads,
        pipelineOpportunitiesQuantity: effectivePipeline,
        veBusinessCaseQuantity: effectiveVe,
        expiresAt: effectiveExpiration,
        validPeriodMode: roleDefaults.valid_period_mode,
        validDays: effectiveValidDays
      });
    } else if (orgType === "Enterprise" && resolvedMembershipId) {
      await adminSupabase.from("membership_license_allocations").upsert(
        {
          organization_id: resolvedOrgId,
          membership_id: resolvedMembershipId,
          license_type: "revos_seat",
          status: "active",
          allocated_by: params.invitedBy || userId,
          allocated_at: new Date().toISOString(),
          revoked_at: null
        },
        { onConflict: "organization_id,membership_id,license_type" }
      );
    }
  }

  if (!existingRevos) {
    await adminSupabase.from("revos_profiles").upsert(
      {
        id: userId,
        org_id: resolvedOrgId,
        role: effectiveRole,
        is_active: params.isActive !== undefined ? params.isActive : true,
        account_status: params.accountStatus || "active",
        api_usage_quota: effectiveRpd,
        rpm_limit: effectiveRpm,
        rpd_limit: effectiveRpd,
        ai_credit_monthly_limit: effectiveAiCredits,
        gtmos_campaigns_quantity: effectiveGtmos,
        leads_quantity: effectiveLeads,
        pipeline_opportunities_quantity: effectivePipeline,
        ve_business_case_quantity: effectiveVe,
        data_retention_days: effectiveRetention,
        valid_days: effectiveValidDays,
        organization_type: orgType,
        expiration_date: effectiveExpiration,
        updated_at: new Date().toISOString()
      },
      { onConflict: "id" }
    );
  }

  const { data: finalProfile } = await adminSupabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  const { data: finalRevos } = await adminSupabase
    .from("revos_profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  return {
    profile: finalProfile,
    revosProfile: finalRevos,
    orgId: resolvedOrgId
  };
};

const verifyUserAccessBackend = async (
  adminSupabase: any,
  userId: string,
  featureKey?: string,
  organizationId?: string | null
) => {
  const requestedOrgId = organizationId ? String(organizationId).trim() : null;

  if (typeof adminSupabase.rpc === "function" && featureKey) {
    try {
      const { data, error } = await adminSupabase.rpc("verify_revos_authorization", {
        p_user_id: userId,
        p_feature_key: featureKey,
        ...(requestedOrgId ? { p_organization_id: requestedOrgId } : {})
      });
      if (!error && data && typeof data === "object" && "authorized" in data) {
        return data;
      }
    } catch {
      // Fallback to direct evaluation if RPC is not yet deployed
    }
  }

  const [{ data: profile }, { data: revosProfile }, { data: overrides }] = await Promise.all([
    adminSupabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    adminSupabase.from("revos_profiles").select("*").eq("id", userId).maybeSingle(),
    adminSupabase.from("user_entitlements").select("*").eq("user_id", userId)
  ]);

  const role = sanitizeRole(revosProfile?.role || profile?.role || "free_user", "guest");
  const accountStatus = String(revosProfile?.account_status || "active");
  const isActive = revosProfile ? revosProfile.is_active !== false : true;
  const expirationDate = revosProfile?.expiration_date
    ? String(revosProfile.expiration_date).slice(0, 10)
    : null;
  const ptToday = getPtTodayDateStr();
  const isExpired = Boolean(
    accountStatus === "expired" || (expirationDate && ptToday > expirationDate)
  );

  if (revosProfile?.terminated_at || accountStatus === "terminated") {
    return {
      authorized: false,
      http_status: 403,
      code: "ACCOUNT_TERMINATED",
      message: "This account has been terminated."
    };
  }
  if (accountStatus === "suspended") {
    return {
      authorized: false,
      http_status: 403,
      code: "ACCOUNT_SUSPENDED",
      message: "This account has been suspended by an administrator."
    };
  }
  if (!isActive) {
    return {
      authorized: false,
      http_status: 403,
      code: "LICENSE_INACTIVE",
      limit_type: "license",
      message: "RevOS License Active is disabled for this account."
    };
  }
  if (isExpired) {
    return {
      authorized: false,
      http_status: 403,
      code: "LICENSE_EXPIRED",
      limit_type: "expiration_date",
      expiration_date: expirationDate,
      message: `Your RevOS license expired on ${expirationDate}.`
    };
  }

  const targetOrgId = requestedOrgId || revosProfile?.org_id || null;
  const cleanKey = featureKey ? featureKey.replace(/^feature\./, "").trim().toLowerCase() : "";
  const isEngine = Boolean(cleanKey && isEngineFeatureKey(cleanKey));
  let resolvedOrgType: string = revosProfile?.organization_type || "Personal";
  let resolvedMembership: any = null;
  let licenseAllocated = true;
  let disabledOrgEngines = new Set<string>();

  if (targetOrgId) {
    const [{ data: org }, { data: membership }, { data: sub }, { data: orgEngines }, { data: orgLicenses }] =
      await Promise.all([
        adminSupabase
          .from("organizations")
          .select("id, name, org_type, status")
          .eq("id", targetOrgId)
          .maybeSingle(),
        adminSupabase
          .from("organization_memberships")
          .select("id, status, membership_role, organizational_unit_id")
          .eq("organization_id", targetOrgId)
          .eq("user_id", userId)
          .maybeSingle(),
        adminSupabase
          .from("organization_subscriptions")
          .select("status, expires_at, purchased_licenses")
          .eq("organization_id", targetOrgId)
          .maybeSingle(),
        adminSupabase
          .from("organization_engine_entitlements")
          .select("engine_key, is_enabled")
          .eq("organization_id", targetOrgId),
        adminSupabase
          .from("membership_license_allocations")
          .select("membership_id, status")
          .eq("organization_id", targetOrgId)
      ]);

    if (requestedOrgId && (!org || !membership)) {
      return {
        authorized: false,
        http_status: 403,
        code: "ORGANIZATION_ACCESS_DENIED",
        message: "You do not belong to the requested organization."
      };
    }

    if (org) {
      resolvedOrgType = org.org_type || resolvedOrgType;
    }
    resolvedMembership = membership || null;

    if (org && ["suspended", "expired", "closed", "terminated"].includes(org.status)) {
      return {
        authorized: false,
        http_status: 403,
        code: "ORG_MEMBERSHIP_INACTIVE",
        message: "Organization workspace is suspended or inactive."
      };
    }
    if (org && org.status === "pending_setup" && isEngine) {
      return {
        authorized: false,
        http_status: 403,
        code: "ORGANIZATION_PENDING_SETUP",
        message: "Organization setup must be completed before accessing engines."
      };
    }
    if (membership && !["active", "invited"].includes(membership.status)) {
      return {
        authorized: false,
        http_status: 403,
        code: "ORG_MEMBERSHIP_INACTIVE",
        message: "Organization membership is inactive or removed."
      };
    }
    if (isEngine && membership && membership.status === "invited") {
      return {
        authorized: false,
        http_status: 403,
        code: "ORG_MEMBERSHIP_INACTIVE",
        message: "Please activate your organization membership before accessing engines."
      };
    }

    if (
      sub &&
      (["suspended", "expired", "canceled"].includes(sub.status) ||
        (sub.expires_at && ptToday > String(sub.expires_at).slice(0, 10)))
    ) {
      if (isEngine) {
        return {
          authorized: false,
          http_status: 403,
          code: "SUBSCRIPTION_INACTIVE",
          message: "Your organization subscription is suspended or expired."
        };
      }
    }

    if (Array.isArray(orgEngines)) {
      for (const row of orgEngines) {
        if (row.is_enabled === false) {
          disabledOrgEngines.add(String(row.engine_key).toLowerCase());
        }
      }
    }

    if (isEngine && disabledOrgEngines.has(cleanKey)) {
      return {
        authorized: false,
        http_status: 403,
        code: "ENGINE_ENTITLEMENT_DENIED",
        feature: cleanKey,
        message: `The "${cleanKey}" engine is not enabled for this organization subscription.`
      };
    }

    if (resolvedOrgType === "Enterprise" && membership) {
      const hasAnyTracking =
        Boolean(sub) || (Array.isArray(orgLicenses) && orgLicenses.length > 0);
      if (hasAnyTracking) {
        licenseAllocated = (orgLicenses || []).some(
          (l: any) => l.membership_id === membership.id && l.status === "active"
        );
        if (isEngine && !licenseAllocated) {
          return {
            authorized: false,
            http_status: 403,
            code: "LICENSE_REQUIRED",
            feature: cleanKey,
            message: "An active organization seat license is required to access this engine."
          };
        }
      }
    }
  }

  if (role === "guest") {
    return {
      authorized: false,
      http_status: 403,
      code: "ROLE_UNAUTHORIZED",
      message: "Guest role cannot access protected RevOS capabilities."
    };
  }

  let baseFeatures = new Set<string>(DEFAULT_ROLE_FEATURES[role] || DEFAULT_ROLE_FEATURES.free_user);
  const catalogByLowerAny = new Map<string, any>();
  for (const f of CANONICAL_FEATURE_CATALOG) {
    catalogByLowerAny.set(f.id.toLowerCase(), f);
    catalogByLowerAny.set(f.feature_key.toLowerCase(), f);
  }

  try {
    const { data: dbRoleFeatures } = await adminSupabase
      .from("role_feature_matrix")
      .select("feature_id, is_enabled")
      .eq("role", role);
    if (Array.isArray(dbRoleFeatures) && dbRoleFeatures.length > 0) {
      const dynamicFeatures = new Set<string>();
      for (const rfm of dbRoleFeatures) {
        if (rfm.is_enabled) {
          const cat = catalogByLowerAny.get(String(rfm.feature_id || "").toLowerCase());
          dynamicFeatures.add(cat ? cat.id : rfm.feature_id);
          if (cat?.feature_key) dynamicFeatures.add(cat.feature_key);
        }
      }
      if (role === "super_admin") {
        dynamicFeatures.add("governance_console");
      }
      baseFeatures = dynamicFeatures;
    }
  } catch {
    // fallback to canonical matrix
  }

  for (const disabledEng of disabledOrgEngines) {
    baseFeatures.delete(disabledEng);
    for (const item of CANONICAL_FEATURE_CATALOG) {
      if (item.feature_key === disabledEng) {
        baseFeatures.delete(item.id);
      }
    }
  }

  for (const row of overrides || []) {
    const cleanFeat = String(row.feature_key || "")
      .replace(/^feature\./, "")
      .trim();
    if (!cleanFeat) continue;

    const catItem = catalogByLowerAny.get(cleanFeat.toLowerCase());
    const relatedKeys = [cleanFeat];
    if (catItem) {
      relatedKeys.push(catItem.id, catItem.feature_key);
    }

    if (row.is_enabled) {
      for (const k of relatedKeys) {
        if (!disabledOrgEngines.has(k.toLowerCase())) baseFeatures.add(k);
      }
    } else {
      for (const k of relatedKeys) {
        baseFeatures.delete(k);
      }
    }
  }

  if (cleanKey) {
    const requestedCat = catalogByLowerAny.get(cleanKey);
    const normalizedBase = new Set(Array.from(baseFeatures).map((f) => String(f).toLowerCase()));
    const isAllowed =
      normalizedBase.has(cleanKey) ||
      Boolean(
        requestedCat &&
          (normalizedBase.has(requestedCat.id.toLowerCase()) ||
            normalizedBase.has(requestedCat.feature_key.toLowerCase()))
      );

    if (!isAllowed) {
      return {
        authorized: false,
        http_status: 403,
        code: disabledOrgEngines.has(cleanKey) ? "ENGINE_ENTITLEMENT_DENIED" : "FEATURE_ENTITLEMENT_DENIED",
        feature: cleanKey,
        role,
        message: `Access to "${cleanKey}" is not enabled for this account.`
      };
    }
  }

  return {
    authorized: true,
    http_status: 200,
    role,
    org_id: targetOrgId,
    membership_id: resolvedMembership?.id || null,
    organizational_unit_id: resolvedMembership?.organizational_unit_id || null,
    organization_type: resolvedOrgType,
    license_allocated: licenseAllocated,
    account_status: accountStatus,
    entitlements: Array.from(baseFeatures)
  };
};

const syncUserEntitlementOverrides = async (
  adminSupabase: any,
  targetUserId: string,
  targetRole: string,
  overridesMap: Record<string, any>,
  actorUserId: string
) => {
  const normRole = sanitizeRole(targetRole, "free_user");
  const canonicalRoleDefaults =
    CANONICAL_ROLE_FEATURE_MATRIX[normRole] || CANONICAL_ROLE_FEATURE_MATRIX.free_user;

  const activeRoleDefaults: Record<string, boolean> = { ...canonicalRoleDefaults };
  try {
    const { data: dbRoleFeatures } = await adminSupabase
      .from("role_feature_matrix")
      .select("feature_id, is_enabled")
      .eq("role", normRole);
    if (Array.isArray(dbRoleFeatures) && dbRoleFeatures.length > 0) {
      for (const rfm of dbRoleFeatures) {
        if (rfm?.feature_id) {
          activeRoleDefaults[rfm.feature_id] = Boolean(rfm.is_enabled);
        }
      }
    }
  } catch {
    // Fallback to canonical matrix defaults
  }

  const catalogByLowerAny = new Map<string, any>();
  for (const f of CANONICAL_FEATURE_CATALOG) {
    catalogByLowerAny.set(f.id.toLowerCase(), f);
    catalogByLowerAny.set(f.feature_key.toLowerCase(), f);
  }

  const normalizedDesiredByCanonicalKey = new Map<string, { cat: any; enabled: boolean }>();
  const customKeys: Array<{ key: string; enabled: boolean }> = [];

  for (const [rawKey, rawVal] of Object.entries(overridesMap || {})) {
    const clean = String(rawKey || "").replace(/^feature\./, "").trim();
    if (!clean) continue;
    const cat = catalogByLowerAny.get(clean.toLowerCase());
    if (cat) {
      // If both feature_id and feature_key are provided, prefer explicit boolean
      normalizedDesiredByCanonicalKey.set(cat.id, { cat, enabled: Boolean(rawVal) });
    } else {
      customKeys.push({ key: clean, enabled: Boolean(rawVal) });
    }
  }

  const nowIso = new Date().toISOString();

  for (const { cat, enabled } of normalizedDesiredByCanonicalKey.values()) {
    const roleDefault = Boolean(activeRoleDefaults[cat.id] ?? false);
    if (enabled === roleDefault) {
      // Remove explicit overrides when aligned with the active role matrix so future matrix changes apply automatically
      await adminSupabase
        .from("user_entitlements")
        .delete()
        .eq("user_id", targetUserId)
        .in("feature_key", [cat.id, cat.feature_key]);
    } else {
      await adminSupabase.from("user_entitlements").upsert(
        {
          user_id: targetUserId,
          feature_key: cat.feature_key,
          is_enabled: enabled,
          granted_by: actorUserId,
          updated_at: nowIso
        },
        { onConflict: "user_id,feature_key" }
      );
      await adminSupabase
        .from("user_entitlements")
        .delete()
        .eq("user_id", targetUserId)
        .eq("feature_key", cat.id);
    }
  }

  for (const { key, enabled } of customKeys) {
    await adminSupabase.from("user_entitlements").upsert(
      {
        user_id: targetUserId,
        feature_key: key,
        is_enabled: enabled,
        granted_by: actorUserId,
        updated_at: nowIso
      },
      { onConflict: "user_id,feature_key" }
    );
  }
};

const loadUserOrganizationContextPayload = async (
  adminSupabase: any,
  userId: string,
  activeOrgId: string | null
) => {
  const [{ data: memberships }, { data: allOrgs }] = await Promise.all([
    adminSupabase
      .from("organization_memberships")
      .select("id, organization_id, membership_role, status, job_title, organizational_unit_id, joined_at")
      .eq("user_id", userId)
      .neq("status", "removed"),
    adminSupabase.from("organizations").select("*")
  ]);

  const orgMap = new Map<string, any>((allOrgs || []).map((o: any) => [o.id, o]));
  const membershipList = Array.isArray(memberships) ? memberships : [];
  const activeMembership =
    membershipList.find((m: any) => m.organization_id === activeOrgId) || membershipList[0] || null;
  const resolvedOrgId = activeOrgId || activeMembership?.organization_id || null;
  const activeOrg = resolvedOrgId ? orgMap.get(resolvedOrgId) || null : null;

  let orgRoleKeys: string[] = [];
  let orgPermissions: string[] = [];
  let subscription: any = null;
  let engineEntitlements: Record<string, boolean> = {
    gtmos: true,
    lead_qualification: true,
    pipeline_assessment: true,
    revenue_intelligence: true,
    value_engineering: true
  };
  let licenseAllocated = true;

  if (resolvedOrgId) {
    const [{ data: sub }, { data: engRows }, { data: licenses }] = await Promise.all([
      adminSupabase
        .from("organization_subscriptions")
        .select("*")
        .eq("organization_id", resolvedOrgId)
        .maybeSingle(),
      adminSupabase
        .from("organization_engine_entitlements")
        .select("engine_key, is_enabled")
        .eq("organization_id", resolvedOrgId),
      activeMembership?.id
        ? adminSupabase
            .from("membership_license_allocations")
            .select("id, status, license_type")
            .eq("organization_id", resolvedOrgId)
            .eq("membership_id", activeMembership.id)
        : Promise.resolve({ data: [] })
    ]);

    subscription = sub || null;
    if (Array.isArray(engRows) && engRows.length > 0) {
      for (const row of engRows) {
        engineEntitlements[String(row.engine_key)] = Boolean(row.is_enabled);
      }
    }
    if (activeOrg?.org_type === "Enterprise" && activeMembership?.id) {
      const hasActiveLic = (licenses || []).some((l: any) => l.status === "active");
      if (sub || (Array.isArray(licenses) && licenses.length > 0)) {
        licenseAllocated = hasActiveLic;
      }
    }

    if (activeMembership?.id) {
      const { data: roleAssignments } = await adminSupabase
        .from("membership_role_assignments")
        .select("role_id")
        .eq("organization_id", resolvedOrgId)
        .eq("membership_id", activeMembership.id);
      const roleIds = (roleAssignments || []).map((ra: any) => ra.role_id).filter(Boolean);
      if (roleIds.length > 0) {
        const [{ data: roles }, { data: rolePerms }, { data: permCatalog }] = await Promise.all([
          adminSupabase.from("organization_roles").select("id, role_key").in("id", roleIds),
          adminSupabase
            .from("organization_role_permissions")
            .select("role_id, permission_id")
            .in("role_id", roleIds),
          adminSupabase.from("permissions").select("id, permission_key")
        ]);
        const permById = new Map<string, string>(
          (permCatalog || []).map((p: any) => [p.id, String(p.permission_key)])
        );
        orgRoleKeys = (roles || []).map((r: any) => String(r.role_key));
        orgPermissions = Array.from(
          new Set(
            (rolePerms || [])
              .map((rp: any) => permById.get(rp.permission_id))
              .filter((k: unknown): k is string => Boolean(k))
          )
        );
      } else if (activeMembership.membership_role === "owner") {
        orgRoleKeys = ["org_owner"];
      } else if (activeMembership.membership_role === "admin") {
        orgRoleKeys = ["org_admin"];
      } else {
        orgRoleKeys = ["member"];
      }
    }
  }

  const availableOrganizations = membershipList
    .map((m: any) => {
      const org = orgMap.get(m.organization_id);
      if (!org) return null;
      return {
        id: org.id,
        name: org.name,
        org_type: org.org_type,
        status: org.status,
        retention_days: org.retention_days ?? 7,
        membership_id: m.id,
        membership_role: m.membership_role,
        membership_status: m.status,
        organizational_unit_id: m.organizational_unit_id || null
      };
    })
    .filter(Boolean);

  return {
    resolvedOrgId,
    activeOrg,
    activeMembership,
    availableOrganizations,
    orgRoleKeys,
    orgPermissions,
    subscription,
    engineEntitlements,
    licenseAllocated
  };
};

const authenticateRequestUser = async (
  req: Request,
  adminSupabase: any,
  anonKey: string
): Promise<{ ok: boolean; status: number; error?: string; user?: any }> => {
  const token = extractBearerToken(req);
  if (!token || token === anonKey || token.split(".").length !== 3) {
    return { ok: false, status: 401, error: "Unauthorized: valid JWT session required." };
  }
  const { data, error } = await adminSupabase.auth.getUser(token);
  if (error || !data?.user?.id) {
    return { ok: false, status: 401, error: "Unauthorized: invalid or expired session token." };
  }
  return { ok: true, status: 200, user: data.user };
};

const authenticateAdminCaller = async (
  req: Request,
  adminSupabase: any,
  anonKey: string
): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  user?: any;
  callerRole?: string;
}> => {
  const auth = await authenticateRequestUser(req, adminSupabase, anonKey);
  if (!auth.ok || !auth.user) {
    return { ok: false, status: auth.status, error: auth.error };
  }

  const [{ data: profile }, { data: revosProfile }] = await Promise.all([
    adminSupabase.from("profiles").select("role").eq("id", auth.user.id).maybeSingle(),
    adminSupabase
      .from("revos_profiles")
      .select("role, is_active, account_status, expiration_date, terminated_at")
      .eq("id", auth.user.id)
      .maybeSingle()
  ]);

  const role = String(revosProfile?.role || profile?.role || "").toLowerCase();
  if (role !== "super_admin" && role !== "revos_admin") {
    return {
      ok: false,
      status: 403,
      error: "Forbidden: administrative role (RevOS Admin or Super Admin) is required."
    };
  }

  if (
    revosProfile &&
    (revosProfile.terminated_at ||
      revosProfile.account_status === "suspended" ||
      revosProfile.account_status === "terminated" ||
      revosProfile.is_active === false ||
      (revosProfile.expiration_date &&
        getPtTodayDateStr() > String(revosProfile.expiration_date).slice(0, 10)))
  ) {
    return {
      ok: false,
      status: 403,
      error: "Forbidden: your administrative license or account status is inactive."
    };
  }

  return { ok: true, status: 200, user: auth.user, callerRole: role };
};

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = getEnv("SUPABASE_URL").trim();
    const anonKey = getEnv("SUPABASE_ANON_KEY").trim();
    const serviceRoleKey = getEnv("SUPABASE_SERVICE_ROLE_KEY").trim();

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse(
        { error: "Backend auth service misconfigured: SUPABASE_SERVICE_ROLE_KEY is required." },
        500
      );
    }

    const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "").trim();

    // =========================================================================
    // 1. PUBLIC BACKEND-CONTROLLED REGISTRATION (Always assigns 'free_user')
    // =========================================================================
    if (action === "register-account") {
      const email = String(body?.email || "")
        .trim()
        .toLowerCase();
      const password = String(body?.password || "");
      const fullName = String(body?.full_name || body?.fullName || "").trim();
      const termsAccepted = body?.terms_accepted === true;
      const emailRedirectTo = String(body?.email_redirect_to || "").trim();

      if (!email || !email.includes("@")) {
        return jsonResponse({ error: "A valid email address is required." }, 400);
      }
      if (!password || password.length < 6) {
        return jsonResponse({ error: "Password must be at least 6 characters long." }, 400);
      }
      if (!termsAccepted) {
        return jsonResponse(
          { error: "Terms of Service and Privacy Policy acceptance is required." },
          400
        );
      }

      const autoConfirm = getEnv("REVOS_AUTO_CONFIRM_SIGNUP").toLowerCase() === "true";

      const { data: createdData, error: createErr } = await adminSupabase.auth.admin.createUser({
        email,
        password,
        email_confirm: autoConfirm,
        user_metadata: {
          full_name: fullName,
          terms_version: "1.0",
          terms_accepted_at: new Date().toISOString()
        }
      });

      if (createErr || !createdData?.user) {
        return jsonResponse(
          { error: createErr?.message || "Failed to provision user account." },
          400
        );
      }

      // Strictly provision public registration as 'free_user' + Personal workspace
      await ensureBackendProvisionedUser(adminSupabase, {
        userId: createdData.user.id,
        email,
        fullName,
        roleOverride: "free_user",
        organizationType: "Personal",
        allowBootstrapAdmin: false
      });

      // Trigger standard Supabase confirmation email when email confirmation is required
      let verificationSent = false;
      if (!autoConfirm && anonKey) {
        try {
          const anonClient = createClient(supabaseUrl, anonKey, {
            auth: { persistSession: false, autoRefreshToken: false }
          });
          const { error: resendErr } = await anonClient.auth.resend({
            type: "signup",
            email,
            options: emailRedirectTo ? { emailRedirectTo } : undefined
          });
          verificationSent = !resendErr;
        } catch {
          verificationSent = false;
        }
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: createdData.user.id,
        targetUserId: createdData.user.id,
        action: "register-account",
        details: { email, role: "free_user", autoConfirm, verificationSent }
      });

      return jsonResponse({
        status: "created",
        requires_email_verification: !autoConfirm,
        message: autoConfirm
          ? "Account created! You can now sign in."
          : "Account created! Please check your email to confirm your identity."
      });
    }

    // =========================================================================
    // 2. SESSION CONTEXT RESOLUTION (JWT-verified, provisions missing records)
    // =========================================================================
    if (action === "resolve-session-context") {
      const auth = await authenticateRequestUser(req, adminSupabase, anonKey);
      if (!auth.ok || !auth.user) {
        return jsonResponse({ error: auth.error }, auth.status);
      }

      const requestedOrgId = body?.organization_id ? String(body.organization_id).trim() : null;

      const provisioned = await ensureBackendProvisionedUser(adminSupabase, {
        userId: auth.user.id,
        email: auth.user.email || "",
        fullName:
          String(auth.user.user_metadata?.full_name || "").trim() ||
          (auth.user.email ? auth.user.email.split("@")[0] : "User"),
        allowBootstrapAdmin: true
      });

      const targetOrgId = requestedOrgId || provisioned.orgId;
      const verdict = await verifyUserAccessBackend(adminSupabase, auth.user.id, undefined, targetOrgId);
      if (requestedOrgId && verdict.code === "ORGANIZATION_ACCESS_DENIED") {
        return jsonResponse({ error: verdict.message, code: verdict.code }, 403);
      }

      const [orgCtx, engineDs, { data: creditDefs }] = await Promise.all([
        loadUserOrganizationContextPayload(adminSupabase, auth.user.id, targetOrgId),
        fetchEngineQuantitiesDatasets(adminSupabase, targetOrgId),
        adminSupabase.from("ai_credit_definitions").select("*").order("updated_at", { ascending: false })
      ]);
      const engineUsed = computeEngineQuantitiesUsedForScope(engineDs, {
        orgId: targetOrgId,
        userId: auth.user.id
      });
      const currentPtMonth = getPtMonthStr();
      const usage = calculateMonthlyAiCreditUsage(orgCtx.subscription, creditDefs || [], currentPtMonth);

      const role = sanitizeRole(
        provisioned.revosProfile?.role || provisioned.profile?.role || "free_user"
      );

      return jsonResponse({
        status: "ok",
        profile: {
          id: auth.user.id,
          email: provisioned.profile?.email || auth.user.email || "",
          full_name: provisioned.profile?.full_name || "",
          role,
          created_at: provisioned.profile?.created_at || auth.user.created_at
        },
        revos_profile: provisioned.revosProfile
          ? {
              ...provisioned.revosProfile,
              ai_credits_consumed: usage.creditsConsumed,
              input_token_per_month: usage.inputTokens,
              output_token_per_month: usage.outputTokens,
              ...engineUsed
            }
          : null,
        organization: orgCtx.activeOrg
          ? {
              id: orgCtx.activeOrg.id,
              name: orgCtx.activeOrg.name,
              org_type: orgCtx.activeOrg.org_type,
              status: orgCtx.activeOrg.status,
              retention_days: orgCtx.activeOrg.retention_days ?? 7
            }
          : null,
        active_membership: orgCtx.activeMembership,
        available_organizations: orgCtx.availableOrganizations,
        org_role_keys: orgCtx.orgRoleKeys,
        org_permissions: orgCtx.orgPermissions,
        subscription: orgCtx.subscription
          ? {
              ...orgCtx.subscription,
              input_token_per_month: usage.inputTokens,
              output_token_per_month: usage.outputTokens,
              org_ai_credits_used: usage.creditsConsumed,
              ai_credit_reset_month: currentPtMonth,
              ...engineUsed
            }
          : null,
        engine_entitlements: orgCtx.engineEntitlements,
        license_allocated: orgCtx.licenseAllocated,
        account_status: provisioned.revosProfile?.account_status || "active",
        authorized: verdict.authorized !== false,
        authorization_code: verdict.code || null,
        authorization_message: verdict.message || null,
        entitlements: verdict.entitlements || DEFAULT_ROLE_FEATURES[role] || []
      });
    }

    // =========================================================================
    // 3. FEATURE ACCESS & ENTITY QUANTITY QUOTA VERIFICATION
    // =========================================================================
    if (action === "verify-access") {
      const auth = await authenticateRequestUser(req, adminSupabase, anonKey);
      if (!auth.ok || !auth.user) {
        return jsonResponse({ error: auth.error }, auth.status);
      }
      const featureKey = String(body?.feature_key || body?.feature || "").trim();
      const orgId = body?.organization_id ? String(body.organization_id).trim() : null;
      const verdict = await verifyUserAccessBackend(adminSupabase, auth.user.id, featureKey, orgId);
      return jsonResponse(verdict, verdict.http_status || (verdict.authorized ? 200 : 403));
    }

    if (action === "check-quantity-quota") {
      const auth = await authenticateRequestUser(req, adminSupabase, anonKey);
      if (!auth.ok || !auth.user) {
        return jsonResponse({ error: auth.error }, auth.status);
      }
      const resourceKey = String(body?.resource_key || "").trim();
      const orgId = body?.organization_id ? String(body.organization_id).trim() : null;
      const delta = Math.max(0, Math.round(Number(body?.delta ?? 1) || 1));

      if (!resourceKey) {
        return jsonResponse({ error: "resource_key is required." }, 400);
      }

      if (typeof adminSupabase.rpc === "function") {
        try {
          const { data: rpcRes, error: rpcErr } = await adminSupabase.rpc("check_revos_quantity_quota", {
            p_user_id: auth.user.id,
            p_resource_key: resourceKey,
            p_org_id: orgId,
            p_delta: delta
          });
          if (!rpcErr && rpcRes && typeof rpcRes === "object" && "allowed" in rpcRes) {
            return jsonResponse(rpcRes, rpcRes.http_status || (rpcRes.allowed ? 200 : 429));
          }
        } catch {
          // Fallback below
        }
      }

      const [{ data: rp }, engineDs] = await Promise.all([
        adminSupabase.from("revos_profiles").select("*").eq("id", auth.user.id).maybeSingle(),
        fetchEngineQuantitiesDatasets(adminSupabase, orgId || null)
      ]);
      const targetOrgId = orgId || rp?.org_id || null;
      const { data: sub } = targetOrgId
        ? await adminSupabase.from("organization_subscriptions").select("*").eq("organization_id", targetOrgId).maybeSingle()
        : { data: null };
      const usedMap = computeEngineQuantitiesUsedForScope(engineDs, { orgId: targetOrgId, userId: auth.user.id });
      const key = resourceKey.toLowerCase();
      let limit = 0;
      let used = 0;
      const cols = usedMap.lead_canvas_columns;
      const leadLimit = Number(sub?.leads_quantity ?? rp?.leads_quantity ?? 5);
      const pipeLimit = Number(sub?.pipeline_opportunities_quantity ?? rp?.pipeline_opportunities_quantity ?? 2);

      if (key.includes("gtmos")) {
        limit = Number(sub?.gtmos_campaigns_quantity ?? rp?.gtmos_campaigns_quantity ?? 1);
        used = usedMap.gtmos_campaigns_quantity_used;
      } else if (key === "lead_column" || key === "leads" || key === "leads_quantity" || key === "lead") {
        limit = leadLimit;
        used = cols.lead_count;
        if (used + delta > limit) {
          return jsonResponse({
            allowed: false,
            http_status: 429,
            code: "QUANTITY_QUOTA_EXCEEDED",
            resource_key: "lead_column",
            stage: "lead",
            used,
            limit,
            ...cols,
            message: `Lead intake capacity reached (${used} / ${limit} in Lead column). Upgrade your plan or archive/delete inactive leads to create space for new leads.`
          }, 429);
        }
      } else if (key === "mql_column" || key === "mql" || key === "mql_handover") {
        limit = leadLimit;
        used = cols.mql_count;
        if (used + delta > limit) {
          return jsonResponse({
            allowed: false,
            http_status: 429,
            code: "QUANTITY_QUOTA_EXCEEDED",
            resource_key: "mql_column",
            stage: "mql",
            used,
            limit,
            ...cols,
            message: `MQL Sales Handover quota reached (${used} / ${limit} in MQL column). Upgrade your plan or archive existing MQLs to transmit this handover.`
          }, 429);
        }
      } else if (key === "sql_column" || key === "sql" || key === "sql_promotion") {
        limit = leadLimit;
        used = cols.sql_count;
        if (used + delta > limit) {
          return jsonResponse({
            allowed: false,
            http_status: 429,
            code: "QUANTITY_QUOTA_EXCEEDED",
            resource_key: "sql_column",
            stage: "sql",
            used,
            limit,
            ...cols,
            message: `SQL capacity reached (${used} / ${limit} in SQL column). Upgrade your plan or archive converted/stale SQLs to allocate space for promotion.`
          }, 429);
        }
      } else if (key === "opportunity_column" || key === "opp_column" || key === "promote_to_opportunity") {
        limit = leadLimit;
        used = cols.opportunity_count;
        if (used + delta > limit) {
          return jsonResponse({
            allowed: false,
            http_status: 429,
            code: "QUANTITY_QUOTA_EXCEEDED",
            resource_key: "opportunity_column",
            stage: "opportunity",
            used,
            limit,
            ...cols,
            active_deals_count: usedMap.pipeline_opportunities_quantity_used,
            pipeline_limit: pipeLimit,
            message: `Opportunity stage capacity reached (${used} / ${limit} in Opportunity column). Upgrade your plan or archive existing opportunities to promote.`
          }, 429);
        }
        if (usedMap.pipeline_opportunities_quantity_used + delta > pipeLimit) {
          return jsonResponse({
            allowed: false,
            http_status: 429,
            code: "PIPELINE_DEALS_QUOTA_EXCEEDED",
            resource_key: "pipeline_opportunities_quantity",
            stage: "pipeline",
            used: usedMap.pipeline_opportunities_quantity_used,
            limit: pipeLimit,
            ...cols,
            active_deals_count: usedMap.pipeline_opportunities_quantity_used,
            pipeline_limit: pipeLimit,
            message: `Pipeline deal portfolio reached (${usedMap.pipeline_opportunities_quantity_used} / ${pipeLimit} active deals). Upgrade your plan or mark deals Closed Won/Lost to release capacity.`
          }, 429);
        }
      } else if (key.includes("pipeline") || key.includes("opp")) {
        limit = pipeLimit;
        used = usedMap.pipeline_opportunities_quantity_used;
      } else if (key.includes("ve")) {
        limit = Number(sub?.ve_business_case_quantity ?? rp?.ve_business_case_quantity ?? 1);
        used = usedMap.ve_business_case_quantity_used;
      }
      const allowed = used + delta <= limit;
      return jsonResponse(
        {
          allowed,
          http_status: allowed ? 200 : 429,
          code: allowed ? "OK" : "QUANTITY_QUOTA_EXCEEDED",
          used,
          limit,
          ...cols,
          message: allowed ? "Within quota" : `Entitlement limit reached (${used} / ${limit} used).`
        },
        allowed ? 200 : 429
      );
    }

    if (action === "get-lead-canvas-column-counts") {
      const auth = await authenticateRequestUser(req, adminSupabase, anonKey);
      if (!auth.ok || !auth.user) {
        return jsonResponse({ error: auth.error }, auth.status);
      }
      const orgId = body?.organization_id ? String(body.organization_id).trim() : null;
      if (typeof adminSupabase.rpc === "function") {
        try {
          const { data, error } = await adminSupabase.rpc("compute_revos_lead_canvas_column_counts", {
            p_org_id: orgId,
            p_user_id: auth.user.id
          });
          if (!error && data && typeof data === "object") {
            const [{ data: rp }, { data: sub }] = await Promise.all([
              adminSupabase.from("revos_profiles").select("leads_quantity, pipeline_opportunities_quantity").eq("id", auth.user.id).maybeSingle(),
              orgId ? adminSupabase.from("organization_subscriptions").select("leads_quantity, pipeline_opportunities_quantity").eq("organization_id", orgId).maybeSingle() : { data: null }
            ]);
            const leadLimit = Number(sub?.leads_quantity ?? rp?.leads_quantity ?? 5);
            const pipeLimit = Number(sub?.pipeline_opportunities_quantity ?? rp?.pipeline_opportunities_quantity ?? 2);
            return jsonResponse({ ...data, limit: leadLimit, pipeline_limit: pipeLimit });
          }
        } catch {}
      }
      const engineDs = await fetchEngineQuantitiesDatasets(adminSupabase, orgId || null);
      const usedMap = computeEngineQuantitiesUsedForScope(engineDs, { orgId, userId: auth.user.id });
      const [{ data: rp }, { data: sub }] = await Promise.all([
        adminSupabase.from("revos_profiles").select("leads_quantity, pipeline_opportunities_quantity").eq("id", auth.user.id).maybeSingle(),
        orgId ? adminSupabase.from("organization_subscriptions").select("leads_quantity, pipeline_opportunities_quantity").eq("organization_id", orgId).maybeSingle() : { data: null }
      ]);
      const leadLimit = Number(sub?.leads_quantity ?? rp?.leads_quantity ?? 5);
      const pipeLimit = Number(sub?.pipeline_opportunities_quantity ?? rp?.pipeline_opportunities_quantity ?? 2);
      return jsonResponse({ ...usedMap.lead_canvas_columns, limit: leadLimit, pipeline_limit: pipeLimit });
    }

    // =========================================================================
    // 3b. AUTHENTICATED ENTITLEMENT SUMMARY (Active Org + Global Rules)
    // =========================================================================
    if (action === "get-entitlement-summary") {
      const auth = await authenticateRequestUser(req, adminSupabase, anonKey);
      if (!auth.ok || !auth.user) {
        return jsonResponse({ error: auth.error }, auth.status);
      }

      const { data: rp } = await adminSupabase
        .from("revos_profiles")
        .select("org_id")
        .eq("id", auth.user.id)
        .maybeSingle();

      const requestedOrgId = body?.organization_id ? String(body.organization_id).trim() : rp?.org_id || null;
      if (requestedOrgId) {
        const { data: memCheck } = await adminSupabase
          .from("organization_memberships")
          .select("id")
          .eq("organization_id", requestedOrgId)
          .eq("user_id", auth.user.id)
          .neq("status", "removed")
          .maybeSingle();
        if (!memCheck) {
          return jsonResponse(
            { error: "You do not belong to the requested organization.", code: "ORGANIZATION_ACCESS_DENIED" },
            403
          );
        }
      }

      const [orgCtx, { data: settings }, { data: creditDefs }, engineDs] = await Promise.all([
        loadUserOrganizationContextPayload(adminSupabase, auth.user.id, requestedOrgId),
        adminSupabase
          .from("platform_entitlement_settings")
          .select("*")
          .eq("setting_key", "global_defaults")
          .maybeSingle(),
        adminSupabase
          .from("ai_credit_definitions")
          .select("*")
          .order("updated_at", { ascending: false }),
        fetchEngineQuantitiesDatasets(adminSupabase, requestedOrgId)
      ]);
      const engineUsed = computeEngineQuantitiesUsedForScope(engineDs, {
        orgId: requestedOrgId,
        userId: auth.user.id
      });

      return jsonResponse({
        status: "ok",
        organization: orgCtx.activeOrg,
        subscription: orgCtx.subscription
          ? {
              ...orgCtx.subscription,
              ...engineUsed
            }
          : null,
        engine_entitlements: orgCtx.engineEntitlements,
        license_allocated: orgCtx.licenseAllocated,
        platform_settings: settings || {
          setting_key: "global_defaults",
          default_expiration_retention_days: 7,
          enterprise_custom_retention_enabled: true
        },
        ai_credit_definitions: creditDefs || []
      });
    }

    // =========================================================================
    // 3c. ORG-SCOPED LICENSE ALLOCATION GOVERNANCE
    //     (Authorized for Enterprise Org Owner / Org Admin, or RevOS/Super Admin)
    // =========================================================================
    if (
      action === "list-organization-licenses" ||
      action === "allocate-member-license" ||
      action === "revoke-member-license"
    ) {
      const auth = await authenticateRequestUser(req, adminSupabase, anonKey);
      if (!auth.ok || !auth.user) {
        return jsonResponse({ error: auth.error }, auth.status);
      }

      const organizationId = String(body?.organization_id || "").trim();
      if (!organizationId) {
        return jsonResponse({ error: "organization_id is required.", code: "VALIDATION_ERROR" }, 400);
      }

      const [{ data: callerProfile }, { data: callerRevos }, { data: org }, { data: callerMem }] =
        await Promise.all([
          adminSupabase.from("profiles").select("role").eq("id", auth.user.id).maybeSingle(),
          adminSupabase
            .from("revos_profiles")
            .select("role, is_active, account_status")
            .eq("id", auth.user.id)
            .maybeSingle(),
          adminSupabase.from("organizations").select("*").eq("id", organizationId).maybeSingle(),
          adminSupabase
            .from("organization_memberships")
            .select("id, membership_role, status")
            .eq("organization_id", organizationId)
            .eq("user_id", auth.user.id)
            .maybeSingle()
        ]);

      if (!org) {
        return jsonResponse({ error: "Organization not found.", code: "RESOURCE_NOT_FOUND" }, 404);
      }

      const callerGlobalRole = String(callerRevos?.role || callerProfile?.role || "").toLowerCase();
      const isPlatformAdmin =
        (callerGlobalRole === "super_admin" || callerGlobalRole === "revos_admin") &&
        callerRevos?.is_active !== false &&
        callerRevos?.account_status !== "suspended" &&
        callerRevos?.account_status !== "terminated";

      let orgRoleKeys: string[] = [];
      if (callerMem?.id) {
        const { data: ra } = await adminSupabase
          .from("membership_role_assignments")
          .select("role_id")
          .eq("organization_id", organizationId)
          .eq("membership_id", callerMem.id);
        const roleIds = (ra || []).map((r: any) => r.role_id).filter(Boolean);
        if (roleIds.length > 0) {
          const { data: roleRows } = await adminSupabase
            .from("organization_roles")
            .select("role_key")
            .in("id", roleIds);
          orgRoleKeys = (roleRows || []).map((r: any) => String(r.role_key));
        }
      }

      const hasOrgAdminAccess =
        Boolean(callerMem && callerMem.status === "active") &&
        (["owner", "admin"].includes(String(callerMem?.membership_role || "")) ||
          orgRoleKeys.some((k) => ["org_owner", "org_admin"].includes(k)) ||
          (action === "list-organization-licenses" && orgRoleKeys.includes("dept_admin")));

      if (!isPlatformAdmin && !hasOrgAdminAccess) {
        return jsonResponse(
          {
            error: "Forbidden: Organization Owner or Organization Administrator authority is required.",
            code: callerMem ? "PERMISSION_DENIED" : "ORGANIZATION_ACCESS_DENIED"
          },
          403
        );
      }

      if (action === "list-organization-licenses") {
        const [{ data: sub }, { data: engRows }, { data: members }, { data: allocations }] =
          await Promise.all([
            adminSupabase
              .from("organization_subscriptions")
              .select("*")
              .eq("organization_id", organizationId)
              .maybeSingle(),
            adminSupabase
              .from("organization_engine_entitlements")
              .select("*")
              .eq("organization_id", organizationId),
            adminSupabase
              .from("organization_memberships")
              .select("id, user_id, membership_role, status, job_title, organizational_unit_id, joined_at")
              .eq("organization_id", organizationId)
              .neq("status", "removed"),
            adminSupabase
              .from("membership_license_allocations")
              .select("*")
              .eq("organization_id", organizationId)
          ]);

        const userIds = (members || []).map((m: any) => m.user_id).filter(Boolean);
        const { data: memberProfiles } =
          userIds.length > 0
            ? await adminSupabase.from("profiles").select("id, email, full_name").in("id", userIds)
            : { data: [] };
        const profileById = new Map<string, any>((memberProfiles || []).map((p: any) => [p.id, p]));
        const allocByMem = new Map<string, any>((allocations || []).map((a: any) => [a.membership_id, a]));

        return jsonResponse({
          status: "ok",
          organization: org,
          subscription: sub || null,
          engine_entitlements: engRows || [],
          members: (members || []).map((m: any) => {
            const prof = profileById.get(m.user_id);
            const alloc = allocByMem.get(m.id);
            return {
              ...m,
              email: prof?.email || null,
              full_name: prof?.full_name || null,
              license_allocation: alloc || null
            };
          }),
          active_license_count: (allocations || []).filter((a: any) => a.status === "active").length
        });
      }

      // Per user policy: only Enterprise accounts configure per-seat license allocations
      if (org.org_type !== "Enterprise") {
        return jsonResponse(
          {
            error: "Only Enterprise organizations support per-seat license allocation.",
            code: "PERSONAL_ORG_NO_SEAT_ALLOCATION"
          },
          403
        );
      }

      const targetMembershipId = String(body?.membership_id || "").trim();
      const licenseType = String(body?.license_type || "revos_seat").trim() || "revos_seat";
      if (!targetMembershipId) {
        return jsonResponse({ error: "membership_id is required.", code: "VALIDATION_ERROR" }, 400);
      }

      const { data: targetMem } = await adminSupabase
        .from("organization_memberships")
        .select("id, organization_id, user_id, membership_role, status")
        .eq("id", targetMembershipId)
        .maybeSingle();

      if (!targetMem) {
        return jsonResponse({ error: "Target membership not found.", code: "RESOURCE_NOT_FOUND" }, 404);
      }
      if (targetMem.organization_id !== organizationId) {
        return jsonResponse(
          {
            error: "Forbidden: cannot modify memberships belonging to another organization.",
            code: "CROSS_ORGANIZATION_OPERATION"
          },
          403
        );
      }

      if (action === "allocate-member-license") {
        if (!["active", "invited"].includes(targetMem.status)) {
          return jsonResponse(
            {
              error: "Cannot allocate an active seat license to a suspended or deactivated membership.",
              code: "MEMBERSHIP_INACTIVE"
            },
            400
          );
        }

        const [{ data: sub }, { data: existingAllocs }] = await Promise.all([
          adminSupabase
            .from("organization_subscriptions")
            .select("purchased_licenses")
            .eq("organization_id", organizationId)
            .maybeSingle(),
          adminSupabase
            .from("membership_license_allocations")
            .select("*")
            .eq("organization_id", organizationId)
        ]);

        const purchased = Number(sub?.purchased_licenses ?? 0);
        const alreadyActive = (existingAllocs || []).some(
          (a: any) => a.membership_id === targetMembershipId && a.license_type === licenseType && a.status === "active"
        );
        const activeCount = (existingAllocs || []).filter((a: any) => a.status === "active").length;

        if (!alreadyActive && activeCount >= purchased) {
          return jsonResponse(
            {
              error: `All ${purchased} purchased seat licenses are already allocated.`,
              code: "LICENSE_LIMIT_REACHED",
              purchased_licenses: purchased,
              active_licenses: activeCount
            },
            409
          );
        }

        const { data: savedAlloc, error: allocErr } = await adminSupabase
          .from("membership_license_allocations")
          .upsert(
            {
              organization_id: organizationId,
              membership_id: targetMembershipId,
              license_type: licenseType,
              status: "active",
              allocated_by: auth.user.id,
              allocated_at: new Date().toISOString(),
              revoked_at: null
            },
            { onConflict: "organization_id,membership_id,license_type" }
          )
          .select("*")
          .single();

        if (allocErr) {
          return jsonResponse({ error: allocErr.message, code: "LICENSE_LIMIT_REACHED" }, 409);
        }

        await recordOrgAudit(adminSupabase, {
          organizationId,
          actorUserId: auth.user.id,
          actorMembershipId: callerMem?.id || null,
          eventType: "license.allocated",
          resourceType: "membership_license_allocation",
          resourceId: savedAlloc?.id || targetMembershipId,
          afterData: { membership_id: targetMembershipId, license_type: licenseType, status: "active" }
        });

        return jsonResponse({ status: "allocated", allocation: savedAlloc });
      }

      if (action === "revoke-member-license") {
        const { data: revokedAlloc, error: revErr } = await adminSupabase
          .from("membership_license_allocations")
          .update({
            status: "revoked",
            revoked_at: new Date().toISOString()
          })
          .eq("organization_id", organizationId)
          .eq("membership_id", targetMembershipId)
          .eq("license_type", licenseType)
          .select("*")
          .maybeSingle();

        if (revErr) {
          return jsonResponse({ error: revErr.message }, 400);
        }

        await recordOrgAudit(adminSupabase, {
          organizationId,
          actorUserId: auth.user.id,
          actorMembershipId: callerMem?.id || null,
          eventType: "license.revoked",
          resourceType: "membership_license_allocation",
          resourceId: revokedAlloc?.id || targetMembershipId,
          afterData: { membership_id: targetMembershipId, license_type: licenseType, status: "revoked" }
        });

        return jsonResponse({ status: "revoked", allocation: revokedAlloc });
      }
    }

    // =========================================================================
    // 4. ADMINISTRATIVE ACTIONS (Strictly RevOS Admin / Super Admin)
    // =========================================================================
    const adminAuth = await authenticateAdminCaller(req, adminSupabase, anonKey);
    if (!adminAuth.ok || !adminAuth.user) {
      return jsonResponse({ error: adminAuth.error || "Forbidden" }, adminAuth.status);
    }
    const actorUser = adminAuth.user;
    const actorRole = adminAuth.callerRole!;

    // -------------------------------------------------------------------------
    // 4a. LIST IDENTITIES
    // -------------------------------------------------------------------------
    if (action === "list-identities") {
      const currentPtMonth = getPtMonthStr();
      const [
        { data: profiles },
        { data: revosProfiles },
        { data: organizations },
        { data: memberships },
        { data: entitlements },
        { data: subscriptions },
        { data: creditDefs },
        engineDs,
        authUsersRes
      ] = await Promise.all([
        adminSupabase.from("profiles").select("*"),
        adminSupabase.from("revos_profiles").select("*"),
        adminSupabase.from("organizations").select("*"),
        adminSupabase.from("organization_memberships").select("*"),
        adminSupabase.from("user_entitlements").select("*"),
        adminSupabase.from("organization_subscriptions").select("*"),
        adminSupabase.from("ai_credit_definitions").select("*").order("updated_at", { ascending: false }),
        fetchEngineQuantitiesDatasets(adminSupabase, null),
        adminSupabase.auth.admin.listUsers({ perPage: 500 })
      ]);

      const authUsers = authUsersRes?.data?.users || [];
      const orgMap = new Map<string, any>((organizations || []).map((o: any) => [o.id, o]));
      const profileMap = new Map<string, any>((profiles || []).map((p: any) => [p.id, p]));
      const revosMap = new Map<string, any>((revosProfiles || []).map((rp: any) => [rp.id, rp]));
      const subByOrg = new Map<string, any>((subscriptions || []).map((s: any) => [s.organization_id, s]));
      const orgUsedCache = new Map<string, ReturnType<typeof computeEngineQuantitiesUsedForScope>>();
      const getOrgUsed = (oid: string) => {
        if (!orgUsedCache.has(oid)) {
          orgUsedCache.set(oid, computeEngineQuantitiesUsedForScope(engineDs, { orgId: oid }));
        }
        return orgUsedCache.get(oid)!;
      };

      // Lazy calendar-month PST rollover reset for any stale org subscription rows
      const staleOrgIds = (subscriptions || [])
        .filter((s: any) => s.ai_credit_reset_month && s.ai_credit_reset_month !== currentPtMonth)
        .map((s: any) => s.organization_id)
        .filter(Boolean);
      if (staleOrgIds.length > 0) {
        try {
          await adminSupabase
            .from("organization_subscriptions")
            .update({
              input_token_per_month: 0,
              output_token_per_month: 0,
              org_ai_credits_used: 0,
              ai_credit_reset_month: currentPtMonth,
              updated_at: new Date().toISOString()
            })
            .in("organization_id", staleOrgIds);
        } catch {
          // Non-blocking if running with partial mock tables
        }
      }

      // Sync drifted real-used engine quantities back to organization_subscriptions
      const syncUsedPromises: Promise<any>[] = [];
      for (const s of subscriptions || []) {
        if (!s?.organization_id) continue;
        const used = getOrgUsed(String(s.organization_id));
        if (
          Number(s.gtmos_campaigns_quantity_used ?? -1) !== used.gtmos_campaigns_quantity_used ||
          Number(s.leads_quantity_used ?? -1) !== used.leads_quantity_used ||
          Number(s.pipeline_opportunities_quantity_used ?? -1) !==
            used.pipeline_opportunities_quantity_used ||
          Number(s.ve_business_case_quantity_used ?? -1) !== used.ve_business_case_quantity_used
        ) {
          syncUsedPromises.push(
            Promise.resolve(
              adminSupabase
                .from("organization_subscriptions")
                .update({
                  gtmos_campaigns_quantity_used: used.gtmos_campaigns_quantity_used,
                  leads_quantity_used: used.leads_quantity_used,
                  pipeline_opportunities_quantity_used: used.pipeline_opportunities_quantity_used,
                  ve_business_case_quantity_used: used.ve_business_case_quantity_used,
                  updated_at: new Date().toISOString()
                })
                .eq("organization_id", s.organization_id)
            ).catch(() => {})
          );
        }
      }
      if (syncUsedPromises.length > 0) {
        await Promise.all(syncUsedPromises);
      }

      const memByUser = new Map<string, any>();
      for (const m of memberships || []) {
        if (m.status !== "removed" && !memByUser.has(m.user_id)) {
          memByUser.set(m.user_id, m);
        }
      }
      const entByUser = new Map<string, Record<string, boolean>>();
      for (const e of entitlements || []) {
        const cur = entByUser.get(e.user_id) || {};
        cur[e.feature_key] = Boolean(e.is_enabled);
        entByUser.set(e.user_id, cur);
      }

      const idSet = new Set<string>([
        ...(profiles || []).map((p: any) => p.id),
        ...(revosProfiles || []).map((rp: any) => rp.id),
        ...authUsers.map((au: any) => au.id)
      ]);

      const identities = Array.from(idSet).map((id) => {
        const p = profileMap.get(id);
        const rp = revosMap.get(id);
        const au = authUsers.find((u: any) => u.id === id);
        const mem = memByUser.get(id);
        const org = rp?.org_id ? orgMap.get(rp.org_id) : mem?.organization_id ? orgMap.get(mem.organization_id) : null;
        const sub = org?.id ? subByOrg.get(org.id) : null;
        const email = p?.email || au?.email || "";
        const role = sanitizeRole(rp?.role || p?.role || "free_user");
        const isEnterprise = org?.org_type === "Enterprise" || rp?.organization_type === "Enterprise";
        const createdAt = p?.created_at || rp?.created_at || au?.created_at || new Date().toISOString();
        const expirationDate = rp?.expiration_date ? String(rp.expiration_date).slice(0, 10) : null;
        const usage = calculateMonthlyAiCreditUsage(sub, creditDefs || [], currentPtMonth);
        const engineUsed = org?.id
          ? getOrgUsed(String(org.id))
          : computeEngineQuantitiesUsedForScope(engineDs, { userId: id });
        const aiCreditMonthlyLimit = isEnterprise
          ? Number(sub?.org_ai_credit_pool ?? rp?.ai_credit_monthly_limit ?? 1000)
          : Number(rp?.ai_credit_monthly_limit ?? sub?.org_ai_credit_pool ?? DEFAULT_LIMITS.ai_credit_monthly_limit);
        const validDays =
          rp?.valid_days !== undefined && rp?.valid_days !== null
            ? Number(rp.valid_days)
            : computeValidDays(expirationDate, createdAt);

        return {
          id,
          email,
          full_name: p?.full_name || au?.user_metadata?.full_name || email.split("@")[0] || "User",
          role,
          is_active: rp ? rp.is_active !== false : true,
          account_status: rp?.account_status || "active",
          rpm_limit: rp?.rpm_limit ?? DEFAULT_LIMITS.rpm_limit,
          rpd_limit: rp?.rpd_limit ?? DEFAULT_LIMITS.rpd_limit,
          ai_credit_monthly_limit: aiCreditMonthlyLimit,
          input_token_per_month: usage.inputTokens,
          output_token_per_month: usage.outputTokens,
          ai_credits_consumed: usage.creditsConsumed,
          gtmos_campaigns_quantity: Number(
            sub?.gtmos_campaigns_quantity ?? rp?.gtmos_campaigns_quantity ?? DEFAULT_LIMITS.gtmos_campaigns_quantity
          ),
          leads_quantity: Number(
            sub?.leads_quantity ?? rp?.leads_quantity ?? DEFAULT_LIMITS.leads_quantity
          ),
          pipeline_opportunities_quantity: Number(
            sub?.pipeline_opportunities_quantity ??
              rp?.pipeline_opportunities_quantity ??
              DEFAULT_LIMITS.pipeline_opportunities_quantity
          ),
          ve_business_case_quantity: Number(
            sub?.ve_business_case_quantity ??
              rp?.ve_business_case_quantity ??
              DEFAULT_LIMITS.ve_business_case_quantity
          ),
          gtmos_campaigns_quantity_used: engineUsed.gtmos_campaigns_quantity_used,
          leads_quantity_used: engineUsed.leads_quantity_used,
          pipeline_opportunities_quantity_used: engineUsed.pipeline_opportunities_quantity_used,
          ve_business_case_quantity_used: engineUsed.ve_business_case_quantity_used,
          data_retention_days: Number(
            org?.retention_days ??
              sub?.retention_days ??
              rp?.data_retention_days ??
              DEFAULT_LIMITS.data_retention_days
          ),
          valid_days: validDays,
          organization_type: isEnterprise ? "Enterprise" : "Personal",
          org_id: org?.id || rp?.org_id || null,
          organization_name: org?.name || null,
          membership_id: mem?.id || null,
          membership_role: mem?.membership_role || null,
          membership_status: mem?.status || "active",
          expiration_date: expirationDate,
          suspended_at: rp?.suspended_at || null,
          terminated_at: rp?.terminated_at || null,
          email_confirmed: Boolean(au?.email_confirmed_at),
          entitlement_overrides: entByUser.get(id) || {},
          created_at: createdAt
        };
      });

      const roleRank: Record<string, number> = {
        super_admin: 0,
        revos_admin: 1,
        strategic_partner: 2,
        enterprise_user: 3,
        super_paid_user: 4,
        paid_user: 5,
        free_user: 6
      };

      identities.sort((a, b) => {
        const rA = roleRank[a.role] ?? 99;
        const rB = roleRank[b.role] ?? 99;
        if (rA !== rB) return rA - rB;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

      return jsonResponse({
        status: "ok",
        identities,
        organizations: organizations || []
      });
    }

    // -------------------------------------------------------------------------
    // 4b. PROVISION IDENTITY / INVITE ENTERPRISE USER
    // -------------------------------------------------------------------------
    if (action === "provision-identity" || action === "invite-enterprise-user") {
      const email = String(body?.email || "")
        .trim()
        .toLowerCase();
      const fullName = String(body?.full_name || "").trim();
      const requestedRole = sanitizeRole(body?.role, "free_user");
      const password = String(body?.password || "");
      const orgType: "Personal" | "Enterprise" =
        action === "invite-enterprise-user" || body?.organization_type === "Enterprise"
          ? "Enterprise"
          : "Personal";
      const organizationName = String(body?.organization_name || "").trim();
      const orgId = body?.org_id ? String(body.org_id).trim() : null;
      const roleDefaults = await resolveRoleEntitlementDefaultsBackend(adminSupabase, requestedRole, 1);
      const isActive = body?.is_active !== false;
      const rpmLimit =
        body?.rpm_limit !== undefined
          ? Math.max(0, Math.round(Number(body.rpm_limit) || 0))
          : roleDefaults.rpm_limit;
      const rpdLimit =
        body?.rpd_limit !== undefined
          ? Math.max(0, Math.round(Number(body.rpd_limit) || 0))
          : roleDefaults.rpd_limit;
      const aiCreditMonthlyLimit =
        body?.ai_credit_monthly_limit !== undefined
          ? Math.max(0, Number(body.ai_credit_monthly_limit) || 0)
          : roleDefaults.monthly_ai_credits;
      const gtmosCampaignsQty =
        body?.gtmos_campaigns_quantity !== undefined
          ? Math.max(0, Math.round(Number(body.gtmos_campaigns_quantity) || 0))
          : roleDefaults.gtmos_campaigns_quantity;
      const leadsQty =
        body?.leads_quantity !== undefined
          ? Math.max(0, Math.round(Number(body.leads_quantity) || 0))
          : roleDefaults.leads_quantity;
      const pipelineOppsQty =
        body?.pipeline_opportunities_quantity !== undefined
          ? Math.max(0, Math.round(Number(body.pipeline_opportunities_quantity) || 0))
          : roleDefaults.pipeline_opportunities_quantity;
      const veBusinessCaseQty =
        body?.ve_business_case_quantity !== undefined
          ? Math.max(0, Math.round(Number(body.ve_business_case_quantity) || 0))
          : roleDefaults.ve_business_case_quantity;
      const dataRetentionDays =
        body?.data_retention_days !== undefined
          ? Math.min(3650, Math.max(1, Math.round(Number(body.data_retention_days) || 7)))
          : roleDefaults.data_retention_days;
      const expirationDate =
        body?.expiration_date !== undefined
          ? (body.expiration_date ? String(body.expiration_date).slice(0, 10) : null)
          : roleDefaults.suggested_expiration_date;

      if (!email || !email.includes("@")) {
        return jsonResponse({ error: "A valid email address is required." }, 400);
      }
      if (requestedRole === "super_admin" && actorRole !== "super_admin") {
        return jsonResponse(
          { error: "Forbidden: only a Super Admin can assign the Super Admin role." },
          403
        );
      }

      let createdAuthUser: any = null;
      let mode: "created" | "invited" = "created";

      if (action === "invite-enterprise-user" && !password) {
        mode = "invited";
        const redirectTo = String(body?.redirect_to || "").trim();
        const { data: invData, error: invErr } = await adminSupabase.auth.admin.inviteUserByEmail(
          email,
          {
            data: { full_name: fullName },
            ...(redirectTo ? { redirectTo } : {})
          }
        );
        if (invErr || !invData?.user) {
          return jsonResponse(
            { error: invErr?.message || "Failed to send enterprise invitation." },
            400
          );
        }
        createdAuthUser = invData.user;
      } else {
        if (!password || password.length < 6) {
          return jsonResponse({ error: "Password must be at least 6 characters long." }, 400);
        }
        const { data: createData, error: createErr } = await adminSupabase.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: fullName }
        });
        if (createErr || !createData?.user) {
          return jsonResponse(
            { error: createErr?.message || "Failed to create auth user." },
            400
          );
        }
        createdAuthUser = createData.user;
      }

      const provisioned = await ensureBackendProvisionedUser(adminSupabase, {
        userId: createdAuthUser.id,
        email,
        fullName,
        roleOverride: requestedRole,
        organizationType: orgType,
        orgId,
        organizationName: organizationName || (orgType === "Enterprise" ? `${fullName || email.split("@")[0]} Enterprise` : undefined),
        isActive,
        accountStatus: isActive ? "active" : "suspended",
        rpmLimit,
        rpdLimit,
        aiCreditMonthlyLimit,
        gtmosCampaignsQuantity: gtmosCampaignsQty,
        leadsQuantity: leadsQty,
        pipelineOpportunitiesQuantity: pipelineOppsQty,
        veBusinessCaseQuantity: veBusinessCaseQty,
        dataRetentionDays,
        expirationDate,
        invitedBy: action === "invite-enterprise-user" ? actorUser.id : null,
        allowBootstrapAdmin: false
      });

      const validDays = computeValidDays(expirationDate, createdAuthUser.created_at);

      // Ensure provisioned role/limits overwrite any default DB signup trigger row
      await adminSupabase.from("profiles").update({ role: requestedRole, full_name: fullName || email.split("@")[0] }).eq("id", createdAuthUser.id);
      await adminSupabase
        .from("revos_profiles")
        .update({
          role: requestedRole,
          is_active: isActive,
          account_status: isActive ? "active" : "suspended",
          api_usage_quota: rpdLimit,
          rpm_limit: rpmLimit,
          rpd_limit: rpdLimit,
          ai_credit_monthly_limit: aiCreditMonthlyLimit,
          gtmos_campaigns_quantity: gtmosCampaignsQty,
          leads_quantity: leadsQty,
          pipeline_opportunities_quantity: pipelineOppsQty,
          ve_business_case_quantity: veBusinessCaseQty,
          data_retention_days: dataRetentionDays,
          valid_days: validDays,
          organization_type: orgType,
          expiration_date: expirationDate,
          updated_at: new Date().toISOString()
        })
        .eq("id", createdAuthUser.id);

      if (provisioned?.orgId) {
        await adminSupabase
          .from("organization_subscriptions")
          .update({
            org_rpm_limit: rpmLimit,
            org_rpd_limit: rpdLimit,
            org_ai_credit_pool: aiCreditMonthlyLimit,
            gtmos_campaigns_quantity: gtmosCampaignsQty,
            leads_quantity: leadsQty,
            pipeline_opportunities_quantity: pipelineOppsQty,
            ve_business_case_quantity: veBusinessCaseQty,
            retention_days: dataRetentionDays,
            expires_at: expirationDate,
            valid_period_mode: roleDefaults.valid_period_mode,
            valid_days: validDays,
            updated_at: new Date().toISOString()
          })
          .eq("organization_id", provisioned.orgId);
      }

      if (body?.entitlement_overrides && typeof body.entitlement_overrides === "object") {
        await syncUserEntitlementOverrides(
          adminSupabase,
          createdAuthUser.id,
          requestedRole,
          body.entitlement_overrides,
          actorUser.id
        );
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        targetUserId: createdAuthUser.id,
        action,
        details: { email, role: requestedRole, orgType, mode }
      });

      return jsonResponse({
        status: mode,
        user_id: createdAuthUser.id,
        email,
        role: requestedRole
      });
    }

    // -------------------------------------------------------------------------
    // 4c. UPDATE IDENTITY / ROLE / LIMITS / ORG MEMBERSHIP / STATUS
    // -------------------------------------------------------------------------
    if (action === "update-identity") {
      const targetId = String(body?.user_id || "").trim();
      if (!targetId) {
        return jsonResponse({ error: "user_id is required." }, 400);
      }

      const { data: targetProfile } = await adminSupabase
        .from("profiles")
        .select("role, email")
        .eq("id", targetId)
        .maybeSingle();

      const currentRole = String(targetProfile?.role || "").toLowerCase();
      const nextRole = sanitizeRole(body?.role, currentRole || "free_user");

      if ((currentRole === "super_admin" || nextRole === "super_admin") && actorRole !== "super_admin") {
        return jsonResponse(
          { error: "Forbidden: only a Super Admin can modify Super Admin authority." },
          403
        );
      }

      const fullName = String(body?.full_name || "").trim();
      const isActive = body?.is_active !== false;
      const requestedStatus = body?.account_status
        ? String(body.account_status)
        : isActive
          ? "active"
          : "suspended";
      const rpmLimit = Math.max(0, Math.round(Number(body?.rpm_limit ?? DEFAULT_LIMITS.rpm_limit) || 0));
      const rpdLimit = Math.max(0, Math.round(Number(body?.rpd_limit ?? DEFAULT_LIMITS.rpd_limit) || 0));
      const orgType: "Personal" | "Enterprise" =
        body?.organization_type === "Enterprise" ? "Enterprise" : "Personal";
      const expirationDate = body?.expiration_date ? String(body.expiration_date).slice(0, 10) : null;

      await adminSupabase
        .from("profiles")
        .update({
          full_name: fullName,
          role: nextRole,
          updated_at: new Date().toISOString()
        })
        .eq("id", targetId);

      // Keep auth user metadata full_name aligned cleanly
      await adminSupabase.auth.admin.updateUserById(targetId, {
        user_metadata: { full_name: fullName },
        ban_duration: requestedStatus === "suspended" || requestedStatus === "terminated" ? "876000h" : "none"
      });

      const { data: revosExisting } = await adminSupabase
        .from("revos_profiles")
        .select("*")
        .eq("id", targetId)
        .maybeSingle();

      const { data: profileMeta } = await adminSupabase
        .from("profiles")
        .select("created_at")
        .eq("id", targetId)
        .maybeSingle();

      const targetOrgId = body?.org_id || revosExisting?.org_id || null;
      const aiCreditMonthlyLimit =
        body?.ai_credit_monthly_limit !== undefined
          ? Math.max(0, Number(body.ai_credit_monthly_limit) || 0)
          : Number(revosExisting?.ai_credit_monthly_limit ?? (orgType === "Enterprise" ? 1000 : DEFAULT_LIMITS.ai_credit_monthly_limit));
      const gtmosCampaignsQty =
        body?.gtmos_campaigns_quantity !== undefined
          ? Math.max(0, Math.round(Number(body.gtmos_campaigns_quantity) || 0))
          : Number(revosExisting?.gtmos_campaigns_quantity ?? DEFAULT_LIMITS.gtmos_campaigns_quantity);
      const leadsQty =
        body?.leads_quantity !== undefined
          ? Math.max(0, Math.round(Number(body.leads_quantity) || 0))
          : Number(revosExisting?.leads_quantity ?? DEFAULT_LIMITS.leads_quantity);
      const pipelineOppsQty =
        body?.pipeline_opportunities_quantity !== undefined
          ? Math.max(0, Math.round(Number(body.pipeline_opportunities_quantity) || 0))
          : Number(revosExisting?.pipeline_opportunities_quantity ?? DEFAULT_LIMITS.pipeline_opportunities_quantity);
      const veBusinessCaseQty =
        body?.ve_business_case_quantity !== undefined
          ? Math.max(0, Math.round(Number(body.ve_business_case_quantity) || 0))
          : Number(revosExisting?.ve_business_case_quantity ?? DEFAULT_LIMITS.ve_business_case_quantity);
      const dataRetentionDays =
        body?.data_retention_days !== undefined
          ? Math.min(3650, Math.max(1, Math.round(Number(body.data_retention_days) || 7)))
          : Number(revosExisting?.data_retention_days ?? DEFAULT_LIMITS.data_retention_days);
      const validDays = computeValidDays(
        expirationDate,
        profileMeta?.created_at || revosExisting?.created_at || new Date().toISOString()
      );

      if (targetOrgId) {
        await adminSupabase
          .from("organizations")
          .update({
            org_type: orgType,
            retention_days: dataRetentionDays,
            updated_at: new Date().toISOString()
          })
          .eq("id", targetOrgId);

        const { data: existingSub } = await adminSupabase
          .from("organization_subscriptions")
          .select("*")
          .eq("organization_id", targetOrgId)
          .maybeSingle();

        const nextPurchasedSeats =
          orgType === "Personal"
            ? 1
            : body?.purchased_licenses !== undefined
              ? Math.max(1, Math.round(Number(body.purchased_licenses) || 1))
              : existingSub?.purchased_licenses ?? 1;

        const nextPlanCode =
          orgType === "Personal"
            ? existingSub?.plan_code && existingSub.plan_code !== "enterprise_standard"
              ? existingSub.plan_code
              : "personal_free"
            : existingSub?.plan_code && existingSub.plan_code !== "personal_free"
              ? existingSub.plan_code
              : "enterprise_standard";

        const nextPlanName =
          orgType === "Personal"
            ? existingSub?.plan_name && existingSub.plan_name !== "Enterprise Standard"
              ? existingSub.plan_name
              : "Personal Workspace"
            : existingSub?.plan_name && existingSub.plan_name !== "Personal Workspace"
              ? existingSub.plan_name
              : "Enterprise Standard";

        if (orgType === "Personal") {
          await adminSupabase
            .from("membership_license_allocations")
            .delete()
            .eq("organization_id", targetOrgId);
        }

        await adminSupabase.from("organization_subscriptions").upsert(
          {
            organization_id: targetOrgId,
            plan_code: nextPlanCode,
            plan_name: nextPlanName,
            status: existingSub?.status || "active",
            purchased_licenses: nextPurchasedSeats,
            retention_days: dataRetentionDays,
            org_rpm_limit: rpmLimit,
            org_rpd_limit: rpdLimit,
            org_ai_credit_pool: aiCreditMonthlyLimit,
            gtmos_campaigns_quantity: gtmosCampaignsQty,
            leads_quantity: leadsQty,
            pipeline_opportunities_quantity: pipelineOppsQty,
            ve_business_case_quantity: veBusinessCaseQty,
            expires_at: expirationDate,
            valid_days: validDays,
            updated_at: new Date().toISOString()
          },
          { onConflict: "organization_id" }
        );
      }

      const { error: revosUpsertErr } = await adminSupabase.from("revos_profiles").upsert(
        {
          id: targetId,
          org_id: targetOrgId,
          role: nextRole,
          is_active: isActive,
          account_status: requestedStatus,
          suspended_at: requestedStatus === "suspended" ? new Date().toISOString() : null,
          rpm_limit: rpmLimit,
          rpd_limit: rpdLimit,
          ai_credit_monthly_limit: aiCreditMonthlyLimit,
          gtmos_campaigns_quantity: gtmosCampaignsQty,
          leads_quantity: leadsQty,
          pipeline_opportunities_quantity: pipelineOppsQty,
          ve_business_case_quantity: veBusinessCaseQty,
          data_retention_days: dataRetentionDays,
          valid_days: validDays,
          organization_type: orgType,
          expiration_date: expirationDate,
          updated_at: new Date().toISOString()
        },
        { onConflict: "id" }
      );

      if (revosUpsertErr) {
        return jsonResponse({ error: revosUpsertErr.message }, 400);
      }

      if (body?.entitlement_overrides && typeof body.entitlement_overrides === "object") {
        await syncUserEntitlementOverrides(
          adminSupabase,
          targetId,
          nextRole,
          body.entitlement_overrides,
          actorUser.id
        );
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        targetUserId: targetId,
        action: "update-identity",
        details: {
          role: nextRole,
          is_active: isActive,
          account_status: requestedStatus,
          organization_type: orgType,
          expiration_date: expirationDate
        }
      });

      return jsonResponse({ status: "updated", user_id: targetId });
    }

    // -------------------------------------------------------------------------
    // 4d. USER ACTIVATION / SUSPENSION
    // -------------------------------------------------------------------------
    if (action === "set-account-status") {
      const targetId = String(body?.user_id || "").trim();
      const nextStatus = String(body?.account_status || "").trim();
      const reason = String(body?.reason || "").trim();

      if (!targetId || !["active", "suspended"].includes(nextStatus)) {
        return jsonResponse({ error: "user_id and valid account_status ('active' | 'suspended') are required." }, 400);
      }
      if (targetId === actorUser.id && nextStatus === "suspended") {
        return jsonResponse({ error: "You cannot suspend your own logged-in administrator account." }, 400);
      }

      const isActive = nextStatus === "active";
      await adminSupabase.auth.admin.updateUserById(targetId, {
        ban_duration: isActive ? "none" : "876000h"
      });

      const { error: updErr } = await adminSupabase
        .from("revos_profiles")
        .update({
          is_active: isActive,
          account_status: nextStatus,
          suspended_at: isActive ? null : new Date().toISOString(),
          suspended_reason: isActive ? null : reason || "Suspended by administrator",
          updated_at: new Date().toISOString()
        })
        .eq("id", targetId);

      if (updErr) {
        return jsonResponse({ error: updErr.message }, 400);
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        targetUserId: targetId,
        action: "set-account-status",
        details: { nextStatus, reason }
      });

      return jsonResponse({ status: "ok", user_id: targetId, account_status: nextStatus });
    }

    // -------------------------------------------------------------------------
    // 4e. PERMISSION / FEATURE ENTITLEMENT ASSIGNMENT
    // -------------------------------------------------------------------------
    if (action === "update-user-entitlements") {
      const targetId = String(body?.user_id || "").trim();
      const entitlementsObj = body?.entitlements;
      if (!targetId || !entitlementsObj || typeof entitlementsObj !== "object") {
        return jsonResponse({ error: "user_id and entitlements map are required." }, 400);
      }

      for (const [featureKey, enabled] of Object.entries(entitlementsObj)) {
        await adminSupabase.from("user_entitlements").upsert(
          {
            user_id: targetId,
            feature_key: String(featureKey).trim(),
            is_enabled: Boolean(enabled),
            granted_by: actorUser.id,
            updated_at: new Date().toISOString()
          },
          { onConflict: "user_id,feature_key" }
        );
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        targetUserId: targetId,
        action: "update-user-entitlements",
        details: { entitlements: entitlementsObj }
      });

      return jsonResponse({ status: "ok", user_id: targetId });
    }

    // -------------------------------------------------------------------------
    // 4f. ACCOUNT TERMINATION (Permanent or scheduled purge)
    // -------------------------------------------------------------------------
    if (action === "terminate-identity") {
      const targetId = String(body?.user_id || "").trim();
      const immediateErase = body?.immediate !== false;

      if (!targetId) {
        return jsonResponse({ error: "user_id is required." }, 400);
      }
      if (targetId === actorUser.id) {
        return jsonResponse(
          { error: "Protection Mechanism Bypass Denied: You cannot terminate your own logged-in identity." },
          403
        );
      }

      const { data: targetProfile } = await adminSupabase
        .from("profiles")
        .select("role, email")
        .eq("id", targetId)
        .maybeSingle();

      if (String(targetProfile?.role || "").toLowerCase() === "super_admin" && actorRole !== "super_admin") {
        return jsonResponse(
          { error: "Forbidden: only a Super Admin can terminate another Super Admin." },
          403
        );
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        targetUserId: targetId,
        action: "terminate-identity",
        details: { email: targetProfile?.email || null, immediateErase }
      });

      if (immediateErase) {
        await adminSupabase.from("revos_profiles").delete().eq("id", targetId);
        await adminSupabase.from("profiles").delete().eq("id", targetId);
        await adminSupabase.auth.admin.deleteUser(targetId);
      } else {
        const scheduledPurgeAt = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
        await adminSupabase.auth.admin.updateUserById(targetId, { ban_duration: "876000h" });
        await adminSupabase
          .from("revos_profiles")
          .update({
            is_active: false,
            account_status: "terminated",
            terminated_at: new Date().toISOString(),
            deleted_scheduled_at: scheduledPurgeAt,
            updated_at: new Date().toISOString()
          })
          .eq("id", targetId);
      }

      return jsonResponse({ status: "terminated", user_id: targetId, immediate: immediateErase });
    }

    // -------------------------------------------------------------------------
    // 4g. SCHEDULED LIFECYCLE MAINTENANCE TRIGGER
    // -------------------------------------------------------------------------
    if (action === "run-lifecycle-maintenance") {
      const [{ data: expiredCount }, { data: purgedCount }, { data: monthlyResetCount }] = await Promise.all([
        adminSupabase.rpc("process_expired_revos_accounts"),
        adminSupabase.rpc("purge_terminated_revos_accounts"),
        adminSupabase.rpc("reset_monthly_org_ai_credits")
      ]);
      return jsonResponse({
        status: "ok",
        expired_accounts_updated: expiredCount ?? 0,
        purged_accounts_deleted: purgedCount ?? 0,
        monthly_ai_credits_reset: monthlyResetCount ?? 0
      });
    }

    // -------------------------------------------------------------------------
    // 4h. PLATFORM ENTITLEMENT SETTINGS & GLOBAL AI CREDIT DEFINITIONS
    //     (Strictly RevOS Admin / Super Admin — Zero Tenant Business Data)
    // -------------------------------------------------------------------------
    if (action === "get-platform-entitlement-config") {
      const currentPtMonth = getPtMonthStr();
      const currentPtToday = getPtTodayDateStr();
      const [
        { data: settings },
        { data: creditDefs },
        { data: organizations },
        { data: subscriptions },
        { data: engineEntitlements },
        { data: licenseAllocations },
        { data: memberships },
        { data: revosProfiles },
        engineDs
      ] = await Promise.all([
        adminSupabase
          .from("platform_entitlement_settings")
          .select("*")
          .eq("setting_key", "global_defaults")
          .maybeSingle(),
        adminSupabase
          .from("ai_credit_definitions")
          .select("*")
          .order("updated_at", { ascending: false }),
        adminSupabase.from("organizations").select("*").order("created_at", { ascending: false }),
        adminSupabase.from("organization_subscriptions").select("*"),
        adminSupabase.from("organization_engine_entitlements").select("*"),
        adminSupabase.from("membership_license_allocations").select("id, organization_id, membership_id, status"),
        adminSupabase.from("organization_memberships").select("id, organization_id, user_id, status"),
        adminSupabase.from("revos_profiles").select("id, org_id, is_active, account_status, expiration_date"),
        fetchEngineQuantitiesDatasets(adminSupabase, null)
      ]);

      const memById = new Map<string, any>((memberships || []).map((m: any) => [m.id, m]));
      const revosById = new Map<string, any>((revosProfiles || []).map((rp: any) => [rp.id, rp]));
      const isRevosAccountSeatActive = (rp: any): boolean => {
        if (!rp) return false;
        const accStatus = String(rp.account_status || "active");
        if (["suspended", "terminated", "expired"].includes(accStatus)) return false;
        if (rp.is_active === false) return false;
        if (rp.expiration_date && currentPtToday > String(rp.expiration_date).slice(0, 10)) return false;
        return true;
      };

      return jsonResponse({
        status: "ok",
        settings: settings || {
          setting_key: "global_defaults",
          default_expiration_retention_days: 7,
          enterprise_custom_retention_enabled: true,
          default_personal_rpm_limit: DEFAULT_LIMITS.rpm_limit,
          default_personal_rpd_limit: DEFAULT_LIMITS.rpd_limit
        },
        ai_credit_definitions: creditDefs || [],
        organizations: (organizations || []).map((o: any) => {
          const rawSub = (subscriptions || []).find((s: any) => s.organization_id === o.id) || null;
          const engineUsed = computeEngineQuantitiesUsedForScope(engineDs, { orgId: o.id });
          let sub = rawSub;
          if (rawSub) {
            const usage = calculateMonthlyAiCreditUsage(rawSub, creditDefs || [], currentPtMonth);
            sub = {
              ...rawSub,
              input_token_per_month: usage.inputTokens,
              output_token_per_month: usage.outputTokens,
              org_ai_credits_used: usage.creditsConsumed,
              ai_credit_reset_month: currentPtMonth,
              ...engineUsed
            };
          }
          const engines = (engineEntitlements || []).filter((e: any) => e.organization_id === o.id);
          const orgStatus = String(o.status || "active");
          const subStatus = String(sub?.status || "active");
          const orgIsActive =
            orgStatus === "active" &&
            !["suspended", "expired", "closed", "terminated", "canceled"].includes(subStatus);

          let activeSeats = 0;
          if (orgIsActive) {
            if (o.org_type === "Personal") {
              const orgMembers = (memberships || []).filter((m: any) => m.organization_id === o.id);
              const candidateUserIds = new Set<string>();
              if (o.owner_user_id) candidateUserIds.add(String(o.owner_user_id));
              for (const m of orgMembers) {
                if (m.user_id && ["active", "invited"].includes(String(m.status || "active"))) {
                  candidateUserIds.add(String(m.user_id));
                }
              }
              for (const rp of revosProfiles || []) {
                if (rp.org_id === o.id && rp.id) {
                  candidateUserIds.add(String(rp.id));
                }
              }

              if (revosById.size > 0) {
                const hasActiveUser = Array.from(candidateUserIds).some((uid) => {
                  const memForUser = orgMembers.find((m: any) => m.user_id === uid);
                  if (memForUser && !["active", "invited"].includes(String(memForUser.status || "active"))) {
                    return false;
                  }
                  return isRevosAccountSeatActive(revosById.get(uid));
                });
                activeSeats = hasActiveUser ? 1 : 0;
              } else {
                activeSeats = candidateUserIds.size > 0 ? 1 : 0;
              }
            } else {
              activeSeats = (licenseAllocations || []).filter((l: any) => {
                if (l.organization_id !== o.id || l.status !== "active") return false;
                const mem = l.membership_id ? memById.get(l.membership_id) : null;
                if (memById.size > 0 && l.membership_id) {
                  if (!mem || !["active", "invited"].includes(String(mem.status || "active"))) {
                    return false;
                  }
                }
                if (revosById.size > 0 && mem?.user_id) {
                  if (!isRevosAccountSeatActive(revosById.get(mem.user_id))) {
                    return false;
                  }
                }
                return true;
              }).length;
            }
          }

          return {
            ...o,
            subscription: sub,
            engine_entitlements: engines,
            active_license_count: activeSeats
          };
        })
      });
    }

    if (action === "update-platform-entitlement-settings") {
      const retentionDays = Math.min(
        3650,
        Math.max(1, Math.round(Number(body?.default_expiration_retention_days ?? 7) || 7))
      );
      const customRetentionEnabled = body?.enterprise_custom_retention_enabled !== false;
      const defaultRpm = Math.max(0, Math.round(Number(body?.default_personal_rpm_limit ?? DEFAULT_LIMITS.rpm_limit) || 0));
      const defaultRpd = Math.max(0, Math.round(Number(body?.default_personal_rpd_limit ?? DEFAULT_LIMITS.rpd_limit) || 0));

      const { data: savedSettings, error: setErr } = await adminSupabase
        .from("platform_entitlement_settings")
        .upsert(
          {
            setting_key: "global_defaults",
            default_expiration_retention_days: retentionDays,
            enterprise_custom_retention_enabled: customRetentionEnabled,
            default_personal_rpm_limit: defaultRpm,
            default_personal_rpd_limit: defaultRpd,
            updated_by: actorUser.id,
            updated_at: new Date().toISOString()
          },
          { onConflict: "setting_key" }
        )
        .select("*")
        .single();

      if (setErr) {
        return jsonResponse({ error: setErr.message }, 400);
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        action: "update-platform-entitlement-settings",
        details: {
          default_expiration_retention_days: retentionDays,
          enterprise_custom_retention_enabled: customRetentionEnabled
        }
      });

      return jsonResponse({ status: "updated", settings: savedSettings });
    }

    if (action === "upsert-ai-credit-definition") {
      const aiModel = String(body?.ai_model || body?.aiModel || "").trim();
      if (!aiModel) {
        return jsonResponse({ error: "ai_model is required.", code: "VALIDATION_ERROR" }, 400);
      }
      const inPrice = Math.max(0, Number(body?.input_token_price_per_million ?? body?.inputTokenPricePerMillion ?? 0) || 0);
      const outPrice = Math.max(0, Number(body?.output_token_price_per_million ?? body?.outputTokenPricePerMillion ?? 0) || 0);
      const inTokens = Math.max(0, Math.round(Number(body?.credit_input_tokens ?? body?.creditInputTokens ?? 0) || 0));
      const outTokens = Math.max(0, Math.round(Number(body?.credit_output_tokens ?? body?.creditOutputTokens ?? 0) || 0));
      const inCurrency = String(body?.input_price_currency || body?.inputPriceCurrency || "USD").trim() || "USD";
      const outCurrency = String(body?.output_price_currency || body?.outputPriceCurrency || "USD").trim() || "USD";
      const eqCurrency = String(body?.equivalent_currency || body?.equivalentCurrency || inCurrency).trim() || "USD";
      const computedEq =
        (Math.round(inPrice * 10000) * inTokens + Math.round(outPrice * 10000) * outTokens) / 10000000000;
      const eqValue = Number((Number(body?.one_unit_credit_equivalent ?? body?.oneUnitCreditEquivalent ?? computedEq) || computedEq).toFixed(10));

      const { data: savedDef, error: defErr } = await adminSupabase
        .from("ai_credit_definitions")
        .upsert(
          {
            created_by: actorUser.id,
            updated_by: actorUser.id,
            ai_model: aiModel,
            input_price_currency: inCurrency,
            input_token_price_per_million: Number(inPrice.toFixed(4)),
            output_price_currency: outCurrency,
            output_token_price_per_million: Number(outPrice.toFixed(4)),
            credit_input_tokens: inTokens,
            credit_output_tokens: outTokens,
            equivalent_currency: eqCurrency,
            one_unit_credit_equivalent: eqValue,
            is_platform_global: true,
            updated_at: new Date().toISOString()
          },
          { onConflict: "created_by,ai_model" }
        )
        .select("*")
        .single();

      if (defErr) {
        return jsonResponse({ error: defErr.message }, 400);
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        action: "upsert-ai-credit-definition",
        details: { ai_model: aiModel, one_unit_credit_equivalent: eqValue }
      });

      return jsonResponse({ status: "saved", definition: savedDef });
    }

    if (action === "delete-ai-credit-definition") {
      const defId = String(body?.id || "").trim();
      if (!defId) {
        return jsonResponse({ error: "id is required.", code: "VALIDATION_ERROR" }, 400);
      }
      const { error: delErr } = await adminSupabase.from("ai_credit_definitions").delete().eq("id", defId);
      if (delErr) {
        return jsonResponse({ error: delErr.message }, 400);
      }
      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        action: "delete-ai-credit-definition",
        details: { id: defId }
      });
      return jsonResponse({ status: "deleted", id: defId });
    }

    // -------------------------------------------------------------------------
    // 4h. FEATURE ACCESS CONTROL MATRIX MANAGEMENT
    // -------------------------------------------------------------------------
    if (action === "get-feature-access-matrix") {
      let catalog: any[] = CANONICAL_FEATURE_CATALOG;
      let dbCatalogLoaded = false;
      try {
        const { data: dbCatalog } = await adminSupabase
          .from("feature_catalog")
          .select("*")
          .order("display_order", { ascending: true });
        if (Array.isArray(dbCatalog) && dbCatalog.length > 0) {
          catalog = dbCatalog;
          dbCatalogLoaded = true;
        }
      } catch {
        // fallback to CANONICAL_FEATURE_CATALOG
      }

      let matrixMap: Record<string, Record<string, boolean>> = {};
      let dbMatrixLoaded = false;
      try {
        const { data: dbMatrix } = await adminSupabase
          .from("role_feature_matrix")
          .select("role, feature_id, is_enabled");
        if (Array.isArray(dbMatrix) && dbMatrix.length > 0) {
          for (const row of dbMatrix) {
            if (!matrixMap[row.feature_id]) matrixMap[row.feature_id] = {};
            matrixMap[row.feature_id][row.role] = Boolean(row.is_enabled);
          }
          dbMatrixLoaded = true;
        }
      } catch {
        // fallback
      }

      const rows = catalog.map((feat: any) => {
        const roles: Record<string, boolean> = {};
        for (const roleKey of Object.keys(CANONICAL_ROLE_FEATURE_MATRIX)) {
          if (matrixMap[feat.id] && typeof matrixMap[feat.id][roleKey] === "boolean") {
            roles[roleKey] = matrixMap[feat.id][roleKey];
          } else {
            roles[roleKey] = CANONICAL_ROLE_FEATURE_MATRIX[roleKey]?.[feat.id] ?? false;
          }
        }
        return {
          id: feat.id,
          feature_key: feat.feature_key,
          feature_name: feat.feature_name,
          category: feat.category,
          display_order: feat.display_order,
          description: feat.description || "",
          roles
        };
      });

      return jsonResponse({
        status: "ok",
        features: rows,
        source: dbMatrixLoaded && dbCatalogLoaded ? "database" : "canonical"
      });
    }

    if (action === "update-feature-access-matrix") {
      const updates = Array.isArray(body?.updates) ? body.updates : [];
      if (updates.length === 0) {
        return jsonResponse({ error: "No updates provided.", code: "VALIDATION_ERROR" }, 400);
      }

      const validRoles = new Set(Object.keys(CANONICAL_ROLE_FEATURE_MATRIX));
      const validFeatureIds = new Set(CANONICAL_FEATURE_CATALOG.map(f => f.id));

      const payload = [];
      for (const item of updates) {
        const role = String(item.role || "").trim().toLowerCase();
        const featureId = String(item.feature_id || "").trim();
        const isEnabled = Boolean(item.is_enabled);

        if (!validRoles.has(role)) {
          return jsonResponse({ error: `Invalid role: ${role}`, code: "INVALID_ROLE" }, 400);
        }
        if (!validFeatureIds.has(featureId)) {
          return jsonResponse({ error: `Invalid feature_id: ${featureId}`, code: "INVALID_FEATURE" }, 400);
        }

        payload.push({
          role,
          feature_id: featureId,
          is_enabled: isEnabled,
          updated_at: new Date().toISOString()
        });
      }

      const { error: upsertErr } = await adminSupabase
        .from("role_feature_matrix")
        .upsert(payload, { onConflict: "role,feature_id" });

      if (upsertErr) {
        return jsonResponse({ error: upsertErr.message }, 400);
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        action: "update-feature-access-matrix",
        details: { count: payload.length, samples: payload.slice(0, 5) }
      });

      return jsonResponse({ status: "ok", updated_count: payload.length });
    }

    if (action === "restore-canonical-feature-matrix") {
      if (actorRole !== "super_admin") {
        return jsonResponse(
          { error: "Only Super Admin can restore the canonical feature access matrix.", code: "FORBIDDEN" },
          403
        );
      }

      const payload: any[] = [];
      for (const feat of CANONICAL_FEATURE_CATALOG) {
        for (const roleKey of Object.keys(CANONICAL_ROLE_FEATURE_MATRIX)) {
          payload.push({
            role: roleKey,
            feature_id: feat.id,
            is_enabled: CANONICAL_ROLE_FEATURE_MATRIX[roleKey]?.[feat.id] ?? false,
            updated_at: new Date().toISOString()
          });
        }
      }

      const { error: resetErr } = await adminSupabase
        .from("role_feature_matrix")
        .upsert(payload, { onConflict: "role,feature_id" });

      if (resetErr) {
        return jsonResponse({ error: resetErr.message }, 400);
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        action: "restore-canonical-feature-matrix",
        details: { restored_count: payload.length }
      });

      return jsonResponse({ status: "ok", restored_count: payload.length });
    }


    // -------------------------------------------------------------------------
    // 4h-2. DYNAMIC ENTITLEMENT ACCESS CONTROL MATRIX MANAGEMENT
    // -------------------------------------------------------------------------
    if (action === "get-entitlement-access-matrix") {
      let catalog: any[] = CANONICAL_ENTITLEMENT_CATALOG;
      let dbCatalogLoaded = false;
      try {
        const { data: dbCatalog } = await adminSupabase
          .from("entitlement_catalog")
          .select("*")
          .order("display_order", { ascending: true });
        if (Array.isArray(dbCatalog) && dbCatalog.length > 0) {
          catalog = dbCatalog;
          dbCatalogLoaded = true;
        }
      } catch {
        // fallback to CANONICAL_ENTITLEMENT_CATALOG
      }

      const matrixMap: Record<string, Record<string, CanonicalEntitlementCell>> = {};
      let dbMatrixLoaded = false;
      try {
        const { data: dbMatrix } = await adminSupabase
          .from("role_entitlement_matrix")
          .select("role, entitlement_id, numeric_value, period_mode, period_days, period_label");
        if (Array.isArray(dbMatrix) && dbMatrix.length > 0) {
          for (const row of dbMatrix) {
            if (!matrixMap[row.entitlement_id]) matrixMap[row.entitlement_id] = {};
            matrixMap[row.entitlement_id][row.role] = {
              numeric_value:
                row.numeric_value !== null && row.numeric_value !== undefined
                  ? Number(row.numeric_value)
                  : null,
              period_mode: (row.period_mode as ValidPeriodMode | null) || null,
              period_days:
                row.period_days !== null && row.period_days !== undefined
                  ? Math.max(1, Math.round(Number(row.period_days)))
                  : null,
              period_label: row.period_label ? String(row.period_label) : null
            };
          }
          dbMatrixLoaded = true;
        }
      } catch {
        // fallback
      }

      const rows = catalog.map((ent: any) => {
        const roles: Record<string, CanonicalEntitlementCell> = {};
        for (const roleKey of Object.keys(CANONICAL_ROLE_ENTITLEMENT_MATRIX)) {
          if (matrixMap[ent.id] && matrixMap[ent.id][roleKey]) {
            roles[roleKey] = matrixMap[ent.id][roleKey];
          } else {
            roles[roleKey] = CANONICAL_ROLE_ENTITLEMENT_MATRIX[roleKey]?.[ent.id] || numCell(0);
          }
        }
        return {
          id: ent.id,
          entitlement_key: ent.entitlement_key,
          entitlement_name: ent.entitlement_name,
          category: ent.category,
          value_type: ent.value_type,
          seat_scalable: Boolean(ent.seat_scalable),
          unit_label: ent.unit_label || "",
          display_order: ent.display_order,
          description: ent.description || "",
          roles
        };
      });

      return jsonResponse({
        status: "ok",
        entitlements: rows,
        source: dbMatrixLoaded && dbCatalogLoaded ? "database" : "canonical"
      });
    }

    if (action === "update-entitlement-access-matrix") {
      const updates = Array.isArray(body?.updates) ? body.updates : [];
      if (updates.length === 0) {
        return jsonResponse({ error: "No entitlement matrix updates provided.", code: "VALIDATION_ERROR" }, 400);
      }

      const validRoles = new Set(Object.keys(CANONICAL_ROLE_ENTITLEMENT_MATRIX));
      const catalogById = new Map(CANONICAL_ENTITLEMENT_CATALOG.map((e) => [e.id, e]));
      const payload: any[] = [];

      for (const item of updates) {
        const role = String(item.role || "").trim().toLowerCase();
        const entitlementId = String(item.entitlement_id || "").trim();
        const catalogDef = catalogById.get(entitlementId);

        if (!validRoles.has(role)) {
          return jsonResponse({ error: `Invalid role: ${role}`, code: "INVALID_ROLE" }, 400);
        }
        if (!catalogDef) {
          return jsonResponse({ error: `Invalid entitlement_id: ${entitlementId}`, code: "INVALID_ENTITLEMENT" }, 400);
        }

        if (catalogDef.value_type === "period") {
          const modeRaw = String(item.period_mode || "configurable").trim();
          const periodMode: ValidPeriodMode =
            modeRaw === "fixed_days" || modeRaw === "purchased_period" || modeRaw === "configurable"
              ? modeRaw
              : "configurable";
          const periodDays =
            periodMode === "fixed_days"
              ? Math.max(1, Math.round(Number(item.period_days ?? 7) || 7))
              : null;
          const periodLabel =
            item.period_label && String(item.period_label).trim()
              ? String(item.period_label).trim()
              : periodMode === "fixed_days"
                ? periodDays === 7
                  ? "One Week"
                  : `${periodDays} Days`
                : periodMode === "purchased_period"
                  ? "Purchased Period"
                  : "Configurable";
          payload.push({
            role,
            entitlement_id: entitlementId,
            numeric_value: null,
            period_mode: periodMode,
            period_days: periodDays,
            period_label: periodLabel,
            updated_at: new Date().toISOString()
          });
        } else {
          const parsed = Number(item.numeric_value);
          if (!Number.isFinite(parsed) || parsed < 0) {
            return jsonResponse(
              { error: `Invalid numeric_value for ${entitlementId} (${role}). Must be >= 0.`, code: "VALIDATION_ERROR" },
              400
            );
          }
          const finalValue =
            entitlementId === "ENT-006" || entitlementId === "ENT-007"
              ? Math.max(1, Math.round(parsed))
              : catalogDef.value_type === "integer"
                ? Math.round(parsed)
                : Number(parsed.toFixed(4));
          payload.push({
            role,
            entitlement_id: entitlementId,
            numeric_value: finalValue,
            period_mode: null,
            period_days: null,
            period_label: null,
            updated_at: new Date().toISOString()
          });
        }
      }

      const { error: upsertErr } = await adminSupabase
        .from("role_entitlement_matrix")
        .upsert(payload, { onConflict: "role,entitlement_id" });

      if (upsertErr) {
        return jsonResponse({ error: upsertErr.message }, 400);
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        action: "update-entitlement-access-matrix",
        details: { count: payload.length, samples: payload.slice(0, 6) }
      });

      return jsonResponse({ status: "ok", updated_count: payload.length });
    }

    if (action === "restore-canonical-entitlement-matrix") {
      if (actorRole !== "super_admin") {
        return jsonResponse(
          { error: "Only Super Admin can restore the canonical entitlement access matrix.", code: "FORBIDDEN" },
          403
        );
      }

      const payload: any[] = [];
      for (const ent of CANONICAL_ENTITLEMENT_CATALOG) {
        for (const roleKey of Object.keys(CANONICAL_ROLE_ENTITLEMENT_MATRIX)) {
          const cell = CANONICAL_ROLE_ENTITLEMENT_MATRIX[roleKey]?.[ent.id] || numCell(0);
          payload.push({
            role: roleKey,
            entitlement_id: ent.id,
            numeric_value: cell.numeric_value,
            period_mode: cell.period_mode,
            period_days: cell.period_days,
            period_label: cell.period_label,
            updated_at: new Date().toISOString()
          });
        }
      }

      const { error: resetErr } = await adminSupabase
        .from("role_entitlement_matrix")
        .upsert(payload, { onConflict: "role,entitlement_id" });

      if (resetErr) {
        return jsonResponse({ error: resetErr.message }, 400);
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        action: "restore-canonical-entitlement-matrix",
        details: { restored_count: payload.length }
      });

      return jsonResponse({ status: "ok", restored_count: payload.length });
    }

    // -------------------------------------------------------------------------
    // 4i. ENTERPRISE ORGANIZATION PROVISIONING & ENTITLEMENT MANAGEMENT
    //     (RevOS Console Enterprise Management — Strict Tenant Data Isolation)
    // -------------------------------------------------------------------------
    if (action === "create-enterprise-organization") {
      const name = String(body?.name || body?.organization_name || "").trim();
      const adminEmail = String(body?.admin_email || "").trim().toLowerCase();
      const adminFullName = String(body?.admin_full_name || "").trim();
      const adminPassword = String(body?.admin_password || "");
      const adminMode: "create" | "invite" = body?.admin_mode === "invite" ? "invite" : "create";
      const assignAsOwner = body?.assign_as_owner !== false;

      if (!name) {
        return jsonResponse({ error: "Enterprise organization name is required.", code: "VALIDATION_ERROR" }, 400);
      }
      if (!adminEmail || !adminEmail.includes("@")) {
        return jsonResponse({ error: "A valid initial Enterprise Administrator email is required.", code: "VALIDATION_ERROR" }, 400);
      }

      const purchasedLicenses = Math.max(1, Math.round(Number(body?.purchased_licenses ?? 1) || 1));
      const entDefaults = await resolveRoleEntitlementDefaultsBackend(
        adminSupabase,
        "enterprise_user",
        purchasedLicenses
      );

      const retentionDays = Math.min(
        3650,
        Math.max(
          1,
          Math.round(
            Number(body?.retention_days ?? entDefaults.data_retention_days) || entDefaults.data_retention_days
          )
        )
      );
      const orgRpm =
        body?.org_rpm_limit !== undefined
          ? Math.max(0, Math.round(Number(body.org_rpm_limit) || 0))
          : entDefaults.rpm_limit;
      const orgRpd =
        body?.org_rpd_limit !== undefined
          ? Math.max(0, Math.round(Number(body.org_rpd_limit) || 0))
          : entDefaults.rpd_limit;
      const orgCreditPool =
        body?.org_ai_credit_pool !== undefined
          ? Math.max(0, Number(body.org_ai_credit_pool) || 0)
          : entDefaults.monthly_ai_credits;
      const gtmosCampaignsQty =
        body?.gtmos_campaigns_quantity !== undefined
          ? Math.max(0, Math.round(Number(body.gtmos_campaigns_quantity) || 0))
          : entDefaults.gtmos_campaigns_quantity;
      const leadsQty =
        body?.leads_quantity !== undefined
          ? Math.max(0, Math.round(Number(body.leads_quantity) || 0))
          : entDefaults.leads_quantity;
      const pipelineOppsQty =
        body?.pipeline_opportunities_quantity !== undefined
          ? Math.max(0, Math.round(Number(body.pipeline_opportunities_quantity) || 0))
          : entDefaults.pipeline_opportunities_quantity;
      const veBusinessCaseQty =
        body?.ve_business_case_quantity !== undefined
          ? Math.max(0, Math.round(Number(body.ve_business_case_quantity) || 0))
          : entDefaults.ve_business_case_quantity;
      const orgExpiresAt =
        body?.expires_at !== undefined
          ? (body.expires_at ? String(body.expires_at).slice(0, 10) : null)
          : entDefaults.suggested_expiration_date;
      const planCode = String(body?.plan_code || "enterprise_standard").trim() || "enterprise_standard";
      const planName = String(body?.plan_name || "Enterprise Standard").trim() || "Enterprise Standard";
      const rawEntitlementOverrides =
        body?.entitlement_overrides && typeof body.entitlement_overrides === "object"
          ? (body.entitlement_overrides as Record<string, any>)
          : null;

      const resolveEngineFromOverrides = (id: string, key: string): boolean => {
        if (!rawEntitlementOverrides) return true;
        if (id in rawEntitlementOverrides) return Boolean(rawEntitlementOverrides[id]);
        if (key in rawEntitlementOverrides) return Boolean(rawEntitlementOverrides[key]);
        return true;
      };

      const enabledEngines: Record<string, boolean> =
        body?.engine_entitlements && typeof body.engine_entitlements === "object"
          ? body.engine_entitlements
          : {
              gtmos: resolveEngineFromOverrides("GTMOS-000", "gtmos"),
              lead_qualification: resolveEngineFromOverrides("LEAD-000", "lead_qualification"),
              pipeline_assessment: resolveEngineFromOverrides("PIPE-000", "pipeline_assessment"),
              revenue_intelligence: resolveEngineFromOverrides("REV-000", "revenue_intelligence"),
              value_engineering: resolveEngineFromOverrides("T-VE-000", "value_engineering")
            };

      // 1. Resolve or provision initial Enterprise Admin global Auth user
      const authListRes = await adminSupabase.auth.admin.listUsers({ perPage: 500 });
      const existingAuthUser = (authListRes?.data?.users || []).find(
        (u: any) => String(u.email || "").trim().toLowerCase() === adminEmail
      );

      let adminUserId: string | null = existingAuthUser?.id || null;
      let adminModeResult: "linked_existing" | "created" | "invited" = "linked_existing";

      if (!adminUserId) {
        if (adminMode === "invite" && !adminPassword) {
          adminModeResult = "invited";
          const redirectTo = String(body?.redirect_to || "").trim();
          const { data: invData, error: invErr } = await adminSupabase.auth.admin.inviteUserByEmail(
            adminEmail,
            {
              data: { full_name: adminFullName || adminEmail.split("@")[0] },
              ...(redirectTo ? { redirectTo } : {})
            }
          );
          if (invErr || !invData?.user?.id) {
            return jsonResponse({ error: invErr?.message || "Failed to invite Enterprise administrator." }, 400);
          }
          adminUserId = invData.user.id;
        } else {
          if (!adminPassword || adminPassword.length < 6) {
            return jsonResponse(
              { error: "admin_password (min 6 chars) is required when creating a new administrator user.", code: "VALIDATION_ERROR" },
              400
            );
          }
          adminModeResult = "created";
          const { data: createData, error: createErr } = await adminSupabase.auth.admin.createUser({
            email: adminEmail,
            password: adminPassword,
            email_confirm: true,
            user_metadata: { full_name: adminFullName || adminEmail.split("@")[0] }
          });
          if (createErr || !createData?.user?.id) {
            return jsonResponse({ error: createErr?.message || "Failed to create Enterprise administrator." }, 400);
          }
          adminUserId = createData.user.id;
        }
      }

      // 2. Create Enterprise Organization
      const { data: createdOrg, error: orgErr } = await adminSupabase
        .from("organizations")
        .insert({
          name,
          org_type: "Enterprise",
          status: "active",
          owner_user_id: adminUserId,
          industry: body?.industry ? String(body.industry).trim() : null,
          country: body?.country ? String(body.country).trim() : null,
          region: body?.region ? String(body.region).trim() : null,
          description: body?.description ? String(body.description).trim() : null,
          website: body?.website ? String(body.website).trim() : null,
          retention_days: retentionDays
        })
        .select("*")
        .single();

      if (orgErr || !createdOrg?.id) {
        return jsonResponse({ error: orgErr?.message || "Failed to create Enterprise organization." }, 400);
      }

      // 3. Provision Global Identity / Active Org Default (without overwriting super_admin/revos_admin role)
      const provisionedAdmin = await ensureBackendProvisionedUser(adminSupabase, {
        userId: adminUserId,
        email: adminEmail,
        fullName: adminFullName || adminEmail.split("@")[0],
        roleOverride: existingAuthUser ? undefined : "enterprise_user",
        organizationType: "Enterprise",
        orgId: createdOrg.id,
        isActive: true,
        accountStatus: "active",
        rpmLimit: orgRpm,
        rpdLimit: orgRpd,
        aiCreditMonthlyLimit: orgCreditPool,
        gtmosCampaignsQuantity: gtmosCampaignsQty,
        leadsQuantity: leadsQty,
        pipelineOpportunitiesQuantity: pipelineOppsQty,
        veBusinessCaseQuantity: veBusinessCaseQty,
        dataRetentionDays: retentionDays,
        expirationDate: orgExpiresAt,
        allowBootstrapAdmin: false
      });

      if (!existingAuthUser) {
        await adminSupabase
          .from("revos_profiles")
          .update({
            org_id: createdOrg.id,
            role: "enterprise_user",
            organization_type: "Enterprise",
            rpm_limit: orgRpm,
            rpd_limit: orgRpd,
            ai_credit_monthly_limit: orgCreditPool,
            gtmos_campaigns_quantity: gtmosCampaignsQty,
            leads_quantity: leadsQty,
            pipeline_opportunities_quantity: pipelineOppsQty,
            ve_business_case_quantity: veBusinessCaseQty,
            data_retention_days: retentionDays,
            expiration_date: orgExpiresAt,
            updated_at: new Date().toISOString()
          })
          .eq("id", adminUserId);
      } else if (!provisionedAdmin?.revosProfile?.org_id) {
        await adminSupabase
          .from("revos_profiles")
          .update({
            org_id: createdOrg.id,
            organization_type: "Enterprise",
            updated_at: new Date().toISOString()
          })
          .eq("id", adminUserId);
      }

      // 4. Create Active Enterprise Membership for Initial Administrator
      const { data: createdMem } = await adminSupabase
        .from("organization_memberships")
        .upsert(
          {
            organization_id: createdOrg.id,
            user_id: adminUserId,
            membership_role: assignAsOwner ? "owner" : "admin",
            status: "active",
            job_title: String(body?.admin_job_title || "Enterprise Administrator").trim(),
            invited_by: actorUser.id
          },
          { onConflict: "organization_id,user_id" }
        )
        .select("*")
        .single();

      // 5. Seed Subscription, Engine Entitlements, Roles, Reporting Closure & Seat License
      await seedDefaultOrgEntitlements(adminSupabase, {
        organizationId: createdOrg.id,
        orgType: "Enterprise",
        ownerUserId: adminUserId,
        membershipId: createdMem?.id || null,
        isOwner: assignAsOwner,
        retentionDays,
        purchasedLicenses,
        planCode,
        planName,
        rpmLimit: orgRpm,
        rpdLimit: orgRpd,
        aiCreditPool: orgCreditPool,
        gtmosCampaignsQuantity: gtmosCampaignsQty,
        leadsQuantity: leadsQty,
        pipelineOpportunitiesQuantity: pipelineOppsQty,
        veBusinessCaseQuantity: veBusinessCaseQty,
        expiresAt: orgExpiresAt,
        validPeriodMode: entDefaults.valid_period_mode,
        enabledEngines
      });

      if (rawEntitlementOverrides) {
        const PLATFORM_ADMIN_KEYS = new Set([
          "pa-001",
          "pa-002",
          "platform.admin_panel",
          "platform.revos_console",
          "feature.platform.admin_panel",
          "feature.platform.revos_console"
        ]);
        const filteredEnterpriseOverrides: Record<string, boolean> = {};
        for (const [k, v] of Object.entries(rawEntitlementOverrides)) {
          const lowerK = String(k || "").trim().toLowerCase();
          if (!lowerK || PLATFORM_ADMIN_KEYS.has(lowerK)) continue;
          filteredEnterpriseOverrides[k] = Boolean(v);
        }
        const effectiveAdminRole = !existingAuthUser
          ? "enterprise_user"
          : sanitizeRole(provisionedAdmin?.revosProfile?.role || "enterprise_user");
        await syncUserEntitlementOverrides(
          adminSupabase,
          adminUserId,
          effectiveAdminRole,
          filteredEnterpriseOverrides,
          actorUser.id
        );
      }

      // If not owner, explicitly assign org_admin role too
      if (!assignAsOwner && createdMem?.id) {
        const { data: orgAdminRole } = await adminSupabase
          .from("organization_roles")
          .select("id")
          .is("organization_id", null)
          .eq("role_key", "org_admin")
          .maybeSingle();
        if (orgAdminRole?.id) {
          await adminSupabase.from("membership_role_assignments").upsert(
            {
              organization_id: createdOrg.id,
              membership_id: createdMem.id,
              role_id: orgAdminRole.id
            },
            { onConflict: "organization_id,membership_id,role_id" }
          );
        }
      }

      await Promise.all([
        recordAuthAudit(adminSupabase, {
          actorUserId: actorUser.id,
          targetUserId: adminUserId,
          action: "create-enterprise-organization",
          details: {
            organization_id: createdOrg.id,
            organization_name: createdOrg.name,
            admin_email: adminEmail,
            admin_mode: adminModeResult,
            purchased_licenses: purchasedLicenses,
            retention_days: retentionDays
          }
        }),
        recordOrgAudit(adminSupabase, {
          organizationId: createdOrg.id,
          actorUserId: actorUser.id,
          eventType: "organization.created",
          resourceType: "organization",
          resourceId: createdOrg.id,
          afterData: {
            name: createdOrg.name,
            purchased_licenses: purchasedLicenses,
            retention_days: retentionDays,
            initial_admin_user_id: adminUserId
          }
        })
      ]);

      return jsonResponse({
        status: "created",
        organization: createdOrg,
        initial_admin: {
          user_id: adminUserId,
          email: adminEmail,
          membership_id: createdMem?.id || null,
          mode: adminModeResult
        }
      });
    }

    if (action === "update-organization-entitlements") {
      const organizationId = String(body?.organization_id || "").trim();
      if (!organizationId) {
        return jsonResponse({ error: "organization_id is required.", code: "VALIDATION_ERROR" }, 400);
      }

      const { data: existingOrg } = await adminSupabase
        .from("organizations")
        .select("*")
        .eq("id", organizationId)
        .maybeSingle();

      if (!existingOrg) {
        return jsonResponse({ error: "Organization not found.", code: "RESOURCE_NOT_FOUND" }, 404);
      }

      const retentionDays =
        body?.retention_days !== undefined
          ? Math.min(3650, Math.max(1, Math.round(Number(body.retention_days) || 7)))
          : existingOrg.retention_days ?? 7;

      if (body?.purchased_licenses !== undefined) {
        const nextPurchased = Math.max(1, Math.round(Number(body.purchased_licenses) || 1));
        const { data: activeLicRows } = await adminSupabase
          .from("membership_license_allocations")
          .select("id")
          .eq("organization_id", organizationId)
          .eq("status", "active");
        const activeCount = (activeLicRows || []).length;
        if (nextPurchased < activeCount) {
          return jsonResponse(
            {
              error: `Cannot reduce purchased_licenses to ${nextPurchased} while ${activeCount} seat licenses are actively allocated.`,
              code: "VALIDATION_ERROR"
            },
            400
          );
        }
      }

      const orgUpdate: Record<string, unknown> = {
        retention_days: retentionDays,
        updated_at: new Date().toISOString()
      };
      if (body?.status && ["pending_setup", "active", "suspended", "expired", "closed", "terminated"].includes(String(body.status))) {
        orgUpdate.status = String(body.status);
      }
      if (body?.name) {
        orgUpdate.name = String(body.name).trim();
      }

      await adminSupabase.from("organizations").update(orgUpdate).eq("id", organizationId);

      const { data: existingSub } = await adminSupabase
        .from("organization_subscriptions")
        .select("*")
        .eq("organization_id", organizationId)
        .maybeSingle();

      const orgExpiresAt =
        body?.expires_at !== undefined
          ? (body.expires_at ? String(body.expires_at).slice(0, 10) : null)
          : existingSub?.expires_at ?? null;

      const rawPlanCode = String(
        body?.plan_code ||
          existingSub?.plan_code ||
          (existingOrg.org_type === "Enterprise" ? "enterprise_standard" : "personal_free")
      ).trim();
      const rawPlanName = String(
        body?.plan_name ||
          existingSub?.plan_name ||
          (existingOrg.org_type === "Enterprise" ? "Enterprise Standard" : "Personal Workspace")
      ).trim();

      const nextPlanCode =
        existingOrg.org_type === "Personal"
          ? rawPlanCode && rawPlanCode !== "enterprise_standard"
            ? rawPlanCode
            : "personal_free"
          : rawPlanCode && rawPlanCode !== "personal_free"
            ? rawPlanCode
            : "enterprise_standard";

      const nextPlanName =
        existingOrg.org_type === "Personal"
          ? rawPlanName && rawPlanName !== "Enterprise Standard"
            ? rawPlanName
            : "Personal Workspace"
          : rawPlanName && rawPlanName !== "Personal Workspace"
            ? rawPlanName
            : "Enterprise Standard";

      if (existingOrg.org_type === "Personal") {
        await adminSupabase
          .from("membership_license_allocations")
          .delete()
          .eq("organization_id", organizationId);
      }

      const subPayload: Record<string, unknown> = {
        organization_id: organizationId,
        plan_code: nextPlanCode,
        plan_name: nextPlanName,
        status: String(body?.subscription_status || existingSub?.status || "active"),
        purchased_licenses:
          existingOrg.org_type === "Personal"
            ? 1
            : body?.purchased_licenses !== undefined
              ? Math.max(1, Math.round(Number(body.purchased_licenses) || 1))
              : existingSub?.purchased_licenses ?? 1,
        retention_days: retentionDays,
        org_rpm_limit:
          body?.org_rpm_limit !== undefined
            ? Math.max(0, Math.round(Number(body.org_rpm_limit) || 0))
            : existingSub?.org_rpm_limit ?? DEFAULT_LIMITS.rpm_limit,
        org_rpd_limit:
          body?.org_rpd_limit !== undefined
            ? Math.max(0, Math.round(Number(body.org_rpd_limit) || 0))
            : existingSub?.org_rpd_limit ?? DEFAULT_LIMITS.rpd_limit,
        org_ai_credit_pool:
          body?.org_ai_credit_pool !== undefined
            ? Math.max(0, Number(body.org_ai_credit_pool) || 0)
            : existingSub?.org_ai_credit_pool ?? 1500,
        gtmos_campaigns_quantity:
          body?.gtmos_campaigns_quantity !== undefined
            ? Math.max(0, Math.round(Number(body.gtmos_campaigns_quantity) || 0))
            : existingSub?.gtmos_campaigns_quantity ?? 30,
        leads_quantity:
          body?.leads_quantity !== undefined
            ? Math.max(0, Math.round(Number(body.leads_quantity) || 0))
            : existingSub?.leads_quantity ?? 200,
        pipeline_opportunities_quantity:
          body?.pipeline_opportunities_quantity !== undefined
            ? Math.max(0, Math.round(Number(body.pipeline_opportunities_quantity) || 0))
            : existingSub?.pipeline_opportunities_quantity ?? 100,
        ve_business_case_quantity:
          body?.ve_business_case_quantity !== undefined
            ? Math.max(0, Math.round(Number(body.ve_business_case_quantity) || 0))
            : existingSub?.ve_business_case_quantity ?? 30,
        expires_at: orgExpiresAt,
        valid_days: computeValidDays(orgExpiresAt, existingSub?.starts_at || existingOrg.created_at),
        updated_at: new Date().toISOString()
      };

      const { data: savedSub } = await adminSupabase
        .from("organization_subscriptions")
        .upsert(subPayload, { onConflict: "organization_id" })
        .select("*")
        .single();

      if (body?.engine_entitlements && typeof body.engine_entitlements === "object") {
        for (const [engKey, enabled] of Object.entries(body.engine_entitlements)) {
          if (!isEngineFeatureKey(String(engKey))) continue;
          await adminSupabase.from("organization_engine_entitlements").upsert(
            {
              organization_id: organizationId,
              engine_key: String(engKey),
              is_enabled: Boolean(enabled),
              granted_by: actorUser.id,
              updated_at: new Date().toISOString()
            },
            { onConflict: "organization_id,engine_key" }
          );
        }
      }

      await Promise.all([
        recordAuthAudit(adminSupabase, {
          actorUserId: actorUser.id,
          action: "update-organization-entitlements",
          details: { organization_id: organizationId, retention_days: retentionDays, purchased_licenses: subPayload.purchased_licenses }
        }),
        recordOrgAudit(adminSupabase, {
          organizationId,
          actorUserId: actorUser.id,
          eventType: "entitlements.updated",
          resourceType: "organization_subscription",
          resourceId: savedSub?.id || organizationId,
          afterData: subPayload
        })
      ]);

      return jsonResponse({ status: "updated", organization_id: organizationId, subscription: savedSub });
    }

    return jsonResponse({ error: `Unsupported action: ${action}` }, 400);
  } catch (err: any) {
    return jsonResponse(
      { error: err?.message || "Unexpected backend authentication service error." },
      500
    );
  }
});
