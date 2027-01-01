import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Layers,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  Wand2
} from 'lucide-react';
import solutionCategoryConfig from '../../../../../config/value-engineering/taxonomy/solution-category.json';
import customerBusinessSegmentConfig from '../../../../../config/value-engineering/taxonomy/customer-business-segment.json';
import {
  CI_OUR_COMPANY_PROFILE_DIMENSIONS,
  CI_OUR_SOLUTION_PROFILE_DIMENSIONS,
  CiDimensionProfileEntry,
  CiOurCompanyProfileInput,
  CiOurCompanyProfileRecord,
  CiOurSolutionProfileInput,
  CiOurSolutionProfileRecord,
  PipelineOpportunity
} from '../../../types/pipeline';
import {
  formatCiConfidenceLabel,
  formatCiDate,
  getReviewStatusBadgeClass,
  resolveCiProfileDimension
} from './ciStyles';

export interface CiOurProfilesPanelProps {
  opportunity: PipelineOpportunity;
  ourCompanyProfile: CiOurCompanyProfileRecord | null;
  ourSolutionProfile: CiOurSolutionProfileRecord | null;
  canEdit: boolean;
  busyAction: string | null;
  onSaveOurCompanyProfile: (input: CiOurCompanyProfileInput) => Promise<void>;
  onAutofillOurCompanyProfile: (input: CiOurCompanyProfileInput) => Promise<void>;
  onApproveOurCompanyProfile: (options?: { acceptDraft?: boolean; discardDraft?: boolean }) => Promise<void>;
  onSaveOurSolutionProfile: (input: CiOurSolutionProfileInput) => Promise<void>;
  onAutofillOurSolutionProfile: (input: CiOurSolutionProfileInput) => Promise<void>;
  onApproveOurSolutionProfile: (options?: { acceptDraft?: boolean; discardDraft?: boolean }) => Promise<void>;
}

interface SolutionCategoryOption {
  id: string;
  name: string;
  domainName: string;
}

interface BusinessSegmentOption {
  id: string;
  name: string;
}

interface BusinessSectorOption {
  id: string;
  code: string;
  name: string;
  segments: BusinessSegmentOption[];
}

interface TaxonomyDropdownOption {
  value: string;
  label: string;
}

interface TaxonomyDropdownGroup {
  groupLabel: string;
  options: TaxonomyDropdownOption[];
}

interface StyledTaxonomyDropdownProps {
  value: string;
  placeholder: string;
  disabled?: boolean;
  emptyClearLabel?: string;
  options?: TaxonomyDropdownOption[];
  groups?: TaxonomyDropdownGroup[];
  trailingOptions?: TaxonomyDropdownOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  testId?: string;
}

const StyledTaxonomyDropdown: React.FC<StyledTaxonomyDropdownProps> = ({
  value,
  placeholder,
  disabled = false,
  emptyClearLabel,
  options,
  groups,
  trailingOptions,
  onChange,
  ariaLabel,
  testId
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const selectedLabel = useMemo(() => {
    if (!value) return '';
    if (options) {
      const m = options.find((o) => o.value === value);
      if (m) return m.label;
    }
    if (groups) {
      for (const g of groups) {
        const m = g.options.find((o) => o.value === value);
        if (m) return m.label;
      }
    }
    if (trailingOptions) {
      const m = trailingOptions.find((o) => o.value === value);
      if (m) return m.label;
    }
    return value;
  }, [value, options, groups, trailingOptions]);

  const renderOptionButton = (opt: TaxonomyDropdownOption) => {
    const isSelected = value === opt.value;
    return (
      <button
        key={opt.value}
        type="button"
        role="option"
        aria-selected={isSelected}
        onClick={() => {
          onChange(opt.value);
          setOpen(false);
        }}
        className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
          isSelected
            ? 'bg-accent/15 text-accent font-semibold'
            : 'text-text-primary hover:bg-bg-primary'
        }`}
      >
        <span className="truncate">{opt.label}</span>
        {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-accent" />}
      </button>
    );
  };

  return (
    <div ref={containerRef} className="relative w-full" data-testid={testId}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border text-xs flex items-center justify-between gap-2 transition-colors focus:outline-none ${
          open ? 'border-accent' : 'border-border hover:border-accent/50'
        } ${disabled ? 'opacity-60 cursor-not-allowed hover:border-border' : 'cursor-pointer'}`}
      >
        <span className={`truncate ${selectedLabel ? 'text-text-primary' : 'text-text-secondary'}`}>
          {selectedLabel || placeholder}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-text-secondary transition-transform ${
            open ? 'rotate-180 text-accent' : ''
          }`}
        />
      </button>

      {open && !disabled && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto custom-scrollbar-vertical rounded-xl border border-border bg-bg-surface shadow-2xl p-1.5 z-50 space-y-0.5"
        >
          {emptyClearLabel && (
            <button
              type="button"
              role="option"
              aria-selected={!value}
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                !value
                  ? 'bg-accent/10 text-accent font-medium'
                  : 'text-text-secondary hover:bg-bg-primary hover:text-text-primary'
              }`}
            >
              {emptyClearLabel}
            </button>
          )}
          {options && options.map((opt) => renderOptionButton(opt))}
          {groups &&
            groups.map((group) => (
              <div key={group.groupLabel} className="pt-1 first:pt-0">
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-text-secondary select-none">
                  {group.groupLabel}
                </div>
                <div className="space-y-0.5">
                  {group.options.map((opt) => renderOptionButton(opt))}
                </div>
              </div>
            ))}
          {trailingOptions && trailingOptions.length > 0 && (
            <div className="pt-1 mt-1 border-t border-border/60 space-y-0.5">
              {trailingOptions.map((opt) => renderOptionButton(opt))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface EditableDimensionDraft {
  summary: string;
  supported_findings: string[];
  information_gaps: string[];
  evidence_references: string[];
  evidence_classification: string;
  confidence: number | null;
  user_edited: boolean;
  user_locked: boolean;
}

const EMPTY_DIMENSION_PLACEHOLDER = 'Insufficient intelligence captured for this dimension.';

const EVIDENCE_CLASSIFICATION_OPTIONS = [
  'User-Provided Information',
  'Verified Evidence',
  'AI-Generated Hypothesis',
  'Unverified Information',
  'Unknown / Insufficient Information'
];

const VE_CATEGORY_GROUPS: TaxonomyDropdownGroup[] = (
  solutionCategoryConfig.solution_domains || []
).map((domain) => ({
  groupLabel: domain.name,
  options: (domain.categories || []).map((cat) => ({
    value: cat.name,
    label: cat.name
  }))
}));

const VE_CATEGORY_OPTIONS: SolutionCategoryOption[] = (
  solutionCategoryConfig.solution_domains || []
).flatMap((domain) =>
  (domain.categories || []).map((cat) => ({
    id: cat.id,
    name: cat.name,
    domainName: domain.name
  }))
);

const VE_BUSINESS_SECTORS: BusinessSectorOption[] = (
  (customerBusinessSegmentConfig as unknown as {
    content?: {
      sectors?: Array<{
        id: string;
        code?: string;
        name: string;
        status?: string;
        sort_order?: number;
        segments?: Array<{
          id: string;
          name: string;
          status?: string;
          sort_order?: number;
        }>;
      }>;
    };
  })?.content?.sectors || []
)
  .filter((sector) => sector?.status !== 'deprecated')
  .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  .map((sector) => ({
    id: String(sector.id),
    code: String(sector.code || ''),
    name: String(sector.name),
    segments: (Array.isArray(sector.segments) ? sector.segments : [])
      .filter((seg) => seg?.status !== 'deprecated')
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((seg) => ({
        id: String(seg.id),
        name: String(seg.name)
      }))
  }));

function parseAliases(raw: string): string[] {
  return raw
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 15);
}

function parseLines(raw: string): string[] {
  return raw
    .split(/\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function toStringArray(val: unknown): string[] {
  return Array.isArray(val)
    ? val.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
}

function isEditableDimensionFilled(dim?: EditableDimensionDraft | null): boolean {
  if (!dim) return false;
  const trimmed = dim.summary.trim();
  const hasSummary =
    Boolean(trimmed) && trimmed.toLowerCase() !== EMPTY_DIMENSION_PLACEHOLDER.toLowerCase();
  const hasFindings = dim.supported_findings.some((item) => item.trim().length > 0);
  return hasSummary || hasFindings;
}

function hydrateDimensionMap(
  rawProfileDimensions: Record<string, unknown> | null | undefined,
  defs: ReadonlyArray<{ key: string; label: string; focus: string }>
): Record<string, EditableDimensionDraft> {
  const next: Record<string, EditableDimensionDraft> = {};
  for (const dim of defs) {
    const resolved = resolveCiProfileDimension(rawProfileDimensions, dim.key);
    const rawEntry =
      rawProfileDimensions && typeof rawProfileDimensions === 'object'
        ? (rawProfileDimensions[dim.key] as CiDimensionProfileEntry | undefined)
        : undefined;
    const rawSummary = resolved.summary || '';
    const summary =
      rawSummary.trim().toLowerCase() === EMPTY_DIMENSION_PLACEHOLDER.toLowerCase()
        ? ''
        : rawSummary;
    const confidence =
      typeof rawEntry?.confidence === 'number' && Number.isFinite(rawEntry.confidence)
        ? Math.min(5, Math.max(1, Math.round(rawEntry.confidence)))
        : null;
    const filled = Boolean(summary.trim()) || resolved.supportedFindings.length > 0;
    const userEdited = Boolean(rawEntry?.user_edited || rawEntry?.user_locked);
    next[dim.key] = {
      summary,
      supported_findings: resolved.supportedFindings,
      information_gaps: resolved.informationGaps,
      evidence_references: resolved.evidenceReferences,
      evidence_classification: filled ? resolved.evidenceClassification || '' : '',
      confidence: filled ? confidence : null,
      user_edited: filled ? userEdited : false,
      user_locked: filled ? userEdited : false
    };
  }
  return next;
}

function serializeDimensionMap(
  draftMap: Record<string, EditableDimensionDraft>,
  defs: ReadonlyArray<{ key: string }>
): Record<string, CiDimensionProfileEntry> {
  const out: Record<string, CiDimensionProfileEntry> = {};
  for (const dim of defs) {
    const d = draftMap[dim.key];
    if (!d) continue;
    const summary = d.summary.trim();
    const supported_findings = d.supported_findings.map((s) => s.trim()).filter(Boolean);
    const information_gaps = d.information_gaps.map((s) => s.trim()).filter(Boolean);
    const filled =
      (Boolean(summary) && summary.toLowerCase() !== EMPTY_DIMENSION_PLACEHOLDER.toLowerCase()) ||
      supported_findings.length > 0;
    out[dim.key] = {
      summary:
        summary.toLowerCase() === EMPTY_DIMENSION_PLACEHOLDER.toLowerCase() ? '' : summary,
      supported_findings,
      information_gaps,
      evidence_references: d.evidence_references,
      evidence_classification: filled
        ? d.evidence_classification || (d.user_edited ? 'User-Provided Information' : 'AI-Generated Hypothesis')
        : '',
      confidence: filled ? d.confidence : null,
      user_edited: filled ? Boolean(d.user_edited) : false,
      user_locked: filled ? Boolean(d.user_locked || d.user_edited) : false
    };
  }
  return out;
}

export const CiOurProfilesPanel: React.FC<CiOurProfilesPanelProps> = ({
  opportunity,
  ourCompanyProfile,
  ourSolutionProfile,
  canEdit,
  busyAction,
  onSaveOurCompanyProfile,
  onAutofillOurCompanyProfile,
  onApproveOurCompanyProfile,
  onSaveOurSolutionProfile,
  onAutofillOurSolutionProfile,
  onApproveOurSolutionProfile
}) => {
  const isBusy = Boolean(busyAction);

  // Company profile form state
  const [companyName, setCompanyName] = useState('');
  const [officialWebsite, setOfficialWebsite] = useState('');
  const [companyOverview, setCompanyOverview] = useState('');
  const [companyAliasesText, setCompanyAliasesText] = useState('');
  const [companyDimensions, setCompanyDimensions] = useState<Record<string, EditableDimensionDraft>>(() =>
    hydrateDimensionMap(null, CI_OUR_COMPANY_PROFILE_DIMENSIONS)
  );
  const [companyDimensionsExpanded, setCompanyDimensionsExpanded] = useState(true);
  const [expandedCompanyDetailKeys, setExpandedCompanyDetailKeys] = useState<Record<string, boolean>>({});

  // Solution profile form state
  const [solutionName, setSolutionName] = useState('');
  const [solutionCategory, setSolutionCategory] = useState('');
  const [solutionCategoryCode, setSolutionCategoryCode] = useState<string | null>(null);
  const [customCategoryMode, setCustomCategoryMode] = useState(false);
  const [industrySelection, setIndustrySelection] = useState('');
  const [segmentDetail, setSegmentDetail] = useState('');
  const [solutionDescription, setSolutionDescription] = useState('');
  const [solutionAliasesText, setSolutionAliasesText] = useState('');
  const [solutionDimensions, setSolutionDimensions] = useState<Record<string, EditableDimensionDraft>>(() =>
    hydrateDimensionMap(null, CI_OUR_SOLUTION_PROFILE_DIMENSIONS)
  );
  const [solutionDimensionsExpanded, setSolutionDimensionsExpanded] = useState(true);
  const [expandedSolutionDetailKeys, setExpandedSolutionDetailKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setCompanyName(ourCompanyProfile?.company_name || '');
    setOfficialWebsite(ourCompanyProfile?.official_website || '');
    setCompanyOverview(ourCompanyProfile?.company_overview || '');
    setCompanyAliasesText(
      Array.isArray(ourCompanyProfile?.known_aliases)
        ? ourCompanyProfile.known_aliases.join(', ')
        : ''
    );
    setCompanyDimensions(
      hydrateDimensionMap(
        ourCompanyProfile?.profile_dimensions as Record<string, unknown> | undefined,
        CI_OUR_COMPANY_PROFILE_DIMENSIONS
      )
    );
  }, [ourCompanyProfile]);

  useEffect(() => {
    setSolutionName(ourSolutionProfile?.solution_name || '');
    const catName = ourSolutionProfile?.solution_category || '';
    const catCode = ourSolutionProfile?.solution_category_code || null;
    setSolutionCategory(catName);
    setSolutionCategoryCode(catCode);
    const isKnownCat =
      !catName ||
      catName === 'Not Yet Determined' ||
      VE_CATEGORY_OPTIONS.some((c) => c.name === catName || c.id === catCode);
    setCustomCategoryMode(!isKnownCat);

    const rawSeg = ourSolutionProfile?.target_industry_segment || '';
    const parts = rawSeg.split(' — ');
    const baseInd = parts[0]?.trim() || '';
    const baseSeg = parts.slice(1).join(' — ').trim();
    const matchedSector =
      VE_BUSINESS_SECTORS.find(
        (sector) =>
          sector.name.toLowerCase() === baseInd.toLowerCase() ||
          sector.id === baseInd
      ) ||
      (ourSolutionProfile?.target_industry_id
        ? VE_BUSINESS_SECTORS.find(
            (sector) => sector.id === ourSolutionProfile.target_industry_id
          )
        : undefined);

    if (matchedSector) {
      setIndustrySelection(matchedSector.name);
      const matchedSeg = baseSeg
        ? matchedSector.segments.find(
            (seg) => seg.name.toLowerCase() === baseSeg.toLowerCase() || seg.id === baseSeg
          )
        : undefined;
      setSegmentDetail(matchedSeg ? matchedSeg.name : '');
    } else {
      // Fallback: check if rawSeg directly matches a Level 2 VE segment name
      let inferredSector: BusinessSectorOption | undefined;
      let inferredSegment: BusinessSegmentOption | undefined;
      if (rawSeg.trim()) {
        for (const sector of VE_BUSINESS_SECTORS) {
          const hit = sector.segments.find(
            (seg) => seg.name.toLowerCase() === rawSeg.trim().toLowerCase()
          );
          if (hit) {
            inferredSector = sector;
            inferredSegment = hit;
            break;
          }
        }
      }
      if (inferredSector && inferredSegment) {
        setIndustrySelection(inferredSector.name);
        setSegmentDetail(inferredSegment.name);
      } else {
        setIndustrySelection('');
        setSegmentDetail('');
      }
    }
    setSolutionDescription(ourSolutionProfile?.solution_description || '');
    setSolutionAliasesText(
      Array.isArray(ourSolutionProfile?.known_aliases)
        ? ourSolutionProfile.known_aliases.join(', ')
        : ''
    );
    setSolutionDimensions(
      hydrateDimensionMap(
        ourSolutionProfile?.profile_dimensions as Record<string, unknown> | undefined,
        CI_OUR_SOLUTION_PROFILE_DIMENSIONS
      )
    );
  }, [ourSolutionProfile]);

  const companyStats = useMemo(() => {
    let filled = 0;
    for (const dim of CI_OUR_COMPANY_PROFILE_DIMENSIONS) {
      if (isEditableDimensionFilled(companyDimensions[dim.key])) filled += 1;
    }
    const total = CI_OUR_COMPANY_PROFILE_DIMENSIONS.length;
    return { filled, blank: total - filled, total };
  }, [companyDimensions]);

  const solutionStats = useMemo(() => {
    let filled = 0;
    for (const dim of CI_OUR_SOLUTION_PROFILE_DIMENSIONS) {
      if (isEditableDimensionFilled(solutionDimensions[dim.key])) filled += 1;
    }
    const total = CI_OUR_SOLUTION_PROFILE_DIMENSIONS.length;
    return { filled, blank: total - filled, total };
  }, [solutionDimensions]);

  const companyMandatoryReady = Boolean(
    companyName.trim() && officialWebsite.trim() && companyOverview.trim()
  );
  const companyCanSave = Boolean(
    companyName.trim() || officialWebsite.trim() || companyOverview.trim() || companyStats.filled > 0
  );

  const selectedSector = useMemo(
    () =>
      VE_BUSINESS_SECTORS.find(
        (sector) => sector.name === industrySelection.trim()
      ) || null,
    [industrySelection]
  );

  const sectorDropdownOptions = useMemo<TaxonomyDropdownOption[]>(
    () => VE_BUSINESS_SECTORS.map((sector) => ({ value: sector.name, label: sector.name })),
    []
  );

  const segmentDropdownOptions = useMemo<TaxonomyDropdownOption[]>(
    () =>
      selectedSector
        ? selectedSector.segments.map((seg) => ({ value: seg.name, label: seg.name }))
        : [],
    [selectedSector]
  );

  const composedTargetIndustrySegment = useMemo(() => {
    const ind = industrySelection.trim();
    const seg = segmentDetail.trim();
    if (ind && seg) return `${ind} — ${seg}`;
    return ind || seg;
  }, [industrySelection, segmentDetail]);

  const resolvedTargetIndustryId = useMemo(() => {
    if (selectedSector) return selectedSector.id;
    return ourSolutionProfile?.target_industry_id || null;
  }, [selectedSector, ourSolutionProfile?.target_industry_id]);

  const solutionMandatoryReady = Boolean(
    solutionName.trim() &&
      solutionCategory.trim() &&
      composedTargetIndustrySegment.trim() &&
      solutionDescription.trim()
  );
  const solutionCanSave = Boolean(
    solutionName.trim() ||
      solutionCategory.trim() ||
      composedTargetIndustrySegment.trim() ||
      solutionDescription.trim() ||
      solutionStats.filled > 0
  );

  const companyDraft =
    ourCompanyProfile?.pending_ai_draft && typeof ourCompanyProfile.pending_ai_draft === 'object'
      ? ourCompanyProfile.pending_ai_draft
      : null;
  const solutionDraft =
    ourSolutionProfile?.pending_ai_draft && typeof ourSolutionProfile.pending_ai_draft === 'object'
      ? ourSolutionProfile.pending_ai_draft
      : null;

  const updateCompanyDimension = (
    dimKey: string,
    patch: Partial<EditableDimensionDraft>
  ) => {
    setCompanyDimensions((prev) => {
      const current = prev[dimKey] || {
        summary: '',
        supported_findings: [],
        information_gaps: [],
        evidence_references: [],
        evidence_classification: '',
        confidence: null,
        user_edited: false,
        user_locked: false
      };
      const merged: EditableDimensionDraft = {
        ...current,
        ...patch
      };
      const filled = isEditableDimensionFilled(merged);
      return {
        ...prev,
        [dimKey]: {
          ...merged,
          evidence_classification: filled
            ? patch.evidence_classification ?? (current.evidence_classification || 'User-Provided Information')
            : '',
          confidence: filled ? merged.confidence : null,
          user_edited: filled,
          user_locked: filled
        }
      };
    });
  };

  const clearCompanyDimension = (dimKey: string) => {
    setCompanyDimensions((prev) => ({
      ...prev,
      [dimKey]: {
        summary: '',
        supported_findings: [],
        information_gaps: [],
        evidence_references: [],
        evidence_classification: '',
        confidence: null,
        user_edited: false,
        user_locked: false
      }
    }));
  };

  const updateSolutionDimension = (
    dimKey: string,
    patch: Partial<EditableDimensionDraft>
  ) => {
    setSolutionDimensions((prev) => {
      const current = prev[dimKey] || {
        summary: '',
        supported_findings: [],
        information_gaps: [],
        evidence_references: [],
        evidence_classification: '',
        confidence: null,
        user_edited: false,
        user_locked: false
      };
      const merged: EditableDimensionDraft = {
        ...current,
        ...patch
      };
      const filled = isEditableDimensionFilled(merged);
      return {
        ...prev,
        [dimKey]: {
          ...merged,
          evidence_classification: filled
            ? patch.evidence_classification ?? (current.evidence_classification || 'User-Provided Information')
            : '',
          confidence: filled ? merged.confidence : null,
          user_edited: filled,
          user_locked: filled
        }
      };
    });
  };

  const clearSolutionDimension = (dimKey: string) => {
    setSolutionDimensions((prev) => ({
      ...prev,
      [dimKey]: {
        summary: '',
        supported_findings: [],
        information_gaps: [],
        evidence_references: [],
        evidence_classification: '',
        confidence: null,
        user_edited: false,
        user_locked: false
      }
    }));
  };

  const companyPayload = (): CiOurCompanyProfileInput => ({
    company_name: companyName.trim(),
    official_website: officialWebsite.trim(),
    company_overview: companyOverview.trim(),
    known_aliases: parseAliases(companyAliasesText),
    profile_dimensions: serializeDimensionMap(companyDimensions, CI_OUR_COMPANY_PROFILE_DIMENSIONS)
  });

  const solutionPayload = (): CiOurSolutionProfileInput => ({
    solution_name: solutionName.trim(),
    solution_category: solutionCategory.trim(),
    solution_category_code: solutionCategoryCode,
    target_industry_segment: composedTargetIndustrySegment.trim(),
    target_industry_id: resolvedTargetIndustryId,
    solution_description: solutionDescription.trim(),
    known_aliases: parseAliases(solutionAliasesText),
    profile_dimensions: serializeDimensionMap(solutionDimensions, CI_OUR_SOLUTION_PROFILE_DIMENSIONS)
  });

  const handlePrefillFromOpportunity = () => {
    if (!solutionName.trim() && opportunity.product_solution?.trim()) {
      setSolutionName(opportunity.product_solution.trim());
    }
    const oppIndustry = opportunity.industry_name?.trim().toLowerCase() || '';
    const oppSegment = opportunity.business_segment?.trim().toLowerCase() || '';

    let resolvedSector = selectedSector;
    if (!resolvedSector && oppIndustry) {
      resolvedSector =
        VE_BUSINESS_SECTORS.find(
          (sector) => sector.name.toLowerCase() === oppIndustry
        ) ||
        VE_BUSINESS_SECTORS.find(
          (sector) =>
            sector.name.toLowerCase().includes(oppIndustry) ||
            oppIndustry.includes(sector.name.toLowerCase())
        ) ||
        null;
      if (resolvedSector) {
        setIndustrySelection(resolvedSector.name);
      }
    }

    if (!segmentDetail.trim() && oppSegment) {
      if (resolvedSector) {
        const matchedSeg = resolvedSector.segments.find(
          (seg) => seg.name.toLowerCase() === oppSegment
        );
        if (matchedSeg) setSegmentDetail(matchedSeg.name);
      } else {
        for (const sector of VE_BUSINESS_SECTORS) {
          const matchedSeg = sector.segments.find(
            (seg) => seg.name.toLowerCase() === oppSegment
          );
          if (matchedSeg) {
            setIndustrySelection(sector.name);
            setSegmentDetail(matchedSeg.name);
            break;
          }
        }
      }
    }
  };

  const companyConfidenceLabel = formatCiConfidenceLabel(ourCompanyProfile?.overall_confidence);
  const solutionConfidenceLabel = formatCiConfidenceLabel(ourSolutionProfile?.overall_confidence);

  const companyCapabilities = toStringArray(ourCompanyProfile?.key_capabilities);
  const companyStrengths = toStringArray(ourCompanyProfile?.potential_company_strengths);
  const companyLimitations = toStringArray(ourCompanyProfile?.potential_company_limitations);

  const solutionDifferentiators = toStringArray(ourSolutionProfile?.potential_differentiators);
  const solutionValueProps = toStringArray(ourSolutionProfile?.business_value_proposition);
  const solutionLimitations = toStringArray(ourSolutionProfile?.known_limitations);

  const renderDimensionEditorList = (params: {
    defs: ReadonlyArray<{ key: string; label: string; focus: string }>;
    draftMap: Record<string, EditableDimensionDraft>;
    expandedDetails: Record<string, boolean>;
    onToggleDetails: (key: string) => void;
    onUpdate: (key: string, patch: Partial<EditableDimensionDraft>) => void;
    onClear: (key: string) => void;
    testIdPrefix: string;
  }) => {
    const { defs, draftMap, expandedDetails, onToggleDetails, onUpdate, onClear, testIdPrefix } = params;
    return (
      <div className="mt-2 max-h-[540px] overflow-y-auto custom-scrollbar-vertical pr-1.5 space-y-2.5">
        {defs.map((dim) => {
          const entry = draftMap[dim.key] || {
            summary: '',
            supported_findings: [],
            information_gaps: [],
            evidence_references: [],
            evidence_classification: '',
            confidence: null,
            user_edited: false,
            user_locked: false
          };
          const isFilled = isEditableDimensionFilled(entry);
          const isUserProtected = isFilled && Boolean(entry.user_edited || entry.user_locked);
          const isDetailsOpen = Boolean(expandedDetails[dim.key]);

          return (
            <div
              key={dim.key}
              data-testid={`${testIdPrefix}-dim-${dim.key}`}
              className={`p-3 rounded-lg bg-bg-surface border space-y-2 text-xs ${
                isUserProtected
                  ? 'border-accent/40'
                  : isFilled
                    ? 'border-border'
                    : 'border-dashed border-border'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-text-primary">{dim.label}</span>
                    {isUserProtected ? (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-accent/15 text-accent text-[10px] font-semibold">
                        <Lock className="h-2.5 w-2.5" />
                        User Edited
                      </span>
                    ) : isFilled ? (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-500 text-[10px] font-medium">
                        AI Filled (Protected)
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-bg-primary border border-border text-text-secondary text-[10px] font-medium">
                        Blank · Ready for AI
                      </span>
                    )}
                    {isFilled && entry.confidence !== null && (
                      <span className="text-[10px] text-text-secondary tabular-nums">
                        Conf {entry.confidence}/5
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-text-secondary mt-0.5">{dim.focus}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleDetails(dim.key)}
                    className="text-[10px] text-text-secondary hover:text-text-primary px-1.5 py-0.5 rounded border border-border bg-bg-primary cursor-pointer"
                  >
                    {isDetailsOpen ? 'Hide Details' : 'Findings / Gaps'}
                  </button>
                  {canEdit && isFilled && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onClear(dim.key)}
                      title="Clear dimension so AI Autofill can populate it again"
                      className="inline-flex items-center gap-1 text-[10px] text-text-secondary hover:text-rose-500 px-1.5 py-0.5 rounded border border-border bg-bg-primary disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>

              <textarea
                rows={2}
                disabled={!canEdit || isBusy}
                value={entry.summary}
                onChange={(e) => onUpdate(dim.key, { summary: e.target.value })}
                placeholder="Enter manually (preserved during AI Autofill), or leave blank for AI to fill…"
                className="w-full px-2.5 py-1.5 rounded-lg bg-bg-primary border border-border text-text-primary text-[11px] leading-relaxed focus:outline-none focus:border-accent custom-scrollbar-vertical disabled:opacity-60"
              />

              {isDetailsOpen && (
                <div className="grid grid-cols-1 gap-2 pt-1 border-t border-border/60">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="space-y-1 text-[10px]">
                      <span className="text-text-secondary font-medium">Evidence Classification</span>
                      <select
                        disabled={!canEdit || isBusy}
                        value={entry.evidence_classification}
                        onChange={(e) =>
                          onUpdate(dim.key, { evidence_classification: e.target.value })
                        }
                        className="w-full px-2 py-1 rounded-md bg-bg-primary border border-border text-text-primary text-[11px] focus:outline-none focus:border-accent disabled:opacity-60"
                      >
                        <option value="">Auto (on content entry)</option>
                        {EVIDENCE_CLASSIFICATION_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-[10px]">
                      <span className="text-text-secondary font-medium">Confidence (1–5)</span>
                      <select
                        disabled={!canEdit || isBusy}
                        value={entry.confidence ?? ''}
                        onChange={(e) =>
                          onUpdate(dim.key, {
                            confidence: e.target.value ? Number(e.target.value) : null
                          })
                        }
                        className="w-full px-2 py-1 rounded-md bg-bg-primary border border-border text-text-primary text-[11px] focus:outline-none focus:border-accent disabled:opacity-60"
                      >
                        <option value="">Unknown / Unrated</option>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n}>
                            {n}/5
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="space-y-1 text-[10px] block">
                    <span className="text-text-secondary font-medium">
                      Supported Findings (one per line)
                    </span>
                    <textarea
                      rows={2}
                      disabled={!canEdit || isBusy}
                      value={entry.supported_findings.join('\n')}
                      onChange={(e) =>
                        onUpdate(dim.key, { supported_findings: parseLines(e.target.value) })
                      }
                      placeholder="Add concrete, verifiable facts (one per line)…"
                      className="w-full px-2 py-1 rounded-md bg-bg-primary border border-border text-text-primary text-[11px] focus:outline-none focus:border-accent custom-scrollbar-vertical disabled:opacity-60"
                    />
                  </label>

                  <label className="space-y-1 text-[10px] block">
                    <span className="text-text-secondary font-medium">
                      Information Gaps (one per line)
                    </span>
                    <textarea
                      rows={2}
                      disabled={!canEdit || isBusy}
                      value={entry.information_gaps.join('\n')}
                      onChange={(e) =>
                        onUpdate(dim.key, { information_gaps: parseLines(e.target.value) })
                      }
                      placeholder="List open questions or items needing customer proof…"
                      className="w-full px-2 py-1 rounded-md bg-bg-primary border border-border text-text-primary text-[11px] focus:outline-none focus:border-accent custom-scrollbar-vertical disabled:opacity-60"
                    />
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-3" data-testid="ci-our-profiles-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-text-primary">
            Our Company &amp; Our Solution Profiles (Baseline Grounding)
          </h3>
          <p className="text-xs text-text-secondary">
            Manually enter or refine any dimension before or after AI Autofill. AI Autofill only populates blank dimensions and never overwrites filled dimensions.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* ============================================================ */}
        {/* 1. OUR COMPANY PROFILE (CI-P09, 10 Dimensions)               */}
        {/* ============================================================ */}
        <div className="p-4 rounded-xl bg-bg-primary border border-border space-y-3 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Building2 className="h-4 w-4 text-accent shrink-0" />
                <h4 className="text-xs font-bold text-text-primary uppercase tracking-wide">
                  Our Company Profile (10D)
                </h4>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium ${getReviewStatusBadgeClass(
                    ourCompanyProfile?.review_status || 'Not Started'
                  )}`}
                >
                  {ourCompanyProfile?.review_status || 'Not Started'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-secondary tabular-nums">
                <span>
                  <strong className="text-text-primary">{companyStats.filled}</strong>/{companyStats.total} filled ·{' '}
                  <strong className={companyStats.blank > 0 ? 'text-accent' : 'text-emerald-500'}>
                    {companyStats.blank} blank
                  </strong>
                </span>
                {ourCompanyProfile?.overall_completeness && (
                  <span>
                    Completeness:{' '}
                    <strong className="text-text-primary">
                      {ourCompanyProfile.overall_completeness}
                    </strong>
                  </span>
                )}
                {companyConfidenceLabel && (
                  <span>
                    Conf: <strong className="text-text-primary">{companyConfidenceLabel}</strong>
                  </span>
                )}
              </div>
            </div>

            {canEdit && (
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isBusy || !companyCanSave}
                  onClick={() => void onSaveOurCompanyProfile(companyPayload())}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-border bg-bg-surface text-text-primary hover:border-accent/50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  {busyAction === 'save_our_company' ? (
                    <RefreshCw className="h-3 w-3 animate-spin" />
                  ) : (
                    <Save className="h-3 w-3" />
                  )}
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy || !companyMandatoryReady}
                  onClick={() => void onAutofillOurCompanyProfile(companyPayload())}
                  title={
                    companyStats.blank === 0
                      ? 'All 10 dimensions already have content — AI will not overwrite them'
                      : `AI will fill only the ${companyStats.blank} blank dimension(s) and preserve ${companyStats.filled} filled dimension(s)`
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-border bg-bg-surface text-text-primary hover:border-accent/50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  {busyAction === 'autofill_our_company' ? (
                    <RefreshCw className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3 text-accent" />
                  )}
                  <span>
                    {companyStats.blank === 0
                      ? 'AI Autofill 10D (0 blank)'
                      : companyStats.filled > 0
                        ? `AI Autofill (${companyStats.blank} blank)`
                        : 'AI Autofill 10D'}
                  </span>
                </button>
                {ourCompanyProfile?.id && ourCompanyProfile.review_status !== 'User Approved' && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onApproveOurCompanyProfile()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-accent text-black hover:opacity-90 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Approve</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Pending AI Draft Protection Banner */}
          {companyDraft && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-start gap-2 text-amber-500 min-w-0">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-bold">Pending AI Draft Available</div>
                  <div className="text-[11px] text-text-secondary">
                    Your approved profile was protected. Review or apply draft generated{' '}
                    {formatCiDate(ourCompanyProfile?.draft_generated_at)}.
                  </div>
                </div>
              </div>
              {canEdit && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onApproveOurCompanyProfile({ discardDraft: true })}
                    className="px-2.5 py-1 rounded-lg border border-border bg-bg-surface text-[11px] text-text-secondary hover:text-text-primary cursor-pointer"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onApproveOurCompanyProfile({ acceptDraft: true })}
                    className="px-2.5 py-1 rounded-lg bg-accent text-black font-bold text-[11px] hover:opacity-90 cursor-pointer"
                  >
                    Accept Draft
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Mandatory Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1 text-xs">
              <span className="text-text-secondary font-medium">
                Company Name <span className="text-rose-500">*</span>
              </span>
              <input
                type="text"
                disabled={!canEdit || isBusy}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g., Acme Solutions Inc."
                className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent disabled:opacity-60"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-text-secondary font-medium">
                Official Website <span className="text-rose-500">*</span>
              </span>
              <input
                type="text"
                disabled={!canEdit || isBusy}
                value={officialWebsite}
                onChange={(e) => setOfficialWebsite(e.target.value)}
                placeholder="https://www.example.com"
                className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent disabled:opacity-60"
              />
            </label>
          </div>
          <p className="text-[10px] text-text-secondary -mt-1">
            Website is used as structured domain/entity grounding (own-entity exclusion &amp; hypothesis tagging — no live web scraping).
          </p>

          <label className="space-y-1 text-xs block">
            <span className="text-text-secondary font-medium">
              Company Overview <span className="text-rose-500">*</span>
            </span>
            <textarea
              rows={2}
              disabled={!canEdit || isBusy}
              value={companyOverview}
              onChange={(e) => setCompanyOverview(e.target.value)}
              placeholder="Core business focus, market segment scale, flagship capabilities, and enterprise credentials."
              className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent custom-scrollbar-vertical disabled:opacity-60"
            />
          </label>

          <label className="space-y-1 text-xs block">
            <span className="text-text-secondary font-medium">
              Known Aliases / Brand Names (comma-separated, for own-entity exclusion)
            </span>
            <input
              type="text"
              disabled={!canEdit || isBusy}
              value={companyAliasesText}
              onChange={(e) => setCompanyAliasesText(e.target.value)}
              placeholder="e.g., Acme Corp, Acme Systems, acme.io"
              className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent disabled:opacity-60"
            />
          </label>

          {/* Summary Highlights */}
          {(companyCapabilities.length > 0 ||
            companyStrengths.length > 0 ||
            companyLimitations.length > 0) && (
            <div className="p-2.5 rounded-lg bg-bg-surface border border-border/80 space-y-1.5 text-[11px]">
              {companyCapabilities.length > 0 && (
                <div>
                  <span className="font-semibold text-text-primary">Key Capabilities: </span>
                  <span className="text-text-secondary">{companyCapabilities.slice(0, 4).join(' · ')}</span>
                </div>
              )}
              {companyStrengths.length > 0 && (
                <div>
                  <span className="font-semibold text-emerald-500">Company Strengths: </span>
                  <span className="text-text-secondary">{companyStrengths.slice(0, 3).join('; ')}</span>
                </div>
              )}
              {companyLimitations.length > 0 && (
                <div>
                  <span className="font-semibold text-amber-500">Known Limitations: </span>
                  <span className="text-text-secondary">{companyLimitations.slice(0, 3).join('; ')}</span>
                </div>
              )}
            </div>
          )}

          {/* Editable 10D Company Profile Dimensions */}
          <div className="pt-1 border-t border-border/60">
            <button
              type="button"
              onClick={() => setCompanyDimensionsExpanded((p) => !p)}
              className="flex items-center justify-between w-full text-xs font-semibold text-accent hover:opacity-85 cursor-pointer py-1"
            >
              <span>
                {companyDimensionsExpanded
                  ? `Hide 10 Company Dimensions (${companyStats.filled} filled · ${companyStats.blank} blank)`
                  : `Edit / Inspect 10 Company Dimensions (${companyStats.filled} filled · ${companyStats.blank} blank)`}
              </span>
              {companyDimensionsExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {companyDimensionsExpanded &&
              renderDimensionEditorList({
                defs: CI_OUR_COMPANY_PROFILE_DIMENSIONS,
                draftMap: companyDimensions,
                expandedDetails: expandedCompanyDetailKeys,
                onToggleDetails: (key) =>
                  setExpandedCompanyDetailKeys((prev) => ({ ...prev, [key]: !prev[key] })),
                onUpdate: updateCompanyDimension,
                onClear: clearCompanyDimension,
                testIdPrefix: 'our-company'
              })}
          </div>
        </div>

        {/* ============================================================ */}
        {/* 2. OUR SOLUTION PROFILE (CI-P10, 12 Dimensions)              */}
        {/* ============================================================ */}
        <div className="p-4 rounded-xl bg-bg-primary border border-border space-y-3 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Layers className="h-4 w-4 text-accent shrink-0" />
                <h4 className="text-xs font-bold text-text-primary uppercase tracking-wide">
                  Our Solution Profile (12D)
                </h4>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium ${getReviewStatusBadgeClass(
                    ourSolutionProfile?.review_status || 'Not Started'
                  )}`}
                >
                  {ourSolutionProfile?.review_status || 'Not Started'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-secondary tabular-nums">
                <span>
                  <strong className="text-text-primary">{solutionStats.filled}</strong>/{solutionStats.total} filled ·{' '}
                  <strong className={solutionStats.blank > 0 ? 'text-accent' : 'text-emerald-500'}>
                    {solutionStats.blank} blank
                  </strong>
                </span>
                {ourSolutionProfile?.overall_completeness && (
                  <span>
                    Completeness:{' '}
                    <strong className="text-text-primary">
                      {ourSolutionProfile.overall_completeness}
                    </strong>
                  </span>
                )}
                {solutionConfidenceLabel && (
                  <span>
                    Conf: <strong className="text-text-primary">{solutionConfidenceLabel}</strong>
                  </span>
                )}
              </div>
            </div>

            {canEdit && (
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handlePrefillFromOpportunity}
                  title="Non-destructive helper: fills empty inputs from Opportunity context without running AI"
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-lg border border-border bg-bg-surface text-text-secondary hover:text-text-primary hover:border-accent/50 whitespace-nowrap cursor-pointer"
                >
                  <Wand2 className="h-3 w-3 text-accent" />
                  <span>Pre-fill</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy || !solutionCanSave}
                  onClick={() => void onSaveOurSolutionProfile(solutionPayload())}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-border bg-bg-surface text-text-primary hover:border-accent/50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  {busyAction === 'save_our_solution' ? (
                    <RefreshCw className="h-3 w-3 animate-spin" />
                  ) : (
                    <Save className="h-3 w-3" />
                  )}
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy || !solutionMandatoryReady}
                  onClick={() => void onAutofillOurSolutionProfile(solutionPayload())}
                  title={
                    solutionStats.blank === 0
                      ? 'All 12 dimensions already have content — AI will not overwrite them'
                      : `AI will fill only the ${solutionStats.blank} blank dimension(s) and preserve ${solutionStats.filled} filled dimension(s)`
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-border bg-bg-surface text-text-primary hover:border-accent/50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  {busyAction === 'autofill_our_solution' ? (
                    <RefreshCw className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3 text-accent" />
                  )}
                  <span>
                    {solutionStats.blank === 0
                      ? 'AI Autofill 12D (0 blank)'
                      : solutionStats.filled > 0
                        ? `AI Autofill (${solutionStats.blank} blank)`
                        : 'AI Autofill 12D'}
                  </span>
                </button>
                {ourSolutionProfile?.id && ourSolutionProfile.review_status !== 'User Approved' && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onApproveOurSolutionProfile()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-accent text-black hover:opacity-90 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Approve</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Pending AI Draft Protection Banner */}
          {solutionDraft && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-start gap-2 text-amber-500 min-w-0">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-bold">Pending AI Draft Available</div>
                  <div className="text-[11px] text-text-secondary">
                    Your approved profile was protected. Review or apply draft generated{' '}
                    {formatCiDate(ourSolutionProfile?.draft_generated_at)}.
                  </div>
                </div>
              </div>
              {canEdit && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onApproveOurSolutionProfile({ discardDraft: true })}
                    className="px-2.5 py-1 rounded-lg border border-border bg-bg-surface text-[11px] text-text-secondary hover:text-text-primary cursor-pointer"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onApproveOurSolutionProfile({ acceptDraft: true })}
                    className="px-2.5 py-1 rounded-lg bg-accent text-black font-bold text-[11px] hover:opacity-90 cursor-pointer"
                  >
                    Accept Draft
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Mandatory Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1 text-xs">
              <span className="text-text-secondary font-medium">
                Solution Name <span className="text-rose-500">*</span>
              </span>
              <input
                type="text"
                disabled={!canEdit || isBusy}
                value={solutionName}
                onChange={(e) => setSolutionName(e.target.value)}
                placeholder="e.g., RevOS Revenue Platform"
                className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent disabled:opacity-60"
              />
            </label>

            <div className="space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-text-secondary font-medium">
                  Solution Category <span className="text-rose-500">*</span>
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomCategoryMode((prev) => !prev);
                      setSolutionCategoryCode(null);
                    }}
                    className="text-[10px] text-accent hover:underline cursor-pointer"
                  >
                    {customCategoryMode ? 'Use 66 Categories' : 'Custom'}
                  </button>
                )}
              </div>
              {customCategoryMode ? (
                <input
                  type="text"
                  disabled={!canEdit || isBusy}
                  value={solutionCategory}
                  onChange={(e) => {
                    setSolutionCategory(e.target.value);
                    setSolutionCategoryCode(null);
                  }}
                  placeholder="Custom solution category"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent disabled:opacity-60"
                />
              ) : (
                <StyledTaxonomyDropdown
                  disabled={!canEdit || isBusy}
                  value={solutionCategory}
                  placeholder="Select solution category…"
                  emptyClearLabel="Select solution category…"
                  groups={VE_CATEGORY_GROUPS}
                  trailingOptions={[
                    { value: 'Not Yet Determined', label: 'Not Yet Determined' }
                  ]}
                  ariaLabel="Solution Category"
                  testId="ci-solution-category-dropdown"
                  onChange={(nextName) => {
                    setSolutionCategory(nextName);
                    const matched = VE_CATEGORY_OPTIONS.find((c) => c.name === nextName);
                    setSolutionCategoryCode(
                      matched
                        ? matched.id
                        : nextName === 'Not Yet Determined'
                          ? 'not_yet_determined'
                          : null
                    );
                  }}
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1 text-xs">
              <span className="text-text-secondary font-medium block">
                Target Industry <span className="text-rose-500">*</span>
              </span>
              <StyledTaxonomyDropdown
                disabled={!canEdit || isBusy}
                value={industrySelection}
                placeholder="Select target industry…"
                emptyClearLabel="Select target industry…"
                options={sectorDropdownOptions}
                ariaLabel="Target Industry"
                testId="ci-target-industry-dropdown"
                onChange={(nextSectorName) => {
                  setIndustrySelection(nextSectorName);
                  const nextSector = VE_BUSINESS_SECTORS.find(
                    (s) => s.name === nextSectorName
                  );
                  if (
                    !nextSector ||
                    !nextSector.segments.some((seg) => seg.name === segmentDetail)
                  ) {
                    setSegmentDetail('');
                  }
                }}
              />
            </div>
            <div className="space-y-1 text-xs">
              <span className="text-text-secondary font-medium block">
                Customer Segment / Vertical Focus (optional)
              </span>
              <StyledTaxonomyDropdown
                disabled={!canEdit || isBusy || !selectedSector}
                value={segmentDetail}
                placeholder={
                  selectedSector
                    ? `Select segment (${selectedSector.segments.length} available)…`
                    : 'Select Target Industry first…'
                }
                emptyClearLabel="All / Unspecified"
                options={segmentDropdownOptions}
                ariaLabel="Customer Segment / Vertical Focus"
                testId="ci-customer-segment-dropdown"
                onChange={(nextSegment) => setSegmentDetail(nextSegment)}
              />
            </div>
          </div>

          <label className="space-y-1 text-xs block">
            <span className="text-text-secondary font-medium">
              Solution Description <span className="text-rose-500">*</span>
            </span>
            <textarea
              rows={2}
              disabled={!canEdit || isBusy}
              value={solutionDescription}
              onChange={(e) => setSolutionDescription(e.target.value)}
              placeholder="Proposed modules, architecture scope, and core customer problem solved for this opportunity."
              className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent custom-scrollbar-vertical disabled:opacity-60"
            />
          </label>

          <label className="space-y-1 text-xs block">
            <span className="text-text-secondary font-medium">
              Known Solution Aliases / SKUs (comma-separated, for own-entity exclusion)
            </span>
            <input
              type="text"
              disabled={!canEdit || isBusy}
              value={solutionAliasesText}
              onChange={(e) => setSolutionAliasesText(e.target.value)}
              placeholder="e.g., RevOS Suite, Platform Core"
              className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent disabled:opacity-60"
            />
          </label>

          {/* Summary Highlights */}
          {(solutionDifferentiators.length > 0 ||
            solutionValueProps.length > 0 ||
            solutionLimitations.length > 0) && (
            <div className="p-2.5 rounded-lg bg-bg-surface border border-border/80 space-y-1.5 text-[11px]">
              {solutionDifferentiators.length > 0 && (
                <div>
                  <span className="font-semibold text-emerald-500">Potential Differentiators: </span>
                  <span className="text-text-secondary">{solutionDifferentiators.slice(0, 3).join('; ')}</span>
                </div>
              )}
              {solutionValueProps.length > 0 && (
                <div>
                  <span className="font-semibold text-text-primary">Business Value: </span>
                  <span className="text-text-secondary">{solutionValueProps.slice(0, 3).join('; ')}</span>
                </div>
              )}
              {solutionLimitations.length > 0 && (
                <div>
                  <span className="font-semibold text-amber-500">Known Limitations: </span>
                  <span className="text-text-secondary">{solutionLimitations.slice(0, 3).join('; ')}</span>
                </div>
              )}
            </div>
          )}

          {/* Editable 12D Solution Profile Dimensions */}
          <div className="pt-1 border-t border-border/60">
            <button
              type="button"
              onClick={() => setSolutionDimensionsExpanded((p) => !p)}
              className="flex items-center justify-between w-full text-xs font-semibold text-accent hover:opacity-85 cursor-pointer py-1"
            >
              <span>
                {solutionDimensionsExpanded
                  ? `Hide 12 Solution Dimensions (${solutionStats.filled} filled · ${solutionStats.blank} blank)`
                  : `Edit / Inspect 12 Solution Dimensions (${solutionStats.filled} filled · ${solutionStats.blank} blank)`}
              </span>
              {solutionDimensionsExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {solutionDimensionsExpanded &&
              renderDimensionEditorList({
                defs: CI_OUR_SOLUTION_PROFILE_DIMENSIONS,
                draftMap: solutionDimensions,
                expandedDetails: expandedSolutionDetailKeys,
                onToggleDetails: (key) =>
                  setExpandedSolutionDetailKeys((prev) => ({ ...prev, [key]: !prev[key] })),
                onUpdate: updateSolutionDimension,
                onClear: clearSolutionDimension,
                testIdPrefix: 'our-solution'
              })}
          </div>
        </div>
      </div>
    </div>
  );
};
