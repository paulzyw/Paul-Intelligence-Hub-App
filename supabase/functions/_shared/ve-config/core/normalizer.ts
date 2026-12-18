import type {
  VEConfigCanonicalKey,
  VEConfigLayout,
  VEConfigMetadataIdPath,
  VEManifest,
  VEManifestEntry,
  VENormalizedConfig,
  VENormalizedMetadata
} from './types.ts';

const CONFIG_ALIAS_MAP: Record<string, VEConfigCanonicalKey> = {
  customer_business_segment: 'customer_business_segment',
  ve_customer_business_segment: 'customer_business_segment',
  revenue_motion: 'revenue_motion',
  ve_revenue_motion: 'revenue_motion',
  solution_category: 'solution_category',
  ve_solution_category: 'solution_category',
  segment_intelligence: 'segment_intelligence',
  ve_segment_intelligence: 'segment_intelligence',
  revenue_motion_intelligence: 'revenue_motion_intelligence',
  ve_revenue_motion_intelligence: 'revenue_motion_intelligence',
  solution_category_intelligence: 'solution_category_intelligence',
  ve_solution_category_intelligence: 'solution_category_intelligence',
  cross_dimensional_intelligence: 'cross_dimensional_intelligence',
  ve_cross_dimensional_intelligence: 'cross_dimensional_intelligence',
  ve_assessment_rules: 've_assessment_rules',
  assessment_rules: 've_assessment_rules',
  value_driver_configuration: 'value_driver_configuration',
  ve_value_driver_configuration: 'value_driver_configuration',
  ve_dimensions_framework: 've_dimensions_framework',
  dimensions_framework: 've_dimensions_framework',
  financial_calculation_rules: 'financial_calculation_rules',
  ve_financial_calculation_rules: 'financial_calculation_rules',
  business_case_template: 'business_case_template',
  ve_business_case_template: 'business_case_template',
  financial_model_template: 'financial_model_template',
  ve_financial_model_template: 'financial_model_template'
};

export function resolveCanonicalConfigKey(input: string): VEConfigCanonicalKey | null {
  if (!input || typeof input !== 'string') return null;
  const normalized = input.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return CONFIG_ALIAS_MAP[normalized] ?? null;
}

export function extractRawDependencies(raw: Record<string, unknown>): VEConfigCanonicalKey[] {
  const depsField = raw.dependencies;
  const collected = new Set<VEConfigCanonicalKey>();

  const pushEntry = (item: unknown) => {
    if (typeof item === 'string') {
      const k = resolveCanonicalConfigKey(item);
      if (k) collected.add(k);
    } else if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      const id = rec.config_id ?? rec.configuration_id ?? rec.id;
      if (typeof id === 'string') {
        const k = resolveCanonicalConfigKey(id);
        if (k) collected.add(k);
      }
    }
  };

  if (Array.isArray(depsField)) {
    depsField.forEach(pushEntry);
  } else if (depsField && typeof depsField === 'object') {
    const obj = depsField as Record<string, unknown>;
    for (const bucketKey of ['required', 'required_configurations', 'optional', 'optional_configurations', 'contextual']) {
      const arr = obj[bucketKey];
      if (Array.isArray(arr)) {
        arr.forEach(pushEntry);
      }
    }
  }

  return Array.from(collected);
}

export function normalizeVEConfig(
  raw: Record<string, unknown>,
  manifestEntry?: VEManifestEntry
): VENormalizedConfig<Record<string, unknown>> {
  const nestedMeta =
    raw.metadata && typeof raw.metadata === 'object' ? (raw.metadata as Record<string, unknown>) : {};

  let sourceLayout: VEConfigLayout = 'root';
  let sourceIdPath: VEConfigMetadataIdPath = 'metadata.config_id';
  let rawConfigId = '';
  let configName = '';
  let configType = '';
  let version = '';
  let schemaVersion = '';
  let status = '';
  let description = '';
  let owner = '';

  if (typeof raw.config_id === 'string' && raw.content && typeof raw.content === 'object') {
    sourceLayout = 'content_wrapped';
    sourceIdPath = 'root.config_id';
    rawConfigId = raw.config_id;
    configName = String(raw.config_name ?? '');
    configType = String(raw.config_type ?? '');
    version = String(raw.version ?? nestedMeta.effective_version ?? '');
    schemaVersion = String(raw.schema_version ?? '');
    status = String(raw.status ?? '');
    description = String(raw.description ?? '');
    owner = String(nestedMeta.owner ?? raw.owner ?? 'RevOS Product');
  } else if (typeof nestedMeta.config_id === 'string') {
    sourceLayout = 'root';
    sourceIdPath = 'metadata.config_id';
    rawConfigId = nestedMeta.config_id;
    configName = String(nestedMeta.config_name ?? '');
    configType = String(nestedMeta.config_type ?? '');
    version = String(nestedMeta.config_version ?? nestedMeta.version ?? '');
    schemaVersion = String(nestedMeta.schema_version ?? '');
    status = String(nestedMeta.status ?? '');
    description = String(nestedMeta.description ?? '');
    owner = String(nestedMeta.owner ?? 'RevOS Product');
  } else if (typeof nestedMeta.configuration_id === 'string') {
    sourceLayout = 'root';
    sourceIdPath = 'metadata.configuration_id';
    rawConfigId = nestedMeta.configuration_id;
    configName = String(nestedMeta.configuration_name ?? '');
    configType = String(nestedMeta.configuration_type ?? '');
    version = String(nestedMeta.version ?? nestedMeta.config_version ?? '');
    schemaVersion = String(nestedMeta.schema_version ?? '');
    status = String(nestedMeta.status ?? '');
    description = String(nestedMeta.purpose ?? nestedMeta.description ?? '');
    owner = String(nestedMeta.owner ?? 'RevOS Product');
  }

  const canonicalKey =
    resolveCanonicalConfigKey(rawConfigId) ??
    manifestEntry?.canonical_key ??
    ('customer_business_segment' as VEConfigCanonicalKey);

  const body =
    sourceLayout === 'content_wrapped' && raw.content && typeof raw.content === 'object'
      ? (raw.content as Record<string, unknown>)
      : raw;

  const extractedDeps = extractRawDependencies(raw);
  const dependencies =
    extractedDeps.length > 0 ? extractedDeps : manifestEntry?.dependencies ?? [];

  const metadata: VENormalizedMetadata = {
    canonical_key: canonicalKey,
    config_id: rawConfigId || manifestEntry?.config_id || canonicalKey,
    config_name: configName || manifestEntry?.config_name || canonicalKey,
    config_type: configType || manifestEntry?.config_type || 'unknown',
    version: version || manifestEntry?.version || '1.0.0',
    schema_version: schemaVersion || manifestEntry?.schema_version || '1.0.0',
    status: status || manifestEntry?.status || 'active',
    description,
    owner,
    source_layout: sourceLayout,
    source_id_path: sourceIdPath,
    dependencies,
    sha256: manifestEntry?.sha256
  };

  return { metadata, body };
}

export function findManifestEntry(
  manifest: VEManifest,
  keyOrId: string
): VEManifestEntry | undefined {
  const canonical = resolveCanonicalConfigKey(keyOrId);
  if (canonical) {
    return manifest.configurations.find((entry) => entry.canonical_key === canonical);
  }
  return manifest.configurations.find(
    (entry) =>
      entry.config_id === keyOrId || entry.aliases.includes(keyOrId)
  );
}
