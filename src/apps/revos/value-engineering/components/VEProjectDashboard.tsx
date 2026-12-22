import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Briefcase,
  Calculator,
  Download,
  FolderOpen,
  Link2,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { buildCategoryNameMap, buildSegmentNameMap } from '../config/taxonomyLookup';
import type { VEAppViewMode, VEProjectRecord, VEQuotaStatus } from '../types';
import { formatVEDate, formatVEPhaseLabel } from '../services/valueEngineeringService';
import {
  VEStatusTag,
  getClassificationStatusMeta,
  getProjectHealthMeta
} from './VEStatusLabel';

const PROJECTS_PER_PAGE = 10;

export interface VEProjectDashboardProps {
  viewMode: VEAppViewMode;
  projects: VEProjectRecord[];
  loading: boolean;
  quotaStatus: VEQuotaStatus | null;
  trashCount?: number;
  includeArchived: boolean;
  includeTrashed?: boolean;
  onChangePortfolioFilter: (includeArchived: boolean, includeTrashed: boolean) => void;
  onOpenProject: (projectId: string) => void;
  onOpenCreateWizard: (prefillMode: 'blank' | 'opportunity') => void;
  onOpenImportModal?: () => void;
  onExportProject?: (project: VEProjectRecord) => void;
  onArchiveToggle: (project: VEProjectRecord) => void;
  onTrashProject: (project: VEProjectRecord) => Promise<void> | void;
  onRestoreProject: (project: VEProjectRecord) => Promise<void> | void;
  onDeleteProject: (project: VEProjectRecord) => Promise<void> | void;
  trashingProjectId?: string | null;
  restoringProjectId?: string | null;
  deletingProjectId?: string | null;
  openingProjectId: string | null;
}

export const VEProjectDashboard: React.FC<VEProjectDashboardProps> = ({
  viewMode,
  projects,
  loading,
  quotaStatus,
  trashCount = 0,
  includeArchived,
  includeTrashed = false,
  onChangePortfolioFilter,
  onOpenProject,
  onOpenCreateWizard,
  onOpenImportModal,
  onExportProject,
  onArchiveToggle,
  onTrashProject,
  onRestoreProject,
  onDeleteProject,
  trashingProjectId = null,
  restoringProjectId = null,
  deletingProjectId = null,
  openingProjectId
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [phaseFilter, setPhaseFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all' | 'trash'>(
    includeTrashed ? 'trash' : includeArchived ? 'all' : 'active'
  );
  const [pendingDeleteProject, setPendingDeleteProject] = useState<VEProjectRecord | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (!pendingDeleteProject) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deletingProjectId) {
        setPendingDeleteProject(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingDeleteProject, deletingProjectId]);

  const segmentNameMap = useMemo(() => buildSegmentNameMap(), []);
  const categoryNameMap = useMemo(() => buildCategoryNameMap(), []);

  const nonTrashedProjects = useMemo(
    () => projects.filter((p) => !p.deleted_at),
    [projects]
  );

  const effectiveTrashCount = useMemo(() => {
    const loadedTrashed = projects.filter((p) => Boolean(p.deleted_at)).length;
    return includeTrashed ? loadedTrashed : Math.max(trashCount, loadedTrashed);
  }, [projects, trashCount, includeTrashed]);

  const metrics = useMemo(() => {
    const activeProjects = nonTrashedProjects.filter(
      (p) => !p.archived_at && p.workflow_status !== 'archived'
    );
    const attentionProjects = activeProjects.filter(
      (p) =>
        p.project_health === 'attention_required' ||
        p.project_health === 'blocked' ||
        (p.summary_counts?.open_flags || 0) > 0 ||
        p.classification_status !== 'confirmed'
    );
    const totalCasesUsed =
      quotaStatus?.used ??
      nonTrashedProjects.reduce((sum, p) => sum + (p.summary_counts?.business_cases || 0), 0);

    return {
      totalCount: nonTrashedProjects.length,
      activeCount: activeProjects.length,
      attentionCount: attentionProjects.length,
      totalCasesUsed,
      caseLimit: quotaStatus?.limit ?? null
    };
  }, [nonTrashedProjects, quotaStatus]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((project) => {
      const isTrashed = Boolean(project.deleted_at);
      const isArchived = Boolean(project.archived_at) || project.workflow_status === 'archived';
      if (statusFilter === 'trash') {
        if (!isTrashed) return false;
      } else {
        if (isTrashed) return false;
        if (statusFilter === 'active' && isArchived) return false;
        if (statusFilter === 'archived' && !isArchived) return false;
      }
      if (phaseFilter !== 'all' && project.current_phase !== phaseFilter) return false;
      if (!q) return true;
      return (
        project.project_name.toLowerCase().includes(q) ||
        project.customer_organization_name.toLowerCase().includes(q) ||
        (project.project_objective || '').toLowerCase().includes(q)
      );
    });
  }, [projects, searchQuery, phaseFilter, statusFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, phaseFilter, statusFilter, viewMode]);

  const totalProjects = filteredProjects.length;
  const totalPages = Math.max(1, Math.ceil(totalProjects / PROJECTS_PER_PAGE));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const startIndex = (safeCurrentPage - 1) * PROJECTS_PER_PAGE;
  const endIndex = Math.min(startIndex + PROJECTS_PER_PAGE, totalProjects);
  const paginatedProjects = useMemo(
    () => filteredProjects.slice(startIndex, endIndex),
    [filteredProjects, startIndex, endIndex]
  );

  const visiblePageNumbers = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, idx) => idx + 1);
    }
    const pages: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [1];
    const windowStart = Math.max(2, safeCurrentPage - 1);
    const windowEnd = Math.min(totalPages - 1, safeCurrentPage + 1);
    if (windowStart > 2) pages.push('ellipsis-left');
    for (let p = windowStart; p <= windowEnd; p += 1) {
      pages.push(p);
    }
    if (windowEnd < totalPages - 1) pages.push('ellipsis-right');
    pages.push(totalPages);
    return pages;
  }, [totalPages, safeCurrentPage]);

  const handleStatusTab = (next: 'active' | 'archived' | 'all' | 'trash') => {
    setStatusFilter(next);
    if (next === 'trash') {
      if (!includeArchived || !includeTrashed) {
        onChangePortfolioFilter(true, true);
      }
    } else if (next === 'archived' || next === 'all') {
      if (!includeArchived || includeTrashed) {
        onChangePortfolioFilter(true, false);
      }
    } else if (includeArchived || includeTrashed) {
      onChangePortfolioFilter(false, false);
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

  const showOnboardingEmptyState =
    nonTrashedProjects.length === 0 && effectiveTrashCount === 0 && statusFilter === 'active';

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
              Scoped to active workspace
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
              Active value assessments
            </p>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
              Business Cases
            </div>
            <div className="text-2xl font-bold text-text-primary tabular-nums">
              {metrics.caseLimit === null
                ? metrics.totalCasesUsed
                : `${metrics.totalCasesUsed} / ${metrics.caseLimit}`}
            </div>
            <p className="text-[11px] text-text-secondary">
              Includes active &amp; archived cases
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
              Incomplete classification
            </p>
          </div>
        </section>
      )}

      {showOnboardingEmptyState ? (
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
            {onOpenImportModal && (
              <button
                type="button"
                onClick={onOpenImportModal}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent/40 hover:text-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import Project (.revos-value)</span>
              </button>
            )}
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-border bg-bg-surface overflow-hidden">
          <div className="p-4 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(['active', 'archived', 'all', 'trash'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => handleStatusTab(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                    statusFilter === tab
                      ? 'bg-accent text-black font-bold'
                      : 'bg-bg-primary text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {tab === 'trash' && <Trash2 className="h-3.5 w-3.5" />}
                  <span>
                    {tab === 'active'
                      ? 'Active'
                      : tab === 'archived'
                        ? 'Archived'
                        : tab === 'all'
                          ? 'All Projects'
                          : effectiveTrashCount > 0
                            ? `Trash (${effectiveTrashCount})`
                            : 'Trash'}
                  </span>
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
              {statusFilter === 'trash' && !searchQuery.trim() && phaseFilter === 'all'
                ? 'Trash is empty. Deleted projects appear here where you can restore them or delete them permanently.'
                : 'No Value Engineering projects match your current search or filter criteria.'}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto custom-scrollbar-horizontal-neutral">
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
                    {paginatedProjects.map((project) => {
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
                    const isTrashed = Boolean(project.deleted_at);
                    const isOpening = openingProjectId === project.id;
                    const isTrashing = trashingProjectId === project.id;
                    const isRestoring = restoringProjectId === project.id;
                    const isDeleting = deletingProjectId === project.id;
                    const isBusy = isOpening || isTrashing || isRestoring || isDeleting;

                    return (
                      <tr
                        key={project.id}
                        className="hover:bg-bg-primary/40 transition-colors"
                      >
                        <td className="py-3.5 px-4 align-top">
                          {isTrashed ? (
                            <div className="font-semibold text-text-primary flex items-center gap-2 flex-wrap">
                              <span>{project.project_name}</span>
                              {isArchived && (
                                <span className="px-1.5 py-0.5 rounded bg-bg-primary border border-border text-[10px] font-medium text-text-secondary">
                                  Archived
                                </span>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onOpenProject(project.id)}
                              className="text-left group cursor-pointer"
                            >
                              <div className="font-semibold text-text-primary group-hover:text-accent transition-colors">
                                {project.project_name}
                              </div>
                            </button>
                          )}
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
                          {isTrashed ? (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onRestoreProject(project)}
                                title="Restore Project"
                                aria-label={`Restore ${project.project_name}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                {isRestoring ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <RotateCcw className="h-3.5 w-3.5" />
                                )}
                                <span>Restore</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setPendingDeleteProject(project)}
                                title="Delete Permanently"
                                aria-label={`Permanently delete ${project.project_name}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                {isDeleting ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                                <span>Delete</span>
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {onExportProject && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => onExportProject(project)}
                                  title="Export Project (.revos-value)"
                                  aria-label={`Export ${project.project_name} (.revos-value)`}
                                  className="p-1.5 rounded-lg border border-border bg-bg-primary text-text-secondary hover:text-accent hover:border-accent/40 disabled:opacity-50 cursor-pointer"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onArchiveToggle(project)}
                                disabled={isBusy}
                                title={isArchived ? 'Restore Project' : 'Archive Project'}
                                aria-label={isArchived ? 'Restore Project' : 'Archive Project'}
                                className="p-1.5 rounded-lg border border-border bg-bg-primary text-text-secondary hover:text-text-primary disabled:opacity-50 cursor-pointer"
                              >
                                {isArchived ? (
                                  <ArchiveRestore className="h-3.5 w-3.5" />
                                ) : (
                                  <Archive className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onTrashProject(project)}
                                title="Move to Trash"
                                aria-label={`Move ${project.project_name} to Trash`}
                                className="p-1.5 rounded-lg border border-border bg-bg-primary text-text-secondary hover:text-rose-500 hover:border-rose-500/40 disabled:opacity-50 cursor-pointer"
                              >
                                {isTrashing ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-500" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onOpenProject(project.id)}
                                title={isOpening ? 'Opening...' : 'Open Project'}
                                aria-label={isOpening ? `Opening ${project.project_name}` : `Open ${project.project_name}`}
                                className="inline-flex items-center justify-center p-1.5 rounded-lg bg-accent text-black hover:opacity-90 disabled:opacity-50 shrink-0 cursor-pointer"
                              >
                                {isOpening ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <FolderOpen className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                </table>
              </div>

              <div className="px-4 py-3 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="text-text-secondary">
                  Showing{' '}
                  <span className="font-semibold text-text-primary tabular-nums">
                    {startIndex + 1}
                  </span>{' '}
                  to{' '}
                  <span className="font-semibold text-text-primary tabular-nums">
                    {endIndex}
                  </span>{' '}
                  of{' '}
                  <span className="font-semibold text-text-primary tabular-nums">
                    {totalProjects}
                  </span>{' '}
                  results
                </div>

                <nav
                  aria-label="Project table pagination"
                  className="flex items-center gap-1.5 flex-wrap"
                >
                  <button
                    type="button"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                    className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary/40 text-xs font-medium text-text-primary hover:bg-bg-primary disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    Previous
                  </button>

                  {visiblePageNumbers.map((item) =>
                    typeof item === 'number' ? (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setCurrentPage(item)}
                        aria-current={item === safeCurrentPage ? 'page' : undefined}
                        aria-label={`Page ${item}`}
                        className={`w-8 h-8 rounded-full inline-flex items-center justify-center text-xs tabular-nums transition-colors cursor-pointer ${
                          item === safeCurrentPage
                            ? 'bg-accent text-white font-semibold'
                            : 'border border-transparent text-text-secondary hover:border-border hover:bg-bg-primary hover:text-text-primary font-medium'
                        }`}
                      >
                        {item}
                      </button>
                    ) : (
                      <span
                        key={item}
                        className="px-1 text-text-secondary select-none"
                        aria-hidden="true"
                      >
                        …
                      </span>
                    )
                  )}

                  <button
                    type="button"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                    className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary/40 text-xs font-medium text-text-primary hover:bg-bg-primary disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    Next
                  </button>
                </nav>
              </div>
            </>
          )}
        </section>
      )}

      {pendingDeleteProject &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
            onClick={() => {
              if (!deletingProjectId) setPendingDeleteProject(null);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="ve-delete-project-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-border bg-bg-surface shadow-2xl overflow-hidden"
            >
              <div className="p-5 border-b border-border flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-rose-500/10 text-rose-500 shrink-0">
                    <Trash2 className="h-4 w-4" />
                  </div>
                  <div className="space-y-1">
                    <h3
                      id="ve-delete-project-title"
                      className="text-sm font-bold text-text-primary"
                    >
                      Permanently Delete Value Engineering Project?
                    </h3>
                    <p className="text-xs text-text-secondary">
                      This action permanently removes this project from Trash and cannot be undone.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={Boolean(deletingProjectId)}
                  onClick={() => setPendingDeleteProject(null)}
                  className="p-1 rounded-lg text-text-secondary hover:text-text-primary disabled:opacity-50 cursor-pointer"
                  aria-label="Close permanent delete confirmation"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-5 space-y-3 text-xs text-text-secondary leading-relaxed">
                <p>
                  Confirm permanent deletion of{' '}
                  <span className="font-semibold text-text-primary">
                    {pendingDeleteProject.project_name}
                  </span>
                  ?
                </p>
                <p>
                  All snapshots, workshops, evidence records, value drivers, financial runs, and business cases associated with this project will be permanently deleted and cannot be recovered.
                </p>
              </div>

              <div className="px-5 py-3.5 border-t border-border bg-bg-primary/40 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={Boolean(deletingProjectId)}
                  onClick={() => setPendingDeleteProject(null)}
                  className="px-3.5 py-1.5 rounded-xl border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:bg-bg-primary disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={Boolean(deletingProjectId)}
                  onClick={async () => {
                    const target = pendingDeleteProject;
                    try {
                      await onDeleteProject(target);
                      setPendingDeleteProject(null);
                    } catch {
                      // Parent surfaces the error banner; keep dialog closable
                      setPendingDeleteProject(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                >
                  {deletingProjectId ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Confirm Permanent Delete</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
