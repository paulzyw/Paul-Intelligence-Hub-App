import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  VEConfigurationService,
  VE_CONFIG_REGISTRY,
  VE_MANIFEST,
  getVEConfigurationService,
  resolveCanonicalConfigKey,
  validateVEConfigurations
} from '../src/apps/revos/value-engineering/config';
import { getVEConfigurationService as getEdgeVEConfigurationService } from '../supabase/functions/_shared/ve-config/index.ts';

const SRC_CONFIG_DIR = path.resolve(process.cwd(), 'src/config/value-engineering');
const EDGE_CONFIG_DATA_DIR = path.resolve(
  process.cwd(),
  'supabase/functions/_shared/ve-config/data'
);
const SRC_CORE_DIR = path.resolve(process.cwd(), 'src/apps/revos/value-engineering/config');
const EDGE_CORE_DIR = path.resolve(process.cwd(), 'supabase/functions/_shared/ve-config/core');

function collectRelativeFiles(rootDir: string, current = rootDir): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
    const full = path.join(current, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectRelativeFiles(rootDir, full));
    } else {
      out.push(path.relative(rootDir, full).replace(/\\/g, '/'));
    }
  }
  return out.sort();
}

function sha256File(filePath: string): string {
  const raw = fs.readFileSync(filePath, 'utf8');
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

test('All 13 JSON configs, manifest, and 7 JSON schemas parse cleanly and match manifest SHA-256 hashes', () => {
  assert.equal(VE_MANIFEST.configurations.length, 13);
  assert.equal(VE_MANIFEST.schemas.length, 7);

  for (const schemaRel of VE_MANIFEST.schemas) {
    const schemaPath = path.join(SRC_CONFIG_DIR, schemaRel);
    assert.ok(fs.existsSync(schemaPath), `Missing schema ${schemaRel}`);
    const parsedSchema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
    assert.ok(parsedSchema.$schema, `Schema ${schemaRel} missing $schema`);
  }

  for (const entry of VE_MANIFEST.configurations) {
    const absPath = path.join(SRC_CONFIG_DIR, entry.file_path);
    assert.ok(fs.existsSync(absPath), `Missing config file ${entry.file_path}`);
    const rawText = fs.readFileSync(absPath, 'utf8');
    const parsed = JSON.parse(rawText);
    assert.ok(parsed && typeof parsed === 'object');

    const actualHash = crypto.createHash('sha256').update(rawText, 'utf8').digest('hex');
    assert.equal(
      actualHash,
      entry.sha256,
      `Checksum mismatch for ${entry.file_path} against manifest.json`
    );
  }
});

test('Edge Function mirror directory is in exact byte-for-byte parity with src/config/value-engineering and core TS logic', () => {
  const srcFiles = collectRelativeFiles(SRC_CONFIG_DIR);
  const edgeFiles = collectRelativeFiles(EDGE_CONFIG_DATA_DIR);
  assert.deepEqual(edgeFiles, srcFiles);

  for (const rel of srcFiles) {
    const srcHash = sha256File(path.join(SRC_CONFIG_DIR, rel));
    const edgeHash = sha256File(path.join(EDGE_CONFIG_DATA_DIR, rel));
    assert.equal(edgeHash, srcHash, `Mirror drift detected for data/${rel}`);
  }

  const pureCoreModules = [
    'types.ts',
    'normalizer.ts',
    'VEConfigurationCache.ts',
    'VEConfigurationValidator.ts',
    'VEConfigurationResolver.ts',
    'VEConfigurationService.ts'
  ];

  for (const mod of pureCoreModules) {
    const srcText = fs.readFileSync(path.join(SRC_CORE_DIR, mod), 'utf8');
    const edgeText = fs.readFileSync(path.join(EDGE_CORE_DIR, mod), 'utf8');
    const edgeNormalized = edgeText.replace(/(from\s+['"])(\.\/[^'"]+)\.ts(['"])/g, '$1$2$3');
    assert.equal(edgeNormalized, srcText, `Edge core module drift detected for ${mod}`);
  }
});

test('Frozen V1 baseline counts and 3-level cross-config validation succeed with zero errors across both frontend and Edge loaders', () => {
  const actualHashes: Record<string, string> = {};
  for (const entry of VE_MANIFEST.configurations) {
    actualHashes[entry.canonical_key] = sha256File(path.join(SRC_CONFIG_DIR, entry.file_path));
  }

  const serviceWithHashes = new VEConfigurationService(VE_MANIFEST, VE_CONFIG_REGISTRY, actualHashes);
  const report = serviceWithHashes.assertValid();
  assert.equal(report.valid, true);
  assert.equal(report.configs_checked, 13);
  assert.equal(report.error_count, 0);

  const frontendSvc = getVEConfigurationService();
  const edgeSvc = getEdgeVEConfigurationService();
  assert.equal(edgeSvc.assertValid().valid, true);

  // Verify exact frozen V1 baseline counts
  const sectors = frontendSvc.listBusinessSectors();
  const segmentCount = sectors.reduce((acc, s) => acc + s.segments.length, 0);
  assert.equal(sectors.length, 12);
  assert.equal(segmentCount, 80);

  const motions = frontendSvc.listRevenueMotions();
  assert.equal(motions.solution_engagement_motions.length, 6);
  assert.equal(motions.customer_growth_motions.length, 4);

  const domains = frontendSvc.listSolutionDomains();
  const catCount = domains.reduce((acc, d) => acc + d.categories.length, 0);
  assert.equal(domains.length, 15);
  assert.equal(catCount, 66);

  assert.equal(frontendSvc.listDimensions().length, 8);
  assert.equal(frontendSvc.listValueDriverFamilies().length, 6);
  assert.equal(frontendSvc.listValueDrivers().length, 29);

  const finSummary = frontendSvc.getFinancialRulesSummary();
  assert.equal(finSummary.benefit_types.length, 11);
  assert.equal(finSummary.calculation_methods.length, 15);
  assert.equal(finSummary.metric_definitions.length, 10);

  assert.equal(frontendSvc.getBusinessCaseSections().length, 13);
});

test('Metadata normalizer resolves all three header styles and ID aliases consistently', () => {
  const svc = getVEConfigurationService();

  // Pattern 1: root.config_id + content wrapper
  const fcrA = svc.getConfig('financial_calculation_rules');
  const fcrB = svc.getConfig('VE_FINANCIAL_CALCULATION_RULES');
  assert.equal(fcrA.metadata.source_layout, 'content_wrapped');
  assert.equal(fcrA.metadata.source_id_path, 'root.config_id');
  assert.equal(fcrB.metadata.canonical_key, 'financial_calculation_rules');

  // Pattern 2: metadata.config_id + root body
  const vd = svc.getConfig('value_driver_configuration');
  assert.equal(vd.metadata.source_layout, 'root');
  assert.equal(vd.metadata.source_id_path, 'metadata.config_id');
  assert.equal(vd.metadata.config_id, 'VE_VALUE_DRIVER_CONFIGURATION');

  // Pattern 3: metadata.configuration_id + root body
  const rmi = svc.getConfig('VE_REVENUE_MOTION_INTELLIGENCE');
  assert.equal(rmi.metadata.source_layout, 'root');
  assert.equal(rmi.metadata.source_id_path, 'metadata.configuration_id');
  assert.equal(resolveCanonicalConfigKey('revenue-motion-intelligence'), 'revenue_motion_intelligence');
  assert.equal(resolveCanonicalConfigKey('nonexistent_config_key'), null);
  assert.equal(resolveCanonicalConfigKey('VE_REVENUE_MOTION_INTELLIGENCE'), 'revenue_motion_intelligence');
});

test('Resolver handles full classifications, not_yet_determined states, Domain derivation, RMI aliasing, and selective AI slicing', () => {
  const svc = getVEConfigurationService();
  svc.clearCache();

  // Scenario 1: Complete valid project context
  const pkg = svc.getRuntimePackage({
    ve_project_id: 'VE-TEST-001',
    stage: 'initial_context',
    classification: {
      customer_business_segment_id: 'CBS-EN-001',
      solution_engagement_motion_id: 'SEM-01',
      customer_growth_motion_id: 'CGM-01',
      solution_category_id: 'DA-06'
    }
  });

  assert.equal(pkg.resolved_classification.ready_for_discovery, true);
  assert.equal(pkg.resolved_classification.customer_business_segment.sector?.id, 'CBS-SEC-EN');
  assert.equal(pkg.resolved_classification.solution_category.domain?.id, 'SD-02');
  assert.equal(pkg.contextual_intelligence.segment_profile?.segment_id, 'CBS-EN-001');
  assert.equal(
    pkg.contextual_intelligence.solution_engagement_motion_profile?.motion_name,
    'Digital Solution Selling'
  );
  assert.equal(
    pkg.contextual_intelligence.customer_growth_motion_profile?.motion_name,
    'New Customer Acquisition'
  );
  assert.equal(pkg.contextual_intelligence.solution_category_profile?.category_id, 'DA-06');
  // Selective retrieval excludes financial/output blobs on initial_context stage
  assert.equal(pkg.financial_rules_summary, null);
  assert.equal(pkg.output_templates, null);

  // Runtime package caching hit verification
  const pkgCached = svc.getRuntimePackage({
    ve_project_id: 'VE-TEST-001',
    stage: 'initial_context',
    classification: {
      customer_business_segment_id: 'CBS-EN-001',
      solution_engagement_motion_id: 'SEM-01',
      customer_growth_motion_id: 'CGM-01',
      solution_category_id: 'DA-06'
    }
  });
  assert.equal(pkgCached.runtime_package_id, pkg.runtime_package_id);
  assert.ok(svc.getCacheStats().hits >= 1);

  // Scenario 2: not_yet_determined allowed without crashing
  const nydPkg = svc.getRuntimePackage({
    stage: 'initial_context',
    classification: {
      customer_business_segment_id: 'not_yet_determined',
      solution_engagement_motion_id: 'SEM-01',
      customer_growth_motion_id: 'not_yet_determined',
      solution_category_id: 'not_yet_determined'
    }
  });
  assert.equal(nydPkg.resolved_classification.ready_for_discovery, false);
  assert.deepEqual(nydPkg.resolved_classification.missing_classifications, [
    'customer_business_segment_id',
    'customer_growth_motion_id',
    'solution_category_id'
  ]);
  assert.equal(nydPkg.contextual_intelligence.segment_profile, null);
  assert.equal(nydPkg.contextual_intelligence.solution_category_profile, null);

  // Scenario 3: AI Context Package preserves strict evidence boundary & slices drivers
  const aiCtx = svc.buildAIContextPackage(
    'VE-AI-07',
    {
      customer_business_segment_id: 'CBS-EN-001',
      solution_engagement_motion_id: 'SEM-03',
      customer_growth_motion_id: 'CGM-02',
      solution_category_id: 'DA-06'
    },
    {
      selected_dimension_ids: ['VE-D01', 'VE-D02'],
      selected_value_driver_ids: ['VD-OP-001', 'VD-CO-001']
    }
  );
  assert.equal(aiCtx.evidence_boundary.general_intelligence_is_not_customer_evidence, true);
  assert.equal(aiCtx.evidence_boundary.ai_cannot_perform_authoritative_financial_math, true);
  assert.equal(aiCtx.methodology_context.dimensions.length, 2);
  assert.equal(aiCtx.methodology_context.value_drivers.length, 2);

  // Scenario 4: Unknown taxonomy identifier is rejected
  assert.throws(
    () =>
      svc.resolveClassification({
        customer_business_segment_id: 'INVALID-SEG-999'
      }),
    /VALIDATION_ERROR/
  );
});

test('Validator flags checksum tampering, broken cross-references, and violated business rules', () => {
  const tamperedRegistry = structuredClone(VE_CONFIG_REGISTRY);
  const bct = tamperedRegistry.business_case_template as Record<string, Record<string, unknown>>;
  bct.metadata.financial_recalculation_enabled = true;

  const vd = tamperedRegistry.value_driver_configuration as {
    framework: {
      canonical_value_driver_count: number;
      value_driver_families: Array<{ value_drivers: Array<{ primary_ve_dimensions: string[] }> }>;
    };
  };
  vd.framework.canonical_value_driver_count = 24;
  vd.framework.value_driver_families[0].value_drivers[0].primary_ve_dimensions.push('VE-D99');

  const badReport = validateVEConfigurations(VE_MANIFEST, tamperedRegistry);
  assert.equal(badReport.valid, false);
  const codes = new Set(badReport.issues.map((i) => i.code));
  assert.ok(codes.has('BCT_INDEPENDENT_RECALC_FORBIDDEN'));
  assert.ok(codes.has('VD_METADATA_COUNT_MISMATCH'));
  assert.ok(codes.has('VD_UNKNOWN_DIMENSION_REF'));
});
