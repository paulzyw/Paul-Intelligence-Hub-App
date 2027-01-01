import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Check,
  ChevronDown,
  Loader2,
  Mail,
  Maximize2,
  Minimize2,
  Settings,
  User,
  X
} from 'lucide-react';
import { useRevOS } from '../context/RevOSContext';
import {
  acceptOrganizationInvitationBackend,
  listMyPendingInvitationsBackend
} from '../services/uoamAdminService';
import { useAuth } from '../../../hooks/useAuth';
import { BackendUserAvatar } from './BackendUserAvatar';
import type { OrganizationInvitationRecord } from '../types/uoam';
import { useRevOSWorkspaceFullWidth } from '../hooks/useRevOSWorkspaceFullWidth';

const ROLE_DISPLAY_MAP: Record<string, string> = {
  org_owner: 'Org Owner',
  org_admin: 'Org Admin',
  dept_admin: 'Dept Admin',
  manager: 'Manager',
  member: 'Member'
};

export const OrgSwitcherBar: React.FC = () => {
  const {
    org,
    availableOrganizations,
    activeMembership,
    orgRoleKeys,
    subscription,
    licenseAllocated,
    switchOrganization,
    refreshProfile
  } = useRevOS();
  const { user } = useAuth();
  const { isFullWidth, toggleFullWidth } = useRevOSWorkspaceFullWidth();

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switchingOrgId, setSwitchingOrgId] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);

  const [invitations, setInvitations] = useState<OrganizationInvitationRecord[]>([]);
  const [invitesDrawerOpen, setInvitesDrawerOpen] = useState(false);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [acceptingInviteId, setAcceptingInviteId] = useState<string | null>(null);
  const [inviteMessage, setInviteMessage] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);

  const loadPendingInvitations = async () => {
    setLoadingInvites(true);
    try {
      const res = await listMyPendingInvitationsBackend();
      setInvitations(Array.isArray(res?.invitations) ? res.invitations : []);
    } catch {
      // Keep UI clean if invitations endpoint isn't available yet
    } finally {
      setLoadingInvites(false);
    }
  };

  useEffect(() => {
    loadPendingInvitations();
  }, [org?.id]);

  useEffect(() => {
    if (!switcherOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSwitcherOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [switcherOpen]);

  const handleSelectOrg = async (targetOrgId: string) => {
    if (targetOrgId === org?.id) {
      setSwitcherOpen(false);
      return;
    }
    setSwitchingOrgId(targetOrgId);
    setSwitchError(null);
    try {
      await switchOrganization(targetOrgId);
      setSwitcherOpen(false);
    } catch (err: any) {
      setSwitchError(err?.message || 'Unable to switch workspace.');
    } finally {
      setSwitchingOrgId(null);
    }
  };

  const handleAcceptInvite = async (invitation: OrganizationInvitationRecord) => {
    setAcceptingInviteId(invitation.id);
    setInviteMessage(null);
    setSwitchError(null);
    try {
      const res = await acceptOrganizationInvitationBackend({ invitation_id: invitation.id });
      await refreshProfile();
      await loadPendingInvitations();
      if (res?.organization_id) {
        await switchOrganization(res.organization_id);
      }
      setInvitesDrawerOpen(false);
      setInviteMessage(`Joined ${invitation.organization?.name || 'organization'} workspace.`);
    } catch (err: any) {
      setSwitchError(err?.message || 'Unable to accept organization invitation.');
    } finally {
      setAcceptingInviteId(null);
    }
  };

  if (!org && availableOrganizations.length === 0 && invitations.length === 0) {
    return null;
  }

  const primaryRoleKey = orgRoleKeys[0] || activeMembership?.membership_role || 'member';
  const primaryRoleLabel = ROLE_DISPLAY_MAP[primaryRoleKey] || primaryRoleKey;
  const isEnterprise = org?.org_type === 'Enterprise';
  const canSwitch = availableOrganizations.length > 1;

  return (
    <>
      <div className="border-b border-border/80 bg-bg-primary/65 backdrop-blur-sm px-4 sm:px-6 md:pr-8 py-2.5 flex flex-wrap items-center justify-between gap-3 relative z-30">
        <div className="flex items-center gap-3 min-w-0 flex-wrap">
          <BackendUserAvatar
            userId={user?.id}
            fallbackName={user?.user_metadata?.full_name}
            fallbackEmail={user?.email}
            sizeClass="w-8 h-8"
            textSizeClass="text-xs"
          />
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => canSwitch && setSwitcherOpen((prev) => !prev)}
              disabled={!canSwitch && !switchingOrgId}
              aria-expanded={switcherOpen}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                canSwitch
                  ? 'border-border bg-bg-surface hover:border-accent/45 text-text-primary cursor-pointer'
                  : 'border-border/70 bg-bg-surface/70 text-text-primary cursor-default'
              }`}
            >
              {isEnterprise ? (
                <Building2 className="h-3.5 w-3.5 text-accent shrink-0" />
              ) : (
                <User className="h-3.5 w-3.5 text-accent shrink-0" />
              )}
              <span className="text-[10px] font-mono uppercase tracking-wider text-text-secondary">
                {isEnterprise ? 'Enterprise' : 'Personal'}
              </span>
              <span className="text-border">·</span>
              <span className="truncate max-w-[180px] sm:max-w-[260px]">
                {org?.name || 'Workspace'}
              </span>
              {switchingOrgId ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent shrink-0" />
              ) : canSwitch ? (
                <ChevronDown
                  className={`h-3.5 w-3.5 text-text-secondary transition-transform ${
                    switcherOpen ? 'rotate-180' : ''
                  }`}
                />
              ) : null}
            </button>

            {switcherOpen && canSwitch && (
              <div className="absolute left-0 mt-2 w-72 sm:w-80 rounded-2xl border border-border bg-bg-surface shadow-2xl p-2 z-50">
                <div className="px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary">
                  Switch Organization Workspace
                </div>
                <div className="space-y-1 max-h-64 overflow-y-auto">
                  {availableOrganizations.map((item) => {
                    const active = item.id === org?.id;
                    const busy = switchingOrgId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={Boolean(switchingOrgId)}
                        onClick={() => handleSelectOrg(item.id)}
                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-accent/15 border border-accent/30 text-text-primary'
                            : 'hover:bg-bg-primary text-text-primary border border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {item.org_type === 'Enterprise' ? (
                            <Building2 className="h-4 w-4 text-accent shrink-0" />
                          ) : (
                            <User className="h-4 w-4 text-text-secondary shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{item.name}</div>
                            <div className="text-[10px] font-mono text-text-secondary">
                              {item.org_type} · {item.membership_role} · {item.status}
                            </div>
                          </div>
                        </div>
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-accent shrink-0" />
                        ) : active ? (
                          <Check className="h-3.5 w-3.5 text-accent shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px] font-mono text-text-secondary">
            <span>Role:</span>
            <span className="font-bold text-text-primary">{primaryRoleLabel}</span>
            {isEnterprise && (
              <>
                <span className="text-border">·</span>
                <span className={licenseAllocated ? 'text-emerald-500 font-semibold' : 'text-amber-500 font-semibold'}>
                  {licenseAllocated ? 'Seat Active' : 'No Seat Allocated'}
                </span>
              </>
            )}
            {isEnterprise && subscription && (
              <>
                <span className="hidden sm:inline text-border">·</span>
                <span className="hidden sm:inline tabular-nums">
                  {subscription.plan_name} ({subscription.org_ai_credits_used}/{subscription.org_ai_credit_pool} AI credits)
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {switchError && (
            <span className="text-[11px] text-red-400 font-medium">{switchError}</span>
          )}
          {inviteMessage && (
            <span className="text-[11px] text-emerald-400 font-medium">{inviteMessage}</span>
          )}
          {invitations.length > 0 && (
            <button
              type="button"
              onClick={() => setInvitesDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-accent/40 bg-accent/10 text-accent text-xs font-bold hover:bg-accent/20 transition-colors cursor-pointer"
            >
              <Mail className="h-3.5 w-3.5" />
              <span className="tabular-nums">
                {invitations.length} Pending Invite{invitations.length === 1 ? '' : 's'}
              </span>
            </button>
          )}
          <Link
            to="/product/revos/settings"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-border bg-bg-surface text-text-secondary hover:text-text-primary hover:border-accent/40 text-xs font-semibold transition-colors"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Workspace Settings</span>
          </Link>
          <button
            type="button"
            onClick={toggleFullWidth}
            className={`p-2 rounded-lg border transition-all cursor-pointer shadow-sm flex items-center justify-center shrink-0 ${
              isFullWidth
                ? 'border-accent bg-accent/15 text-accent shadow-accent/10'
                : 'border-border text-text-secondary hover:text-accent hover:border-accent/40 hover:bg-accent/5'
            }`}
            title={isFullWidth ? 'Collapse to standard width' : 'Expand to full screen width'}
            aria-label={isFullWidth ? 'Switch to standard width' : 'Switch to full width'}
          >
            {isFullWidth ? (
              <Minimize2 size={15} className="text-accent shrink-0" />
            ) : (
              <Maximize2 size={15} className="text-accent shrink-0" />
            )}
          </button>
        </div>
      </div>

      {invitesDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          onClick={() => setInvitesDrawerOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-border bg-bg-surface shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-accent" />
                <h3 className="text-sm font-bold text-text-primary">
                  Pending Organization Invitations
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInvitesDrawerOpen(false)}
                className="p-1 rounded-lg text-text-secondary hover:text-text-primary cursor-pointer"
                aria-label="Close invitations modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 max-h-[65vh] overflow-y-auto">
              {loadingInvites ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-text-secondary">
                  <Loader2 className="h-4 w-4 animate-spin text-accent" />
                  <span>Loading invitations...</span>
                </div>
              ) : invitations.length === 0 ? (
                <p className="text-xs text-text-secondary text-center py-6">
                  No pending organization invitations found.
                </p>
              ) : (
                invitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-4 rounded-xl border border-border bg-bg-primary/60 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-text-primary truncate">
                        {inv.organization?.name || 'Enterprise Organization'}
                      </div>
                      <div className="text-[11px] text-text-secondary font-mono mt-0.5">
                        Role: {ROLE_DISPLAY_MAP[inv.role_key] || inv.role_key}
                        {inv.job_title ? ` · ${inv.job_title}` : ''}
                      </div>
                      <div className="text-[10px] text-text-secondary mt-1">
                        Expires {new Date(inv.expires_at).toLocaleDateString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={acceptingInviteId === inv.id}
                      onClick={() => handleAcceptInvite(inv)}
                      className="px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 disabled:opacity-50 shrink-0 cursor-pointer inline-flex items-center gap-1.5"
                    >
                      {acceptingInviteId === inv.id && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>Accept & Switch</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
