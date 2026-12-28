import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileArchive,
  Loader2,
  ShieldCheck,
  Upload,
  X
} from 'lucide-react';
import { checkRevosQuantityQuotaBackend } from '../../services/authAdminService';
import { trackFeatureEvent } from '../../services/fuimTelemetryService';
import type { VEProjectRecord, VEQuotaStatus } from '../types';
import { formatVEPhaseLabel } from '../services/valueEngineeringService';
import {
  VE_ARCHIVE_EXTENSION,
  type VEArchiveBundle,
  buildVeArchiveBundle,
  buildVeArchiveFilename,
  countBusinessCasesRequiredForImport,
  exportVeProjectsViaBackend,
  importVeProjectsViaBackend,
  parseAndVerifyVeArchive,
  resolveImportedVeProjectName,
  triggerVeArchiveDownload
} from '../services/veArchiveService';

export interface VEExportArchiveModalProps {
  isOpen: boolean;
  projects: VEProjectRecord[];
  initialSelectedProjectId?: string | null;
  expectedUserId?: string | null;
  organizationId?: string | null;
  onClose: () => void;
}

export const VEExportArchiveModal: React.FC<VEExportArchiveModalProps> = ({
  isOpen,
  projects,
  initialSelectedProjectId = null,
  expectedUserId = null,
  organizationId = null,
  onClose
}) => {
  const exportableProjects = useMemo(
    () => projects.filter((p) => !p.deleted_at),
    [projects]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchFilter, setSearchFilter] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (
      initialSelectedProjectId &&
      exportableProjects.some((p) => p.id === initialSelectedProjectId)
    ) {
      setSelectedIds([initialSelectedProjectId]);
    } else if (exportableProjects[0]) {
      setSelectedIds([exportableProjects[0].id]);
    } else {
      setSelectedIds([]);
    }
    setSearchFilter('');
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [isOpen, initialSelectedProjectId, exportableProjects]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isExporting, onClose]);

  const visibleProjects = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return exportableProjects;
    return exportableProjects.filter(
      (p) =>
        p.project_name.toLowerCase().includes(q) ||
        p.customer_organization_name.toLowerCase().includes(q) ||
        formatVEPhaseLabel(p.current_phase).toLowerCase().includes(q)
    );
  }, [exportableProjects, searchFilter]);

  const selectedProjects = useMemo(
    () => exportableProjects.filter((p) => selectedIds.includes(p.id)),
    [exportableProjects, selectedIds]
  );

  if (!isOpen || typeof document === 'undefined') return null;

  const allSelected =
    exportableProjects.length > 0 && selectedIds.length === exportableProjects.length;

  const toggleProject = (id: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleAll = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(exportableProjects.map((p) => p.id));
    }
  };

  const handleExport = async () => {
    if (selectedProjects.length === 0 || isExporting) return;
    setIsExporting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const exported = await exportVeProjectsViaBackend(
        selectedProjects.map((p) => p.id),
        { expectedUserId, organizationId }
      );
      const bundle = await buildVeArchiveBundle(exported);
      const filename = buildVeArchiveFilename(
        bundle.projects.map((p) => ({
          projectName: p.summary.projectName,
          customerOrganizationName: p.summary.customerOrganizationName
        }))
      );
      triggerVeArchiveDownload(bundle, filename);
      trackFeatureEvent({
        featureId: 'T-VE-000',
        eventType: 'EXPORT',
        actionName: 've_projects_archive_export',
        metadata: { count: bundle.projects.length }
      });
      setSuccessMsg(
        `Exported ${bundle.projects.length} Value Engineering project${
          bundle.projects.length === 1 ? '' : 's'
        } to ${filename}.`
      );
    } catch (err: any) {
      setErrorMsg(
        err?.message || `Unable to generate Value Engineering (${VE_ARCHIVE_EXTENSION}) archive.`
      );
    } finally {
      setIsExporting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={() => !isExporting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ve-export-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-border bg-bg-surface shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
      >
        <div className="px-6 py-4 border-b border-border flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-accent/15 border border-accent/25 flex items-center justify-center shrink-0">
              <Download className="h-4 w-4 text-accent" />
            </div>
            <div className="min-w-0">
              <h3
                id="ve-export-modal-title"
                className="text-sm sm:text-base font-bold text-text-primary truncate"
              >
                Export Value Engineering Projects ({VE_ARCHIVE_EXTENSION})
              </h3>
              <p className="text-xs text-text-secondary">
                Package entire projects—all 14 steps, workshops, evidence, models, and business cases—into a portable, shareable {VE_ARCHIVE_EXTENSION} archive.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            aria-label="Close export modal"
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-border/70 bg-bg-primary/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleToggleAll}
              className="text-xs font-semibold text-accent hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              {allSelected
                ? 'Clear selection'
                : `Select all (${exportableProjects.length})`}
            </button>
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter projects..."
              className="px-2.5 py-1 rounded-lg border border-border bg-bg-surface text-xs text-text-primary focus:outline-none focus:border-accent/50 w-40 sm:w-56"
            />
          </div>
          <span className="text-xs font-mono tabular-nums text-text-secondary">
            {selectedIds.length} of {exportableProjects.length} selected
          </span>
        </div>

        <div className="p-6 space-y-2.5 overflow-y-auto custom-scrollbar-vertical flex-1">
          <div className="p-3 rounded-xl border border-border/80 bg-bg-primary/45 text-[11px] text-text-secondary leading-relaxed">
            Workspace tenant IDs, user credentials, and CRM opportunity links are stripped automatically on export so anyone can import your {VE_ARCHIVE_EXTENSION} file safely into their own RevOS account.
          </div>

          {visibleProjects.length === 0 ? (
            <div className="py-10 text-center text-xs text-text-secondary">
              {exportableProjects.length === 0
                ? 'No active or archived Value Engineering projects available to export.'
                : 'No Value Engineering projects match the current filter.'}
            </div>
          ) : (
            visibleProjects.map((project) => {
              const checked = selectedIds.includes(project.id);
              const completedSteps = project.summary_counts?.completed_steps ?? 0;
              const casesCount = project.summary_counts?.business_cases ?? 0;
              const isArchived =
                Boolean(project.archived_at) || project.workflow_status === 'archived';

              return (
                <label
                  key={project.id}
                  className={`flex items-start gap-3 p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    checked
                      ? 'border-accent/45 bg-accent/10'
                      : 'border-border/80 bg-bg-primary/50 hover:border-text-secondary/35'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleProject(project.id)}
                    className="mt-0.5 h-4 w-4 accent-[#00F090] rounded cursor-pointer shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-text-primary truncate">
                          {project.project_name}
                        </span>
                        <span className="text-[11px] text-text-secondary truncate">
                          · {project.customer_organization_name}
                        </span>
                      </div>
                      {isArchived && (
                        <span className="text-[10px] font-mono uppercase text-amber-400 shrink-0">
                          Archived
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-text-secondary font-mono tabular-nums">
                      <span>{formatVEPhaseLabel(project.current_phase)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{completedSteps} / 14 steps</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {casesCount} business case{casesCount === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                </label>
              );
            })
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl border border-red-500/35 bg-red-500/10 text-red-300 text-xs flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 text-xs flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-border bg-bg-primary/35 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer whitespace-nowrap shrink-0"
          >
            Close
          </button>

          <button
            type="button"
            disabled={selectedProjects.length === 0 || isExporting}
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>
              {isExporting
                ? 'Exporting...'
                : `Export ${VE_ARCHIVE_EXTENSION} (${selectedProjects.length})`}
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export interface VEImportArchiveModalProps {
  isOpen: boolean;
  existingTitles: string[];
  activeOrgId: string | null;
  expectedUserId?: string | null;
  membershipId?: string | null;
  organizationalUnitId?: string | null;
  quotaStatus?: VEQuotaStatus | null;
  onClose: () => void;
  onImportSuccess?: (result: {
    importedCount: number;
    importedBusinessCasesCount: number;
    projects: VEProjectRecord[];
  }) => void;
}

export const VEImportArchiveModal: React.FC<VEImportArchiveModalProps> = ({
  isOpen,
  existingTitles,
  activeOrgId,
  expectedUserId = null,
  membershipId = null,
  organizationalUnitId = null,
  quotaStatus = null,
  onClose,
  onImportSuccess
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string>('');
  const [bundle, setBundle] = useState<VEArchiveBundle | null>(null);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [titleOverrides, setTitleOverrides] = useState<Record<number, string>>({});
  const [parseError, setParseError] = useState<string | null>(null);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [quotaState, setQuotaState] = useState<{
    loading: boolean;
    allowed: boolean;
    used: number;
    limit: number | null;
    message?: string;
  }>({ loading: false, allowed: true, used: 0, limit: quotaStatus?.limit ?? null });

  useEffect(() => {
    if (!isOpen) return;
    setFileName('');
    setBundle(null);
    setSelectedIndices([]);
    setTitleOverrides({});
    setParseError(null);
    setIsReadingFile(false);
    setIsImporting(false);
    setIsDragging(false);
    setQuotaState({
      loading: false,
      allowed: true,
      used: quotaStatus?.used ?? 0,
      limit: quotaStatus?.limit ?? null
    });
  }, [isOpen, quotaStatus?.used, quotaStatus?.limit]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isImporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isImporting, onClose]);

  const selectedEntries = useMemo(() => {
    if (!bundle) return [];
    return selectedIndices.map((idx) => bundle.projects[idx]).filter(Boolean);
  }, [bundle, selectedIndices]);

  const businessCasesNeeded = useMemo(
    () => countBusinessCasesRequiredForImport(selectedEntries),
    [selectedEntries]
  );

  useEffect(() => {
    if (!isOpen || !bundle) return;

    if (selectedEntries.length === 0 || businessCasesNeeded === 0) {
      setQuotaState({
        loading: false,
        allowed: true,
        used: quotaStatus?.used ?? 0,
        limit: quotaStatus?.limit ?? null
      });
      return;
    }

    let cancelled = false;
    setQuotaState((prev) => ({ ...prev, loading: true }));

    checkRevosQuantityQuotaBackend('ve_business_case_quantity', activeOrgId, businessCasesNeeded)
      .then((res) => {
        if (cancelled) return;
        setQuotaState({
          loading: false,
          allowed: Boolean(res.allowed),
          used: Number(res.used ?? quotaStatus?.used ?? 0),
          limit: res.limit !== undefined && res.limit !== null ? Number(res.limit) : quotaStatus?.limit ?? null,
          message: res.message
        });
      })
      .catch((err: any) => {
        if (cancelled) return;
        if (
          err?.http_status === 429 ||
          String(err?.code || '').includes('QUOTA') ||
          String(err?.message || '').toLowerCase().includes('quota')
        ) {
          setQuotaState({
            loading: false,
            allowed: false,
            used: Number(err?.used ?? quotaStatus?.used ?? 0),
            limit: err?.limit !== undefined && err?.limit !== null ? Number(err.limit) : quotaStatus?.limit ?? null,
            message: err?.message || 'Business Case quota (ENT-005) limit reached.'
          });
        } else {
          setQuotaState((prev) => ({ ...prev, loading: false, allowed: true }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    bundle,
    selectedEntries.length,
    businessCasesNeeded,
    activeOrgId,
    quotaStatus?.used,
    quotaStatus?.limit
  ]);

  if (!isOpen || typeof document === 'undefined') return null;

  const processSelectedFile = async (file: File) => {
    setIsReadingFile(true);
    setParseError(null);
    setBundle(null);
    setFileName(file.name);
    try {
      const text = await file.text();
      const parsed = await parseAndVerifyVeArchive(text);
      if ('error' in parsed) {
        setParseError(parsed.error);
        return;
      }

      const initialTitles: Record<number, string> = {};
      const runningTitles = [...existingTitles];
      parsed.bundle.projects.forEach((entry, idx) => {
        const suggested = resolveImportedVeProjectName(
          entry.summary.projectName,
          runningTitles
        );
        initialTitles[idx] = suggested;
        runningTitles.push(suggested);
      });

      setBundle(parsed.bundle);
      setTitleOverrides(initialTitles);
      setSelectedIndices(parsed.bundle.projects.map((_, idx) => idx));
    } catch (err: any) {
      setParseError(err?.message || 'Unable to read the selected archive file.');
    } finally {
      setIsReadingFile(false);
    }
  };

  const toggleIndex = (idx: number) => {
    setParseError(null);
    setSelectedIndices((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  };

  const handleConfirm = async () => {
    if (!bundle || selectedIndices.length === 0 || isImporting || !quotaState.allowed) return;
    setIsImporting(true);
    setParseError(null);
    try {
      const items = selectedIndices.map((idx) => ({
        entry: bundle.projects[idx],
        titleOverride: (titleOverrides[idx] ?? bundle.projects[idx].summary.projectName).trim()
      }));
      const res = await importVeProjectsViaBackend({
        entries: items,
        expectedUserId,
        organizationId: activeOrgId,
        membershipId,
        organizationalUnitId
      });
      onImportSuccess?.(res);
      onClose();
    } catch (err: any) {
      const details = err?.details as Record<string, any> | undefined;
      if (err?.code === 'VE_QUOTA_EXCEEDED' || err?.http_status === 429) {
        setQuotaState((prev) => ({
          ...prev,
          allowed: false,
          used: Number(details?.used ?? prev.used),
          limit: details?.limit !== undefined && details?.limit !== null ? Number(details.limit) : prev.limit,
          message: err?.message
        }));
      }
      setParseError(err?.message || 'Unable to import selected Value Engineering projects.');
    } finally {
      setIsImporting(false);
    }
  };

  const remainingSlots =
    quotaState.limit !== null ? Math.max(0, quotaState.limit - quotaState.used) : null;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={() => !isImporting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ve-import-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-border bg-bg-surface shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
      >
        <div className="px-6 py-4 border-b border-border flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-accent/15 border border-accent/25 flex items-center justify-center shrink-0">
              <Upload className="h-4 w-4 text-accent" />
            </div>
            <div className="min-w-0">
              <h3
                id="ve-import-modal-title"
                className="text-sm sm:text-base font-bold text-text-primary truncate"
              >
                Import Value Engineering Project ({VE_ARCHIVE_EXTENSION})
              </h3>
              <p className="text-xs text-text-secondary">
                Restore a backup or import a {VE_ARCHIVE_EXTENSION} project shared from another RevOS account into your isolated workspace.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isImporting}
            onClick={onClose}
            aria-label="Close import modal"
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto custom-scrollbar-vertical flex-1">
          <input
            ref={fileInputRef}
            type="file"
            accept=".revos-value,.json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                void processSelectedFile(file);
              }
              e.target.value = '';
            }}
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) {
                void processSelectedFile(file);
              }
            }}
            onClick={() => !isReadingFile && !isImporting && fileInputRef.current?.click()}
            className={`p-5 rounded-xl border border-dashed transition-colors cursor-pointer text-center space-y-2 ${
              isDragging
                ? 'border-accent bg-accent/10'
                : 'border-border hover:border-accent/50 bg-bg-primary/45'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center mx-auto">
              {isReadingFile ? (
                <Loader2 className="h-5 w-5 text-accent animate-spin" />
              ) : (
                <FileArchive className="h-5 w-5 text-accent" />
              )}
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-text-primary">
                {fileName
                  ? fileName
                  : `Choose a ${VE_ARCHIVE_EXTENSION} archive file or drop it here`}
              </p>
              <p className="text-[11px] text-text-secondary">
                Supports single or multi-project {VE_ARCHIVE_EXTENSION} bundles with SHA-256 verification.
              </p>
            </div>
          </div>

          {parseError && (
            <div className="p-3.5 rounded-xl border border-red-500/35 bg-red-500/10 text-red-300 text-xs flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {bundle && (
            <div className="space-y-3">
              <div className="px-3.5 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                  <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Archive verified (SHA-256)</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-text-secondary font-mono tabular-nums">
                  <span>
                    {bundle.projects.length} project{bundle.projects.length === 1 ? '' : 's'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Exported {new Date(bundle.exportedAt).toLocaleDateString()}</span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-text-primary">
                  Select projects to import into your workspace
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIndices(
                      selectedIndices.length === bundle.projects.length
                        ? []
                        : bundle.projects.map((_, idx) => idx)
                    )
                  }
                  className="text-accent font-semibold hover:underline cursor-pointer"
                >
                  {selectedIndices.length === bundle.projects.length
                    ? 'Clear selection'
                    : 'Select all'}
                </button>
              </div>

              <div className="space-y-2.5">
                {bundle.projects.map((entry, idx) => {
                  const checked = selectedIndices.includes(idx);
                  const sum = entry.summary;

                  return (
                    <div
                      key={idx}
                      className={`p-3.5 rounded-xl border transition-colors space-y-2.5 ${
                        checked
                          ? 'border-accent/45 bg-accent/10'
                          : 'border-border/80 bg-bg-primary/50'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleIndex(idx)}
                          className="mt-1 h-4 w-4 accent-[#00F090] rounded cursor-pointer shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <input
                            type="text"
                            value={titleOverrides[idx] ?? sum.projectName}
                            disabled={!checked || isImporting}
                            onChange={(e) =>
                              setTitleOverrides((prev) => ({
                                ...prev,
                                [idx]: e.target.value
                              }))
                            }
                            aria-label={`Imported name for ${sum.projectName}`}
                            className="w-full px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-bold text-text-primary focus:outline-none focus:border-accent/50 disabled:opacity-60"
                          />
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-text-secondary">
                            <span className="font-semibold text-text-primary/90">
                              {sum.customerOrganizationName}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatVEPhaseLabel(sum.currentPhase)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {sum.completedSteps} / 14 steps
                            </span>
                          </div>
                          <p className="text-[11px] text-text-secondary/90 leading-snug font-mono tabular-nums">
                            Includes: {sum.evidenceCount} evidence · {sum.businessCaseCount} business case
                            {sum.businessCaseCount === 1 ? '' : 's'}
                            {sum.latestRoi !== null ? ` · ROI ${sum.latestRoi.toFixed(1)}%` : ''}
                            {sum.latestNpv !== null
                              ? ` · NPV ${sum.reportingCurrency} ${Math.round(sum.latestNpv).toLocaleString('en-US')}`
                              : ''}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {selectedIndices.length > 0 && (
                <div
                  className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                    businessCasesNeeded === 0 || quotaState.allowed
                      ? 'border-border bg-bg-primary/55 text-text-secondary'
                      : 'border-red-500/35 bg-red-500/10 text-red-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-text-primary">
                      {businessCasesNeeded === 0
                        ? '0 Business Case Slots Required (ENT-005)'
                        : `Business Case Slots Needed: ${businessCasesNeeded} (ENT-005)`}
                    </span>
                    {quotaState.limit !== null && (
                      <span className="font-mono tabular-nums font-bold">
                        {quotaState.used} / {quotaState.limit} used
                        {remainingSlots !== null
                          ? ` (${remainingSlots} slot${remainingSlots === 1 ? '' : 's'} remaining)`
                          : ''}
                      </span>
                    )}
                  </div>

                  {businessCasesNeeded === 0 ? (
                    <p className="text-[11px] text-emerald-300/90 leading-relaxed">
                      Selected project{selectedIndices.length === 1 ? ' contains' : 's contain'} 0 saved Business Cases and will import without consuming your ENT-005 Business Case quota.
                    </p>
                  ) : !quotaState.allowed ? (
                    <div className="space-y-1.5">
                      <p className="text-[11px] text-red-200/90 leading-relaxed">
                        {quotaState.message ||
                          `Importing requires ${businessCasesNeeded} Business Case slot(s) under ENT-005, but only ${remainingSlots ?? 0} remain.`}
                      </p>
                      <div className="flex justify-end">
                        <Link
                          to="/product/revos/settings"
                          onClick={onClose}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-accent hover:underline"
                        >
                          <span>Manage Plan &amp; Quotas</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-border bg-bg-primary/35 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={isImporting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer whitespace-nowrap shrink-0"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={
              !bundle ||
              selectedIndices.length === 0 ||
              isImporting ||
              isReadingFile ||
              quotaState.loading ||
              !quotaState.allowed
            }
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            {isImporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            <span>
              {isImporting ? 'Importing...' : `Import Selected (${selectedIndices.length})`}
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
