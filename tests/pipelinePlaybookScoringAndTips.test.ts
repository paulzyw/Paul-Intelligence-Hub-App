import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import * as esbuild from 'esbuild';
import { PipelineConfigService } from '../src/apps/revos/pipeline/services/PipelineConfigService';

let cachedModuleExports: any = null;

function loadPipelineAssessmentExports() {
  if (cachedModuleExports) return cachedModuleExports;
  const edgePath = path.resolve(process.cwd(), 'supabase/functions/pipeline-assessment/index.ts');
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
        return { GoogleGenAI: class {}, Type: {} };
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
  cachedModuleExports = sandbox.module.exports;
  return cachedModuleExports;
}

test('PipelineConfigService provides complete PA1-PA8 Dimension Playbook Tips', () => {
  const tipsMap = PipelineConfigService.getDimensionPlaybookTips();
  const dims = PipelineConfigService.getCanonicalPADFDimensions();
  assert.equal(dims.length, 8);

  for (const dim of dims) {
    const tip = tipsMap[dim.id];
    assert.ok(tip, `Missing Playbook tip for ${dim.id}`);
    assert.equal(tip.dimensionId, dim.id);
    assert.equal(tip.shortCode, dim.shortCode);
    assert.ok(tip.headline.length >= 12);
    assert.ok(Array.isArray(tip.howToImprove) && tip.howToImprove.length === 3);
    assert.ok(tip.scoreMultiplierTip.includes('Confirmed'));
    assert.equal(PipelineConfigService.getDimensionPlaybookTip(dim.shortCode).dimensionId, dim.id);
  }

  assert.match(tipsMap.PA1_Customer_Value_and_Urgency.criticalGateNote || '', /-12 pt/);
  assert.match(tipsMap.PA2_Buying_Center_and_Influence.criticalGateNote || '', /-15 pt/);
});

test('PipelineAssessmentForm renders portaled Dimension Playbook Tip on horizontal tab hover while leaving card tooltip intact', () => {
  const formSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/pipeline/components/PipelineAssessmentForm.tsx'),
    'utf8'
  );

  assert.ok(formSrc.includes("from 'react-dom'"));
  assert.ok(formSrc.includes('createPortal'));
  assert.ok(formSrc.includes('dimensionPlaybookTips'));
  assert.ok(formSrc.includes('scheduleDimTooltip'));
  assert.ok(formSrc.includes('closeDimTooltip'));
  assert.ok(formSrc.includes('padf-playbook-tip-'));
  assert.ok(formSrc.includes('How to Improve {dimMeta.shortCode} Score'));
  assert.ok(formSrc.includes('pointer-events-none'));
  // Existing card tooltip controls remain intact
  assert.ok(formSrc.includes('Inspect KB definition and validation guidance'));
  assert.ok(formSrc.includes('Strong Indicators'));
});

test('Deterministic Playbook scoring rewards quantified customer evidence, preserves reproducibility, and enforces safety guardrails', () => {
  const { calculateEvidenceItemScore, calculateDeterministicAssessment } = loadPipelineAssessmentExports();

  const weakQualitative = {
    evidence_object_id: 'EV_PA1_002',
    dimension_code: 'PA1_Customer_Value_and_Urgency',
    evidence_statement: 'Customer has operational delays in reporting.',
    source_type: 'ES06_Sales_Representative_Input',
    evidence_confidence: 70,
    customer_confirmed: false
  };

  const quantifiedPlaybookAnswer = {
    evidence_object_id: 'EV_PA1_002',
    dimension_code: 'PA1_Customer_Value_and_Urgency',
    evidence_statement: 'Manual reconciliation costs $200k every year in operations.',
    source_type: 'ES03_Customer_Meeting_Notes',
    evidence_confidence: 85,
    customer_confirmed: false
  };

  const execValidatedQuantified = {
    evidence_object_id: 'EV_PA1_002',
    dimension_code: 'PA1_Customer_Value_and_Urgency',
    evidence_statement: 'VP of Operations validated manual workflows cost $200k every year in operations with a 35% productivity loss.',
    source_type: 'ES01_Customer_Executive_Conversation',
    evidence_confidence: 95,
    customer_confirmed: true
  };

  const weakScore = calculateEvidenceItemScore(weakQualitative);
  const quantifiedScore = calculateEvidenceItemScore(quantifiedPlaybookAnswer);
  const validatedScore = calculateEvidenceItemScore(execValidatedQuantified);

  assert.ok(
    quantifiedScore >= weakScore + 25,
    `Quantified Playbook evidence (${quantifiedScore}) must materially beat qualitative assumption (${weakScore})`
  );
  assert.ok(validatedScore >= 90, `Executive-validated quantified impact must reach >= 90, got ${validatedScore}`);

  // Reproducibility check: identical input yields identical score
  assert.equal(calculateEvidenceItemScore(execValidatedQuantified), validatedScore);

  // Negated quantified text must stay low (< 45)
  const negatedQuantified = calculateEvidenceItemScore({
    evidence_object_id: 'EV_PA1_002',
    dimension_code: 'PA1_Customer_Value_and_Urgency',
    evidence_statement: 'Customer has not quantified the $200k operational cost yet.',
    source_type: 'ES03_Customer_Meeting_Notes',
    evidence_confidence: 50,
    customer_confirmed: false
  });
  assert.ok(negatedQuantified < 45, `Negated statement must remain low (<45), got ${negatedQuantified}`);

  // Cleared blocker positive phrase must not trigger negative 'blocker' trap
  const clearedBlocker = calculateEvidenceItemScore({
    evidence_object_id: 'EV_PA8_003',
    dimension_code: 'PA8_Deal_Momentum_Risk_and_Closeability',
    evidence_statement: 'Zero critical blockers: all technical, legal, executive, and financial gates cleared.',
    source_type: 'ES01_Customer_Executive_Conversation',
    evidence_confidence: 95,
    customer_confirmed: true
  });
  assert.ok(clearedBlocker >= 90, `Cleared blockers must score >= 90, got ${clearedBlocker}`);

  // Unconfirmed ES06 Seller Assumption with numbers stays capped <= 72
  const unconfirmedSellerNumbers = calculateEvidenceItemScore({
    evidence_object_id: 'EV_PA1_002',
    dimension_code: 'PA1_Customer_Value_and_Urgency',
    evidence_statement: 'Estimated $200k annual cost saving.',
    source_type: 'ES06_Sales_Representative_Input',
    evidence_confidence: 95,
    customer_confirmed: false
  });
  assert.ok(
    unconfirmedSellerNumbers <= 72,
    `Unconfirmed ES06 assumption must be capped <= 72, got ${unconfirmedSellerNumbers}`
  );

  // Dimension + Winability check: upgrading PA1 from qualitative to quantified lifts PA1 & Winability materially
  const detWeak = calculateDeterministicAssessment([weakQualitative]);
  const detStrong = calculateDeterministicAssessment([execValidatedQuantified]);
  const pa1Weak = detWeak.dimensionResults.find((d: any) => d.dimension_code.startsWith('PA1'));
  const pa1Strong = detStrong.dimensionResults.find((d: any) => d.dimension_code.startsWith('PA1'));

  assert.ok(pa1Weak.score < 50);
  assert.ok(pa1Strong.score >= 90);
  assert.ok(
    detStrong.riskAdjustedWinability > detWeak.riskAdjustedWinability + 15,
    `Expected substantial Risk-Adjusted Winability gain (${detWeak.riskAdjustedWinability} -> ${detStrong.riskAdjustedWinability})`
  );
  assert.match(pa1Weak.improvement_direction, /\$|percentages|Cost of Inaction/i);
});

test('Strategic & Evidence Audit Gemini prompts embed PA1-PA8 Playbook Rubric', () => {
  const edgeSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/pipeline-assessment/index.ts'),
    'utf8'
  );
  assert.ok(edgeSrc.includes('PA_PLAYBOOK_PROMPT_RUBRIC'));
  assert.ok(edgeSrc.includes('=== PA1–PA8 PLAYBOOK SCORING & IMPROVEMENT RUBRIC ==='));
  assert.ok(edgeSrc.includes('$200k/year'));
  assert.ok(edgeSrc.includes('tailored specifically to the PA1–PA8 Playbook actions'));
});
