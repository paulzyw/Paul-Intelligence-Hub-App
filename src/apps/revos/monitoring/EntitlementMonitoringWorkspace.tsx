import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Database,
  FileText,
  Layers,
  RefreshCw,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import {
  captureMonitoringStorageSnapshotBackend,
  exportMonitoringReportBackend,
  getMonitoringAiAnalyticsBackend,
  getMonitoringOrgDetailBackend,
  getMonitoringOverviewBackend,
  getMonitoringResourceConsumptionBackend,
  getMonitoringStorageMetricsBackend,
  listMonitoringOrgUsageBackend,
  listMonitoringTransactionsBackend,
  runMonitoringReconciliationBackend,
  triggerMonitoringFileDownload,
  updateMonitoringStorageQuotasBackend,
  type AiCreditAnalyticsData,
  type MonitoringDateRange,
  type MonitoringExportDataset,
  type MonitoringLedgerType,
  type MonitoringOverviewData,
  type NormalizedOrgUsageRow,
  type OrgUsageDetailData,
  type OrgUsageDirectoryData,
  type ResourceConsumptionData,
  type StorageMetricsData,
  type TransactionsLedgerData
} from '../services/entitlementMonitoringService';
import { MonitoringAiCreditsTab } from './MonitoringAiCreditsTab';
import { MonitoringDateRangePicker, getPtDateOffsetStr } from './MonitoringDateRangePicker';
import { MonitoringOrgDetailDrawer } from './MonitoringOrgDetailDrawer';
import { MonitoringOrgDirectoryTab } from './MonitoringOrgDirectoryTab';
import { MonitoringOverviewTab } from './MonitoringOverviewTab';
import { MonitoringPurgeModal } from './MonitoringPurgeModal';
import { MonitoringResourcesTab } from './MonitoringResourcesTab';
import { MonitoringStorageTab } from './MonitoringStorageTab';
import { MonitoringTransactionsTab } from './MonitoringTransactionsTab';

export type MonitoringSubTab =
  | 'overview'
  | 'ai_credits'
  | 'resources'
  | 'organizations'
  | 'storage'
  | 'transactions';

const HORIZONTAL_TABS: Array<{ id: MonitoringSubTab; label: string; icon: React.ComponentType<any> }> = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'ai_credits', label: 'AI Credits', icon: Sparkles },
  { id: 'resources', label: 'Resource Consumption', icon: Layers },
  { id: 'organizations', label: 'Organization Usage', icon: Building2 },
  { id: 'storage', label: 'Database Storage', icon: Database },
  { id: 'transactions', label: 'Transactions & Audit', icon: FileText }
];

export const EntitlementMonitoringWorkspace: React.FC = () => {
  const { user, profile } = useAuth();
  const [activeSubTab, setActiveSubTab] = useState<MonitoringSubTab>('overview');
  const [dateRange, setDateRange] = useState<MonitoringDateRange>('30d');
  const [customStartDate, setCustomStartDate] = useState<string>(() => getPtDateOffsetStr(-29));
  const [customEndDate, setCustomEndDate] = useState<string>(() => getPtDateOffsetStr(0));
  const [globalOrgId, setGlobalOrgId] = useState<string>('');

  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Per-tab data states
  const [overviewData, setOverviewData] = useState<MonitoringOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  const [aiData, setAiData] = useState<AiCreditAnalyticsData | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiModel, setAiModel] = useState('');
  const [aiEngine, setAiEngine] = useState('');
  const [aiStatus, setAiStatus] = useState('');

  const [resourceData, setResourceData] = useState<ResourceConsumptionData | null>(null);
  const [resourceLoading, setResourceLoading] = useState(false);
  const [resourceTypeFilter, setResourceTypeFilter] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState('');

  const [orgDirData, setOrgDirData] = useState<OrgUsageDirectoryData | null>(null);
  const [orgSelectorItems, setOrgSelectorItems] = useState<NormalizedOrgUsageRow[]>([]);
  const [orgDirLoading, setOrgDirLoading] = useState(false);
  const [orgSearch, setOrgSearch] = useState('');
  const [orgTypeFilter, setOrgTypeFilter] = useState('all');
  const [orgRiskFilter, setOrgRiskFilter] = useState('all');
  const [orgSortBy, setOrgSortBy] = useState('ai_pct');
  const [orgPage, setOrgPage] = useState(1);

  const [storageData, setStorageData] = useState<StorageMetricsData | null>(null);
  const [storageLoading, setStorageLoading] = useState(false);
  const [capturingSnapshot, setCapturingSnapshot] = useState(false);
  const [savingQuotas, setSavingQuotas] = useState(false);

  const [txData, setTxData] = useState<TransactionsLedgerData | null>(null);
  const [txLoading, setTxLoading] = useState(false);
  const [txLedgerType, setTxLedgerType] = useState<MonitoringLedgerType>('ai_calls');
  const [txSearch, setTxSearch] = useState('');
  const [txRequestStatus, setTxRequestStatus] = useState('');
  const [txSeverity, setTxSeverity] = useState('');
  const [txPage, setTxPage] = useState(1);
  const [reconciling, setReconciling] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Slide-over drawer state
  const [inspectOrgId, setInspectOrgId] = useState<string | null>(null);
  const [orgDetail, setOrgDetail] = useState<OrgUsageDetailData | null>(null);
  const [orgDetailLoading, setOrgDetailLoading] = useState(false);
  const [orgDetailError, setOrgDetailError] = useState<string | null>(null);
  const [purgeModalOpen, setPurgeModalOpen] = useState(false);

  const getDateWindowParams = useCallback(
    () =>
      dateRange === 'custom'
        ? { date_range: dateRange, start_date: customStartDate, end_date: customEndDate }
        : { date_range: dateRange },
    [dateRange, customStartDate, customEndDate]
  );

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setBannerError(null);
    try {
      const res = await getMonitoringOverviewBackend({
        ...getDateWindowParams(),
        ...(globalOrgId ? { organization_id: globalOrgId } : {})
      });
      setOverviewData(res);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to load Entitlement Monitoring overview.');
    } finally {
      setOverviewLoading(false);
    }
  }, [getDateWindowParams, globalOrgId]);

  const loadAiAnalytics = useCallback(async () => {
    setAiLoading(true);
    setBannerError(null);
    try {
      const res = await getMonitoringAiAnalyticsBackend({
        ...getDateWindowParams(),
        ...(globalOrgId ? { organization_id: globalOrgId } : {}),
        ...(aiModel ? { model: aiModel } : {}),
        ...(aiEngine ? { engine: aiEngine } : {}),
        ...(aiStatus ? { request_status: aiStatus } : {})
      });
      setAiData(res);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to load AI Credit analytics.');
    } finally {
      setAiLoading(false);
    }
  }, [getDateWindowParams, globalOrgId, aiModel, aiEngine, aiStatus]);

  const loadResources = useCallback(async () => {
    setResourceLoading(true);
    setBannerError(null);
    try {
      const res = await getMonitoringResourceConsumptionBackend({
        ...getDateWindowParams(),
        ...(globalOrgId ? { organization_id: globalOrgId } : {}),
        ...(resourceTypeFilter ? { resource_type: resourceTypeFilter } : {}),
        ...(eventTypeFilter ? { event_type: eventTypeFilter } : {})
      });
      setResourceData(res);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to load EFME resource consumption.');
    } finally {
      setResourceLoading(false);
    }
  }, [getDateWindowParams, globalOrgId, resourceTypeFilter, eventTypeFilter]);

  const loadOrgDirectory = useCallback(async () => {
    setOrgDirLoading(true);
    setBannerError(null);
    try {
      const res = await listMonitoringOrgUsageBackend({
        search: orgSearch || undefined,
        org_type: orgTypeFilter,
        risk_level: orgRiskFilter,
        sort_by: orgSortBy,
        sort_dir: orgSortBy === 'name' || orgSortBy === 'expires_at' ? 'asc' : 'desc',
        page: orgPage,
        page_size: 25
      });
      setOrgDirData(res);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to load Organization Usage directory.');
    } finally {
      setOrgDirLoading(false);
    }
  }, [orgSearch, orgTypeFilter, orgRiskFilter, orgSortBy, orgPage]);

  const loadStorageMetrics = useCallback(async () => {
    setStorageLoading(true);
    setBannerError(null);
    try {
      const res = await getMonitoringStorageMetricsBackend();
      setStorageData(res);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to load Database & Storage telemetry.');
    } finally {
      setStorageLoading(false);
    }
  }, []);

  const loadTransactions = useCallback(async () => {
    setTxLoading(true);
    setBannerError(null);
    try {
      const res = await listMonitoringTransactionsBackend({
        ledger_type: txLedgerType,
        ...getDateWindowParams(),
        ...(globalOrgId ? { organization_id: globalOrgId } : {}),
        ...(txSearch ? { search: txSearch } : {}),
        ...(txRequestStatus ? { request_status: txRequestStatus } : {}),
        ...(txSeverity ? { severity: txSeverity } : {}),
        page: txPage,
        page_size: 20
      });
      setTxData(res);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to load Transactions & Audit ledger.');
    } finally {
      setTxLoading(false);
    }
  }, [txLedgerType, getDateWindowParams, globalOrgId, txSearch, txRequestStatus, txSeverity, txPage]);

  // Seed organization selector list on first mount + load active sub-tab whenever inputs change
  useEffect(() => {
    if (activeSubTab === 'overview') {
      void loadOverview();
    } else if (activeSubTab === 'ai_credits') {
      void loadAiAnalytics();
    } else if (activeSubTab === 'resources') {
      void loadResources();
    } else if (activeSubTab === 'organizations') {
      void loadOrgDirectory();
    } else if (activeSubTab === 'storage') {
      void loadStorageMetrics();
    } else if (activeSubTab === 'transactions') {
      void loadTransactions();
    }
  }, [
    activeSubTab,
    loadOverview,
    loadAiAnalytics,
    loadResources,
    loadOrgDirectory,
    loadStorageMetrics,
    loadTransactions
  ]);

  // Preload lightweight org options list once if not loaded yet
  useEffect(() => {
    if (orgSelectorItems.length === 0) {
      void listMonitoringOrgUsageBackend({ page: 1, page_size: 100 })
        .then((res) => setOrgSelectorItems(res.items || []))
        .catch(() => {});
    }
  }, [orgSelectorItems.length]);

  const loadOrgDetail = useCallback(
    async (organizationId: string) => {
      setOrgDetailLoading(true);
      setOrgDetailError(null);
      try {
        const res = await getMonitoringOrgDetailBackend({
          organization_id: organizationId,
          ...getDateWindowParams()
        });
        setOrgDetail(res);
      } catch (err: any) {
        setOrgDetailError(err?.message || 'Unable to load organization detail.');
      } finally {
        setOrgDetailLoading(false);
      }
    },
    [getDateWindowParams]
  );

  const handleInspectOrg = (organizationId: string) => {
    setInspectOrgId(organizationId);
    setOrgDetail(null);
    void loadOrgDetail(organizationId);
  };

  const handleRefreshActive = () => {
    setBannerSuccess(null);
    if (activeSubTab === 'overview') void loadOverview();
    else if (activeSubTab === 'ai_credits') void loadAiAnalytics();
    else if (activeSubTab === 'resources') void loadResources();
    else if (activeSubTab === 'organizations') void loadOrgDirectory();
    else if (activeSubTab === 'storage') void loadStorageMetrics();
    else if (activeSubTab === 'transactions') void loadTransactions();
  };

  const handleCaptureSnapshot = async () => {
    setCapturingSnapshot(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const res = await captureMonitoringStorageSnapshotBackend();
      if (res.storage_metrics) setStorageData(res.storage_metrics);
      else await loadStorageMetrics();
      setBannerSuccess('Live PostgreSQL and storage bucket snapshot captured successfully.');
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to capture live storage snapshot.');
    } finally {
      setCapturingSnapshot(false);
    }
  };

  const handleUpdateStorageQuotas = async (next: {
    db_quota_bytes?: number;
    storage_quota_bytes?: number;
  }) => {
    setSavingQuotas(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const res = await updateMonitoringStorageQuotasBackend(next);
      if (res.storage_metrics) setStorageData(res.storage_metrics);
      else await loadStorageMetrics();
      setBannerSuccess('Database and storage bucket quota benchmarks saved successfully.');
    } catch (err: any) {
      const msg = err?.message || 'Failed to save storage quota benchmarks.';
      setBannerError(msg);
      throw err;
    } finally {
      setSavingQuotas(false);
    }
  };

  const handleRunReconciliation = async (autoRemediate: boolean) => {
    setReconciling(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const res = await runMonitoringReconciliationBackend({ auto_remediate: autoRemediate });
      setTxLedgerType('reconciliation');
      setTxPage(1);
      await loadTransactions();
      setBannerSuccess(
        `EFME Audit complete (${res.audit_result.findings_count} findings · ${res.audit_result.remediated_count} remediated).`
      );
    } catch (err: any) {
      setBannerError(err?.message || 'EFME reconciliation audit failed.');
    } finally {
      setReconciling(false);
    }
  };

  const handleExport = async (dataset: MonitoringExportDataset, format: 'csv' | 'json') => {
    setExporting(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const res = await exportMonitoringReportBackend({
        dataset,
        format,
        ...getDateWindowParams(),
        ...(globalOrgId ? { organization_id: globalOrgId } : {}),
        ...(txSearch ? { search: txSearch } : {})
      });
      triggerMonitoringFileDownload(res.filename, res.mime_type, res.content);
      setBannerSuccess(`Exported ${res.row_count} row(s) to ${res.filename}.`);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to export report.');
    } finally {
      setExporting(false);
    }
  };

  const isBusy =
    overviewLoading ||
    aiLoading ||
    resourceLoading ||
    orgDirLoading ||
    storageLoading ||
    txLoading;

  return (
    <>
      <div className="space-y-5">
        {/* Top Workspace Header & Global Filters */}
        <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-bold text-text-primary tracking-tight">
                RevOS Entitlement Monitoring
              </h2>
              <p className="text-xs text-text-secondary">
                Platform-wide AI credit velocity, authoritative EFME quota utilization, storage footprint, and immutable audit ledger · Pacific Time (America/Los_Angeles)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {activeSubTab !== 'organizations' && activeSubTab !== 'storage' && (
                <select
                  value={globalOrgId}
                  onChange={(e) => setGlobalOrgId(e.target.value)}
                  aria-label="Filter by Organization"
                  className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent max-w-[220px]"
                >
                  <option value="">All Organizations (Platform)</option>
                  {(orgSelectorItems.length > 0 ? orgSelectorItems : orgDirData?.items || []).map((o) => (
                    <option key={o.organization_id} value={o.organization_id}>
                      {o.name} ({o.org_type})
                    </option>
                  ))}
                </select>
              )}

              {activeSubTab !== 'organizations' && activeSubTab !== 'storage' && (
                <MonitoringDateRangePicker
                  dateRange={dateRange}
                  startDate={customStartDate}
                  endDate={customEndDate}
                  onSelectPreset={(nextRange) => {
                    setDateRange(nextRange);
                    setTxPage(1);
                  }}
                  onApplyCustomRange={(start, end) => {
                    setCustomStartDate(start);
                    setCustomEndDate(end);
                    setDateRange('custom');
                    setTxPage(1);
                  }}
                />
              )}

              <button
                type="button"
                disabled={isBusy}
                onClick={handleRefreshActive}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw size={13} className={isBusy ? 'animate-spin' : ''} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => setPurgeModalOpen(true)}
                aria-label="Purge historical monitoring data"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 hover:border-rose-500/60 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 size={13} />
                <span>Purge Data</span>
              </button>
            </div>
          </div>

          {/* 6 Interactive Dashboard Tabs — Horizontal Tab Bar */}
          <div
            role="tablist"
            aria-label="Entitlement Monitoring Sections"
            className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar-horizontal border-t border-border/70 pt-3 pb-2"
          >
            {HORIZONTAL_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveSubTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-accent text-slate-950'
                      : 'text-text-secondary hover:text-text-primary hover:bg-bg-primary'
                  }`}
                >
                  <Icon size={14} className="shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Feedback Banners */}
        {bannerError && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-400">
            <div className="flex items-center gap-2">
              <AlertTriangle size={15} className="shrink-0" />
              <span>{bannerError}</span>
            </div>
            <button type="button" onClick={() => setBannerError(null)} className="p-1 cursor-pointer">
              <X size={14} />
            </button>
          </div>
        )}

        {bannerSuccess && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-400">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={15} className="shrink-0" />
              <span>{bannerSuccess}</span>
            </div>
            <button type="button" onClick={() => setBannerSuccess(null)} className="p-1 cursor-pointer">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Active Horizontal Tab Panel */}
        {activeSubTab === 'overview' && (
          <MonitoringOverviewTab
            data={overviewData}
            loading={overviewLoading}
            selectedOrgId={globalOrgId}
            onFetchAllTimeTrend={async () => {
              const allRes = await getMonitoringOverviewBackend({
                date_range: 'all',
                ...(globalOrgId ? { organization_id: globalOrgId } : {})
              });
              return allRes.daily_ai_trend_all_time ?? allRes.daily_ai_trend;
            }}
            onRefresh={() => void loadOverview()}
            onInspectOrg={handleInspectOrg}
            onNavigateTab={(tab) => setActiveSubTab(tab)}
          />
        )}

        {activeSubTab === 'ai_credits' && (
          <MonitoringAiCreditsTab
            data={aiData}
            loading={aiLoading}
            selectedOrgId={globalOrgId}
            selectedModel={aiModel}
            selectedEngine={aiEngine}
            selectedStatus={aiStatus}
            onFetchAllTimeDailySeries={async () => {
              const allRes = await getMonitoringAiAnalyticsBackend({
                date_range: 'all',
                ...(globalOrgId ? { organization_id: globalOrgId } : {}),
                ...(aiModel ? { model: aiModel } : {}),
                ...(aiEngine ? { engine: aiEngine } : {}),
                ...(aiStatus ? { request_status: aiStatus } : {})
              });
              return allRes.daily_series_all_time ?? allRes.daily_series;
            }}
            onChangeFilters={(next) => {
              if (next.model !== undefined) setAiModel(next.model);
              if (next.engine !== undefined) setAiEngine(next.engine);
              if (next.request_status !== undefined) setAiStatus(next.request_status);
            }}
            onRefresh={() => void loadAiAnalytics()}
            onInspectOrg={handleInspectOrg}
          />
        )}

        {activeSubTab === 'resources' && (
          <MonitoringResourcesTab
            data={resourceData}
            loading={resourceLoading}
            selectedOrgId={globalOrgId}
            selectedResourceType={resourceTypeFilter}
            selectedEventType={eventTypeFilter}
            onFetchAllTimeTimeline={async () => {
              const allRes = await getMonitoringResourceConsumptionBackend({
                date_range: 'all',
                ...(globalOrgId ? { organization_id: globalOrgId } : {}),
                ...(resourceTypeFilter ? { resource_type: resourceTypeFilter } : {}),
                ...(eventTypeFilter ? { event_type: eventTypeFilter } : {})
              });
              return allRes.timeline_daily_all_time ?? allRes.timeline_daily;
            }}
            onChangeFilters={(next) => {
              if (next.resource_type !== undefined) setResourceTypeFilter(next.resource_type);
              if (next.event_type !== undefined) setEventTypeFilter(next.event_type);
            }}
            onRefresh={() => void loadResources()}
            onInspectOrg={handleInspectOrg}
          />
        )}

        {activeSubTab === 'organizations' && (
          <MonitoringOrgDirectoryTab
            data={orgDirData}
            loading={orgDirLoading}
            search={orgSearch}
            orgType={orgTypeFilter}
            riskLevel={orgRiskFilter}
            sortBy={orgSortBy}
            page={orgPage}
            onChangeQuery={(next) => {
              if (next.search !== undefined) setOrgSearch(next.search);
              if (next.org_type !== undefined) setOrgTypeFilter(next.org_type);
              if (next.risk_level !== undefined) setOrgRiskFilter(next.risk_level);
              if (next.sort_by !== undefined) setOrgSortBy(next.sort_by);
              if (next.page !== undefined) setOrgPage(next.page);
            }}
            onRefresh={() => void loadOrgDirectory()}
            onInspectOrg={handleInspectOrg}
          />
        )}

        {activeSubTab === 'storage' && (
          <MonitoringStorageTab
            data={storageData}
            loading={storageLoading}
            capturing={capturingSnapshot}
            savingQuotas={savingQuotas}
            onCaptureSnapshot={() => void handleCaptureSnapshot()}
            onSaveQuotas={handleUpdateStorageQuotas}
            onRefresh={() => void loadStorageMetrics()}
            onInspectOrg={handleInspectOrg}
          />
        )}

        {activeSubTab === 'transactions' && (
          <MonitoringTransactionsTab
            data={txData}
            loading={txLoading}
            reconciling={reconciling}
            exporting={exporting}
            ledgerType={txLedgerType}
            search={txSearch}
            requestStatus={txRequestStatus}
            severity={txSeverity}
            page={txPage}
            onChangeQuery={(next) => {
              if (next.ledger_type !== undefined) setTxLedgerType(next.ledger_type);
              if (next.search !== undefined) setTxSearch(next.search);
              if (next.request_status !== undefined) setTxRequestStatus(next.request_status);
              if (next.severity !== undefined) setTxSeverity(next.severity);
              if (next.page !== undefined) setTxPage(next.page);
            }}
            onRunReconciliation={(autoRemediate) => void handleRunReconciliation(autoRemediate)}
            onExport={(dataset, fmt) => void handleExport(dataset, fmt)}
            onRefresh={() => void loadTransactions()}
          />
        )}
      </div>

      {/* Organization Usage Drill-Down Drawer */}
      <MonitoringOrgDetailDrawer
        organizationId={inspectOrgId}
        detail={orgDetail}
        loading={orgDetailLoading}
        error={orgDetailError}
        onClose={() => {
          setInspectOrgId(null);
          setOrgDetail(null);
          setOrgDetailError(null);
        }}
        onRetry={() => {
          if (inspectOrgId) void loadOrgDetail(inspectOrgId);
        }}
      />

      {/* Date-Range Historical Monitoring Data Purge Modal */}
      <MonitoringPurgeModal
        open={purgeModalOpen}
        userEmail={String(user?.email || profile?.email || '')}
        defaultStartDate={dateRange === 'custom' ? customStartDate : undefined}
        defaultEndDate={dateRange === 'custom' ? customEndDate : undefined}
        onClose={() => setPurgeModalOpen(false)}
        onPurged={(result) => {
          setBannerSuccess(
            `Purged ${result.total_rows.toLocaleString()} historical monitoring record(s) from ${result.start_date_pt} to ${result.end_date_pt} (PT).`
          );
          handleRefreshActive();
        }}
      />
    </>
  );
};
