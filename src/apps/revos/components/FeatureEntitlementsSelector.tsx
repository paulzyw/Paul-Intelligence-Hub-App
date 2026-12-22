import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  RotateCcw,
  CheckCircle2,
  Lock,
  Layers,
  Sparkles,
  Shield,
  Sliders
} from 'lucide-react';
import {
  CANONICAL_FEATURE_CATALOG,
  FeatureCategory,
  FeatureCatalogItem,
  getEffectiveFeaturesForRole
} from '../services/authAdminService';

interface FeatureEntitlementsSelectorProps {
  role: string;
  entitlements: Record<string, boolean>;
  onChange: (updated: Record<string, boolean>) => void;
  roleDefaults?: Record<string, boolean>;
  disabled?: boolean;
  excludeCategories?: FeatureCategory[];
}

const CATEGORIES: Array<{ key: FeatureCategory; label: string; icon: React.FC<{ size?: number; className?: string }> }> = [
  { key: 'Functional Engine', label: 'Functional Engines', icon: Layers },
  { key: 'Advanced Engine', label: 'Advanced Engines', icon: Sparkles },
  { key: 'Advanced Feature', label: 'Advanced Features', icon: Sliders },
  { key: 'Platform Admin', label: 'Platform Administration', icon: Shield }
];

export const FeatureEntitlementsSelector: React.FC<FeatureEntitlementsSelectorProps> = ({
  role,
  entitlements,
  onChange,
  roleDefaults,
  disabled = false,
  excludeCategories = []
}) => {
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({
    'Functional Engine': true,
    'Advanced Engine': true,
    'Advanced Feature': true,
    'Platform Admin': false
  });

  const toggleCategory = (catKey: string) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [catKey]: !prev[catKey]
    }));
  };

  const handleResetToRoleDefaults = () => {
    const defaultsToApply = roleDefaults ? { ...roleDefaults } : getEffectiveFeaturesForRole(role);
    onChange(defaultsToApply);
  };

  const handleToggleFeature = (feat: FeatureCatalogItem) => {
    const currentVal = Boolean(entitlements[feat.id] ?? entitlements[feat.feature_key] ?? false);
    const updated = {
      ...entitlements,
      [feat.id]: !currentVal,
      [feat.feature_key]: !currentVal
    };
    onChange(updated);
  };

  const handleBulkToggleCategory = (category: FeatureCategory, targetState: boolean) => {
    const catFeatures = CANONICAL_FEATURE_CATALOG.filter((f) => f.category === category);
    const updated = { ...entitlements };
    for (const f of catFeatures) {
      updated[f.id] = targetState;
      updated[f.feature_key] = targetState;
    }
    onChange(updated);
  };

  return (
    <div className="space-y-2.5 pt-2 border-t border-border/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary">
            Feature Entitlements Matrix ({CANONICAL_FEATURE_CATALOG.length} Features)
          </span>
          <span className="text-[9px] text-text-secondary">
            Auto-wired to role defaults. Individual overrides can be configured below.
          </span>
        </div>
        <button
          type="button"
          onClick={handleResetToRoleDefaults}
          disabled={disabled}
          className="px-2 py-1 rounded-lg text-[10px] font-bold text-accent border border-accent/30 bg-accent/10 hover:bg-accent/20 transition-all flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
          title={`Re-populate all ${CANONICAL_FEATURE_CATALOG.length} checkboxes based on the matrix defaults for this role`}
        >
          <RotateCcw size={11} />
          Reset to Role Matrix Defaults
        </button>
      </div>

      <div className="space-y-2">
        {CATEGORIES.filter((cat) => !excludeCategories.includes(cat.key)).map((cat) => {
          const catFeatures = CANONICAL_FEATURE_CATALOG.filter((f) => f.category === cat.key);
          const enabledCount = catFeatures.filter(
            (f) => Boolean(entitlements[f.id] ?? entitlements[f.feature_key] ?? false)
          ).length;
          const isExpanded = Boolean(expandedCategories[cat.key]);
          const CatIcon = cat.icon;

          return (
            <div
              key={cat.key}
              className="rounded-xl border border-border/70 bg-bg-primary/40 overflow-hidden"
            >
              {/* Category Header */}
              <div
                onClick={() => toggleCategory(cat.key)}
                className="flex items-center justify-between px-3 py-2 bg-bg-surface/50 hover:bg-bg-surface/80 cursor-pointer select-none transition-colors border-b border-border/40"
              >
                <div className="flex items-center gap-2">
                  {isExpanded ? (
                    <ChevronDown size={14} className="text-text-secondary" />
                  ) : (
                    <ChevronRight size={14} className="text-text-secondary" />
                  )}
                  <CatIcon size={14} className="text-accent" />
                  <span className="text-xs font-bold text-text-primary">{cat.label}</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[9px] font-mono font-bold bg-bg-primary border border-border text-text-secondary">
                    {enabledCount} / {catFeatures.length} Enabled
                  </span>
                </div>

                <div
                  className="flex items-center gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => handleBulkToggleCategory(cat.key, true)}
                    className="text-[9px] font-bold text-text-secondary hover:text-accent px-1.5 py-0.5 rounded hover:bg-bg-primary cursor-pointer"
                  >
                    All
                  </button>
                  <span className="text-text-secondary/40 text-[9px]">|</span>
                  <button
                    type="button"
                    onClick={() => handleBulkToggleCategory(cat.key, false)}
                    className="text-[9px] font-bold text-text-secondary hover:text-red-400 px-1.5 py-0.5 rounded hover:bg-bg-primary cursor-pointer"
                  >
                    None
                  </button>
                </div>
              </div>

              {/* Collapsible Features Grid */}
              {isExpanded && (
                <div className="p-2 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                  {catFeatures.map((feat) => {
                    const isChecked = Boolean(
                      entitlements[feat.id] ?? entitlements[feat.feature_key] ?? false
                    );

                    return (
                      <label
                        key={feat.id}
                        className={`flex items-start gap-2 p-2 rounded-lg border transition-all cursor-pointer select-none ${
                          isChecked
                            ? 'border-accent/40 bg-accent/5 hover:border-accent'
                            : 'border-border/50 bg-bg-surface/30 opacity-70 hover:opacity-100 hover:border-border'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleFeature(feat)}
                          disabled={disabled}
                          className="mt-0.5 w-3.5 h-3.5 rounded border-border text-accent focus:ring-accent bg-bg-primary shrink-0"
                        />
                        <div className="min-w-0 flex-1 leading-tight">
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] font-mono font-bold text-accent">
                              {feat.id}
                            </span>
                          </div>
                          <span className="text-[11px] font-medium text-text-primary block truncate">
                            {feat.feature_name}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
