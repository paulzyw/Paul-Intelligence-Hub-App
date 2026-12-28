import React, { useState, useEffect, useMemo } from 'react';
import {
  Sliders,
  Search,
  RotateCcw,
  Save,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Users
} from 'lucide-react';
import {
  CANONICAL_ENTITLEMENT_CATALOG,
  CANONICAL_ROLE_ENTITLEMENT_MATRIX,
  EntitlementCategory,
  EntitlementMatrixCellValue,
  EntitlementMatrixRow,
  ValidPeriodMode,
  getEntitlementAccessMatrixBackend,
  updateEntitlementAccessMatrixBackend,
  restoreCanonicalEntitlementMatrixBackend
} from '../services/authAdminService';

interface RoleColumnDef {
  key: string;
  label: string;
  shortLabel: string;
  badgeClass: string;
}

const ROLES_ORDER: RoleColumnDef[] = [
  { key: 'free_user', label: 'Free User', shortLabel: 'Free', badgeClass: 'text-slate-400 bg-slate-500/10 border-slate-500/20' },
  { key: 'paid_user', label: 'Paid User', shortLabel: 'Paid', badgeClass: 'text-blue-400 bg-blue-500/10 border-blue-500/20' },
  { key: 'super_paid_user', label: 'Super Paid User', shortLabel: 'Super Paid', badgeClass: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' },
  { key: 'enterprise_user', label: 'Enterprise User', shortLabel: 'Enterprise', badgeClass: 'text-purple-400 bg-purple-500/10 border-purple-500/20' },
  { key: 'strategic_partner', label: 'Strategic Partner', shortLabel: 'Partner', badgeClass: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
  { key: 'revos_admin', label: 'RevOS Admin', shortLabel: 'RevOS Admin', badgeClass: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
  { key: 'super_admin', label: 'Super Admin', shortLabel: 'Super Admin', badgeClass: 'text-red-400 bg-red-500/10 border-red-500/20' }
];

const CATEGORIES: Array<{ key: 'ALL' | EntitlementCategory; label: string }> = [
  { key: 'ALL', label: 'All Entitlements (10)' },
  { key: 'AI Credits', label: 'AI Credits (1)' },
  { key: 'Engine Quantities', label: 'Engine Quantities (4)' },
  { key: 'Seats & Retention', label: 'Seats & Retention (2)' },
  { key: 'Rate Limits', label: 'Rate Limits (2)' },
  { key: 'Subscription Period', label: 'Valid Period (1)' }
];

const cloneMatrixMap = (
  source: Record<string, Record<string, EntitlementMatrixCellValue>>
): Record<string, Record<string, EntitlementMatrixCellValue>> => {
  return JSON.parse(JSON.stringify(source));
};

const cellsDiffer = (
  a: EntitlementMatrixCellValue | undefined,
  b: EntitlementMatrixCellValue | undefined,
  valueType: 'numeric' | 'integer' | 'period'
): boolean => {
  if (!a || !b) return true;
  if (valueType === 'period') {
    return (
      (a.period_mode || 'configurable') !== (b.period_mode || 'configurable') ||
      (a.period_mode === 'fixed_days' ? Number(a.period_days ?? 7) : null) !==
        (b.period_mode === 'fixed_days' ? Number(b.period_days ?? 7) : null)
    );
  }
  return Number(a.numeric_value ?? 0) !== Number(b.numeric_value ?? 0);
};

export const EntitlementAccessMatrixManager: React.FC<{
  onMatrixSaved?: (rows: EntitlementMatrixRow[]) => void;
}> = ({ onMatrixSaved }) => {
  const [matrixRows, setMatrixRows] = useState<EntitlementMatrixRow[]>([]);
  const [baselineMatrix, setBaselineMatrix] = useState<
    Record<string, Record<string, EntitlementMatrixCellValue>>
  >({});
  const [currentMatrix, setCurrentMatrix] = useState<
    Record<string, Record<string, EntitlementMatrixCellValue>>
  >({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | EntitlementCategory>('ALL');
  const [isConfirmRestoreOpen, setIsConfirmRestoreOpen] = useState(false);
  const [sourceType, setSourceType] = useState<'database' | 'canonical'>('canonical');

  const buildRowsFromCurrentMap = (
    rowsTemplate: EntitlementMatrixRow[],
    map: Record<string, Record<string, EntitlementMatrixCellValue>>
  ): EntitlementMatrixRow[] => {
    return rowsTemplate.map((row) => ({
      ...row,
      roles: { ...(map[row.id] || row.roles) }
    }));
  };

  const loadMatrixData = async () => {
    setIsLoading(true);
    setStatusMessage(null);
    try {
      const res = await getEntitlementAccessMatrixBackend();
      const rows: EntitlementMatrixRow[] = res?.entitlements?.length
        ? res.entitlements
        : CANONICAL_ENTITLEMENT_CATALOG.map((ent) => {
            const roles: Record<string, EntitlementMatrixCellValue> = {};
            for (const r of ROLES_ORDER) {
              roles[r.key] = CANONICAL_ROLE_ENTITLEMENT_MATRIX[r.key]?.[ent.id] || {
                numeric_value: 0,
                period_mode: null,
                period_days: null,
                period_label: null
              };
            }
            return { ...ent, roles };
          });

      const map: Record<string, Record<string, EntitlementMatrixCellValue>> = {};
      for (const row of rows) {
        map[row.id] = { ...row.roles };
      }

      setMatrixRows(rows);
      setBaselineMatrix(cloneMatrixMap(map));
      setCurrentMatrix(cloneMatrixMap(map));
      setSourceType(res?.source || 'canonical');
    } catch {
      const map: Record<string, Record<string, EntitlementMatrixCellValue>> = {};
      const fallbackRows: EntitlementMatrixRow[] = CANONICAL_ENTITLEMENT_CATALOG.map((ent) => {
        const roles: Record<string, EntitlementMatrixCellValue> = {};
        for (const r of ROLES_ORDER) {
          roles[r.key] = CANONICAL_ROLE_ENTITLEMENT_MATRIX[r.key]?.[ent.id] || {
            numeric_value: 0,
            period_mode: null,
            period_days: null,
            period_label: null
          };
        }
        map[ent.id] = roles;
        return { ...ent, roles };
      });
      setMatrixRows(fallbackRows);
      setBaselineMatrix(cloneMatrixMap(map));
      setCurrentMatrix(cloneMatrixMap(map));
      setSourceType('canonical');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadMatrixData();
  }, []);

  const catalogById = useMemo(() => {
    const map = new Map<string, EntitlementMatrixRow>();
    for (const r of matrixRows) map.set(r.id, r);
    return map;
  }, [matrixRows]);

  const pendingUpdates = useMemo(() => {
    const list: Array<{
      role: string;
      entitlement_id: string;
      numeric_value?: number | null;
      period_mode?: ValidPeriodMode | null;
      period_days?: number | null;
      period_label?: string | null;
    }> = [];

    for (const [entId, roleMap] of Object.entries(currentMatrix)) {
      const def = catalogById.get(entId);
      if (!def) continue;
      const baseMap = baselineMatrix[entId] || {};
      for (const [roleKey, cellVal] of Object.entries(roleMap)) {
        if (cellsDiffer(cellVal, baseMap[roleKey], def.value_type)) {
          if (def.value_type === 'period') {
            const mode = cellVal.period_mode || 'configurable';
            const days = mode === 'fixed_days' ? Math.max(1, Math.round(Number(cellVal.period_days ?? 7) || 7)) : null;
            const label =
              mode === 'fixed_days'
                ? days === 7
                  ? 'One Week'
                  : `${days} Days`
                : mode === 'purchased_period'
                  ? 'Purchased Period'
                  : 'Configurable';
            list.push({
              role: roleKey,
              entitlement_id: entId,
              numeric_value: null,
              period_mode: mode,
              period_days: days,
              period_label: label
            });
          } else {
            const num = Math.max(0, Number(cellVal.numeric_value ?? 0) || 0);
            list.push({
              role: roleKey,
              entitlement_id: entId,
              numeric_value:
                entId === 'ENT-006' || entId === 'ENT-007'
                  ? Math.max(1, Math.round(num))
                  : def.value_type === 'integer'
                    ? Math.round(num)
                    : Number(num.toFixed(4))
            });
          }
        }
      }
    }
    return list;
  }, [currentMatrix, baselineMatrix, catalogById]);

  const updateNumericCell = (entId: string, roleKey: string, rawValue: string) => {
    const parsed = rawValue === '' ? 0 : Math.max(0, Number(rawValue));
    if (!Number.isFinite(parsed)) return;
    setCurrentMatrix((prev) => ({
      ...prev,
      [entId]: {
        ...(prev[entId] || {}),
        [roleKey]: {
          numeric_value: parsed,
          period_mode: null,
          period_days: null,
          period_label: null
        }
      }
    }));
  };

  const updatePeriodCell = (
    entId: string,
    roleKey: string,
    mode: ValidPeriodMode,
    daysInput?: number
  ) => {
    const existing = currentMatrix[entId]?.[roleKey];
    const resolvedDays =
      mode === 'fixed_days'
        ? Math.max(1, Math.round(Number(daysInput ?? existing?.period_days ?? 7) || 7))
        : null;
    const label =
      mode === 'fixed_days'
        ? resolvedDays === 7
          ? 'One Week'
          : `${resolvedDays} Days`
        : mode === 'purchased_period'
          ? 'Purchased Period'
          : 'Configurable';
    setCurrentMatrix((prev) => ({
      ...prev,
      [entId]: {
        ...(prev[entId] || {}),
        [roleKey]: {
          numeric_value: null,
          period_mode: mode,
          period_days: resolvedDays,
          period_label: label
        }
      }
    }));
  };

  const handleSaveChanges = async () => {
    if (pendingUpdates.length === 0) return;
    setIsSaving(true);
    setStatusMessage(null);
    try {
      const res = await updateEntitlementAccessMatrixBackend(pendingUpdates);
      const nextBaseline = cloneMatrixMap(currentMatrix);
      setBaselineMatrix(nextBaseline);
      const nextRows = buildRowsFromCurrentMap(matrixRows, nextBaseline);
      setMatrixRows(nextRows);
      setSourceType('database');
      setStatusMessage({
        text: `Saved ${res.updated_count || pendingUpdates.length} entitlement baseline change(s) to PostgreSQL.`,
        type: 'success'
      });
      if (onMatrixSaved) onMatrixSaved(nextRows);
    } catch (err: any) {
      setStatusMessage({
        text: err?.message || 'Failed to persist entitlement matrix updates.',
        type: 'error'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleRestoreCanonical = async () => {
    setIsRestoring(true);
    setStatusMessage(null);
    try {
      await restoreCanonicalEntitlementMatrixBackend();
      setIsConfirmRestoreOpen(false);
      await loadMatrixData();
      setStatusMessage({
        text: 'Restored all 10 entitlement items across all 7 roles to canonical defaults in PostgreSQL.',
        type: 'success'
      });
      if (onMatrixSaved) {
        const res = await getEntitlementAccessMatrixBackend().catch(() => null);
        if (res?.entitlements) onMatrixSaved(res.entitlements);
      }
    } catch (err: any) {
      setStatusMessage({
        text: err?.message || 'Failed to restore canonical entitlement matrix.',
        type: 'error'
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleResetLocal = () => {
    setCurrentMatrix(cloneMatrixMap(baselineMatrix));
    setStatusMessage({
      text: 'Discarded unsaved edits and restored current database baseline.',
      type: 'info'
    });
  };

  const filteredEntitlements = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return matrixRows.filter((ent) => {
      const matchesCat = selectedCategory === 'ALL' || ent.category === selectedCategory;
      if (!matchesCat) return false;
      if (!query) return true;
      return (
        ent.id.toLowerCase().includes(query) ||
        ent.entitlement_name.toLowerCase().includes(query) ||
        ent.entitlement_key.toLowerCase().includes(query) ||
        ent.description.toLowerCase().includes(query)
      );
    });
  }, [matrixRows, searchQuery, selectedCategory]);

  return (
    <div className="rounded-2xl border border-border/80 bg-bg-surface overflow-hidden shadow-2xl space-y-0 animate-fade-in">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-border/70 bg-gradient-to-r from-bg-primary/90 via-bg-surface to-bg-primary/50 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-accent/10 border border-accent/30 text-accent">
            <Sliders size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-black uppercase tracking-wider text-text-primary">
                Dynamic Entitlement Access Control Matrix
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider border ${
                  sourceType === 'database'
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                    : 'bg-amber-500/10 text-amber-400 border-amber-500/25'
                }`}
              >
                {sourceType === 'database' ? 'PostgreSQL Active' : 'Canonical Synchronized'}
              </span>
            </div>
            <p className="text-xs text-text-secondary mt-0.5">
              Baseline quota, credit, seat, retention, rate-limit, and valid-period matrix across all 7 RevOS account tiers. Items 1–5 auto-scale per Purchased Seat for Enterprise.
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2 self-stretch lg:self-auto justify-end">
          {pendingUpdates.length > 0 && (
            <button
              type="button"
              onClick={handleResetLocal}
              disabled={isSaving}
              className="px-3 py-2 rounded-xl text-xs font-bold text-text-secondary hover:text-text-primary border border-border hover:bg-bg-primary transition-all cursor-pointer flex items-center gap-1.5"
            >
              <RotateCcw size={14} />
              Discard Local ({pendingUpdates.length})
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsConfirmRestoreOpen(true)}
            disabled={isSaving || isRestoring}
            className="px-3 py-2 rounded-xl text-xs font-bold text-amber-400 hover:text-amber-300 border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 transition-all cursor-pointer flex items-center gap-1.5"
            title="Reset all 10 entitlement rows to canonical defaults"
          >
            <RotateCcw size={14} />
            Restore Canonical Defaults
          </button>

          <button
            type="button"
            onClick={handleSaveChanges}
            disabled={isSaving || pendingUpdates.length === 0}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-2 shadow-lg ${
              pendingUpdates.length > 0
                ? 'bg-accent text-black hover:opacity-90 shadow-accent/20 cursor-pointer animate-pulse'
                : 'bg-bg-primary text-text-secondary/50 border border-border/60 cursor-not-allowed'
            }`}
          >
            {isSaving ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                Persisting...
              </>
            ) : (
              <>
                <Save size={14} />
                Save Entitlement Matrix {pendingUpdates.length > 0 ? `(${pendingUpdates.length})` : ''}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Status Alert */}
      {statusMessage && (
        <div
          className={`px-4 py-2.5 border-b text-xs flex items-center justify-between gap-2 animate-fade-in ${
            statusMessage.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
              : statusMessage.type === 'error'
                ? 'bg-red-500/10 border-red-500/30 text-red-400'
                : 'bg-blue-500/10 border-blue-500/30 text-blue-400'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'success' ? (
              <CheckCircle2 size={15} className="shrink-0" />
            ) : (
              <AlertCircle size={15} className="shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="p-1 hover:opacity-80 cursor-pointer text-text-secondary"
          >
            ✕
          </button>
        </div>
      )}

      {/* Filter & Search */}
      <div className="p-3.5 sm:p-4 border-b border-border/70 bg-bg-primary/40 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border shrink-0 ${
                  isSelected
                    ? 'bg-accent/15 border-accent text-accent'
                    : 'bg-bg-surface border-border text-text-secondary hover:text-text-primary hover:border-border/80'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="relative min-w-[240px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input
            type="text"
            placeholder="Search entitlement ID or name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-8 py-1.5 rounded-xl border border-border bg-bg-surface text-xs text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary text-xs"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="relative overflow-x-auto custom-scrollbar-horizontal-neutral">
        {isLoading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-text-secondary">
            <Loader2 size={28} className="animate-spin text-accent" />
            <span className="text-xs font-mono uppercase tracking-wider">Loading entitlement access matrix...</span>
          </div>
        ) : filteredEntitlements.length === 0 ? (
          <div className="py-12 text-center text-text-secondary text-xs">
            No entitlements match &quot;{searchQuery}&quot; in category &quot;{selectedCategory}&quot;.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-bg-surface border-b border-border text-[11px] font-extrabold uppercase tracking-wider text-text-secondary select-none">
              <tr>
                <th className="py-3 px-3 w-12 text-center border-r border-border/50">No.</th>
                <th className="py-3 px-3 min-w-[250px] border-r border-border/50">Entitlement</th>
                {ROLES_ORDER.map((role) => (
                  <th
                    key={role.key}
                    className="py-3 px-2.5 text-center border-r border-border/50 last:border-r-0 min-w-[116px]"
                  >
                    <div className="flex flex-col items-center gap-1">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${role.badgeClass}`}>
                        {role.shortLabel}
                      </span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40 font-mono">
              {filteredEntitlements.map((ent) => {
                const rowState = currentMatrix[ent.id] || {};
                const baseState = baselineMatrix[ent.id] || {};

                return (
                  <tr key={ent.id} className="hover:bg-bg-primary/40 transition-colors">
                    <td className="py-2.5 px-3 text-center text-text-secondary text-[11px] border-r border-border/40 font-bold">
                      {ent.display_order}
                    </td>

                    <td className="py-2.5 px-3 border-r border-border/40 font-sans">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold text-accent">{ent.id}</span>
                        <span className="font-extrabold text-text-primary text-xs">
                          {ent.entitlement_name}
                        </span>
                        {ent.seat_scalable && (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-500/10 border border-purple-500/25 text-purple-300 text-[9px] font-bold uppercase"
                            title="Enterprise initial value = Base × Purchased Seats"
                          >
                            <Users size={9} />
                            Seat-Scaled
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-text-secondary mt-0.5 line-clamp-1">
                        {ent.description}
                      </div>
                    </td>

                    {ROLES_ORDER.map((role) => {
                      const cell = rowState[role.key];
                      const base = baseState[role.key];
                      const isModified = cellsDiffer(cell, base, ent.value_type);

                      if (ent.value_type === 'period') {
                        const mode: ValidPeriodMode = cell?.period_mode || 'configurable';
                        const days = cell?.period_days ?? 7;

                        return (
                          <td
                            key={role.key}
                            className="py-2 px-2 border-r border-border/40 last:border-r-0 align-middle"
                          >
                            <div
                              className={`flex flex-col gap-1 p-1 rounded-lg border bg-bg-primary ${
                                isModified
                                  ? 'border-accent ring-1 ring-accent'
                                  : 'border-border/70'
                              }`}
                            >
                              <select
                                value={mode}
                                onChange={(e) =>
                                  updatePeriodCell(ent.id, role.key, e.target.value as ValidPeriodMode)
                                }
                                aria-label={`${ent.entitlement_name} policy for ${role.label}`}
                                className="w-full bg-bg-surface border border-border/60 rounded px-1.5 py-1 text-[10px] font-sans font-bold text-text-primary focus:outline-none focus:border-accent cursor-pointer"
                              >
                                <option value="fixed_days">Fixed Days (1w)</option>
                                <option value="purchased_period">Purchased Period</option>
                                <option value="configurable">Configurable</option>
                              </select>
                              {mode === 'fixed_days' && (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="number"
                                    min={1}
                                    step={1}
                                    value={days}
                                    onChange={(e) =>
                                      updatePeriodCell(
                                        ent.id,
                                        role.key,
                                        'fixed_days',
                                        Math.max(1, Math.round(Number(e.target.value) || 7))
                                      )
                                    }
                                    aria-label={`${ent.entitlement_name} fixed days for ${role.label}`}
                                    className="w-14 bg-bg-surface border border-border/60 rounded px-1.5 py-0.5 text-[10px] font-mono text-text-primary focus:outline-none focus:border-accent"
                                  />
                                  <span className="text-[10px] font-sans text-text-secondary">days</span>
                                </div>
                              )}
                            </div>
                          </td>
                        );
                      }

                      const numVal = Number(cell?.numeric_value ?? 0);
                      const minVal = ent.id === 'ENT-006' || ent.id === 'ENT-007' ? 1 : 0;

                      return (
                        <td
                          key={role.key}
                          className="py-2 px-2 border-r border-border/40 last:border-r-0 text-center"
                        >
                          <input
                            type="number"
                            min={minVal}
                            step={ent.value_type === 'numeric' ? 'any' : 1}
                            value={numVal}
                            onChange={(e) => updateNumericCell(ent.id, role.key, e.target.value)}
                            aria-label={`${ent.entitlement_name} for ${role.label}`}
                            className={`w-full text-center py-1.5 px-2 rounded-lg font-mono font-bold text-xs bg-bg-primary text-text-primary border focus:outline-none focus:border-accent transition-all ${
                              isModified
                                ? 'border-accent ring-2 ring-accent ring-offset-1 ring-offset-bg-surface'
                                : 'border-border/70 hover:border-border'
                            }`}
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Footer Legend */}
      <div className="p-4 border-t border-border/70 bg-bg-primary/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-text-secondary">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-500/10 border border-purple-500/25 text-purple-300 text-[9px] font-bold uppercase">
              <Users size={9} />
              Seat-Scaled
            </span>
            <span>= Enterprise baseline scales linearly × Purchased Seats (Items 1–5)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block w-3.5 h-3.5 rounded border-2 border-accent bg-accent/20" />
            <span className="text-accent font-medium">= Pending Unsaved Edit</span>
          </div>
        </div>
        <div className="text-[11px] font-mono text-text-secondary">
          Matrix edits update future defaults for new accounts, role changes &amp; manual resets
        </div>
      </div>

      {/* Confirm Restore Canonical Modal */}
      {isConfirmRestoreOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
          <div className="bg-bg-surface border border-border rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-zoom-in">
            <div className="flex items-center gap-3 text-amber-400">
              <AlertCircle size={24} />
              <h4 className="text-base font-black uppercase tracking-wider text-text-primary">
                Restore Canonical Entitlements?
              </h4>
            </div>
            <p className="text-xs text-text-secondary leading-relaxed">
              This will reset all 10 entitlement items across all 7 roles in{' '}
              <code className="font-mono text-accent">public.role_entitlement_matrix</code> back to canonical defaults (Free: 100/1/5/2/1/1/7/1/20/7d; Paid: 500/10/50/20/5/1/7/3/50; Super Paid: 1000/20/100/50/20/1/7/6/50; Enterprise: 1500/30/200/100/30/1/21/6/50; Admins: 1000/20/100/50/20/1/7/15/500). Existing active accounts are preserved.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsConfirmRestoreOpen(false)}
                disabled={isRestoring}
                className="px-4 py-2 rounded-xl text-xs font-bold text-text-secondary hover:text-text-primary border border-border"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRestoreCanonical}
                disabled={isRestoring}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 text-black hover:bg-amber-400 transition-all flex items-center gap-1.5"
              >
                {isRestoring ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    Restoring...
                  </>
                ) : (
                  'Yes, Reset Entitlement Matrix'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
