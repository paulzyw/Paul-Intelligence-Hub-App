import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  History,
  Layers,
  Link2,
  Loader2,
  RefreshCw,
  Save,
  Sparkles
} from 'lucide-react';
import { getVEConfigurationService } from '../config';
import { valueEngineeringService } from '../services/valueEngineeringService';
import type {
  VELinkableOpportunity,
  VEProjectDetailPayload
} from '../types';
import { formatVEDateTime } from '../services/valueEngineeringService';
import {
  CustomerSegmentSelector,
  RevenueMotionSelector,
  SolutionCategorySelector
} from './VEClassificationSelectors';
import { VEStatusTag, getClassificationStatusMeta } from './VEStatusLabel';
import {
  CanvasColumnKey,
  loadCanonicalPipelinePortfolio,
  resolveCanvasColumn
} from '../../pipeline/services/pipelinePortfolioLoader';
import { getActiveRevOSUserId, getScopedStorageItem } from '../../utils/userIsolation';

type PipelineCanvasLinkOption = VELinkableOpportunity & {
  canvas_column: CanvasColumnKey;
  pipeline_stage: string;
};

function renderProfileList(raw: unknown, maxItems = 5): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .slice(0, maxItems)
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          return String(
            obj.name ||
              obj.challenge_name ||
              obj.kpi_name ||
              obj.theme_name ||
              obj.title ||
              obj.label ||
              obj.capability_name ||
              obj.description ||
              ''
          ).trim();
        }
        return '';
      })
      .filter(Boolean);
  }
  if (typeof raw === 'string') return [raw];
  if (typeof raw === 'object') {
    return Object.values(raw as Record<string, unknown>)
      .flatMap((v) => (typeof v === 'string' ? [v] : []))
      .slice(0, maxItems);
  }
  return [];
}

export interface VEInitialContextViewProps {
  detail: VEProjectDetailPayload;
  organizationId: string | null;
  onRefreshProject: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export const VEInitialContextView: React.FC<VEInitialContextViewProps> = ({
  detail,
  organizationId,
  onRefreshProject,
  onNotice,
  onError
}) => {
  const { project, snapshots, open_impact_flags, latest_ai_context_runs } = detail;

  const veConfig = useMemo(() => getVEConfigurationService(), []);
  const sectors = useMemo(() => veConfig.listBusinessSectors(), [veConfig]);
  const revenueMotions = useMemo(() => veConfig.listRevenueMotions(), [veConfig]);
  const domains = useMemo(() => veConfig.listSolutionDomains(), [veConfig]);

  // Editable form fields
  const [projectName, setProjectName] = useState(project.project_name);
  const [customerOrgName, setCustomerOrgName] = useState(project.customer_organization_name);
  const [customerOrgRef, setCustomerOrgRef] = useState(project.customer_organization_reference || '');
  const [projectObjective, setProjectObjective] = useState(project.project_objective || '');
  const [projectDescription, setProjectDescription] = useState(project.project_description || '');
  const [customerBackground, setCustomerBackground] = useState(project.customer_background || '');

  const [segmentId, setSegmentId] = useState(project.customer_business_segment_id || 'not_yet_determined');
  const [secondarySegmentIds, setSecondarySegmentIds] = useState<string[]>(project.secondary_segment_ids || []);
  const [semId, setSemId] = useState(project.solution_engagement_motion_id || 'not_yet_determined');
  const [cgmId, setCgmId] = useState(project.customer_growth_motion_id || 'not_yet_determined');
  const [solutionCategoryId, setSolutionCategoryId] = useState(project.primary_solution_category_id || 'not_yet_determined');
  const [secondarySolutionCategoryIds, setSecondarySolutionCategoryIds] = useState<string[]>(
    project.secondary_solution_category_ids || []
  );

  const financialModel = detail.financial_model;
  const isMonthlyModel = financialModel?.analysis_period_unit === 'month';
  const currentAnnualHorizon = isMonthlyModel
    ? 3
    : Math.max(1, Math.min(20, Math.round(financialModel?.analysis_period_count || 3)));
  const [analysisHorizonYears, setAnalysisHorizonYears] = useState<string>(String(currentAnnualHorizon));

  // Sub-panel tabs inside Step 1 for crisp single-level layout
  const [activeEditorTab, setActiveEditorTab] = useState<'overview' | 'segment' | 'motion' | 'solution'>('overview');

  const [savingContext, setSavingContext] = useState(false);
  const [rebuildingSnapshot, setRebuildingSnapshot] = useState(false);
  const [runningAi, setRunningAi] = useState(false);
  const [updatingStep, setUpdatingStep] = useState(false);
  const [resolvingFlagId, setResolvingFlagId] = useState<string | null>(null);
  const [resolvingAllFlags, setResolvingAllFlags] = useState(false);

  const linkedOppValue =
    project.primary_opportunity_id &&
    (project.primary_opportunity_source === 'opportunities' ||
      project.primary_opportunity_source === 'pipeline_opportunities')
      ? `${project.primary_opportunity_source}:${project.primary_opportunity_id}`
      : '';

  // Opportunity linking (strictly sourced from Pipeline Canvas, deduplicated 1:1)
  const [linkableOpps, setLinkableOpps] = useState<PipelineCanvasLinkOption[]>([]);
  const [loadingOpps, setLoadingOpps] = useState(false);
  const [selectedOppToLink, setSelectedOppToLink] = useState(linkedOppValue);
  const [linkingOpp, setLinkingOpp] = useState(false);

  const step1 = (detail.workflow_steps || []).find((s) => s.step_number === 1);

  useEffect(() => {
    setProjectName(project.project_name);
    setCustomerOrgName(project.customer_organization_name);
    setCustomerOrgRef(project.customer_organization_reference || '');
    setProjectObjective(project.project_objective || '');
    setProjectDescription(project.project_description || '');
    setCustomerBackground(project.customer_background || '');
    setSegmentId(project.customer_business_segment_id || 'not_yet_determined');
    setSecondarySegmentIds(project.secondary_segment_ids || []);
    setSemId(project.solution_engagement_motion_id || 'not_yet_determined');
    setCgmId(project.customer_growth_motion_id || 'not_yet_determined');
    setSolutionCategoryId(project.primary_solution_category_id || 'not_yet_determined');
    setSecondarySolutionCategoryIds(project.secondary_solution_category_ids || []);
    setAnalysisHorizonYears(String(currentAnnualHorizon));
    setSelectedOppToLink(linkedOppValue);
  }, [project, currentAnnualHorizon, linkedOppValue]);

  useEffect(() => {
    let active = true;
    setLoadingOpps(true);

    Promise.allSettled([
      loadCanonicalPipelinePortfolio({ forceRefresh: true }),
      valueEngineeringService.listLinkableOpportunities({ organizationId })
    ])
      .then(([canvasRes, engineRes]) => {
        if (!active) return;

        const canvasItems = canvasRes.status === 'fulfilled' ? canvasRes.value : [];
        const engineItems = engineRes.status === 'fulfilled' ? engineRes.value : [];

        const realLeadOppById = new Map<string, VELinkableOpportunity>();
        engineItems.forEach((o) => {
          if (o.source === 'opportunities' && o.id) {
            realLeadOppById.set(o.id, o);
          }
        });

        let deletedLeadOppIds = new Set<string>();
        try {
          const uid = getActiveRevOSUserId();
          const stored = getScopedStorageItem('sql_opportunity_table_deleted_ids', uid);
          if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed)) {
              deletedLeadOppIds = new Set(parsed.filter(Boolean));
            }
          }
        } catch {
          // Ignore malformed local cache
        }

        const nextCanvasOpps: PipelineCanvasLinkOption[] = [];
        const seenLinkKeys = new Set<string>();
        const representedLeadOppIds = new Set<string>();
        const seenDisplaySignatures = new Set<string>();

        const makeSignature = (customer?: string | null, opp?: string | null) =>
          `${String(customer || '').trim().toLowerCase()}::${String(opp || '').trim().toLowerCase()}`;

        // Strictly source options from Pipeline Canvas cards, preferring pipeline_opportunities rows
        canvasItems.forEach((item) => {
          const canvasCol = resolveCanvasColumn(item);
          const pipeOpp = item.pipeline_opp;

          if (pipeOpp?.id) {
            const key = `pipeline_opportunities:${pipeOpp.id}`;
            if (seenLinkKeys.has(key)) return;
            const customerName = item.company_name || pipeOpp.customer_name;
            const opportunityName = item.opportunity_name || pipeOpp.opportunity_name;
            const sig = makeSignature(customerName, opportunityName);
            if (sig !== '::' && seenDisplaySignatures.has(sig)) return;

            seenLinkKeys.add(key);
            if (sig !== '::') seenDisplaySignatures.add(sig);
            if (pipeOpp.opportunity_id) representedLeadOppIds.add(pipeOpp.opportunity_id);
            if (item.id) representedLeadOppIds.add(item.id);

            nextCanvasOpps.push({
              id: pipeOpp.id,
              source: 'pipeline_opportunities',
              pipeline_id: pipeOpp.pipeline_id || null,
              opportunity_name: opportunityName,
              customer_name: customerName,
              industry: item.industry || pipeOpp.industry_name || null,
              revenue_motion: item.revenue_motion || pipeOpp.revenue_motion_name || null,
              deal_value: item.estimated_value ?? pipeOpp.deal_value ?? null,
              currency: pipeOpp.currency || 'USD',
              sales_stage: item.pipeline_stage || pipeOpp.pipeline_stage || pipeOpp.sales_stage || null,
              lifecycle_status: pipeOpp.lifecycle_status || null,
              expected_close_date: item.expected_close_date || pipeOpp.expected_close_date || null,
              updated_at: pipeOpp.updated_at || new Date().toISOString(),
              canvas_column: canvasCol,
              pipeline_stage: item.pipeline_stage || canvasCol
            });
          }
        });

        // Include Column 1 Pipeline Canvas cards backed by Lead Qualification `opportunities` (no duplicate)
        canvasItems.forEach((item) => {
          if (item.pipeline_opp?.id) return;
          const canvasCol = resolveCanvasColumn(item);
          const matchedLeadOpp = realLeadOppById.get(item.id);
          if (!matchedLeadOpp || deletedLeadOppIds.has(item.id)) return;
          if (representedLeadOppIds.has(matchedLeadOpp.id)) return;

          const key = `opportunities:${matchedLeadOpp.id}`;
          if (seenLinkKeys.has(key)) return;
          const customerName = item.company_name || matchedLeadOpp.customer_name;
          const opportunityName = item.opportunity_name || matchedLeadOpp.opportunity_name;
          const sig = makeSignature(customerName, opportunityName);
          if (sig !== '::' && seenDisplaySignatures.has(sig)) return;

          seenLinkKeys.add(key);
          if (sig !== '::') seenDisplaySignatures.add(sig);
          representedLeadOppIds.add(matchedLeadOpp.id);

          nextCanvasOpps.push({
            ...matchedLeadOpp,
            opportunity_name: opportunityName,
            customer_name: customerName,
            industry: item.industry || matchedLeadOpp.industry || null,
            revenue_motion: item.revenue_motion || matchedLeadOpp.revenue_motion || null,
            deal_value: item.estimated_value ?? matchedLeadOpp.deal_value ?? null,
            sales_stage: item.pipeline_stage || item.opportunity_stage || matchedLeadOpp.sales_stage,
            expected_close_date: item.expected_close_date || matchedLeadOpp.expected_close_date || null,
            canvas_column: canvasCol,
            pipeline_stage: item.pipeline_stage || canvasCol
          });
        });

        setLinkableOpps(nextCanvasOpps);
      })
      .catch(() => {
        if (active) setLinkableOpps([]);
      })
      .finally(() => {
        if (active) setLoadingOpps(false);
      });

    return () => {
      active = false;
    };
  }, [organizationId]);

  const livePackage = useMemo(
    () =>
      veConfig.getRuntimePackage({
        ve_project_id: project.id,
        stage: 'initial_context',
        classification: {
          customer_business_segment_id: segmentId,
          secondary_segment_ids: secondarySegmentIds,
          solution_engagement_motion_id: semId,
          customer_growth_motion_id: cgmId,
          solution_category_id: solutionCategoryId,
          secondary_solution_category_ids: secondarySolutionCategoryIds
        }
      }),
    [
      veConfig,
      project.id,
      segmentId,
      secondarySegmentIds,
      semId,
      cgmId,
      solutionCategoryId,
      secondarySolutionCategoryIds
    ]
  );

  const parsedHorizonInput = Number(analysisHorizonYears);
  const resolvedHorizonYears =
    analysisHorizonYears.trim() !== '' && Number.isFinite(parsedHorizonInput)
      ? Math.max(1, Math.min(20, Math.round(parsedHorizonInput)))
      : currentAnnualHorizon;
  const horizonChanged = !isMonthlyModel && resolvedHorizonYears !== currentAnnualHorizon;

  const projectFieldsChanged = useMemo(
    () =>
      projectName !== project.project_name ||
      customerOrgName !== project.customer_organization_name ||
      customerOrgRef !== (project.customer_organization_reference || '') ||
      projectObjective !== (project.project_objective || '') ||
      projectDescription !== (project.project_description || '') ||
      customerBackground !== (project.customer_background || '') ||
      segmentId !== project.customer_business_segment_id ||
      JSON.stringify(secondarySegmentIds) !== JSON.stringify(project.secondary_segment_ids || []) ||
      semId !== project.solution_engagement_motion_id ||
      cgmId !== project.customer_growth_motion_id ||
      solutionCategoryId !== project.primary_solution_category_id ||
      JSON.stringify(secondarySolutionCategoryIds) !==
        JSON.stringify(project.secondary_solution_category_ids || []),
    [
      project,
      projectName,
      customerOrgName,
      customerOrgRef,
      projectObjective,
      projectDescription,
      customerBackground,
      segmentId,
      secondarySegmentIds,
      semId,
      cgmId,
      solutionCategoryId,
      secondarySolutionCategoryIds
    ]
  );

  const hasUnsavedChanges = projectFieldsChanged || horizonChanged;

  const handleSaveContext = async () => {
    if (!projectName.trim() || !customerOrgName.trim()) {
      onError('Project Name and Customer Organization Name are required.');
      return;
    }
    if (
      !isMonthlyModel &&
      (!Number.isInteger(parsedHorizonInput) || parsedHorizonInput < 1 || parsedHorizonInput > 20)
    ) {
      onError('Financial Analysis Horizon must be a whole number between 1 and 20 years.');
      return;
    }
    setSavingContext(true);
    try {
      let newSnapshotVersion: number | null = null;
      if (projectFieldsChanged) {
        const res = await valueEngineeringService.updateProject(
          {
            ve_project_id: project.id,
            project_name: projectName.trim(),
            customer_organization_name: customerOrgName.trim(),
            customer_organization_reference: customerOrgRef.trim() || null,
            project_description: projectDescription.trim(),
            project_objective: projectObjective.trim(),
            customer_background: customerBackground.trim(),
            customer_business_segment_id: segmentId,
            secondary_segment_ids: secondarySegmentIds,
            solution_engagement_motion_id: semId,
            customer_growth_motion_id: cgmId,
            primary_solution_category_id: solutionCategoryId,
            secondary_solution_category_ids: secondarySolutionCategoryIds
          },
          { organizationId }
        );
        newSnapshotVersion = res.new_snapshot?.version_number ?? null;
      }

      if (horizonChanged) {
        await valueEngineeringService.upsertFinancialModel(
          {
            ve_project_id: project.id,
            model_name: financialModel?.model_name || `${projectName.trim()} Financial Model`,
            reporting_currency: financialModel?.reporting_currency || 'USD',
            analysis_period_count: resolvedHorizonYears,
            analysis_period_unit: 'year',
            annual_discount_rate: financialModel?.annual_discount_rate ?? 0.095,
            cash_flow_timing: financialModel?.cash_flow_timing || 'end_of_period',
            model_status: financialModel?.model_status || 'draft'
          },
          { organizationId }
        );
      }

      await onRefreshProject();
      onNotice(
        newSnapshotVersion
          ? horizonChanged
            ? `Saved updates, created Context Snapshot v${newSnapshotVersion}, and set Financial Horizon to ${resolvedHorizonYears} ${resolvedHorizonYears === 1 ? 'year' : 'years'}.`
            : `Saved updates and created Context Snapshot v${newSnapshotVersion}.`
          : horizonChanged
            ? `Updated Financial Analysis Horizon to ${resolvedHorizonYears} ${resolvedHorizonYears === 1 ? 'year' : 'years'}.`
            : 'Project context changes saved.'
      );
    } catch (err: any) {
      onError(err?.message || 'Failed to save project context changes.');
    } finally {
      setSavingContext(false);
    }
  };

  const handleRebuildSnapshot = async () => {
    setRebuildingSnapshot(true);
    try {
      const snap = await valueEngineeringService.rebuildContextSnapshot(project.id, { organizationId });
      await onRefreshProject();
      onNotice(`Context Snapshot v${snap.version_number} created.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to rebuild context snapshot.');
    } finally {
      setRebuildingSnapshot(false);
    }
  };

  const handleLinkOpportunity = async () => {
    if (!selectedOppToLink) return;
    const [src, id] = selectedOppToLink.split(':');
    if ((src !== 'opportunities' && src !== 'pipeline_opportunities') || !id) return;

    setLinkingOpp(true);
    try {
      await valueEngineeringService.linkOpportunity(
        {
          ve_project_id: project.id,
          primary_opportunity_id: id,
          primary_opportunity_source: src
        },
        { organizationId }
      );
      setSelectedOppToLink(`${src}:${id}`);
      await onRefreshProject();
      onNotice('Linked RevOS opportunity context and recorded a new snapshot.');
    } catch (err: any) {
      onError(err?.message || 'Failed to link RevOS opportunity.');
    } finally {
      setLinkingOpp(false);
    }
  };

  const handleRunAiAnalysis = async () => {
    setRunningAi(true);
    try {
      await valueEngineeringService.runAiContextAnalysis(project.id, { organizationId });
      await onRefreshProject();
      onNotice('VE-AI-01 Customer Context Analysis completed. Review findings below before confirming changes.');
    } catch (err: any) {
      onError(err?.message || 'VE-AI-01 analysis failed.');
    } finally {
      setRunningAi(false);
    }
  };

  const handleToggleStep1 = async () => {
    try {
      setUpdatingStep(true);
      const nextStatus = step1?.workflow_status === 'completed' ? 'in_progress' : 'completed';
      await valueEngineeringService.updateWorkflowStepStatus(
        {
          ve_project_id: project.id,
          step_number: 1,
          workflow_status: nextStatus
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(nextStatus === 'completed' ? 'Step 1 marked completed.' : 'Step 1 reopened.');
    } catch (err: any) {
      onError(err?.message || 'Failed to update Step 1 status.');
    } finally {
      setUpdatingStep(false);
    }
  };

  const handleResolveImpactFlag = async (flagId: string, status: 'resolved' | 'dismissed') => {
    setResolvingFlagId(flagId);
    try {
      await valueEngineeringService.resolveImpactFlag(
        {
          ve_project_id: project.id,
          flag_id: flagId,
          flag_status: status
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(status === 'resolved' ? 'Impact flag marked as resolved.' : 'Impact flag dismissed.');
    } catch (err: any) {
      onError(err?.message || `Failed to mark impact flag as ${status}.`);
    } finally {
      setResolvingFlagId(null);
    }
  };

  const handleResolveAllImpactFlags = async () => {
    if (open_impact_flags.length === 0) return;
    setResolvingAllFlags(true);
    try {
      const results = await Promise.allSettled(
        open_impact_flags.map((flag) =>
          valueEngineeringService.resolveImpactFlag(
            {
              ve_project_id: project.id,
              flag_id: flag.id,
              flag_status: 'resolved'
            },
            { organizationId }
          )
        )
      );
      const failedCount = results.filter((r) => r.status === 'rejected').length;
      const succeededCount = results.length - failedCount;
      await onRefreshProject();
      if (failedCount > 0) {
        onError(
          `Resolved ${succeededCount} flag${succeededCount === 1 ? '' : 's'}, but ${failedCount} failed to update.`
        );
      } else {
        onNotice(
          `Resolved all ${succeededCount} open impact flag${succeededCount === 1 ? '' : 's'}.`
        );
      }
    } catch (err: any) {
      onError(err?.message || 'Failed to resolve impact flags.');
    } finally {
      setResolvingAllFlags(false);
    }
  };

  const latestAiRun = latest_ai_context_runs[0] || null;
  const aiResult = latestAiRun?.output_payload || null;

  const applyAiSuggestedClassifications = () => {
    if (!aiResult) return;
    if (aiResult.customer_context?.business_segment_id) {
      setSegmentId(aiResult.customer_context.business_segment_id);
    }
    if (aiResult.revenue_motion_context?.solution_engagement_motion_id) {
      setSemId(aiResult.revenue_motion_context.solution_engagement_motion_id);
    }
    if (aiResult.revenue_motion_context?.customer_growth_motion_id) {
      setCgmId(aiResult.revenue_motion_context.customer_growth_motion_id);
    }
    if (aiResult.solution_context?.solution_category_id) {
      setSolutionCategoryId(aiResult.solution_context.solution_category_id);
    }
    onNotice('Loaded AI classification suggestions into the draft editor. Click "Save Context & Snapshot" to confirm.');
  };

  const clsMeta = getClassificationStatusMeta(project.classification_status);
  const segProfile = livePackage.contextual_intelligence.segment_profile;
  const solProfile = livePackage.contextual_intelligence.solution_category_profile;
  const oppCtx = project.opportunity_context as Record<string, unknown> | undefined;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <section className="rounded-2xl border border-border bg-bg-surface p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
              Step 1 · VE-STEP-01
            </span>
            <VEStatusTag {...clsMeta} />
          </div>
          <h2 className="text-lg font-bold text-text-primary">
            Project Context, 3D Classification &amp; Snapshot Governance
          </h2>
          <p className="text-xs text-text-secondary">
            Saving edits to context or classifications automatically appends an immutable context snapshot and flags downstream work for review.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <button
            type="button"
            disabled={savingContext || !hasUnsavedChanges}
            onClick={handleSaveContext}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {savingContext ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>{savingContext ? 'Saving...' : hasUnsavedChanges ? 'Save Context & Snapshot' : 'Saved'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleStep1}
            disabled={updatingStep || hasUnsavedChanges}
            title={hasUnsavedChanges ? 'Save your context edits before marking Step 1 complete' : undefined}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 ${
              step1?.workflow_status === 'completed'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                : 'bg-bg-primary text-text-primary border-border hover:border-accent/40'
            }`}
          >
            {updatingStep ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            <span>{step1?.workflow_status === 'completed' ? 'Completed' : 'Mark Step 1 Complete'}</span>
          </button>
        </div>
      </section>

      {open_impact_flags.length > 0 && (
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Open Downstream Impact Flags ({open_impact_flags.length})</span>
            </div>
            {open_impact_flags.length > 1 && (
              <button
                type="button"
                disabled={resolvingAllFlags || Boolean(resolvingFlagId)}
                onClick={handleResolveAllImpactFlags}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-black text-[11px] font-bold hover:opacity-90 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {resolvingAllFlags ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3 w-3" />
                )}
                <span>{resolvingAllFlags ? 'Resolving...' : 'Resolve All'}</span>
              </button>
            )}
          </div>
          <ul className="space-y-2 text-xs text-amber-800 dark:text-amber-200">
            {open_impact_flags.map((flag) => {
              const busy = resolvingFlagId === flag.id || resolvingAllFlags;
              return (
                <li
                  key={flag.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-amber-500/20 first:pt-0 first:border-t-0"
                >
                  <div className="min-w-0 leading-relaxed">
                    <span>{flag.change_summary}</span>{' '}
                    <span className="font-mono text-[11px] opacity-80 whitespace-nowrap">
                      ({formatVEDateTime(flag.created_at)})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busy || Boolean(resolvingFlagId)}
                      onClick={() => handleResolveImpactFlag(flag.id, 'resolved')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-600/40 dark:border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 text-[11px] font-semibold text-amber-900 dark:text-amber-200 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      {resolvingFlagId === flag.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      <span>Resolve</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || Boolean(resolvingFlagId)}
                      onClick={() => handleResolveImpactFlag(flag.id, 'dismissed')}
                      className="px-2.5 py-1 rounded-lg border border-amber-600/30 dark:border-amber-400/30 bg-bg-surface/60 hover:bg-bg-surface text-[11px] font-medium text-amber-900 dark:text-amber-200 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      Dismiss
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Editor Tabs */}
      <section className="rounded-2xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-4 py-3 border-b border-border bg-bg-primary/40 flex items-center gap-1.5 overflow-x-auto">
          {[
            { id: 'overview', label: 'Project Basics & Opportunity' },
            { id: 'segment', label: 'Business Segment (12 / 80)' },
            { id: 'motion', label: 'Revenue Motion (SEM & CGM)' },
            { id: 'solution', label: 'Solution Category (15 / 66)' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveEditorTab(tab.id as typeof activeEditorTab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeEditorTab === tab.id
                  ? 'bg-accent text-black font-bold'
                  : 'text-text-secondary hover:text-text-primary hover:bg-bg-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-5">
          {activeEditorTab === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-primary">
                    VE Project Name
                  </label>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-primary">
                    Customer Organization Name
                  </label>
                  <input
                    type="text"
                    value={customerOrgName}
                    onChange={(e) => setCustomerOrgName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-primary">
                    Customer Reference Code
                  </label>
                  <input
                    type="text"
                    value={customerOrgRef}
                    onChange={(e) => setCustomerOrgRef(e.target.value)}
                    placeholder="Optional CRM account ID"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="ve-step1-horizon-years" className="block text-xs font-semibold text-text-primary">
                    Financial Analysis Horizon (Years)
                  </label>
                  {isMonthlyModel ? (
                    <div className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary/60 text-xs font-mono tabular-nums text-text-secondary">
                      {financialModel?.analysis_period_count} Months (Step 11)
                    </div>
                  ) : (
                    <input
                      id="ve-step1-horizon-years"
                      type="number"
                      min={1}
                      max={20}
                      step={1}
                      value={analysisHorizonYears}
                      onChange={(e) => setAnalysisHorizonYears(e.target.value)}
                      onBlur={() => setAnalysisHorizonYears(String(resolvedHorizonYears))}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs font-mono tabular-nums text-text-primary focus:outline-none focus:border-accent"
                    />
                  )}
                  <p className="text-[11px] text-text-secondary">
                    {isMonthlyModel
                      ? 'Monthly granularity active; adjust in Step 11.'
                      : '1–20 years (default: 3). Drives Step 10–13 period count.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-primary">
                    Primary VE Engagement Objective
                  </label>
                  <textarea
                    rows={3}
                    value={projectObjective}
                    onChange={(e) => setProjectObjective(e.target.value)}
                    placeholder="Describe the executive investment goal and transformation objective..."
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent custom-scrollbar-vertical"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-primary">
                    Customer Business Background
                  </label>
                  <textarea
                    rows={3}
                    value={customerBackground}
                    onChange={(e) => setCustomerBackground(e.target.value)}
                    placeholder="Customer operational footprint, scale, and operating realities..."
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-primary">
                  Project Description
                </label>
                <textarea
                  rows={2}
                  value={projectDescription}
                  onChange={(e) => setProjectDescription(e.target.value)}
                  placeholder="Engagement scope and notes..."
                  className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                />
              </div>

              {/* Linked Opportunity Panel */}
              <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
                    <Link2 className="h-3.5 w-3.5 text-accent" />
                    <span>RevOS Opportunity Link</span>
                  </div>
                  <span className="text-[11px] text-text-secondary">
                    {project.primary_opportunity_id
                      ? `Linked: ${String(oppCtx?.opportunity_name || project.primary_opportunity_id)} (${project.primary_opportunity_source})`
                      : 'Standalone project (no linked opportunity)'}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <select
                    value={selectedOppToLink}
                    onChange={(e) => setSelectedOppToLink(e.target.value)}
                    disabled={loadingOpps}
                    className="flex-1 px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary focus:outline-none focus:border-accent disabled:opacity-60"
                  >
                    <option value="">
                      {loadingOpps
                        ? 'Loading Pipeline Canvas opportunities...'
                        : linkableOpps.length === 0
                          ? 'No opportunities found in Pipeline Canvas'
                          : 'Select Pipeline Canvas opportunity to link or refresh context...'}
                    </option>
                    {linkedOppValue &&
                      !linkableOpps.some((opp) => `${opp.source}:${opp.id}` === linkedOppValue) && (
                        <option value={linkedOppValue}>
                          {`✓ ${
                            oppCtx?.customer_name ? `${String(oppCtx.customer_name)} — ` : ''
                          }${String(oppCtx?.opportunity_name || project.primary_opportunity_id)}`}
                        </option>
                      )}
                    {linkableOpps.map((opp) => {
                      const optionValue = `${opp.source}:${opp.id}`;
                      const isLinked = optionValue === linkedOppValue;
                      return (
                        <option key={optionValue} value={optionValue}>
                          {`${isLinked ? '✓ ' : ''}${opp.customer_name} — ${opp.opportunity_name} (${opp.canvas_column})`}
                        </option>
                      );
                    })}
                  </select>
                  <button
                    type="button"
                    disabled={linkingOpp || !selectedOppToLink}
                    onClick={handleLinkOpportunity}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:border-accent/40 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {linkingOpp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                    <span>{linkingOpp ? 'Linking...' : 'Link Opportunity'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeEditorTab === 'segment' && (
            <CustomerSegmentSelector
              sectors={sectors}
              primarySegmentId={segmentId}
              secondarySegmentIds={secondarySegmentIds}
              onChangePrimary={setSegmentId}
              onChangeSecondary={setSecondarySegmentIds}
            />
          )}

          {activeEditorTab === 'motion' && (
            <RevenueMotionSelector
              solutionEngagementMotions={revenueMotions.solution_engagement_motions}
              customerGrowthMotions={revenueMotions.customer_growth_motions}
              semId={semId}
              cgmId={cgmId}
              onChangeSem={setSemId}
              onChangeCgm={setCgmId}
            />
          )}

          {activeEditorTab === 'solution' && (
            <SolutionCategorySelector
              domains={domains}
              primaryCategoryId={solutionCategoryId}
              secondaryCategoryIds={secondarySolutionCategoryIds}
              onChangePrimary={setSolutionCategoryId}
              onChangeSecondary={setSecondarySolutionCategoryIds}
            />
          )}
        </div>
      </section>

      {/* Two-column Intelligence & VE-AI-01 Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left: General Contextual Intelligence (Not Customer Evidence) */}
        <section className="xl:col-span-6 rounded-2xl border border-border bg-bg-surface p-5 space-y-4">
          <div className="space-y-1 pb-3 border-b border-border/70">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-text-secondary">
                <Layers className="h-3.5 w-3.5 text-accent" />
                <span>Cross-Dimensional Intelligence</span>
              </span>
              <span className="text-[10px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400 font-semibold">
                General Guidance · Not Evidence
              </span>
            </div>
            <p className="text-[11px] text-text-secondary">
              Dynamically assembled from the frozen configuration knowledge base for your selected classifications. Validate every theme with customer discovery evidence.
            </p>
          </div>

          {!segProfile && !solProfile ? (
            <div className="py-6 text-center text-xs text-text-secondary">
              Select a Customer Business Segment and Solution Category above to inspect tailored discovery themes, KPIs, and capability guidance.
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              {segProfile && (
                <div className="space-y-2">
                  <div className="font-bold text-text-primary">
                    Segment Profile: {segProfile.segment_name}
                  </div>
                  {renderProfileList(segProfile.discovery_themes, 4).length > 0 && (
                    <div>
                      <div className="text-[11px] font-semibold text-text-secondary mb-1">
                        Discovery Themes
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-text-primary">
                        {renderProfileList(segProfile.discovery_themes, 4).map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {renderProfileList(segProfile.operational_kpis, 4).length > 0 && (
                    <div>
                      <div className="text-[11px] font-semibold text-text-secondary mb-1">
                        Reference Operational KPIs
                      </div>
                      <div className="text-[11px] text-text-primary">
                        {renderProfileList(segProfile.operational_kpis, 5).join(' · ')}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {solProfile && (
                <div className="space-y-2 pt-3 border-t border-border/70">
                  <div className="font-bold text-text-primary">
                    Solution Domain Intelligence: {solProfile.category_name}
                  </div>
                  <p className="text-[11px] text-text-secondary">{solProfile.definition}</p>
                  {renderProfileList(solProfile.discovery_themes, 4).length > 0 && (
                    <div>
                      <div className="text-[11px] font-semibold text-text-secondary mb-1">
                        Category Discovery Themes
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-text-primary">
                        {renderProfileList(solProfile.discovery_themes, 4).map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: VE-AI-01 Customer Context Analyzer */}
        <section className="xl:col-span-6 rounded-2xl border border-border bg-bg-surface p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/70">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
                <Sparkles className="h-3.5 w-3.5" />
                <span>VE-AI-01 · Customer Context Analyzer</span>
              </div>
              <p className="text-[11px] text-text-secondary mt-0.5">
                AI Proposal — requires explicit user confirmation; never overwrites confirmed records silently.
              </p>
            </div>
            <button
              type="button"
              disabled={runningAi || hasUnsavedChanges}
              onClick={handleRunAiAnalysis}
              title={hasUnsavedChanges ? 'Save your context edits before running VE-AI-01' : undefined}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {runningAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              <span>{runningAi ? 'Analyzing Context...' : aiResult ? 'Re-Run VE-AI-01' : 'Run VE-AI-01'}</span>
            </button>
          </div>

          {!aiResult ? (
            <div className="py-6 text-center space-y-2">
              <AlertCircle className="h-6 w-6 text-text-secondary mx-auto" />
              <p className="text-xs text-text-secondary max-w-md mx-auto">
                Run VE-AI-01 to evaluate customer context completeness, classification consistency, missing solution information, and initial discovery priorities.
              </p>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  AI Proposal · Confidence: {aiResult.confidence} · User Confirmation Required
                </span>
                <button
                  type="button"
                  onClick={applyAiSuggestedClassifications}
                  className="px-2.5 py-1 rounded-lg border border-accent/40 bg-accent/10 text-[11px] font-semibold text-accent hover:bg-accent/20 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Load Suggested Classifications into Editor
                </button>
              </div>

              <p className="text-xs text-text-primary leading-relaxed">
                {aiResult.analysis_summary}
              </p>

              {aiResult.discovery_priorities?.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-text-secondary uppercase tracking-wider mb-1">
                    Discovery Priorities
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-text-primary">
                    {aiResult.discovery_priorities.map((p, idx) => (
                      <li key={idx}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}

              {aiResult.information_gaps?.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-text-secondary uppercase tracking-wider mb-1">
                    Information Gaps
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-text-secondary">
                    {aiResult.information_gaps.map((g, idx) => (
                      <li key={idx}>{g}</li>
                    ))}
                  </ul>
                </div>
              )}

              {aiResult.classification_inconsistencies?.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider mb-1">
                    Classification Consistency Notes
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                    {aiResult.classification_inconsistencies.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}

              {aiResult.recommended_actions?.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-text-secondary uppercase tracking-wider mb-1">
                    Recommended Actions
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-text-primary">
                    {aiResult.recommended_actions.map((a, idx) => (
                      <li key={idx}>{a}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Immutable Context Snapshot History */}
      <section className="rounded-2xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
            <History className="h-4 w-4 text-accent" />
            <span>Context Snapshot History ({snapshots.length})</span>
          </div>
          <button
            type="button"
            disabled={rebuildingSnapshot}
            onClick={handleRebuildSnapshot}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent/40 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${rebuildingSnapshot ? 'animate-spin' : ''}`} />
            <span>{rebuildingSnapshot ? 'Rebuilding...' : 'Rebuild Snapshot'}</span>
          </button>
        </div>

        <div className="divide-y divide-border">
          {snapshots.map((snap) => (
            <div
              key={snap.id}
              className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-semibold text-text-primary flex items-center gap-2">
                  <span className="font-mono text-accent tabular-nums">
                    v{snap.version_number}
                  </span>
                  <span>{snap.change_summary}</span>
                </div>
                <div className="text-[11px] text-text-secondary mt-0.5">
                  Completeness: {snap.completeness_status} · Config v
                  {snap.classification_config_versions?.manifest_version || '1.0.0'}
                  {snap.changed_fields?.length
                    ? ` · Fields: ${snap.changed_fields.join(', ')}`
                    : ''}
                </div>
              </div>
              <div className="text-[11px] text-text-secondary tabular-nums whitespace-nowrap shrink-0">
                {formatVEDateTime(snap.created_at)}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
