import type {
  VEConfigCanonicalKey,
  VEConfigurationPackage,
  VENormalizedConfig,
  VEValidationReport
} from './types.ts';

export interface VEConfigurationCacheStats {
  configEntries: number;
  packageEntries: number;
  hits: number;
  misses: number;
}

export class VEConfigurationCache {
  private readonly configs = new Map<VEConfigCanonicalKey, VENormalizedConfig>();
  private readonly packages = new Map<string, VEConfigurationPackage>();
  private validationReport: VEValidationReport | null = null;
  private hits = 0;
  private misses = 0;

  getConfig<TBody = Record<string, unknown>>(
    key: VEConfigCanonicalKey
  ): VENormalizedConfig<TBody> | undefined {
    const entry = this.configs.get(key);
    if (entry) {
      this.hits += 1;
      return entry as VENormalizedConfig<TBody>;
    }
    this.misses += 1;
    return undefined;
  }

  setConfig(key: VEConfigCanonicalKey, config: VENormalizedConfig): void {
    this.configs.set(key, config);
  }

  getPackage(cacheKey: string): VEConfigurationPackage | undefined {
    const entry = this.packages.get(cacheKey);
    if (entry) {
      this.hits += 1;
      return entry;
    }
    this.misses += 1;
    return undefined;
  }

  setPackage(cacheKey: string, pkg: VEConfigurationPackage): void {
    if (this.packages.size >= 250) {
      const oldestKey = this.packages.keys().next().value;
      if (oldestKey) this.packages.delete(oldestKey);
    }
    this.packages.set(cacheKey, pkg);
  }

  getValidationReport(): VEValidationReport | null {
    return this.validationReport;
  }

  setValidationReport(report: VEValidationReport): void {
    this.validationReport = report;
  }

  clear(): void {
    this.configs.clear();
    this.packages.clear();
    this.validationReport = null;
    this.hits = 0;
    this.misses = 0;
  }

  stats(): VEConfigurationCacheStats {
    return {
      configEntries: this.configs.size,
      packageEntries: this.packages.size,
      hits: this.hits,
      misses: this.misses
    };
  }
}
