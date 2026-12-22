import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  formatAuthoritativeMoney,
  formatAuthoritativePayback,
  formatAuthoritativePercent,
  getBcStatusPresentation,
  getBvaConfidenceTextClass
} from '../src/apps/revos/pipeline/components/bci/bciFormatters';

const ROOT = process.cwd();

test('Phase 4 Formatters: display-only authoritative formatting without missing-value fabrication', () => {
  assert.equal(formatAuthoritativeMoney(null, 'USD'), 'Unavailable');
  assert.equal(formatAuthoritativeMoney(undefined, 'USD'), 'Unavailable');
  assert.equal(formatAuthoritativeMoney(Number.NaN, 'USD'), 'Unavailable');
  assert.equal(formatAuthoritativeMoney(250000, 'USD'), '$250,000');

  assert.equal(formatAuthoritativePercent(null), 'Unavailable');
  assert.equal(formatAuthoritativePercent(145.67), '145.7%');

  assert.equal(formatAuthoritativePayback(undefined), 'Unavailable');
  assert.equal(formatAuthoritativePayback(14), '14 mos');
  assert.equal(formatAuthoritativePayback(1), '1 mo');

  assert.equal(getBcStatusPresentation('approved').label, 'Approved');
  assert.equal(getBcStatusPresentation('in_review').label, 'In Review');
  assert.equal(getBcStatusPresentation('draft').label, 'Draft');
  assert.equal(getBcStatusPresentation('archived').label, 'Archived');

  assert.match(getBvaConfidenceTextClass('High'), /emerald/);
  assert.match(getBvaConfidenceTextClass('Medium'), /amber/);
  assert.match(getBvaConfidenceTextClass('Low'), /red/);
});

test('Phase 4 Workspace Placement: BusinessCaseIntelligenceSection mounted strictly between SWOT Factor Matrix and PipelineForm', () => {
  const workspaceSource = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/pipeline/components/opportunity-to-pipeline.tsx'),
    'utf8'
  );

  const swotIdx = workspaceSource.indexOf('SWOT Factor Matrix');
  const bciIdx = workspaceSource.indexOf('<BusinessCaseIntelligenceSection');
  const formIdx = workspaceSource.indexOf('<PipelineForm');

  assert.ok(swotIdx > 0, 'SWOT Factor Matrix must exist in opportunity-to-pipeline.tsx');
  assert.ok(bciIdx > 0, 'BusinessCaseIntelligenceSection must be mounted in opportunity-to-pipeline.tsx');
  assert.ok(formIdx > 0, 'PipelineForm must exist in opportunity-to-pipeline.tsx');
  assert.ok(swotIdx < bciIdx, 'BusinessCaseIntelligenceSection must come AFTER SWOT Factor Matrix');
  assert.ok(bciIdx < formIdx, 'BusinessCaseIntelligenceSection must come BEFORE PipelineForm');
});

test('Phase 4 Section Architecture: foldable header, 3 top tabs with .custom-scrollbar-horizontal-neutral, PIPE-006 gate, and read-only customer scope', () => {
  const sectionSrc = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/pipeline/components/BusinessCaseIntelligenceSection.tsx'),
    'utf8'
  );
  const setupSrc = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/pipeline/components/bci/BciLinkSetupTab.tsx'),
    'utf8'
  );
  const previewSrc = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/pipeline/components/bci/BciIntelligencePreviewTab.tsx'),
    'utf8'
  );
  const alignmentSrc = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/pipeline/components/bci/BciAlignmentProvenanceTab.tsx'),
    'utf8'
  );

  // Foldable & EFME gating
  assert.ok(sectionSrc.includes('useFeatureAccess(\'PIPE-006\')'), 'Section must gate via PIPE-006');
  assert.ok(sectionSrc.includes('aria-expanded={expanded}'), 'Section header must be foldable');
  assert.ok(
    sectionSrc.includes('overflow-x-auto custom-scrollbar-horizontal-neutral'),
    'Top horizontal nav tab bar must apply .custom-scrollbar-horizontal-neutral'
  );

  // 3 Confirmed Sub-tabs
  assert.ok(sectionSrc.includes('Link & Mode Setup'));
  assert.ok(sectionSrc.includes('Business Case Intelligence'));
  assert.ok(sectionSrc.includes('Alignment & Provenance'));

  // Setup tab: FeatureGate, Customer read-only, Standard Mode continuity, Selection/Extraction/Refresh
  assert.ok(setupSrc.includes('<FeatureGate featureId="PIPE-006"'));
  assert.ok(setupSrc.includes('Customer Scope (Read-Only):'));
  assert.ok(setupSrc.includes('Standard Pipeline Assessment'));
  assert.ok(setupSrc.includes('Extract Intelligence'));
  assert.ok(setupSrc.includes('Refresh Intelligence'));
  assert.ok(setupSrc.includes('Change Business Case'));

  // Preview tab: Authoritative Financial pinning + 7 domains
  assert.ok(previewSrc.includes('Pinned from VE Financial Calculation Run'));
  assert.ok(previewSrc.includes('Authoritative Financial Summary'));
  assert.ok(previewSrc.includes('Customer Business Problems'));
  assert.ok(previewSrc.includes('Primary Value Drivers'));
  assert.ok(previewSrc.includes('Stakeholder Value Mapping'));
  assert.ok(previewSrc.includes('Solution Alignment'));
  assert.ok(previewSrc.includes('Value Realization Readiness'));

  // Alignment & Provenance tab: Standard Mode message + BVA-01..06 + snapshots
  assert.ok(alignmentSrc.includes('Business Case Intelligence was not used in this assessment (Standard Mode)'));
  assert.ok(alignmentSrc.includes('Business Value Alignment (BVA-01 to BVA-06)'));
  assert.ok(alignmentSrc.includes('Source Provenance &amp; Immutable Snapshots'));
});

test('Phase 4 Types & Service Contracts: PipelineDataService exposes all 5 BCI methods & types/pipeline.ts exports BCI contracts', () => {
  const serviceSrc = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/pipeline/services/PipelineDataService.ts'),
    'utf8'
  );
  const typesSrc = fs.readFileSync(
    path.join(ROOT, 'src/apps/revos/types/pipeline.ts'),
    'utf8'
  );

  for (const methodName of [
    'listEligibleBusinessCases',
    'getBusinessCaseIntegration',
    'saveBusinessCaseSelection',
    'extractBusinessCaseIntelligence',
    'refreshBusinessCaseIntelligence'
  ]) {
    assert.ok(serviceSrc.includes(`static async ${methodName}(`), `PipelineDataService must define ${methodName}`);
  }

  for (const actionName of [
    'list-eligible-business-cases',
    'get-business-case-integration',
    'save-business-case-selection',
    'extract-business-case-intelligence',
    'refresh-business-case-intelligence'
  ]) {
    assert.ok(serviceSrc.includes(`'${actionName}'`), `PipelineDataService must invoke action '${actionName}'`);
  }

  for (const typeName of [
    'PipelineReasoningMode',
    'EligibleVeBusinessCaseItem',
    'BciAuthoritativeFinancialSummary',
    'BciExtractedIntelligence',
    'BciIntegrationRecord',
    'BciStalenessInfo',
    'BciBvaSummary',
    'BciProvenanceSummary',
    'PipelineBusinessCaseSnapshotRecord'
  ]) {
    assert.ok(typesSrc.includes(typeName), `types/pipeline.ts must export ${typeName}`);
  }
});
