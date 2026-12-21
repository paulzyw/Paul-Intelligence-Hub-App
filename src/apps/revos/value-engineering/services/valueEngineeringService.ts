import { supabase } from '../../../../lib/supabase';
import {
  getActiveRevOSOrganizationId,
  resolveAuthenticatedRevOSUserId
} from '../../utils/userIsolation';
import type {
  VECanonicalValueDriver
} from '../config/types';
import type {
  CreateVEProjectInput,
  UpdateVEProjectInput,
  VEAIContextAnalysisResult,
  VEAIImpactAndDimensionResult,
  VEAIReasoningRunRecord,
  VEAIRootCauseAnalysisResult,
  VEAISolutionAnalysisResult,
  VEAIValueDriverTreeResult,
  VEAIValueHypothesisResult,
  VEAIWorkshopAnalysisResult,
  VEAIWorkshopQuestionsResult,
  VEBusinessImpactRecord,
  VEBusinessImpactType,
  VEBusinessProblemRecord,
  VECapabilityValidationStatus,
  VECauseCategory,
  VEConfidenceLevel,
  VEContextSnapshotRecord,
  VEDimensionAssessmentRecord,
  VEDimensionAssessmentStatus,
  VEDimensionPriorityLevel,
  VEDimensionRelevanceLevel,
  VEEvidenceLinkObjectType,
  VEEvidenceLinkRecord,
  VEEvidenceRecord,
  VEEvidenceRelationshipType,
  VEEvidenceType,
  VEEvidenceValidationStatus,
  VEImpactFlagRecord,
  VELinkableOpportunity,
  VEProjectDetailPayload,
  VEProjectRecord,
  VEQuotaStatus,
  VERootCauseRecord,
  VERootCauseValidationStatus,
  VESolutionCapabilityRecord,
  VESolutionMappingRecord,
  VESolutionMappingStatus,
  VESolutionProfileRecord,
  VETreeNodeType,
  VEValueDriverRecord,
  VEValueDriverRelationshipRecord,
  VEValueHypothesisRecord,
  VEWorkflowStatus,
  VEWorkflowStepRecord,
  VEWorkshopDetailPayload,
  VEWorkshopQuestionRecord,
  VEWorkshopRecord,
  VEWorkshopReportRecord,
  VEWorkshopResponseRecord,
  VEWorkshopType,
  VEKPIDirectionality,
  VEKPIValidationStatus,
  VEBaselineKPIRecord,
  VEAssumptionCategory,
  VEAssumptionRecord,
  VEFinancialModelRecord,
  VEBenefitType,
  VEBenefitStreamRecord,
  VECostCategory,
  VECostStreamRecord,
  VEFinancialCalculationRunRecord,
  VECashFlowPeriodResult,
  VEFinancialMetricResults,
  VEBusinessCaseStatus,
  VEBusinessCaseRecord,
  VEExecutiveAudience,
  VEExecutiveCommReviewStatus,
  VEExecutiveCommunicationRecord,
  VERealizationPlanStatus,
  VERealizationPlanRecord,
  VERealizationActivityStatus,
  VERealizationActivityRecord,
  VERealizationMeasurementRecord
} from '../types';

export const VE_EXEC_AUDIENCE_OPTIONS: ReadonlyArray<{ value: VEExecutiveAudience; label: string; lens: string }> = [
  { value: 'CFO', label: 'Chief Financial Officer (CFO)', lens: 'Payback velocity, NPV vs hurdle rate, TCO predictability & downside sensitivity' },
  { value: 'CEO', label: 'Chief Executive Officer (CEO)', lens: 'Strategic growth, competitive velocity, capital allocation & enterprise risk posture' },
  { value: 'COO', label: 'Chief Operating Officer (COO)', lens: 'Operational throughput, cycle-time compression, capacity unlock & adoption risk' },
  { value: 'CIO_CTO', label: 'CIO / CTO', lens: 'Architecture simplification, integration feasibility, TCO consolidation & governance' },
  { value: 'BUSINESS_UNIT_LEADER', label: 'Business Unit Leader', lens: 'Functional KPI impact, frontline productivity & 90-day operational wins' },
  { value: 'OTHER', label: 'Executive Sponsor / Steering Committee', lens: 'Cross-functional sponsorship & investment readiness' }
];

export const VE_CALCULATION_METHOD_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'run_rate_ramp', label: 'Run-Rate & Periodic Ramp' },
  { value: 'FM-001', label: 'FM-001 · Direct Operating Cost Reduction' },
  { value: 'FM-002', label: 'FM-002 · Labor Cost Reduction' },
  { value: 'FM-003', label: 'FM-003 · Material Cost Reduction' },
  { value: 'FM-004', label: 'FM-004 · Energy Cost Reduction' },
  { value: 'FM-005', label: 'FM-005 · Recoverable Production Value' },
  { value: 'FM-006', label: 'FM-006 · Incremental Contribution Margin' },
  { value: 'FM-007', label: 'FM-007 · Working Capital Release (One-Time)' },
  { value: 'FM-008', label: 'FM-008 · Financing Cost Reduction' },
  { value: 'FM-009', label: 'FM-009 · Expected Loss Reduction' },
  { value: 'FM-010', label: 'FM-010 · Capital Expenditure Avoidance' },
  { value: 'FM-011', label: 'FM-011 · Cost Avoidance' },
  { value: 'FM-012', label: 'FM-012 · Revenue Leakage Recovery' },
  { value: 'FM-013', label: 'FM-013 · Time-to-Market Acceleration' },
  { value: 'FM-014', label: 'FM-014 · Asset Lifecycle Extension' },
  { value: 'FM-015', label: 'FM-015 · Productivity-Capacity Benefit' }
];

export const VE_KPI_DIRECTIONALITY_OPTIONS: ReadonlyArray<{ value: VEKPIDirectionality; label: string }> = [
  { value: 'increase_is_better', label: 'Increase is Better' },
  { value: 'decrease_is_better', label: 'Decrease is Better' },
  { value: 'target_range', label: 'Target Range' },
  { value: 'context_dependent', label: 'Context Dependent' }
];

export const VE_ASSUMPTION_CATEGORY_OPTIONS: ReadonlyArray<{ value: VEAssumptionCategory; label: string }> = [
  { value: 'operational', label: 'Operational' },
  { value: 'financial', label: 'Financial' },
  { value: 'technical', label: 'Technical' },
  { value: 'market', label: 'Market / Commercial' },
  { value: 'organizational', label: 'Organizational / Adoption' }
];

export const VE_BENEFIT_TYPE_OPTIONS: ReadonlyArray<{ value: VEBenefitType; label: string; category: string }> = [
  { value: 'BT-01', label: 'BT-01 · Direct Cost Reduction', category: 'Cost Savings' },
  { value: 'BT-02', label: 'BT-02 · Cost Avoidance', category: 'Cost Avoidance' },
  { value: 'BT-03', label: 'BT-03 · Operational Productivity Gain', category: 'Productivity' },
  { value: 'BT-04', label: 'BT-04 · Cycle Time & Speed Acceleration', category: 'Time-to-Value' },
  { value: 'BT-05', label: 'BT-05 · Revenue Expansion / Earlier Commercialization', category: 'Revenue Growth' },
  { value: 'BT-06', label: 'BT-06 · Revenue Retention & Churn Reduction', category: 'Revenue Protection' },
  { value: 'BT-07', label: 'BT-07 · Risk & Compliance Loss Prevention', category: 'Risk Mitigation' },
  { value: 'BT-08', label: 'BT-08 · Capital & Asset Utilization Efficiency', category: 'Working Capital' },
  { value: 'BT-09', label: 'BT-09 · Vendor & Tool Consolidation Savings', category: 'Cost Savings' },
  { value: 'BT-10', label: 'BT-10 · Quality & Rework Reduction', category: 'Operational Quality' },
  { value: 'BT-11', label: 'BT-11 · Strategic & Customer Experience Uplift', category: 'Strategic Value' }
];

export const VE_COST_CATEGORY_OPTIONS: ReadonlyArray<{ value: VECostCategory; label: string }> = [
  { value: 'initial_investment', label: 'Initial Implementation / Capex (Year 0)' },
  { value: 'recurring_cost', label: 'Recurring Subscription / Services / Opex' }
];

export const VE_REALIZATION_PHASES: ReadonlyArray<{ id: string; title: string; focus: string }> = [
  { id: 'phase_1_baseline', title: 'Phase 1 — Baseline', focus: 'Establish verified baseline KPIs, measurement ownership, and governance cadences.' },
  { id: 'phase_2_deploy', title: 'Phase 2 — Deploy', focus: 'Implement core solution capabilities, technical integrations, and operating workflows.' },
  { id: 'phase_3_adopt', title: 'Phase 3 — Adopt', focus: 'Scale user enablement across target business units, teams, and geographies.' },
  { id: 'phase_4_realize', title: 'Phase 4 — Realize', focus: 'Track operational KPI improvements and capture audited economic benefit streams.' },
  { id: 'phase_5_optimize', title: 'Phase 5 — Optimize', focus: 'Compare business-case expectation vs actual realized value and tune performance.' }
];

export function computeClientFinancialPreview(params: {
  periodCount: number;
  periodUnit?: 'year' | 'month';
  discountRate: number;
  cashFlowTiming?: 'end_of_period' | 'start_of_period';
  benefitStreams: VEBenefitStreamRecord[];
  costStreams: VECostStreamRecord[];
}): {
  cashFlow: VECashFlowPeriodResult[];
  metrics: VEFinancialMetricResults;
} {
  const periodUnit: 'year' | 'month' = params.periodUnit === 'month' ? 'month' : 'year';
  const maxPeriods = periodUnit === 'month' ? 120 : 20;
  const defaultPeriods = periodUnit === 'month' ? 36 : 3;
  const periodCount = Math.max(1, Math.min(maxPeriods, Math.round(params.periodCount || defaultPeriods)));
  let discountRate = Number(params.discountRate);
  if (isNaN(discountRate) || discountRate < 0) discountRate = 0.095;
  if (discountRate > 1.0) discountRate = discountRate / 100;

  const periodicDiscountRate =
    periodUnit === 'month' ? Math.pow(1 + discountRate, 1 / 12) - 1 : discountRate;
  const cashFlowTiming = params.cashFlowTiming === 'start_of_period' ? 'start_of_period' : 'end_of_period';

  const activeBenefits = params.benefitStreams.filter(
    (b) => b.is_active && b.validation_status !== 'excluded' && b.overlap_status !== 'excluded'
  );
  const activeCosts = params.costStreams.filter((c) => c.is_active && c.validation_status !== 'excluded');

  const periodBenefits = new Array(periodCount + 1).fill(0);
  const periodCosts = new Array(periodCount + 1).fill(0);

  for (const b of activeBenefits) {
    const fullVal = Number(b.full_run_rate_value || 0);
    const startP = Math.max(0, Number(b.start_period ?? 1));
    const duration = b.duration_periods != null ? Number(b.duration_periods) : null;
    const recurrence = b.calculation_method_id === 'FM-007' || b.benefit_type === 'BT-06' ? 'one_time' : b.recurrence_type;
    const ramp = b.ramp_profile || {};
    const calcAnnuals =
      b.calculation_inputs && typeof b.calculation_inputs === 'object' && (b.calculation_inputs as any).annual_amounts
        ? (b.calculation_inputs as any).annual_amounts
        : {};
    const annualAmounts: Record<string, any> = {
      ...(b.annual_amounts || {}),
      ...calcAnnuals
    };

    for (let t = 0; t <= periodCount; t++) {
      if (t === 0 && startP > 0 && annualAmounts[0] == null && annualAmounts['0'] == null && annualAmounts.year_0 == null) continue;
      const explicitAmt =
        annualAmounts[t] ?? annualAmounts[String(t)] ?? annualAmounts[`year_${t}`] ?? annualAmounts[`month_${t}`];
      if (explicitAmt != null && !isNaN(Number(explicitAmt))) {
        periodBenefits[t] += Number(explicitAmt);
        continue;
      }
      const rampVal = ramp[String(t)] ?? ramp[`year_${t}`];
      if (rampVal != null && !isNaN(Number(rampVal))) {
        const numRamp = Number(rampVal);
        periodBenefits[t] += numRamp > 1.0 ? numRamp : fullVal * numRamp;
        continue;
      }
      if (t >= startP) {
        if (recurrence === 'one_time' && t === startP) {
          periodBenefits[t] += fullVal;
        } else if (recurrence !== 'one_time') {
          if (duration == null || t < startP + duration) {
            periodBenefits[t] += fullVal;
          }
        }
      }
    }
  }

  for (const c of activeCosts) {
    const amount = Number(c.amount || 0);
    const startP = Math.max(0, Number(c.start_period ?? (c.cost_category === 'initial_investment' ? 0 : 1)));
    const duration = c.duration_periods != null ? Number(c.duration_periods) : null;
    const annualAmounts: Record<string, any> = c.annual_amounts || {};

    for (let t = 0; t <= periodCount; t++) {
      const explicitAmt = annualAmounts[t] ?? annualAmounts[String(t)] ?? annualAmounts[`year_${t}`];
      if (explicitAmt != null && !isNaN(Number(explicitAmt))) {
        periodCosts[t] += Number(explicitAmt);
        continue;
      }
      if (c.cost_category === 'initial_investment') {
        if (t === startP) periodCosts[t] += amount;
      } else if (t >= startP) {
        if (c.recurrence_type === 'one_time' && t === startP) {
          periodCosts[t] += amount;
        } else if (c.recurrence_type !== 'one_time') {
          if (duration == null || t < startP + duration) {
            periodCosts[t] += amount;
          }
        }
      }
    }
  }

  const totalInitial = periodCosts[0] || 0;
  let totalRecurring = 0;
  let totalGross = 0;
  for (let t = 0; t <= periodCount; t++) {
    totalGross += periodBenefits[t];
    if (t >= 1) totalRecurring += periodCosts[t];
  }
  const totalTCO = totalInitial + totalRecurring;
  const totalNet = totalGross - totalTCO;
  const roiPercentage = totalTCO > 0 ? Number(((totalNet / totalTCO) * 100).toFixed(2)) : 0;

  let cum = 0;
  let cumDisc = 0;
  let npv = 0;
  let pvBenefits = 0;
  let pvCosts = 0;
  const cashFlow: VECashFlowPeriodResult[] = [];
  for (let t = 0; t <= periodCount; t++) {
    const gross = periodBenefits[t];
    const cost = periodCosts[t];
    const net = gross - cost;
    cum += net;
    const exp = cashFlowTiming === 'start_of_period' && t > 0 ? t - 1 : t;
    const df = Math.pow(1 + periodicDiscountRate, -exp);
    const dcf = net * df;
    const db = gross * df;
    const dc = cost * df;
    npv += dcf;
    pvBenefits += db;
    pvCosts += dc;
    cumDisc += dcf;
    cashFlow.push({
      period: t,
      year_label: periodUnit === 'month' ? `Month ${t}` : `Year ${t}`,
      gross_benefit: Number(gross.toFixed(2)),
      cost: Number(cost.toFixed(2)),
      net_cash_flow: Number(net.toFixed(2)),
      cumulative_cash_flow: Number(cum.toFixed(2)),
      cumulative_discounted_cash_flow: Number(cumDisc.toFixed(2)),
      discount_factor: Number(df.toFixed(6)),
      discounted_cash_flow: Number(dcf.toFixed(2)),
      discounted_benefit: Number(db.toFixed(2)),
      discounted_cost: Number(dc.toFixed(2))
    });
  }

  const monthsPerPeriod = periodUnit === 'month' ? 1 : 12;
  let paybackMonths: number | null = null;
  for (let t = 1; t <= periodCount; t++) {
    if (cashFlow[t].cumulative_cash_flow >= 0) {
      const prevCum = cashFlow[t - 1].cumulative_cash_flow;
      const netT = cashFlow[t].net_cash_flow;
      const frac = netT > 0 ? Math.abs(prevCum) / netT : 0;
      paybackMonths = Number(((t - 1) * monthsPerPeriod + frac * monthsPerPeriod).toFixed(1));
      break;
    }
  }

  let discountedPaybackMonths: number | null = null;
  for (let t = 1; t <= periodCount; t++) {
    if ((cashFlow[t].cumulative_discounted_cash_flow ?? -1) >= 0) {
      const prevCumDisc = cashFlow[t - 1].cumulative_discounted_cash_flow ?? 0;
      const dcfT = cashFlow[t].discounted_cash_flow;
      const frac = dcfT > 0 ? Math.abs(prevCumDisc) / dcfT : 0;
      discountedPaybackMonths = Number(((t - 1) * monthsPerPeriod + frac * monthsPerPeriod).toFixed(1));
      break;
    }
  }

  return {
    cashFlow,
    metrics: {
      total_initial_investment: Number(totalInitial.toFixed(2)),
      total_recurring_costs: Number(totalRecurring.toFixed(2)),
      total_tco: Number(totalTCO.toFixed(2)),
      total_gross_benefits: Number(totalGross.toFixed(2)),
      total_net_benefit: Number(totalNet.toFixed(2)),
      present_value_benefits: Number(pvBenefits.toFixed(2)),
      present_value_costs: Number(pvCosts.toFixed(2)),
      roi_percentage: roiPercentage,
      npv: Math.round(npv),
      irr_percentage: null,
      payback_period_months: paybackMonths,
      discounted_payback_months: discountedPaybackMonths,
      annual_discount_rate: discountRate,
      periodic_discount_rate: Number(periodicDiscountRate.toFixed(6)),
      analysis_period_count: periodCount,
      analysis_period_unit: periodUnit,
      benefit_to_cost_ratio: pvCosts > 0 ? Number((pvBenefits / pvCosts).toFixed(2)) : totalTCO > 0 ? Number((totalGross / totalTCO).toFixed(2)) : 0,
      is_viable: npv > 0 && totalNet > 0
    }
  };
}

export const VE_EVIDENCE_MAX_BYTES = 2 * 1024 * 1024;
export const VE_EVIDENCE_ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

export const VE_EVIDENCE_TYPE_OPTIONS: ReadonlyArray<{ value: VEEvidenceType; label: string; description: string }> = [
  { value: 'verified_evidence', label: 'Verified Evidence', description: 'Independently corroborated source artifact or system export.' },
  { value: 'customer_reported', label: 'Customer Reported', description: 'Statement or telemetry shared directly by customer stakeholders.' },
  { value: 'user_confirmed', label: 'User Confirmed', description: 'Verified internally by an account or VE team member.' },
  { value: 'documented_solution_capability', label: 'Documented Capability', description: 'Product spec, technical architecture, or release doc proof.' },
  { value: 'user_assumption', label: 'User Assumption', description: 'Explicit planning assumption awaiting empirical proof.' },
  { value: 'external_benchmark', label: 'External Benchmark', description: 'Third-party analyst, clinical, or industry reference benchmark.' },
  { value: 'ai_hypothesis', label: 'AI Hypothesis', description: 'Proposed by AI reasoning; requires customer or user verification.' },
  { value: 'unknown_unvalidated', label: 'Unknown / Unvalidated', description: 'Preliminary note lacking provenance classification.' }
];

export const VE_EVIDENCE_VALIDATION_OPTIONS: ReadonlyArray<{ value: VEEvidenceValidationStatus; label: string }> = [
  { value: 'unreviewed', label: 'Unreviewed' },
  { value: 'requires_verification', label: 'Requires Verification' },
  { value: 'validated', label: 'Validated' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'superseded', label: 'Superseded' }
];

export const VE_CAPABILITY_STATUS_OPTIONS: ReadonlyArray<{ value: VECapabilityValidationStatus; label: string }> = [
  { value: 'user_provided', label: 'User Provided' },
  { value: 'documented', label: 'Documented (Artifact Linked)' },
  { value: 'customer_confirmed', label: 'Customer Confirmed' },
  { value: 'requires_verification', label: 'Requires Verification' },
  { value: 'not_supported', label: 'Not Supported' },
  { value: 'excluded', label: 'Excluded from Scope' }
];

export const VE_PROBLEM_VALIDATION_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'identified', label: 'Identified' },
  { value: 'customer_reported', label: 'Customer Reported' },
  { value: 'evidence_available', label: 'Evidence Available' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'ai_proposed', label: 'AI Proposed (Pending)' },
  { value: 'rejected', label: 'Rejected' }
];

export const VE_CAUSE_CATEGORY_OPTIONS: ReadonlyArray<{ value: VECauseCategory; label: string }> = [
  { value: 'process', label: 'Process Bottleneck / Design' },
  { value: 'system_technology', label: 'System & Technology' },
  { value: 'data_visibility', label: 'Data & Operational Visibility' },
  { value: 'people_skills', label: 'People, Capacity & Skills' },
  { value: 'governance_policy', label: 'Governance & Policy' },
  { value: 'external_partner', label: 'External / Partner Dependency' }
];

export const VE_ROOT_CAUSE_STATUS_OPTIONS: ReadonlyArray<{ value: VERootCauseValidationStatus; label: string }> = [
  { value: 'ai_proposed', label: 'AI Proposed (Pending)' },
  { value: 'under_investigation', label: 'Under Investigation' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'superseded', label: 'Superseded' }
];

export const VE_BUSINESS_IMPACT_TYPE_OPTIONS: ReadonlyArray<{ value: VEBusinessImpactType; label: string }> = [
  { value: 'operational', label: 'Operational' },
  { value: 'financial', label: 'Financial' },
  { value: 'customer', label: 'Customer Experience' },
  { value: 'risk', label: 'Risk & Compliance' },
  { value: 'strategic', label: 'Strategic' },
  { value: 'environmental', label: 'Environmental / ESG' }
];

export const VE_IMPACT_VALIDATION_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'ai_proposed', label: 'AI Proposed (Pending)' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'rejected', label: 'Rejected' }
];

export const VE_DIMENSION_RELEVANCE_OPTIONS: ReadonlyArray<{ value: VEDimensionRelevanceLevel; label: string }> = [
  { value: 'high', label: 'High Relevance' },
  { value: 'medium', label: 'Medium Relevance' },
  { value: 'low', label: 'Low Relevance' },
  { value: 'excluded', label: 'Excluded' }
];

export const VE_DIMENSION_STATUS_OPTIONS: ReadonlyArray<{ value: VEDimensionAssessmentStatus; label: string }> = [
  { value: 'not_assessed', label: 'Not Assessed' },
  { value: 'recommended', label: 'AI Recommended' },
  { value: 'selected', label: 'Selected for Scope' },
  { value: 'under_investigation', label: 'Under Investigation' },
  { value: 'evidence_available', label: 'Evidence Available' },
  { value: 'analyzed', label: 'Analyzed' },
  { value: 'validated', label: 'Validated' },
  { value: 'excluded', label: 'Excluded' }
];

export const VE_SOLUTION_MAPPING_STATUS_OPTIONS: ReadonlyArray<{ value: VESolutionMappingStatus; label: string }> = [
  { value: 'proposed', label: 'Proposed (Unconfirmed)' },
  { value: 'directly_addressed', label: 'Directly Addressed (Confirmed)' },
  { value: 'partially_addressed', label: 'Partially Addressed (Confirmed)' },
  { value: 'indirectly_influenced', label: 'Indirectly Influenced (Confirmed)' },
  { value: 'requires_validation', label: 'Requires Validation' },
  { value: 'not_addressed', label: 'Not Addressed' },
  { value: 'rejected', label: 'Rejected' }
];

export const VE_HYPOTHESIS_VALIDATION_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'ai_proposed', label: 'AI Proposed (Pending)' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'rejected', label: 'Rejected' }
];

export function sanitizeEvidenceFileName(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() || 'evidence-file';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^\.+/, '').slice(0, 120);
  return cleaned || 'evidence-file';
}

export function formatEvidenceTypeLabel(type: string): string {
  const hit = VE_EVIDENCE_TYPE_OPTIONS.find((opt) => opt.value === type);
  return hit ? hit.label : type.replace(/_/g, ' ');
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export class VEClientError extends Error {
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'VEClientError';
    this.code = code;
    this.details = details;
  }
}

export interface VEEdgeEnvelope<T> {
  success: boolean;
  data?: T;
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, unknown>;
  } | string;
}

export async function extractVEEdgeError(error: unknown, data: unknown): Promise<VEClientError> {
  const tryEnvelope = (payload: unknown): VEClientError | null => {
    if (!payload || typeof payload !== 'object') return null;
    const rawErr = (payload as VEEdgeEnvelope<unknown>).error;
    if (rawErr && typeof rawErr === 'object') {
      const msg = typeof rawErr.message === 'string' && rawErr.message.trim()
        ? rawErr.message.trim()
        : null;
      const code = typeof rawErr.code === 'string' && rawErr.code.trim()
        ? rawErr.code.trim()
        : 'VE_REQUEST_FAILED';
      if (msg) {
        return new VEClientError(code, msg, rawErr.details);
      }
    }
    if (typeof rawErr === 'string' && rawErr.trim()) {
      return new VEClientError('VE_REQUEST_FAILED', rawErr.trim());
    }
    return null;
  };

  const fromData = tryEnvelope(data);
  if (fromData) return fromData;

  const errObj = error as { message?: string; context?: Response } | null;
  if (errObj?.context && typeof errObj.context.json === 'function') {
    try {
      const parsed = await errObj.context.clone().json();
      const fromContext = tryEnvelope(parsed);
      if (fromContext) return fromContext;
    } catch {
      // Ignore non-JSON error responses
    }
  }

  return new VEClientError(
    'VE_REQUEST_FAILED',
    errObj?.message || 'Value Engineering service request failed.'
  );
}

async function invokeValueEngineering<T>(
  action: string,
  payload: Record<string, unknown> = {},
  options?: {
    expectedUserId?: string | null;
    organizationId?: string | null;
  }
): Promise<T> {
  const resolvedUserId = await resolveAuthenticatedRevOSUserId(options?.expectedUserId);
  if (!resolvedUserId) {
    throw new VEClientError(
      'VE_AUTHENTICATION_REQUIRED',
      'Authentication required: sign in to access Value Engineering.'
    );
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (!accessToken) {
    throw new VEClientError(
      'VE_AUTHENTICATION_REQUIRED',
      'Active authenticated session token is required.'
    );
  }

  const orgId = options?.organizationId ?? getActiveRevOSOrganizationId();
  const bodyPayload: Record<string, unknown> = {
    action,
    ...payload,
    ...(orgId && !('organization_id' in payload) ? { organization_id: orgId } : {})
  };

  const { data, error } = await supabase.functions.invoke('value-engineering', {
    body: bodyPayload,
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (
    error ||
    !data ||
    typeof data !== 'object' ||
    (data as VEEdgeEnvelope<T>).success === false ||
    'error' in data
  ) {
    throw await extractVEEdgeError(error, data);
  }

  const envelope = data as VEEdgeEnvelope<T>;
  if (envelope.data === undefined) {
    throw new VEClientError('VE_INTERNAL_ERROR', 'Malformed Value Engineering response payload.');
  }
  return envelope.data;
}

export function buildCreateProjectPayload(input: CreateVEProjectInput): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    project_name: input.project_name.trim(),
    customer_organization_name: input.customer_organization_name.trim(),
    customer_organization_reference: input.customer_organization_reference?.trim() || null,
    project_description: (input.project_description || '').trim(),
    project_objective: (input.project_objective || '').trim(),
    customer_background: (input.customer_background || '').trim(),
    customer_business_segment_id: input.customer_business_segment_id || 'not_yet_determined',
    secondary_segment_ids: input.secondary_segment_ids || [],
    solution_engagement_motion_id: input.solution_engagement_motion_id || 'not_yet_determined',
    customer_growth_motion_id: input.customer_growth_motion_id || 'not_yet_determined',
    primary_solution_category_id: input.primary_solution_category_id || 'not_yet_determined',
    secondary_solution_category_ids: input.secondary_solution_category_ids || [],
    ...(input.classification_source ? { classification_source: input.classification_source } : {})
  };

  if (input.analysis_horizon_years !== undefined && input.analysis_horizon_years !== null) {
    const parsed = Number(input.analysis_horizon_years);
    if (Number.isFinite(parsed)) {
      payload.analysis_horizon_years = Math.max(1, Math.min(20, Math.round(parsed)));
    }
  }

  if (input.primary_opportunity_id && input.primary_opportunity_source) {
    payload.primary_opportunity_id = input.primary_opportunity_id;
    payload.primary_opportunity_source = input.primary_opportunity_source;
  }

  if (input.initial_solution_profile && input.initial_solution_profile.solution_name?.trim()) {
    payload.initial_solution_profile = {
      solution_name: input.initial_solution_profile.solution_name.trim(),
      vendor_name: (input.initial_solution_profile.vendor_name || '').trim(),
      solution_description: (input.initial_solution_profile.solution_description || '').trim(),
      solution_form: (input.initial_solution_profile.solution_form || '').trim(),
      deployment_model: (input.initial_solution_profile.deployment_model || '').trim()
    };
  }

  return payload;
}

export function formatVEPhaseLabel(phaseId: string): string {
  switch (phaseId) {
    case 'PHASE_1':
      return 'Phase 1 · Context & Solution';
    case 'PHASE_2':
      return 'Phase 2 · Discovery & Value';
    case 'PHASE_3':
      return 'Phase 3 · Financial Modeling';
    case 'PHASE_4':
      return 'Phase 4 · Business Case';
    default:
      return phaseId;
  }
}

export function formatVEDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

export function formatVEDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export interface VEValueDriverOverlapWarning {
  driverA: string;
  driverB: string;
  driverAName: string;
  driverBName: string;
  reason: string;
}

export function detectValueDriverOverlaps(
  selectedDrivers: VEValueDriverRecord[],
  canonicalDrivers: VECanonicalValueDriver[]
): VEValueDriverOverlapWarning[] {
  const activeDrivers = selectedDrivers.filter((d) => d.validation_status !== 'rejected');
  const activeCodes = new Set(activeDrivers.map((d) => d.value_driver_code));
  const canonicalByCode = new Map(canonicalDrivers.map((c) => [c.value_driver_id, c]));
  const warnings: VEValueDriverOverlapWarning[] = [];
  const seenPairs = new Set<string>();

  for (const drv of activeDrivers) {
    const canon = canonicalByCode.get(drv.value_driver_code);
    if (!canon) continue;
    for (const overlapCode of canon.typical_overlap_drivers || []) {
      if (!activeCodes.has(overlapCode) || overlapCode === drv.value_driver_code) continue;
      const pairKey = [drv.value_driver_code, overlapCode].sort().join('::');
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);
      const otherCanon = canonicalByCode.get(overlapCode);
      warnings.push({
        driverA: drv.value_driver_code,
        driverB: overlapCode,
        driverAName: canon.value_driver_name,
        driverBName: otherCanon?.value_driver_name || overlapCode,
        reason: `${canon.value_driver_name} (${drv.value_driver_code}) shares overlapping economic impact scope with ${otherCanon?.value_driver_name || overlapCode} (${overlapCode}). Separate benefit streams carefully to prevent double-counting.`
      });
    }
  }

  return warnings;
}

export function validateCausalChainCompleteness(detail: VEProjectDetailPayload): {
  issues: Array<{
    severity: 'warning' | 'info';
    stepTarget: 'step_5' | 'step_6' | 'step_7' | 'step_8';
    message: string;
  }>;
  readyForQuantification: boolean;
} {
  const issues: Array<{
    severity: 'warning' | 'info';
    stepTarget: 'step_5' | 'step_6' | 'step_7' | 'step_8';
    message: string;
  }> = [];

  const problems = (detail.business_problems || []).filter((p) => p.validation_status !== 'rejected');
  const rootCauses = (detail.root_causes || []).filter((r) => r.validation_status !== 'rejected');
  const impacts = (detail.business_impacts || []).filter((i) => i.validation_status !== 'rejected');
  const dims = (detail.dimension_assessments || []).filter((d) => d.relevance_level !== 'excluded');
  const drivers = (detail.value_drivers || []).filter((v) => v.validation_status !== 'rejected');
  const mappings = (detail.solution_mappings || []).filter((m) => m.mapping_status !== 'rejected');
  const hypotheses = (detail.value_hypotheses || []).filter((h) => h.validation_status !== 'rejected');

  if (problems.length === 0) {
    issues.push({
      severity: 'warning',
      stepTarget: 'step_5',
      message: 'No active Business Problems defined yet.'
    });
  } else {
    const problemIdsWithCauses = new Set(rootCauses.map((r) => r.business_problem_id));
    const missingCauses = problems.filter((p) => !problemIdsWithCauses.has(p.id));
    if (missingCauses.length > 0) {
      issues.push({
        severity: 'warning',
        stepTarget: 'step_5',
        message: `${missingCauses.length} business problem(s) do not yet have a linked Root Cause.`
      });
    }
  }

  if (dims.length === 0 || impacts.length === 0) {
    issues.push({
      severity: 'warning',
      stepTarget: 'step_6',
      message: 'Complete VE Dimensions relevance scoping and Business Impact records before finalizing Value Drivers.'
    });
  }

  if (drivers.length === 0 || mappings.length === 0) {
    issues.push({
      severity: 'warning',
      stepTarget: 'step_7',
      message: 'Select canonical Value Drivers and map Solution Capabilities to Root Causes in the Value Driver Tree.'
    });
  } else {
    const mappedDriverIds = new Set(mappings.map((m) => m.value_driver_id).filter(Boolean));
    const unmappedDrivers = drivers.filter((d) => !mappedDriverIds.has(d.id));
    if (unmappedDrivers.length > 0) {
      issues.push({
        severity: 'info',
        stepTarget: 'step_7',
        message: `${unmappedDrivers.length} selected Value Driver(s) lack a Solution Capability mapping.`
      });
    }
  }

  const confirmedHypotheses = hypotheses.filter(
    (h) => h.validation_status === 'confirmed' || h.review_status === 'accepted' || h.review_status === 'edited'
  );
  if (confirmedHypotheses.length === 0) {
    issues.push({
      severity: 'warning',
      stepTarget: 'step_8',
      message: 'At least one confirmed testable Value Hypothesis is required prior to financial quantification.'
    });
  }

  return {
    issues,
    readyForQuantification:
      problems.length > 0 &&
      rootCauses.length > 0 &&
      drivers.length > 0 &&
      mappings.length > 0 &&
      confirmedHypotheses.length > 0
  };
}

export function computeRecommendedNextAction(detail: VEProjectDetailPayload): {
  title: string;
  description: string;
  targetSection:
    | 'step_1'
    | 'step_2'
    | 'step_3'
    | 'step_5'
    | 'step_6'
    | 'step_7'
    | 'step_8'
    | 'step_9'
    | 'step_10'
    | 'step_11'
    | 'step_12'
    | 'step_13'
    | 'step_14'
    | 'workshops'
    | 'evidence';
  ctaLabel: string;
} {
  const { project, open_impact_flags, latest_ai_context_runs, solution_profile, solution_capabilities, workshops } = detail;

  if (open_impact_flags.length > 0) {
    return {
      title: `${open_impact_flags.length} Context Impact Review${open_impact_flags.length > 1 ? 's' : ''} Pending`,
      description: 'Upstream classification or project context recently changed. Review the context snapshot and verify readiness before proceeding.',
      targetSection: 'step_1',
      ctaLabel: 'Review Context & Flags'
    };
  }

  if (project.classification_status !== 'confirmed') {
    return {
      title: 'Complete 3D Project Classification',
      description: 'Confirm Customer Business Segment, Solution Engagement Motion, Customer Growth Motion, and Solution Category to unlock discovery contextual intelligence.',
      targetSection: 'step_1',
      ctaLabel: 'Configure Classifications'
    };
  }

  if (!project.project_objective?.trim()) {
    return {
      title: 'Document Primary VE Engagement Objective',
      description: 'Define the customer business objective and executive decision goal guiding this Value Engineering engagement.',
      targetSection: 'step_1',
      ctaLabel: 'Add Project Objective'
    };
  }

  if (!latest_ai_context_runs || latest_ai_context_runs.length === 0) {
    return {
      title: 'Run VE-AI-01 Customer Context Analysis',
      description: 'Synthesize initial customer, commercial, and solution context to surface discovery priorities and classification consistency checks.',
      targetSection: 'step_1',
      ctaLabel: 'Open Context Analyzer'
    };
  }

  if (!solution_profile || solution_profile.profile_status !== 'confirmed' || solution_capabilities.length === 0) {
    return {
      title: 'Define Actual Solution Profile & Capabilities',
      description: 'Specify the actual proposed solution, deployment model, and documented capabilities independently from the high-level Solution Category.',
      targetSection: 'step_2',
      ctaLabel: 'Open Step 2 Solution Profile'
    };
  }

  const ws1 = workshops.find((w) => w.workshop_type === 'WS-01');
  if (!ws1 || ws1.status !== 'completed') {
    return {
      title: 'Conduct Business Context Discovery (WS-01)',
      description: 'Capture customer workflows, priorities, and KPI governance with verifiable evidence before formalizing business problems.',
      targetSection: 'step_3',
      ctaLabel: 'Open WS-01 Workshop'
    };
  }

  const activeProblems = (detail.business_problems || []).filter((p) => p.validation_status !== 'rejected');
  const activeRootCauses = (detail.root_causes || []).filter((r) => r.validation_status !== 'rejected');
  if (activeProblems.length === 0 || activeRootCauses.length === 0) {
    return {
      title: 'Diagnose Business Problems & Root Causes (Step 5)',
      description: 'Formalize verified customer Business Problems and investigate structural Root Causes before scoring VE Dimensions.',
      targetSection: 'step_5',
      ctaLabel: 'Open Step 5 Root Causes'
    };
  }

  const activeImpacts = (detail.business_impacts || []).filter((i) => i.validation_status !== 'rejected');
  const scopedDimensions = (detail.dimension_assessments || []).filter((d) => d.relevance_level !== 'excluded');
  if (activeImpacts.length === 0 || scopedDimensions.length === 0) {
    return {
      title: 'Assess Business Impacts & VE Dimensions (Step 6)',
      description: 'Score VE Dimensions VE-D01 through VE-D08 and document operational, financial, and risk impacts linked to root causes.',
      targetSection: 'step_6',
      ctaLabel: 'Open Step 6 Impacts & Dimensions'
    };
  }

  const activeDrivers = (detail.value_drivers || []).filter((d) => d.validation_status !== 'rejected');
  const activeMappings = (detail.solution_mappings || []).filter((m) => m.mapping_status !== 'rejected');
  if (activeDrivers.length === 0 || activeMappings.length === 0) {
    return {
      title: 'Build Value Driver Tree & Solution Mappings (Step 7)',
      description: 'Select canonical Value Drivers across 6 families, map Solution Capabilities to Root Causes, and resolve overlap risks.',
      targetSection: 'step_7',
      ctaLabel: 'Open Step 7 Driver Tree'
    };
  }

  const confirmedHypotheses = (detail.value_hypotheses || []).filter(
    (h) => h.validation_status === 'confirmed' || h.review_status === 'accepted' || h.review_status === 'edited'
  );
  if (confirmedHypotheses.length === 0) {
    return {
      title: 'Formulate & Confirm Value Hypotheses (Step 8)',
      description: 'Author testable Value Hypotheses connecting solution mechanisms to expected KPI improvements and explicit assumptions.',
      targetSection: 'step_8',
      ctaLabel: 'Open Step 8 Value Hypotheses'
    };
  }

  const kpis = detail.baselines_kpis || [];
  if (kpis.length === 0) {
    return {
      title: 'Establish KPIs & Baseline Metrics (Step 9)',
      description: 'Define Activity, Operational, and Outcome KPIs with current customer baselines, target benchmarks, and transparent assumptions.',
      targetSection: 'step_9',
      ctaLabel: 'Open Step 9 KPIs & Baselines'
    };
  }

  const benefitStreams = (detail.benefit_streams || []).filter((b) => b.is_active);
  if (!detail.financial_model || benefitStreams.length === 0) {
    return {
      title: 'Model Economic Benefit Streams (Step 10)',
      description: 'Quantify recurring and milestone benefit streams across BT-01 through BT-11 with explicit realization ramps.',
      targetSection: 'step_10',
      ctaLabel: 'Open Step 10 Benefit Streams'
    };
  }

  const costStreams = (detail.cost_streams || []).filter((c) => c.is_active);
  if (costStreams.length === 0) {
    return {
      title: 'Configure Investment & TCO Schedule (Step 11)',
      description: 'Record Year 0 initial implementation costs, recurring subscription/services TCO, and the project discount rate.',
      targetSection: 'step_11',
      ctaLabel: 'Open Step 11 Investment & TCO'
    };
  }

  if (!detail.latest_calculation_run) {
    return {
      title: 'Execute Financial Evaluation Run (Step 12)',
      description: 'Run the deterministic calculation engine to generate authoritative ROI %, NPV, IRR %, Payback Period, and scenario sensitivity.',
      targetSection: 'step_12',
      ctaLabel: 'Open Step 12 Financial Outcomes'
    };
  }

  const cases = detail.business_cases || [];
  if (cases.length === 0) {
    return {
      title: 'Synthesize Customer Business Case (Step 13)',
      description: 'Compile the 13-section Executive Business Case grounded in the authoritative financial calculation run.',
      targetSection: 'step_13',
      ctaLabel: 'Open Step 13 Business Case'
    };
  }

  const plans = detail.realization_plans || [];
  if (plans.length === 0) {
    return {
      title: 'Define Value Realization Plan & Exports (Step 14)',
      description: 'Establish post-deployment milestones across the 5 realization phases and track target vs actual KPI telemetry.',
      targetSection: 'step_14',
      ctaLabel: 'Open Step 14 Value Realization'
    };
  }

  return {
    title: 'End-to-End Value Engineering Complete · Track Realization',
    description: 'All 14 workflow steps are active with an authoritative financial run, Executive Business Case, and Value Realization Plan.',
    targetSection: 'step_14',
    ctaLabel: 'Manage Value Realization'
  };
}

export const valueEngineeringService = {
  async getQuotaStatus(options?: {
    expectedUserId?: string | null;
    organizationId?: string | null;
  }): Promise<VEQuotaStatus> {
    return invokeValueEngineering<VEQuotaStatus>('get_quota_status', {}, options);
  },

  async listPortfolioProjects(options?: {
    includeArchived?: boolean;
    includeTrashed?: boolean;
    expectedUserId?: string | null;
    organizationId?: string | null;
  }): Promise<{ projects: VEProjectRecord[]; trash_count: number }> {
    const res = await invokeValueEngineering<{
      projects: VEProjectRecord[];
      trash_count?: number;
    }>(
      'list_projects',
      {
        include_archived: Boolean(options?.includeArchived),
        include_trashed: Boolean(options?.includeTrashed)
      },
      options
    );
    const projects = res.projects || [];
    const fallbackTrashCount = projects.filter((p) => Boolean(p.deleted_at)).length;
    return {
      projects,
      trash_count: typeof res.trash_count === 'number' ? res.trash_count : fallbackTrashCount
    };
  },

  async listProjects(options?: {
    includeArchived?: boolean;
    includeTrashed?: boolean;
    expectedUserId?: string | null;
    organizationId?: string | null;
  }): Promise<VEProjectRecord[]> {
    const res = await this.listPortfolioProjects(options);
    return res.projects;
  },

  async getProject(
    projectId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEProjectDetailPayload> {
    return invokeValueEngineering<VEProjectDetailPayload>(
      'get_project',
      { ve_project_id: projectId },
      options
    );
  },

  async listLinkableOpportunities(options?: {
    expectedUserId?: string | null;
    organizationId?: string | null;
  }): Promise<VELinkableOpportunity[]> {
    const res = await invokeValueEngineering<{ opportunities: VELinkableOpportunity[] }>(
      'list_linkable_opportunities',
      {},
      options
    );
    return res.opportunities || [];
  },

  async createProject(
    input: CreateVEProjectInput,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEProjectDetailPayload> {
    const payload = buildCreateProjectPayload(input);
    const res = await invokeValueEngineering<{
      project: VEProjectRecord;
      latest_snapshot: VEContextSnapshotRecord | null;
      solution_profile: VEProjectDetailPayload['solution_profile'];
      workflow_steps: VEProjectDetailPayload['workflow_steps'];
      workshops: VEProjectDetailPayload['workshops'];
      resolved_classification: VEProjectDetailPayload['resolved_classification'];
    }>('create_project', payload, options);

    return {
      project: res.project,
      latest_snapshot: res.latest_snapshot,
      snapshots: res.latest_snapshot ? [res.latest_snapshot] : [],
      solution_profile: res.solution_profile || null,
      solution_capabilities: [],
      workflow_steps: res.workflow_steps || [],
      workshops: res.workshops || [],
      open_impact_flags: [],
      latest_ai_context_runs: [],
      latest_ai_solution_runs: [],
      business_problems: [],
      root_causes: [],
      business_impacts: [],
      dimension_assessments: [],
      value_drivers: [],
      solution_mappings: [],
      value_driver_relationships: [],
      value_hypotheses: [],
      evidence_links: [],
      latest_ai_analytical_runs: [],
      resolved_classification: res.resolved_classification,
      counts: {
        evidence: 0,
        business_cases: 0
      }
    };
  },

  async updateProject(
    input: UpdateVEProjectInput,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    project: VEProjectRecord;
    changed_fields: string[];
    new_snapshot: VEContextSnapshotRecord | null;
  }> {
    return invokeValueEngineering('update_project', input as unknown as Record<string, unknown>, options);
  },

  async archiveProject(
    projectId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEProjectRecord> {
    const res = await invokeValueEngineering<{ project: VEProjectRecord }>(
      'archive_project',
      { ve_project_id: projectId },
      options
    );
    return res.project;
  },

  async unarchiveProject(
    projectId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEProjectRecord> {
    const res = await invokeValueEngineering<{ project: VEProjectRecord }>(
      'unarchive_project',
      { ve_project_id: projectId },
      options
    );
    return res.project;
  },

  async trashProject(
    projectId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEProjectRecord> {
    const res = await invokeValueEngineering<{ project: VEProjectRecord }>(
      'trash_project',
      { ve_project_id: projectId },
      options
    );
    return res.project;
  },

  async restoreProject(
    projectId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEProjectRecord> {
    const res = await invokeValueEngineering<{ project: VEProjectRecord }>(
      'restore_project',
      { ve_project_id: projectId },
      options
    );
    return res.project;
  },

  async deleteProject(
    projectId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; ve_project_id: string }> {
    return invokeValueEngineering<{ deleted: boolean; ve_project_id: string }>(
      'delete_project',
      { ve_project_id: projectId },
      options
    );
  },

  async linkOpportunity(
    params: {
      ve_project_id: string;
      primary_opportunity_id: string;
      primary_opportunity_source: 'opportunities' | 'pipeline_opportunities';
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    project: VEProjectRecord;
    latest_snapshot: VEContextSnapshotRecord | null;
  }> {
    return invokeValueEngineering('link_opportunity', params, options);
  },

  async getContextSnapshots(
    projectId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEContextSnapshotRecord[]> {
    const res = await invokeValueEngineering<{ snapshots: VEContextSnapshotRecord[] }>(
      'get_context_snapshots',
      { ve_project_id: projectId },
      options
    );
    return res.snapshots || [];
  },

  async rebuildContextSnapshot(
    projectId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEContextSnapshotRecord> {
    const res = await invokeValueEngineering<{ snapshot: VEContextSnapshotRecord }>(
      'rebuild_context_snapshot',
      { ve_project_id: projectId },
      options
    );
    return res.snapshot;
  },

  async runAiContextAnalysis(
    projectId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    reasoning_run: VEAIReasoningRunRecord<VEAIContextAnalysisResult>;
    analysis: VEAIContextAnalysisResult;
    user_confirmation_required: true;
  }> {
    return invokeValueEngineering('run_ai_context_analysis', { ve_project_id: projectId }, options);
  },

  // ---------------- PHASE 4: STEP 2 SOLUTION PROFILE & CAPABILITIES ----------------

  async upsertSolutionProfile(
    input: {
      ve_project_id: string;
      solution_name: string;
      vendor_name?: string;
      solution_description?: string;
      solution_category_id?: string;
      solution_form?: string;
      deployment_model?: string;
      expected_operational_improvements?: string[];
      expected_business_benefits?: string[];
      expected_business_value?: Record<string, unknown>;
      profile_status?: 'draft' | 'in_review' | 'confirmed' | 'requires_review';
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VESolutionProfileRecord> {
    const res = await invokeValueEngineering<{ solution_profile: VESolutionProfileRecord }>(
      'upsert_solution_profile',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.solution_profile;
  },

  async upsertSolutionCapability(
    input: {
      ve_project_id: string;
      capability_id?: string;
      capability_name: string;
      capability_description?: string;
      functional_mechanism?: string;
      affected_business_process?: string;
      expected_operational_improvement?: string;
      validation_status?: VECapabilityValidationStatus;
      source_type?: string;
      evidence_record_id?: string | null;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VESolutionCapabilityRecord> {
    const res = await invokeValueEngineering<{ capability: VESolutionCapabilityRecord }>(
      'upsert_solution_capability',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.capability;
  },

  async deleteSolutionCapability(
    projectId: string,
    capabilityId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; capability_id: string }> {
    return invokeValueEngineering(
      'delete_solution_capability',
      { ve_project_id: projectId, capability_id: capabilityId },
      options
    );
  },

  async runAiSolutionAnalysis(
    projectId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    reasoning_run: VEAIReasoningRunRecord<VEAISolutionAnalysisResult>;
    analysis: VEAISolutionAnalysisResult;
    user_confirmation_required: true;
  }> {
    return invokeValueEngineering('run_ai_solution_analysis', { ve_project_id: projectId }, options);
  },

  // ---------------- PHASE 4: EVIDENCE REPOSITORY & PRIVATE STORAGE ----------------

  async listEvidence(
    projectId: string,
    options?: { includeSignedUrls?: boolean; expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ evidence: VEEvidenceRecord[]; links: VEEvidenceLinkRecord[] }> {
    return invokeValueEngineering(
      'list_evidence',
      { ve_project_id: projectId, include_signed_urls: Boolean(options?.includeSignedUrls) },
      options
    );
  },

  async createEvidenceUploadUrl(
    params: {
      ve_project_id: string;
      evidence_id?: string;
      file_name: string;
      mime_type: string;
      file_size_bytes: number;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    evidence_id: string;
    bucket: string;
    storage_path: string;
    file_name: string;
    mime_type: string;
    file_size_bytes: number;
    signed_url: string;
    token: string | null;
  }> {
    return invokeValueEngineering('create_evidence_upload_url', params, options);
  },

  async uploadFileToPrivateEvidenceBucket(
    projectId: string,
    file: File,
    options?: { evidenceId?: string; expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    evidence_id: string;
    storage_path: string;
    original_file_name: string;
    mime_type: string;
    file_size_bytes: number;
  }> {
    if (!VE_EVIDENCE_ALLOWED_MIME_TYPES.has(file.type)) {
      throw new VEClientError(
        'VE_VALIDATION_ERROR',
        'Unsupported file type. Allowed: PDF, PNG, JPEG, WEBP, TXT, CSV, JSON, XLSX, DOCX.'
      );
    }
    if (file.size <= 0 || file.size > VE_EVIDENCE_MAX_BYTES) {
      throw new VEClientError(
        'VE_VALIDATION_ERROR',
        'File size must be between 1 byte and 2 MB.'
      );
    }

    const sanitizedName = sanitizeEvidenceFileName(file.name);
    const uploadGrant = await this.createEvidenceUploadUrl(
      {
        ve_project_id: projectId,
        evidence_id: options?.evidenceId,
        file_name: sanitizedName,
        mime_type: file.type,
        file_size_bytes: file.size
      },
      options
    );

    if (uploadGrant.token) {
      const { error: uploadErr } = await supabase.storage
        .from('ve-evidence')
        .uploadToSignedUrl(uploadGrant.storage_path, uploadGrant.token, file, {
          contentType: file.type,
          upsert: false
        });
      if (uploadErr) {
        throw new VEClientError(
          'VE_INTERNAL_ERROR',
          `Failed to upload evidence file: ${uploadErr.message}`
        );
      }
    } else {
      const putResp = await fetch(uploadGrant.signed_url, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file
      });
      if (!putResp.ok) {
        throw new VEClientError(
          'VE_INTERNAL_ERROR',
          `Signed upload failed (${putResp.status}).`
        );
      }
    }

    return {
      evidence_id: uploadGrant.evidence_id,
      storage_path: uploadGrant.storage_path,
      original_file_name: uploadGrant.file_name,
      mime_type: uploadGrant.mime_type,
      file_size_bytes: uploadGrant.file_size_bytes
    };
  },

  async getEvidenceDownloadUrl(
    projectId: string,
    evidenceId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    evidence_id: string;
    signed_url: string;
    expires_in_seconds: number;
    file_name: string | null;
    mime_type: string | null;
  }> {
    return invokeValueEngineering(
      'get_evidence_download_url',
      { ve_project_id: projectId, evidence_id: evidenceId },
      options
    );
  },

  async createEvidence(
    input: {
      ve_project_id: string;
      evidence_id?: string;
      evidence_name: string;
      evidence_description?: string;
      evidence_type: VEEvidenceType;
      source_type?: string;
      source_reference?: string | null;
      storage_path?: string | null;
      original_file_name?: string | null;
      mime_type?: string | null;
      file_size_bytes?: number | null;
      validation_status?: VEEvidenceValidationStatus;
      confidence_level?: VEConfidenceLevel;
      confidence_rationale?: string;
      workshop_id?: string | null;
      evidence_date?: string | null;
      link_target?: {
        related_object_type: VEEvidenceLinkObjectType;
        related_object_id: string;
        relationship_type?: VEEvidenceRelationshipType;
      };
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ evidence: VEEvidenceRecord; link: VEEvidenceLinkRecord | null }> {
    return invokeValueEngineering('create_evidence', input as unknown as Record<string, unknown>, options);
  },

  async validateEvidence(
    input: {
      ve_project_id: string;
      evidence_id: string;
      validation_status: VEEvidenceValidationStatus;
      confidence_level?: VEConfidenceLevel;
      confidence_rationale?: string;
      evidence_type?: VEEvidenceType;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ evidence: VEEvidenceRecord }> {
    return invokeValueEngineering('validate_evidence', input as unknown as Record<string, unknown>, options);
  },

  async linkEvidence(
    input: {
      ve_project_id: string;
      evidence_id: string;
      related_object_type: VEEvidenceLinkObjectType;
      related_object_id: string;
      relationship_type?: VEEvidenceRelationshipType;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ link: VEEvidenceLinkRecord }> {
    return invokeValueEngineering('link_evidence', input as unknown as Record<string, unknown>, options);
  },

  async unlinkEvidence(
    input: {
      ve_project_id: string;
      evidence_id: string;
      related_object_type: VEEvidenceLinkObjectType;
      related_object_id: string;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ unlinked: boolean }> {
    return invokeValueEngineering('unlink_evidence', input as unknown as Record<string, unknown>, options);
  },

  // ---------------- PHASE 4: DISCOVERY WORKSHOPS (WS-01..WS-06) ----------------

  async getWorkshopDetail(
    projectId: string,
    selector: { workshop_id?: string; workshop_type?: VEWorkshopType },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEWorkshopDetailPayload> {
    return invokeValueEngineering(
      'get_workshop_detail',
      { ve_project_id: projectId, ...selector },
      options
    );
  },

  async saveWorkshopResponse(
    input: {
      ve_project_id: string;
      workshop_id: string;
      question_id: string;
      response_text?: string | null;
      response_value?: Record<string, unknown> | null;
      response_status?: 'draft' | 'submitted' | 'confirmed' | 'requires_clarification';
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ response: VEWorkshopResponseRecord; workshop: VEWorkshopRecord }> {
    return invokeValueEngineering('save_workshop_response', input as unknown as Record<string, unknown>, options);
  },

  async addWorkshopFollowupQuestion(
    input: {
      ve_project_id: string;
      workshop_id: string;
      question_text: string;
      question_description?: string;
      question_type?: string;
      why_it_matters?: string;
      target_gap?: string;
      reasoning_run_id?: string | null;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ question: VEWorkshopQuestionRecord; workshop: VEWorkshopRecord }> {
    return invokeValueEngineering('add_workshop_followup_question', input as unknown as Record<string, unknown>, options);
  },

  async updateWorkshopQuestionStatus(
    input: {
      ve_project_id: string;
      question_id: string;
      status: 'active' | 'answered' | 'dismissed' | 'archived';
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ question: VEWorkshopQuestionRecord; workshop: VEWorkshopRecord }> {
    return invokeValueEngineering('update_workshop_question_status', input as unknown as Record<string, unknown>, options);
  },

  async completeWorkshop(
    projectId: string,
    workshopId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEWorkshopRecord> {
    const res = await invokeValueEngineering<{ workshop: VEWorkshopRecord }>(
      'complete_workshop',
      { ve_project_id: projectId, workshop_id: workshopId },
      options
    );
    return res.workshop;
  },

  async reopenWorkshop(
    projectId: string,
    workshopId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEWorkshopRecord> {
    const res = await invokeValueEngineering<{ workshop: VEWorkshopRecord }>(
      'reopen_workshop',
      { ve_project_id: projectId, workshop_id: workshopId },
      options
    );
    return res.workshop;
  },

  async runAiWorkshopQuestions(
    projectId: string,
    workshopId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    reasoning_run: VEAIReasoningRunRecord<VEAIWorkshopQuestionsResult>;
    recommendations: VEAIWorkshopQuestionsResult;
    user_confirmation_required: true;
  }> {
    return invokeValueEngineering(
      'run_ai_workshop_questions',
      { ve_project_id: projectId, workshop_id: workshopId },
      options
    );
  },

  async runAiWorkshopAnalysis(
    projectId: string,
    workshopId: string,
    componentId: 'VE-AI-03' | 'VE-AI-04' = 'VE-AI-03',
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    reasoning_run: VEAIReasoningRunRecord<VEAIWorkshopAnalysisResult>;
    report: VEWorkshopReportRecord;
    analysis: VEAIWorkshopAnalysisResult;
    user_confirmation_required: true;
  }> {
    return invokeValueEngineering(
      'run_ai_workshop_analysis',
      { ve_project_id: projectId, workshop_id: workshopId, component_id: componentId },
      options
    );
  },

  async reviewWorkshopReport(
    input: {
      ve_project_id: string;
      report_id: string;
      review_status: 'accepted' | 'edited' | 'rejected';
      report_content?: VEAIWorkshopAnalysisResult;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEWorkshopReportRecord> {
    const res = await invokeValueEngineering<{ report: VEWorkshopReportRecord }>(
      'review_workshop_report',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.report;
  },

  async promoteWorkshopFinding(
    input: {
      ve_project_id: string;
      workshop_id: string;
      problem_name: string;
      problem_description?: string;
      affected_business_process?: string;
      priority?: 'critical' | 'high' | 'medium' | 'low';
      validation_status?: 'identified' | 'customer_reported' | 'evidence_available' | 'confirmed';
      confidence_level?: VEConfidenceLevel;
      reasoning_run_id?: string | null;
      evidence_references?: string[];
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEBusinessProblemRecord> {
    const res = await invokeValueEngineering<{ business_problem: VEBusinessProblemRecord }>(
      'promote_workshop_finding',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.business_problem;
  },

  // ---------------- PHASE 5: ROOT CAUSES, IMPACTS, DIMENSIONS, VALUE DRIVER TREE & HYPOTHESES ----------------

  async upsertBusinessProblem(
    input: {
      ve_project_id: string;
      business_problem_id?: string;
      problem_name: string;
      problem_description?: string;
      affected_business_process?: string;
      priority?: 'critical' | 'high' | 'medium' | 'low';
      dimension_ids?: string[];
      source_workshop_id?: string | null;
      confidence_level?: VEConfidenceLevel;
      validation_status?: string;
      reasoning_run_id?: string | null;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEBusinessProblemRecord> {
    const res = await invokeValueEngineering<{ business_problem: VEBusinessProblemRecord }>(
      'upsert_business_problem',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.business_problem;
  },

  async deleteBusinessProblem(
    projectId: string,
    businessProblemId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; business_problem_id: string }> {
    return invokeValueEngineering(
      'delete_business_problem',
      { ve_project_id: projectId, business_problem_id: businessProblemId },
      options
    );
  },

  async upsertRootCause(
    input: {
      ve_project_id: string;
      root_cause_id?: string;
      business_problem_id: string;
      root_cause_name: string;
      root_cause_description?: string;
      cause_category?: VECauseCategory | string;
      supporting_evidence_summary?: string;
      contradictory_evidence_summary?: string;
      confidence_level?: VEConfidenceLevel;
      validation_status?: VERootCauseValidationStatus | string;
      reasoning_run_id?: string | null;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VERootCauseRecord> {
    const res = await invokeValueEngineering<{ root_cause: VERootCauseRecord }>(
      'upsert_root_cause',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.root_cause;
  },

  async deleteRootCause(
    projectId: string,
    rootCauseId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; root_cause_id: string }> {
    return invokeValueEngineering(
      'delete_root_cause',
      { ve_project_id: projectId, root_cause_id: rootCauseId },
      options
    );
  },

  async runAiRootCauseAnalysis(
    projectId: string,
    businessProblemId?: string | null,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    reasoning_run: VEAIReasoningRunRecord<VEAIRootCauseAnalysisResult>;
    analysis: VEAIRootCauseAnalysisResult;
    user_confirmation_required: true;
  }> {
    return invokeValueEngineering(
      'run_ai_root_cause_analysis',
      {
        ve_project_id: projectId,
        ...(businessProblemId ? { business_problem_id: businessProblemId } : {})
      },
      options
    );
  },

  async upsertBusinessImpact(
    input: {
      ve_project_id: string;
      impact_id?: string;
      business_problem_id: string;
      root_cause_id?: string | null;
      impact_name: string;
      impact_description?: string;
      impact_type?: VEBusinessImpactType | string;
      related_dimension_id?: string | null;
      related_kpi_id?: string | null;
      impact_value?: {
        severity?: string;
        recurrence?: string;
        affected_scope?: string;
        [key: string]: unknown;
      };
      confidence_level?: VEConfidenceLevel;
      validation_status?: string;
      reasoning_run_id?: string | null;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEBusinessImpactRecord> {
    const res = await invokeValueEngineering<{ business_impact: VEBusinessImpactRecord }>(
      'upsert_business_impact',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.business_impact;
  },

  async deleteBusinessImpact(
    projectId: string,
    impactId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; impact_id: string }> {
    return invokeValueEngineering(
      'delete_business_impact',
      { ve_project_id: projectId, impact_id: impactId },
      options
    );
  },

  async upsertDimensionAssessment(
    input: {
      ve_project_id: string;
      dimension_id: string;
      relevant_subdimension_ids?: string[];
      relevance_level?: VEDimensionRelevanceLevel;
      priority_level?: VEDimensionPriorityLevel;
      assessment_status?: VEDimensionAssessmentStatus;
      assessment_summary?: string;
      reasoning_run_id?: string | null;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEDimensionAssessmentRecord> {
    const res = await invokeValueEngineering<{ dimension_assessment: VEDimensionAssessmentRecord }>(
      'upsert_dimension_assessment',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.dimension_assessment;
  },

  async runAiImpactAndDimensionAnalysis(
    projectId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    reasoning_run: VEAIReasoningRunRecord<VEAIImpactAndDimensionResult>;
    analysis: VEAIImpactAndDimensionResult;
    user_confirmation_required: true;
  }> {
    return invokeValueEngineering(
      'run_ai_impact_and_dimension_analysis',
      { ve_project_id: projectId },
      options
    );
  },

  async upsertValueDriver(
    input: {
      ve_project_id: string;
      value_driver_id?: string;
      value_driver_code: string;
      value_driver_name?: string;
      value_driver_description?: string;
      driver_category?: string;
      parent_value_driver_id?: string | null;
      calculation_method_id?: string | null;
      related_dimension_ids?: string[];
      confidence_level?: VEConfidenceLevel;
      validation_status?: string;
      reasoning_run_id?: string | null;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEValueDriverRecord> {
    const res = await invokeValueEngineering<{ value_driver: VEValueDriverRecord }>(
      'upsert_value_driver',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.value_driver;
  },

  async deleteValueDriver(
    projectId: string,
    valueDriverId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; value_driver_id: string }> {
    return invokeValueEngineering(
      'delete_value_driver',
      { ve_project_id: projectId, value_driver_id: valueDriverId },
      options
    );
  },

  async upsertSolutionMapping(
    input: {
      ve_project_id: string;
      solution_mapping_id?: string;
      business_problem_id?: string | null;
      root_cause_id?: string | null;
      solution_capability_id: string;
      operational_improvement?: string;
      value_driver_id?: string | null;
      expected_benefit_summary?: string;
      mapping_status?: VESolutionMappingStatus | string;
      reasoning_run_id?: string | null;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VESolutionMappingRecord> {
    const res = await invokeValueEngineering<{ solution_mapping: VESolutionMappingRecord }>(
      'upsert_solution_mapping',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.solution_mapping;
  },

  async deleteSolutionMapping(
    projectId: string,
    solutionMappingId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; solution_mapping_id: string }> {
    return invokeValueEngineering(
      'delete_solution_mapping',
      { ve_project_id: projectId, solution_mapping_id: solutionMappingId },
      options
    );
  },

  async upsertValueDriverRelationship(
    input: {
      ve_project_id: string;
      source_object_type: VETreeNodeType | string;
      source_object_id: string;
      target_object_type: VETreeNodeType | string;
      target_object_id: string;
      relationship_type?: string;
      relationship_status?: 'proposed' | 'confirmed' | 'requires_validation' | 'rejected';
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEValueDriverRelationshipRecord> {
    const res = await invokeValueEngineering<{ relationship: VEValueDriverRelationshipRecord }>(
      'upsert_value_driver_relationship',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.relationship;
  },

  async deleteValueDriverRelationship(
    projectId: string,
    relationshipId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; relationship_id: string }> {
    return invokeValueEngineering(
      'delete_value_driver_relationship',
      { ve_project_id: projectId, relationship_id: relationshipId },
      options
    );
  },

  async runAiValueDriverTreeAnalysis(
    projectId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    reasoning_run: VEAIReasoningRunRecord<VEAIValueDriverTreeResult>;
    analysis: VEAIValueDriverTreeResult;
    user_confirmation_required: true;
  }> {
    return invokeValueEngineering(
      'run_ai_value_driver_tree_analysis',
      { ve_project_id: projectId },
      options
    );
  },

  async upsertValueHypothesis(
    input: {
      ve_project_id: string;
      hypothesis_id?: string;
      hypothesis_title: string;
      hypothesis_statement?: string;
      business_problem_id?: string | null;
      root_cause_id?: string | null;
      solution_capability_id?: string | null;
      value_driver_id?: string | null;
      related_kpi_id?: string | null;
      expected_improvement?: {
        direction?: string;
        expected_range?: string;
        verification_criteria?: string;
        related_kpi_name?: string;
        [key: string]: unknown;
      };
      required_assumptions?: string[];
      confidence_level?: VEConfidenceLevel;
      validation_status?: string;
      review_status?: 'pending_review' | 'accepted' | 'edited' | 'rejected';
      reasoning_run_id?: string | null;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEValueHypothesisRecord> {
    const res = await invokeValueEngineering<{ value_hypothesis: VEValueHypothesisRecord }>(
      'upsert_value_hypothesis',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.value_hypothesis;
  },

  async reviewValueHypothesis(
    input: {
      ve_project_id: string;
      hypothesis_id: string;
      review_status: 'pending_review' | 'accepted' | 'edited' | 'rejected';
      hypothesis_title?: string;
      hypothesis_statement?: string;
      confidence_level?: VEConfidenceLevel;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEValueHypothesisRecord> {
    const res = await invokeValueEngineering<{ value_hypothesis: VEValueHypothesisRecord }>(
      'review_value_hypothesis',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.value_hypothesis;
  },

  async deleteValueHypothesis(
    projectId: string,
    hypothesisId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; hypothesis_id: string }> {
    return invokeValueEngineering(
      'delete_value_hypothesis',
      { ve_project_id: projectId, hypothesis_id: hypothesisId },
      options
    );
  },

  async runAiValueHypothesisAnalysis(
    projectId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    reasoning_run: VEAIReasoningRunRecord<VEAIValueHypothesisResult>;
    analysis: VEAIValueHypothesisResult;
    user_confirmation_required: true;
  }> {
    return invokeValueEngineering(
      'run_ai_value_hypothesis_analysis',
      { ve_project_id: projectId },
      options
    );
  },

  async updateWorkflowStepStatus(
    input: {
      ve_project_id: string;
      step_number: number;
      workflow_status: VEWorkflowStatus;
      notes?: string;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEWorkflowStepRecord> {
    const res = await invokeValueEngineering<{ workflow_step: VEWorkflowStepRecord }>(
      'update_workflow_step_status',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.workflow_step;
  },

  async resolveImpactFlag(
    input: {
      ve_project_id: string;
      flag_id: string;
      flag_status?: 'reviewed' | 'resolved' | 'dismissed';
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEImpactFlagRecord> {
    const res = await invokeValueEngineering<{ impact_flag: VEImpactFlagRecord }>(
      'resolve_impact_flag',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.impact_flag;
  },

  // ============================================================================
  // PHASE 6: KPIS, FINANCIAL MODEL, BUSINESS CASE & VALUE REALIZATION
  // ============================================================================

  async upsertBaselineKPI(
    input: {
      ve_project_id: string;
      kpi_id?: string | null;
      kpi_code?: string | null;
      kpi_name: string;
      definition?: string;
      unit?: string;
      measurement_period?: string;
      directionality?: VEKPIDirectionality;
      baseline_value?: number | null;
      target_value?: number | null;
      actual_value?: number | null;
      currency_code?: string | null;
      evidence_record_id?: string | null;
      validation_status?: VEKPIValidationStatus;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEBaselineKPIRecord> {
    const res = await invokeValueEngineering<{ baseline_kpi: VEBaselineKPIRecord }>(
      'upsert_baseline_kpi',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.baseline_kpi;
  },

  async deleteBaselineKPI(
    projectId: string,
    kpiId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; kpi_id: string }> {
    return invokeValueEngineering(
      'delete_baseline_kpi',
      { ve_project_id: projectId, kpi_id: kpiId },
      options
    );
  },

  async upsertAssumption(
    input: {
      ve_project_id: string;
      assumption_id?: string | null;
      assumption_name: string;
      assumption_description?: string;
      assumption_category?: VEAssumptionCategory;
      assumption_value?: Record<string, unknown>;
      unit?: string | null;
      applicable_period?: string | null;
      rationale?: string;
      evidence_record_id?: string | null;
      confidence_level?: VEConfidenceLevel;
      validation_status?: string;
      sensitivity_importance?: 'high' | 'medium' | 'low';
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEAssumptionRecord> {
    const res = await invokeValueEngineering<{ assumption: VEAssumptionRecord }>(
      'upsert_assumption',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.assumption;
  },

  async deleteAssumption(
    projectId: string,
    assumptionId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; assumption_id: string }> {
    return invokeValueEngineering(
      'delete_assumption',
      { ve_project_id: projectId, assumption_id: assumptionId },
      options
    );
  },

  async runAiKpiBaselineAnalysis(
    projectId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ reasoning_run_id: string; analysis: Record<string, any> }> {
    return invokeValueEngineering(
      'run_ai_kpi_baseline_analysis',
      { ve_project_id: projectId },
      options
    );
  },

  async upsertFinancialModel(
    input: {
      ve_project_id: string;
      model_name?: string;
      reporting_currency?: string;
      analysis_period_count?: number;
      analysis_period_unit?: 'year' | 'month';
      annual_discount_rate?: number;
      cash_flow_timing?: 'end_of_period' | 'start_of_period';
      price_basis?: string;
      tax_basis?: string;
      model_status?: string;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEFinancialModelRecord> {
    const res = await invokeValueEngineering<{ financial_model: VEFinancialModelRecord }>(
      'upsert_financial_model',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.financial_model;
  },

  async upsertBenefitStream(
    input: {
      ve_project_id: string;
      financial_model_id: string;
      stream_id?: string | null;
      benefit_name: string;
      benefit_description?: string;
      benefit_type?: VEBenefitType | string;
      value_driver_id?: string | null;
      hypothesis_id?: string | null;
      calculation_method_id?: string;
      calculation_inputs?: Record<string, unknown>;
      full_run_rate_value?: number;
      currency_code?: string;
      start_period?: number;
      duration_periods?: number | null;
      recurrence_type?: 'one_time' | 'recurring' | 'milestone';
      ramp_profile?: Record<string, number>;
      validation_status?: 'unreviewed' | 'requires_verification' | 'validated' | 'excluded';
      is_active?: boolean;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEBenefitStreamRecord> {
    const res = await invokeValueEngineering<{ benefit_stream: VEBenefitStreamRecord }>(
      'upsert_benefit_stream',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.benefit_stream;
  },

  async deleteBenefitStream(
    projectId: string,
    streamId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; stream_id: string }> {
    return invokeValueEngineering(
      'delete_benefit_stream',
      { ve_project_id: projectId, stream_id: streamId },
      options
    );
  },

  async upsertCostStream(
    input: {
      ve_project_id: string;
      financial_model_id: string;
      stream_id?: string | null;
      cost_name: string;
      cost_description?: string;
      cost_category?: VECostCategory;
      cost_type?: string;
      amount?: number;
      currency_code?: string;
      start_period?: number;
      duration_periods?: number | null;
      recurrence_type?: 'one_time' | 'recurring';
      cost_attribution?: string;
      validation_status?: 'unreviewed' | 'requires_verification' | 'validated' | 'excluded';
      is_active?: boolean;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VECostStreamRecord> {
    const res = await invokeValueEngineering<{ cost_stream: VECostStreamRecord }>(
      'upsert_cost_stream',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.cost_stream;
  },

  async deleteCostStream(
    projectId: string,
    streamId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; stream_id: string }> {
    return invokeValueEngineering(
      'delete_cost_stream',
      { ve_project_id: projectId, stream_id: streamId },
      options
    );
  },

  async runFinancialModelCalculation(
    input: {
      ve_project_id: string;
      financial_model_id: string;
      launch_delay_months?: number;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    calculation_run: VEFinancialCalculationRunRecord;
    financial_model: VEFinancialModelRecord;
    metrics: VEFinancialMetricResults;
    cash_flow: VECashFlowPeriodResult[];
    scenarios: Record<string, any>;
    sensitivities: Array<any>;
  }> {
    return invokeValueEngineering(
      'run_financial_model_calculation',
      input as unknown as Record<string, unknown>,
      options
    );
  },

  async runAiFinancialInterpretation(
    projectId: string,
    calculationRunId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ reasoning_run_id: string; interpretation: Record<string, any> }> {
    return invokeValueEngineering(
      'run_ai_financial_interpretation',
      { ve_project_id: projectId, calculation_run_id: calculationRunId },
      options
    );
  },

  async upsertBusinessCase(
    input: {
      ve_project_id: string;
      business_case_id?: string | null;
      business_case_name: string;
      business_case_status?: VEBusinessCaseStatus;
      selected_calculation_run_id?: string | null;
      executive_summary?: Record<string, any>;
      business_case_content?: Record<string, any>;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEBusinessCaseRecord> {
    const res = await invokeValueEngineering<{ business_case: VEBusinessCaseRecord }>(
      'upsert_business_case',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.business_case;
  },

  async generateBusinessCase(
    input: {
      ve_project_id: string;
      calculation_run_id: string;
      save_as_new?: boolean;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    reasoning_run_id: string;
    business_case: Record<string, any>;
    saved_business_case: VEBusinessCaseRecord | null;
  }> {
    return invokeValueEngineering(
      'generate_business_case',
      input as unknown as Record<string, unknown>,
      options
    );
  },

  async reviewBusinessCase(
    input: {
      ve_project_id: string;
      business_case_id: string;
      business_case_status: VEBusinessCaseStatus;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEBusinessCaseRecord> {
    const res = await invokeValueEngineering<{ business_case: VEBusinessCaseRecord }>(
      'review_business_case',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.business_case;
  },

  async deleteBusinessCase(
    projectId: string,
    businessCaseId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; business_case_id: string }> {
    return invokeValueEngineering(
      'delete_business_case',
      { ve_project_id: projectId, business_case_id: businessCaseId },
      options
    );
  },

  async upsertRealizationPlan(
    input: {
      ve_project_id: string;
      plan_id?: string | null;
      business_case_id?: string | null;
      plan_name: string;
      plan_status?: VERealizationPlanStatus;
      plan_content?: Record<string, any>;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VERealizationPlanRecord> {
    const res = await invokeValueEngineering<{ realization_plan: VERealizationPlanRecord }>(
      'upsert_realization_plan',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.realization_plan;
  },

  async upsertRealizationActivity(
    input: {
      ve_project_id: string;
      realization_plan_id: string;
      activity_id?: string | null;
      activity_name: string;
      activity_description?: string;
      related_value_driver_id?: string | null;
      related_benefit_stream_id?: string | null;
      related_solution_capability_id?: string | null;
      process_change_summary?: string;
      owner_name?: string;
      start_date?: string | null;
      due_date?: string | null;
      expected_realization_date?: string | null;
      milestone?: boolean;
      activity_status?: VERealizationActivityStatus;
      measurement_frequency?: string;
      dependencies?: string[];
      risks?: string[];
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VERealizationActivityRecord> {
    const res = await invokeValueEngineering<{ realization_activity: VERealizationActivityRecord }>(
      'upsert_realization_activity',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.realization_activity;
  },

  async deleteRealizationActivity(
    projectId: string,
    activityId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; activity_id: string }> {
    return invokeValueEngineering(
      'delete_realization_activity',
      { ve_project_id: projectId, activity_id: activityId },
      options
    );
  },

  async recordRealizationMeasurement(
    input: {
      ve_project_id: string;
      realization_activity_id: string;
      measurement_id?: string | null;
      benefit_stream_id?: string | null;
      kpi_baseline_id?: string | null;
      measurement_date?: string;
      measurement_period: string;
      target_value?: number | null;
      actual_value?: number | null;
      currency_code?: string | null;
      measurement_evidence_id?: string | null;
      measurement_notes?: string;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VERealizationMeasurementRecord> {
    const res = await invokeValueEngineering<{ realization_measurement: VERealizationMeasurementRecord }>(
      'record_realization_measurement',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.realization_measurement;
  },

  async deleteRealizationMeasurement(
    projectId: string,
    measurementId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; measurement_id: string }> {
    return invokeValueEngineering(
      'delete_realization_measurement',
      { ve_project_id: projectId, measurement_id: measurementId },
      options
    );
  },

  async generateExecutiveCommunication(
    input: {
      ve_project_id: string;
      business_case_id?: string | null;
      calculation_run_id?: string | null;
      target_audience: VEExecutiveAudience;
      communication_objective?: string;
      save_draft?: boolean;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    reasoning_run_id: string;
    communication: VEExecutiveCommunicationRecord | null;
    generated_narrative: Record<string, any>;
    user_confirmation_required: true;
  }> {
    return invokeValueEngineering(
      'generate_executive_communication',
      input as unknown as Record<string, unknown>,
      options
    );
  },

  async upsertExecutiveCommunication(
    input: {
      ve_project_id: string;
      communication_id?: string | null;
      business_case_id?: string | null;
      calculation_run_id?: string | null;
      target_audience: VEExecutiveAudience;
      communication_objective?: string;
      narrative_content: Record<string, any>;
      review_status?: VEExecutiveCommReviewStatus;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEExecutiveCommunicationRecord> {
    const res = await invokeValueEngineering<{ communication: VEExecutiveCommunicationRecord }>(
      'upsert_executive_communication',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.communication;
  },

  async reviewExecutiveCommunication(
    input: {
      ve_project_id: string;
      communication_id: string;
      review_status: VEExecutiveCommReviewStatus;
    },
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<VEExecutiveCommunicationRecord> {
    const res = await invokeValueEngineering<{ communication: VEExecutiveCommunicationRecord }>(
      'review_executive_communication',
      input as unknown as Record<string, unknown>,
      options
    );
    return res.communication;
  },

  async deleteExecutiveCommunication(
    projectId: string,
    communicationId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{ deleted: boolean; communication_id: string }> {
    return invokeValueEngineering(
      'delete_executive_communication',
      { ve_project_id: projectId, communication_id: communicationId },
      options
    );
  },

  async generateValueRealizationInsights(
    projectId: string,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    reasoning_run_id: string;
    insights: {
      realization_summary?: string;
      variance_assessment?: string;
      recommended_activities?: Array<{
        phase: string;
        activity_name: string;
        activity_description: string;
        suggested_owner_role: string;
        milestone: boolean;
        measurement_frequency: 'weekly' | 'monthly' | 'quarterly';
        risks: string[];
      }>;
      telemetry_alerts?: string[];
      optimization_recommendations?: string[];
      user_confirmation_required: true;
    };
    user_confirmation_required: true;
  }> {
    return invokeValueEngineering(
      'generate_value_realization_insights',
      { ve_project_id: projectId },
      options
    );
  },

  async exportProjectsArchive(
    projectIds: string[],
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    entries: Array<{ summary: Record<string, any>; data: Record<string, any> }>;
  }> {
    return invokeValueEngineering(
      'export_projects_archive',
      { ve_project_ids: projectIds },
      options
    );
  },

  async importProjectsArchive(
    entries: Array<{ title_override?: string; data: Record<string, any> }>,
    options?: { expectedUserId?: string | null; organizationId?: string | null }
  ): Promise<{
    imported_count: number;
    imported_business_cases_count: number;
    projects: VEProjectRecord[];
  }> {
    return invokeValueEngineering(
      'import_projects_archive',
      { entries },
      options
    );
  }
};

export const VE_REALIZATION_GENERAL_KPI_FILTER = '__general__';

export function computeRealizationVariance(
  targetValue?: number | null,
  actualValue?: number | null
): number | null {
  if (targetValue == null || actualValue == null) return null;
  const target = Number(targetValue);
  const actual = Number(actualValue);
  if (!Number.isFinite(target) || !Number.isFinite(actual)) return null;
  return Number((actual - target).toFixed(4));
}

export function isRealizationVarianceFavorable(
  variance: number | null,
  directionality?: VEKPIDirectionality | null
): boolean | null {
  if (variance == null) return null;
  if (directionality === 'decrease_is_better') {
    return variance <= 0;
  }
  if (directionality === 'target_range') {
    return variance === 0;
  }
  if (directionality === 'context_dependent') {
    return null;
  }
  return variance >= 0;
}

export function resolveKpiAutoFillTarget(
  kpi?: Pick<VEBaselineKPIRecord, 'target_value'> | null
): string {
  if (!kpi || kpi.target_value == null) return '';
  const num = Number(kpi.target_value);
  return Number.isFinite(num) ? String(num) : '';
}

export interface VERealizationChartPoint {
  period: string;
  Target: number;
  Actual: number;
  Variance: number;
  kpiId: string | null;
  kpiName: string;
  unit: string | null;
  directionality: VEKPIDirectionality | null;
  favorable: boolean | null;
}

export function buildRealizationVarianceChartData(
  measurements: VERealizationMeasurementRecord[],
  kpis: VEBaselineKPIRecord[],
  chartKpiFilter: string = 'all'
): VERealizationChartPoint[] {
  const kpiById = new Map(kpis.map((k) => [k.id, k]));
  return measurements
    .filter((m) => m.target_value != null || m.actual_value != null)
    .filter((m) => {
      if (!chartKpiFilter || chartKpiFilter === 'all') return true;
      if (chartKpiFilter === VE_REALIZATION_GENERAL_KPI_FILTER) {
        return !m.kpi_baseline_id;
      }
      return m.kpi_baseline_id === chartKpiFilter;
    })
    .map((m) => {
      const kpi = m.kpi_baseline_id ? kpiById.get(m.kpi_baseline_id) : undefined;
      const target = Number(m.target_value ?? 0);
      const actual = Number(m.actual_value ?? 0);
      const computedVariance = computeRealizationVariance(m.target_value, m.actual_value);
      const variance = computedVariance ?? 0;
      const favorable = isRealizationVarianceFavorable(computedVariance, kpi?.directionality);
      return {
        period: m.measurement_period,
        Target: target,
        Actual: actual,
        Variance: variance,
        kpiId: m.kpi_baseline_id || null,
        kpiName: kpi?.kpi_name || 'General',
        unit: kpi?.unit || null,
        directionality: kpi?.directionality || null,
        favorable
      };
    });
}

