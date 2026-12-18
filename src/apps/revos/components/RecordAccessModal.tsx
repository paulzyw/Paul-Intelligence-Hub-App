import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCircle2,
  Loader2,
  Share2,
  Trash2,
  UserPlus,
  X
} from 'lucide-react';
import { useRevOS } from '../context/RevOSContext';
import {
  listOrganizationMembersBackend,
  listRecordSharesBackend,
  reassignRecordOwnerBackend,
  revokeRecordShareBackend,
  shareBusinessRecordBackend
} from '../services/uoamAdminService';
import type {
  OrganizationMemberDetailView,
  RecordAccessShareDetail,
  RecordShareResourceType
} from '../types/uoam';

export interface RecordAccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: string;
  resourceType: RecordShareResourceType;
  resourceId: string;
  recordTitle: string;
  onReassigned?: () => void;
}

const RESOURCE_LABELS: Record<RecordShareResourceType, string> = {
  gtmos_strategy: 'GTM Strategy',
  mql_campaign: 'MQL Campaign',
  mql_lead: 'Lead Record',
  opportunity: 'Opportunity',
  pipeline_opportunity: 'Pipeline Opportunity',
  ri_analysis_run: 'Revenue Intelligence Run',
  ve_project: 'Value Engineering Project'
};

export const RecordAccessModal: React.FC<RecordAccessModalProps> = ({
  isOpen,
  onClose,
  organizationId,
  resourceType,
  resourceId,
  recordTitle,
  onReassigned
}) => {
  const { hasOrgPermission, activeMembership } = useRevOS();
  const canShare = hasOrgPermission('revenue_record.share');
  const canReassign = hasOrgPermission('revenue_record.reassign');

  const [activeTab, setActiveTab] = useState<'share' | 'reassign'>(
    canShare ? 'share' : 'reassign'
  );
  const [members, setMembers] = useState<OrganizationMemberDetailView[]>([]);
  const [shares, setShares] = useState<RecordAccessShareDetail[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [shareMemberId, setShareMemberId] = useState('');
  const [accessLevel, setAccessLevel] = useState<'view' | 'edit'>('view');
  const [reassignMemberId, setReassignMemberId] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(canShare ? 'share' : 'reassign');
    setError(null);
    setNotice(null);
    setShareMemberId('');
    setReassignMemberId('');
  }, [isOpen, canShare, resourceId]);

  const loadAccessData = async () => {
    if (!isOpen || !organizationId || !resourceId) return;
    setLoading(true);
    setError(null);
    try {
      const [membersRes, sharesRes] = await Promise.all([
        listOrganizationMembersBackend({
          organization_id: organizationId,
          status: 'active',
          page_size: 200
        }),
        canShare
          ? listRecordSharesBackend({
              organization_id: organizationId,
              resource_type: resourceType,
              resource_id: resourceId
            })
          : Promise.resolve({ status: 'ok', shares: [] })
      ]);
      const activeMembers = (membersRes?.members || []).filter((m) => m.status === 'active');
      setMembers(activeMembers);
      setShares(sharesRes?.shares || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load organization members and access grants.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadAccessData();
    }
  }, [isOpen, organizationId, resourceType, resourceId]);

  if (!isOpen) return null;

  const handleGrantShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shareMemberId) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await shareBusinessRecordBackend({
        organization_id: organizationId,
        resource_type: resourceType,
        resource_id: resourceId,
        target_membership_id: shareMemberId,
        access_level: accessLevel
      });
      setNotice('Collaborator access granted.');
      setShareMemberId('');
      await loadAccessData();
    } catch (err: any) {
      setError(err?.message || 'Unable to grant access.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeShare = async (targetMembershipId: string) => {
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await revokeRecordShareBackend({
        organization_id: organizationId,
        resource_type: resourceType,
        resource_id: resourceId,
        target_membership_id: targetMembershipId
      });
      setNotice('Collaborator access revoked.');
      await loadAccessData();
    } catch (err: any) {
      setError(err?.message || 'Unable to revoke share.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReassignOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignMemberId) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await reassignRecordOwnerBackend({
        organization_id: organizationId,
        resource_type: resourceType,
        resource_id: resourceId,
        new_owner_membership_id: reassignMemberId
      });
      setNotice('Record ownership reassigned.');
      setReassignMemberId('');
      onReassigned?.();
      await loadAccessData();
    } catch (err: any) {
      setError(err?.message || 'Unable to reassign ownership.');
    } finally {
      setSubmitting(false);
    }
  };

  const eligibleShareTargets = members.filter((m) => m.id !== activeMembership?.id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-border bg-bg-surface shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="min-w-0 pr-3">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-accent">
              {RESOURCE_LABELS[resourceType]}
            </div>
            <h3 className="text-sm font-bold text-text-primary truncate">{recordTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary cursor-pointer"
            aria-label="Close access modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {(canShare || canReassign) && (
          <div className="flex border-b border-border px-5 pt-3 gap-2">
            {canShare && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('share');
                  setError(null);
                  setNotice(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'share'
                    ? 'border-accent text-accent'
                    : 'border-transparent text-text-secondary hover:text-text-primary'
                }`}
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share Access</span>
              </button>
            )}
            {canReassign && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('reassign');
                  setError(null);
                  setNotice(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'reassign'
                    ? 'border-accent text-accent'
                    : 'border-transparent text-text-secondary hover:text-text-primary'
                }`}
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                <span>Reassign Owner</span>
              </button>
            )}
          </div>
        )}

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 text-xs flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {loading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-text-secondary">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              <span>Loading organization directory...</span>
            </div>
          ) : !canShare && !canReassign ? (
            <p className="text-xs text-text-secondary py-4">
              Your current organization role does not permit sharing or reassigning this record.
            </p>
          ) : activeTab === 'share' && canShare ? (
            <div className="space-y-4">
              <form onSubmit={handleGrantShare} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    value={shareMemberId}
                    onChange={(e) => setShareMemberId(e.target.value)}
                    required
                    className="sm:col-span-2 px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  >
                    <option value="">Select active org member...</option>
                    {eligibleShareTargets.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name || m.email || m.id}
                        {m.organizational_unit_name ? ` (${m.organizational_unit_name})` : ''}
                      </option>
                    ))}
                  </select>
                  <select
                    value={accessLevel}
                    onChange={(e) =>
                      setAccessLevel(e.target.value === 'edit' ? 'edit' : 'view')
                    }
                    className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  >
                    <option value="view">View Only</option>
                    <option value="edit">Can Edit</option>
                  </select>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting || !shareMemberId}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <UserPlus className="h-3.5 w-3.5" />
                    )}
                    <span>Grant Access</span>
                  </button>
                </div>
              </form>

              <div className="border-t border-border/70 pt-3 space-y-2">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary">
                  Explicit Collaborators ({shares.length})
                </div>
                {shares.length === 0 ? (
                  <p className="text-xs text-text-secondary py-2">
                    No explicit shares granted for this record yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {shares.map((s) => (
                      <div
                        key={s.id}
                        className="p-3 rounded-xl border border-border bg-bg-primary/50 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-text-primary truncate">
                            {s.target_member?.full_name ||
                              s.target_member?.email ||
                              s.target_membership_id}
                          </div>
                          <div className="text-[11px] text-text-secondary font-mono">
                            Access: {s.access_level.toUpperCase()}
                            {s.target_member?.email ? ` · ${s.target_member.email}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleRevokeShare(s.target_membership_id)}
                          className="p-1.5 rounded-lg border border-red-500/25 text-red-400 hover:bg-red-500/10 disabled:opacity-50 cursor-pointer"
                          title="Revoke access"
                          aria-label="Revoke share"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleReassignOwner} className="space-y-4">
              <div className="p-3 rounded-xl border border-border bg-bg-primary/40 text-xs text-text-secondary leading-relaxed">
                Reassigning transfers active ownership (<code className="font-mono">owner_membership_id</code>) and organizational unit placement while keeping historical creator attribution untouched.
              </div>
              <div className="space-y-1.5">
                <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary">
                  New Record Owner
                </label>
                <select
                  value={reassignMemberId}
                  onChange={(e) => setReassignMemberId(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                >
                  <option value="">Select active org member...</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name || m.email || m.id}
                      {m.organizational_unit_name ? ` (${m.organizational_unit_name})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting || !reassignMemberId}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                  )}
                  <span>Confirm Reassignment</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
