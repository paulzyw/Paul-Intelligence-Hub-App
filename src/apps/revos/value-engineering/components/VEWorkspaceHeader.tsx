import React from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  BookOpen,
  Calculator,
  Download,
  FolderKanban,
  LayoutDashboard,
  Plus,
  RefreshCw,
  Share2,
  Upload
} from 'lucide-react';
import type { VEAppViewMode, VEProjectRecord, VEQuotaStatus } from '../types';
import type { RevOSVisibilityScope } from '../../utils/visibilityScope';
import { VISIBILITY_SCOPE_OPTIONS } from '../../utils/visibilityScope';

export interface VEWorkspaceHeaderProps {
  organizationName: string;
  isEnterpriseOrg: boolean;
  viewMode: VEAppViewMode;
  onChangeViewMode: (mode: VEAppViewMode) => void;
  activeProject: VEProjectRecord | null;
  onExitProject: () => void;
  quotaStatus: VEQuotaStatus | null;
  allowedScopes: RevOSVisibilityScope[];
  visibilityScope: RevOSVisibilityScope;
  onChangeVisibilityScope: (scope: RevOSVisibilityScope) => void;
  canShareProject: boolean;
  onOpenShareModal: () => void;
  onToggleArchiveProject: () => void;
  archivingProject: boolean;
  onOpenCreateWizard: () => void;
  onOpenExportModal?: () => void;
  onOpenImportModal?: () => void;
  onOpenManualModal?: () => void;
  exportDisabled?: boolean;
  onRefresh: () => void;
  refreshing: boolean;
}

export const VEWorkspaceHeader: React.FC<VEWorkspaceHeaderProps> = ({
  organizationName,
  isEnterpriseOrg,
  viewMode,
  onChangeViewMode,
  activeProject,
  onExitProject,
  quotaStatus,
  allowedScopes,
  visibilityScope,
  onChangeVisibilityScope,
  canShareProject,
  onOpenShareModal,
  onToggleArchiveProject,
  archivingProject,
  onOpenCreateWizard,
  onOpenExportModal,
  onOpenImportModal,
  onOpenManualModal,
  exportDisabled = false,
  onRefresh,
  refreshing
}) => {
  void organizationName;
  void quotaStatus;

  return (
    <header className="space-y-4 border-b border-border pb-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 text-xs font-mono text-text-secondary">
            <Calculator className="h-4 w-4 text-accent shrink-0" />
            <span className="font-bold uppercase tracking-wider text-accent">
              Value Engineering Engine
            </span>
          </div>

          {activeProject ? (
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={onExitProject}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>VE Projects</span>
              </button>
            </div>
          ) : (
            <>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
                Value Engineering
              </h1>
              <p className="text-xs sm:text-sm text-text-secondary max-w-2xl">
                Evidence-based customer discovery, value architecture, deterministic financial modeling, and executive business cases.
              </p>
            </>
          )}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          {isEnterpriseOrg && allowedScopes.length > 1 && !activeProject && (
            <div className="flex items-center gap-2 bg-bg-surface border border-border rounded-xl px-3 py-1.5">
              <span className="text-[10px] font-mono font-bold text-text-secondary uppercase whitespace-nowrap">
                Team View:
              </span>
              <select
                value={visibilityScope}
                onChange={(e) => onChangeVisibilityScope(e.target.value as RevOSVisibilityScope)}
                className="bg-transparent text-text-primary font-sans text-xs font-bold focus:outline-none cursor-pointer pr-1"
                aria-label="Value Engineering Hierarchy Scope"
              >
                {VISIBILITY_SCOPE_OPTIONS.filter((opt) =>
                  allowedScopes.includes(opt.value)
                ).map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-bg-surface text-text-primary font-medium">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {onOpenManualModal && (
            <button
              type="button"
              onClick={onOpenManualModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:border-accent/40 hover:text-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>User Manual</span>
            </button>
          )}

          <button
            type="button"
            disabled={refreshing}
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:bg-bg-primary disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {activeProject ? (
            <>
              {onOpenExportModal && !activeProject.deleted_at && (
                <button
                  type="button"
                  onClick={onOpenExportModal}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:border-accent/40 hover:text-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export (.revos-value)</span>
                </button>
              )}

              {canShareProject && (
                <button
                  type="button"
                  onClick={onOpenShareModal}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:border-accent/40 hover:text-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Share / Reassign</span>
                </button>
              )}

              <button
                type="button"
                disabled={archivingProject}
                onClick={onToggleArchiveProject}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:bg-bg-primary disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {activeProject.archived_at ? (
                  <>
                    <ArchiveRestore className="h-3.5 w-3.5" />
                    <span>{archivingProject ? 'Restoring...' : 'Restore'}</span>
                  </>
                ) : (
                  <>
                    <Archive className="h-3.5 w-3.5" />
                    <span>{archivingProject ? 'Archiving...' : 'Archive'}</span>
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              {onOpenImportModal && (
                <button
                  type="button"
                  onClick={onOpenImportModal}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:border-accent/40 hover:text-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Import (.revos-value)</span>
                </button>
              )}

              {onOpenExportModal && (
                <button
                  type="button"
                  disabled={exportDisabled}
                  onClick={onOpenExportModal}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:border-accent/40 hover:text-accent disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export (.revos-value)</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenCreateWizard}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create VE Project</span>
              </button>
            </>
          )}
        </div>
      </div>

      {activeProject && (
        <div className="w-full">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-text-primary break-words">
            {activeProject.project_name}
          </h1>
        </div>
      )}

      {!activeProject && (
        <nav aria-label="Value Engineering Views" className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChangeViewMode('dashboard')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'dashboard'
                ? 'bg-accent text-black font-bold'
                : 'text-text-secondary hover:text-text-primary hover:bg-bg-surface'
            }`}
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('projects')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'projects'
                ? 'bg-accent text-black font-bold'
                : 'text-text-secondary hover:text-text-primary hover:bg-bg-surface'
            }`}
          >
            <FolderKanban className="h-3.5 w-3.5" />
            <span>All VE Projects</span>
          </button>
        </nav>
      )}
    </header>
  );
};
