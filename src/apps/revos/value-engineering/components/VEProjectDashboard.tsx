import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowRight,
  Briefcase,
  Calculator,
  FolderOpen,
  Link2,
  Plus,
  Search
} from 'lucide-react';
import { getVEConfigurationService } from '../config';
import type { VEAppViewMode, VEProjectRecord, VEQuotaStatus } from '../types';
import { formatVEDate, formatVEPhaseLabel } from '../services/valueEngineeringService';
import {
  VEStatusTag,
  getClassificationStatusMeta,
  getProjectHealthMeta
} from './VEStatusLabel';

export interface VEProjectDashboardProps {
  viewMode: VEAppViewMode;
  projects: VEProjectRecord[];
  loading: boolean;
  quotaStatus: VEQuotaStatus | null;
  includeArchived: boolean;
  onToggleIncludeArchived: (include: boolean) => void;
  onOpenProject: (projectId: string) => void;
  onOpenCreateWizard: (prefillMode: 'blank' | 'opportunity') => void;
  onArchiveToggle: (project: VEProjectRecord) => void;
  openingProjectId: string | null;
}

export const VEProjectDashboard: React.FC<VEProjectDashboardProps> = ({
  viewMode,
  projects,
  loading,
  quotaStatus,
  includeArchived,
  onToggleIncludeArchived,
  onOpenProject,
  onOpenCreateWizard,
  onArchiveToggle,
  openingProjectId
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [phaseFilter, setPhaseFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>(
    includeArchived ? 'all' : 'active'
  );

  const veConfig = useMemo(() => getVEConfigurationService(), []);

  const segmentNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const sector of veConfig.listBusinessSectors()) {
      for (const seg of sector.segments) {
        map.set(seg.id, seg.name);
      }
    }
    return map;
  }, [veConfig]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const dom of veConfig.listSolutionDomains()) {
      for (const cat of dom.categories) {
        map.set(cat.id, cat.name);
      }
    }
    return map;
  }, [veConfig]);

  const metrics = useMemo(() => {
    const activeProjects = projects.filter((p) => !p.archived_at && p.workflow_status !== 'archived');
    const attentionProjects = activeProjects.filter(
      (p) =>
        p.project_health === 'attention_required' ||
        p.project_health === 'blocked' ||
        (p.summary_counts?.open_flags || 0) > 0 ||
        p.classification_status !== 'confirmed'
    );
    const totalCasesUsed =
      quotaStatus?.used ??
      projects.reduce((sum, p) => sum + (p.summary_counts?.business_cases || 0), 0);

    return {
      totalCount: projects.length,
      activeCount: activeProjects.length,
      attentionCount: attentionProjects.length,
      totalCasesUsed,
      caseLimit: quotaStatus?.limit ?? null
    };
  }, [projects, quotaStatus]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((project) => {
      const isArchived = Boolean(project.archived_at) || project.workflow_status === 'archived';
      if (statusFilter === 'active' && isArchived) return false;
      if (statusFilter === 'archived' && !isArchived) return false;
      if (phaseFilter !== 'all' && project.current_phase !== phaseFilter) return false;
      if (!q) return true;
      return (
        project.project_name.toLowerCase().includes(q) ||
        project.customer_organization_name.toLowerCase().includes(q) ||
        (project.project_objective || '').toLowerCase().includes(q)
      );
    });
  }, [projects, searchQuery, phaseFilter, statusFilter]);

  const handleStatusTab = (next: 'active' | 'archived' | 'all') => {
    setStatusFilter(next);
    if ((next === 'archived' || next === 'all') && !includeArchived) {
      onToggleIncludeArchived(true);
    } else if (next === 'active' && includeArchived) {
      onToggleIncludeArchived(false);
    }
  };

  if (loading && projects.length === 0) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-24 rounded-2xl border border-border bg-bg-surface animate-pulse"
            />
          ))}
        </div>
        <div className="h-56 rounded-2xl border border-border bg-bg-surface animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {viewMode === 'dashboard' && (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
              Total VE Projects
            </div>
            <div className="text-2xl font-bold text-text-primary tabular-nums">
              {metrics.totalCount}
            </div>
            <p className="text-[11px] text-text-secondary">
              Scoped to active workspace &amp; UOAMS visibility
            </p>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
              Active Engagements
            </div>
            <div className="text-2xl font-bold text-text-primary tabular-nums">
              {metrics.activeCount}
            </div>
            <p className="text-[11px] text-text-secondary">
              Non-archived customer value assessments
            </p>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
              Business Cases (ENT-005)
            </div>
            <div className="text-2xl font-bold text-text-primary tabular-nums">
              {metrics.caseLimit === null
                ? metrics.totalCasesUsed
                : `${metrics.totalCasesUsed} / ${metrics.caseLimit}`}
            </div>
            <p className="text-[11px] text-text-secondary">
              Includes active &amp; archived cases under org
            </p>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
              Requiring Attention
            </div>
            <div className="text-2xl font-bold text-text-primary tabular-nums">
              {metrics.attentionCount}
            </div>
            <p className="text-[11px] text-text-secondary">
              Incomplete classification or open impact flags
            </p>
          </div>
        </section>
      )}

      {projects.length === 0 ? (
        <section className="rounded-2xl border border-border bg-bg-surface p-8 sm:p-10 text-center space-y-5">
          <Calculator className="h-10 w-10 text-accent mx-auto" />
          <div className="max-w-lg mx-auto space-y-2">
            <h2 className="text-lg font-bold text-text-primary">
              Start Your First Value Engineering Project
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
              Configure a standalone Value Engineering engagement or import context from an existing RevOS opportunity. Each project walks sequentially through customer context, structured discovery workshops, value drivers, deterministic ROI modeling, and business case generation.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => onOpenCreateWizard('blank')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Standalone VE Project</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenCreateWizard('opportunity')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent/40 hover:text-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>Import from RevOS Opportunity</span>
            </button>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-border bg-bg-surface overflow-hidden">
          <div className="p-4 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(['active', 'archived', 'all'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => handleStatusTab(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === tab
                      ? 'bg-accent text-black font-bold'
                      : 'bg-bg-primary text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {tab === 'active' ? 'Active' : tab === 'archived' ? 'Archived' : 'All Projects'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="relative min-w-[220px] flex-1 sm:flex-initial">
                <Search className="h-3.5 w-3.5 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by project or customer..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-border bg-bg-primary text-xs text-text-primary placeholder:text-text-secondary/70 focus:outline-none focus:border-accent"
                />
              </div>

              <select
                value={phaseFilter}
                onChange={(e) => setPhaseFilter(e.target.value)}
                aria-label="Filter by VE Phase"
                className="px-3 py-1.5 rounded-xl border border-border bg-bg-primary text-xs font-medium text-text-primary focus:outline-none focus:border-accent cursor-pointer"
              >
                <option value="all">All Phases</option>
                <option value="PHASE_1">Phase 1 · Context &amp; Solution</option>
                <option value="PHASE_2">Phase 2 · Discovery &amp; Value</option>
                <option value="PHASE_3">Phase 3 · Financial Modeling</option>
                <option value="PHASE_4">Phase 4 · Business Case</option>
              </select>
            </div>
          </div>

          {filteredProjects.length === 0 ? (
            <div className="p-8 text-center text-xs text-text-secondary">
              No Value Engineering projects match your current search or filter criteria.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-bg-primary/50 text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                    <th className="py-3 px-4 font-semibold">Project &amp; Customer</th>
                    <th className="py-3 px-4 font-semibold">3D Classification</th>
                    <th className="py-3 px-4 font-semibold">Phase &amp; Steps</th>
                    <th className="py-3 px-4 font-semibold">Health</th>
                    <th className="py-3 px-4 font-semibold text-right">Updated</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {filteredProjects.map((project) => {
                    const clsMeta = getClassificationStatusMeta(project.classification_status);
                    const healthMeta = getProjectHealthMeta(project.project_health);
                    const segName =
                      segmentNameMap.get(project.customer_business_segment_id) ||
                      'Unclassified Segment';
                    const catName =
                      categoryNameMap.get(project.primary_solution_category_id) ||
                      'Unclassified Solution';
                    const completedSteps = project.summary_counts?.completed_steps ?? 0;
                    const openFlags = project.summary_counts?.open_flags ?? 0;
                    const oppCtx = project.opportunity_context as Record<string, unknown> | undefined;
                    const oppName = typeof oppCtx?.opportunity_name === 'string' ? oppCtx.opportunity_name : null;
                    const isArchived = Boolean(project.archived_at) || project.workflow_status === 'archived';
                    const isOpening = openingProjectId === project.id;

                    return (
                      <tr
                        key={project.id}
                        className="hover:bg-bg-primary/40 transition-colors"
                      >
                        <td className="py-3.5 px-4 align-top">
                          <button
                            type="button"
                            disabled={isOpening}
                            onClick={() => onOpenProject(project.id)}
                            className="text-left group cursor-pointer"
                          >
                            <div className="font-semibold text-text-primary group-hover:text-accent transition-colors">
                              {project.project_name}
                            </div>
                          </button>
                          <div className="text-[11px] text-text-secondary mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <Briefcase className="h-3 w-3 shrink-0" />
                            <span>{project.customer_organization_name}</span>
                            {oppName && (
                              <>
                                <span>·</span>
                                <span className="inline-flex items-center gap-1 text-accent">
                                  <Link2 className="h-3 w-3 shrink-0" />
                                  <span className="truncate max-w-[200px]">{oppName}</span>
                                </span>
                              </>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top space-y-1.5">
                          <VEStatusTag {...clsMeta} />
                          <div className="text-[11px] text-text-secondary truncate max-w-[230px]">
                            {segName} · {catName}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top space-y-1">
                          <div className="font-medium text-text-primary">
                            {formatVEPhaseLabel(project.current_phase)}
                          </div>
                          <div className="text-[11px] text-text-secondary tabular-nums flex items-center gap-2">
                            <span>{completedSteps} / 14 steps</span>
                            {openFlags > 0 && (
                              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                                <AlertTriangle className="h-3 w-3" />
                                {openFlags} flag{openFlags > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <VEStatusTag {...healthMeta} />
                        </td>

                        <td className="py-3.5 px-4 align-top text-right tabular-nums text-text-secondary whitespace-nowrap">
                          {formatVEDate(project.updated_at)}
                        </td>

                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onArchiveToggle(project)}
                              title={isArchived ? 'Restore Project' : 'Archive Project'}
                              className="p-1.5 rounded-lg border border-border bg-bg-primary text-text-secondary hover:text-text-primary cursor-pointer"
                            >
                              {isArchived ? (
                                <ArchiveRestore className="h-3.5 w-3.5" />
                              ) : (
                                <Archive className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={isOpening}
                              onClick={() => onOpenProject(project.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent text-black text-[11px] font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <FolderOpen className="h-3 w-3" />
                              <span>{isOpening ? 'Opening...' : 'Open'}</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
