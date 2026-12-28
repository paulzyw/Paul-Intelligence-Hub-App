import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Archive,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileArchive,
  Loader2,
  ShieldCheck,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { checkRevosQuantityQuotaBackend } from '../../services/authAdminService';
import { trackFeatureEvent } from '../../services/fuimTelemetryService';
import type { GTMOSProject } from '../types';
import {
  buildGTMOSArchiveBundle,
  buildGTMOSArchiveFilename,
  extractCompletedModules,
  type GTMOSArchiveBundle,
  type GTMOSCompletedModuleKey,
  parseAndVerifyGTMOSArchive,
  resolveImportedCampaignTitle,
  triggerGTMOSArchiveDownload
} from '../services/gtmosArchiveService';

const MODULE_LABELS: Record<GTMOSCompletedModuleKey, string> = {
  onboarding: 'Onboarding',
  aiReasoning: 'AI Pillars',
  strategyDraft: 'Strategy Draft',
  canvas: 'GTM Canvas',
  revenueDecomposition: 'Revenue Model',
  simulation: 'Simulation',
  executionPlan: 'Execution Plan',
  defenseAudit: 'Defense Audit',
  executiveDashboard: 'Executive Dashboard'
};

interface ExportModalProps {
  isOpen: boolean;
  projects: GTMOSProject[];
  initialSelectedProjectId?: string;
  canDeleteProject: (project: GTMOSProject) => boolean;
  onClose: () => void;
  onArchiveAndRemove: (projectsToRemove: GTMOSProject[]) => Promise<void>;
}

export const GTMOSExportArchiveModal: React.FC<ExportModalProps> = ({
  isOpen,
  projects,
  initialSelectedProjectId,
  canDeleteProject,
  onClose,
  onArchiveAndRemove
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isExporting, setIsExporting] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const defaultIds =
      initialSelectedProjectId && projects.some((p) => p.id === initialSelectedProjectId)
        ? [initialSelectedProjectId]
        : projects[0]
          ? [projects[0].id]
          : [];
    setSelectedIds(defaultIds);
    setConfirmRemoveOpen(false);
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [isOpen, initialSelectedProjectId, projects]);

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

  const selectedProjects = useMemo(
    () => projects.filter((p) => selectedIds.includes(p.id)),
    [projects, selectedIds]
  );

  const deletableSelectedProjects = useMemo(
    () => selectedProjects.filter((p) => canDeleteProject(p)),
    [selectedProjects, canDeleteProject]
  );

  if (!isOpen) return null;

  const allSelected = projects.length > 0 && selectedIds.length === projects.length;

  const toggleProject = (id: string) => {
    setConfirmRemoveOpen(false);
    setErrorMsg(null);
    setSuccessMsg(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleAll = () => {
    setConfirmRemoveOpen(false);
    setErrorMsg(null);
    setSuccessMsg(null);
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(projects.map((p) => p.id));
    }
  };

  const handleExportCopy = async () => {
    if (selectedProjects.length === 0 || isExporting) return;
    setIsExporting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const bundle = await buildGTMOSArchiveBundle(selectedProjects);
      const filename = buildGTMOSArchiveFilename(selectedProjects);
      triggerGTMOSArchiveDownload(bundle, filename);
      trackFeatureEvent({
        featureId: 'GTMOS-000',
        eventType: 'EXPORT',
        actionName: 'gtmos_archive_export',
        metadata: { count: selectedProjects.length }
      });
      setSuccessMsg(
        `Exported ${selectedProjects.length} campaign${selectedProjects.length === 1 ? '' : 's'} to ${filename}.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to generate campaign archive file.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleConfirmArchiveAndRemove = async () => {
    if (selectedProjects.length === 0 || deletableSelectedProjects.length === 0 || isExporting) {
      return;
    }
    setIsExporting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const bundle = await buildGTMOSArchiveBundle(selectedProjects);
      const filename = buildGTMOSArchiveFilename(selectedProjects);
      triggerGTMOSArchiveDownload(bundle, filename);
      await onArchiveAndRemove(deletableSelectedProjects);
      setConfirmRemoveOpen(false);
      onClose();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          'Archive downloaded, but removing one or more campaigns from the workspace failed.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={() => !isExporting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gtmos-export-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-border bg-bg-surface shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
      >
        <div className="px-6 py-4 border-b border-border flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-accent/15 border border-accent/25 flex items-center justify-center shrink-0">
              <Archive className="h-4 w-4 text-accent" />
            </div>
            <div className="min-w-0">
              <h3
                id="gtmos-export-modal-title"
                className="text-sm sm:text-base font-bold text-text-primary truncate"
              >
                Archive &amp; Export GTMOS Campaigns
              </h3>
              <p className="text-xs text-text-secondary">
                Select one or more campaigns to export as a portable, shareable .gtmos archive file.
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

        <div className="px-6 py-3 border-b border-border/70 bg-bg-primary/40 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleToggleAll}
            className="text-xs font-semibold text-accent hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            {allSelected ? 'Clear selection' : `Select all (${projects.length})`}
          </button>
          <span className="text-xs font-mono tabular-nums text-text-secondary">
            {selectedIds.length} of {projects.length} selected
          </span>
        </div>

        <div className="p-6 space-y-2.5 overflow-y-auto custom-scrollbar-vertical flex-1">
          {projects.length === 0 ? (
            <div className="py-10 text-center text-xs text-text-secondary">
              No GTMOS campaigns available in this workspace.
            </div>
          ) : (
            projects.map((proj) => {
              const checked = selectedIds.includes(proj.id);
              const deletable = canDeleteProject(proj);
              const modules = extractCompletedModules(proj);
              return (
                <label
                  key={proj.id}
                  className={`flex items-start gap-3 p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    checked
                      ? 'border-accent/45 bg-accent/10'
                      : 'border-border/80 bg-bg-primary/50 hover:border-text-secondary/35'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleProject(proj.id)}
                    className="mt-0.5 h-4 w-4 accent-[#00F090] rounded cursor-pointer shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-bold text-text-primary truncate">
                        {proj.title}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-text-secondary shrink-0">
                        Step {proj.currentStep}/22
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-text-secondary">
                      <span>{proj.market_segment || 'General B2B'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Readiness {proj.readinessScore}%
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {modules.length}/9 modules populated
                      </span>
                      {!deletable && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-400">Read-only share (backup only)</span>
                        </>
                      )}
                    </div>
                  </div>
                </label>
              );
            })
          )}

          {confirmRemoveOpen && deletableSelectedProjects.length > 0 && (
            <div className="p-4 rounded-xl border border-amber-500/35 bg-amber-500/10 space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-text-primary">
                    Confirm Archive &amp; Remove ({deletableSelectedProjects.length} campaign
                    {deletableSelectedProjects.length === 1 ? '' : 's'})
                  </p>
                  <p className="text-text-secondary leading-relaxed">
                    Your .gtmos archive file will download first, and then{' '}
                    <span className="font-semibold text-text-primary tabular-nums">
                      {deletableSelectedProjects.length}
                    </span>{' '}
                    owned campaign{deletableSelectedProjects.length === 1 ? '' : 's'} will be removed
                    from this active workspace to free GTMOS campaign slots. You can re-import the
                    file anytime.
                  </p>
                  {selectedProjects.length > deletableSelectedProjects.length && (
                    <p className="text-amber-300">
                      {selectedProjects.length - deletableSelectedProjects.length} selected
                      read-only teammate campaign(s) will be included in the download but kept in the
                      workspace.
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => setConfirmRemoveOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-border text-text-secondary hover:text-text-primary font-semibold cursor-pointer"
                >
                  Cancel Removal
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={handleConfirmArchiveAndRemove}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-500 text-white font-bold hover:bg-red-600 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isExporting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  <span>Download &amp; Remove</span>
                </button>
              </div>
            </div>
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

        <div className="px-6 py-4 border-t border-border bg-bg-primary/35 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer whitespace-nowrap shrink-0"
          >
            Close
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {deletableSelectedProjects.length > 0 && !confirmRemoveOpen && (
              <button
                type="button"
                disabled={selectedProjects.length === 0 || isExporting}
                onClick={() => {
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  setConfirmRemoveOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border text-xs font-bold text-text-primary hover:border-red-500/40 hover:text-red-300 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Archive &amp; Free Slot</span>
              </button>
            )}

            <button
              type="button"
              disabled={selectedProjects.length === 0 || isExporting}
              onClick={handleExportCopy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>
                Export Backup Copy ({selectedProjects.length})
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ImportModalProps {
  isOpen: boolean;
  existingTitles: string[];
  activeOrgId: string | null;
  userRole?: string | null;
  onClose: () => void;
  onConfirmImport: (
    entries: Array<{ index: number; titleOverride: string }>
  , bundle: GTMOSArchiveBundle) => Promise<void>;
}

export const GTMOSImportArchiveModal: React.FC<ImportModalProps> = ({
  isOpen,
  existingTitles,
  activeOrgId,
  userRole,
  onClose,
  onConfirmImport
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string>('');
  const [bundle, setBundle] = useState<GTMOSArchiveBundle | null>(null);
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
    limit: number;
    message?: string;
  }>({ loading: false, allowed: true, used: 0, limit: 0 });

  useEffect(() => {
    if (!isOpen) return;
    setFileName('');
    setBundle(null);
    setSelectedIndices([]);
    setTitleOverrides({});
    setParseError(null);
    setIsReadingFile(false);
    setIsImporting(false);
    setQuotaState({ loading: false, allowed: true, used: 0, limit: 0 });
  }, [isOpen]);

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

  useEffect(() => {
    if (!isOpen || !bundle) return;
    const count = selectedIndices.length;
    if (count === 0) {
      setQuotaState((prev) => ({ ...prev, loading: false, allowed: true, message: undefined }));
      return;
    }

    let cancelled = false;
    setQuotaState((prev) => ({ ...prev, loading: true }));
    checkRevosQuantityQuotaBackend('gtmos_campaigns_quantity', activeOrgId, count)
      .then((res) => {
        if (cancelled) return;
        setQuotaState({
          loading: false,
          allowed: Boolean(res.allowed),
          used: Number(res.used || 0),
          limit: Number(res.limit || 0),
          message: res.message
        });
      })
      .catch((err: any) => {
        if (cancelled) return;
        if (err?.http_status === 429 || String(err?.message || '').toLowerCase().includes('quota')) {
          setQuotaState({
            loading: false,
            allowed: false,
            used: Number(err?.used || 0),
            limit: Number(err?.limit || 0),
            message: err?.message || 'GTMOS campaign quota limit reached.'
          });
        } else {
          setQuotaState((prev) => ({ ...prev, loading: false, allowed: true }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, bundle, selectedIndices.length, activeOrgId]);

  if (!isOpen) return null;

  const processSelectedFile = async (file: File) => {
    setIsReadingFile(true);
    setParseError(null);
    setBundle(null);
    setFileName(file.name);
    try {
      const text = await file.text();
      const parsed = await parseAndVerifyGTMOSArchive(text);
      if ('error' in parsed) {
        setParseError(parsed.error);
        return;
      }

      const initialTitles: Record<number, string> = {};
      const runningTitles = [...existingTitles];
      parsed.bundle.campaigns.forEach((entry, idx) => {
        const suggested = resolveImportedCampaignTitle(entry.summary.title, runningTitles);
        initialTitles[idx] = suggested;
        runningTitles.push(suggested);
      });

      setBundle(parsed.bundle);
      setTitleOverrides(initialTitles);
      setSelectedIndices(parsed.bundle.campaigns.map((_, idx) => idx));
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
        index: idx,
        titleOverride: (titleOverrides[idx] ?? bundle.campaigns[idx].summary.title).trim()
      }));
      await onConfirmImport(items, bundle);
      onClose();
    } catch (err: any) {
      setParseError(err?.message || 'Unable to import selected GTMOS campaigns.');
    } finally {
      setIsImporting(false);
    }
  };

  const nextUpgradeTier = (() => {
    const norm = String(userRole || '').toLowerCase();
    if (norm === 'paid_user') return 'Elite';
    if (norm === 'super_paid_user') return 'Enterprise';
    if (
      norm === 'enterprise_user' ||
      norm === 'strategic_partner' ||
      norm === 'revos_admin' ||
      norm === 'super_admin'
    ) {
      return 'Custom Enterprise Quota';
    }
    return 'Professional';
  })();

  const remainingSlots = Math.max(0, quotaState.limit - quotaState.used);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={() => !isImporting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gtmos-import-modal-title"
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
                id="gtmos-import-modal-title"
                className="text-sm sm:text-base font-bold text-text-primary truncate"
              >
                Import GTMOS Campaign Archive
              </h3>
              <p className="text-xs text-text-secondary">
                Restore your own .gtmos archive or import campaigns shared from another RevOS account.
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
            accept=".gtmos,.json,application/json"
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
                {fileName ? fileName : 'Choose a .gtmos archive file or drop it here'}
              </p>
              <p className="text-[11px] text-text-secondary">
                Supports single or multi-campaign .gtmos bundles with SHA-256 verification.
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
                    {bundle.campaigns.length} campaign{bundle.campaigns.length === 1 ? '' : 's'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Exported {new Date(bundle.exportedAt).toLocaleDateString()}</span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-text-primary">
                  Select campaigns to import into your workspace
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIndices(
                      selectedIndices.length === bundle.campaigns.length
                        ? []
                        : bundle.campaigns.map((_, idx) => idx)
                    )
                  }
                  className="text-accent font-semibold hover:underline cursor-pointer"
                >
                  {selectedIndices.length === bundle.campaigns.length
                    ? 'Clear selection'
                    : 'Select all'}
                </button>
              </div>

              <div className="space-y-2.5">
                {bundle.campaigns.map((entry, idx) => {
                  const checked = selectedIndices.includes(idx);
                  const moduleNames = entry.summary.completedModules
                    .map((m) => MODULE_LABELS[m])
                    .join(' · ');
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
                            value={titleOverrides[idx] ?? entry.summary.title}
                            disabled={!checked || isImporting}
                            onChange={(e) =>
                              setTitleOverrides((prev) => ({ ...prev, [idx]: e.target.value }))
                            }
                            aria-label={`Imported title for ${entry.summary.title}`}
                            className="w-full px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-bold text-text-primary focus:outline-none focus:border-accent/50 disabled:opacity-60"
                          />
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-text-secondary">
                            <span>{entry.summary.marketSegment}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Readiness {entry.summary.readinessScore}%
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Step {entry.summary.currentStep}/22
                            </span>
                          </div>
                          {moduleNames && (
                            <p className="text-[11px] text-text-secondary/90 leading-snug">
                              Includes: {moduleNames}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {selectedIndices.length > 0 && quotaState.limit > 0 && (
                <div
                  className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                    quotaState.allowed
                      ? 'border-border bg-bg-primary/55 text-text-secondary'
                      : 'border-red-500/35 bg-red-500/10 text-red-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-text-primary">
                      Workspace GTMOS Campaign Quota
                    </span>
                    <span className="font-mono tabular-nums font-bold">
                      {quotaState.used} / {quotaState.limit} used ({remainingSlots} slot
                      {remainingSlots === 1 ? '' : 's'} remaining)
                    </span>
                  </div>
                  {!quotaState.allowed && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] text-red-200/90 leading-relaxed">
                        You selected {selectedIndices.length} campaign
                        {selectedIndices.length === 1 ? '' : 's'}, but only {remainingSlots} slot
                        {remainingSlots === 1 ? '' : 's'} remain. Uncheck extra campaigns, archive
                        or delete existing campaigns, or upgrade to {nextUpgradeTier}.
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
                  )}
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
              {isImporting
                ? 'Importing...'
                : `Import Selected (${selectedIndices.length})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
