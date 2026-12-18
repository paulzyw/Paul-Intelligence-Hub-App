import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitMerge,
  Layers,
  Link2,
  Loader2,
  Paperclip,
  Plus,
  Search,
  Sparkles,
  Trash2
} from 'lucide-react';
import { getVEConfigurationService } from '../config';
import type { VECanonicalValueDriver, VEValueDriverFamily } from '../config/types';
import {
  VE_SOLUTION_MAPPING_STATUS_OPTIONS,
  detectValueDriverOverlaps,
  valueEngineeringService
} from '../services/valueEngineeringService';
import type {
  VEAIValueDriverTreeResult,
  VEConfidenceLevel,
  VEProjectDetailPayload,
  VESolutionMappingRecord,
  VESolutionMappingStatus,
  VETreeNodeType,
  VEValueDriverRecord,
  VEWorkspaceSection
} from '../types';
import { VEEvidenceAttachModal } from './VEEvidenceAttachModal';

export interface VEValueDriverTreeViewProps {
  detail: VEProjectDetailPayload;
  organizationId: string | null;
  onRefreshProject: () => Promise<void>;
  onNavigateSection: (section: VEWorkspaceSection) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

export const VEValueDriverTreeView: React.FC<VEValueDriverTreeViewProps> = ({
  detail,
  organizationId,
  onRefreshProject,
  onNavigateSection,
  onNotice,
  onError
}) => {
  const { project, solution_capabilities, workflow_steps } = detail;
  const problems = detail.business_problems || [];
  const rootCauses = detail.root_causes || [];
  const valueDrivers = detail.value_drivers || [];
  const solutionMappings = detail.solution_mappings || [];
  const relationships = detail.value_driver_relationships || [];
  const evidenceLinks = detail.evidence_links || [];
  const step7 = workflow_steps.find((s) => s.step_number === 7);

  const driverFamilies: VEValueDriverFamily[] = useMemo(() => {
    try {
      return getVEConfigurationService().listValueDriverFamilies();
    } catch {
      return [];
    }
  }, []);

  const allCanonicalDrivers: VECanonicalValueDriver[] = useMemo(
    () => driverFamilies.flatMap((fam) => fam.value_drivers || []),
    [driverFamilies]
  );

  const canonicalByCode = useMemo(
    () => new Map(allCanonicalDrivers.map((d) => [d.value_driver_id, d])),
    [allCanonicalDrivers]
  );

  const overlapWarnings = useMemo(
    () => detectValueDriverOverlaps(valueDrivers, allCanonicalDrivers),
    [valueDrivers, allCanonicalDrivers]
  );

  const [activeTab, setActiveTab] = useState<'tree' | 'catalog' | 'mappings'>('tree');
  const [familyFilter, setFamilyFilter] = useState<string>('all');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [addingDriverCode, setAddingDriverCode] = useState<string | null>(null);

  // Mapping editor state
  const [mappingEditorOpen, setMappingEditorOpen] = useState(false);
  const [editingMappingId, setEditingMappingId] = useState<string | null>(null);
  const [mapProblemId, setMapProblemId] = useState(problems[0]?.id || '');
  const [mapRootCauseId, setMapRootCauseId] = useState('');
  const [mapCapId, setMapCapId] = useState(solution_capabilities[0]?.id || '');
  const [mapDriverId, setMapDriverId] = useState(valueDrivers[0]?.id || '');
  const [mapImprovement, setMapImprovement] = useState('');
  const [mapBenefit, setMapBenefit] = useState('');
  const [mapStatus, setMapStatus] = useState<VESolutionMappingStatus>('proposed');
  const [savingMapping, setSavingMapping] = useState(false);

  // Manual relationship editor state
  const [relSourceType, setRelSourceType] = useState<VETreeNodeType>('business_problem');
  const [relSourceId, setRelSourceId] = useState('');
  const [relTargetType, setRelTargetType] = useState<VETreeNodeType>('root_cause');
  const [relTargetId, setRelTargetId] = useState('');
  const [savingRel, setSavingRel] = useState(false);

  const [runningAi, setRunningAi] = useState(false);
  const [adoptingKey, setAdoptingKey] = useState<string | null>(null);
  const [updatingStep, setUpdatingStep] = useState(false);
  const [attachTarget, setAttachTarget] = useState<{ id: string; label: string } | null>(null);

  const latestAiRun = useMemo(() => {
    const runs = detail.latest_ai_analytical_runs || [];
    return (
      runs.find(
        (r) =>
          r.reasoning_component_id === 'VE-AI-07' &&
          (r.output_payload?.analysis_kind === 'value_driver_tree_analysis' ||
            Array.isArray(r.output_payload?.recommended_value_drivers))
      ) || null
    );
  }, [detail.latest_ai_analytical_runs]);

  const aiResult = latestAiRun?.output_payload as VEAIValueDriverTreeResult | null | undefined;

  const selectedDriverCodeSet = useMemo(
    () => new Set(valueDrivers.map((d) => d.value_driver_code)),
    [valueDrivers]
  );

  const driverByCode = useMemo(
    () => new Map(valueDrivers.map((d) => [d.value_driver_code, d])),
    [valueDrivers]
  );

  const filteredCanonicalDrivers = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return allCanonicalDrivers.filter((d) => {
      if (familyFilter !== 'all' && d.family_id !== familyFilter) return false;
      if (!q) return true;
      return (
        d.value_driver_name.toLowerCase().includes(q) ||
        d.value_driver_id.toLowerCase().includes(q) ||
        d.definition.toLowerCase().includes(q)
      );
    });
  }, [allCanonicalDrivers, familyFilter, catalogSearch]);

  const handleSelectCanonicalDriver = async (canon: VECanonicalValueDriver, reasoningRunId?: string | null) => {
    setAddingDriverCode(canon.value_driver_id);
    try {
      await valueEngineeringService.upsertValueDriver(
        {
          ve_project_id: project.id,
          value_driver_code: canon.value_driver_id,
          value_driver_name: canon.value_driver_name,
          value_driver_description: canon.definition,
          driver_category: canon.family_name || canon.family_id || 'canonical',
          related_dimension_ids: canon.primary_ve_dimensions || [],
          validation_status: 'under_review',
          confidence_level: 'unvalidated',
          reasoning_run_id: reasoningRunId || null
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(`Added canonical Value Driver "${canon.value_driver_name}" (${canon.value_driver_id}) as draft.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to add Value Driver.');
    } finally {
      setAddingDriverCode(null);
    }
  };

  const handleConfirmValueDriver = async (drv: VEValueDriverRecord) => {
    try {
      await valueEngineeringService.upsertValueDriver(
        {
          ve_project_id: project.id,
          value_driver_id: drv.id,
          value_driver_code: drv.value_driver_code,
          value_driver_name: drv.value_driver_name,
          value_driver_description: drv.value_driver_description,
          driver_category: drv.driver_category,
          related_dimension_ids: drv.related_dimension_ids,
          validation_status: 'confirmed',
          confidence_level: drv.confidence_level
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(`Confirmed Value Driver "${drv.value_driver_name}".`);
    } catch (err: any) {
      onError(err?.message || 'Failed to confirm Value Driver.');
    }
  };

  const handleDeleteValueDriver = async (driverId: string, name: string) => {
    try {
      await valueEngineeringService.deleteValueDriver(project.id, driverId, { organizationId });
      await onRefreshProject();
      onNotice(`Removed Value Driver "${name}".`);
    } catch (err: any) {
      onError(err?.message || 'Failed to remove Value Driver.');
    }
  };

  const resetMappingForm = (existing?: VESolutionMappingRecord) => {
    if (existing) {
      setEditingMappingId(existing.id);
      setMapProblemId(existing.business_problem_id || problems[0]?.id || '');
      setMapRootCauseId(existing.root_cause_id || '');
      setMapCapId(existing.solution_capability_id);
      setMapDriverId(existing.value_driver_id || valueDrivers[0]?.id || '');
      setMapImprovement(existing.operational_improvement || '');
      setMapBenefit(existing.expected_benefit_summary || '');
      setMapStatus((existing.mapping_status as VESolutionMappingStatus) || 'proposed');
    } else {
      setEditingMappingId(null);
      setMapProblemId(problems[0]?.id || '');
      setMapRootCauseId(rootCauses[0]?.id || '');
      setMapCapId(solution_capabilities[0]?.id || '');
      setMapDriverId(valueDrivers[0]?.id || '');
      setMapImprovement('');
      setMapBenefit('');
      setMapStatus('proposed');
    }
    setMappingEditorOpen(true);
    setActiveTab('mappings');
  };

  const handleSaveMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mapCapId) {
      onError('Select a documented Solution Capability first (defined in Step 2).');
      return;
    }
    setSavingMapping(true);
    try {
      await valueEngineeringService.upsertSolutionMapping(
        {
          ve_project_id: project.id,
          solution_mapping_id: editingMappingId || undefined,
          business_problem_id: mapProblemId || null,
          root_cause_id: mapRootCauseId || null,
          solution_capability_id: mapCapId,
          value_driver_id: mapDriverId || null,
          operational_improvement: mapImprovement.trim(),
          expected_benefit_summary: mapBenefit.trim(),
          mapping_status: mapStatus
        },
        { organizationId }
      );
      setMappingEditorOpen(false);
      await onRefreshProject();
      onNotice(editingMappingId ? 'Updated Solution Mapping.' : 'Created Solution Mapping and Value Driver Tree links.');
    } catch (err: any) {
      onError(err?.message || 'Failed to save Solution Mapping.');
    } finally {
      setSavingMapping(false);
    }
  };

  const handleDeleteMapping = async (mappingId: string) => {
    try {
      await valueEngineeringService.deleteSolutionMapping(project.id, mappingId, { organizationId });
      await onRefreshProject();
      onNotice('Removed Solution Mapping.');
    } catch (err: any) {
      onError(err?.message || 'Failed to delete Solution Mapping.');
    }
  };

  const nodesForType = (nodeType: VETreeNodeType): Array<{ id: string; label: string }> => {
    switch (nodeType) {
      case 'business_problem':
        return problems.map((p) => ({ id: p.id, label: p.problem_name }));
      case 'root_cause':
        return rootCauses.map((r) => ({ id: r.id, label: r.root_cause_name }));
      case 'solution_capability':
        return solution_capabilities.map((c) => ({ id: c.id, label: c.capability_name }));
      case 'operational_improvement':
        return solutionMappings.map((m) => ({
          id: m.id,
          label: m.operational_improvement || 'Operational Improvement Mapping'
        }));
      case 'value_driver':
        return valueDrivers.map((v) => ({ id: v.id, label: `${v.value_driver_code} · ${v.value_driver_name}` }));
      case 'non_financial_benefit':
        return (detail.business_impacts || []).map((b) => ({ id: b.id, label: b.impact_name }));
      default:
        return [];
    }
  };

  const nodeLabel = (nodeType: string, nodeId: string): string => {
    const found = nodesForType(nodeType as VETreeNodeType).find((n) => n.id === nodeId);
    return found ? found.label : nodeId.slice(0, 8);
  };

  const handleCreateManualEdge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!relSourceId || !relTargetId) {
      onError('Select both source and target nodes to add a causal link.');
      return;
    }
    setSavingRel(true);
    try {
      await valueEngineeringService.upsertValueDriverRelationship(
        {
          ve_project_id: project.id,
          source_object_type: relSourceType,
          source_object_id: relSourceId,
          target_object_type: relTargetType,
          target_object_id: relTargetId,
          relationship_type: 'drives',
          relationship_status: 'confirmed'
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice('Added Value Driver Tree relationship.');
    } catch (err: any) {
      onError(err?.message || 'Failed to save Value Driver Tree link.');
    } finally {
      setSavingRel(false);
    }
  };

  const handleDeleteEdge = async (relationshipId: string) => {
    try {
      await valueEngineeringService.deleteValueDriverRelationship(project.id, relationshipId, {
        organizationId
      });
      await onRefreshProject();
      onNotice('Removed causal relationship from Value Driver Tree.');
    } catch (err: any) {
      onError(err?.message || 'Failed to delete relationship.');
    }
  };

  const handleRunAi = async () => {
    if (problems.length === 0) {
      onError('Add at least one Business Problem in Step 5 before running VE-AI-07.');
      return;
    }
    setRunningAi(true);
    try {
      await valueEngineeringService.runAiValueDriverTreeAnalysis(project.id, { organizationId });
      await onRefreshProject();
      onNotice('VE-AI-07 Value Driver Tree Architect completed.');
    } catch (err: any) {
      onError(err?.message || 'Failed to run VE-AI-07 analysis.');
    } finally {
      setRunningAi(false);
    }
  };

  const handleAdoptRecommendedMapping = async (
    idx: number,
    rec: VEAIValueDriverTreeResult['recommended_solution_mappings'][number]
  ) => {
    setAdoptingKey(`map-${idx}`);
    try {
      let driverRecord = driverByCode.get(rec.value_driver_code);
      if (!driverRecord) {
        const canon = canonicalByCode.get(rec.value_driver_code);
        if (canon) {
          driverRecord = await valueEngineeringService.upsertValueDriver(
            {
              ve_project_id: project.id,
              value_driver_code: canon.value_driver_id,
              value_driver_name: canon.value_driver_name,
              value_driver_description: canon.definition,
              driver_category: canon.family_name || canon.family_id || 'canonical',
              related_dimension_ids: canon.primary_ve_dimensions || [],
              validation_status: 'under_review',
              confidence_level: 'unvalidated' as VEConfidenceLevel,
              reasoning_run_id: latestAiRun?.id || null
            },
            { organizationId }
          );
        }
      }

      await valueEngineeringService.upsertSolutionMapping(
        {
          ve_project_id: project.id,
          business_problem_id: rec.business_problem_id,
          root_cause_id: rec.root_cause_id,
          solution_capability_id: rec.solution_capability_id,
          value_driver_id: driverRecord?.id || null,
          operational_improvement: rec.operational_improvement,
          expected_benefit_summary: rec.expected_benefit_summary,
          mapping_status: 'proposed',
          reasoning_run_id: latestAiRun?.id || null
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(`Adopted mapping to "${rec.value_driver_code}" as draft for review.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to adopt Solution Mapping.');
    } finally {
      setAdoptingKey(null);
    }
  };

  const handleMarkStepComplete = async () => {
    setUpdatingStep(true);
    try {
      await valueEngineeringService.updateWorkflowStepStatus(
        {
          ve_project_id: project.id,
          step_number: 7,
          workflow_status: step7?.workflow_status === 'completed' ? 'in_progress' : 'completed'
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(
        step7?.workflow_status === 'completed'
          ? 'Reopened Step 7 for updates.'
          : 'Marked Step 7 (Value Driver Tree) as Completed.'
      );
    } catch (err: any) {
      onError(err?.message || 'Failed to update Step 7 status.');
    } finally {
      setUpdatingStep(false);
    }
  };

  const problemNameMap = useMemo(() => new Map(problems.map((p) => [p.id, p.problem_name])), [problems]);
  const rcNameMap = useMemo(() => new Map(rootCauses.map((r) => [r.id, r.root_cause_name])), [rootCauses]);
  const capNameMap = useMemo(
    () => new Map(solution_capabilities.map((c) => [c.id, c.capability_name])),
    [solution_capabilities]
  );
  const driverNameMap = useMemo(
    () => new Map(valueDrivers.map((d) => [d.id, `${d.value_driver_code} · ${d.value_driver_name}`])),
    [valueDrivers]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-text-secondary tabular-nums">
            <span className="font-mono font-semibold text-accent">Step 07</span>
            <span>·</span>
            <span>Selected Drivers ({valueDrivers.length}/29 canonical)</span>
            <span>·</span>
            <span>Solution Mappings ({solutionMappings.length})</span>
            <span>·</span>
            <span>Tree Links ({relationships.length})</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-text-primary">
            Value Driver Tree &amp; Solution Capability Mapping
          </h2>
          <p className="text-xs text-text-secondary max-w-3xl">
            Select strictly from the 29 canonical Value Drivers across 6 families, connect documented Solution
            Capabilities to Root Causes, and guard against benefit double-counting before financial modeling.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={handleMarkStepComplete}
            disabled={updatingStep}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border text-xs font-semibold text-text-primary hover:border-accent/50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {updatingStep ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2
                className={`h-3.5 w-3.5 ${step7?.workflow_status === 'completed' ? 'text-emerald-500' : 'text-text-secondary'}`}
              />
            )}
            <span>{step7?.workflow_status === 'completed' ? 'Step 7 Completed' : 'Mark Step 7 Complete'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('step_8')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Step 8: Value Hypotheses</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Double-Counting Warning Banner */}
      {overlapWarnings.length > 0 && (
        <section className="p-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 space-y-2 text-xs text-amber-800 dark:text-amber-300">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Double-Counting Overlap Review Required ({overlapWarnings.length} potential pair{overlapWarnings.length === 1 ? '' : 's'})
            </span>
          </div>
          <ul className="list-disc pl-5 space-y-1">
            {overlapWarnings.map((w) => (
              <li key={`${w.driverA}-${w.driverB}`}>{w.reason}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Workspace Tabs + AI Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-border bg-bg-surface">
          <button
            type="button"
            onClick={() => setActiveTab('tree')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'tree'
                ? 'bg-accent text-black font-bold'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            Causal Tree &amp; Selected Drivers ({valueDrivers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'catalog'
                ? 'bg-accent text-black font-bold'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            29 Canonical Value Drivers
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mappings')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'mappings'
                ? 'bg-accent text-black font-bold'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            Solution Mappings ({solutionMappings.length})
          </button>
        </div>

        <button
          type="button"
          onClick={handleRunAi}
          disabled={runningAi || problems.length === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {runningAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          <span>Run VE-AI-07 Architect</span>
        </button>
      </div>

      {activeTab === 'tree' && (
        <div className="space-y-6">
          {/* End-to-End 5-Stage Causal Traceability Flow */}
          <section className="rounded-2xl border border-border bg-bg-surface p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                  <GitMerge className="h-4 w-4 text-accent" />
                  <span>Value Driver Tree Traceability View</span>
                </h3>
                <p className="text-[11px] text-text-secondary">
                  End-to-end linkage across Business Problems, Root Causes, Solution Capabilities, Mappings, and Canonical Value Drivers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => resetMappingForm()}
                disabled={solution_capabilities.length === 0}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Map Capability → Driver</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
              <div className="p-3 rounded-xl border border-border bg-bg-primary/40 space-y-2">
                <div className="font-mono text-[10px] font-bold uppercase text-text-secondary tabular-nums">
                  1. Problems ({problems.length})
                </div>
                {problems.length === 0 ? (
                  <p className="text-[11px] text-text-secondary">None yet</p>
                ) : (
                  problems.map((p) => (
                    <div key={p.id} className="p-2 rounded-lg border border-border bg-bg-surface font-medium text-text-primary">
                      {p.problem_name}
                    </div>
                  ))
                )}
              </div>

              <div className="p-3 rounded-xl border border-border bg-bg-primary/40 space-y-2">
                <div className="font-mono text-[10px] font-bold uppercase text-text-secondary tabular-nums">
                  2. Root Causes ({rootCauses.length})
                </div>
                {rootCauses.length === 0 ? (
                  <p className="text-[11px] text-text-secondary">None yet</p>
                ) : (
                  rootCauses.map((r) => (
                    <div key={r.id} className="p-2 rounded-lg border border-border bg-bg-surface text-text-primary">
                      <div className="font-medium">{r.root_cause_name}</div>
                      <div className="text-[10px] text-text-secondary mt-0.5">{r.validation_status.replace(/_/g, ' ')}</div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-3 rounded-xl border border-border bg-bg-primary/40 space-y-2">
                <div className="font-mono text-[10px] font-bold uppercase text-text-secondary tabular-nums">
                  3. Capabilities ({solution_capabilities.length})
                </div>
                {solution_capabilities.length === 0 ? (
                  <p className="text-[11px] text-text-secondary">Define in Step 2</p>
                ) : (
                  solution_capabilities.map((c) => (
                    <div key={c.id} className="p-2 rounded-lg border border-border bg-bg-surface text-text-primary">
                      <div className="font-medium">{c.capability_name}</div>
                      <div className="text-[10px] text-text-secondary mt-0.5">{c.validation_status.replace(/_/g, ' ')}</div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-3 rounded-xl border border-border bg-bg-primary/40 space-y-2">
                <div className="font-mono text-[10px] font-bold uppercase text-text-secondary tabular-nums">
                  4. Operational Change ({solutionMappings.length})
                </div>
                {solutionMappings.length === 0 ? (
                  <p className="text-[11px] text-text-secondary">Add a mapping</p>
                ) : (
                  solutionMappings.map((m) => (
                    <div key={m.id} className="p-2 rounded-lg border border-border bg-bg-surface text-text-primary">
                      <div className="font-medium">{m.operational_improvement || capNameMap.get(m.solution_capability_id)}</div>
                      <div className="text-[10px] text-text-secondary mt-0.5">{m.mapping_status.replace(/_/g, ' ')}</div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-3 rounded-xl border border-border bg-bg-primary/40 space-y-2">
                <div className="font-mono text-[10px] font-bold uppercase text-text-secondary tabular-nums">
                  5. Value Drivers ({valueDrivers.length})
                </div>
                {valueDrivers.length === 0 ? (
                  <p className="text-[11px] text-text-secondary">Select from 29 canonical drivers</p>
                ) : (
                  valueDrivers.map((d) => (
                    <div key={d.id} className="p-2 rounded-lg border border-border bg-bg-surface text-text-primary">
                      <div className="font-mono text-[10px] text-accent">{d.value_driver_code}</div>
                      <div className="font-medium">{d.value_driver_name}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* Selected Canonical Value Drivers */}
          <section className="rounded-2xl border border-border bg-bg-surface overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-text-primary">Selected Project Value Drivers</h3>
                <p className="text-[11px] text-text-secondary">
                  Confirm selected drivers and attach empirical customer evidence before hypothesis building.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('catalog')}
                className="text-xs font-semibold text-accent hover:underline cursor-pointer"
              >
                Browse All 29 Drivers →
              </button>
            </div>

            <div className="divide-y divide-border">
              {valueDrivers.length === 0 ? (
                <div className="p-8 text-center text-xs text-text-secondary space-y-2">
                  <p>No canonical Value Drivers selected yet.</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('catalog')}
                    className="text-accent font-semibold hover:underline cursor-pointer"
                  >
                    Select from 29 Canonical Value Drivers →
                  </button>
                </div>
              ) : (
                valueDrivers.map((drv) => {
                  const evCount = evidenceLinks.filter(
                    (l) => l.related_object_type === 'value_driver' && l.related_object_id === drv.id
                  ).length;
                  const canon = canonicalByCode.get(drv.value_driver_code);
                  return (
                    <div key={drv.id} className="p-4 sm:p-5 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-accent">{drv.value_driver_code}</span>
                            <span className="text-sm font-bold text-text-primary">{drv.value_driver_name}</span>
                          </div>
                          <div className="text-[11px] text-text-secondary flex flex-wrap items-center gap-1.5 tabular-nums">
                            <span>Family: {drv.driver_category}</span>
                            <span>·</span>
                            <span>Status: {drv.validation_status.replace(/_/g, ' ')}</span>
                            <span>·</span>
                            <span>Dimensions: {drv.related_dimension_ids?.join(', ') || 'None'}</span>
                            <span>·</span>
                            <span>{evCount} evidence</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {drv.validation_status !== 'confirmed' && (
                            <button
                              type="button"
                              onClick={() => handleConfirmValueDriver(drv)}
                              className="px-2.5 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold hover:bg-emerald-500/20 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Confirm
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setAttachTarget({
                                id: drv.id,
                                label: `${drv.value_driver_code} · ${drv.value_driver_name}`
                              })
                            }
                            title="Attach Evidence"
                            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary cursor-pointer"
                          >
                            <Paperclip className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteValueDriver(drv.id, drv.value_driver_name)}
                            title="Remove Value Driver"
                            className="p-1.5 rounded-lg text-text-secondary hover:text-rose-500 hover:bg-bg-primary cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-text-secondary">{drv.value_driver_description}</p>
                      {canon && canon.potential_financial_benefit_types.length > 0 && (
                        <div className="text-[11px] text-text-secondary">
                          Benefit Types: {canon.potential_financial_benefit_types.join(', ')}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Explicit Tree Relationships */}
          <section className="rounded-2xl border border-border bg-bg-surface p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                <Link2 className="h-4 w-4 text-accent" />
                <span>Causal Tree Links ({relationships.length})</span>
              </h3>
              <p className="text-[11px] text-text-secondary">
                Connect or audit directional causal edges across project entities.
              </p>
            </div>

            <form onSubmit={handleCreateManualEdge} className="grid grid-cols-1 md:grid-cols-5 gap-2 items-center">
              <select
                value={relSourceType}
                onChange={(e) => {
                  setRelSourceType(e.target.value as VETreeNodeType);
                  setRelSourceId('');
                }}
                className="px-2.5 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
              >
                <option value="business_problem">Problem</option>
                <option value="root_cause">Root Cause</option>
                <option value="solution_capability">Capability</option>
                <option value="operational_improvement">Mapping / Improvement</option>
                <option value="value_driver">Value Driver</option>
              </select>
              <select
                value={relSourceId}
                onChange={(e) => setRelSourceId(e.target.value)}
                className="px-2.5 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
              >
                <option value="">Select Source...</option>
                {nodesForType(relSourceType).map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
              <select
                value={relTargetType}
                onChange={(e) => {
                  setRelTargetType(e.target.value as VETreeNodeType);
                  setRelTargetId('');
                }}
                className="px-2.5 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
              >
                <option value="root_cause">→ Root Cause</option>
                <option value="solution_capability">→ Capability</option>
                <option value="operational_improvement">→ Mapping / Improvement</option>
                <option value="value_driver">→ Value Driver</option>
                <option value="non_financial_benefit">→ Business Impact</option>
              </select>
              <select
                value={relTargetId}
                onChange={(e) => setRelTargetId(e.target.value)}
                className="px-2.5 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
              >
                <option value="">Select Target...</option>
                {nodesForType(relTargetType).map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={savingRel}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {savingRel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                <span>Add Link</span>
              </button>
            </form>

            {relationships.length > 0 && (
              <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                {relationships.map((rel) => (
                  <div
                    key={rel.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs bg-bg-primary/30"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-text-primary">
                        {nodeLabel(rel.source_object_type, rel.source_object_id)}
                      </span>
                      <span className="mx-2 text-accent font-mono">
                        --[{rel.relationship_type}]→
                      </span>
                      <span className="font-semibold text-text-primary">
                        {nodeLabel(rel.target_object_type, rel.target_object_id)}
                      </span>
                      <span className="ml-2 text-[11px] text-text-secondary">
                        ({rel.relationship_status})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteEdge(rel.id)}
                      title="Delete Link"
                      className="p-1 text-text-secondary hover:text-rose-500 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'catalog' && (
        <section className="rounded-2xl border border-border bg-bg-surface p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                <Layers className="h-4 w-4 text-accent" />
                <span>29 Canonical Value Drivers Across 6 Families</span>
              </h3>
              <p className="text-[11px] text-text-secondary">
                Custom canonical driver creation is disabled by methodology governance. Select drivers applicable to this engagement.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Filter drivers..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
              <select
                value={familyFilter}
                onChange={(e) => setFamilyFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs text-text-primary"
              >
                <option value="all">All 6 Families (29 Drivers)</option>
                {driverFamilies.map((fam) => (
                  <option key={fam.family_id} value={fam.family_id}>
                    {fam.family_id} · {fam.family_name} ({fam.value_drivers.length})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
            {filteredCanonicalDrivers.map((canon) => {
              const alreadyAdded = selectedDriverCodeSet.has(canon.value_driver_id);
              return (
                <div
                  key={canon.value_driver_id}
                  className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 bg-bg-primary/20"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-accent">
                        {canon.value_driver_id}
                      </span>
                      <span className="text-xs font-bold text-text-primary">
                        {canon.value_driver_name}
                      </span>
                    </div>
                    <p className="text-xs text-text-secondary">{canon.definition}</p>
                    <div className="text-[11px] text-text-secondary flex flex-wrap items-center gap-1.5">
                      <span>Family: {canon.family_name}</span>
                      <span>·</span>
                      <span>Dimensions: {canon.primary_ve_dimensions.join(', ')}</span>
                      <span>·</span>
                      <span>Benefit Types: {canon.potential_financial_benefit_types.join(', ')}</span>
                      {canon.typical_overlap_drivers && canon.typical_overlap_drivers.length > 0 && (
                        <>
                          <span>·</span>
                          <span>Overlap watch: {canon.typical_overlap_drivers.join(', ')}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={alreadyAdded || addingDriverCode === canon.value_driver_id}
                    onClick={() => handleSelectCanonicalDriver(canon)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      alreadyAdded
                        ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 cursor-default'
                        : 'bg-accent text-black hover:opacity-90'
                    }`}
                  >
                    {addingDriverCode === canon.value_driver_id && (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    )}
                    <span>{alreadyAdded ? 'Selected' : 'Add to Project'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {activeTab === 'mappings' && (
        <section className="rounded-2xl border border-border bg-bg-surface overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-text-primary">Solution Capability Mappings</h3>
              <p className="text-[11px] text-text-secondary">
                Connect documented Step 2 capabilities to root causes, operational improvements, and canonical value drivers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => resetMappingForm()}
              disabled={solution_capabilities.length === 0}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Mapping</span>
            </button>
          </div>

          {mappingEditorOpen && (
            <form onSubmit={handleSaveMapping} className="p-5 border-b border-border bg-bg-primary/50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-text-primary">
                  {editingMappingId ? 'Edit Solution Mapping' : 'New Solution Capability Mapping'}
                </span>
                <button
                  type="button"
                  onClick={() => setMappingEditorOpen(false)}
                  className="text-xs text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-text-primary mb-1">
                    Documented Solution Capability *
                  </label>
                  <select
                    required
                    value={mapCapId}
                    onChange={(e) => setMapCapId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                  >
                    {solution_capabilities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.capability_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-text-primary mb-1">
                    Canonical Value Driver
                  </label>
                  <select
                    value={mapDriverId}
                    onChange={(e) => setMapDriverId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                  >
                    <option value="">Select Project Value Driver...</option>
                    {valueDrivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.value_driver_code} · {d.value_driver_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-text-primary mb-1">
                    Business Problem
                  </label>
                  <select
                    value={mapProblemId}
                    onChange={(e) => setMapProblemId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                  >
                    <option value="">None selected</option>
                    {problems.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.problem_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-text-primary mb-1">
                    Root Cause Addressed
                  </label>
                  <select
                    value={mapRootCauseId}
                    onChange={(e) => setMapRootCauseId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                  >
                    <option value="">None selected</option>
                    {rootCauses.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.root_cause_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <input
                type="text"
                value={mapImprovement}
                onChange={(e) => setMapImprovement(e.target.value)}
                placeholder="Operational improvement mechanism (e.g., Real-time exception routing cuts manual handoff latency)"
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
              />
              <textarea
                rows={2}
                value={mapBenefit}
                onChange={(e) => setMapBenefit(e.target.value)}
                placeholder="Expected benefit summary (qualitative mechanism prior to quantification)"
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
              />
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <select
                  value={mapStatus}
                  onChange={(e) => setMapStatus(e.target.value as VESolutionMappingStatus)}
                  className="px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                >
                  {VE_SOLUTION_MAPPING_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={savingMapping}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {savingMapping && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save Mapping</span>
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-border">
            {solutionMappings.length === 0 ? (
              <div className="p-8 text-center text-xs text-text-secondary">
                No Solution Capability mappings recorded yet. Add one above or adopt an AI recommendation below.
              </div>
            ) : (
              solutionMappings.map((m) => (
                <div key={m.id} className="p-4 sm:p-5 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-1 min-w-0">
                    <div className="font-bold text-text-primary">
                      {capNameMap.get(m.solution_capability_id) || 'Solution Capability'} →{' '}
                      {m.value_driver_id ? driverNameMap.get(m.value_driver_id) || 'Value Driver' : 'Unlinked Driver'}
                    </div>
                    <div className="text-[11px] text-text-secondary">
                      Status: {m.mapping_status.replace(/_/g, ' ')}
                      {m.business_problem_id && ` · Problem: ${problemNameMap.get(m.business_problem_id)}`}
                      {m.root_cause_id && ` · Cause: ${rcNameMap.get(m.root_cause_id)}`}
                    </div>
                    {m.operational_improvement && (
                      <p className="text-text-secondary">Improvement: {m.operational_improvement}</p>
                    )}
                    {m.expected_benefit_summary && (
                      <p className="text-text-secondary">Benefit Summary: {m.expected_benefit_summary}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => resetMappingForm(m)}
                      className="px-2.5 py-1 rounded-lg border border-border text-[11px] font-semibold text-text-primary hover:border-accent cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteMapping(m.id)}
                      className="p-1.5 rounded-lg text-text-secondary hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* VE-AI-07 Architect Output */}
      <section className="rounded-2xl border border-border bg-bg-surface p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent" />
              <span>VE-AI-07 Value Driver Tree Architect</span>
            </h3>
            <p className="text-[11px] text-text-secondary">
              Recommends canonical Value Drivers, Capability-to-Driver mappings, and double-counting warnings strictly for human approval.
            </p>
          </div>
        </div>

        {aiResult ? (
          <div className="space-y-4 pt-3 border-t border-border">
            <p className="text-xs text-text-primary leading-relaxed">{aiResult.analysis_summary}</p>

            {aiResult.recommended_value_drivers?.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-text-primary">
                  Recommended Canonical Value Drivers ({aiResult.recommended_value_drivers.length})
                </div>
                <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                  {aiResult.recommended_value_drivers.map((rec) => {
                    const canon = canonicalByCode.get(rec.value_driver_code);
                    const already = selectedDriverCodeSet.has(rec.value_driver_code);
                    return (
                      <div
                        key={rec.value_driver_code}
                        className="p-3.5 bg-bg-primary/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="text-xs font-bold text-text-primary">
                            <span className="font-mono text-accent mr-1.5">{rec.value_driver_code}</span>
                            {canon?.value_driver_name || rec.value_driver_code}
                          </div>
                          <p className="text-xs text-text-secondary">{rec.rationale}</p>
                        </div>
                        <button
                          type="button"
                          disabled={already || !canon || addingDriverCode === rec.value_driver_code}
                          onClick={() => canon && handleSelectCanonicalDriver(canon, latestAiRun?.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-accent/50 bg-accent/10 text-text-primary text-xs font-semibold hover:bg-accent/20 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <span>{already ? 'Already Selected' : 'Add Driver as Draft'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {aiResult.recommended_solution_mappings?.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-text-primary">
                  Recommended Solution Mappings ({aiResult.recommended_solution_mappings.length})
                </div>
                <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                  {aiResult.recommended_solution_mappings.map((rec, idx) => (
                    <div
                      key={`${rec.value_driver_code}-${idx}`}
                      className="p-3.5 bg-bg-primary/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs font-bold text-text-primary">
                          {capNameMap.get(rec.solution_capability_id) || 'Capability'} →{' '}
                          <span className="font-mono text-accent">{rec.value_driver_code}</span>
                        </div>
                        <p className="text-xs text-text-secondary">{rec.operational_improvement}</p>
                        <p className="text-[11px] text-text-secondary">{rec.rationale}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAdoptRecommendedMapping(idx, rec)}
                        disabled={adoptingKey === `map-${idx}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-accent/50 bg-accent/10 text-text-primary text-xs font-semibold hover:bg-accent/20 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {adoptingKey === `map-${idx}` && <Loader2 className="h-3 w-3 animate-spin" />}
                        <span>Adopt Mapping as Draft</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="text-xs text-text-secondary">
            Click &ldquo;Run VE-AI-07 Architect&rdquo; to propose canonical Value Drivers, capability-to-driver mappings, and overlap checks.
          </div>
        )}
      </section>

      {attachTarget && (
        <VEEvidenceAttachModal
          isOpen
          projectId={project.id}
          organizationId={organizationId}
          targetType="value_driver"
          targetId={attachTarget.id}
          targetLabel={attachTarget.label}
          onClose={() => setAttachTarget(null)}
          onAttached={async () => {
            await onRefreshProject();
            onNotice(`Attached evidence to "${attachTarget.label}".`);
          }}
          onError={onError}
        />
      )}
    </div>
  );
};
