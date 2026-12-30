import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  FileText,
  Flame,
  Layers,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { useAuth } from '../../../../context/AuthContext';
import {
  exportFuimReportBackend,
  getFuimAccountTierAnalyticsBackend,
  getFuimFeatureAnalyticsBackend,
  getFuimFilterMetadataBackend,
  getFuimHeatmapMatrixBackend,
  getFuimOrganizationAnalyticsBackend,
  getFuimOverviewBackend,
  getFuimUserAnalyticsBackend,
  getFuimUserDetailBackend,
  listFuimAuditEventsBackend,
  reconcileFuimRollupsBackend,
  triggerFuimFileDownload,
  type FuimAccountTierAnalyticsData,
  type FuimAuditEventsData,
  type FuimExportDataset,
  type FuimFeatureAnalyticsData,
  type FuimFilterMetadataData,
  type FuimHeatmapMatrixData,
  type FuimOrganizationAnalyticsData,
  type FuimOverviewData,
  type FuimUserAnalyticsData,
  type FuimUserDetailData
} from '../../services/fuimMonitoringService';
import { formatPtDateTime } from '../MonitoringFormatters';
import { FuimAccountTierTab } from './FuimAccountTierTab';
import { FuimEventLedgerTab } from './FuimEventLedgerTab';
import { FuimFeatureAnalyticsTab } from './FuimFeatureAnalyticsTab';
import { DEFAULT_FUIM_FILTER_STATE, FuimFilterBar, type FuimFilterState } from './FuimFilterBar';
import { FuimHeatmapTab } from './FuimHeatmapTab';
import { FuimOrganizationAnalyticsTab } from './FuimOrganizationAnalyticsTab';
import { FuimOverviewTab, type FuimTabId } from './FuimOverviewTab';
import { FuimPurgeModal } from './FuimPurgeModal';
import { FuimUserAnalyticsTab } from './FuimUserAnalyticsTab';
import { FuimUserDetailDrawer } from './FuimUserDetailDrawer';

export const FUIM_HORIZONTAL_TABS: Array<{
  id: FuimTabId;
  label: string;
  pageCode: string;
  icon: React.ComponentType<any>;
}> = [
  { id: 'overview', label: 'Overview', pageCode: 'FUIM-P01', icon: Activity },
  { id: 'features', label: 'Feature Analytics', pageCode: 'FUIM-P02', icon: Layers },
  { id: 'heatmap', label: 'Time-Series Heatmap', pageCode: 'FUIM-P03', icon: Flame },
  { id: 'tiers', label: 'Account Tier Breakdown', pageCode: 'FUIM-P04', icon: Sparkles },
  { id: 'organizations', label: 'Organization Analytics', pageCode: 'FUIM-P05', icon: Building2 },
  { id: 'users', label: 'User Analytics', pageCode: 'FUIM-P06', icon: Users },
  { id: 'events', label: 'Event Ledger & Export', pageCode: 'FUIM-P07', icon: FileText }
];

export const FeatureUsageMonitoringWorkspace: React.FC = () => {
  const { user, profile } = useAuth();
  const [activeTab, setActiveTab] = useState<FuimTabId>('overview');
  const [filterState, setFilterState] = useState<FuimFilterState>(DEFAULT_FUIM_FILTER_STATE);

  const [metadata, setMetadata] = useState<FuimFilterMetadataData | null>(null);
  const [metadataLoading, setMetadataLoading] = useState(false);

  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const [lastRefreshedIso, setLastRefreshedIso] = useState<string | null>(null);

  // Tab data states
  const [overviewData, setOverviewData] = useState<FuimOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  const [featureData, setFeatureData] = useState<FuimFeatureAnalyticsData | null>(null);
  const [featureLoading, setFeatureLoading] = useState(false);

  const [heatmapData, setHeatmapData] = useState<FuimHeatmapMatrixData | null>(null);
  const [heatmapLoading, setHeatmapLoading] = useState(false);

  const [tierData, setTierData] = useState<FuimAccountTierAnalyticsData | null>(null);
  const [tierLoading, setTierLoading] = useState(false);

  const [orgData, setOrgData] = useState<FuimOrganizationAnalyticsData | null>(null);
  const [orgLoading, setOrgLoading] = useState(false);

  const [userData, setUserData] = useState<FuimUserAnalyticsData | null>(null);
  const [userLoading, setUserLoading] = useState(false);

  const [ledgerData, setLedgerData] = useState<FuimAuditEventsData | null>(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerEventType, setLedgerEventType] = useState('');
  const [ledgerStatus, setLedgerStatus] = useState('');
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledgerPageSize, setLedgerPageSize] = useState(25);
  const [ledgerUserId, setLedgerUserId] = useState('');

  // Operational controls
  const [reconciling, setReconciling] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [purgeModalOpen, setPurgeModalOpen] = useState(false);

  // User detail drawer state
  const [inspectUserId, setInspectUserId] = useState<string | null>(null);
  const [userDetail, setUserDetail] = useState<FuimUserDetailData | null>(null);
  const [userDetailLoading, setUserDetailLoading] = useState(false);
  const [userDetailError, setUserDetailError] = useState<string | null>(null);

  const isSuperAdmin = profile?.role === 'super_admin';

  const getDateWindowParams = useCallback(
    () =>
      filterState.dateRange === 'custom'
        ? {
            date_range: filterState.dateRange,
            start_date: filterState.startDate,
            end_date: filterState.endDate
          }
        : { date_range: filterState.dateRange },
    [filterState.dateRange, filterState.startDate, filterState.endDate]
  );

  const getCommonParams = useCallback(
    () => ({
      ...getDateWindowParams(),
      ...(filterState.organizationId ? { organization_id: filterState.organizationId } : {}),
      ...(filterState.organizationalUnitId
        ? { organizational_unit_id: filterState.organizationalUnitId }
        : {}),
      ...(filterState.role ? { role: filterState.role } : {}),
      ...(filterState.category ? { category: filterState.category } : {}),
      include_internal: filterState.includeInternal
    }),
    [
      getDateWindowParams,
      filterState.organizationId,
      filterState.organizationalUnitId,
      filterState.role,
      filterState.category,
      filterState.includeInternal
    ]
  );

  // Load filter metadata & org units cascade
  const loadMetadata = useCallback(async () => {
    if (!isSuperAdmin) return;
    setMetadataLoading(true);
    try {
      const res = await getFuimFilterMetadataBackend({
        ...(filterState.organizationId ? { organization_id: filterState.organizationId } : {})
      });
      setMetadata(res);
    } catch {
      // Tab loaders surface main error banner if backend is unreachable
    } finally {
      setMetadataLoading(false);
    }
  }, [isSuperAdmin, filterState.organizationId]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setBannerError(null);
    try {
      const res = await getFuimOverviewBackend({
        ...getCommonParams(),
        ...(filterState.featureId ? { feature_id: filterState.featureId } : {})
      });
      setOverviewData(res);
      setLastRefreshedIso(new Date().toISOString());
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to load FUIM Overview.');
    } finally {
      setOverviewLoading(false);
    }
  }, [getCommonParams, filterState.featureId]);

  const loadFeatureAnalytics = useCallback(async () => {
    setFeatureLoading(true);
    setBannerError(null);
    try {
      const res = await getFuimFeatureAnalyticsBackend(getCommonParams());
      setFeatureData(res);
      setLastRefreshedIso(new Date().toISOString());
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to load FUIM Feature Analytics.');
    } finally {
      setFeatureLoading(false);
    }
  }, [getCommonParams]);

  const loadHeatmapMatrix = useCallback(async () => {
    setHeatmapLoading(true);
    setBannerError(null);
    try {
      const res = await getFuimHeatmapMatrixBackend(getCommonParams());
      setHeatmapData(res);
      setLastRefreshedIso(new Date().toISOString());
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to load FUIM Time-Series Heatmap.');
    } finally {
      setHeatmapLoading(false);
    }
  }, [getCommonParams]);

  const loadAccountTiers = useCallback(async () => {
    setTierLoading(true);
    setBannerError(null);
    try {
      const res = await getFuimAccountTierAnalyticsBackend({
        ...getDateWindowParams(),
        include_internal: filterState.includeInternal
      });
      setTierData(res);
      setLastRefreshedIso(new Date().toISOString());
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to load Account Tier Breakdown.');
    } finally {
      setTierLoading(false);
    }
  }, [getDateWindowParams, filterState.includeInternal]);

  const loadOrganizations = useCallback(async () => {
    setOrgLoading(true);
    setBannerError(null);
    try {
      const res = await getFuimOrganizationAnalyticsBackend({
        ...getDateWindowParams(),
        ...(filterState.organizationId ? { organization_id: filterState.organizationId } : {}),
        include_internal: filterState.includeInternal
      });
      setOrgData(res);
      setLastRefreshedIso(new Date().toISOString());
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to load Organization Analytics.');
    } finally {
      setOrgLoading(false);
    }
  }, [getDateWindowParams, filterState.organizationId, filterState.includeInternal]);

  const loadUsers = useCallback(async () => {
    setUserLoading(true);
    setBannerError(null);
    try {
      const res = await getFuimUserAnalyticsBackend({
        ...getDateWindowParams(),
        ...(filterState.organizationId ? { organization_id: filterState.organizationId } : {}),
        ...(filterState.role ? { role: filterState.role } : {}),
        ...(filterState.search.trim() ? { search: filterState.search.trim() } : {}),
        include_internal: filterState.includeInternal,
        limit: 150
      });
      setUserData(res);
      setLastRefreshedIso(new Date().toISOString());
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to load User Analytics.');
    } finally {
      setUserLoading(false);
    }
  }, [
    getDateWindowParams,
    filterState.organizationId,
    filterState.role,
    filterState.search,
    filterState.includeInternal
  ]);

  const loadEventLedger = useCallback(async () => {
    setLedgerLoading(true);
    setBannerError(null);
    try {
      const res = await listFuimAuditEventsBackend({
        ...getDateWindowParams(),
        ...(filterState.organizationId ? { organization_id: filterState.organizationId } : {}),
        ...(filterState.featureId ? { feature_id: filterState.featureId } : {}),
        ...(filterState.role ? { role: filterState.role } : {}),
        ...(filterState.search.trim() ? { search: filterState.search.trim() } : {}),
        ...(ledgerUserId ? { user_id: ledgerUserId } : {}),
        ...(ledgerEventType ? { event_type: ledgerEventType } : {}),
        ...(ledgerStatus ? { execution_status: ledgerStatus } : {}),
        include_internal: filterState.includeInternal,
        page: ledgerPage,
        page_size: ledgerPageSize
      });
      setLedgerData(res);
      setLastRefreshedIso(new Date().toISOString());
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to load Feature Telemetry Event Ledger.');
    } finally {
      setLedgerLoading(false);
    }
  }, [
    getDateWindowParams,
    filterState.organizationId,
    filterState.featureId,
    filterState.role,
    filterState.search,
    filterState.includeInternal,
    ledgerUserId,
    ledgerEventType,
    ledgerStatus,
    ledgerPage,
    ledgerPageSize
  ]);

  // Load only the currently active horizontal view
  useEffect(() => {
    if (!isSuperAdmin) return;
    if (activeTab === 'overview') void loadOverview();
    else if (activeTab === 'features') void loadFeatureAnalytics();
    else if (activeTab === 'heatmap') void loadHeatmapMatrix();
    else if (activeTab === 'tiers') void loadAccountTiers();
    else if (activeTab === 'organizations') void loadOrganizations();
    else if (activeTab === 'users') void loadUsers();
    else if (activeTab === 'events') void loadEventLedger();
  }, [
    isSuperAdmin,
    activeTab,
    loadOverview,
    loadFeatureAnalytics,
    loadHeatmapMatrix,
    loadAccountTiers,
    loadOrganizations,
    loadUsers,
    loadEventLedger
  ]);

  const loadUserDetail = useCallback(
    async (userId: string) => {
      setUserDetailLoading(true);
      setUserDetailError(null);
      try {
        const res = await getFuimUserDetailBackend({
          user_id: userId,
          ...getDateWindowParams()
        });
        setUserDetail(res);
      } catch (err: any) {
        setUserDetailError(err?.message || 'Unable to load user telemetry dossier.');
      } finally {
        setUserDetailLoading(false);
      }
    },
    [getDateWindowParams]
  );

  const handleInspectUser = (userId: string) => {
    setInspectUserId(userId);
    setUserDetail(null);
    void loadUserDetail(userId);
  };

  const handleRefreshActive = () => {
    setBannerSuccess(null);
    if (activeTab === 'overview') void loadOverview();
    else if (activeTab === 'features') void loadFeatureAnalytics();
    else if (activeTab === 'heatmap') void loadHeatmapMatrix();
    else if (activeTab === 'tiers') void loadAccountTiers();
    else if (activeTab === 'organizations') void loadOrganizations();
    else if (activeTab === 'users') void loadUsers();
    else if (activeTab === 'events') void loadEventLedger();
  };

  const handleReconcileRollups = async () => {
    setReconciling(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const res = await reconcileFuimRollupsBackend({
        ...getDateWindowParams(),
        capture_snapshot: true
      });
      setBannerSuccess(
        `Rollup reconciliation complete (${res.reconciled_window_pt.start_date_pt} → ${res.reconciled_window_pt.end_date_pt} PT · ${res.health_counts.daily_feature_rollups_rows.toLocaleString()} rollup rows).`
      );
      handleRefreshActive();
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to reconcile FUIM daily rollups.');
    } finally {
      setReconciling(false);
    }
  };

  const handleExportDataset = async (dataset: FuimExportDataset, format: 'csv' | 'json') => {
    setExporting(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const res = await exportFuimReportBackend({
        dataset,
        format,
        ...getCommonParams(),
        ...(filterState.featureId ? { feature_id: filterState.featureId } : {}),
        ...(filterState.search.trim() ? { search: filterState.search.trim() } : {}),
        ...(ledgerUserId ? { user_id: ledgerUserId } : {}),
        ...(ledgerEventType ? { event_type: ledgerEventType } : {}),
        ...(ledgerStatus ? { execution_status: ledgerStatus } : {})
      });
      triggerFuimFileDownload(res.filename, res.mime_type, res.content);
      setBannerSuccess(`Exported ${res.row_count.toLocaleString()} row(s) to ${res.filename}.`);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to export FUIM dataset.');
    } finally {
      setExporting(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-10 text-center space-y-3">
        <ShieldAlert size={26} className="text-amber-500 mx-auto" />
        <h2 className="text-base font-bold text-text-primary">Super Admin Access Required</h2>
        <p className="text-xs text-text-secondary max-w-md mx-auto">
          RevOS Feature Usage Intelligence &amp; Monitoring (FUIM) is restricted to active{' '}
          <span className="font-mono text-text-primary">super_admin</span> governance accounts (PA-002).
        </p>
      </div>
    );
  }

  const isBusy =
    overviewLoading ||
    featureLoading ||
    heatmapLoading ||
    tierLoading ||
    orgLoading ||
    userLoading ||
    ledgerLoading;

  return (
    <>
      <div className="space-y-4">
        {/* Workspace Header + Horizontal 7-Page Tab Bar */}
        <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-bold text-text-primary tracking-tight">
                RevOS Feature Usage Intelligence &amp; Monitoring (FUIM)
              </h2>
              <p className="text-xs text-text-secondary">
                31-feature adoption intelligence, Pacific Time (America/Los_Angeles) heatmaps, EFME tier matrix gaps, UOAMS hierarchy, and raw telemetry ledger
                {lastRefreshedIso ? ` · Updated ${formatPtDateTime(lastRefreshedIso)}` : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy || reconciling}
                onClick={() => void handleReconcileRollups()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles size={13} className={reconciling ? 'animate-spin text-accent' : 'text-accent'} />
                <span>{reconciling ? 'Reconciling...' : 'Reconcile Rollups'}</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={handleRefreshActive}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw size={13} className={isBusy ? 'animate-spin' : ''} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => setPurgeModalOpen(true)}
                aria-label="Purge historical FUIM telemetry"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 hover:border-rose-500/60 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 size={13} />
                <span>Purge Data</span>
              </button>
            </div>
          </div>

          {/* 7-Page Horizontal Navigation Bar — Primary Scrollbar */}
          <div
            role="tablist"
            aria-label="Feature Usage Monitoring Sections"
            className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar-horizontal-neutral border-t border-border/70 pt-3 pb-1.5"
          >
            {FUIM_HORIZONTAL_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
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

        {/* Shared Multi-Axis Filter Bar (PT Calendar, Org->Unit, Role, Category->Feature, Internal Toggle) */}
        <FuimFilterBar
          value={filterState}
          metadata={metadata}
          metadataLoading={metadataLoading}
          onChange={(next) => {
            setFilterState(next);
            if (next.search !== filterState.search || next.featureId !== filterState.featureId) {
              setLedgerPage(1);
            }
          }}
          showOrgUnitCascade={activeTab !== 'tiers'}
          showRoleFilter={activeTab !== 'tiers' && activeTab !== 'organizations'}
          showFeatureFilters={
            activeTab === 'overview' ||
            activeTab === 'features' ||
            activeTab === 'heatmap' ||
            activeTab === 'events'
          }
          showSearch={activeTab === 'users' || activeTab === 'events'}
        />

        {/* Active User Scope Chip inside Event Ledger if narrowed from User Dossier */}
        {activeTab === 'events' && ledgerUserId && (
          <div className="rounded-xl border border-accent/40 bg-accent/10 px-4 py-2 flex items-center justify-between gap-2 text-xs">
            <span className="text-text-primary">
              Event Ledger filtered to User ID:{' '}
              <span className="font-mono text-accent">{ledgerUserId}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setLedgerUserId('');
                setLedgerPage(1);
              }}
              className="text-accent font-semibold hover:underline cursor-pointer"
            >
              Clear User Filter
            </button>
          </div>
        )}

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

        {/* Active FUIM Tab Panel */}
        {activeTab === 'overview' && (
          <FuimOverviewTab
            data={overviewData}
            loading={overviewLoading}
            onRefresh={() => void loadOverview()}
            onInspectFeature={(featureId) => {
              setFilterState((prev) => ({ ...prev, featureId }));
              setActiveTab('features');
            }}
            onInspectUser={handleInspectUser}
            onNavigateTab={(tab, presetFilter) => {
              if (presetFilter?.featureId) {
                setFilterState((prev) => ({ ...prev, featureId: presetFilter.featureId || '' }));
              }
              if (presetFilter?.eventType) {
                setLedgerEventType(presetFilter.eventType);
                setLedgerPage(1);
              }
              setActiveTab(tab);
            }}
          />
        )}

        {activeTab === 'features' && (
          <FuimFeatureAnalyticsTab
            data={featureData}
            loading={featureLoading}
            selectedFeatureId={filterState.featureId || undefined}
            onRefresh={() => void loadFeatureAnalytics()}
            onExportFeatures={(fmt) => void handleExportDataset('feature_analytics', fmt)}
            onInspectFeatureInHeatmap={(featureId) => {
              setFilterState((prev) => ({ ...prev, featureId }));
              setActiveTab('heatmap');
            }}
            onInspectFeatureInLedger={(featureId) => {
              setFilterState((prev) => ({ ...prev, featureId }));
              setLedgerPage(1);
              setActiveTab('events');
            }}
          />
        )}

        {activeTab === 'heatmap' && (
          <FuimHeatmapTab
            data={heatmapData}
            loading={heatmapLoading}
            selectedFeatureId={filterState.featureId || undefined}
            selectedCategory={filterState.category || undefined}
            onRefresh={() => void loadHeatmapMatrix()}
            onSelectFeature={(featureId) =>
              setFilterState((prev) => ({ ...prev, featureId }))
            }
            onClearFeatureNarrowing={() =>
              setFilterState((prev) => ({ ...prev, category: '', featureId: '' }))
            }
            onInspectCellInLedger={(featureId, ptDate) => {
              setFilterState((prev) => ({
                ...prev,
                featureId,
                dateRange: 'custom',
                startDate: ptDate,
                endDate: ptDate
              }));
              setLedgerPage(1);
              setActiveTab('events');
            }}
          />
        )}

        {activeTab === 'tiers' && (
          <FuimAccountTierTab
            data={tierData}
            loading={tierLoading}
            onRefresh={() => void loadAccountTiers()}
            onExportTiers={(fmt) => void handleExportDataset('account_tiers', fmt)}
            onFilterByRole={(role) => {
              setFilterState((prev) => ({ ...prev, role }));
              setActiveTab('users');
            }}
          />
        )}

        {activeTab === 'organizations' && (
          <FuimOrganizationAnalyticsTab
            data={orgData}
            loading={orgLoading}
            selectedOrganizationId={filterState.organizationId}
            selectedUnitId={filterState.organizationalUnitId}
            onSelectOrgForTree={(orgId) =>
              setFilterState((prev) => ({
                ...prev,
                organizationId: orgId,
                organizationalUnitId: ''
              }))
            }
            onFilterToUnit={(orgId, unitId) =>
              setFilterState((prev) => ({
                ...prev,
                organizationId: orgId,
                organizationalUnitId: prev.organizationalUnitId === unitId ? '' : unitId
              }))
            }
            onExportOrganizations={(fmt) => void handleExportDataset('organizations', fmt)}
            onRefresh={() => void loadOrganizations()}
          />
        )}

        {activeTab === 'users' && (
          <FuimUserAnalyticsTab
            data={userData}
            loading={userLoading}
            onInspectUser={handleInspectUser}
            onExportUsers={(fmt) => void handleExportDataset('users', fmt)}
            onRefresh={() => void loadUsers()}
          />
        )}

        {activeTab === 'events' && (
          <FuimEventLedgerTab
            data={ledgerData}
            loading={ledgerLoading}
            exporting={exporting}
            eventType={ledgerEventType}
            executionStatus={ledgerStatus}
            page={ledgerPage}
            pageSize={ledgerPageSize}
            onChangeQuery={(next) => {
              if (next.eventType !== undefined) setLedgerEventType(next.eventType);
              if (next.executionStatus !== undefined) setLedgerStatus(next.executionStatus);
              if (next.page !== undefined) setLedgerPage(next.page);
              if (next.pageSize !== undefined) setLedgerPageSize(next.pageSize);
            }}
            onExportDataset={(dataset, fmt) => void handleExportDataset(dataset, fmt)}
            onInspectUser={handleInspectUser}
            onRefresh={() => void loadEventLedger()}
          />
        )}
      </div>

      {/* User Feature Usage Drill-Down Drawer */}
      <FuimUserDetailDrawer
        userId={inspectUserId}
        detail={userDetail}
        loading={userDetailLoading}
        error={userDetailError}
        onClose={() => {
          setInspectUserId(null);
          setUserDetail(null);
          setUserDetailError(null);
        }}
        onRetry={() => {
          if (inspectUserId) void loadUserDetail(inspectUserId);
        }}
        onInspectInLedger={(userId) => {
          setLedgerUserId(userId);
          setLedgerPage(1);
          setActiveTab('events');
        }}
      />

      {/* Super Admin Password-Reauthenticated PT Date-Range Telemetry Purge Modal */}
      <FuimPurgeModal
        open={purgeModalOpen}
        userEmail={String(user?.email || profile?.email || '')}
        defaultStartDate={filterState.dateRange === 'custom' ? filterState.startDate : undefined}
        defaultEndDate={filterState.dateRange === 'custom' ? filterState.endDate : undefined}
        onClose={() => setPurgeModalOpen(false)}
        onPurged={(result) => {
          setBannerSuccess(
            `Purged ${result.total_rows.toLocaleString()} historical FUIM record(s) from ${result.start_date_pt} to ${result.end_date_pt} (PT).`
          );
          handleRefreshActive();
        }}
      />
    </>
  );
};
