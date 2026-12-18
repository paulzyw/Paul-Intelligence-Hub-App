import manifestJson from './data/manifest.json' with { type: 'json' };
import customerBusinessSegmentJson from './data/taxonomy/customer-business-segment.json' with { type: 'json' };
import revenueMotionJson from './data/taxonomy/revenue-motion.json' with { type: 'json' };
import solutionCategoryJson from './data/taxonomy/solution-category.json' with { type: 'json' };
import segmentIntelligenceJson from './data/knowledge-base/segment-intelligence.json' with { type: 'json' };
import revenueMotionIntelligenceJson from './data/knowledge-base/revenue-motion-intelligence.json' with { type: 'json' };
import solutionCategoryIntelligenceJson from './data/knowledge-base/solution-category-intelligence.json' with { type: 'json' };
import crossDimensionalIntelligenceJson from './data/cross-dimensional/cross-dimensional-intelligence.json' with { type: 'json' };
import veAssessmentRulesJson from './data/methodology/ve-assessment-rules.json' with { type: 'json' };
import valueDriverConfigurationJson from './data/methodology/value-driver-configuration.json' with { type: 'json' };
import veDimensionsFrameworkJson from './data/methodology/ve-dimensions-framework.json' with { type: 'json' };
import financialCalculationRulesJson from './data/financial/financial-calculation-rules.json' with { type: 'json' };
import businessCaseTemplateJson from './data/outputs/business-case-template.json' with { type: 'json' };
import financialModelTemplateJson from './data/outputs/financial-model-template.json' with { type: 'json' };

import { VEConfigurationService } from './core/VEConfigurationService.ts';
import type { VEConfigRegistryMap, VEManifest } from './core/types.ts';

export const VE_MANIFEST: VEManifest = manifestJson as unknown as VEManifest;

export const VE_CONFIG_REGISTRY: VEConfigRegistryMap = {
  customer_business_segment: customerBusinessSegmentJson as unknown as Record<string, unknown>,
  revenue_motion: revenueMotionJson as unknown as Record<string, unknown>,
  solution_category: solutionCategoryJson as unknown as Record<string, unknown>,
  segment_intelligence: segmentIntelligenceJson as unknown as Record<string, unknown>,
  revenue_motion_intelligence: revenueMotionIntelligenceJson as unknown as Record<string, unknown>,
  solution_category_intelligence: solutionCategoryIntelligenceJson as unknown as Record<string, unknown>,
  cross_dimensional_intelligence: crossDimensionalIntelligenceJson as unknown as Record<string, unknown>,
  ve_assessment_rules: veAssessmentRulesJson as unknown as Record<string, unknown>,
  value_driver_configuration: valueDriverConfigurationJson as unknown as Record<string, unknown>,
  ve_dimensions_framework: veDimensionsFrameworkJson as unknown as Record<string, unknown>,
  financial_calculation_rules: financialCalculationRulesJson as unknown as Record<string, unknown>,
  business_case_template: businessCaseTemplateJson as unknown as Record<string, unknown>,
  financial_model_template: financialModelTemplateJson as unknown as Record<string, unknown>
};

let singletonEdgeService: VEConfigurationService | null = null;

export function getVEConfigurationService(): VEConfigurationService {
  if (!singletonEdgeService) {
    singletonEdgeService = new VEConfigurationService(VE_MANIFEST, VE_CONFIG_REGISTRY);
  }
  return singletonEdgeService;
}
