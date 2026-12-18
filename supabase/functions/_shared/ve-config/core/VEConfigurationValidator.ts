import { normalizeVEConfig, resolveCanonicalConfigKey } from './normalizer.ts';
import type {
  VEBusinessSector,
  VECanonicalValueDriver,
  VEConfigCanonicalKey,
  VEManifest,
  VENormalizedConfig,
  VERevenueMotionCategory,
  VERevenueMotionProfile,
  VESegmentIntelligenceProfile,
  VESolutionDomain,
  VEValidationIssue,
  VEValidationReport,
  VEValueDriverFamily
} from './types.ts';

const SEMANTIC_VERSION_PATTERN = /^\d+\.\d+(?:\.\d+)?$/;
const ALLOWED_STATUSES = new Set(['draft', 'active', 'baseline_v1', 'deprecated']);

export function validateVEConfigurations(
  manifest: VEManifest,
  rawConfigs: Record<VEConfigCanonicalKey, Record<string, unknown>>,
  actualHashes?: Partial<Record<VEConfigCanonicalKey, string>>
): VEValidationReport {
  const issues: VEValidationIssue[] = [];
  const normalizedMap = new Map<VEConfigCanonicalKey, VENormalizedConfig>();

  const pushIssue = (issue: VEValidationIssue) => {
    issues.push(issue);
  };

  if (!manifest || !Array.isArray(manifest.configurations)) {
    pushIssue({
      level: 1,
      severity: 'error',
      code: 'MANIFEST_INVALID',
      message: 'VE configuration manifest is missing or malformed.'
    });
    return {
      valid: false,
      checked_at: new Date().toISOString(),
      configs_checked: 0,
      error_count: issues.length,
      warning_count: 0,
      issues
    };
  }

  if (manifest.configurations.length !== manifest.frozen_baseline.v1_config_count) {
    pushIssue({
      level: 1,
      severity: 'error',
      code: 'MANIFEST_COUNT_MISMATCH',
      message: `Manifest lists ${manifest.configurations.length} configs but frozen baseline requires ${manifest.frozen_baseline.v1_config_count}.`
    });
  }

  // Level 1: Common metadata, hash integrity, structural checks & unique IDs
  for (const entry of manifest.configurations) {
    const raw = rawConfigs[entry.canonical_key];
    if (!raw || typeof raw !== 'object') {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'CONFIG_MISSING',
        config_key: entry.canonical_key,
        message: `Configuration ${entry.canonical_key} (${entry.file_path}) is missing.`
      });
      continue;
    }

    if (actualHashes && actualHashes[entry.canonical_key]) {
      const actual = actualHashes[entry.canonical_key];
      if (actual !== entry.sha256) {
        pushIssue({
          level: 1,
          severity: 'error',
          code: 'CONFIG_CHECKSUM_MISMATCH',
          config_key: entry.canonical_key,
          message: `SHA-256 checksum mismatch for ${entry.file_path}: expected ${entry.sha256}, got ${actual}.`
        });
      }
    }

    const normalized = normalizeVEConfig(raw, entry);
    normalizedMap.set(entry.canonical_key, normalized);

    const { metadata } = normalized;
    if (!metadata.config_id) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'METADATA_ID_MISSING',
        config_key: entry.canonical_key,
        message: `Missing config_id/configuration_id in ${entry.canonical_key}.`
      });
    }
    if (!SEMANTIC_VERSION_PATTERN.test(metadata.version)) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'METADATA_VERSION_INVALID',
        config_key: entry.canonical_key,
        message: `Invalid version "${metadata.version}" in ${entry.canonical_key}.`
      });
    }
    if (!SEMANTIC_VERSION_PATTERN.test(metadata.schema_version)) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'METADATA_SCHEMA_VERSION_INVALID',
        config_key: entry.canonical_key,
        message: `Invalid schema_version "${metadata.schema_version}" in ${entry.canonical_key}.`
      });
    }
    if (!ALLOWED_STATUSES.has(metadata.status)) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'METADATA_STATUS_INVALID',
        config_key: entry.canonical_key,
        message: `Invalid status "${metadata.status}" in ${entry.canonical_key}.`
      });
    }
  }

  // Extract structured sets for Level 1/2/3 checks
  const cbsBody = normalizedMap.get('customer_business_segment')?.body as Record<string, unknown> | undefined;
  const rmBody = normalizedMap.get('revenue_motion')?.body as Record<string, unknown> | undefined;
  const scBody = normalizedMap.get('solution_category')?.body as Record<string, unknown> | undefined;
  const segIntBody = normalizedMap.get('segment_intelligence')?.body as Record<string, unknown> | undefined;
  const rmIntBody = normalizedMap.get('revenue_motion_intelligence')?.body as Record<string, unknown> | undefined;
  const scIntBody = normalizedMap.get('solution_category_intelligence')?.body as Record<string, unknown> | undefined;
  const vdBody = normalizedMap.get('value_driver_configuration')?.body as Record<string, unknown> | undefined;
  const vdfBody = normalizedMap.get('ve_dimensions_framework')?.body as Record<string, unknown> | undefined;
  const fcrBody = normalizedMap.get('financial_calculation_rules')?.body as Record<string, unknown> | undefined;
  const bctBody = normalizedMap.get('business_case_template')?.body as Record<string, unknown> | undefined;
  const fmtBody = normalizedMap.get('financial_model_template')?.body as Record<string, unknown> | undefined;
  const varBody = normalizedMap.get('ve_assessment_rules')?.body as Record<string, unknown> | undefined;
  const cdiBody = normalizedMap.get('cross_dimensional_intelligence')?.body as Record<string, unknown> | undefined;

  // 1. Customer Business Segment Taxonomy
  const cbsSegmentIds = new Set<string>();
  const cbsSectorIds = new Set<string>();
  if (cbsBody) {
    const sectors = (cbsBody.sectors ?? []) as VEBusinessSector[];
    if (sectors.length !== manifest.frozen_baseline.business_sectors) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'CBS_SECTOR_COUNT_MISMATCH',
        config_key: 'customer_business_segment',
        message: `Expected ${manifest.frozen_baseline.business_sectors} sectors, found ${sectors.length}.`
      });
    }
    for (const sector of sectors) {
      if (cbsSectorIds.has(sector.id)) {
        pushIssue({
          level: 1,
          severity: 'error',
          code: 'DUPLICATE_SECTOR_ID',
          config_key: 'customer_business_segment',
          message: `Duplicate sector id "${sector.id}".`
        });
      }
      cbsSectorIds.add(sector.id);
      for (const seg of sector.segments ?? []) {
        if (cbsSegmentIds.has(seg.id)) {
          pushIssue({
            level: 1,
            severity: 'error',
            code: 'DUPLICATE_SEGMENT_ID',
            config_key: 'customer_business_segment',
            message: `Duplicate segment id "${seg.id}".`
          });
        }
        cbsSegmentIds.add(seg.id);
      }
    }
    if (cbsSegmentIds.size !== manifest.frozen_baseline.customer_business_segments) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'CBS_SEGMENT_COUNT_MISMATCH',
        config_key: 'customer_business_segment',
        message: `Expected ${manifest.frozen_baseline.customer_business_segments} segments, found ${cbsSegmentIds.size}.`
      });
    }
  }

  // 2. Revenue Motion Taxonomy & Level 3 Independence Rule
  const semIds = new Set<string>();
  const cgmIds = new Set<string>();
  const semNameToId = new Map<string, string>();
  const cgmNameToId = new Map<string, string>();
  if (rmBody) {
    const arch = rmBody.architecture as Record<string, unknown> | undefined;
    const indep = arch?.independence_rule as Record<string, unknown> | undefined;
    if (indep?.dimensions_are_independent !== true) {
      pushIssue({
        level: 3,
        severity: 'error',
        code: 'RM_INDEPENDENCE_RULE_VIOLATED',
        config_key: 'revenue_motion',
        message: 'Revenue Motion dimensions (SEM and CGM) must remain strictly independent.'
      });
    }
    const dims = rmBody.dimensions as Record<string, { categories?: VERevenueMotionCategory[] }> | undefined;
    const semCats = dims?.solution_engagement_motion?.categories ?? [];
    const cgmCats = dims?.customer_growth_motion?.categories ?? [];
    for (const c of semCats) {
      if (semIds.has(c.id)) {
        pushIssue({ level: 1, severity: 'error', code: 'DUPLICATE_SEM_ID', config_key: 'revenue_motion', message: `Duplicate SEM id "${c.id}".` });
      }
      semIds.add(c.id);
      semNameToId.set(c.name.trim().toLowerCase(), c.id);
    }
    for (const c of cgmCats) {
      if (cgmIds.has(c.id)) {
        pushIssue({ level: 1, severity: 'error', code: 'DUPLICATE_CGM_ID', config_key: 'revenue_motion', message: `Duplicate CGM id "${c.id}".` });
      }
      cgmIds.add(c.id);
      cgmNameToId.set(c.name.trim().toLowerCase(), c.id);
    }
    if (semIds.size !== manifest.frozen_baseline.solution_engagement_motions) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'RM_SEM_COUNT_MISMATCH',
        config_key: 'revenue_motion',
        message: `Expected ${manifest.frozen_baseline.solution_engagement_motions} SEM categories, found ${semIds.size}.`
      });
    }
    if (cgmIds.size !== manifest.frozen_baseline.customer_growth_motions) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'RM_CGM_COUNT_MISMATCH',
        config_key: 'revenue_motion',
        message: `Expected ${manifest.frozen_baseline.customer_growth_motions} CGM categories, found ${cgmIds.size}.`
      });
    }
  }

  // 3. Solution Category Taxonomy (15 Domains / 66 Categories)
  const scDomainIds = new Set<string>();
  const scCategoryIds = new Set<string>();
  const scCategoryDomainMap = new Map<string, string>();
  if (scBody) {
    const taxonomy = scBody.taxonomy as Record<string, unknown> | undefined;
    const selectionRules = taxonomy?.selection_rules as Record<string, unknown> | undefined;
    if (selectionRules?.allow_user_to_independently_select_domain !== false) {
      pushIssue({
        level: 3,
        severity: 'error',
        code: 'SC_DOMAIN_INDEPENDENT_SELECTION_FORBIDDEN',
        config_key: 'solution_category',
        message: 'Solution Domain must be system-derived from Solution Category (allow_user_to_independently_select_domain must be false).'
      });
    }
    const domains = (scBody.solution_domains ?? []) as VESolutionDomain[];
    if (domains.length !== manifest.frozen_baseline.solution_domains) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'SC_DOMAIN_COUNT_MISMATCH',
        config_key: 'solution_category',
        message: `Expected ${manifest.frozen_baseline.solution_domains} solution domains, found ${domains.length}.`
      });
    }
    for (const d of domains) {
      if (scDomainIds.has(d.id)) {
        pushIssue({ level: 1, severity: 'error', code: 'DUPLICATE_DOMAIN_ID', config_key: 'solution_category', message: `Duplicate domain id "${d.id}".` });
      }
      scDomainIds.add(d.id);
      for (const cat of d.categories ?? []) {
        if (scCategoryIds.has(cat.id)) {
          pushIssue({ level: 1, severity: 'error', code: 'DUPLICATE_CATEGORY_ID', config_key: 'solution_category', message: `Duplicate solution category id "${cat.id}".` });
        }
        scCategoryIds.add(cat.id);
        scCategoryDomainMap.set(cat.id, d.id);
      }
    }
    if (scCategoryIds.size !== manifest.frozen_baseline.solution_categories) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'SC_CATEGORY_COUNT_MISMATCH',
        config_key: 'solution_category',
        message: `Expected ${manifest.frozen_baseline.solution_categories} solution categories, found ${scCategoryIds.size}.`
      });
    }
  }

  // 4. VE Dimensions Framework (8 Dimensions)
  const dimensionIds = new Set<string>();
  if (vdfBody) {
    const dims = (vdfBody.dimensions ?? []) as Array<{ dimension_id: string }>;
    if (dims.length !== manifest.frozen_baseline.ve_dimensions) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'VDF_DIMENSION_COUNT_MISMATCH',
        config_key: 've_dimensions_framework',
        message: `Expected ${manifest.frozen_baseline.ve_dimensions} VE dimensions, found ${dims.length}.`
      });
    }
    for (const dim of dims) {
      if (dimensionIds.has(dim.dimension_id)) {
        pushIssue({ level: 1, severity: 'error', code: 'DUPLICATE_DIMENSION_ID', config_key: 've_dimensions_framework', message: `Duplicate dimension_id "${dim.dimension_id}".` });
      }
      dimensionIds.add(dim.dimension_id);
    }
  }

  // 5. Financial Calculation Rules (11 Benefit Types, 15 Calc Methods, 10 Metrics)
  const benefitTypeIds = new Set<string>();
  const calcMethodIds = new Set<string>();
  const metricIds = new Set<string>();
  if (fcrBody) {
    const bts = (fcrBody.benefit_type_definitions ?? []) as Array<{ benefit_type_id: string }>;
    const cms = (fcrBody.calculation_method_catalogue ?? []) as Array<{ method_id: string }>;
    const mets = (fcrBody.financial_metric_definitions ?? []) as Array<{ metric_id: string }>;
    for (const b of bts) benefitTypeIds.add(b.benefit_type_id);
    for (const m of cms) calcMethodIds.add(m.method_id);
    for (const m of mets) metricIds.add(m.metric_id);

    if (benefitTypeIds.size !== manifest.frozen_baseline.benefit_types) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'FCR_BENEFIT_TYPE_COUNT_MISMATCH',
        config_key: 'financial_calculation_rules',
        message: `Expected ${manifest.frozen_baseline.benefit_types} benefit types, found ${benefitTypeIds.size}.`
      });
    }
    if (calcMethodIds.size !== manifest.frozen_baseline.calculation_methods) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'FCR_CALC_METHOD_COUNT_MISMATCH',
        config_key: 'financial_calculation_rules',
        message: `Expected ${manifest.frozen_baseline.calculation_methods} calculation methods, found ${calcMethodIds.size}.`
      });
    }
    if (metricIds.size !== manifest.frozen_baseline.financial_metrics) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'FCR_METRIC_COUNT_MISMATCH',
        config_key: 'financial_calculation_rules',
        message: `Expected ${manifest.frozen_baseline.financial_metrics} financial metrics, found ${metricIds.size}.`
      });
    }
  }

  // 6. Value Driver Configuration (6 Families / 29 Canonical Drivers) + Cross-Refs
  const valueDriverIds = new Set<string>();
  const allDrivers: VECanonicalValueDriver[] = [];
  if (vdBody) {
    const framework = vdBody.framework as Record<string, unknown> | undefined;
    const families = (framework?.value_driver_families ?? []) as VEValueDriverFamily[];
    if (framework?.canonical_value_driver_count !== manifest.frozen_baseline.canonical_value_drivers) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'VD_METADATA_COUNT_MISMATCH',
        config_key: 'value_driver_configuration',
        message: `framework.canonical_value_driver_count must equal ${manifest.frozen_baseline.canonical_value_drivers}.`
      });
    }
    if (framework?.custom_canonical_driver_creation_enabled !== false) {
      pushIssue({
        level: 3,
        severity: 'error',
        code: 'VD_CUSTOM_CANONICAL_FORBIDDEN',
        config_key: 'value_driver_configuration',
        message: 'Custom canonical value driver creation must be disabled in V1.'
      });
    }
    if (families.length !== manifest.frozen_baseline.value_driver_families) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'VD_FAMILY_COUNT_MISMATCH',
        config_key: 'value_driver_configuration',
        message: `Expected ${manifest.frozen_baseline.value_driver_families} value driver families, found ${families.length}.`
      });
    }
    for (const fam of families) {
      for (const drv of fam.value_drivers ?? []) {
        if (valueDriverIds.has(drv.value_driver_id)) {
          pushIssue({
            level: 1,
            severity: 'error',
            code: 'DUPLICATE_VALUE_DRIVER_ID',
            config_key: 'value_driver_configuration',
            message: `Duplicate value_driver_id "${drv.value_driver_id}".`
          });
        }
        valueDriverIds.add(drv.value_driver_id);
        allDrivers.push(drv);
      }
    }
    if (valueDriverIds.size !== manifest.frozen_baseline.canonical_value_drivers) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'VD_DRIVER_COUNT_MISMATCH',
        config_key: 'value_driver_configuration',
        message: `Expected ${manifest.frozen_baseline.canonical_value_drivers} canonical value drivers, found ${valueDriverIds.size}.`
      });
    }

    // Level 2 Cross-references from Value Drivers -> VE Dimensions, Benefit Types, and Overlap Drivers
    for (const drv of allDrivers) {
      for (const dimId of drv.primary_ve_dimensions ?? []) {
        if (!dimensionIds.has(dimId)) {
          pushIssue({
            level: 2,
            severity: 'error',
            code: 'VD_UNKNOWN_DIMENSION_REF',
            config_key: 'value_driver_configuration',
            message: `Value driver ${drv.value_driver_id} references unknown VE dimension "${dimId}".`
          });
        }
      }
      for (const btId of drv.potential_financial_benefit_types ?? []) {
        if (!benefitTypeIds.has(btId)) {
          pushIssue({
            level: 2,
            severity: 'error',
            code: 'VD_UNKNOWN_BENEFIT_TYPE_REF',
            config_key: 'value_driver_configuration',
            message: `Value driver ${drv.value_driver_id} references unknown benefit type "${btId}".`
          });
        }
      }
      for (const ovId of drv.typical_overlap_drivers ?? []) {
        if (!valueDriverIds.has(ovId)) {
          pushIssue({
            level: 2,
            severity: 'error',
            code: 'VD_UNKNOWN_OVERLAP_REF',
            config_key: 'value_driver_configuration',
            message: `Value driver ${drv.value_driver_id} references unknown overlap driver "${ovId}".`
          });
        }
      }
    }
  }

  // Level 2: Segment Intelligence <-> CBS Taxonomy parity
  if (segIntBody) {
    const profiles = (segIntBody.segment_profiles ?? []) as VESegmentIntelligenceProfile[];
    const intIds = new Set<string>();
    for (const p of profiles) {
      if (intIds.has(p.segment_id)) {
        pushIssue({
          level: 1,
          severity: 'error',
          code: 'DUPLICATE_SEGMENT_INTELLIGENCE_ID',
          config_key: 'segment_intelligence',
          message: `Duplicate segment intelligence profile "${p.segment_id}".`
        });
      }
      intIds.add(p.segment_id);
      if (!cbsSegmentIds.has(p.segment_id)) {
        pushIssue({
          level: 2,
          severity: 'error',
          code: 'ORPHAN_SEGMENT_INTELLIGENCE',
          config_key: 'segment_intelligence',
          message: `Segment intelligence "${p.segment_id}" does not exist in customer-business-segment taxonomy.`
        });
      }
    }
    for (const segId of cbsSegmentIds) {
      if (!intIds.has(segId)) {
        pushIssue({
          level: 2,
          severity: 'error',
          code: 'MISSING_SEGMENT_INTELLIGENCE',
          config_key: 'segment_intelligence',
          message: `Customer Business Segment "${segId}" has no segment intelligence profile.`
        });
      }
    }
  }

  // Level 2: Revenue Motion Intelligence <-> Revenue Motion Taxonomy parity
  if (rmIntBody) {
    const semIntel = ((rmIntBody.solution_engagement_motion_intelligence as Record<string, unknown> | undefined)?.profiles ?? []) as VERevenueMotionProfile[];
    const cgmIntel = ((rmIntBody.customer_growth_motion_intelligence as Record<string, unknown> | undefined)?.profiles ?? []) as VERevenueMotionProfile[];

    for (const nameKey of semNameToId.keys()) {
      const matched = semIntel.some((p) => p.motion_name.trim().toLowerCase() === nameKey);
      if (!matched) {
        pushIssue({
          level: 2,
          severity: 'error',
          code: 'MISSING_SEM_INTELLIGENCE',
          config_key: 'revenue_motion_intelligence',
          message: `Missing Solution Engagement Motion intelligence profile for "${nameKey}".`
        });
      }
    }
    for (const nameKey of cgmNameToId.keys()) {
      const matched = cgmIntel.some((p) => p.motion_name.trim().toLowerCase() === nameKey);
      if (!matched) {
        pushIssue({
          level: 2,
          severity: 'error',
          code: 'MISSING_CGM_INTELLIGENCE',
          config_key: 'revenue_motion_intelligence',
          message: `Missing Customer Growth Motion intelligence profile for "${nameKey}".`
        });
      }
    }
  }

  // Level 2: Solution Category Intelligence <-> Solution Category Taxonomy parity
  const normalizeDomainId = (domainId: string) =>
    domainId.trim().toUpperCase().replace(/^SD-?(\d+)$/, 'SD-$1');

  if (scIntBody) {
    const sciDomains = (scIntBody.solution_domains ?? []) as Array<{
      domain_id: string;
      categories: Array<{ category_id: string }>;
    }>;
    const sciCategoryIds = new Set<string>();
    for (const d of sciDomains) {
      const normalizedDomainId = normalizeDomainId(d.domain_id);
      if (!scDomainIds.has(normalizedDomainId)) {
        pushIssue({
          level: 2,
          severity: 'error',
          code: 'ORPHAN_SOLUTION_DOMAIN_INTELLIGENCE',
          config_key: 'solution_category_intelligence',
          message: `Solution domain intelligence "${d.domain_id}" does not exist in solution-category taxonomy.`
        });
      }
      for (const c of d.categories ?? []) {
        sciCategoryIds.add(c.category_id);
        const expectedDomain = scCategoryDomainMap.get(c.category_id);
        if (!expectedDomain) {
          pushIssue({
            level: 2,
            severity: 'error',
            code: 'ORPHAN_SOLUTION_CATEGORY_INTELLIGENCE',
            config_key: 'solution_category_intelligence',
            message: `Solution category intelligence "${c.category_id}" does not exist in solution-category taxonomy.`
          });
        } else if (expectedDomain !== normalizedDomainId) {
          pushIssue({
            level: 3,
            severity: 'error',
            code: 'SOLUTION_CATEGORY_DOMAIN_MISMATCH',
            config_key: 'solution_category_intelligence',
            message: `Category "${c.category_id}" mapped to domain "${d.domain_id}" in intelligence, but belongs to "${expectedDomain}" in taxonomy.`
          });
        }
      }
    }
    for (const catId of scCategoryIds) {
      if (!sciCategoryIds.has(catId)) {
        pushIssue({
          level: 2,
          severity: 'error',
          code: 'MISSING_SOLUTION_CATEGORY_INTELLIGENCE',
          config_key: 'solution_category_intelligence',
          message: `Solution category "${catId}" has no solution-category intelligence profile.`
        });
      }
    }
  }

  // Level 2: Dependencies between loaded configurations
  for (const [key, config] of normalizedMap.entries()) {
    for (const depKey of config.metadata.dependencies) {
      const resolved = resolveCanonicalConfigKey(depKey);
      if (!resolved || !normalizedMap.has(resolved)) {
        pushIssue({
          level: 2,
          severity: 'error',
          code: 'UNRESOLVED_CONFIG_DEPENDENCY',
          config_key: key,
          message: `Configuration "${key}" depends on "${depKey}", which could not be resolved.`
        });
      }
    }
  }

  // Level 1 & 3: Output Templates & Methodology Presence
  if (bctBody) {
    const sections = (bctBody.document_sections ?? []) as Array<{ section_id: string }>;
    if (sections.length !== manifest.frozen_baseline.business_case_sections) {
      pushIssue({
        level: 1,
        severity: 'error',
        code: 'BCT_SECTION_COUNT_MISMATCH',
        config_key: 'business_case_template',
        message: `Expected ${manifest.frozen_baseline.business_case_sections} business case sections, found ${sections.length}.`
      });
    }
    const rawBct = rawConfigs.business_case_template;
    const rawMeta = (rawBct?.metadata ?? {}) as Record<string, unknown>;
    if (rawMeta.financial_recalculation_enabled !== false) {
      pushIssue({
        level: 3,
        severity: 'error',
        code: 'BCT_INDEPENDENT_RECALC_FORBIDDEN',
        config_key: 'business_case_template',
        message: 'Business Case Template must have financial_recalculation_enabled set to false.'
      });
    }
  }

  if (fmtBody) {
    for (const reqSection of ['template_definition', 'dashboard_definition', 'export_definition', 'ai_reasoning_boundary']) {
      if (!fmtBody[reqSection]) {
        pushIssue({
          level: 1,
          severity: 'error',
          code: 'FMT_SECTION_MISSING',
          config_key: 'financial_model_template',
          message: `Financial Model Template missing required section "${reqSection}".`
        });
      }
    }
  }

  if (varBody) {
    for (const reqKey of ['assessment_methodology', 'evidence_governance', 'assessment_lifecycle', 'workshop_integration', 'assessment_readiness_framework']) {
      if (!varBody[reqKey]) {
        pushIssue({
          level: 1,
          severity: 'error',
          code: 'VAR_SECTION_MISSING',
          config_key: 've_assessment_rules',
          message: `VE Assessment Rules missing required section "${reqKey}".`
        });
      }
    }
  }

  if (cdiBody) {
    for (const reqKey of ['intelligence_dimensions', 'cross_dimensional_relationships', 'contextual_intelligence_assembly', 'project_context_profile']) {
      if (!cdiBody[reqKey]) {
        pushIssue({
          level: 1,
          severity: 'error',
          code: 'CDI_SECTION_MISSING',
          config_key: 'cross_dimensional_intelligence',
          message: `Cross-Dimensional Intelligence missing required section "${reqKey}".`
        });
      }
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  return {
    valid: errorCount === 0,
    checked_at: new Date().toISOString(),
    configs_checked: normalizedMap.size,
    error_count: errorCount,
    warning_count: warningCount,
    issues
  };
}
