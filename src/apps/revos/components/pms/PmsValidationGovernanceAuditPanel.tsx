import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  History,
  Settings,
  RefreshCw,
  AlertTriangle,
  XCircle,
  CheckCircle2,
  Info,
  Save
} from 'lucide-react';
import {
  getPricingAuditLogsBackend,
  SUPPORTED_PMS_CURRENCIES,
  type PmsAuditEvent,
  type PmsGovernanceSettings,
  type PmsPricingVersion,
  type ValidationFinding,
  type ValidationReportResult
} from '../../services/pmsAdminService';
import { formatPmsTimestamp, PmsValidationStatusBadge } from './PmsTypesAndBadges';

interface PmsValidationGovernanceAuditPanelProps {
  version: PmsPricingVersion;
  governanceSettings: PmsGovernanceSettings;
  validationReport: ValidationReportResult | null;
  canValidate: boolean;
  canEditGovernance: boolean;
  canViewAudit: boolean;
  canInvalidateCache: boolean;
  busyAction: boolean;
  onRunValidation: () => Promise<void>;
  onSaveGovernance: (patch: Partial<PmsGovernanceSettings>) => Promise<void>;
  onInvalidateCache: () => Promise<void>;
}

export const PmsValidationGovernanceAuditPanel: React.FC<PmsValidationGovernanceAuditPanelProps> = ({
  version,
  governanceSettings,
  validationReport,
  canValidate,
  canEditGovernance,
  canViewAudit,
  canInvalidateCache,
  busyAction,
  onRunValidation,
  onSaveGovernance,
  onInvalidateCache
}) => {
  const [auditEvents, setAuditEvents] = useState<PmsAuditEvent[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditPage, setAuditPage] = useState(1);
  const [auditVersionFilter, setAuditVersionFilter] = useState<string>('SELECTED');
  const [auditLoading, setAuditLoading] = useState(false);

  const [govMakerChecker, setGovMakerChecker] = useState(governanceSettings.require_maker_checker);
  const [govCurrency, setGovCurrency] = useState(governanceSettings.default_currency_code);
  const [govLiveSync, setGovLiveSync] = useState(governanceSettings.allow_live_efme_matrix_sync);
  const [govHideRateLimits, setGovHideRateLimits] = useState(governanceSettings.hide_internal_rate_limits);
  const [govCacheTtl, setGovCacheTtl] = useState(String(governanceSettings.public_cache_ttl_seconds));

  useEffect(() => {
    setGovMakerChecker(governanceSettings.require_maker_checker);
    setGovCurrency(governanceSettings.default_currency_code);
    setGovLiveSync(governanceSettings.allow_live_efme_matrix_sync);
    setGovHideRateLimits(governanceSettings.hide_internal_rate_limits);
    setGovCacheTtl(String(governanceSettings.public_cache_ttl_seconds));
  }, [governanceSettings]);

  const loadAuditLogs = async (page = 1, scope = auditVersionFilter) => {
    if (!canViewAudit) return;
    setAuditLoading(true);
    try {
      const res = await getPricingAuditLogsBackend({
        pricing_version_id: scope === 'SELECTED' ? version.id : undefined,
        page,
        page_size: 20
      });
      setAuditEvents(res.events || []);
      setAuditTotal(res.total_count || 0);
      setAuditPage(res.page || 1);
    } catch {
      // ignore load failure silently inside subpanel
    } finally {
      setAuditLoading(false);
    }
  };

  useEffect(() => {
    void loadAuditLogs(1, auditVersionFilter);
  }, [version.id, auditVersionFilter, canViewAudit]);

  const storedResults: ValidationFinding[] = Array.isArray(validationReport?.results)
    ? validationReport.results
    : Array.isArray(version.validation_summary?.results)
      ? version.validation_summary.results
      : [];

  return (
    <div className="space-y-6">
      {/* 1. Pre-Publish Validation Report */}
      <div className="rounded-xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <ShieldCheck size={16} className="text-accent" />
              <h3 className="text-sm font-bold text-text-primary">Pre-Approval & Publication Validation Report</h3>
              <PmsValidationStatusBadge status={version.validation_status} />
            </div>
            <p className="text-xs text-text-secondary">
              Last validated: {formatPmsTimestamp(version.last_validated_at)} · Errors: {version.validation_error_count} · Warnings: {version.validation_warning_count}
            </p>
          </div>
          {canValidate && (version.status === 'DRAFT' || version.status === 'VALIDATED') && (
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void onRunValidation()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <RefreshCw size={13} />
              <span>Run Full Validation</span>
            </button>
          )}
        </div>

        <div className="p-5">
          {storedResults.length === 0 ? (
            <div className="rounded-lg border border-border bg-bg-primary p-4 flex items-center gap-2.5 text-xs text-text-secondary">
              {version.validation_status === 'PASSED' ? (
                <>
                  <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                  <span>All commercial, EFME reconciliation, Free validity (ENT-010), and CTA safety checks passed cleanly.</span>
                </>
              ) : (
                <>
                  <Info size={15} className="text-sky-500 shrink-0" />
                  <span>No validation findings stored yet. Run Full Validation before approving this draft.</span>
                </>
              )}
            </div>
          ) : (
            <div className="border border-border rounded-lg overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-bg-primary border-b border-border text-text-secondary">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Severity</th>
                    <th className="py-2 px-3 font-semibold">Category</th>
                    <th className="py-2 px-3 font-semibold">Entity</th>
                    <th className="py-2 px-3 font-semibold">Rule Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {storedResults.map((f, idx) => (
                    <tr key={`${f.code}-${idx}`}>
                      <td className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        {f.severity === 'ERROR' ? (
                          <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                            <XCircle size={12} /> ERROR
                          </span>
                        ) : f.severity === 'WARNING' ? (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <AlertTriangle size={12} /> WARNING
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                            <Info size={12} /> INFO
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-text-secondary">{f.category}</td>
                      <td className="py-2.5 px-3 font-mono text-text-primary">{f.entity}</td>
                      <td className="py-2.5 px-3 text-text-secondary">{f.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 2. PMS Governance & Public API Controls */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Settings size={16} className="text-accent" />
            <div>
              <h3 className="text-sm font-bold text-text-primary">PMS Governance Policy & Cache Control</h3>
              <p className="text-xs text-text-secondary">
                Controls maker-checker enforcement, default draft currency, Hybrid EFME matrix sync, and Edge caching.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canInvalidateCache && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void onInvalidateCache()}
                className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent"
              >
                Invalidate Public Cache
              </button>
            )}
            {canEditGovernance && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() =>
                  void onSaveGovernance({
                    require_maker_checker: govMakerChecker,
                    default_currency_code: govCurrency,
                    allow_live_efme_matrix_sync: govLiveSync,
                    hide_internal_rate_limits: govHideRateLimits,
                    public_cache_ttl_seconds: Math.max(0, Math.min(3600, Number(govCacheTtl || 60)))
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <Save size={13} />
                <span>Save Policy</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <label className="rounded-lg border border-border bg-bg-primary p-3 flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEditGovernance}
              checked={govMakerChecker}
              onChange={(e) => setGovMakerChecker(e.target.checked)}
              className="mt-0.5 rounded border-border accent-accent"
            />
            <div>
              <span className="font-semibold text-text-primary block">Require Maker-Checker Approval</span>
              <span className="text-text-secondary">
                When disabled, a single super_admin can self-approve in V1.
              </span>
            </div>
          </label>

          <label className="rounded-lg border border-border bg-bg-primary p-3 flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEditGovernance}
              checked={govLiveSync}
              onChange={(e) => setGovLiveSync(e.target.checked)}
              className="mt-0.5 rounded border-border accent-accent"
            />
            <div>
              <span className="font-semibold text-text-primary block">Hybrid Live EFME Matrix Sync</span>
              <span className="text-text-secondary">
                Merge live Feature & Entitlement tables into get-public-pricing responses.
              </span>
            </div>
          </label>

          <label className="rounded-lg border border-border bg-bg-primary p-3 flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEditGovernance}
              checked={govHideRateLimits}
              onChange={(e) => setGovHideRateLimits(e.target.checked)}
              className="mt-0.5 rounded border-border accent-accent"
            />
            <div>
              <span className="font-semibold text-text-primary block">Hide Internal Rate Limits</span>
              <span className="text-text-secondary">
                Exclude ENT-008 Gemini RPM & ENT-009 RPD from public output.
              </span>
            </div>
          </label>

          <div>
            <label className="block text-[11px] font-medium text-text-secondary mb-1">
              Default Currency Code
            </label>
            <select
              disabled={!canEditGovernance}
              value={govCurrency}
              onChange={(e) => setGovCurrency(e.target.value)}
              className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-xs text-text-primary"
            >
              {SUPPORTED_PMS_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-text-secondary mb-1">
              Public API Cache TTL (Seconds, 0–3600)
            </label>
            <input
              type="number"
              min="0"
              max="3600"
              disabled={!canEditGovernance}
              value={govCacheTtl}
              onChange={(e) => setGovCacheTtl(e.target.value)}
              className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-xs text-text-primary tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* 3. Immutable Audit Trail Viewer */}
      {canViewAudit && (
        <div className="rounded-xl border border-border bg-bg-surface overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <History size={16} className="text-accent" />
              <div>
                <h3 className="text-sm font-bold text-text-primary">Immutable Governance Audit Trail</h3>
                <p className="text-xs text-text-secondary tabular-nums">
                  {auditTotal} total recorded event(s). Audit events are append-only on the database.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={auditVersionFilter}
                onChange={(e) => setAuditVersionFilter(e.target.value)}
                className="rounded-lg border border-border bg-bg-primary px-2.5 py-1.5 text-xs text-text-primary"
              >
                <option value="SELECTED">Selected Version ({version.version_code})</option>
                <option value="ALL">All Versions</option>
              </select>
              <button
                type="button"
                disabled={auditLoading}
                onClick={() => void loadAuditLogs(auditPage, auditVersionFilter)}
                className="px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary"
              >
                Refresh
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-bg-primary border-b border-border text-text-secondary">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                  <th className="py-2.5 px-4 font-semibold">Action</th>
                  <th className="py-2.5 px-4 font-semibold">Entity</th>
                  <th className="py-2.5 px-4 font-semibold">Result</th>
                  <th className="py-2.5 px-4 font-semibold">Actor Role / Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {auditEvents.map((ev) => (
                  <tr key={ev.id} className="hover:bg-bg-primary/40">
                    <td className="py-2.5 px-4 tabular-nums text-text-secondary whitespace-nowrap">
                      {formatPmsTimestamp(ev.created_at)}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-text-primary">{ev.action_type}</td>
                    <td className="py-2.5 px-4 font-mono text-text-secondary">{ev.entity_type}</td>
                    <td className="py-2.5 px-4 font-semibold">
                      <span
                        className={
                          ev.result === 'SUCCESS'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        {ev.result}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-text-secondary">
                      <span className="font-mono text-text-primary">{ev.actor_role}</span>
                      {ev.reason ? ` — ${ev.reason}` : ''}
                    </td>
                  </tr>
                ))}
                {auditEvents.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-text-secondary">
                      {auditLoading ? 'Loading audit history...' : 'No audit events recorded for this filter.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {auditTotal > 20 && (
            <div className="px-5 py-3 border-t border-border flex items-center justify-between text-xs text-text-secondary">
              <span className="tabular-nums">
                Page {auditPage} of {Math.ceil(auditTotal / 20)}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={auditPage <= 1 || auditLoading}
                  onClick={() => void loadAuditLogs(auditPage - 1, auditVersionFilter)}
                  className="px-2.5 py-1 rounded border border-border disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={auditPage * 20 >= auditTotal || auditLoading}
                  onClick={() => void loadAuditLogs(auditPage + 1, auditVersionFilter)}
                  className="px-2.5 py-1 rounded border border-border disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
