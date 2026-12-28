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
import {
  checkRevosQuantityQuotaBackend,
  fetchLeadCanvasColumnCountsBackend
} from '../../services/authAdminService';
import { LeadQuotaExceededModal } from '../../leads/components/LeadQuotaExceededModal';
import { trackFeatureEvent } from '../../services/fuimTelemetryService';
import type { PipelineCardItem } from './PipelineCard';
import {
  archiveRemovePipelineOpportunitiesViaBackend,
  buildPipelineArchiveBundle,
  buildPipelineArchiveFilename,
  canArchiveRemovePipelineCard,
  countActivePipelineSlotsRequired,
  exportPipelineOpportunitiesViaBackend,
  importPipelineOpportunitiesViaBackend,
  isPipelineArchiveClosed,
  parseAndVerifyPipelineArchive,
  type PipelineArchiveBundle,
  resolveImportedOpportunityTitle,
  triggerPipelineArchiveDownload
} from '../services/pipelineArchiveService';

interface PipelineExportArchiveModalProps {
  isOpen: boolean;
  items: PipelineCardItem[];
  canDeletePipelineItem: (item: PipelineCardItem) => boolean;
  onClose: () => void;
  onArchiveRemoved?: (removedPipelineIds: string[]) => void;
}

export const PipelineExportArchiveModal: React.FC<PipelineExportArchiveModalProps> = ({
  isOpen,
  items,
  canDeletePipelineItem,
  onClose,
  onArchiveRemoved
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchFilter, setSearchFilter] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedIds(items[0] ? [items[0].id] : []);
    setSearchFilter('');
    setConfirmRemoveOpen(false);
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [isOpen, items]);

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

  const visibleItems = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.company_name.toLowerCase().includes(q) ||
        it.opportunity_name.toLowerCase().includes(q) ||
        it.pipeline_stage.toLowerCase().includes(q) ||
        (it.source || '').toLowerCase().includes(q)
    );
  }, [items, searchFilter]);

  const selectedItems = useMemo(
    () => items.filter((it) => selectedIds.includes(it.id)),
    [items, selectedIds]
  );

  const deletableSelectedItems = useMemo(
    () =>
      selectedItems.filter(
        (it) => canDeletePipelineItem(it) && canArchiveRemovePipelineCard(it, true)
      ),
    [selectedItems, canDeletePipelineItem]
  );

  const selectedActiveCount = useMemo(
    () =>
      selectedItems.filter(
        (it) =>
          !isPipelineArchiveClosed({
            lifecycle_status: it.pipeline_opp?.lifecycle_status,
            pipeline_stage: it.pipeline_stage
          })
      ).length,
    [selectedItems]
  );

  if (!isOpen) return null;

  const allSelected = items.length > 0 && selectedIds.length === items.length;

  const toggleItem = (id: string) => {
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
      setSelectedIds(items.map((it) => it.id));
    }
  };

  const handleExportCopy = async () => {
    if (selectedItems.length === 0 || isExporting) return;
    setIsExporting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const exported = await exportPipelineOpportunitiesViaBackend(selectedItems);
      const bundle = await buildPipelineArchiveBundle(exported);
      const filename = buildPipelineArchiveFilename(
        bundle.opportunities.map((o) => ({
          opportunityName: o.summary.opportunityName,
          companyName: o.summary.companyName
        }))
      );
      triggerPipelineArchiveDownload(bundle, filename);
      trackFeatureEvent({
        featureId: 'PIPE-000',
        eventType: 'EXPORT',
        actionName: 'pipeline_archive_export',
        metadata: { count: bundle.opportunities.length }
      });
      setSuccessMsg(
        `Exported ${bundle.opportunities.length} pipeline opportunit${
          bundle.opportunities.length === 1 ? 'y' : 'ies'
        } to ${filename}.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to generate pipeline opportunity archive file.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleConfirmArchiveAndRemove = async () => {
    if (
      selectedItems.length === 0 ||
      deletableSelectedItems.length === 0 ||
      isExporting
    ) {
      return;
    }
    setIsExporting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const exported = await exportPipelineOpportunitiesViaBackend(selectedItems);
      const bundle = await buildPipelineArchiveBundle(exported);
      const filename = buildPipelineArchiveFilename(
        bundle.opportunities.map((o) => ({
          opportunityName: o.summary.opportunityName,
          companyName: o.summary.companyName
        }))
      );
      triggerPipelineArchiveDownload(bundle, filename);

      const deletablePipelineIds = deletableSelectedItems
        .map((it) => it.pipeline_opp?.pipeline_id)
        .filter((pid): pid is string => Boolean(pid));

      const { removedPipelineIds } = await archiveRemovePipelineOpportunitiesViaBackend(
        deletablePipelineIds
      );

      onArchiveRemoved?.(removedPipelineIds);
      setConfirmRemoveOpen(false);
      onClose();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          'Archive downloaded, but removing one or more opportunities from Pipeline Engine failed.'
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
        aria-labelledby="pipeline-export-modal-title"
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
                id="pipeline-export-modal-title"
                className="text-sm sm:text-base font-bold text-text-primary truncate"
              >
                Archive &amp; Export Pipeline Opportunities
              </h3>
              <p className="text-xs text-text-secondary">
                Select one or more opportunities (Inherited or Created) to export as a portable .revos-pipeline archive file.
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
              {allSelected ? 'Clear selection' : `Select all (${items.length})`}
            </button>
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter deals..."
              className="px-2.5 py-1 rounded-lg border border-border bg-bg-surface text-xs text-text-primary focus:outline-none focus:border-accent/50 w-40 sm:w-52"
            />
          </div>
          <span className="text-xs font-mono tabular-nums text-text-secondary">
            {selectedIds.length} of {items.length} selected ({selectedActiveCount} active ·{' '}
            {Math.max(0, selectedItems.length - selectedActiveCount)} closed)
          </span>
        </div>

        <div className="p-6 space-y-2.5 overflow-y-auto custom-scrollbar-vertical flex-1">
          {visibleItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-text-secondary">
              {items.length === 0
                ? 'No pipeline opportunities available in this workspace.'
                : 'No opportunities match the current filter.'}
            </div>
          ) : (
            visibleItems.map((it) => {
              const checked = selectedIds.includes(it.id);
              const canRemove =
                canDeletePipelineItem(it) && canArchiveRemovePipelineCard(it, true);
              const isLeadLinked =
                Boolean(it.pipeline_opp?.lead_id || it.pipeline_opp?.opportunity_id) ||
                (it.source === 'Inherited' &&
                  it.pipeline_opp?.source_system !== 'RevOS_Pipeline_Archive_Import' &&
                  !(it.pipeline_opp?.metadata as any)?.imported_archive);
              const isClosed = isPipelineArchiveClosed({
                lifecycle_status: it.pipeline_opp?.lifecycle_status,
                pipeline_stage: it.pipeline_stage
              });
              const winScore = it.pipeline_opp?.latest_assessment?.risk_adjusted_winability;

              return (
                <label
                  key={it.id}
                  className={`flex items-start gap-3 p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    checked
                      ? 'border-accent/45 bg-accent/10'
                      : 'border-border/80 bg-bg-primary/50 hover:border-text-secondary/35'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleItem(it.id)}
                    className="mt-0.5 h-4 w-4 accent-[#00F090] rounded cursor-pointer shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-text-primary truncate">
                          {it.opportunity_name}
                        </span>
                        <span className="text-[11px] text-text-secondary truncate">
                          · {it.company_name}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums font-semibold text-text-primary shrink-0">
                        ${(it.estimated_value || 0).toLocaleString('en-US')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-text-secondary">
                      <span
                        className={
                          it.source === 'Created'
                            ? 'text-sky-400 font-semibold'
                            : 'text-emerald-400 font-semibold'
                        }
                      >
                        {it.source || 'Inherited'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{it.pipeline_stage}</span>
                      {isClosed && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-400">Closed (0 active slots)</span>
                        </>
                      )}
                      {winScore !== undefined && winScore !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Winability {Math.round(winScore)}%
                          </span>
                        </>
                      )}
                      {!canRemove && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-400">
                            {isLeadLinked
                              ? 'Lead-linked (Backup export only — preserved in Lead Canvas)'
                              : 'Read-only (Backup export only)'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </label>
              );
            })
          )}

          {confirmRemoveOpen && deletableSelectedItems.length > 0 && (
            <div className="p-4 rounded-xl border border-amber-500/35 bg-amber-500/10 space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-text-primary">
                    Confirm Archive &amp; Remove ({deletableSelectedItems.length} standalone deal
                    {deletableSelectedItems.length === 1 ? '' : 's'})
                  </p>
                  <p className="text-text-secondary leading-relaxed">
                    Your .revos-pipeline archive file will download first, and then{' '}
                    <span className="font-semibold text-text-primary tabular-nums">
                      {deletableSelectedItems.length}
                    </span>{' '}
                    standalone Pipeline opportunity record
                    {deletableSelectedItems.length === 1 ? '' : 's'} will be removed strictly from{' '}
                    <strong className="text-text-primary">Pipeline Assessment Engine</strong> to
                    release active slots. Upstream Lead Canvas records are never modified or deleted.
                  </p>
                  {selectedItems.length > deletableSelectedItems.length && (
                    <p className="text-amber-300">
                      {selectedItems.length - deletableSelectedItems.length} selected Lead-linked or
                      read-only deal(s) will be included in the backup file and kept safely in place.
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
            {deletableSelectedItems.length > 0 && !confirmRemoveOpen && (
              <button
                type="button"
                disabled={selectedItems.length === 0 || isExporting}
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
              disabled={selectedItems.length === 0 || isExporting}
              onClick={handleExportCopy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>Export Backup Copy ({selectedItems.length})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface PipelineImportArchiveModalProps {
  isOpen: boolean;
  existingTitles: string[];
  activeOrgId: string | null;
  userRole?: string | null;
  onClose: () => void;
  onImportSuccess?: () => void;
}

export const PipelineImportArchiveModal: React.FC<PipelineImportArchiveModalProps> = ({
  isOpen,
  existingTitles,
  activeOrgId,
  userRole,
  onClose,
  onImportSuccess
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string>('');
  const [bundle, setBundle] = useState<PipelineArchiveBundle | null>(null);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [titleOverrides, setTitleOverrides] = useState<Record<number, string>>({});
  const [parseError, setParseError] = useState<string | null>(null);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [showQuotaUpgradeModal, setShowQuotaUpgradeModal] = useState(false);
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
    setShowQuotaUpgradeModal(false);
    setQuotaState({ loading: false, allowed: true, used: 0, limit: 0 });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isImporting && !showQuotaUpgradeModal) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isImporting, showQuotaUpgradeModal, onClose]);

  const selectedEntries = useMemo(() => {
    if (!bundle) return [];
    return selectedIndices.map((idx) => bundle.opportunities[idx]).filter(Boolean);
  }, [bundle, selectedIndices]);

  const activeSlotsNeeded = useMemo(
    () => countActivePipelineSlotsRequired(selectedEntries),
    [selectedEntries]
  );

  const closedSelectedCount = Math.max(0, selectedEntries.length - activeSlotsNeeded);

  useEffect(() => {
    if (!isOpen || !bundle) return;

    if (selectedEntries.length === 0) {
      setQuotaState((prev) => ({ ...prev, loading: false, allowed: true, message: undefined }));
      return;
    }

    let cancelled = false;
    setQuotaState((prev) => ({ ...prev, loading: true }));

    // Closed Won / Closed Lost deals consume 0 active slots and bypass blocking check
    if (activeSlotsNeeded === 0) {
      fetchLeadCanvasColumnCountsBackend(activeOrgId)
        .then((counts) => {
          if (cancelled) return;
          setQuotaState({
            loading: false,
            allowed: true,
            used: Number(counts.active_deals_count || 0),
            limit: Number(counts.pipeline_limit || 0)
          });
        })
        .catch(() => {
          if (cancelled) return;
          setQuotaState((prev) => ({ ...prev, loading: false, allowed: true }));
        });
      return () => {
        cancelled = true;
      };
    }

    checkRevosQuantityQuotaBackend('pipeline_opportunities_quantity', activeOrgId, activeSlotsNeeded)
      .then((res) => {
        if (cancelled) return;
        setQuotaState({
          loading: false,
          allowed: Boolean(res.allowed),
          used: Number(res.active_deals_count ?? res.used ?? 0),
          limit: Number(res.pipeline_limit ?? res.limit ?? 0),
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
            message: err?.message || 'Active pipeline deal quota limit reached.'
          });
        } else {
          setQuotaState((prev) => ({ ...prev, loading: false, allowed: true }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, bundle, selectedEntries.length, activeSlotsNeeded, activeOrgId]);

  if (!isOpen) return null;

  const processSelectedFile = async (file: File) => {
    setIsReadingFile(true);
    setParseError(null);
    setBundle(null);
    setFileName(file.name);
    try {
      const text = await file.text();
      const parsed = await parseAndVerifyPipelineArchive(text);
      if ('error' in parsed) {
        setParseError(parsed.error);
        return;
      }

      const initialTitles: Record<number, string> = {};
      const runningTitles = [...existingTitles];
      parsed.bundle.opportunities.forEach((entry, idx) => {
        const suggested = resolveImportedOpportunityTitle(
          entry.summary.opportunityName,
          runningTitles
        );
        initialTitles[idx] = suggested;
        runningTitles.push(suggested);
      });

      setBundle(parsed.bundle);
      setTitleOverrides(initialTitles);
      setSelectedIndices(parsed.bundle.opportunities.map((_, idx) => idx));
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
        entry: bundle.opportunities[idx],
        titleOverride: (titleOverrides[idx] ?? bundle.opportunities[idx].summary.opportunityName).trim()
      }));
      await importPipelineOpportunitiesViaBackend({ entries: items });
      onImportSuccess?.();
      onClose();
    } catch (err: any) {
      if (err?.http_status === 429 || err?.code === 'QUANTITY_QUOTA_EXCEEDED' || err?.code === 'PIPELINE_DEALS_QUOTA_EXCEEDED') {
        setQuotaState((prev) => ({
          ...prev,
          allowed: false,
          used: err?.used ?? prev.used,
          limit: err?.limit ?? prev.limit,
          message: err?.message
        }));
        setShowQuotaUpgradeModal(true);
      }
      setParseError(err?.message || 'Unable to import selected pipeline opportunities.');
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
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        onClick={() => !isImporting && onClose()}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pipeline-import-modal-title"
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
                  id="pipeline-import-modal-title"
                  className="text-sm sm:text-base font-bold text-text-primary truncate"
                >
                  Import Pipeline Opportunity Archive
                </h3>
                <p className="text-xs text-text-secondary">
                  Restore your own .revos-pipeline archive or import deals shared from another RevOS account.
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
              accept=".revos-pipeline,.json,application/json"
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
                  {fileName ? fileName : 'Choose a .revos-pipeline archive file or drop it here'}
                </p>
                <p className="text-[11px] text-text-secondary">
                  Supports single or multi-opportunity .revos-pipeline bundles with SHA-256 verification.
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
                      {bundle.opportunities.length} opportunit
                      {bundle.opportunities.length === 1 ? 'y' : 'ies'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Exported {new Date(bundle.exportedAt).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-text-primary">
                    Select opportunities to import into your workspace
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIndices(
                        selectedIndices.length === bundle.opportunities.length
                          ? []
                          : bundle.opportunities.map((_, idx) => idx)
                      )
                    }
                    className="text-accent font-semibold hover:underline cursor-pointer"
                  >
                    {selectedIndices.length === bundle.opportunities.length
                      ? 'Clear selection'
                      : 'Select all'}
                  </button>
                </div>

                <div className="space-y-2.5">
                  {bundle.opportunities.map((entry, idx) => {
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
                              value={titleOverrides[idx] ?? sum.opportunityName}
                              disabled={!checked || isImporting}
                              onChange={(e) =>
                                setTitleOverrides((prev) => ({
                                  ...prev,
                                  [idx]: e.target.value
                                }))
                              }
                              aria-label={`Imported name for ${sum.opportunityName}`}
                              className="w-full px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-bold text-text-primary focus:outline-none focus:border-accent/50 disabled:opacity-60"
                            />
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-text-secondary">
                              <span className="font-semibold text-text-primary/90">
                                {sum.companyName}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  sum.source === 'Created'
                                    ? 'text-sky-400 font-semibold'
                                    : 'text-emerald-400 font-semibold'
                                }
                              >
                                {sum.source}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{sum.pipelineStage}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                ${sum.dealValue.toLocaleString('en-US')}
                              </span>
                              <span aria-hidden="true">·</span>
                              {sum.isClosed ? (
                                <span className="text-emerald-400 font-semibold">
                                  Closed deal · 0 active slots
                                </span>
                              ) : (
                                <span>Active deal · 1 active slot</span>
                              )}
                            </div>
                            <p className="text-[11px] text-text-secondary/90 leading-snug font-mono tabular-nums">
                              Includes: {sum.evidenceCount} evidence · {sum.assessmentCount}{' '}
                              assessment{sum.assessmentCount === 1 ? '' : 's'} ·{' '}
                              {sum.snapshotCount} snapshot{sum.snapshotCount === 1 ? '' : 's'}
                              {sum.latestWinability !== null
                                ? ` · Latest Winability ${Math.round(sum.latestWinability)}%`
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
                      activeSlotsNeeded === 0 || quotaState.allowed || quotaState.limit === 0
                        ? 'border-border bg-bg-primary/55 text-text-secondary'
                        : 'border-red-500/35 bg-red-500/10 text-red-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-text-primary">
                        {activeSlotsNeeded === 0
                          ? '0 Active Pipeline Slots Required'
                          : `Active Pipeline Slots Needed: ${activeSlotsNeeded}`}
                      </span>
                      {quotaState.limit > 0 && (
                        <span className="font-mono tabular-nums font-bold">
                          {quotaState.used} / {quotaState.limit} active used ({remainingSlots} slot
                          {remainingSlots === 1 ? '' : 's'} remaining)
                        </span>
                      )}
                    </div>

                    {activeSlotsNeeded === 0 ? (
                      <p className="text-[11px] text-emerald-300/90 leading-relaxed">
                        All {closedSelectedCount} selected deal{closedSelectedCount === 1 ? ' is' : 's are'}{' '}
                        Closed Won / Closed Lost. Closed deals consume 0 active pipeline slots and do not count against your quota.
                      </p>
                    ) : !quotaState.allowed ? (
                      <div className="space-y-1.5">
                        <p className="text-[11px] text-red-200/90 leading-relaxed">
                          Your selection requires {activeSlotsNeeded} active slot
                          {activeSlotsNeeded === 1 ? '' : 's'}
                          {closedSelectedCount > 0
                            ? ` (${closedSelectedCount} closed deal${closedSelectedCount === 1 ? '' : 's'} excluded)`
                            : ''}
                          , but only {remainingSlots} active slot
                          {remainingSlots === 1 ? '' : 's'} remain. Uncheck extra active deals, archive/close existing deals, or upgrade to {nextUpgradeTier}.
                        </p>
                        <div className="flex flex-wrap items-center justify-end gap-3">
                          <button
                            type="button"
                            onClick={() => setShowQuotaUpgradeModal(true)}
                            className="text-[11px] font-bold text-amber-300 hover:underline cursor-pointer"
                          >
                            View Quota Details
                          </button>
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
                    ) : closedSelectedCount > 0 ? (
                      <p className="text-[11px] text-text-secondary leading-relaxed">
                        {activeSlotsNeeded} active deal{activeSlotsNeeded === 1 ? '' : 's'} will consume capacity;{' '}
                        {closedSelectedCount} closed deal{closedSelectedCount === 1 ? '' : 's'} consume 0 active slots.
                      </p>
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
                {isImporting
                  ? 'Importing...'
                  : `Import Selected (${selectedIndices.length})`}
              </span>
            </button>
          </div>
        </div>
      </div>

      <LeadQuotaExceededModal
        isOpen={showQuotaUpgradeModal}
        onClose={() => setShowQuotaUpgradeModal(false)}
        stage="pipeline"
        currentRole={userRole}
        used={quotaState.used}
        limit={quotaState.limit}
        pipelineUsed={quotaState.used}
        pipelineLimit={quotaState.limit}
      />
    </>
  );
};
