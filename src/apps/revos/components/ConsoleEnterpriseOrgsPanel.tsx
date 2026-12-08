import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Edit,
  Loader2,
  Plus,
  RefreshCw,
  Sliders,
  X
} from 'lucide-react';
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
  { key: 'revenue_intelligence', label: 'Revenue Intelligence' }
];

const DEFAULT_ENGINES: Record<EngineEntitlementKey, boolean> = {
  gtmos: true,
  lead_qualification: true,
  pipeline_assessment: true,
  revenue_intelligence: true
};

export const ConsoleEnterpriseOrgsPanel: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [organizations, setOrganizations] = useState<PlatformOrganizationSummary[]>([]);
  const [settingsForm, setSettingsForm] = useState({
    default_expiration_retention_days: 90,
    enterprise_custom_retention_enabled: true,
    default_personal_rpm_limit: 15,
    default_personal_rpd_limit: 1500,
    default_personal_in_tpm_limit: 250000,
    default_personal_out_tpm_limit: 50000
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    admin_email: '',
    admin_full_name: '',
    admin_mode: 'invite' as 'create' | 'invite',
    admin_password: '',
    assign_as_owner: true,
    plan_code: 'enterprise_standard',
    plan_name: 'Enterprise Standard',
    purchased_licenses: 10,
    retention_days: 90,
    org_rpm_limit: 60,
    org_rpd_limit: 5000,
    org_in_tpm_limit: 1000000,
    org_out_tpm_limit: 250000,
    org_ai_credit_pool: 10000,
    engine_entitlements: { ...DEFAULT_ENGINES }
  });

  const [editingOrg, setEditingOrg] = useState<PlatformOrganizationSummary | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    status: 'active' as OrganizationLifecycleStatus,
    retention_days: 90,
    plan_code: 'enterprise_standard',
    plan_name: 'Enterprise Standard',
    subscription_status: 'active' as OrganizationSubscriptionRecord['status'],
    purchased_licenses: 10,
    org_rpm_limit: 60,
    org_rpd_limit: 5000,
    org_in_tpm_limit: 1000000,
    org_out_tpm_limit: 250000,
    org_ai_credit_pool: 10000,
    expires_at: '',
    engine_entitlements: { ...DEFAULT_ENGINES }
  });

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getPlatformEntitlementConfigBackend();
      const s: PlatformEntitlementSettings | undefined = res?.settings;
      if (s) {
        setSettingsForm({
          default_expiration_retention_days: Number(s.default_expiration_retention_days || 90),
          enterprise_custom_retention_enabled: Boolean(s.enterprise_custom_retention_enabled),
          default_personal_rpm_limit: Number(s.default_personal_rpm_limit || 15),
          default_personal_rpd_limit: Number(s.default_personal_rpd_limit || 1500),
          default_personal_in_tpm_limit: Number(s.default_personal_in_tpm_limit || 250000),
          default_personal_out_tpm_limit: Number(s.default_personal_out_tpm_limit || 50000)
        });
      }
      setOrganizations(res?.organizations || []);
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

  const handleCreateEnterpriseOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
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
        retention_days: Math.max(1, Number(createForm.retention_days || 90)),
        org_rpm_limit: Math.max(0, Number(createForm.org_rpm_limit || 0)),
        org_rpd_limit: Math.max(0, Number(createForm.org_rpd_limit || 0)),
        org_in_tpm_limit: Math.max(0, Number(createForm.org_in_tpm_limit || 0)),
        org_out_tpm_limit: Math.max(0, Number(createForm.org_out_tpm_limit || 0)),
        org_ai_credit_pool: Math.max(0, Number(createForm.org_ai_credit_pool || 0)),
        engine_entitlements: createForm.engine_entitlements,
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
    setEditingOrg(org);
    setEditForm({
      name: org.name,
      status: org.status,
      retention_days: Number(org.retention_days || 90),
      plan_code: org.subscription?.plan_code || 'enterprise_standard',
      plan_name: org.subscription?.plan_name || 'Enterprise Standard',
      subscription_status: org.subscription?.status || 'active',
      purchased_licenses: Number(org.subscription?.purchased_licenses || 1),
      org_rpm_limit: Number(org.subscription?.org_rpm_limit || 15),
      org_rpd_limit: Number(org.subscription?.org_rpd_limit || 1500),
      org_in_tpm_limit: Number(org.subscription?.org_in_tpm_limit || 250000),
      org_out_tpm_limit: Number(org.subscription?.org_out_tpm_limit || 50000),
      org_ai_credit_pool: Number(org.subscription?.org_ai_credit_pool || 1000),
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
        retention_days: Math.max(1, Number(editForm.retention_days || 90)),
        plan_code: editForm.plan_code.trim(),
        plan_name: editForm.plan_name.trim(),
        subscription_status: editForm.subscription_status,
        purchased_licenses: Math.max(1, Number(editForm.purchased_licenses || 1)),
        org_rpm_limit: Math.max(0, Number(editForm.org_rpm_limit || 0)),
        org_rpd_limit: Math.max(0, Number(editForm.org_rpd_limit || 0)),
        org_in_tpm_limit: Math.max(0, Number(editForm.org_in_tpm_limit || 0)),
        org_out_tpm_limit: Math.max(0, Number(editForm.org_out_tpm_limit || 0)),
        org_ai_credit_pool: Math.max(0, Number(editForm.org_ai_credit_pool || 0)),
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
              Provision Enterprise workspaces, configure retention windows, rate limits, and engine entitlements.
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
            onClick={() => setCreateOpen(true)}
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

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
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
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
              Personal IN-TPM
            </label>
            <input
              type="number"
              min={0}
              value={settingsForm.default_personal_in_tpm_limit}
              onChange={(e) =>
                setSettingsForm((p) => ({
                  ...p,
                  default_personal_in_tpm_limit: Math.max(0, Number(e.target.value || 0))
                }))
              }
              className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
              Personal OUT-TPM
            </label>
            <input
              type="number"
              min={0}
              value={settingsForm.default_personal_out_tpm_limit}
              onChange={(e) =>
                setSettingsForm((p) => ({
                  ...p,
                  default_personal_out_tpm_limit: Math.max(0, Number(e.target.value || 0))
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

      {/* Organizations Table */}
      <div className="rounded-2xl border border-border bg-bg-surface overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-border bg-bg-primary/50 text-[10px] font-mono uppercase tracking-wider text-text-secondary">
              <th className="p-3.5">Organization</th>
              <th className="p-3.5">Type</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5">Plan &amp; Seats</th>
              <th className="p-3.5">AI Pool</th>
              <th className="p-3.5">RPM / RPD</th>
              <th className="p-3.5 text-right">Configure</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {loading ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-text-secondary">
                  <Loader2 className="h-5 w-5 animate-spin text-accent mx-auto mb-2" />
                  <span>Loading organization directory...</span>
                </td>
              </tr>
            ) : organizations.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-text-secondary">
                  No organizations provisioned yet.
                </td>
              </tr>
            ) : (
              organizations.map((org) => (
                <tr key={org.id} className="hover:bg-bg-primary/35">
                  <td className="p-3.5">
                    <div className="font-bold text-text-primary">{org.name}</div>
                    <div className="text-[10px] font-mono text-text-secondary">
                      Retention: {org.retention_days}d
                    </div>
                  </td>
                  <td className="p-3.5 font-mono text-[11px]">{org.org_type}</td>
                  <td className="p-3.5 font-mono uppercase text-[11px]">
                    <span className={org.status === 'active' ? 'text-emerald-400' : 'text-amber-400'}>
                      {org.status}
                    </span>
                  </td>
                  <td className="p-3.5 font-mono tabular-nums">
                    <div>{org.subscription?.plan_name || 'Standard'}</div>
                    <div className="text-[10px] text-text-secondary">
                      {org.active_license_count} / {org.subscription?.purchased_licenses ?? 1} seats
                    </div>
                  </td>
                  <td className="p-3.5 font-mono tabular-nums">
                    {org.subscription
                      ? `${org.subscription.org_ai_credits_used.toLocaleString()} / ${org.subscription.org_ai_credit_pool.toLocaleString()}`
                      : '—'}
                  </td>
                  <td className="p-3.5 font-mono tabular-nums">
                    {org.subscription
                      ? `${org.subscription.org_rpm_limit} / ${org.subscription.org_rpd_limit}`
                      : '—'}
                  </td>
                  <td className="p-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => openEditOrg(org)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-text-secondary hover:text-accent hover:border-accent/40 cursor-pointer"
                    >
                      <Edit size={13} />
                      <span>Entitlements</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* CREATE ENTERPRISE ORG MODAL */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-border bg-bg-surface shadow-2xl p-6 max-h-[90vh] overflow-y-auto space-y-4"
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
                    onChange={(e) => setCreateForm((p) => ({ ...p, admin_full_name: e.target.value }))}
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

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Seats
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={createForm.purchased_licenses}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, purchased_licenses: Number(e.target.value || 1) }))
                    }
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
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, org_ai_credit_pool: Number(e.target.value || 0) }))
                    }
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
                      setCreateForm((p) => ({ ...p, org_rpm_limit: Number(e.target.value || 0) }))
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
                      setCreateForm((p) => ({ ...p, org_rpd_limit: Number(e.target.value || 0) }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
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
                      checked={createForm.engine_entitlements[eng.key]}
                      onChange={(e) =>
                        setCreateForm((p) => ({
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
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border font-semibold text-text-secondary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-xl bg-accent text-black font-extrabold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Provisioning...' : 'Create Organization'}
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
            className="w-full max-w-xl rounded-2xl border border-border bg-bg-surface shadow-2xl p-6 max-h-[90vh] overflow-y-auto space-y-4"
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
                    Retention Days
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editForm.retention_days}
                    onChange={(e) =>
                      setEditForm((p) => ({ ...p, retention_days: Number(e.target.value || 90) }))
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
                    onChange={(e) =>
                      setEditForm((p) => ({
                        ...p,
                        purchased_licenses: Number(e.target.value || 1)
                      }))
                    }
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

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    AI Pool
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.org_ai_credit_pool}
                    onChange={(e) =>
                      setEditForm((p) => ({
                        ...p,
                        org_ai_credit_pool: Number(e.target.value || 0)
                      }))
                    }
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
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    IN-TPM
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.org_in_tpm_limit}
                    onChange={(e) =>
                      setEditForm((p) => ({ ...p, org_in_tpm_limit: Number(e.target.value || 0) }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    OUT-TPM
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editForm.org_out_tpm_limit}
                    onChange={(e) =>
                      setEditForm((p) => ({ ...p, org_out_tpm_limit: Number(e.target.value || 0) }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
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
