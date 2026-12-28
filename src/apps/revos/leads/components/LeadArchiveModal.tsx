import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Archive,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileArchive,
  FolderGit2,
  Loader2,
  ShieldCheck,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import {
  fetchLeadCanvasColumnCountsBackend,
  type LeadCanvasColumnCounts
} from '../../services/authAdminService';
import { getActiveRevOSOrganizationId } from '../../utils/userIsolation';
import { trackFeatureEvent } from '../../services/fuimTelemetryService';
import type { MQLCampaign, MQLLead, MQLQualificationResult } from '../../types/mql';
import { PromotionDataService } from '../services/promotionDataService';
import { LeadQuotaExceededModal, type LeadQuotaStageType } from './LeadQuotaExceededModal';
import {
  archiveRemoveLeadsViaBackend,
  buildLeadArchiveBundle,
  buildLeadArchiveFilename,
  countLeadArchiveColumnDeltas,
  exportLeadsViaBackend,
  importLeadArchiveViaBackend,
  type LeadArchiveBundle,
  type LeadArchiveStage,
  parseAndVerifyLeadArchive,
  resolveCampaignRestorePlan,
  triggerLeadArchiveDownload
} from '../services/leadArchiveService';

type StageFilter = 'All' | LeadArchiveStage;

const STAGE_BADGE_CLASS: Record<LeadArchiveStage, string> = {
  Lead: 'border-slate-500/35 bg-slate-500/15 text-slate-300',
  MQL: 'border-sky-500/35 bg-sky-500/15 text-sky-300',
  SQL: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
  Opportunity: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
};

interface LeadExportArchiveModalProps {
  isOpen: boolean;
  leads: MQLLead[];
  campaigns: MQLCampaign[];
  qualificationResults: MQLQualificationResult[];
  canDeleteLead?: (lead: MQLLead) => boolean;
  initialSelectedLeadIds?: string[];
  onClose: () => void;
  onArchiveRemoved?: (removedLeadIds: string[]) => void;
}

export const LeadExportArchiveModal: React.FC<LeadExportArchiveModalProps> = ({
  isOpen,
  leads,
  campaigns,
  qualificationResults,
  canDeleteLead,
  initialSelectedLeadIds,
  onClose,
  onArchiveRemoved
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [stageFilter, setStageFilter] = useState<StageFilter>('All');
  const [searchFilter, setSearchFilter] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [sqlPromotedIds, setSqlPromotedIds] = useState<string[]>(() =>
    PromotionDataService.getCachedPromotedLeadIds()
  );
  const [oppPromotedIds, setOppPromotedIds] = useState<string[]>(() =>
    PromotionDataService.getCachedSqlOpportunityPromotedLeadIds()
  );

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    PromotionDataService.getPromotedLeadIds()
      .then((ids) => {
        if (active) setSqlPromotedIds(ids);
      })
      .catch(() => {});
    PromotionDataService.getSqlOpportunityPromotedLeadIds()
      .then((ids) => {
        if (active) setOppPromotedIds(ids);
      })
      .catch(() => {});

    const defaultSelection =
      initialSelectedLeadIds && initialSelectedLeadIds.length > 0
        ? initialSelectedLeadIds.filter((id) => leads.some((l) => l.id === id))
        : leads[0]
          ? [leads[0].id]
          : [];
    setSelectedIds(defaultSelection);
    setStageFilter('All');
    setSearchFilter('');
    setConfirmRemoveOpen(false);
    setErrorMsg(null);
    setSuccessMsg(null);

    return () => {
      active = false;
    };
  }, [isOpen, leads, initialSelectedLeadIds]);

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

  const campaignNameMap = useMemo(() => {
    const map = new Map<string, MQLCampaign>();
    for (const c of campaigns) {
      map.set(c.id, c);
    }
    return map;
  }, [campaigns]);

  const qualByLeadId = useMemo(() => {
    const map = new Map<string, MQLQualificationResult>();
    for (const r of qualificationResults) {
      if (r.lead_id) map.set(r.lead_id, r);
    }
    return map;
  }, [qualificationResults]);

  const resolveLeadStage = (lead: MQLLead): LeadArchiveStage => {
    if (
      oppPromotedIds.includes(lead.id) ||
      Boolean((lead as any).is_opportunity) ||
      (lead.status as string) === 'Opportunity'
    ) {
      return 'Opportunity';
    }
    if ((lead.status as string) === 'SQL' || sqlPromotedIds.includes(lead.id)) {
      return 'SQL';
    }
    if (lead.handover_status === 'Handover to Sales') {
      return 'MQL';
    }
    return 'Lead';
  };

  const decoratedLeads = useMemo(() => {
    return leads.map((lead) => {
      const stage = resolveLeadStage(lead);
      const campaign = (lead as any).mql_campaigns || campaignNameMap.get(lead.campaign_id);
      const qual = qualByLeadId.get(lead.id);
      const fullName =
        `${lead.first_name || ''} ${lead.last_name || ''}`.trim() || lead.email || 'Unnamed Lead';
      return {
        lead,
        stage,
        campaignName: campaign?.name || 'Default ICP Campaign',
        mqlScore: qual?.qualification_score ?? lead.mql_score ?? null,
        fullName
      };
    });
  }, [leads, campaignNameMap, qualByLeadId, sqlPromotedIds, oppPromotedIds]);

  const visibleItems = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return decoratedLeads.filter((item) => {
      if (stageFilter !== 'All' && item.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        (item.lead.company_name || '').toLowerCase().includes(q) ||
        (item.lead.job_title || '').toLowerCase().includes(q) ||
        item.campaignName.toLowerCase().includes(q) ||
        item.stage.toLowerCase().includes(q)
      );
    });
  }, [decoratedLeads, stageFilter, searchFilter]);

  const selectedItems = useMemo(
    () => decoratedLeads.filter((item) => selectedIds.includes(item.lead.id)),
    [decoratedLeads, selectedIds]
  );

  const deletableSelectedItems = useMemo(
    () =>
      selectedItems.filter((item) =>
        canDeleteLead ? canDeleteLead(item.lead) : (item.lead as any).can_delete !== false
      ),
    [selectedItems, canDeleteLead]
  );

  if (!isOpen) return null;

  const allVisibleSelected =
    visibleItems.length > 0 && visibleItems.every((it) => selectedIds.includes(it.lead.id));

  const toggleLead = (id: string) => {
    setConfirmRemoveOpen(false);
    setErrorMsg(null);
    setSuccessMsg(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleAllVisible = () => {
    setConfirmRemoveOpen(false);
    setErrorMsg(null);
    setSuccessMsg(null);
    const visibleIds = visibleItems.map((it) => it.lead.id);
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleExportCopy = async () => {
    if (selectedItems.length === 0 || isExporting) return;
    if (selectedItems.length > 100) {
      setErrorMsg('Please select at most 100 leads per export archive.');
      return;
    }
    setIsExporting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const targetIds = selectedItems.map((it) => it.lead.id);
      const { entries, campaigns: exportedCampaigns } = await exportLeadsViaBackend(targetIds);
      const bundle = await buildLeadArchiveBundle(entries, exportedCampaigns);
      const filename = buildLeadArchiveFilename(
        bundle.leads.map((l) => ({
          leadName: l.summary.leadName,
          companyName: l.summary.companyName
        }))
      );
      triggerLeadArchiveDownload(bundle, filename);
      trackFeatureEvent({
        featureId: 'LEAD-000',
        eventType: 'EXPORT',
        actionName: 'lead_archive_export',
        metadata: { count: bundle.leads.length }
      });
      setSuccessMsg(
        `Exported ${bundle.leads.length} lead${bundle.leads.length === 1 ? '' : 's'} with full MQL, SQL, OQ, and Opportunity history to ${filename}.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to generate Lead Qualification archive file.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleConfirmArchiveAndRemove = async () => {
    if (selectedItems.length === 0 || deletableSelectedItems.length === 0 || isExporting) {
      return;
    }
    setIsExporting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const targetIds = selectedItems.map((it) => it.lead.id);
      const { entries, campaigns: exportedCampaigns } = await exportLeadsViaBackend(targetIds);
      const bundle = await buildLeadArchiveBundle(entries, exportedCampaigns);
      const filename = buildLeadArchiveFilename(
        bundle.leads.map((l) => ({
          leadName: l.summary.leadName,
          companyName: l.summary.companyName
        }))
      );
      triggerLeadArchiveDownload(bundle, filename);

      const oppMap: Record<string, string | null> = {};
      for (const desc of entries) {
        if (desc.source_ids?.lead_id) {
          oppMap[desc.source_ids.lead_id] = desc.source_ids.opportunity_id || null;
        }
      }

      const deletableIds = deletableSelectedItems.map((it) => it.lead.id);
      const { removedLeadIds } = await archiveRemoveLeadsViaBackend(deletableIds, oppMap);

      onArchiveRemoved?.(removedLeadIds);
      setConfirmRemoveOpen(false);
      onClose();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          'Archive downloaded, but removing one or more leads from Lead Qualification Engine failed.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const stageCounts: Record<StageFilter, number> = {
    All: decoratedLeads.length,
    Lead: decoratedLeads.filter((i) => i.stage === 'Lead').length,
    MQL: decoratedLeads.filter((i) => i.stage === 'MQL').length,
    SQL: decoratedLeads.filter((i) => i.stage === 'SQL').length,
    Opportunity: decoratedLeads.filter((i) => i.stage === 'Opportunity').length
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={() => !isExporting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lead-export-modal-title"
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
                id="lead-export-modal-title"
                className="text-sm sm:text-base font-bold text-text-primary truncate"
              >
                Archive &amp; Export Qualification Leads
              </h3>
              <p className="text-xs text-text-secondary">
                Export selected leads across Lead, MQL, SQL, and Opportunity columns with ICP campaigns &amp; full evidence history as a .revos-lead file.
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

        <div className="px-6 py-3 border-b border-border/70 bg-bg-primary/40 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', 'Lead', 'MQL', 'SQL', 'Opportunity'] as StageFilter[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStageFilter(st)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                    stageFilter === st
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-border/70 bg-bg-surface text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {st} ({stageCounts[st]})
                </button>
              ))}
            </div>
            <span className="text-xs font-mono tabular-nums text-text-secondary">
              {selectedIds.length} of {leads.length} selected
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleToggleAllVisible}
              className="text-xs font-semibold text-accent hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              {allVisibleSelected
                ? 'Clear visible selection'
                : `Select all visible (${visibleItems.length})`}
            </button>
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter by lead, company, or campaign..."
              className="px-2.5 py-1 rounded-lg border border-border bg-bg-surface text-xs text-text-primary focus:outline-none focus:border-accent/50 w-52 sm:w-64"
            />
          </div>
        </div>

        <div className="p-6 space-y-2.5 overflow-y-auto custom-scrollbar-vertical flex-1">
          {visibleItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-text-secondary">
              {leads.length === 0
                ? 'No qualification leads available in this workspace.'
                : 'No leads match the current stage or search filter.'}
            </div>
          ) : (
            visibleItems.map((it) => {
              const checked = selectedIds.includes(it.lead.id);
              const canRemove = canDeleteLead
                ? canDeleteLead(it.lead)
                : (it.lead as any).can_delete !== false;
              return (
                <label
                  key={it.lead.id}
                  className={`flex items-start gap-3 p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    checked
                      ? 'border-accent/45 bg-accent/10'
                      : 'border-border/80 bg-bg-primary/50 hover:border-text-secondary/35'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleLead(it.lead.id)}
                    className="mt-0.5 h-4 w-4 accent-[#00F090] rounded cursor-pointer shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-text-primary truncate">
                          {it.fullName}
                        </span>
                        <span className="text-[11px] text-text-secondary truncate">
                          · {it.lead.company_name || 'Unknown Company'}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase shrink-0 ${
                          STAGE_BADGE_CLASS[it.stage]
                        }`}
                      >
                        {it.stage}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-text-secondary">
                      {it.lead.job_title && (
                        <>
                          <span>{it.lead.job_title}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span className="text-text-primary/85 font-medium truncate">
                        ICP: {it.campaignName}
                      </span>
                      {it.mqlScore !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            MQL {Math.round(Number(it.mqlScore))}%
                          </span>
                        </>
                      )}
                      {!canRemove && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-400">Read-only (Backup export only)</span>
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
                    Confirm Archive &amp; Free Quota ({deletableSelectedItems.length} lead
                    {deletableSelectedItems.length === 1 ? '' : 's'})
                  </p>
                  <p className="text-text-secondary leading-relaxed">
                    Your .revos-lead archive file will download first, and then{' '}
                    <span className="font-semibold text-text-primary tabular-nums">
                      {deletableSelectedItems.length}
                    </span>{' '}
                    lead record{deletableSelectedItems.length === 1 ? '' : 's'} (along with Lead Canvas MQL/SQL/OQ history) will be removed from{' '}
                    <strong className="text-text-primary">Lead Qualification Engine</strong> to free up column quota. Existing deals already in Pipeline Assessment Engine are not deleted.
                  </p>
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
              <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 text-xs flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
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
            {deletableSelectedItems.length > 0 && (
              <button
                type="button"
                disabled={selectedItems.length === 0 || isExporting}
                onClick={() => setConfirmRemoveOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-300 text-xs font-bold hover:bg-amber-500/20 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Archive &amp; Free Quota ({deletableSelectedItems.length})</span>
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
              <span>
                {isExporting
                  ? 'Packaging Archive...'
                  : `Export Backup Copy (${selectedItems.length})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface LeadImportArchiveModalProps {
  isOpen: boolean;
  existingCampaigns: MQLCampaign[];
  userRole?: string | null;
  onClose: () => void;
  onImported: (result: {
    importedCount: number;
    campaignsReused: number;
    campaignsCreated: number;
    importedLeads: any[];
  }) => void;
}

export const LeadImportArchiveModal: React.FC<LeadImportArchiveModalProps> = ({
  isOpen,
  existingCampaigns,
  userRole,
  onClose,
  onImported
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [bundle, setBundle] = useState<LeadArchiveBundle | null>(null);
  const [fileName, setFileName] = useState('');
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [columnCounts, setColumnCounts] = useState<LeadCanvasColumnCounts | null>(null);
  const [countsLoading, setCountsLoading] = useState(false);
  const [quotaModalStage, setQuotaModalStage] = useState<LeadQuotaStageType | null>(null);
  const [quotaModalMetrics, setQuotaModalMetrics] = useState<{
    used: number;
    limit: number;
    pipelineUsed?: number;
    pipelineLimit?: number;
  }>({ used: 0, limit: 5 });

  const refreshQuotaSnapshot = async () => {
    setCountsLoading(true);
    try {
      const counts = await fetchLeadCanvasColumnCountsBackend(getActiveRevOSOrganizationId());
      if (counts) setColumnCounts(counts);
    } catch {
      // Best-effort live preview; backend enforces authoritatively on submit
    } finally {
      setCountsLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setBundle(null);
    setFileName('');
    setSelectedIndices([]);
    setParseError(null);
    setIsReadingFile(false);
    setIsImporting(false);
    setQuotaModalStage(null);
    void refreshQuotaSnapshot();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isImporting && quotaModalStage === null) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isImporting, quotaModalStage, onClose]);

  const selectedEntries = useMemo(() => {
    if (!bundle) return [];
    return selectedIndices
      .map((idx) => bundle.leads[idx])
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [bundle, selectedIndices]);

  const campaignRestorePlan = useMemo(() => {
    if (!bundle || selectedEntries.length === 0) return [];
    return resolveCampaignRestorePlan(
      selectedEntries,
      bundle.campaigns || {},
      existingCampaigns || []
    );
  }, [bundle, selectedEntries, existingCampaigns]);

  const deltas = useMemo(
    () => countLeadArchiveColumnDeltas(selectedEntries),
    [selectedEntries]
  );

  const quotaAnalysis = useMemo(() => {
    if (!columnCounts || selectedEntries.length === 0) {
      return {
        blocked: false,
        blockingStage: null as LeadQuotaStageType | null,
        blockingMessage: '',
        used: 0,
        limit: columnCounts?.limit || 0,
        pipeUsed: columnCounts?.active_deals_count || 0,
        pipeLimit: columnCounts?.pipeline_limit || 0
      };
    }

    const leadLimit = Math.max(0, Number(columnCounts.limit || 0));
    const pipeLimit = Math.max(0, Number(columnCounts.pipeline_limit || 0));
    const leadUsed = Number(columnCounts.lead_count || 0);
    const mqlUsed = Number(columnCounts.mql_count || 0);
    const sqlUsed = Number(columnCounts.sql_count || 0);
    const oppUsed = Number(columnCounts.opportunity_count || 0);
    const pipeUsed = Number(columnCounts.active_deals_count || 0);

    if (leadLimit > 0 && leadUsed + deltas.leadDelta > leadLimit) {
      return {
        blocked: true,
        blockingStage: 'lead' as LeadQuotaStageType,
        blockingMessage: `Lead Column needs ${deltas.leadDelta} slot(s), but ${leadUsed} / ${leadLimit} are used (${Math.max(0, leadLimit - leadUsed)} remaining).`,
        used: leadUsed,
        limit: leadLimit,
        pipeUsed,
        pipeLimit
      };
    }
    if (leadLimit > 0 && deltas.mqlDelta > 0 && mqlUsed + deltas.mqlDelta > leadLimit) {
      return {
        blocked: true,
        blockingStage: 'mql' as LeadQuotaStageType,
        blockingMessage: `MQL Column needs ${deltas.mqlDelta} slot(s), but ${mqlUsed} / ${leadLimit} are used (${Math.max(0, leadLimit - mqlUsed)} remaining).`,
        used: mqlUsed,
        limit: leadLimit,
        pipeUsed,
        pipeLimit
      };
    }
    if (leadLimit > 0 && deltas.sqlDelta > 0 && sqlUsed + deltas.sqlDelta > leadLimit) {
      return {
        blocked: true,
        blockingStage: 'sql' as LeadQuotaStageType,
        blockingMessage: `SQL Column needs ${deltas.sqlDelta} slot(s), but ${sqlUsed} / ${leadLimit} are used (${Math.max(0, leadLimit - sqlUsed)} remaining).`,
        used: sqlUsed,
        limit: leadLimit,
        pipeUsed,
        pipeLimit
      };
    }
    if (leadLimit > 0 && deltas.oppDelta > 0 && oppUsed + deltas.oppDelta > leadLimit) {
      return {
        blocked: true,
        blockingStage: 'opportunity' as LeadQuotaStageType,
        blockingMessage: `Opportunity Column needs ${deltas.oppDelta} slot(s), but ${oppUsed} / ${leadLimit} are used (${Math.max(0, leadLimit - oppUsed)} remaining).`,
        used: oppUsed,
        limit: leadLimit,
        pipeUsed,
        pipeLimit
      };
    }
    if (pipeLimit > 0 && deltas.oppDelta > 0 && pipeUsed + deltas.oppDelta > pipeLimit) {
      return {
        blocked: true,
        blockingStage: 'pipeline' as LeadQuotaStageType,
        blockingMessage: `Active Pipeline Portfolio needs ${deltas.oppDelta} deal slot(s) for imported Opportunity-stage leads, but ${pipeUsed} / ${pipeLimit} active deals are used.`,
        used: oppUsed,
        limit: leadLimit,
        pipeUsed,
        pipeLimit
      };
    }

    return {
      blocked: false,
      blockingStage: null,
      blockingMessage: '',
      used: leadUsed,
      limit: leadLimit,
      pipeUsed,
      pipeLimit
    };
  }, [columnCounts, selectedEntries.length, deltas]);

  if (!isOpen) return null;

  const processSelectedFile = async (file: File) => {
    setIsReadingFile(true);
    setParseError(null);
    setBundle(null);
    setSelectedIndices([]);
    setFileName(file.name);

    try {
      if (file.size > 25 * 1024 * 1024) {
        setParseError('Archive file exceeds the 25 MB maximum supported size.');
        return;
      }
      const text = await file.text();
      const result = await parseAndVerifyLeadArchive(text);
      if (result.ok === false) {
        setParseError(result.error);
        return;
      }
      setBundle(result.bundle);
      setSelectedIndices(result.bundle.leads.map((_, idx) => idx));
    } catch (err: any) {
      setParseError(err?.message || 'Unable to read selected archive file.');
    } finally {
      setIsReadingFile(false);
    }
  };

  const toggleIndex = (idx: number) => {
    setParseError(null);
    setSelectedIndices((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
    );
  };

  const handleConfirm = async () => {
    if (!bundle || selectedEntries.length === 0 || isImporting || quotaAnalysis.blocked) return;
    setIsImporting(true);
    setParseError(null);

    try {
      const res = await importLeadArchiveViaBackend({
        entries: selectedEntries,
        campaigns: bundle.campaigns || {}
      });
      onImported(res);
      onClose();
    } catch (err: any) {
      if (err?.code === 'QUANTITY_QUOTA_EXCEEDED' || err?.code === 'PIPELINE_DEALS_QUOTA_EXCEEDED') {
        void refreshQuotaSnapshot();
        setQuotaModalMetrics({
          used: Number(err.used ?? quotaAnalysis.used),
          limit: Number(err.limit ?? quotaAnalysis.limit),
          pipelineUsed: err.active_deals_count ?? quotaAnalysis.pipeUsed,
          pipelineLimit: err.pipeline_limit ?? quotaAnalysis.pipeLimit
        });
        setQuotaModalStage(err.stage || (err.code === 'PIPELINE_DEALS_QUOTA_EXCEEDED' ? 'pipeline' : 'lead'));
      }
      setParseError(err?.message || 'Failed to import selected leads.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        onClick={() => !isImporting && onClose()}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lead-import-modal-title"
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
                  id="lead-import-modal-title"
                  className="text-sm sm:text-base font-bold text-text-primary truncate"
                >
                  Import &amp; Restore Lead Qualification Archive
                </h3>
                <p className="text-xs text-text-secondary">
                  Import and restore original ICP Campaign(s), leads, MQL, SQL, OQ, and Opportunity progression from a .revos-lead archive.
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
              accept=".revos-lead,.json,application/json"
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
                  {fileName ? fileName : 'Choose a .revos-lead archive file or drop it here'}
                </p>
                <p className="text-[11px] text-text-secondary">
                  Supports single or multi-lead .revos-lead bundles across Lead, MQL, SQL, and Opportunity stages with SHA-256 verification.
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
                      {bundle.leads.length} lead{bundle.leads.length === 1 ? '' : 's'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Exported {new Date(bundle.exportedAt).toLocaleDateString()}</span>
                  </div>
                </div>

                {/* ICP Campaign Restore Plan Preview */}
                {campaignRestorePlan.length > 0 && (
                  <div className="p-3.5 rounded-xl border border-border bg-bg-primary/50 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
                      <FolderGit2 className="h-3.5 w-3.5 text-accent" />
                      <span>Original ICP Campaign(s) Mapping</span>
                    </div>
                    <div className="space-y-1.5">
                      {campaignRestorePlan.map((plan) => (
                        <div
                          key={plan.refKey}
                          className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-bg-surface/80 border border-border/60"
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <span className="font-semibold text-text-primary truncate">
                              {plan.campaignName}
                            </span>
                            {plan.industry && (
                              <span className="text-text-secondary truncate">
                                · {plan.industry}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-text-secondary font-mono tabular-nums">
                              {plan.leadCount} lead{plan.leadCount === 1 ? '' : 's'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${
                                plan.action === 'reuse'
                                  ? 'border-sky-500/35 bg-sky-500/15 text-sky-300'
                                  : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                              }`}
                            >
                              {plan.action === 'reuse' ? 'Match Existing ICP' : 'Restore Original ICP'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-text-primary">
                    Select leads to import into your workspace
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIndices(
                        selectedIndices.length === bundle.leads.length
                          ? []
                          : bundle.leads.map((_, idx) => idx)
                      )
                    }
                    className="text-accent font-semibold hover:underline cursor-pointer"
                  >
                    {selectedIndices.length === bundle.leads.length
                      ? 'Clear selection'
                      : 'Select all'}
                  </button>
                </div>

                <div className="space-y-2.5">
                  {bundle.leads.map((entry, idx) => {
                    const checked = selectedIndices.includes(idx);
                    const sum = entry.summary;
                    return (
                      <label
                        key={idx}
                        className={`flex items-start gap-3 p-3.5 rounded-xl border transition-colors cursor-pointer ${
                          checked
                            ? 'border-accent/45 bg-accent/10'
                            : 'border-border/80 bg-bg-primary/50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleIndex(idx)}
                          className="mt-0.5 h-4 w-4 accent-[#00F090] rounded cursor-pointer shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex items-center gap-2">
                              <span className="text-xs sm:text-sm font-bold text-text-primary truncate">
                                {sum.leadName}
                              </span>
                              <span className="text-[11px] text-text-secondary truncate">
                                · {sum.companyName}
                              </span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase shrink-0 ${
                                STAGE_BADGE_CLASS[sum.stage]
                              }`}
                            >
                              {sum.stage}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-text-secondary">
                            {sum.jobTitle && (
                              <>
                                <span>{sum.jobTitle}</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span className="text-text-primary/90 font-medium">
                              ICP: {sum.campaignName}
                            </span>
                            {sum.opportunityName && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-emerald-300/90 font-medium">
                                  Opp: {sum.opportunityName}
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-[11px] text-text-secondary/90 leading-snug font-mono tabular-nums">
                            Evidence: {sum.mqlEvidenceCount} MQL · {sum.sqlEvidenceCount} SQL ·{' '}
                            {sum.oqEvidenceCount} OQ
                            {sum.mqlScore !== null ? ` · MQL ${Math.round(sum.mqlScore)}%` : ''}
                            {sum.sqlScore !== null ? ` · SQL ${Math.round(sum.sqlScore)}%` : ''}
                            {sum.oqScore !== null ? ` · OQ ${Math.round(sum.oqScore)}%` : ''}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>

                {/* Live Lead Canvas 4-Column + Dual Pipeline Quota Impact Box */}
                {selectedEntries.length > 0 && (
                  <div
                    className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                      quotaAnalysis.blocked
                        ? 'border-red-500/35 bg-red-500/10 text-red-200'
                        : 'border-border bg-bg-primary/55 text-text-secondary'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-text-primary">
                        Lead Canvas Capacity Impact
                      </span>
                      {columnCounts && columnCounts.limit > 0 && (
                        <span className="font-mono tabular-nums text-[11px]">
                          Peak limit: {columnCounts.limit} / column · Pipeline active: {columnCounts.active_deals_count} / {columnCounts.pipeline_limit}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono tabular-nums">
                      <div className="px-2.5 py-1.5 rounded-lg bg-bg-surface/70 border border-border/60">
                        <span className="text-text-secondary block">Lead Col</span>
                        <span className="font-bold text-text-primary">+{deltas.leadDelta}</span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-lg bg-bg-surface/70 border border-border/60">
                        <span className="text-text-secondary block">MQL Col</span>
                        <span className="font-bold text-text-primary">+{deltas.mqlDelta}</span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-lg bg-bg-surface/70 border border-border/60">
                        <span className="text-text-secondary block">SQL Col</span>
                        <span className="font-bold text-text-primary">+{deltas.sqlDelta}</span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-lg bg-bg-surface/70 border border-border/60">
                        <span className="text-text-secondary block">Opp Col</span>
                        <span className="font-bold text-text-primary">+{deltas.oppDelta}</span>
                      </div>
                    </div>

                    {quotaAnalysis.blocked && (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-[11px] text-red-200 leading-relaxed">
                          {quotaAnalysis.blockingMessage}
                        </p>
                        <div className="flex flex-wrap items-center justify-end gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setQuotaModalMetrics({
                                used: quotaAnalysis.used,
                                limit: quotaAnalysis.limit,
                                pipelineUsed: quotaAnalysis.pipeUsed,
                                pipelineLimit: quotaAnalysis.pipeLimit
                              });
                              setQuotaModalStage(quotaAnalysis.blockingStage || 'lead');
                            }}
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
                selectedEntries.length === 0 ||
                isImporting ||
                isReadingFile ||
                countsLoading ||
                quotaAnalysis.blocked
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
                  : `Import & Restore (${selectedEntries.length})`}
              </span>
            </button>
          </div>
        </div>
      </div>

      <LeadQuotaExceededModal
        isOpen={quotaModalStage !== null}
        onClose={() => setQuotaModalStage(null)}
        stage={quotaModalStage || 'lead'}
        currentRole={userRole}
        used={quotaModalMetrics.used}
        limit={quotaModalMetrics.limit}
        pipelineUsed={quotaModalMetrics.pipelineUsed}
        pipelineLimit={quotaModalMetrics.pipelineLimit}
      />
    </>
  );
};
