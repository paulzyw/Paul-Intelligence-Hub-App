import type {
  NotYetDeterminedToken,
  VEAIContextPackage,
  VEBenefitTypeDefinition,
  VEBusinessCaseSectionTemplate,
  VEBusinessSector,
  VEBusinessSegment,
  VECalculationMethodDefinition,
  VECanonicalValueDriver,
  VEConfigCanonicalKey,
  VEConfigurationPackage,
  VEConfigurationRequest,
  VEDimensionDefinition,
  VEFinancialMetricDefinition,
  VEManifest,
  VENormalizedConfig,
  VEProjectClassificationInput,
  VEResolvedClassification,
  VERevenueMotionCategory,
  VERevenueMotionProfile,
  VESegmentIntelligenceProfile,
  VESolutionCategory,
  VESolutionCategoryIntelligenceProfile,
  VESolutionDomain,
  VEValueDriverFamily
} from './types.ts';

const NYD_VALUES = new Set<string>(['not_yet_determined', 'not_yet_classified']);

const isNotYetDetermined = (val?: string | null): val is NotYetDeterminedToken =>
  Boolean(val && NYD_VALUES.has(val));

export class VEConfigurationResolver {
  private readonly manifest: VEManifest;
  private readonly configs: Map<VEConfigCanonicalKey, VENormalizedConfig>;

  private readonly sectorById = new Map<string, VEBusinessSector>();
  private readonly segmentById = new Map<string, { sector: VEBusinessSector; segment: VEBusinessSegment }>();
  private readonly segmentIntelById = new Map<string, VESegmentIntelligenceProfile>();

  private readonly semById = new Map<string, VERevenueMotionCategory>();
  private readonly cgmById = new Map<string, VERevenueMotionCategory>();
  private readonly semIntelById = new Map<string, VERevenueMotionProfile>();
  private readonly cgmIntelById = new Map<string, VERevenueMotionProfile>();

  private readonly domainById = new Map<string, VESolutionDomain>();
  private readonly categoryById = new Map<string, { domain: VESolutionDomain; category: VESolutionCategory }>();
  private readonly categoryIntelById = new Map<string, VESolutionCategoryIntelligenceProfile>();

  private readonly dimensionById = new Map<string, VEDimensionDefinition>();
  private readonly valueDriverById = new Map<string, VECanonicalValueDriver>();
  private readonly valueDriverFamilies: VEValueDriverFamily[] = [];

  constructor(
    manifest: VEManifest,
    normalizedConfigs: Map<VEConfigCanonicalKey, VENormalizedConfig>
  ) {
    this.manifest = manifest;
    this.configs = normalizedConfigs;
    this.buildIndexes();
  }

  private buildIndexes(): void {
    const cbsBody = this.configs.get('customer_business_segment')?.body as Record<string, unknown> | undefined;
    if (cbsBody) {
      const sectors = (cbsBody.sectors ?? []) as VEBusinessSector[];
      for (const sector of sectors) {
        this.sectorById.set(sector.id, sector);
        for (const seg of sector.segments ?? []) {
          this.segmentById.set(seg.id, { sector, segment: seg });
        }
      }
    }

    const segIntBody = this.configs.get('segment_intelligence')?.body as Record<string, unknown> | undefined;
    if (segIntBody) {
      const profiles = (segIntBody.segment_profiles ?? []) as VESegmentIntelligenceProfile[];
      for (const profile of profiles) {
        this.segmentIntelById.set(profile.segment_id, profile);
      }
    }

    const rmBody = this.configs.get('revenue_motion')?.body as Record<string, unknown> | undefined;
    const semByName = new Map<string, VERevenueMotionCategory>();
    const cgmByName = new Map<string, VERevenueMotionCategory>();
    if (rmBody) {
      const dims = rmBody.dimensions as Record<string, { categories?: VERevenueMotionCategory[] }> | undefined;
      for (const cat of dims?.solution_engagement_motion?.categories ?? []) {
        this.semById.set(cat.id, cat);
        semByName.set(cat.name.trim().toLowerCase(), cat);
      }
      for (const cat of dims?.customer_growth_motion?.categories ?? []) {
        this.cgmById.set(cat.id, cat);
        cgmByName.set(cat.name.trim().toLowerCase(), cat);
      }
    }

    const rmiBody = this.configs.get('revenue_motion_intelligence')?.body as Record<string, unknown> | undefined;
    if (rmiBody) {
      const semProfiles = ((rmiBody.solution_engagement_motion_intelligence as Record<string, unknown> | undefined)?.profiles ?? []) as VERevenueMotionProfile[];
      for (const p of semProfiles) {
        this.semIntelById.set(p.motion_id, p);
        this.semIntelById.set(p.profile_id, p);
        const match = semByName.get(p.motion_name.trim().toLowerCase());
        if (match) {
          this.semIntelById.set(match.id, p);
        }
      }
      const cgmProfiles = ((rmiBody.customer_growth_motion_intelligence as Record<string, unknown> | undefined)?.profiles ?? []) as VERevenueMotionProfile[];
      for (const p of cgmProfiles) {
        this.cgmIntelById.set(p.motion_id, p);
        this.cgmIntelById.set(p.profile_id, p);
        const match = cgmByName.get(p.motion_name.trim().toLowerCase());
        if (match) {
          this.cgmIntelById.set(match.id, p);
        }
      }
    }

    const scBody = this.configs.get('solution_category')?.body as Record<string, unknown> | undefined;
    if (scBody) {
      const domains = (scBody.solution_domains ?? []) as VESolutionDomain[];
      for (const d of domains) {
        this.domainById.set(d.id, d);
        for (const c of d.categories ?? []) {
          this.categoryById.set(c.id, { domain: d, category: c });
        }
      }
    }

    const sciBody = this.configs.get('solution_category_intelligence')?.body as Record<string, unknown> | undefined;
    if (sciBody) {
      const domains = (sciBody.solution_domains ?? []) as Array<{
        domain_id: string;
        domain_name: string;
        categories: VESolutionCategoryIntelligenceProfile[];
      }>;
      for (const d of domains) {
        const canonicalDomainId = d.domain_id.trim().toUpperCase().replace(/^SD-?(\d+)$/, 'SD-$1');
        for (const c of d.categories ?? []) {
          this.categoryIntelById.set(c.category_id, {
            ...c,
            domain_id: canonicalDomainId,
            domain_name: d.domain_name
          });
        }
      }
    }

    const vdfBody = this.configs.get('ve_dimensions_framework')?.body as Record<string, unknown> | undefined;
    if (vdfBody) {
      const dims = (vdfBody.dimensions ?? []) as VEDimensionDefinition[];
      for (const dim of dims) {
        this.dimensionById.set(dim.dimension_id, dim);
      }
    }

    const vdBody = this.configs.get('value_driver_configuration')?.body as Record<string, unknown> | undefined;
    if (vdBody) {
      const framework = vdBody.framework as { value_driver_families?: VEValueDriverFamily[] } | undefined;
      for (const fam of framework?.value_driver_families ?? []) {
        const enrichedDrivers = (fam.value_drivers ?? []).map((d) => ({
          ...d,
          family_id: fam.family_id,
          family_name: fam.family_name
        }));
        this.valueDriverFamilies.push({
          ...fam,
          value_drivers: enrichedDrivers
        });
        for (const d of enrichedDrivers) {
          this.valueDriverById.set(d.value_driver_id, d);
        }
      }
    }
  }

  listBusinessSectors(): VEBusinessSector[] {
    return Array.from(this.sectorById.values());
  }

  listRevenueMotions(): {
    solution_engagement_motions: VERevenueMotionCategory[];
    customer_growth_motions: VERevenueMotionCategory[];
  } {
    return {
      solution_engagement_motions: Array.from(this.semById.values()),
      customer_growth_motions: Array.from(this.cgmById.values())
    };
  }

  listSolutionDomains(): VESolutionDomain[] {
    return Array.from(this.domainById.values());
  }

  listDimensions(dimensionIds?: string[]): VEDimensionDefinition[] {
    if (!dimensionIds || dimensionIds.length === 0) {
      return Array.from(this.dimensionById.values());
    }
    return dimensionIds
      .map((id) => this.dimensionById.get(id))
      .filter((d): d is VEDimensionDefinition => Boolean(d));
  }

  listValueDriverFamilies(): VEValueDriverFamily[] {
    return this.valueDriverFamilies;
  }

  listValueDrivers(filter?: {
    driverIds?: string[];
    familyId?: string;
    dimensionId?: string;
    benefitTypeId?: string;
  }): VECanonicalValueDriver[] {
    let drivers = Array.from(this.valueDriverById.values());
    if (filter?.driverIds && filter.driverIds.length > 0) {
      const set = new Set(filter.driverIds);
      drivers = drivers.filter((d) => set.has(d.value_driver_id));
    }
    if (filter?.familyId) {
      drivers = drivers.filter((d) => d.family_id === filter.familyId);
    }
    if (filter?.dimensionId) {
      drivers = drivers.filter((d) =>
        (d.primary_ve_dimensions ?? []).includes(filter.dimensionId!)
      );
    }
    if (filter?.benefitTypeId) {
      drivers = drivers.filter((d) =>
        (d.potential_financial_benefit_types ?? []).includes(filter.benefitTypeId!)
      );
    }
    return drivers;
  }

  resolveClassification(input: VEProjectClassificationInput): VEResolvedClassification {
    const missing: string[] = [];

    const segId = input.customer_business_segment_id;
    let segResult: VEResolvedClassification['customer_business_segment'];
    if (!segId || isNotYetDetermined(segId)) {
      segResult = {
        status: isNotYetDetermined(segId) ? segId : 'not_yet_determined',
        secondary_segments: []
      };
      missing.push('customer_business_segment_id');
    } else {
      const hit = this.segmentById.get(segId);
      if (!hit) {
        throw new Error(`VALIDATION_ERROR: Unknown customer_business_segment_id "${segId}".`);
      }
      const { segments: _omit, ...sectorMeta } = hit.sector;
      segResult = {
        status: 'determined',
        sector: sectorMeta,
        segment: hit.segment,
        secondary_segments: []
      };
    }

    for (const secSegId of input.secondary_segment_ids ?? []) {
      const hit = this.segmentById.get(secSegId);
      if (!hit) {
        throw new Error(`VALIDATION_ERROR: Unknown secondary customer_business_segment_id "${secSegId}".`);
      }
      segResult.secondary_segments.push({
        sector_id: hit.sector.id,
        sector_name: hit.sector.name,
        segment: hit.segment
      });
    }

    const semId = input.solution_engagement_motion_id;
    let semStatus: 'determined' | NotYetDeterminedToken = 'not_yet_determined';
    let semCat: VERevenueMotionCategory | undefined;
    if (!semId || isNotYetDetermined(semId)) {
      semStatus = isNotYetDetermined(semId) ? semId : 'not_yet_determined';
      missing.push('solution_engagement_motion_id');
    } else {
      semCat = this.semById.get(semId);
      if (!semCat) {
        throw new Error(`VALIDATION_ERROR: Unknown solution_engagement_motion_id "${semId}".`);
      }
      semStatus = 'determined';
    }

    const cgmId = input.customer_growth_motion_id;
    let cgmStatus: 'determined' | NotYetDeterminedToken = 'not_yet_determined';
    let cgmCat: VERevenueMotionCategory | undefined;
    if (!cgmId || isNotYetDetermined(cgmId)) {
      cgmStatus = isNotYetDetermined(cgmId) ? cgmId : 'not_yet_determined';
      missing.push('customer_growth_motion_id');
    } else {
      cgmCat = this.cgmById.get(cgmId);
      if (!cgmCat) {
        throw new Error(`VALIDATION_ERROR: Unknown customer_growth_motion_id "${cgmId}".`);
      }
      cgmStatus = 'determined';
    }

    const scId = input.solution_category_id;
    let scResult: VEResolvedClassification['solution_category'];
    if (!scId || isNotYetDetermined(scId)) {
      scResult = {
        status: isNotYetDetermined(scId) ? scId : 'not_yet_determined',
        secondary_categories: []
      };
      missing.push('solution_category_id');
    } else {
      const hit = this.categoryById.get(scId);
      if (!hit) {
        throw new Error(`VALIDATION_ERROR: Unknown solution_category_id "${scId}".`);
      }
      const { categories: _omit, ...domainMeta } = hit.domain;
      scResult = {
        status: 'determined',
        domain: domainMeta,
        category: hit.category,
        secondary_categories: []
      };
    }

    for (const secCatId of input.secondary_solution_category_ids ?? []) {
      const hit = this.categoryById.get(secCatId);
      if (!hit) {
        throw new Error(`VALIDATION_ERROR: Unknown secondary solution_category_id "${secCatId}".`);
      }
      scResult.secondary_categories.push({
        domain_id: hit.domain.id,
        domain_name: hit.domain.name,
        category: hit.category
      });
    }

    return {
      customer_business_segment: segResult,
      revenue_motion: {
        solution_engagement_motion_status: semStatus,
        solution_engagement_motion: semCat,
        customer_growth_motion_status: cgmStatus,
        customer_growth_motion: cgmCat
      },
      solution_category: scResult,
      missing_classifications: missing,
      ready_for_discovery:
        segResult.status === 'determined' &&
        scResult.status === 'determined'
    };
  }

  resolveSegmentIntelligence(segmentId?: string | null): VESegmentIntelligenceProfile | null {
    if (!segmentId || isNotYetDetermined(segmentId)) return null;
    return this.segmentIntelById.get(segmentId) ?? null;
  }

  resolveRevenueMotionIntelligence(
    semId?: string | null,
    cgmId?: string | null
  ): {
    semProfile: VERevenueMotionProfile | null;
    cgmProfile: VERevenueMotionProfile | null;
  } {
    return {
      semProfile: semId && !isNotYetDetermined(semId) ? this.semIntelById.get(semId) ?? null : null,
      cgmProfile: cgmId && !isNotYetDetermined(cgmId) ? this.cgmIntelById.get(cgmId) ?? null : null
    };
  }

  resolveSolutionCategoryIntelligence(
    categoryId?: string | null
  ): VESolutionCategoryIntelligenceProfile | null {
    if (!categoryId || isNotYetDetermined(categoryId)) return null;
    return this.categoryIntelById.get(categoryId) ?? null;
  }

  getFinancialRulesSummary(): {
    conventions: Record<string, unknown>;
    benefit_types: VEBenefitTypeDefinition[];
    calculation_methods: VECalculationMethodDefinition[];
    metric_definitions: VEFinancialMetricDefinition[];
  } {
    const fcrBody = this.configs.get('financial_calculation_rules')?.body as Record<string, unknown>;
    return {
      conventions: (fcrBody.financial_model_conventions ?? {}) as Record<string, unknown>,
      benefit_types: (fcrBody.benefit_type_definitions ?? []) as VEBenefitTypeDefinition[],
      calculation_methods: (fcrBody.calculation_method_catalogue ?? []) as VECalculationMethodDefinition[],
      metric_definitions: (fcrBody.financial_metric_definitions ?? []) as VEFinancialMetricDefinition[]
    };
  }

  getBusinessCaseSections(): VEBusinessCaseSectionTemplate[] {
    const bctBody = this.configs.get('business_case_template')?.body as Record<string, unknown>;
    return (bctBody.document_sections ?? []) as VEBusinessCaseSectionTemplate[];
  }

  assembleRuntimePackage(request: VEConfigurationRequest): VEConfigurationPackage {
    const stage = request.stage ?? 'initial_context';
    const resolved = this.resolveClassification(request.classification);

    const requiredKeys = new Set<VEConfigCanonicalKey>([
      'customer_business_segment',
      'revenue_motion',
      'solution_category'
    ]);

    if (stage === 'initial_context' || stage === 'solution_definition' || stage === 'discovery' || stage === 'assessment') {
      requiredKeys.add('segment_intelligence');
      requiredKeys.add('revenue_motion_intelligence');
      requiredKeys.add('solution_category_intelligence');
      requiredKeys.add('cross_dimensional_intelligence');
    }
    if (stage === 'discovery' || stage === 'assessment' || stage === 'value_drivers') {
      requiredKeys.add('ve_assessment_rules');
      requiredKeys.add('ve_dimensions_framework');
    }
    if (stage === 'value_drivers' || stage === 'financial' || stage === 'business_case') {
      requiredKeys.add('value_driver_configuration');
    }
    if (stage === 'financial' || stage === 'business_case' || stage === 'realization') {
      requiredKeys.add('financial_calculation_rules');
    }
    if (stage === 'business_case' || request.include_output_templates) {
      requiredKeys.add('business_case_template');
      requiredKeys.add('financial_model_template');
    }

    const configuration_versions: Partial<Record<VEConfigCanonicalKey, string>> = {};
    const configuration_hashes: Partial<Record<VEConfigCanonicalKey, string>> = {};
    for (const key of requiredKeys) {
      const cfg = this.configs.get(key);
      if (cfg) {
        configuration_versions[key] = cfg.metadata.version;
        if (cfg.metadata.sha256) configuration_hashes[key] = cfg.metadata.sha256;
      }
    }

    const segmentProfile = this.resolveSegmentIntelligence(request.classification.customer_business_segment_id);
    const secondarySegmentProfiles = (request.classification.secondary_segment_ids ?? [])
      .map((id) => this.resolveSegmentIntelligence(id))
      .filter((p): p is VESegmentIntelligenceProfile => Boolean(p));

    const { semProfile, cgmProfile } = this.resolveRevenueMotionIntelligence(
      request.classification.solution_engagement_motion_id,
      request.classification.customer_growth_motion_id
    );

    const categoryProfile = this.resolveSolutionCategoryIntelligence(request.classification.solution_category_id);
    const secondaryCategoryProfiles = (request.classification.secondary_solution_category_ids ?? [])
      .map((id) => this.resolveSolutionCategoryIntelligence(id))
      .filter((p): p is VESolutionCategoryIntelligenceProfile => Boolean(p));

    const cdiBody = this.configs.get('cross_dimensional_intelligence')?.body as Record<string, unknown> | undefined;
    const varBody = this.configs.get('ve_assessment_rules')?.body as Record<string, unknown> | undefined;

    const includeFinancial =
      stage === 'financial' || stage === 'business_case' || stage === 'realization';
    const finSummary = includeFinancial ? this.getFinancialRulesSummary() : null;

    const pkgSeed = JSON.stringify({
      stage,
      classification: request.classification,
      dims: request.selected_dimension_ids ?? [],
      drivers: request.selected_value_driver_ids ?? [],
      versions: configuration_versions
    });
    let hashNum = 2166136261;
    for (let i = 0; i < pkgSeed.length; i++) {
      hashNum ^= pkgSeed.charCodeAt(i);
      hashNum = Math.imul(hashNum, 16777619);
    }
    const shortId = (hashNum >>> 0).toString(16).padStart(8, '0').toUpperCase();

    return {
      runtime_package_id: `VE-RP-${shortId}`,
      ve_project_id: request.ve_project_id ?? null,
      manifest_version: this.manifest.manifest_version,
      configuration_versions,
      configuration_hashes,
      resolved_classification: resolved,
      contextual_intelligence: {
        segment_profile: segmentProfile,
        secondary_segment_profiles: secondarySegmentProfiles,
        solution_engagement_motion_profile: semProfile,
        customer_growth_motion_profile: cgmProfile,
        solution_category_profile: categoryProfile,
        secondary_solution_category_profiles: secondaryCategoryProfiles,
        cross_dimensional_guidance: cdiBody
          ? {
              contextual_intelligence_assembly: cdiBody.contextual_intelligence_assembly,
              ambiguity_and_conflict_management: cdiBody.ambiguity_and_conflict_management,
              ve_dimension_recommendation: cdiBody.ve_dimension_recommendation
            }
          : null
      },
      methodology_slices: {
        dimensions:
          stage === 'discovery' || stage === 'assessment' || stage === 'value_drivers' || stage === 'business_case'
            ? this.listDimensions(request.selected_dimension_ids)
            : [],
        value_drivers:
          stage === 'value_drivers' || stage === 'financial' || stage === 'business_case'
            ? this.listValueDrivers({ driverIds: request.selected_value_driver_ids })
            : [],
        assessment_rules_summary:
          (stage === 'discovery' || stage === 'assessment') && varBody
            ? {
                evidence_governance: varBody.evidence_governance,
                assessment_readiness_framework: varBody.assessment_readiness_framework
              }
            : null
      },
      financial_rules_summary: finSummary
        ? {
            conventions: finSummary.conventions,
            benefit_types: finSummary.benefit_types,
            metric_definitions: finSummary.metric_definitions
          }
        : null,
      output_templates:
        stage === 'business_case' || request.include_output_templates
          ? {
              business_case_sections: this.getBusinessCaseSections(),
              financial_model_template: this.configs.get('financial_model_template')?.body ?? {}
            }
          : null,
      created_at: new Date().toISOString()
    };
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
    const stageMap: Record<string, VEConfigurationRequest['stage']> = {
      'VE-AI-01': 'initial_context',
      'VE-AI-02': 'discovery',
      'VE-AI-03': 'assessment',
      'VE-AI-04': 'assessment',
      'VE-AI-05': 'assessment',
      'VE-AI-06': 'solution_definition',
      'VE-AI-07': 'value_drivers',
      'VE-AI-08': 'value_drivers',
      'VE-AI-09': 'financial',
      'VE-AI-10': 'business_case',
      'VE-AI-11': 'business_case',
      'VE-AI-12': 'realization'
    };

    const pkg = this.assembleRuntimePackage({
      stage: stageMap[taskKey] ?? 'assessment',
      classification: classificationInput,
      selected_dimension_ids: options?.selected_dimension_ids,
      selected_value_driver_ids: options?.selected_value_driver_ids
    });

    return {
      task_key: taskKey,
      configuration_versions: pkg.configuration_versions,
      classification: pkg.resolved_classification,
      evidence_boundary: {
        general_intelligence_is_not_customer_evidence: true,
        ai_cannot_auto_confirm_classifications: true,
        ai_cannot_perform_authoritative_financial_math: true
      },
      relevant_intelligence: {
        segment_profile: pkg.contextual_intelligence.segment_profile,
        revenue_motion_sem_profile: pkg.contextual_intelligence.solution_engagement_motion_profile,
        revenue_motion_cgm_profile: pkg.contextual_intelligence.customer_growth_motion_profile,
        solution_category_profile: pkg.contextual_intelligence.solution_category_profile,
        cross_dimensional_rules: pkg.contextual_intelligence.cross_dimensional_guidance
      },
      methodology_context: {
        dimensions: pkg.methodology_slices.dimensions,
        value_drivers: pkg.methodology_slices.value_drivers
      },
      task_payload: options?.task_payload ?? {}
    };
  }
}
