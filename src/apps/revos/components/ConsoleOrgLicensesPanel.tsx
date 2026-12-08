import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Sliders,
  Ticket,
  X
} from 'lucide-react';
import {
  allocateMemberLicenseBackend,
  getPlatformEntitlementConfigBackend,
  listOrganizationLicensesBackend,
  OrganizationLicenseMemberView,
  PlatformOrganizationSummary,
  revokeMemberLicenseBackend
} from '../services/uoamEntitlementService';
import type { OrganizationSubscriptionRecord } from '../types/uoam';

export const ConsoleOrgLicensesPanel: React.FC = () => {
  const [loadingOrgs, setLoadingOrgs] = useState(true);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [organizations, setOrganizations] = useState<PlatformOrganizationSummary[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [subscription, setSubscription] = useState<OrganizationSubscriptionRecord | null>(null);
  const [members, setMembers] = useState<OrganizationLicenseMemberView[]>([]);
  const [activeLicenseCount, setActiveLicenseCount] = useState(0);

  const loadOrganizations = useCallback(async () => {
    setLoadingOrgs(true);
    setError(null);
    try {
      const res = await getPlatformEntitlementConfigBackend();
      const orgs = res?.organizations || [];
      setOrganizations(orgs);
      if (orgs.length > 0 && !selectedOrgId) {
        const firstEnterprise = orgs.find((o) => o.org_type === 'Enterprise') || orgs[0];
        setSelectedOrgId(firstEnterprise.id);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load organizations.');
    } finally {
      setLoadingOrgs(false);
    }
  }, [selectedOrgId]);

  const loadLicensesForOrg = useCallback(async (orgId: string) => {
    if (!orgId) return;
    setLoadingMembers(true);
    setError(null);
    try {
      const res = await listOrganizationLicensesBackend(orgId);
      setSubscription(res.subscription);
      setMembers(res.members || []);
      setActiveLicenseCount(res.active_license_count || 0);
    } catch (err: any) {
      setError(err?.message || 'Unable to load organization seat allocations.');
      setMembers([]);
    } finally {
      setLoadingMembers(false);
    }
  }, []);

  useEffect(() => {
    loadOrganizations();
  }, [loadOrganizations]);

  useEffect(() => {
    if (selectedOrgId) {
      loadLicensesForOrg(selectedOrgId);
    }
  }, [selectedOrgId, loadLicensesForOrg]);

  const handleToggleLicense = async (member: OrganizationLicenseMemberView) => {
    if (!selectedOrgId) return;
    const hasSeat = member.license_allocation?.status === 'active';
    setBusyMemberId(member.id);
    setError(null);
    setNotice(null);
    try {
      if (hasSeat) {
        await revokeMemberLicenseBackend({
          organizationId: selectedOrgId,
          membershipId: member.id
        });
        setNotice(`Revoked seat license from ${member.full_name || member.email}.`);
      } else {
        await allocateMemberLicenseBackend({
          organizationId: selectedOrgId,
          membershipId: member.id
        });
        setNotice(`Allocated seat license to ${member.full_name || member.email}.`);
      }
      await loadLicensesForOrg(selectedOrgId);
    } catch (err: any) {
      setError(err?.message || 'Unable to update member license.');
    } finally {
      setBusyMemberId(null);
    }
  };

  const purchased = subscription?.purchased_licenses ?? 1;

  return (
    <div className="space-y-6">
      <div className="p-5 sm:p-6 rounded-2xl border border-border bg-bg-surface shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/25 text-accent flex items-center justify-center shrink-0">
            <Sliders size={20} />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black uppercase tracking-wider text-text-primary">
              Licenses &amp; Quotas
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Inspect purchased seat capacity and allocate or revoke organization member licenses.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => selectedOrgId && loadLicensesForOrg(selectedOrgId)}
          disabled={loadingOrgs || loadingMembers}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-bold text-text-secondary hover:text-text-primary cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw size={14} className={loadingMembers ? 'animate-spin' : ''} />
          <span>Sync Seats</span>
        </button>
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

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1.5">
          <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary">
            Target Organization
          </label>
          <select
            value={selectedOrgId}
            onChange={(e) => setSelectedOrgId(e.target.value)}
            disabled={loadingOrgs}
            className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs font-bold text-text-primary"
          >
            {organizations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.org_type})
              </option>
            ))}
          </select>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-bg-surface">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary block">
            Seat Allocation
          </span>
          <div className="text-xl font-black font-mono tabular-nums text-text-primary mt-1">
            {activeLicenseCount} / {purchased} seats
          </div>
          <div className="text-[11px] text-text-secondary font-mono mt-0.5">
            {subscription?.plan_name || 'Standard'} ({subscription?.status || 'active'})
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-bg-surface">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary block">
            Org AI Credit Pool
          </span>
          <div className="text-xl font-black font-mono tabular-nums text-text-primary mt-1">
            {subscription
              ? `${subscription.org_ai_credits_used.toLocaleString()} / ${subscription.org_ai_credit_pool.toLocaleString()}`
              : '—'}
          </div>
          <div className="text-[11px] text-text-secondary font-mono mt-0.5">
            RPM {subscription?.org_rpm_limit ?? 15} · RPD {subscription?.org_rpd_limit ?? 1500}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-bg-surface overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-border bg-bg-primary/50 text-[10px] font-mono uppercase tracking-wider text-text-secondary">
              <th className="p-3.5">Member</th>
              <th className="p-3.5">Membership Role</th>
              <th className="p-3.5">Member Status</th>
              <th className="p-3.5">Seat Status</th>
              <th className="p-3.5 text-right">License Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {loadingMembers ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-text-secondary">
                  <Loader2 className="h-5 w-5 animate-spin text-accent mx-auto mb-2" />
                  <span>Loading seat allocations...</span>
                </td>
              </tr>
            ) : members.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-text-secondary">
                  No members found in this organization.
                </td>
              </tr>
            ) : (
              members.map((m) => {
                const hasSeat = m.license_allocation?.status === 'active';
                return (
                  <tr key={m.id} className="hover:bg-bg-primary/35">
                    <td className="p-3.5">
                      <div className="font-bold text-text-primary">
                        {m.full_name || m.email || m.user_id}
                      </div>
                      <div className="text-[11px] text-text-secondary">{m.email}</div>
                    </td>
                    <td className="p-3.5 font-mono uppercase text-[11px]">{m.membership_role}</td>
                    <td className="p-3.5 font-mono uppercase text-[11px]">{m.status}</td>
                    <td className="p-3.5 font-mono font-bold text-[11px]">
                      <span className={hasSeat ? 'text-emerald-400' : 'text-text-secondary'}>
                        {hasSeat ? 'Active Seat' : 'Unassigned'}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      <button
                        type="button"
                        disabled={busyMemberId === m.id || m.status !== 'active'}
                        onClick={() => handleToggleLicense(m)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer disabled:opacity-40 ${
                          hasSeat
                            ? 'border-red-500/30 text-red-400 hover:bg-red-500/10'
                            : 'border-accent/40 text-accent hover:bg-accent/10'
                        }`}
                      >
                        {busyMemberId === m.id ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Ticket size={13} />
                        )}
                        <span>{hasSeat ? 'Revoke Seat' : 'Allocate Seat'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
