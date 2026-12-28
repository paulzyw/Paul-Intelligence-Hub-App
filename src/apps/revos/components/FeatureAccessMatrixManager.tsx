import React, { useState, useEffect, useMemo } from 'react';
import {
  Shield,
  Search,
  RotateCcw,
  Save,
  Check,
  X,
  AlertCircle,
  Loader2,
  Lock,
  CheckCircle2,
  Info,
  Filter,
  Layers,
  Sparkles
} from 'lucide-react';
import {
  CANONICAL_FEATURE_CATALOG,
  CANONICAL_ROLE_FEATURE_MATRIX,
  FeatureCategory,
  FeatureMatrixRow,
  getFeatureAccessMatrixBackend,
  updateFeatureAccessMatrixBackend,
  restoreCanonicalFeatureMatrixBackend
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

const CATEGORY_DEFINITIONS: Array<{ key: 'ALL' | FeatureCategory; baseLabel: string }> = [
  { key: 'ALL', baseLabel: 'All Features' },
  { key: 'Functional Engine', baseLabel: 'Functional Engines' },
  { key: 'Advanced Engine', baseLabel: 'Advanced Engines' },
  { key: 'Advanced Feature', baseLabel: 'Advanced Features' },
  { key: 'Platform Admin', baseLabel: 'Platform Admin' }
];

export const FeatureAccessMatrixManager: React.FC<{
  onMatrixSaved?: () => void;
}> = ({ onMatrixSaved }) => {
  const [matrixRows, setMatrixRows] = useState<FeatureMatrixRow[]>([]);
  const [baselineMatrix, setBaselineMatrix] = useState<Record<string, Record<string, boolean>>>({});
  const [currentMatrix, setCurrentMatrix] = useState<Record<string, Record<string, boolean>>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | FeatureCategory>('ALL');
  const [isConfirmRestoreOpen, setIsConfirmRestoreOpen] = useState(false);
  const [sourceType, setSourceType] = useState<'database' | 'canonical'>('canonical');

  const loadMatrixData = async () => {
    setIsLoading(true);
    setStatusMessage(null);
    try {
      const res = await getFeatureAccessMatrixBackend();
      const rows = res?.features?.length ? res.features : CANONICAL_FEATURE_CATALOG.map((f) => {
        const roles: Record<string, boolean> = {};
        for (const r of ROLES_ORDER) {
          roles[r.key] = CANONICAL_ROLE_FEATURE_MATRIX[r.key]?.[f.id] ?? false;
        }
        return { ...f, roles };
      });

      const map: Record<string, Record<string, boolean>> = {};
      for (const row of rows) {
        map[row.id] = { ...row.roles };
      }

      setMatrixRows(rows);
      setBaselineMatrix(JSON.parse(JSON.stringify(map)));
      setCurrentMatrix(JSON.parse(JSON.stringify(map)));
      setSourceType(res?.source || 'canonical');
    } catch (err: any) {
      // Fallback gracefully to canonical in-memory matrix
      const map: Record<string, Record<string, boolean>> = {};
      const fallbackRows = CANONICAL_FEATURE_CATALOG.map((f) => {
        const roles: Record<string, boolean> = {};
        for (const r of ROLES_ORDER) {
          roles[r.key] = CANONICAL_ROLE_FEATURE_MATRIX[r.key]?.[f.id] ?? false;
        }
        map[f.id] = roles;
        return { ...f, roles };
      });
      setMatrixRows(fallbackRows);
      setBaselineMatrix(JSON.parse(JSON.stringify(map)));
      setCurrentMatrix(JSON.parse(JSON.stringify(map)));
      setSourceType('canonical');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadMatrixData();
  }, []);

  // Compute pending differences between currentMatrix and baselineMatrix
  const pendingUpdates = useMemo(() => {
    const list: Array<{ role: string; feature_id: string; is_enabled: boolean }> = [];
    for (const [featId, roleMap] of Object.entries(currentMatrix)) {
      const baseMap = baselineMatrix[featId] || {};
      for (const [role, isEnabled] of Object.entries(roleMap)) {
        if (baseMap[role] !== isEnabled) {
          list.push({ role, feature_id: featId, is_enabled: isEnabled });
        }
      }
    }
    return list;
  }, [currentMatrix, baselineMatrix]);

  const toggleCell = (featureId: string, roleKey: string) => {
    setCurrentMatrix((prev) => {
      const currentVal = prev[featureId]?.[roleKey] ?? false;
      return {
        ...prev,
        [featureId]: {
          ...(prev[featureId] || {}),
          [roleKey]: !currentVal
        }
      };
    });
  };

  const handleSaveChanges = async () => {
    if (pendingUpdates.length === 0) return;
    setIsSaving(true);
    setStatusMessage(null);
    try {
      const res = await updateFeatureAccessMatrixBackend(pendingUpdates);
      setBaselineMatrix(JSON.parse(JSON.stringify(currentMatrix)));
      setStatusMessage({
        text: `Successfully persisted ${res.updated_count || pendingUpdates.length} feature access matrix change(s) to PostgreSQL.`,
        type: 'success'
      });
      setSourceType('database');
      if (onMatrixSaved) onMatrixSaved();
    } catch (err: any) {
      setStatusMessage({
        text: err?.message || 'Failed to save matrix updates to database.',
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
      await restoreCanonicalFeatureMatrixBackend();
      setIsConfirmRestoreOpen(false);
      await loadMatrixData();
      const totalCellCount = (matrixRows.length || CANONICAL_FEATURE_CATALOG.length) * ROLES_ORDER.length;
      setStatusMessage({
        text: `Successfully restored all ${totalCellCount} matrix cells to canonical RevOS defaults in database.`,
        type: 'success'
      });
      if (onMatrixSaved) onMatrixSaved();
    } catch (err: any) {
      setStatusMessage({
        text: err?.message || 'Failed to restore canonical matrix in database.',
        type: 'error'
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleResetLocal = () => {
    setCurrentMatrix(JSON.parse(JSON.stringify(baselineMatrix)));
    setStatusMessage({
      text: 'Discarded unsaved local edits and restored current database baseline.',
      type: 'info'
    });
  };

  const filteredFeatures = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return matrixRows.filter((feat) => {
      const matchesCategory = selectedCategory === 'ALL' || feat.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!query) return true;
      return (
        feat.id.toLowerCase().includes(query) ||
        feat.feature_name.toLowerCase().includes(query) ||
        feat.feature_key.toLowerCase().includes(query) ||
        (feat.description && feat.description.toLowerCase().includes(query))
      );
    });
  }, [matrixRows, searchQuery, selectedCategory]);

  const categoryCounts = useMemo(() => {
    const source = matrixRows.length > 0 ? matrixRows : CANONICAL_FEATURE_CATALOG;
    return CATEGORY_DEFINITIONS.map((def) => ({
      key: def.key,
      label: `${def.baseLabel} (${
        def.key === 'ALL'
          ? source.length
          : source.filter((f) => f.category === def.key).length
      })`
    }));
  }, [matrixRows]);

  const totalFeaturesCount = matrixRows.length || CANONICAL_FEATURE_CATALOG.length;
  const totalCellsCount = totalFeaturesCount * ROLES_ORDER.length;

  return (
    <div className="rounded-2xl border border-border/80 bg-bg-surface overflow-hidden shadow-2xl space-y-0 animate-fade-in">
      {/* Top Banner & Header */}
      <div className="p-4 sm:p-5 border-b border-border/70 bg-gradient-to-r from-bg-primary/90 via-bg-surface to-bg-primary/50 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-accent/10 border border-accent/30 text-accent">
              <Layers size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black uppercase tracking-wider text-text-primary">
                  Dynamic Feature Access Control Matrix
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
                Role-based feature access matrix across all {totalFeaturesCount} RevOS functional engines and advanced capabilities. Click any cell to toggle access (1 = Enabled, 0 = Disabled).
              </p>
            </div>
          </div>
        </div>

        {/* Global Action Buttons */}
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
            title="Reset matrix to default canonical values defined in the spreadsheet"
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
                Save Matrix Changes {pendingUpdates.length > 0 ? `(${pendingUpdates.length})` : ''}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Status Alert Banner */}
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

      {/* Filter and Search Bar */}
      <div className="p-3.5 sm:p-4 border-b border-border/70 bg-bg-primary/40 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {categoryCounts.map((cat) => {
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

        {/* Search Input */}
        <div className="relative min-w-[240px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input
            type="text"
            placeholder="Search feature ID or name..."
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

      {/* Main Matrix Table */}
      <div className="relative overflow-x-auto custom-scrollbar-horizontal-neutral max-h-[640px] overflow-y-auto">
        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-text-secondary">
            <Loader2 size={28} className="animate-spin text-accent" />
            <span className="text-xs font-mono uppercase tracking-wider">Loading dynamic matrix schema...</span>
          </div>
        ) : filteredFeatures.length === 0 ? (
          <div className="py-16 text-center text-text-secondary text-xs">
            No features found matching &quot;{searchQuery}&quot; in category &quot;{selectedCategory}&quot;.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-20 bg-bg-surface border-b border-border text-[11px] font-extrabold uppercase tracking-wider text-text-secondary select-none">
              <tr>
                <th className="py-3 px-3 w-12 text-center border-r border-border/50">No.</th>
                <th className="py-3 px-3 w-28 border-r border-border/50">Feature ID</th>
                <th className="py-3 px-4 min-w-[260px] border-r border-border/50">Feature Name &amp; Description</th>
                <th className="py-3 px-3 w-36 border-r border-border/50">Category</th>
                {ROLES_ORDER.map((role) => (
                  <th
                    key={role.key}
                    className="py-3 px-3 text-center border-r border-border/50 last:border-r-0 min-w-[96px]"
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
              {filteredFeatures.map((feat) => {
                const rowState = currentMatrix[feat.id] || {};
                const baseState = baselineMatrix[feat.id] || {};

                return (
                  <tr
                    key={feat.id}
                    className="hover:bg-bg-primary/50 transition-colors group"
                  >
                    {/* No. */}
                    <td className="py-2.5 px-3 text-center text-text-secondary text-[11px] border-r border-border/40 font-bold">
                      {feat.display_order}
                    </td>

                    {/* Feature ID */}
                    <td className="py-2.5 px-3 border-r border-border/40 font-bold text-accent text-[11px] whitespace-nowrap">
                      {feat.id}
                    </td>

                    {/* Feature Name & Description */}
                    <td className="py-2.5 px-4 border-r border-border/40 font-sans">
                      <div className="font-extrabold text-text-primary text-xs flex items-center gap-1.5">
                        <span>{feat.feature_name}</span>
                      </div>
                      <div className="text-[10px] text-text-secondary line-clamp-1 mt-0.5 font-mono">
                        Key: {feat.feature_key}
                      </div>
                    </td>

                    {/* Category */}
                    <td className="py-2.5 px-3 border-r border-border/40 whitespace-nowrap font-sans">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          feat.category === 'Functional Engine'
                            ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                            : feat.category === 'Advanced Engine'
                            ? 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                            : feat.category === 'Platform Admin'
                            ? 'bg-red-500/10 text-red-400 border-red-500/20'
                            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        }`}
                      >
                        {feat.category}
                      </span>
                    </td>

                    {/* 7 Role Toggle Cells */}
                    {ROLES_ORDER.map((role) => {
                      const isEnabled = Boolean(rowState[role.key]);
                      const wasEnabled = Boolean(baseState[role.key]);
                      const isModified = isEnabled !== wasEnabled;

                      return (
                        <td
                          key={role.key}
                          className="py-2 px-2 text-center border-r border-border/40 last:border-r-0"
                        >
                          <button
                            type="button"
                            onClick={() => toggleCell(feat.id, role.key)}
                            className={`w-full py-1.5 px-2 rounded-lg font-mono font-black text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 border ${
                              isEnabled
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30 shadow-sm'
                                : 'bg-bg-primary text-text-secondary/50 border-border/60 hover:text-text-primary hover:border-border'
                            } ${isModified ? 'ring-2 ring-accent ring-offset-1 ring-offset-bg-surface font-extrabold' : ''}`}
                            title={`${feat.feature_name} (${role.label}): Click to toggle ${isEnabled ? 'OFF (0)' : 'ON (1)'}${isModified ? ' [UNSAVED CHANGE]' : ''}`}
                          >
                            {isEnabled ? (
                              <>
                                <Check size={12} className="stroke-[3]" />
                                <span>1</span>
                              </>
                            ) : (
                              <>
                                <X size={11} className="opacity-60" />
                                <span>0</span>
                              </>
                            )}
                          </button>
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

      {/* Footer Info & Legend */}
      <div className="p-4 border-t border-border/70 bg-bg-primary/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-text-secondary">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 font-mono text-[11px] font-bold">1</span>
            <span>= Eligible &amp; Allowed</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-bg-primary text-text-secondary border border-border font-mono text-[11px] font-bold">0</span>
            <span>= Ineligible (Grayed &amp; Locked with Upgrade Tooltip)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block w-3.5 h-3.5 rounded border-2 border-accent bg-accent/20" />
            <span className="text-accent font-medium">= Pending Unsaved Edit</span>
          </div>
        </div>

        <div className="text-[11px] font-mono text-text-secondary">
          Showing {filteredFeatures.length} of {matrixRows.length} features
        </div>
      </div>

      {/* Confirm Restore Canonical Modal */}
      {isConfirmRestoreOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
          <div className="bg-bg-surface border border-border rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-zoom-in">
            <div className="flex items-center gap-3 text-amber-400">
              <AlertCircle size={24} />
              <h4 className="text-base font-black uppercase tracking-wider text-text-primary">
                Restore Canonical Matrix?
              </h4>
            </div>
            <p className="text-xs text-text-secondary leading-relaxed">
              This action will reset all {totalFeaturesCount} features and {totalCellsCount} role cells back to the canonical RevOS matrix defined in the master specification (including PIPE-006 Business Case Intelligence and confirmed defaults for PIPE-002, REV-000, and Platform Admin). All customized database overrides in <code className="font-mono text-accent">public.role_feature_matrix</code> will be overwritten.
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
                  'Yes, Reset to Canonical Defaults'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
