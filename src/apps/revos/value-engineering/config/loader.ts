import manifestJson from '../../../../config/value-engineering/manifest.json';
import customerBusinessSegmentJson from '../../../../config/value-engineering/taxonomy/customer-business-segment.json';
import revenueMotionJson from '../../../../config/value-engineering/taxonomy/revenue-motion.json';
import solutionCategoryJson from '../../../../config/value-engineering/taxonomy/solution-category.json';
import segmentIntelligenceJson from '../../../../config/value-engineering/knowledge-base/segment-intelligence.json';
import revenueMotionIntelligenceJson from '../../../../config/value-engineering/knowledge-base/revenue-motion-intelligence.json';
import solutionCategoryIntelligenceJson from '../../../../config/value-engineering/knowledge-base/solution-category-intelligence.json';
import crossDimensionalIntelligenceJson from '../../../../config/value-engineering/cross-dimensional/cross-dimensional-intelligence.json';
import veAssessmentRulesJson from '../../../../config/value-engineering/methodology/ve-assessment-rules.json';
import valueDriverConfigurationJson from '../../../../config/value-engineering/methodology/value-driver-configuration.json';
import veDimensionsFrameworkJson from '../../../../config/value-engineering/methodology/ve-dimensions-framework.json';
import financialCalculationRulesJson from '../../../../config/value-engineering/financial/financial-calculation-rules.json';
import businessCaseTemplateJson from '../../../../config/value-engineering/outputs/business-case-template.json';
import financialModelTemplateJson from '../../../../config/value-engineering/outputs/financial-model-template.json';

import { VEConfigurationService } from './VEConfigurationService';
import type { VEConfigRegistryMap, VEManifest } from './types';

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

let singletonService: VEConfigurationService | null = null;

export function getVEConfigurationService(): VEConfigurationService {
  if (!singletonService) {
    singletonService = new VEConfigurationService(VE_MANIFEST, VE_CONFIG_REGISTRY);
  }
  return singletonService;
}
