import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Camera, Database, FileText, FolderOpen, Layers, Pencil, RefreshCw, X } from 'lucide-react';
import type { StorageMetricsData } from '../services/entitlementMonitoringService';
import { formatBytes, formatPtDateTime, getRiskMeta } from './MonitoringFormatters';

type QuotaUnit = 'MB' | 'GB' | 'TB';

const UNIT_MULTIPLIER: Record<QuotaUnit, number> = {
  MB: 1024 * 1024,
  GB: 1024 * 1024 * 1024,
  TB: 1024 * 1024 * 1024 * 1024
};

const bytesToDisplayInput = (bytes: number): { value: string; unit: QuotaUnit } => {
  if (bytes >= UNIT_MULTIPLIER.TB && bytes % UNIT_MULTIPLIER.TB === 0) {
    return { value: String(bytes / UNIT_MULTIPLIER.TB), unit: 'TB' };
  }
  if (bytes >= UNIT_MULTIPLIER.GB && bytes % (UNIT_MULTIPLIER.GB / 100) === 0) {
    return { value: String(Number((bytes / UNIT_MULTIPLIER.GB).toFixed(2))), unit: 'GB' };
  }
  return { value: String(Number((bytes / UNIT_MULTIPLIER.MB).toFixed(2))), unit: 'MB' };
};

interface MonitoringStorageTabProps {
  data: StorageMetricsData | null;
  loading: boolean;
  capturing: boolean;
  savingQuotas: boolean;
  onCaptureSnapshot: () => void;
  onSaveQuotas: (next: { db_quota_bytes?: number; storage_quota_bytes?: number }) => Promise<void>;
  onRefresh: () => void;
  onInspectOrg: (organizationId: string) => void;
}

export const MonitoringStorageTab: React.FC<MonitoringStorageTabProps> = ({
  data,
  loading,
  capturing,
  savingQuotas,
  onCaptureSnapshot,
  onSaveQuotas,
  onRefresh,
  onInspectOrg
}) => {
  const [editingQuotaTarget, setEditingQuotaTarget] = useState<'db' | 'storage' | null>(null);
  const [dbQuotaValue, setDbQuotaValue] = useState('512');
  const [dbQuotaUnit, setDbQuotaUnit] = useState<QuotaUnit>('MB');
  const [storageQuotaValue, setStorageQuotaValue] = useState('1');
  const [storageQuotaUnit, setStorageQuotaUnit] = useState<QuotaUnit>('GB');
  const [quotaFormError, setQuotaFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!editingQuotaTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingQuotas) {
        setEditingQuotaTarget(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [editingQuotaTarget, savingQuotas]);

  const openQuotaModal = (target: 'db' | 'storage') => {
    const snapCurrent = data?.latest_snapshot;
    const currentDbBytes = snapCurrent?.configured_db_quota_bytes || 536_870_912;
    const currentStorageBytes = snapCurrent?.configured_storage_quota_bytes || 1_073_741_824;
    const dbParsed = bytesToDisplayInput(currentDbBytes);
    const stParsed = bytesToDisplayInput(currentStorageBytes);
    setDbQuotaValue(dbParsed.value);
    setDbQuotaUnit(dbParsed.unit);
    setStorageQuotaValue(stParsed.value);
    setStorageQuotaUnit(stParsed.unit);
    setQuotaFormError(null);
    setEditingQuotaTarget(target);
  };

  const handleSubmitQuotas = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuotaFormError(null);
    const dbNum = Number(dbQuotaValue);
    const stNum = Number(storageQuotaValue);
    if (!Number.isFinite(dbNum) || dbNum <= 0) {
      setQuotaFormError('Enter a positive number for the Total Database Size quota.');
      return;
    }
    if (!Number.isFinite(stNum) || stNum <= 0) {
      setQuotaFormError('Enter a positive number for the Storage Bucket Objects quota.');
      return;
    }
    const dbBytes = Math.round(dbNum * UNIT_MULTIPLIER[dbQuotaUnit]);
    const storageBytes = Math.round(stNum * UNIT_MULTIPLIER[storageQuotaUnit]);
    const minBytes = 1024 * 1024;
    const maxBytes = 10 * UNIT_MULTIPLIER.TB;
    if (dbBytes < minBytes || dbBytes > maxBytes) {
      setQuotaFormError('Database quota must be between 1 MB and 10 TB.');
      return;
    }
    if (storageBytes < minBytes || storageBytes > maxBytes) {
      setQuotaFormError('Storage bucket quota must be between 1 MB and 10 TB.');
      return;
    }
    try {
      await onSaveQuotas({
        db_quota_bytes: dbBytes,
        storage_quota_bytes: storageBytes
      });
      setEditingQuotaTarget(null);
    } catch (err: any) {
      setQuotaFormError(err?.message || 'Failed to save quota benchmarks.');
    }
  };
  if (loading && !data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-10 text-center space-y-2">
        <RefreshCw size={22} className="animate-spin text-accent mx-auto" />
        <p className="text-sm font-semibold text-text-primary">Loading Database & Storage Telemetry...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-text-primary">Storage Telemetry Unavailable</p>
        <button
          type="button"
          onClick={onRefresh}
          className="px-4 py-2 rounded-lg bg-accent text-slate-950 text-xs font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const snap = data.latest_snapshot;
  const dbRisk = snap ? getRiskMeta(snap.db_utilization.band) : getRiskMeta('healthy');
  const stRisk = snap ? getRiskMeta(snap.storage_utilization.band) : getRiskMeta('healthy');

  const chartData = data.history.map((h) => ({
    ...h,
    db_mb: Number((h.total_database_bytes / (1024 * 1024)).toFixed(2)),
    buckets_mb: Number((h.total_storage_bucket_bytes / (1024 * 1024)).toFixed(2))
  }));

  return (
    <div className="space-y-5">
      {/* Control Banner */}
      <div className="rounded-xl border border-border bg-bg-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-bold text-text-primary">Supabase PostgreSQL & Storage Bucket Footprint</div>
          <div className="text-xs text-text-secondary">
            {snap
              ? `Latest snapshot (${snap.capture_source}) captured ${formatPtDateTime(snap.captured_at)} · Snapshot date ${snap.snapshot_date}`
              : 'No storage snapshot recorded yet.'}
          </div>
        </div>
        <button
          type="button"
          disabled={capturing}
          onClick={onCaptureSnapshot}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          {capturing ? <RefreshCw size={14} className="animate-spin" /> : <Camera size={14} />}
          <span>{capturing ? 'Capturing Snapshot...' : 'Capture Live Snapshot'}</span>
        </button>
      </div>

      {/* KPI Cards — Enhanced aligned single-row score cards */}
      {snap && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total Database Size */}
          <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors">
            <div>
              <div className="min-h-[34px] flex items-start justify-between gap-2.5">
                <span className="text-xs font-semibold text-text-secondary leading-4">
                  Total Database Size
                </span>
                <span className="w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 text-sky-400">
                  <Database size={14} />
                </span>
              </div>
              <div className="mt-3 text-2xl font-bold font-mono tabular-nums tracking-tight leading-none text-text-primary">
                {formatBytes(snap.total_database_bytes)}
              </div>
            </div>
            <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                <span className="inline-flex items-center gap-1 text-text-secondary min-w-0">
                  <span className="truncate">Quota {formatBytes(snap.configured_db_quota_bytes)}</span>
                  <button
                    type="button"
                    onClick={() => openQuotaModal('db')}
                    aria-label="Edit Total Database Size quota"
                    title="Set database quota benchmark"
                    className="p-0.5 rounded text-text-secondary hover:text-accent hover:bg-bg-primary transition-colors cursor-pointer shrink-0"
                  >
                    <Pencil size={11} />
                  </button>
                </span>
                <span className={`shrink-0 font-semibold ${dbRisk.textClass}`}>
                  {snap.db_utilization.pct.toFixed(1)}% · {dbRisk.label}
                </span>
              </div>
              <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
                <div
                  className={`h-full transition-all ${dbRisk.barClass}`}
                  style={{ width: `${Math.min(100, Math.max(snap.total_database_bytes > 0 ? 3 : 0, snap.db_utilization.pct))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Card 2: Public Schema Relations */}
          <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors">
            <div>
              <div className="min-h-[34px] flex items-start justify-between gap-2.5">
                <span className="text-xs font-semibold text-text-secondary leading-4">
                  Public Schema Relations
                </span>
                <span className="w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 text-indigo-400">
                  <Layers size={14} />
                </span>
              </div>
              <div className="mt-3 text-2xl font-bold font-mono tabular-nums tracking-tight leading-none text-text-primary">
                {formatBytes(snap.public_schema_bytes)}
              </div>
            </div>
            <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                <span className="text-text-secondary truncate">{data.top_tables.length} tracked public tables</span>
                <span className="shrink-0 text-text-primary">
                  {snap.total_database_bytes > 0
                    ? `${((snap.public_schema_bytes / snap.total_database_bytes) * 100).toFixed(1)}% of DB`
                    : '0.0% of DB'}
                </span>
              </div>
              <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
                <div
                  className="h-full bg-indigo-400 transition-all"
                  style={{
                    width: `${
                      snap.total_database_bytes > 0
                        ? Math.min(100, Math.max(snap.public_schema_bytes > 0 ? 3 : 0, (snap.public_schema_bytes / snap.total_database_bytes) * 100))
                        : 0
                    }%`
                  }}
                />
              </div>
            </div>
          </div>

          {/* Card 3: Storage Bucket Objects */}
          <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors">
            <div>
              <div className="min-h-[34px] flex items-start justify-between gap-2.5">
                <span className="text-xs font-semibold text-text-secondary leading-4">
                  Storage Bucket Objects
                </span>
                <span className="w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 text-accent">
                  <FolderOpen size={14} />
                </span>
              </div>
              <div className="mt-3 text-2xl font-bold font-mono tabular-nums tracking-tight leading-none text-text-primary">
                {formatBytes(snap.total_storage_bucket_bytes)}
              </div>
            </div>
            <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                <span className="inline-flex items-center gap-1 text-text-secondary min-w-0">
                  <span className="truncate">Quota {formatBytes(snap.configured_storage_quota_bytes)}</span>
                  <button
                    type="button"
                    onClick={() => openQuotaModal('storage')}
                    aria-label="Edit Storage Bucket Objects quota"
                    title="Set storage bucket quota benchmark"
                    className="p-0.5 rounded text-text-secondary hover:text-accent hover:bg-bg-primary transition-colors cursor-pointer shrink-0"
                  >
                    <Pencil size={11} />
                  </button>
                </span>
                <span className={`shrink-0 font-semibold ${stRisk.textClass}`}>
                  {snap.storage_utilization.pct.toFixed(1)}% · {stRisk.label}
                </span>
              </div>
              <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
                <div
                  className={`h-full transition-all ${stRisk.barClass}`}
                  style={{ width: `${Math.min(100, Math.max(snap.total_storage_bucket_bytes > 0 ? 3 : 0, snap.storage_utilization.pct))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Card 4: Total Stored Objects */}
          <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors">
            <div>
              <div className="min-h-[34px] flex items-start justify-between gap-2.5">
                <span className="text-xs font-semibold text-text-secondary leading-4">
                  Total Stored Objects
                </span>
                <span className="w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 text-emerald-400">
                  <FileText size={14} />
                </span>
              </div>
              <div className="mt-3 text-2xl font-bold font-mono tabular-nums tracking-tight leading-none text-text-primary">
                {snap.total_storage_objects.toLocaleString()}
              </div>
            </div>
            <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                <span className="text-text-secondary truncate">
                  {data.buckets.length} active storage bucket(s)
                </span>
                <span className="shrink-0 text-text-primary">{snap.total_storage_objects.toLocaleString()} files</span>
              </div>
              <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
                <div
                  className="h-full bg-emerald-500/80 transition-all"
                  style={{ width: `${snap.total_storage_objects > 0 ? 100 : 0}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Historical Footprint Trend + Storage Buckets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-text-primary">Database & Bucket Growth Trend (MB)</h3>
            <p className="text-xs text-text-secondary">Daily telemetry snapshots from storage_usage_snapshots</p>
          </div>
          <div className="w-full overflow-x-auto custom-scrollbar-horizontal-neutral pb-1.5">
            <div
              className="h-64 w-full"
              style={chartData.length > 12 ? { minWidth: `${Math.min(chartData.length * 64, 12000)}px` } : undefined}
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                  <XAxis dataKey="snapshot_date" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} unit=" MB" />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#121416', borderColor: '#2D3748', borderRadius: '8px', fontSize: '12px', color: '#F4F4F9' }}
                  />
                  <Area type="monotone" dataKey="db_mb" name="Database (MB)" stroke="#00A3E0" fill="rgba(0,163,224,0.22)" strokeWidth={2} />
                  <Area type="monotone" dataKey="buckets_mb" name="Buckets (MB)" stroke="#ED8936" fill="rgba(237,137,54,0.22)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-text-primary">Storage Bucket Breakdown</h3>
            <span className="text-xs font-mono tabular-nums text-text-secondary">
              {data.buckets.length} {data.buckets.length === 1 ? 'bucket' : 'buckets'}
            </span>
          </div>
          <div className="max-h-[260px] overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral divide-y divide-border/60 pr-1.5">
            {data.buckets.length === 0 ? (
              <div className="py-8 text-center text-xs text-text-secondary">No storage bucket objects detected.</div>
            ) : (
              data.buckets.map((b) => (
                <div
                  key={b.bucket_id}
                  className="h-[51px] shrink-0 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-text-primary truncate">{b.bucket_id}</div>
                    <div className="text-[11px] text-text-secondary font-mono tabular-nums">
                      {b.object_count.toLocaleString()} objects
                    </div>
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-text-primary shrink-0">
                    {formatBytes(b.total_bytes)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Organization Storage Allocation & Top PostgreSQL Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-text-primary">Footprint Attribution by Organization</h3>
            <span className="text-xs font-mono tabular-nums text-text-secondary">
              {data.organization_footprints.length} {data.organization_footprints.length === 1 ? 'workspace' : 'workspaces'}
            </span>
          </div>
          <div className="max-h-[404px] overflow-y-auto overflow-x-auto custom-scrollbar-horizontal pr-1.5 pb-1">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-text-secondary text-left">
                  <th className="h-9 py-0 pr-3 font-semibold whitespace-nowrap">Organization</th>
                  <th className="h-9 py-0 px-3 font-semibold text-right whitespace-nowrap">Rows</th>
                  <th className="h-9 py-0 px-3 font-semibold text-right whitespace-nowrap">Est. DB</th>
                  <th className="h-9 py-0 px-3 font-semibold text-right whitespace-nowrap">Files</th>
                  <th className="h-9 py-0 pl-3 font-semibold text-right whitespace-nowrap">Total Footprint</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {data.organization_footprints.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-text-secondary">No organization snapshots recorded yet.</td>
                  </tr>
                ) : (
                  data.organization_footprints.map((org) => (
                    <tr
                      key={org.organization_id}
                      onClick={() => onInspectOrg(org.organization_id)}
                      className="hover:bg-bg-primary/60 cursor-pointer"
                    >
                      <td className="h-[52px] py-0 pr-3 align-middle whitespace-nowrap">
                        <div className="font-medium text-text-primary truncate max-w-[170px]">{org.org_name}</div>
                        <div className="text-[11px] text-text-secondary">{org.org_type}</div>
                      </td>
                      <td className="h-[52px] py-0 px-3 align-middle text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                        {org.total_records_count.toLocaleString()}
                      </td>
                      <td className="h-[52px] py-0 px-3 align-middle text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                        {formatBytes(org.estimated_db_bytes)}
                      </td>
                      <td className="h-[52px] py-0 px-3 align-middle text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                        {formatBytes(org.storage_object_bytes)}
                      </td>
                      <td className="h-[52px] py-0 pl-3 align-middle text-right font-mono tabular-nums text-text-primary font-semibold whitespace-nowrap">
                        {formatBytes(org.total_footprint_bytes)} ({org.share_of_platform_pct.toFixed(1)}%)
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <h3 className="text-sm font-bold text-text-primary">Top PostgreSQL Tables by Footprint</h3>
          <div className="overflow-x-auto max-h-96 overflow-y-auto custom-scrollbar-horizontal-neutral pr-1.5 pb-1">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-text-secondary text-left">
                  <th className="py-2 pr-3 font-semibold whitespace-nowrap">Table Name</th>
                  <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Rows (~)</th>
                  <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Heap + TOAST</th>
                  <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Indexes</th>
                  <th className="py-2 pl-3 font-semibold text-right whitespace-nowrap">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {data.top_tables.slice(0, 20).map((t) => (
                  <tr key={t.table_name}>
                    <td className="py-2 pr-3 font-mono text-text-primary whitespace-nowrap">{t.table_name}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                      {Number(t.row_estimate || 0).toLocaleString()}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                      {formatBytes(Number(t.table_bytes || 0) + Number(t.toast_bytes || 0))}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                      {formatBytes(t.index_bytes)}
                    </td>
                    <td className="py-2 pl-3 text-right font-mono tabular-nums font-semibold text-text-primary whitespace-nowrap">
                      {formatBytes(t.total_bytes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {editingQuotaTarget &&
        snap &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            onClick={() => {
              if (!savingQuotas) setEditingQuotaTarget(null);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Configure Database & Storage Quotas"
              className="w-full max-w-md rounded-xl border border-border bg-bg-surface shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border">
                <div>
                  <h3 className="text-sm font-bold text-text-primary">Configure Storage Quota Benchmarks</h3>
                  <p className="text-xs text-text-secondary">
                    Stored in the database and used for KPI utilization percentages
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingQuotas}
                  onClick={() => setEditingQuotaTarget(null)}
                  aria-label="Close quota editor"
                  className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary disabled:opacity-40 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={(e) => void handleSubmitQuotas(e)} className="p-5 space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="db-quota-input" className="text-xs font-semibold text-text-primary">
                      Total Database Size Quota
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-text-secondary">
                      Used: {formatBytes(snap.total_database_bytes)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="db-quota-input"
                      type="number"
                      step="any"
                      min="0.01"
                      autoFocus={editingQuotaTarget === 'db'}
                      value={dbQuotaValue}
                      onChange={(e) => setDbQuotaValue(e.target.value)}
                      className="flex-1 rounded-lg border border-border bg-bg-primary px-3 py-2 text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                    />
                    <select
                      aria-label="Database quota unit"
                      value={dbQuotaUnit}
                      onChange={(e) => setDbQuotaUnit(e.target.value as QuotaUnit)}
                      className="rounded-lg border border-border bg-bg-primary px-3 py-2 text-xs font-semibold text-text-primary focus:outline-none focus:border-accent"
                    >
                      <option value="MB">MB</option>
                      <option value="GB">GB</option>
                      <option value="TB">TB</option>
                    </select>
                  </div>
                  {Number(dbQuotaValue) > 0 && (
                    <div className="text-[11px] font-mono tabular-nums text-text-secondary">
                      Projected usage:{' '}
                      <span className="text-text-primary font-semibold">
                        {((snap.total_database_bytes / (Number(dbQuotaValue) * UNIT_MULTIPLIER[dbQuotaUnit])) * 100).toFixed(1)}%
                      </span>{' '}
                      of {formatBytes(Math.round(Number(dbQuotaValue) * UNIT_MULTIPLIER[dbQuotaUnit]))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="storage-quota-input" className="text-xs font-semibold text-text-primary">
                      Storage Bucket Objects Quota
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-text-secondary">
                      Used: {formatBytes(snap.total_storage_bucket_bytes)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="storage-quota-input"
                      type="number"
                      step="any"
                      min="0.01"
                      autoFocus={editingQuotaTarget === 'storage'}
                      value={storageQuotaValue}
                      onChange={(e) => setStorageQuotaValue(e.target.value)}
                      className="flex-1 rounded-lg border border-border bg-bg-primary px-3 py-2 text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                    />
                    <select
                      aria-label="Storage bucket quota unit"
                      value={storageQuotaUnit}
                      onChange={(e) => setStorageQuotaUnit(e.target.value as QuotaUnit)}
                      className="rounded-lg border border-border bg-bg-primary px-3 py-2 text-xs font-semibold text-text-primary focus:outline-none focus:border-accent"
                    >
                      <option value="MB">MB</option>
                      <option value="GB">GB</option>
                      <option value="TB">TB</option>
                    </select>
                  </div>
                  {Number(storageQuotaValue) > 0 && (
                    <div className="text-[11px] font-mono tabular-nums text-text-secondary">
                      Projected usage:{' '}
                      <span className="text-text-primary font-semibold">
                        {((snap.total_storage_bucket_bytes / (Number(storageQuotaValue) * UNIT_MULTIPLIER[storageQuotaUnit])) * 100).toFixed(1)}%
                      </span>{' '}
                      of {formatBytes(Math.round(Number(storageQuotaValue) * UNIT_MULTIPLIER[storageQuotaUnit]))}
                    </div>
                  )}
                </div>

                {quotaFormError && (
                  <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
                    {quotaFormError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
                  <button
                    type="button"
                    disabled={savingQuotas}
                    onClick={() => setEditingQuotaTarget(null)}
                    className="px-3.5 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-secondary hover:text-text-primary disabled:opacity-40 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingQuotas}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {savingQuotas && <RefreshCw size={12} className="animate-spin" />}
                    <span>{savingQuotas ? 'Saving...' : 'Save Quotas'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
