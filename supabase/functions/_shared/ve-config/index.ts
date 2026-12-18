export * from './core/types.ts';
export {
  resolveCanonicalConfigKey,
  extractRawDependencies,
  normalizeVEConfig,
  findManifestEntry
} from './core/normalizer.ts';
export { VEConfigurationCache } from './core/VEConfigurationCache.ts';
export { validateVEConfigurations } from './core/VEConfigurationValidator.ts';
export { VEConfigurationResolver } from './core/VEConfigurationResolver.ts';
export { VEConfigurationService } from './core/VEConfigurationService.ts';
export { VE_MANIFEST, VE_CONFIG_REGISTRY, getVEConfigurationService } from './loader.ts';
