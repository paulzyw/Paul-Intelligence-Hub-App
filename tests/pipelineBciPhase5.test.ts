import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  classifyActionBciAttribution,
  classifySwotBciAttribution,
  classifyTowsBciAttribution,
  classifyWinningStrategyBciAttribution,
  getBvaDimensionRefs,
  resolveAssessmentBciState
} from '../src/apps/revos/pipeline/components/bci/bciAttribution';
import type {
  PipelineAction,
  PipelineAssessment,
  PipelineBusinessCaseSnapshotRecord,
  PipelineEvidence,
  PipelineSWOTResult,
  PipelineStrategy,
  PipelineWinningStrategy
} from '../src/apps/revos/types/pipeline';

const ROOT = process.cwd();

const makeMockBciSnapshot = (
  overrides: Partial<PipelineBusinessCaseSnapshotRecord> = {}
): PipelineBusinessCaseSnapshotRecord => ({
  id: 'snap-bci-001',
  pipeline_id: 'PIPE-001',
  assessment_id: 'ASSESS-ENH-1',
  ve_project_id: 've-proj-1',
  ve_business_case_id: 've-bc-1',
  ve_business_case_version_id: 've-bc-v2',
  ve_business_case_version_number: 2,
  ve_calculation_run_id: 'calc-run-9988',
  business_case_name: 'Global ERP Modernization Value Case',
  business_case_status: 'approved',
  reasoning_mode: 'business_case_enhanced',
  prompt_module_version: 'PA-PROMPT-BCI-001',
  source_fingerprint: 'fp-abc123',
  captured_at: '2026-12-22T01:00:00.000Z',
  intelligence_payload: {
    ve_project_id: 've-proj-1',
    ve_project_name: 'Acme ERP VE',
    business_case_id: 've-bc-1',
    business_case_name: 'Global ERP Modernization Value Case',
    business_case_status: 'approved',
    business_problems: [
      {
        problem_id: 'PRB-01',
        description: 'Manual reconciliation bottlenecks delay quarter-end close by 11 days',
        root_causes: ['Spreadsheet reconciliation', 'Siloed ledger feeds'],
        evidence_references: ['EV_PA1_01'],
        epistemic_classification: 'customer_validated'
      }
    ],
    value_drivers: [
      {
        value_driver_id: 'VD-01',
        name: 'Automated Close Acceleration',
        description: 'Reduces manual ledger reconciliation hours by 65%',
        associated_dimensions: ['Cost Optimization'],
        expected_improvements: ['65% faster close cycle'],
        epistemic_classification: 'customer_validated'
      }
    ],
    business_benefits: [
      {
        benefit_id: 'BEN-01',
        benefit_type: 'Cost Savings',
        description: 'Finance automation operational savings',
        value: 420000,
        currency: 'USD',
        epistemic_classification: 'calculated_model_result'
      }
    ],
    financial_summary: {
      roi: 184.5,
      npv: 1250000,
      irr: 46.2,
      payback_period: 11.4,
      total_benefits: 2100000,
      total_cost_of_ownership: 850000,
      net_benefit: 1250000,
      currency: 'USD',
      calculation_status: 'valid',
      calculation_run_id: 'calc-run-9988'
    }
  },
  provenance_summary: {
    snapshot_id: 'snap-bci-001',
    reasoning_mode: 'business_case_enhanced',
    business_case_used: true,
    ve_project_id: 've-proj-1',
    ve_project_name: 'Acme ERP VE',
    ve_business_case_id: 've-bc-1',
    business_case_name: 'Global ERP Modernization Value Case',
    ve_business_case_version_number: 2,
    business_case_status: 'approved',
    ve_calculation_run_id: 'calc-run-9988',
    prompt_module_version: 'PA-PROMPT-BCI-001',
    captured_at: '2026-12-22T01:00:00.000Z'
  },
  bva_findings: [
    {
      dimension_id: 'BVA-01',
      dimension_name: 'Business Problem & Priority Alignment',
      confidence: 'high',
      finding: 'Customer confirmed quarter-end delay aligns with VE problem PRB-01.',
      evidence_references: ['EV_PA1_01', 'PRB-01'],
      information_gaps: []
    },
    {
      dimension_id: 'BVA-03',
      dimension_name: 'Financial Case Credibility & Executability',
      confidence: 'medium',
      finding: 'Authoritative ROI 184.5% relies on IT cutover readiness.',
      evidence_references: ['VD-01', 'BEN-01'],
      information_gaps: ['Executive CFO sign-off on payback schedule pending']
    }
  ],
  ...overrides
});

test('Phase 5 State Resolution: Standard Mode hides BCI completely even when prior Enhanced snapshots exist', () => {
  const stdAssessment: Partial<PipelineAssessment> = {
    assessment_id: 'ASSESS-STD-2',
    reasoning_mode: 'standard',
    business_case_used: false
  };

  const state = resolveAssessmentBciState({
    assessment: stdAssessment,
    bciSnapshot: null,
    bciSnapshots: [makeMockBciSnapshot({ assessment_id: 'ASSESS-ENH-1' })]
  });

  assert.equal(state.bciActive, false);
  assert.equal(state.reasoningMode, 'standard');
  assert.equal(state.bvaSummary, null);
  assert.equal(state.provenance, null);
  assert.equal(state.veReferencesCatalog.length, 0);
});

test('Phase 5 State Resolution: Business Case-Enhanced Mode hydrates BVA, authoritative financials, VE catalog, and draft warning', () => {
  const enhAssessment: Partial<PipelineAssessment> = {
    assessment_id: 'ASSESS-ENH-1',
    reasoning_mode: 'business_case_enhanced',
    business_case_used: true
  };

  const approvedState = resolveAssessmentBciState({
    assessment: enhAssessment,
    bciSnapshot: makeMockBciSnapshot({ business_case_status: 'approved' })
  });

  assert.equal(approvedState.bciActive, true);
  assert.equal(approvedState.isUnapprovedBusinessCase, false);
  assert.equal(approvedState.authoritativeFinancials?.roi, 184.5);
  assert.equal(approvedState.bvaSummary?.dimensions.length, 2);
  assert.ok(approvedState.veReferencesCatalog.some((r) => r.refId === 'PRB-01'));
  assert.ok(approvedState.veReferencesCatalog.some((r) => r.refId === 'VD-01'));

  const draftSnap = makeMockBciSnapshot({
    business_case_status: 'draft',
    provenance_summary: {
      business_case_name: 'Global ERP Modernization Value Case',
      business_case_status: 'draft',
      reliability_warning: 'Draft business case figures have not been approved.'
    }
  });
  const draftState = resolveAssessmentBciState({
    assessment: enhAssessment,
    bciSnapshot: draftSnap
  });
  assert.equal(draftState.bciActive, true);
  assert.equal(draftState.isUnapprovedBusinessCase, true);

  const dimRefs = getBvaDimensionRefs(approvedState.bvaSummary!.dimensions[0]);
  assert.ok(dimRefs.paEvidenceRefs.includes('EV_PA1_01'));
  assert.ok(dimRefs.veRefs.includes('PRB-01'));
});

test('Phase 5 Attribution Classifier: returns null in Standard Mode and accurately attributes PA vs VE + reliability in Enhanced Mode', () => {
  const stdState = resolveAssessmentBciState({
    assessment: { assessment_id: 'ASSESS-STD-1', reasoning_mode: 'standard', business_case_used: false }
  });
  const enhState = resolveAssessmentBciState({
    assessment: {
      assessment_id: 'ASSESS-ENH-1',
      reasoning_mode: 'business_case_enhanced',
      business_case_used: true
    },
    bciSnapshot: makeMockBciSnapshot()
  });

  const evidenceList: PipelineEvidence[] = [
    {
      evidence_instance_id: 'EVI-1',
      evidence_object_id: 'EV_PA1_01',
      pipeline_id: 'PIPE-001',
      evidence_statement: 'CFO confirmed manual reconciliation bottlenecks delay close',
      evidence_type: 'Customer Statement',
      source_type: 'Executive Interview',
      verification_status: 'VERIFIED',
      customer_confirmed: true,
      evidence_quality: 'HIGH',
      evidence_confidence: 92
    },
    {
      evidence_instance_id: 'EVI-2',
      evidence_object_id: 'EV_PA5_01',
      pipeline_id: 'PIPE-001',
      evidence_statement: 'Rep estimates technical team prefers incumbent tooling',
      evidence_type: 'Observation',
      source_type: 'Seller Assumption',
      verification_status: 'UNVERIFIED',
      customer_confirmed: false,
      evidence_quality: 'LOW',
      evidence_confidence: 45
    }
  ];

  const dualSwot: PipelineSWOTResult = {
    assessment_id: 'ASSESS-ENH-1',
    pipeline_id: 'PIPE-001',
    factor_id: 'SWOT_U_S1',
    factor_name: 'Quantified Close Acceleration Value (PRB-01)',
    factor_type: 'strength',
    factor_layer: 'universal_baseline',
    strategic_impact: 5,
    evidence_confidence: 5,
    relevance: 5,
    urgency: 4,
    manageability: 4,
    winability_influence: 5,
    priority_level: 'high',
    assessment_state: 'EVALUATED',
    evaluation_rationale: 'Backed by customer statement and Automated Close Acceleration VD-01.',
    supporting_evidence_ids: ['EV_PA1_01']
  };

  const gapSwot: PipelineSWOTResult = {
    ...dualSwot,
    factor_id: 'SWOT_U_W2',
    factor_name: 'Unvalidated Security Governance',
    factor_type: 'weakness',
    evidence_confidence: 1,
    assessment_state: 'INSUFFICIENT_EVIDENCE',
    evaluation_rationale: 'No CISO verification logged yet.',
    supporting_evidence_ids: []
  };

  const towsPlay: PipelineStrategy = {
    strategy_instance_id: 'STRAT-1',
    assessment_id: 'ASSESS-ENH-1',
    pipeline_id: 'PIPE-001',
    strategy_id: 'SO-1',
    strategy_type: 'SO',
    strategic_objective: 'Anchor executive ROI case around Automated Close Acceleration',
    strategic_rationale: 'Business case payback of 11.4 months proves quantifiable finance impact.',
    supporting_evidence_ids: [],
    priority: 'HIGH',
    expected_impact: 'Accelerates CFO budget sign-off',
    feasibility: 'HIGH',
    strategy_status: 'PROPOSED'
  };

  const paOnlyAction: PipelineAction = {
    action_id: 'ACT-1',
    pipeline_id: 'PIPE-001',
    action_description: 'Schedule security review call with IT lead',
    action_owner: 'AE',
    priority: 'HIGH',
    action_status: 'NOT_STARTED',
    source_attribution: 'PA Evidence',
    claim_reliability: 'Assumption'
  };

  const winStrat: PipelineWinningStrategy = {
    strategy_id: 'WS-1',
    title: 'Executive CFO Co-Authoring around Automated Close Value Case',
    strategic_objective: 'Secure CFO sign-off using validated PRB-01 & VD-01 economics',
    condition_to_change: 'CFO alignment on payback schedule',
    why_condition_important: 'Unlocks procurement approval',
    supporting_swot_factors: [{ factor_id: 'SWOT_U_S1', factor_name: 'Quantified Close Acceleration Value' }],
    supporting_evidence: [{ evidence_object_id: 'EV_PA1_01', title: 'CFO Statement' }],
    related_formal_risks: [],
    strategic_rationale: 'Combines PA customer confirmation with VE authoritative ROI model.',
    expected_impact: 'Increases win confidence',
    probability_and_quality_influence: 'High directional lift',
    feasibility: 'HIGH',
    dependencies: [],
    priority: 'CRITICAL',
    recommended_actions: [],
    expected_evidence_of_improvement: ['Signed executive value charter'],
    execution_status: 'PROPOSED',
    causal_chain: {
      assessment_weakness_or_threat: 'Budget scrutiny',
      evidence_and_business_implication: 'Finance reconciliation bottleneck delays close',
      strategic_objective: 'Align CFO on ROI',
      tows_response: 'SO-1',
      existing_risk_and_winability_context: 'High value impact',
      recommended_action: 'Present VE summary',
      expected_evidence_of_improvement: 'Signed value charter'
    }
  };

  // Standard Mode: must return null across all helpers
  assert.equal(classifySwotBciAttribution(dualSwot, stdState, evidenceList), null);
  assert.equal(classifyTowsBciAttribution(towsPlay, stdState, evidenceList), null);
  assert.equal(classifyActionBciAttribution(paOnlyAction, stdState, evidenceList), null);
  assert.equal(classifyWinningStrategyBciAttribution(winStrat, stdState, evidenceList), null);

  // Enhanced Mode assertions
  const dualAttr = classifySwotBciAttribution(dualSwot, enhState, evidenceList)!;
  assert.equal(dualAttr.sourceType, 'PA Evidence + VE Business Case');
  assert.equal(dualAttr.claimReliability, 'Evidence-Backed');
  assert.ok(dualAttr.veReferences.length >= 1);

  const gapAttr = classifySwotBciAttribution(gapSwot, enhState, evidenceList)!;
  assert.equal(gapAttr.sourceType, 'PA Evidence');
  assert.equal(gapAttr.claimReliability, 'Hypothesis');

  const towsAttr = classifyTowsBciAttribution(towsPlay, enhState, evidenceList)!;
  assert.equal(towsAttr.sourceType, 'VE Business Case');

  const actAttr = classifyActionBciAttribution(paOnlyAction, enhState, evidenceList)!;
  assert.equal(actAttr.sourceType, 'PA Evidence');
  assert.equal(actAttr.claimReliability, 'Assumption');

  const wsAttr = classifyWinningStrategyBciAttribution(winStrat, enhState, evidenceList)!;
  assert.equal(wsAttr.sourceType, 'PA Evidence + VE Business Case');
  assert.equal(wsAttr.claimReliability, 'Evidence-Backed');
});

test('Phase 5 Workspace Integration & Standard Mode Hiding: all target files wire bciState cleanly behind guards', () => {
  const workspaceSrc = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/pipeline/components/PipelineIntelligenceWorkspace.tsx'),
    'utf8'
  );
  const padfSrc = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/pipeline/components/PADFDimensionHealthView.tsx'),
    'utf8'
  );
  const swotSrc = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/pipeline/components/SWOTIntelligenceBoard.tsx'),
    'utf8'
  );
  const towsSrc = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/pipeline/components/TOWSStrategyCanvas.tsx'),
    'utf8'
  );
  const winSrc = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/pipeline/components/WinningStrategyView.tsx'),
    'utf8'
  );
  const evoSrc = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/pipeline/components/PipelineEvolutionTimeline.tsx'),
    'utf8'
  );
  const govSrc = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/pipeline/components/PipelineGovernanceAuditPanel.tsx'),
    'utf8'
  );
  const bvaOverviewSrc = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/pipeline/components/bci/BciAssessmentResultOverview.tsx'),
    'utf8'
  );
  const serviceSrc = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/pipeline/services/PipelineDataService.ts'),
    'utf8'
  );

  // Hydration
  assert.ok(serviceSrc.includes('listBusinessCaseSnapshots('));
  assert.ok(serviceSrc.includes('pipeline_business_case_snapshots'));
  assert.ok(workspaceSrc.includes('resolveAssessmentBciState'));
  assert.ok(workspaceSrc.includes('bciState={bciState}'));

  // Standard-mode strict gating in each result view
  assert.ok(padfSrc.includes('bciState?.bciActive && <BciAssessmentResultOverview'));
  assert.ok(swotSrc.includes('bciState?.bciActive &&'));
  assert.ok(towsSrc.includes('bciState?.bciActive &&'));
  assert.ok(winSrc.includes('bciState?.bciActive &&'));
  assert.ok(evoSrc.includes('hasAnyEnhancedSnapshot &&'));
  assert.ok(govSrc.includes('bciState?.bciActive &&'));
  assert.ok(bvaOverviewSrc.includes('if (!bciState.bciActive) return null;'));

  // Authoritative read-only financial formatting via bciFormatters (no manual ROI calculation)
  assert.ok(bvaOverviewSrc.includes('formatAuthoritativeMoney'));
  assert.ok(bvaOverviewSrc.includes('formatAuthoritativePercent'));
  assert.ok(bvaOverviewSrc.includes('formatAuthoritativePayback'));
  assert.ok(winSrc.includes('formatAuthoritativePercent'));
  assert.ok(winSrc.includes('formatAuthoritativePayback'));
});
