import customerBusinessSegmentJson from '../../../../config/value-engineering/taxonomy/customer-business-segment.json';
import solutionCategoryJson from '../../../../config/value-engineering/taxonomy/solution-category.json';

interface RawSector {
  segments?: Array<{ id: string; name: string }>;
}

interface RawDomain {
  categories?: Array<{ id: string; name: string }>;
}

export function buildSegmentNameMap(): Map<string, string> {
  const map = new Map<string, string>();
  const raw = customerBusinessSegmentJson as unknown as {
    content?: { sectors?: RawSector[] };
    sectors?: RawSector[];
  };
  const sectors = raw.content?.sectors ?? raw.sectors ?? [];
  for (const sector of sectors) {
    for (const seg of sector.segments ?? []) {
      map.set(seg.id, seg.name);
    }
  }
  return map;
}

export function buildCategoryNameMap(): Map<string, string> {
  const map = new Map<string, string>();
  const raw = solutionCategoryJson as unknown as {
    content?: { solution_domains?: RawDomain[] };
    solution_domains?: RawDomain[];
  };
  const domains = raw.content?.solution_domains ?? raw.solution_domains ?? [];
  for (const dom of domains) {
    for (const cat of dom.categories ?? []) {
      map.set(cat.id, cat.name);
    }
  }
  return map;
}
