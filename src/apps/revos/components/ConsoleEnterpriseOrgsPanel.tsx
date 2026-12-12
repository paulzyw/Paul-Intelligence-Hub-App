import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronRight,
  Loader2,
  Plus,
  RefreshCw,
  Sliders,
  X
} from 'lucide-react';
import {
  CANONICAL_FEATURE_CATALOG,
  EntitlementMatrixRow,
  FeatureMatrixRow,
  computeRoleDefaultExpirationDate,
  getEffectiveEntitlementsForRole,
  getEffectiveFeaturesForRole,
  getEntitlementAccessMatrixBackend,
  getFeatureAccessMatrixBackend
} from '../services/authAdminService';
import { FeatureEntitlementsSelector } from './FeatureEntitlementsSelector';
import {
  createEnterpriseOrganizationBackend,
  getPlatformEntitlementConfigBackend,
  PlatformOrganizationSummary,
  updateOrganizationEntitlementsBackend,
  updatePlatformEntitlementSettingsBackend
} from '../services/uoamEntitlementService';
import type {
  EngineEntitlementKey,
  OrganizationLifecycleStatus,
  OrganizationSubscriptionRecord,
  PlatformEntitlementSettings
} from '../types/uoam';

const ENGINE_OPTIONS: Array<{ key: EngineEntitlementKey; label: string }> = [
  { key: 'gtmos', label: 'GTMOS Engine' },
  { key: 'lead_qualification', label: 'Lead Qualification' },
  { key: 'pipeline_assessment', label: 'Pipeline Assessment' },
  { key: 'revenue_intelligence', label: 'Revenue Intelligence' },
  { key: 'value_engineering', label: 'Value Engineering' }
];

const DEFAULT_ENGINES: Record<EngineEntitlementKey, boolean> = {
  gtmos: true,
  lead_qualification: true,
  pipeline_assessment: true,
  revenue_intelligence: true,
  value_engineering: true
};

const deriveEngineEntitlementsFromFeatures = (
  features: Record<string, boolean>
): Record<EngineEntitlementKey, boolean> => ({
  gtmos: features['GTMOS-000'] ?? features.gtmos ?? true,
  lead_qualification: features['LEAD-000'] ?? features.lead_qualification ?? true,
  pipeline_assessment: features['PIPE-000'] ?? features.pipeline_assessment ?? true,
  revenue_intelligence: features['REV-000'] ?? features.revenue_intelligence ?? true,
  value_engineering: features['T-VE-000'] ?? features.value_engineering ?? true
});

const stripPlatformAdminFeatureOverrides = (
  features: Record<string, boolean>
): Record<string, boolean> => {
  const adminKeys = new Set<string>();
  for (const feat of CANONICAL_FEATURE_CATALOG) {
    if (feat.category === 'Platform Admin') {
      adminKeys.add(feat.id);
      adminKeys.add(feat.feature_key);
    }
  }
  const filtered: Record<string, boolean> = {};
  for (const [key, val] of Object.entries(features)) {
    if (!adminKeys.has(key)) {
      filtered[key] = Boolean(val);
    }
  }
  return filtered;
};

type SeatScaledManuallyEditedMap = {
  org_ai_credit_pool?: boolean;
  gtmos_campaigns_quantity?: boolean;
  leads_quantity?: boolean;
  pipeline_opportunities_quantity?: boolean;
  ve_business_case_quantity?: boolean;
};

export interface ConsoleEnterpriseOrgsPanelProps {
  onNavigateToUserRoles?: () => void;
}

export const ConsoleEnterpriseOrgsPanel: React.FC<ConsoleEnterpriseOrgsPanelProps> = ({
  onNavigateToUserRoles
}) => {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [organizations, setOrganizations] = useState<PlatformOrganizationSummary[]>([]);
  const [liveEntitlementMatrix, setLiveEntitlementMatrix] = useState<EntitlementMatrixRow[] | null>(
    null
  );
  const [liveFeatureMatrix, setLiveFeatureMatrix] = useState<FeatureMatrixRow[] | null>(null);
  const [settingsForm, setSettingsForm] = useState({
    default_expiration_retention_days: 7,
    enterprise_custom_retention_enabled: true,
    default_personal_rpm_limit: 1,
    default_personal_rpd_limit: 20
  });

  const buildInitialCreateForm = useCallback(
    (
      entMatrix: EntitlementMatrixRow[] | null = liveEntitlementMatrix,
      featMatrix: FeatureMatrixRow[] | null = liveFeatureMatrix
    ) => {
      const defaults = getEffectiveEntitlementsForRole('enterprise_user', entMatrix, 1);
      return {
        name: '',
        admin_email: '',
        admin_full_name: '',
        admin_mode: 'invite' as 'create' | 'invite',
        admin_password: '',
        assign_as_owner: true,
        plan_code: 'enterprise_standard',
        plan_name: 'Enterprise Standard',
        purchased_licenses: 1,
        retention_days: defaults.data_retention_days,
        org_rpm_limit: defaults.rpm_limit,
        org_rpd_limit: defaults.rpd_limit,
        org_ai_credit_pool: defaults.monthly_ai_credits,
        gtmos_campaigns_quantity: defaults.gtmos_campaigns_quantity,
        leads_quantity: defaults.leads_quantity,
        pipeline_opportunities_quantity: defaults.pipeline_opportunities_quantity,
        ve_business_case_quantity: defaults.ve_business_case_quantity,
        expires_at: computeRoleDefaultExpirationDate('enterprise_user', entMatrix) || '',
        feature_entitlements: getEffectiveFeaturesForRole('enterprise_user', featMatrix)
      };
    },
    [liveEntitlementMatrix, liveFeatureMatrix]
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(() => buildInitialCreateForm(null, null));
  const [createManuallyEdited, setCreateManuallyEdited] = useState<SeatScaledManuallyEditedMap>({});

  const [editingOrg, setEditingOrg] = useState<PlatformOrganizationSummary | null>(null);
  const [editManuallyEdited, setEditManuallyEdited] = useState<SeatScaledManuallyEditedMap>({});
  const [editForm, setEditForm] = useState(() => {
    const defaults = getEffectiveEntitlementsForRole('enterprise_user', null, 1);
    return {
      name: '',
      status: 'active' as OrganizationLifecycleStatus,
      retention_days: defaults.data_retention_days,
      plan_code: 'enterprise_standard',
      plan_name: 'Enterprise Standard',
      subscription_status: 'active' as OrganizationSubscriptionRecord['status'],
      purchased_licenses: 1,
      org_rpm_limit: defaults.rpm_limit,
      org_rpd_limit: defaults.rpd_limit,
      org_ai_credit_pool: defaults.monthly_ai_credits,
      gtmos_campaigns_quantity: defaults.gtmos_campaigns_quantity,
      leads_quantity: defaults.leads_quantity,
      pipeline_opportunities_quantity: defaults.pipeline_opportunities_quantity,
      ve_business_case_quantity: defaults.ve_business_case_quantity,
      expires_at: '',
      engine_entitlements: { ...DEFAULT_ENGINES }
    };
  });

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [configRes, entRes, featRes] = await Promise.allSettled([
        getPlatformEntitlementConfigBackend(),
        getEntitlementAccessMatrixBackend(),
        getFeatureAccessMatrixBackend()
      ]);

      if (configRes.status === 'fulfilled') {
        const res = configRes.value;
        const s: PlatformEntitlementSettings | undefined = res?.settings;
        if (s) {
          setSettingsForm({
            default_expiration_retention_days: Number(s.default_expiration_retention_days || 7),
            enterprise_custom_retention_enabled: Boolean(s.enterprise_custom_retention_enabled),
            default_personal_rpm_limit: Number(s.default_personal_rpm_limit || 1),
            default_personal_rpd_limit: Number(s.default_personal_rpd_limit || 20)
          });
        }
        setOrganizations(res?.organizations || []);
      } else {
        throw configRes.reason;
      }

      if (entRes.status === 'fulfilled' && Array.isArray(entRes.value?.entitlements)) {
        setLiveEntitlementMatrix(entRes.value.entitlements);
      }
      if (featRes.status === 'fulfilled' && Array.isArray(featRes.value?.features)) {
        setLiveFeatureMatrix(featRes.value.features);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load platform organization configuration.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const handleSaveGlobalSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await updatePlatformEntitlementSettingsBackend(settingsForm);
      setNotice('Platform entitlement defaults saved.');
      await loadConfig();
    } catch (err: any) {
      setError(err?.message || 'Unable to save global defaults.');
    } finally {
      setBusy(false);
    }
  };

  const openCreateModal = () => {
    setCreateManuallyEdited({});
    setCreateForm(buildInitialCreateForm(liveEntitlementMatrix, liveFeatureMatrix));
    setCreateOpen(true);
  };

  const handleCreateEnterpriseOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const sanitizedFeatureOverrides = stripPlatformAdminFeatureOverrides(
        createForm.feature_entitlements
      );
      await createEnterpriseOrganizationBackend({
        name: createForm.name.trim(),
        admin_email: createForm.admin_email.trim().toLowerCase(),
        admin_full_name: createForm.admin_full_name.trim() || undefined,
        admin_mode: createForm.admin_mode,
        admin_password:
          createForm.admin_mode === 'create' ? createForm.admin_password : undefined,
        assign_as_owner: createForm.assign_as_owner,
        plan_code: createForm.plan_code.trim() || 'enterprise_standard',
        plan_name: createForm.plan_name.trim() || 'Enterprise Standard',
        purchased_licenses: Math.max(1, Number(createForm.purchased_licenses || 1)),
        retention_days: Math.max(1, Number(createForm.retention_days || 21)),
        org_rpm_limit: Math.max(0, Number(createForm.org_rpm_limit || 0)),
        org_rpd_limit: Math.max(0, Number(createForm.org_rpd_limit || 0)),
        org_ai_credit_pool: Math.max(0, Number(createForm.org_ai_credit_pool || 0)),
        gtmos_campaigns_quantity: Math.max(0, Number(createForm.gtmos_campaigns_quantity || 0)),
        leads_quantity: Math.max(0, Number(createForm.leads_quantity || 0)),
        pipeline_opportunities_quantity: Math.max(
          0,
          Number(createForm.pipeline_opportunities_quantity || 0)
        ),
        ve_business_case_quantity: Math.max(0, Number(createForm.ve_business_case_quantity || 0)),
        expires_at: createForm.expires_at ? createForm.expires_at : null,
        engine_entitlements: deriveEngineEntitlementsFromFeatures(sanitizedFeatureOverrides),
        entitlement_overrides: sanitizedFeatureOverrides,
        redirect_to: `${window.location.origin}/auth`
      });
      setCreateOpen(false);
      setNotice(`Enterprise organization "${createForm.name.trim()}" created.`);
      await loadConfig();
    } catch (err: any) {
      setError(err?.message || 'Unable to create enterprise organization.');
    } finally {
      setBusy(false);
    }
  };

  const openEditOrg = (org: PlatformOrganizationSummary) => {
    const engines: Record<EngineEntitlementKey, boolean> = { ...DEFAULT_ENGINES };
    for (const ent of org.engine_entitlements || []) {
      engines[ent.engine_key] = ent.is_enabled;
    }
    const seats = Math.max(1, Number(org.subscription?.purchased_licenses || 1));
    const entDefaults = getEffectiveEntitlementsForRole(
      'enterprise_user',
      liveEntitlementMatrix,
      seats
    );
    setEditManuallyEdited({});
    setEditingOrg(org);
    setEditForm({
      name: org.name,
      status: org.status,
      retention_days: Number(org.retention_days ?? entDefaults.data_retention_days),
      plan_code: org.subscription?.plan_code || 'enterprise_standard',
      plan_name: org.subscription?.plan_name || 'Enterprise Standard',
      subscription_status: org.subscription?.status || 'active',
      purchased_licenses: seats,
      org_rpm_limit: Number(org.subscription?.org_rpm_limit ?? entDefaults.rpm_limit),
      org_rpd_limit: Number(org.subscription?.org_rpd_limit ?? entDefaults.rpd_limit),
      org_ai_credit_pool: Number(
        org.subscription?.org_ai_credit_pool ?? entDefaults.monthly_ai_credits
      ),
      gtmos_campaigns_quantity: Number(
        org.subscription?.gtmos_campaigns_quantity ?? entDefaults.gtmos_campaigns_quantity
      ),
      leads_quantity: Number(org.subscription?.leads_quantity ?? entDefaults.leads_quantity),
      pipeline_opportunities_quantity: Number(
        org.subscription?.pipeline_opportunities_quantity ??
          entDefaults.pipeline_opportunities_quantity
      ),
      ve_business_case_quantity: Number(
        org.subscription?.ve_business_case_quantity ?? entDefaults.ve_business_case_quantity
      ),
      expires_at: org.subscription?.expires_at ? String(org.subscription.expires_at).slice(0, 10) : '',
      engine_entitlements: engines
    });
  };

  const handleSaveEditOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrg) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await updateOrganizationEntitlementsBackend({
        organization_id: editingOrg.id,
        name: editForm.name.trim(),
        status: editForm.status,
        retention_days: Math.max(1, Number(editForm.retention_days || 21)),
        plan_code: editForm.plan_code.trim(),
        plan_name: editForm.plan_name.trim(),
        subscription_status: editForm.subscription_status,
        purchased_licenses: Math.max(1, Number(editForm.purchased_licenses || 1)),
        org_rpm_limit: Math.max(0, Number(editForm.org_rpm_limit || 0)),
        org_rpd_limit: Math.max(0, Number(editForm.org_rpd_limit || 0)),
        org_ai_credit_pool: Math.max(0, Number(editForm.org_ai_credit_pool || 0)),
        gtmos_campaigns_quantity: Math.max(0, Number(editForm.gtmos_campaigns_quantity || 0)),
        leads_quantity: Math.max(0, Number(editForm.leads_quantity || 0)),
        pipeline_opportunities_quantity: Math.max(
          0,
          Number(editForm.pipeline_opportunities_quantity || 0)
        ),
        ve_business_case_quantity: Math.max(0, Number(editForm.ve_business_case_quantity || 0)),
        expires_at: editForm.expires_at ? editForm.expires_at : null,
        engine_entitlements: editForm.engine_entitlements
      });
      setEditingOrg(null);
      setNotice(`Updated entitlements for "${editForm.name.trim()}".`);
      await loadConfig();
    } catch (err: any) {
      setError(err?.message || 'Unable to update organization entitlements.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-5 sm:p-6 rounded-2xl border border-border bg-bg-surface shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/25 text-accent flex items-center justify-center shrink-0">
            <Building2 size={20} />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black uppercase tracking-wider text-text-primary">
              Enterprise Orgs &amp; Policies
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Provision Enterprise workspaces, configure retention windows, rate limits, and entitlement quotas.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadConfig}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-bold text-text-secondary hover:text-text-primary cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 cursor-pointer"
          >
            <Plus size={15} />
            <span>Create Enterprise Org</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Global Platform Defaults */}
      <form
        onSubmit={handleSaveGlobalSettings}
        className="p-5 rounded-2xl border border-border bg-bg-surface space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders size={16} className="text-accent" />
            <h3 className="text-sm font-bold text-text-primary">Platform Entitlement Defaults</h3>
          </div>
          <button
            type="submit"
            disabled={busy || loading}
            className="px-4 py-1.5 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            Save Defaults
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
              Retention Days
            </label>
            <input
              type="number"
              min={1}
              value={settingsForm.default_expiration_retention_days}
              onChange={(e) =>
                setSettingsForm((p) => ({
                  ...p,
                  default_expiration_retention_days: Math.max(1, Number(e.target.value || 1))
                }))
              }
              className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
              Personal RPM
            </label>
            <input
              type="number"
              min={0}
              value={settingsForm.default_personal_rpm_limit}
              onChange={(e) =>
                setSettingsForm((p) => ({
                  ...p,
                  default_personal_rpm_limit: Math.max(0, Number(e.target.value || 0))
                }))
              }
              className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
              Personal RPD
            </label>
            <input
              type="number"
              min={0}
              value={settingsForm.default_personal_rpd_limit}
              onChange={(e) =>
                setSettingsForm((p) => ({
                  ...p,
                  default_personal_rpd_limit: Math.max(0, Number(e.target.value || 0))
                }))
              }
              className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
            />
          </div>
          <label className="flex items-center gap-2 pt-5 cursor-pointer">
            <input
              type="checkbox"
              checked={settingsForm.enterprise_custom_retention_enabled}
              onChange={(e) =>
                setSettingsForm((p) => ({
                  ...p,
                  enterprise_custom_retention_enabled: e.target.checked
                }))
              }
              className="w-4 h-4 rounded border-border text-accent"
            />
            <span className="text-[11px] font-semibold text-text-primary">Custom Retention</span>
          </label>
        </div>
      </form>

      {/* Centralized Workspace & Entitlements Info Banner */}
      <div className="p-6 rounded-2xl border border-border bg-bg-surface/50 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/25 text-accent flex items-center justify-center shrink-0">
            <Building2 size={20} />
          </div>
          <div>
            <h4 className="text-sm font-bold text-text-primary">
              Organization Workspaces &amp; Member Entitlements
            </h4>
            <p className="text-xs text-text-secondary mt-0.5">
              Organization workspaces, seat allocations, rate limits, and member roles are centrally managed in the User Role Management console.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {organizations.length > 0 && (
            <button
              type="button"
              onClick={() => openEditOrg(organizations[0])}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-bold text-text-secondary hover:text-text-primary cursor-pointer"
            >
              <span>Configure Latest Org</span>
            </button>
          )}
          {onNavigateToUserRoles && (
            <button
              type="button"
              onClick={onNavigateToUserRoles}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 cursor-pointer"
            >
              <span>Manage Workspaces &amp; Roles</span>
              <ChevronRight size={14} />
            </button>
          )}
        </div>
      </div>

      {/* CREATE ENTERPRISE ORG MODAL */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="w-full max-w-[666px] rounded-2xl border border-border bg-bg-surface shadow-2xl p-6 max-h-[90vh] overflow-y-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black uppercase tracking-wider text-text-primary">
                Provision Enterprise Organization
              </h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreateEnterpriseOrg} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Organization Name
                  </label>
                  <input
                    type="text"
                    required
                    value={createForm.name}
                    onChange={(e) => setCreateForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Acme Revenue Corp"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Initial Admin Email
                  </label>
                  <input
                    type="email"
                    required
                    value={createForm.admin_email}
                    onChange={(e) => setCreateForm((p) => ({ ...p, admin_email: e.target.value }))}
                    placeholder="owner@acme.com"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Admin Full Name
                  </label>
                  <input
                    type="text"
                    value={createForm.admin_full_name}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, admin_full_name: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Provision Mode
                  </label>
                  <select
                    value={createForm.admin_mode}
                    onChange={(e) =>
                      setCreateForm((p) => ({
                        ...p,
                        admin_mode: e.target.value === 'create' ? 'create' : 'invite'
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                  >
                    <option value="invite">Send Email Invite</option>
                    <option value="create">Create With Password</option>
                  </select>
                </div>
                {createForm.admin_mode === 'create' && (
                  <div>
                    <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                      Admin Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={createForm.admin_password}
                      onChange={(e) =>
                        setCreateForm((p) => ({ ...p, admin_password: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[10px] font-mono text-text-secondary">
                  Enterprise Matrix Entitlements (<strong className="text-accent">{createForm.purchased_licenses}×</strong> Seats scaling on Items 1–5)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const scaled = getEffectiveEntitlementsForRole(
                      'enterprise_user',
                      liveEntitlementMatrix,
                      createForm.purchased_licenses
                    );
                    setCreateManuallyEdited({});
                    setCreateForm((p) => ({
                      ...p,
                      retention_days: scaled.data_retention_days,
                      org_rpm_limit: scaled.rpm_limit,
                      org_rpd_limit: scaled.rpd_limit,
                      org_ai_credit_pool: scaled.monthly_ai_credits,
                      gtmos_campaigns_quantity: scaled.gtmos_campaigns_quantity,
                      leads_quantity: scaled.leads_quantity,
                      pipeline_opportunities_quantity: scaled.pipeline_opportunities_quantity,
                      ve_business_case_quantity: scaled.ve_business_case_quantity
                    }));
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-accent/35 bg-accent/10 text-accent text-[10px] font-bold hover:bg-accent/20 cursor-pointer"
                >
                  <RefreshCw size={10} />
                  <span>Reset to Seat-Scaled Defaults</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Purchased Seats
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={createForm.purchased_licenses}
                    onChange={(e) => {
                      const nextSeats = Math.max(1, Math.round(Number(e.target.value) || 1));
                      const scaled = getEffectiveEntitlementsForRole(
                        'enterprise_user',
                        liveEntitlementMatrix,
                        nextSeats
                      );
                      setCreateForm((p) => ({
                        ...p,
                        purchased_licenses: nextSeats,
                        ...(!createManuallyEdited.org_ai_credit_pool
                          ? { org_ai_credit_pool: scaled.monthly_ai_credits }
                          : {}),
                        ...(!createManuallyEdited.gtmos_campaigns_quantity
                          ? { gtmos_campaigns_quantity: scaled.gtmos_campaigns_quantity }
                          : {}),
                        ...(!createManuallyEdited.leads_quantity
                          ? { leads_quantity: scaled.leads_quantity }
                          : {}),
                        ...(!createManuallyEdited.pipeline_opportunities_quantity
                          ? {
                              pipeline_opportunities_quantity:
                                scaled.pipeline_opportunities_quantity
                            }
                          : {}),
                        ...(!createManuallyEdited.ve_business_case_quantity
                          ? { ve_business_case_quantity: scaled.ve_business_case_quantity }
                          : {})
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    AI Credit Pool
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createForm.org_ai_credit_pool}
                    onChange={(e) => {
                      setCreateManuallyEdited((p) => ({ ...p, org_ai_credit_pool: true }));
                      setCreateForm((p) => ({
                        ...p,
                        org_ai_credit_pool: Number(e.target.value || 0)
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Org RPM
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createForm.org_rpm_limit}
                    onChange={(e) =>
                      setCreateForm((p) => ({
                        ...p,
                        org_rpm_limit: Number(e.target.value || 0)
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Org RPD
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createForm.org_rpd_limit}
                    onChange={(e) =>
                      setCreateForm((p) => ({
                        ...p,
                        org_rpd_limit: Number(e.target.value || 0)
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    GTMOS Campaigns
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createForm.gtmos_campaigns_quantity}
                    onChange={(e) => {
                      setCreateManuallyEdited((p) => ({ ...p, gtmos_campaigns_quantity: true }));
                      setCreateForm((p) => ({
                        ...p,
                        gtmos_campaigns_quantity: Math.max(0, Math.round(Number(e.target.value || 0)))
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Leads Quantity
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createForm.leads_quantity}
                    onChange={(e) => {
                      setCreateManuallyEdited((p) => ({ ...p, leads_quantity: true }));
                      setCreateForm((p) => ({
                        ...p,
                        leads_quantity: Math.max(0, Math.round(Number(e.target.value || 0)))
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Pipeline Opps
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createForm.pipeline_opportunities_quantity}
                    onChange={(e) => {
                      setCreateManuallyEdited((p) => ({
                        ...p,
                        pipeline_opportunities_quantity: true
                      }));
                      setCreateForm((p) => ({
                        ...p,
                        pipeline_opportunities_quantity: Math.max(
                          0,
                          Math.round(Number(e.target.value || 0))
                        )
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    VE-Business Case
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createForm.ve_business_case_quantity}
                    onChange={(e) => {
                      setCreateManuallyEdited((p) => ({
                        ...p,
                        ve_business_case_quantity: true
                      }));
                      setCreateForm((p) => ({
                        ...p,
                        ve_business_case_quantity: Math.max(
                          0,
                          Math.round(Number(e.target.value || 0))
                        )
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Data Retention Days After Expiration
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    value={createForm.retention_days}
                    onChange={(e) =>
                      setCreateForm((p) => ({
                        ...p,
                        retention_days: Math.min(3650, Math.max(1, Number(e.target.value || 21)))
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Expiration Date (Leave blank until billing)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={createForm.expires_at}
                      onChange={(e) => setCreateForm((p) => ({ ...p, expires_at: e.target.value }))}
                      className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                    />
                    {createForm.expires_at && (
                      <button
                        type="button"
                        onClick={() => setCreateForm((p) => ({ ...p, expires_at: '' }))}
                        className="px-2 py-2 border border-border rounded-xl text-[10px] font-bold text-text-secondary hover:text-text-primary cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <FeatureEntitlementsSelector
                role="enterprise_user"
                entitlements={createForm.feature_entitlements}
                roleDefaults={getEffectiveFeaturesForRole('enterprise_user', liveFeatureMatrix)}
                excludeCategories={['Platform Admin']}
                onChange={(updated) =>
                  setCreateForm((p) => ({ ...p, feature_entitlements: updated }))
                }
              />

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border font-semibold text-text-secondary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-xl bg-accent text-black font-extrabold hover:opacity-90 disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  {busy && <Loader2 size={14} className="animate-spin" />}
                  <span>{busy ? 'Provisioning...' : 'Provision Organization'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT ORG ENTITLEMENTS MODAL */}
      {editingOrg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setEditingOrg(null)}
        >
          <div
            className="w-full max-w-[666px] rounded-2xl border border-border bg-bg-surface shadow-2xl p-6 max-h-[90vh] overflow-y-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black uppercase tracking-wider text-text-primary">
                Configure Organization: {editingOrg.name}
              </h3>
              <button type="button" onClick={() => setEditingOrg(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveEditOrg} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Org Lifecycle
                  </label>
                  <select
                    value={editForm.status}
                    onChange={(e) =>
                      setEditForm((p) => ({
                        ...p,
                        status: e.target.value as OrganizationLifecycleStatus
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                  >
                    <option value="active">Active</option>
                    <option value="pending_setup">Pending Setup</option>
                    <option value="suspended">Suspended</option>
                    <option value="expired">Expired</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Data Retention Days
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editForm.retention_days}
                    onChange={(e) =>
                      setEditForm((p) => ({ ...p, retention_days: Number(e.target.value || 21) }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Plan Name
                  </label>
                  <input
                    type="text"
                    value={editForm.plan_name}
                    onChange={(e) => setEditForm((p) => ({ ...p, plan_name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Purchased Seats
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editForm.purchased_licenses}
                    onChange={(e) => {
                      const nextSeats = Math.max(1, Math.round(Number(e.target.value) || 1));
                      const scaled = getEffectiveEntitlementsForRole(
                        'enterprise_user',
                        liveEntitlementMatrix,
                        nextSeats
                      );
                      setEditForm((p) => ({
                        ...p,
                        purchased_licenses: nextSeats,
                        ...(!editManuallyEdited.org_ai_credit_pool
                          ? { org_ai_credit_pool: scaled.monthly_ai_credits }
                          : {}),
                        ...(!editManuallyEdited.gtmos_campaigns_quantity
                          ? { gtmos_campaigns_quantity: scaled.gtmos_campaigns_quantity }
                          : {}),
                        ...(!editManuallyEdited.leads_quantity
                          ? { leads_quantity: scaled.leads_quantity }
                          : {}),
                        ...(!editManuallyEdited.pipeline_opportunities_quantity
                          ? {
                              pipeline_opportunities_quantity:
                                scaled.pipeline_opportunities_quantity
                            }
                          : {}),
                        ...(!editManuallyEdited.ve_business_case_quantity
                          ? { ve_business_case_quantity: scaled.ve_business_case_quantity }
                          : {})
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Expires At
                  </label>
                  <input
                    type="date"
                    value={editForm.expires_at}
                    onChange={(e) => setEditForm((p) => ({ ...p, expires_at: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[10px] font-mono text-text-secondary">
                  Seat scaling multiplier: <strong className="text-accent">{editForm.purchased_licenses}×</strong> Enterprise Baseline (Items 1–5)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const scaled = getEffectiveEntitlementsForRole(
                      'enterprise_user',
                      liveEntitlementMatrix,
                      editForm.purchased_licenses
                    );
                    setEditManuallyEdited({});
                    setEditForm((p) => ({
                      ...p,
                      retention_days: scaled.data_retention_days,
                      org_rpm_limit: scaled.rpm_limit,
                      org_rpd_limit: scaled.rpd_limit,
                      org_ai_credit_pool: scaled.monthly_ai_credits,
                      gtmos_campaigns_quantity: scaled.gtmos_campaigns_quantity,
                      leads_quantity: scaled.leads_quantity,
                      pipeline_opportunities_quantity: scaled.pipeline_opportunities_quantity,
                      ve_business_case_quantity: scaled.ve_business_case_quantity
                    }));
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-accent/35 bg-accent/10 text-accent text-[10px] font-bold hover:bg-accent/20 cursor-pointer"
                >
                  <RefreshCw size={10} />
                  <span>Reset to Seat-Scaled Defaults</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    AI Pool
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.org_ai_credit_pool}
                    onChange={(e) => {
                      setEditManuallyEdited((p) => ({ ...p, org_ai_credit_pool: true }));
                      setEditForm((p) => ({
                        ...p,
                        org_ai_credit_pool: Number(e.target.value || 0)
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    RPM
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.org_rpm_limit}
                    onChange={(e) =>
                      setEditForm((p) => ({ ...p, org_rpm_limit: Number(e.target.value || 0) }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    RPD
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.org_rpd_limit}
                    onChange={(e) =>
                      setEditForm((p) => ({ ...p, org_rpd_limit: Number(e.target.value || 0) }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    GTMOS Campaigns
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.gtmos_campaigns_quantity}
                    onChange={(e) => {
                      setEditManuallyEdited((p) => ({ ...p, gtmos_campaigns_quantity: true }));
                      setEditForm((p) => ({
                        ...p,
                        gtmos_campaigns_quantity: Math.max(
                          0,
                          Math.round(Number(e.target.value || 0))
                        )
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Leads Quantity
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.leads_quantity}
                    onChange={(e) => {
                      setEditManuallyEdited((p) => ({ ...p, leads_quantity: true }));
                      setEditForm((p) => ({
                        ...p,
                        leads_quantity: Math.max(0, Math.round(Number(e.target.value || 0)))
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Pipeline Opps
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.pipeline_opportunities_quantity}
                    onChange={(e) => {
                      setEditManuallyEdited((p) => ({
                        ...p,
                        pipeline_opportunities_quantity: true
                      }));
                      setEditForm((p) => ({
                        ...p,
                        pipeline_opportunities_quantity: Math.max(
                          0,
                          Math.round(Number(e.target.value || 0))
                        )
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    VE-Business Case
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.ve_business_case_quantity}
                    onChange={(e) => {
                      setEditManuallyEdited((p) => ({ ...p, ve_business_case_quantity: true }));
                      setEditForm((p) => ({
                        ...p,
                        ve_business_case_quantity: Math.max(
                          0,
                          Math.round(Number(e.target.value || 0))
                        )
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                  <span className="text-[9px] text-text-secondary mt-0.5 block">
                    — / {editForm.ve_business_case_quantity.toLocaleString()} (Tracking Pending VE Storage)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                {ENGINE_OPTIONS.map((eng) => (
                  <label
                    key={eng.key}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl border border-border bg-bg-primary/50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={editForm.engine_entitlements[eng.key]}
                      onChange={(e) =>
                        setEditForm((p) => ({
                          ...p,
                          engine_entitlements: {
                            ...p.engine_entitlements,
                            [eng.key]: e.target.checked
                          }
                        }))
                      }
                      className="w-3.5 h-3.5 rounded border-border text-accent"
                    />
                    <span className="font-semibold text-text-primary">{eng.label}</span>
                  </label>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setEditingOrg(null)}
                  className="px-4 py-2 rounded-xl border border-border font-semibold text-text-secondary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-xl bg-accent text-black font-extrabold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Saving...' : 'Save Entitlements'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
