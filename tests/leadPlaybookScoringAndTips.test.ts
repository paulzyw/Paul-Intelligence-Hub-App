import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import * as esbuild from 'esbuild';
import {
  getAllLeadPlaybookTips,
  getMqlDimensionPlaybookTip,
  getSqlDimensionPlaybookTip,
  getOqDimensionPlaybookTip
} from '../src/apps/revos/leads/services/leadPlaybookConfig';

let cachedLeadQualExports: any = null;

function loadLeadQualificationExports() {
  if (cachedLeadQualExports) return cachedLeadQualExports;
  const edgePath = path.resolve(process.cwd(), 'supabase/functions/lead-qualification/index.ts');
  const compiled = esbuild.buildSync({
    entryPoints: [edgePath],
    bundle: false,
    write: false,
    format: 'cjs',
    platform: 'node',
    target: 'node20'
  });

  const sandbox: any = {
    exports: {},
    module: { exports: {} },
    require: (spec: string) => {
      if (spec === 'https://deno.land/std@0.168.0/http/server.ts') {
        return { serve: () => {} };
      }
      if (spec === 'https://esm.sh/@supabase/supabase-js@2') {
        return { createClient: () => ({}) };
      }
      if (spec === 'npm:@google/genai') {
        return { GoogleGenAI: class {}, Type: { OBJECT: 'OBJECT', STRING: 'STRING', NUMBER: 'NUMBER', BOOLEAN: 'BOOLEAN', ARRAY: 'ARRAY' } };
      }
      return {};
    },
    Deno: {
      env: {
        get: () => undefined
      }
    },
    console,
    Date,
    Math,
    JSON,
    setTimeout,
    clearTimeout,
    URL,
    Response,
    Request,
    Headers,
    TextEncoder,
    TextDecoder,
    crypto
  };
  sandbox.module.exports = sandbox.exports;
  vm.runInNewContext(compiled.outputFiles[0].text, sandbox, { filename: edgePath });
  cachedLeadQualExports = sandbox.module.exports;
  return cachedLeadQualExports;
}

test('leadPlaybookConfig provides complete MQL (4), SQL (10+alias), and OQ (10) Playbook Tips', () => {
  const all = getAllLeadPlaybookTips();
  assert.equal(all.mql.length, 4);
  assert.equal(all.sql.length, 10);
  assert.equal(all.oq.length, 10);

  for (const tip of [...all.mql, ...all.sql, ...all.oq]) {
    assert.ok(tip.headline.length >= 12, `Headline too short for ${tip.key}`);
    assert.equal(tip.howToImprove.length, 3, `Expected 3 bullets for ${tip.key}`);
    assert.ok(tip.scoreMultiplierTip.length >= 12);
  }

  // Motion-specific MQL weights
  const dssTiming = getMqlDimensionPlaybookTip('timing', 'Digital Solution Selling');
  const ppTiming = getMqlDimensionPlaybookTip('timing', 'Project Procurement');
  assert.match(dssTiming.weightLabel, /15% Weight/);
  assert.match(ppTiming.weightLabel, /25% Weight/);

  // SQL dimension + Relationship Strength alias
  const relTip = getSqlDimensionPlaybookTip('Relationship Strength');
  assert.equal(relTip.key, 'relationshipStrength');
  assert.match(relTip.dimensionName, /Relationship Strength/);

  // OQ mandatory gates & OQ10 risk awareness guidance
  const oq02 = getOqDimensionPlaybookTip('OQ02');
  const oq03 = getOqDimensionPlaybookTip('OQ03');
  const oq10 = getOqDimensionPlaybookTip('OQ10');
  assert.match(oq02.criticalGateNote || '', />= 70/);
  assert.match(oq03.criticalGateNote || '', />= 70/);
  assert.match(oq10.scoreMultiplierTip, /risk tracking|mitigation/i);
});

test('MQL, SQL, and OQ forms render separate portaled Dimension Playbook Tooltips on tab hover while keeping card tooltips intact', () => {
  const tooltipSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/leads/components/DimensionPlaybookTooltip.tsx'),
    'utf8'
  );
  assert.ok(tooltipSrc.includes("from 'react-dom'"));
  assert.ok(tooltipSrc.includes('createPortal'));
  assert.ok(tooltipSrc.includes('pointer-events-none'));
  assert.ok(tooltipSrc.includes('How to Improve {tip.shortCode} Score'));

  const mqlForm = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/leads/components/MQL_LeadQualificationForm.tsx'),
    'utf8'
  );
  const sqlForm = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/leads/components/SQL_DynamicEvidenceForm.tsx'),
    'utf8'
  );
  const oqForm = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/leads/components/Opportunity_DynamicEvidenceForm.tsx'),
    'utf8'
  );

  assert.ok(mqlForm.includes('mql-playbook-tip'));
  assert.ok(mqlForm.includes('getMqlDimensionPlaybookTip'));
  assert.ok(mqlForm.includes('onScroll={closeDimTooltip}'));
  // Existing MQL card tooltip preserved
  assert.ok(mqlForm.includes('item.definition?.interpretationGuidance'));

  assert.ok(sqlForm.includes('sql-playbook-tip'));
  assert.ok(sqlForm.includes('getSqlDimensionPlaybookTip'));
  assert.ok(sqlForm.includes('onScroll={closeDimTooltip}'));
  // Existing SQL card tooltip preserved
  assert.ok(sqlForm.includes('positive_signals'));

  assert.ok(oqForm.includes('oq-playbook-tip'));
  assert.ok(oqForm.includes('getOqDimensionPlaybookTip'));
  assert.ok(oqForm.includes('onScroll={closeDimTooltip}'));
  // Existing OQ card tooltip preserved
  assert.ok(oqForm.includes('View Evidence Details and AI Guidance'));
});

test('Lead Qualification Edge Function embeds MQL/SQL/OQ Playbook Rubrics, evidenceName/definition lookup, and temperature 0.0', () => {
  const edgeSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/lead-qualification/index.ts'),
    'utf8'
  );
  assert.ok(edgeSrc.includes('export const MQL_PLAYBOOK_PROMPT_RUBRIC'));
  assert.ok(edgeSrc.includes('export const SQL_PLAYBOOK_PROMPT_RUBRIC'));
  assert.ok(edgeSrc.includes('export const OQ_PLAYBOOK_PROMPT_RUBRIC'));
  assert.ok(edgeSrc.includes('def?.evidenceName || def?.name'));
  assert.ok(edgeSrc.includes('def?.definition || def?.question'));

  const tempZeroCount = (edgeSrc.match(/temperature:\s*0\.0/g) || []).length;
  assert.ok(tempZeroCount >= 3, `Expected temperature: 0.0 across MQL, SQL, and OQ, found ${tempZeroCount}`);
});

test('applyMqlPlaybookGuardrails reconciles dimension scores, enforces CR001/CR002, and produces reproducible scores', () => {
  const { applyMqlPlaybookGuardrails } = loadLeadQualificationExports();

  const strongResult = applyMqlPlaybookGuardrails(
    {
      qualification_status: 'Qualified MQL',
      qualification_score: 62, // AI under-reported overall
      confidence_score: 90,
      dimension_scores: { fit: 60, intent: 90, engagement: 88, timing: 85 }, // Fit disagrees with evidence avg (90)
      reasoning: {
        evidence_evaluations: [
          { evidence_id: 'fit_industry_match', dimension: 'fit', score: 92, matched_type: 'positive' },
          { evidence_id: 'fit_role_authority', dimension: 'fit', score: 88, matched_type: 'positive' },
          { evidence_id: 'intent_high_value_action', dimension: 'intent', score: 90, matched_type: 'positive' },
          { evidence_id: 'eng_discovery_call', dimension: 'engagement', score: 88, matched_type: 'positive' },
          { evidence_id: 'timing_trigger', dimension: 'timing', score: 85, matched_type: 'positive' }
        ]
      }
    },
    [{ evidence_id: 'fit_industry_match', evidence_value: 'B2B SaaS VP Operations in target ICP' }]
  );

  assert.equal(strongResult.dimension_scores.fit, 90);
  assert.ok(strongResult.qualification_score >= 85);
  assert.equal(strongResult.qualification_status, 'Highly Qualified MQL');

  // Reproducibility check
  const repeat = applyMqlPlaybookGuardrails(
    JSON.parse(JSON.stringify({
      qualification_status: 'Qualified MQL',
      qualification_score: 62,
      confidence_score: 90,
      dimension_scores: { fit: 60, intent: 90, engagement: 88, timing: 85 },
      reasoning: {
        evidence_evaluations: [
          { evidence_id: 'fit_industry_match', dimension: 'fit', score: 92, matched_type: 'positive' },
          { evidence_id: 'fit_role_authority', dimension: 'fit', score: 88, matched_type: 'positive' },
          { evidence_id: 'intent_high_value_action', dimension: 'intent', score: 90, matched_type: 'positive' },
          { evidence_id: 'eng_discovery_call', dimension: 'engagement', score: 88, matched_type: 'positive' },
          { evidence_id: 'timing_trigger', dimension: 'timing', score: 85, matched_type: 'positive' }
        ]
      }
    })),
    [{ evidence_id: 'fit_industry_match', evidence_value: 'B2B SaaS VP Operations in target ICP' }]
  );
  assert.equal(repeat.qualification_score, strongResult.qualification_score);

  // CR001: Negative industry fit forces Disqualified
  const industryBlocked = applyMqlPlaybookGuardrails(
    {
      qualification_status: 'Qualified MQL',
      qualification_score: 80,
      confidence_score: 80,
      dimension_scores: { fit: 75, intent: 90, engagement: 85, timing: 80 },
      reasoning: {
        evidence_evaluations: [
          { evidence_id: 'fit_industry_match', dimension: 'fit', score: 15, matched_type: 'negative' },
          { evidence_id: 'fit_role_authority', dimension: 'fit', score: 95, matched_type: 'positive' }
        ]
      }
    },
    [{ evidence_id: 'fit_industry_match', evidence_value: 'Local B2C bakery outside target ICP' }]
  );
  assert.equal(industryBlocked.qualification_status, 'Disqualified');

  // CR002: Intent < 30 caps status at Marketing Nurture
  const lowIntent = applyMqlPlaybookGuardrails(
    {
      qualification_status: 'Qualified MQL',
      qualification_score: 75,
      confidence_score: 75,
      dimension_scores: { fit: 95, intent: 22, engagement: 80, timing: 80 },
      reasoning: { evidence_evaluations: [] }
    },
    [{ evidence_id: 'fit_industry_match', evidence_value: 'Target Enterprise Tech' }]
  );
  assert.equal(lowIntent.qualification_status, 'Marketing Nurture');
});

test('applySqlPlaybookGuardrails maps Relationship Strength, enforces ±8 reconciliation, and guards CG001', () => {
  const { normalizeSqlDimCode, applySqlPlaybookGuardrails } = loadLeadQualificationExports();

  assert.equal(normalizeSqlDimCode('Relationship Strength'), 'stakeholderAlignment');

  const baseDims = [
    'Business Problem Validation',
    'Business Value & Financial Impact',
    'Metrics & Success Criteria',
    'Solution Alignment & Technical Fit',
    'Stakeholder Alignment & Champion',
    'Decision Criteria & Evaluation Process',
    'Buying Process & Governance',
    'Opportunity Momentum & Urgency',
    'Commercial Readiness & Budget',
    'Competitive Position & Differentiation'
  ];

  const strongEv = baseDims.map((name, i) => ({
    evidence_id: `ev_${i}`,
    dimension_name: name,
    evidence_name: `${name} Evidence`
  }));

  const strongRes = applySqlPlaybookGuardrails(
    {
      qualification_summary: { confidence_score: 88 },
      critical_gates: [],
      dimension_assessments: baseDims.map((name) => ({
        dimension_name: name,
        score: 70, // diverges by >8 pts from evidence signal_score 90
        confidence: 85
      })),
      evidence_assessments: strongEv.map((ev) => ({
        evidence_object_id: ev.evidence_id,
        signal_score: 90,
        matched_type: 'positive'
      })),
      explainability: { decision_reasoning: 'Verified by CFO and VP Ops.' }
    },
    strongEv
  );

  // Reconciled from 70 -> 90 because |70 - 90| = 20 > 8
  assert.equal(strongRes.qualification_summary.overall_score, 90);
  assert.equal(strongRes.qualification_summary.qualification_status, 'SQL_Qualified');
  assert.equal(strongRes.sql_promotion_recommendation.should_promote, true);

  // CG001 failure when Business Problem evidence drops to 40
  const weakBpRes = applySqlPlaybookGuardrails(
    {
      qualification_summary: { confidence_score: 85 },
      critical_gates: [],
      dimension_assessments: baseDims.map((name) => ({
        dimension_name: name,
        score: name.includes('Problem') ? 40 : 88,
        confidence: 85
      })),
      evidence_assessments: strongEv.map((ev) => ({
        evidence_object_id: ev.evidence_id,
        signal_score: ev.dimension_name.includes('Problem') ? 40 : 88,
        matched_type: ev.dimension_name.includes('Problem') ? 'negative' : 'positive'
      }))
    },
    strongEv
  );
  assert.equal(weakBpRes.qualification_summary.qualification_status, 'Needs_Nurturing');
  assert.ok(weakBpRes.qualification_summary.confidence_score <= 40);
  assert.equal(weakBpRes.sql_promotion_recommendation.should_promote, false);
});

test('applyOqPlaybookGuardrails modulates Validation Strength and enforces OQ02 >= 70 & OQ03 >= 70 gates', () => {
  const { applyOqPlaybookGuardrails } = loadLeadQualificationExports();

  const oqCodes = ['OQ01', 'OQ02', 'OQ03', 'OQ04', 'OQ05', 'OQ06', 'OQ07', 'OQ08', 'OQ09', 'OQ10'];
  const evDefs = oqCodes.map((code) => ({
    evidence_id: `EV_${code}_01`,
    dimension_code: code,
    dimension_name: code,
    question_text: `Evidence for ${code}`
  }));

  // 1. Unverified evidence is capped <= 72 while verified/customer_confirmed positive unlocks >= 78
  const strengthCheck = applyOqPlaybookGuardrails(
    {
      qualification_summary: { confidence_score: 85 },
      dimension_assessments: oqCodes.map((code) => ({ dimension_code: code, score: 85, confidence: 85 })),
      evidence_assessments: evDefs.map((ev) => ({
        evidence_object_id: ev.evidence_id,
        signal_score: 92,
        matched_type: 'positive'
      }))
    },
    evDefs,
    new Map([
      ['EV_OQ01_01', { answer_value: 'Seller guess about initiative', evidence_source: 'Sales Rep Inferred', evidence_strength: 'unverified' }],
      ['EV_OQ02_01', { answer_value: 'VP Ops validated $200k annual cost', evidence_source: 'Customer Stakeholder', evidence_strength: 'customer_confirmed' }],
      ['EV_OQ03_01', { answer_value: 'InfoSec & API architecture approved', evidence_source: 'Official Documentation', evidence_strength: 'verified' }],
      ...oqCodes.slice(3).map((c) => [`EV_${c}_01`, { answer_value: 'Confirmed by buyer', evidence_source: 'Customer Stakeholder', evidence_strength: 'verified' }] as const)
    ])
  );

  const oq01Ev = strengthCheck.evidence_assessments.find((e: any) => e.evidence_object_id === 'EV_OQ01_01');
  const oq02Ev = strengthCheck.evidence_assessments.find((e: any) => e.evidence_object_id === 'EV_OQ02_01');
  const oq03Ev = strengthCheck.evidence_assessments.find((e: any) => e.evidence_object_id === 'EV_OQ03_01');

  assert.ok(oq01Ev.signal_score <= 72, `Unverified must stay <= 72, got ${oq01Ev.signal_score}`);
  assert.ok(oq02Ev.signal_score >= 75, `Customer confirmed must reach >= 75, got ${oq02Ev.signal_score}`);
  assert.ok(oq03Ev.signal_score >= 78, `Verified positive must reach >= 78, got ${oq03Ev.signal_score}`);
  assert.equal(strengthCheck.qualification_summary.qualification_status, 'QUALIFIED');

  // 2. High overall score (> 80) MUST NOT achieve QUALIFIED if OQ02 gate (< 70) fails
  const oq02GateFail = applyOqPlaybookGuardrails(
    {
      qualification_summary: { confidence_score: 88, qualification_status: 'QUALIFIED' },
      dimension_assessments: oqCodes.map((code) => ({
        dimension_code: code,
        score: code === 'OQ02' ? 62 : 90,
        confidence: 88
      })),
      evidence_assessments: evDefs.map((ev) => ({
        evidence_object_id: ev.evidence_id,
        signal_score: ev.dimension_code === 'OQ02' ? 62 : 90,
        matched_type: ev.dimension_code === 'OQ02' ? 'neutral' : 'positive'
      }))
    },
    evDefs,
    Object.fromEntries(oqCodes.map((c) => [`EV_${c}_01`, { answer_value: 'Recorded finding', evidence_source: 'Customer Stakeholder', evidence_strength: 'customer_confirmed' }]))
  );

  assert.ok(oq02GateFail.qualification_summary.overall_score >= 80);
  assert.equal(oq02GateFail.qualification_summary.qualification_status, 'CONDITIONALLY_QUALIFIED');
});
