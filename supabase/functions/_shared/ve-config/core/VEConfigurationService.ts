import { VEConfigurationCache } from './VEConfigurationCache.ts';
import { VEConfigurationResolver } from './VEConfigurationResolver.ts';
import { validateVEConfigurations } from './VEConfigurationValidator.ts';
import { findManifestEntry, normalizeVEConfig, resolveCanonicalConfigKey } from './normalizer.ts';
import type {
  VEAIContextPackage,
  VEBusinessSector,
  VECanonicalValueDriver,
  VEConfigCanonicalKey,
  VEConfigRegistryMap,
  VEConfigurationPackage,
  VEConfigurationRequest,
  VEDimensionDefinition,
  VEManifest,
  VENormalizedConfig,
  VEProjectClassificationInput,
  VEResolvedClassification,
  VERevenueMotionCategory,
  VESolutionDomain,
  VEValidationReport,
  VEValueDriverFamily
} from './types.ts';

export class VEConfigurationService {
  private readonly manifest: VEManifest;
  private readonly rawRegistry: VEConfigRegistryMap;
  private readonly actualHashes?: Partial<Record<VEConfigCanonicalKey, string>>;
  private readonly cache = new VEConfigurationCache();
  private readonly normalizedMap = new Map<VEConfigCanonicalKey, VENormalizedConfig>();
  private readonly resolver: VEConfigurationResolver;

  constructor(
    manifest: VEManifest,
    rawRegistry: VEConfigRegistryMap,
    actualHashes?: Partial<Record<VEConfigCanonicalKey, string>>
  ) {
    this.manifest = manifest;
    this.rawRegistry = rawRegistry;
    this.actualHashes = actualHashes;

    for (const entry of manifest.configurations) {
      const raw = rawRegistry[entry.canonical_key];
      if (!raw) continue;
      const normalized = normalizeVEConfig(raw, entry);
      this.normalizedMap.set(entry.canonical_key, normalized);
      this.cache.setConfig(entry.canonical_key, normalized);
    }

    this.resolver = new VEConfigurationResolver(this.manifest, this.normalizedMap);
  }

  getManifest(): VEManifest {
    return this.manifest;
  }

  getConfig<TBody = Record<string, unknown>>(
    configIdOrKey: string
  ): VENormalizedConfig<TBody> {
    const canonical = resolveCanonicalConfigKey(configIdOrKey);
    if (!canonical) {
      throw new Error(`CONFIG_INVALID: Unknown configuration identifier "${configIdOrKey}".`);
    }
    const cached = this.cache.getConfig<TBody>(canonical);
    if (cached) return cached;

    const raw = this.rawRegistry[canonical];
    if (!raw) {
      throw new Error(`CONFIG_INVALID: Configuration "${canonical}" is not loaded.`);
    }
    const entry = findManifestEntry(this.manifest, canonical);
    const normalized = normalizeVEConfig(raw, entry);
    this.cache.setConfig(canonical, normalized);
    return normalized as VENormalizedConfig<TBody>;
  }

  getTaxonomy<TBody = Record<string, unknown>>(configId: string): VENormalizedConfig<TBody> {
    const cfg = this.getConfig<TBody>(configId);
    if (cfg.metadata.config_type !== 'taxonomy') {
      throw new Error(`CONFIG_INVALID: "${configId}" is not a taxonomy configuration.`);
    }
    return cfg;
  }

  getIntelligence<TBody = Record<string, unknown>>(
    configId: string,
    classification?: VEProjectClassificationInput
  ): VENormalizedConfig<TBody> | Record<string, unknown> {
    const canonical = resolveCanonicalConfigKey(configId);
    if (!canonical) {
      throw new Error(`CONFIG_INVALID: Unknown intelligence config "${configId}".`);
    }
    if (!classification) {
      return this.getConfig<TBody>(canonical);
    }
    switch (canonical) {
      case 'segment_intelligence':
        return {
          metadata: this.getConfig(canonical).metadata,
          profile: this.resolver.resolveSegmentIntelligence(classification.customer_business_segment_id)
        };
      case 'revenue_motion_intelligence':
        return {
          metadata: this.getConfig(canonical).metadata,
          ...this.resolver.resolveRevenueMotionIntelligence(
            classification.solution_engagement_motion_id,
            classification.customer_growth_motion_id
          )
        };
      case 'solution_category_intelligence':
        return {
          metadata: this.getConfig(canonical).metadata,
          profile: this.resolver.resolveSolutionCategoryIntelligence(classification.solution_category_id)
        };
      default:
        return this.getConfig<TBody>(canonical);
    }
  }

  getMethodology<TBody = Record<string, unknown>>(configId: string): VENormalizedConfig<TBody> {
    return this.getConfig<TBody>(configId);
  }

  getFinancialRules(): VENormalizedConfig<Record<string, unknown>> {
    return this.getConfig('financial_calculation_rules');
  }

  getOutputTemplate<TBody = Record<string, unknown>>(templateId: string): VENormalizedConfig<TBody> {
    const cfg = this.getConfig<TBody>(templateId);
    if (cfg.metadata.config_type !== 'output') {
      throw new Error(`CONFIG_INVALID: "${templateId}" is not an output template configuration.`);
    }
    return cfg;
  }

  getRuntimePackage(request: VEConfigurationRequest): VEConfigurationPackage {
    const cacheKey = JSON.stringify({
      ve_project_id: request.ve_project_id ?? null,
      stage: request.stage ?? 'initial_context',
      classification: request.classification,
      dims: request.selected_dimension_ids ?? [],
      drivers: request.selected_value_driver_ids ?? [],
      include_output_templates: Boolean(request.include_output_templates)
    });
    const cached = this.cache.getPackage(cacheKey);
    if (cached) return cached;

    const pkg = this.resolver.assembleRuntimePackage(request);
    this.cache.setPackage(cacheKey, pkg);
    return pkg;
  }

  buildAIContextPackage(
    taskKey: string,
    classificationInput: VEProjectClassificationInput,
    options?: {
      selected_dimension_ids?: string[];
      selected_value_driver_ids?: string[];
      task_payload?: Record<string, unknown>;
    }
  ): VEAIContextPackage {
    return this.resolver.buildAIContextPackage(taskKey, classificationInput, options);
  }

  resolveClassification(input: VEProjectClassificationInput): VEResolvedClassification {
    return this.resolver.resolveClassification(input);
  }

  listBusinessSectors(): VEBusinessSector[] {
    return this.resolver.listBusinessSectors();
  }

  listRevenueMotions(): {
    solution_engagement_motions: VERevenueMotionCategory[];
    customer_growth_motions: VERevenueMotionCategory[];
  } {
    return this.resolver.listRevenueMotions();
  }

  listSolutionDomains(): VESolutionDomain[] {
    return this.resolver.listSolutionDomains();
  }

  listDimensions(dimensionIds?: string[]): VEDimensionDefinition[] {
    return this.resolver.listDimensions(dimensionIds);
  }

  listValueDriverFamilies(): VEValueDriverFamily[] {
    return this.resolver.listValueDriverFamilies();
  }

  listValueDrivers(filter?: {
    driverIds?: string[];
    familyId?: string;
    dimensionId?: string;
    benefitTypeId?: string;
  }): VECanonicalValueDriver[] {
    return this.resolver.listValueDrivers(filter);
  }

  getFinancialRulesSummary() {
    return this.resolver.getFinancialRulesSummary();
  }

  getBusinessCaseSections() {
    return this.resolver.getBusinessCaseSections();
  }

  validateAll(force = false): VEValidationReport {
    if (!force) {
      const cached = this.cache.getValidationReport();
      if (cached) return cached;
    }
    const report = validateVEConfigurations(this.manifest, this.rawRegistry, this.actualHashes);
    this.cache.setValidationReport(report);
    return report;
  }

  assertValid(): VEValidationReport {
    const report = this.validateAll();
    if (!report.valid) {
      const summary = report.issues
        .filter((i) => i.severity === 'error')
        .map((i) => `[${i.code}] ${i.message}`)
        .join(' | ');
      throw new Error(`CONFIG_INVALID: ${summary}`);
    }
    return report;
  }

  getCacheStats() {
    return this.cache.stats();
  }

  clearCache(): void {
    this.cache.clear();
    for (const [k, v] of this.normalizedMap.entries()) {
      this.cache.setConfig(k, v);
    }
  }
}
