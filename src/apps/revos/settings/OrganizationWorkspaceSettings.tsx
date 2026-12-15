import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRightLeft,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit,
  FolderTree,
  Layers,
  Loader2,
  Mail,
  Network,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Shield,
  Sliders,
  Sparkles,
  Ticket,
  Trash2,
  User,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { UserAvatarSettingsTab } from './components/UserAvatarSettingsTab';
import { useAuth } from '../../../hooks/useAuth';
import {
  CANONICAL_FEATURE_CATALOG,
  FeatureCatalogItem,
  FeatureCategory
} from '../services/authAdminService';
import { useRevOS } from '../context/RevOSContext';
import {
  fetchMyGeminiUsageSnapshot,
  formatAiCreditCount,
  GeminiUsageSnapshot
} from '../dashboard/services/geminiUsageService';
import {
  acceptOrganizationInvitationBackend,
  archiveOrganizationUnitBackend,
  assignMembershipRoleBackend,
  assignReportingManagerBackend,
  createOrganizationUnitBackend,
  getOrganizationDetailsBackend,
  getOrganizationHierarchyBackend,
  getReportingHierarchyBackend,
  inviteOrganizationMemberBackend,
  listMyPendingInvitationsBackend,
  listOrganizationAuditEventsBackend,
  listOrganizationInvitationsBackend,
  listOrganizationMembersBackend,
  moveOrganizationUnitBackend,
  previewOrganizationUnitMoveBackend,
  previewReportingChangeBackend,
  removeReportingManagerBackend,
  revokeOrganizationInvitationBackend,
  setOrganizationLifecycleStatusBackend,
  setOrganizationMemberStatusBackend,
  transferOrganizationOwnershipBackend,
  updateOrganizationDetailsBackend,
  updateOrganizationMemberBackend,
  updateOrganizationUnitBackend
} from '../services/uoamAdminService';
import {
  allocateMemberLicenseBackend,
  revokeMemberLicenseBackend
} from '../services/uoamEntitlementService';
import type {
  OrganizationAuditEventRecord,
  OrganizationHierarchyUnitNode,
  OrganizationInvitationRecord,
  OrganizationMemberDetailView,
  OrganizationRecord,
  OrganizationRoleKey,
  OrganizationSubscriptionRecord,
  OrganizationUnitMovePreview,
  OrganizationUnitType,
  ReportingChangePreview,
  ReportingHierarchyNode
} from '../types/uoam';

type SettingsTabId = 'overview' | 'members' | 'hierarchy' | 'audit' | 'avatar';

const ROLE_OPTIONS: Array<{ value: OrganizationRoleKey; label: string }> = [
  { value: 'org_owner', label: 'Organization Owner' },
  { value: 'org_admin', label: 'Organization Admin' },
  { value: 'dept_admin', label: 'Department Admin' },
  { value: 'manager', label: 'Manager' },
  { value: 'member', label: 'Member' }
];

const UNIT_TYPE_OPTIONS: Array<{ value: OrganizationUnitType; label: string }> = [
  { value: 'business_unit', label: 'Business Unit' },
  { value: 'division', label: 'Division' },
  { value: 'department', label: 'Department' },
  { value: 'team', label: 'Team' },
  { value: 'region', label: 'Region' }
];

const FEATURE_CATEGORIES: Array<{
  key: FeatureCategory;
  label: string;
  icon: React.FC<{ size?: number; className?: string }>;
}> = [
  { key: 'Functional Engine', label: 'Functional Engines', icon: Layers },
  { key: 'Advanced Engine', label: 'Advanced Engines', icon: Sparkles },
  { key: 'Advanced Feature', label: 'Advanced Features', icon: Sliders },
  { key: 'Platform Admin', label: 'Platform Administration', icon: Shield }
];

export const OrganizationWorkspaceSettings: React.FC = () => {
  const { hasEntitlement } = useAuth();
  const {
    profile,
    org,
    activeMembership,
    orgRoleKeys,
    subscription: contextSubscription,
    engineEntitlements,
    licenseAllocated,
    hasOrgPermission,
    refreshProfile,
    switchOrganization
  } = useRevOS();

  const canViewMembers = hasOrgPermission('membership.view');
  const canInviteMembers = hasOrgPermission('membership.invite');
  const canManageMembers = hasOrgPermission('membership.update') || hasOrgPermission('membership.suspend');
  const canAssignRoles = hasOrgPermission('role.assign');
  const canManageLicenses =
    hasOrgPermission('license.allocate') || hasOrgPermission('license.revoke');
  const canUpdateOrg = hasOrgPermission('organization.update');
  const canSuspendOrg = hasOrgPermission('organization.suspend');
  const canCloseOrg = hasOrgPermission('organization.close');
  const canViewHierarchy =
    hasOrgPermission('organization_unit.view') || hasOrgPermission('reporting.view');
  const canManageUnits =
    hasOrgPermission('organization_unit.create') ||
    hasOrgPermission('organization_unit.update') ||
    hasOrgPermission('organization_unit.move') ||
    hasOrgPermission('organization_unit.archive');
  const canManageReporting = hasOrgPermission('reporting.assign');
  const canViewAudit = hasOrgPermission('audit.view');
  const isOrgOwner = orgRoleKeys.includes('org_owner');

  const [activeTab, setActiveTab] = useState<SettingsTabId>('overview');
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Overview state
  const [orgDetail, setOrgDetail] = useState<OrganizationRecord | null>(null);
  const [subscription, setSubscription] = useState<OrganizationSubscriptionRecord | null>(
    contextSubscription
  );
  const [activeMemberCount, setActiveMemberCount] = useState(0);
  const [activeUnitCount, setActiveUnitCount] = useState(0);
  const [myPendingInvites, setMyPendingInvites] = useState<OrganizationInvitationRecord[]>([]);
  const [usageSnapshot, setUsageSnapshot] = useState<GeminiUsageSnapshot | null>(null);
  const [expandedFeatureCategories, setExpandedFeatureCategories] = useState<Record<string, boolean>>({});
  const [orgForm, setOrgForm] = useState({
    name: '',
    industry: '',
    country: '',
    region: '',
    website: '',
    description: ''
  });

  const entitledFeatureGroups = useMemo(() => {
    const isFeatureEntitledInWorkspace = (feat: FeatureCatalogItem): boolean => {
      if (!hasEntitlement(feat.id)) return false;
      const key = feat.feature_key;
      if (key in engineEntitlements && engineEntitlements[key] === false) return false;
      if (key.startsWith('gtmos.') && engineEntitlements.gtmos === false) return false;
      if (key.startsWith('lead.') && engineEntitlements.lead_qualification === false) return false;
      if (key.startsWith('pipe.') && engineEntitlements.pipeline_assessment === false) return false;
      return true;
    };

    return FEATURE_CATEGORIES.map((cat) => {
      const items = CANONICAL_FEATURE_CATALOG.filter(
        (feat) => feat.category === cat.key && isFeatureEntitledInWorkspace(feat)
      );
      return { ...cat, items };
    }).filter((group) => group.items.length > 0);
  }, [hasEntitlement, engineEntitlements]);

  const toggleFeatureCategory = (categoryKey: string) => {
    setExpandedFeatureCategories((prev) => ({
      ...prev,
      [categoryKey]: !prev[categoryKey]
    }));
  };

  // Members & Invitations state
  const [members, setMembers] = useState<OrganizationMemberDetailView[]>([]);
  const [orgInvitations, setOrgInvitations] = useState<OrganizationInvitationRecord[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    email: '',
    role_key: 'member' as OrganizationRoleKey,
    organizational_unit_id: '',
    manager_membership_id: '',
    job_title: '',
    allocate_seat_license: true
  });
  const [editingMember, setEditingMember] = useState<OrganizationMemberDetailView | null>(null);
  const [editMemberForm, setEditMemberForm] = useState({
    job_title: '',
    organizational_unit_id: '',
    role_key: 'member' as OrganizationRoleKey
  });
  const [transferTargetId, setTransferTargetId] = useState('');
  const [transferModalOpen, setTransferModalOpen] = useState(false);

  // Units & Reporting state
  const [units, setUnits] = useState<OrganizationHierarchyUnitNode[]>([]);
  const [reportingNodes, setReportingNodes] = useState<ReportingHierarchyNode[]>([]);
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<OrganizationHierarchyUnitNode | null>(null);
  const [unitForm, setUnitForm] = useState({
    name: '',
    unit_type: 'department' as OrganizationUnitType,
    parent_unit_id: '',
    description: '',
    manager_membership_id: ''
  });
  const [movingUnit, setMovingUnit] = useState<OrganizationHierarchyUnitNode | null>(null);
  const [moveTargetParentId, setMoveTargetParentId] = useState<string>('');
  const [movePreview, setMovePreview] = useState<OrganizationUnitMovePreview | null>(null);

  const [reportingMemberId, setReportingMemberId] = useState('');
  const [reportingManagerId, setReportingManagerId] = useState('');
  const [reportingPreview, setReportingPreview] = useState<ReportingChangePreview | null>(null);

  // Audit Log state
  const [auditEvents, setAuditEvents] = useState<OrganizationAuditEventRecord[]>([]);
  const [auditFilter, setAuditFilter] = useState('');

  const orgId = org?.id || '';

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [invRes, detailRes, snapRes] = await Promise.all([
        listMyPendingInvitationsBackend().catch(() => ({ status: 'ok', invitations: [] })),
        orgId ? getOrganizationDetailsBackend(orgId) : Promise.resolve(null),
        fetchMyGeminiUsageSnapshot(profile?.id ?? null, new Date(), orgId || null).catch(
          () => null
        )
      ]);
      setMyPendingInvites(invRes?.invitations || []);
      if (snapRes) {
        setUsageSnapshot(snapRes);
      }
      if (detailRes?.organization) {
        setOrgDetail(detailRes.organization);
        setSubscription(detailRes.subscription);
        setActiveMemberCount(detailRes.active_member_count || 0);
        setActiveUnitCount(detailRes.active_unit_count || 0);
        setOrgForm({
          name: detailRes.organization.name || '',
          industry: detailRes.organization.industry || '',
          country: detailRes.organization.country || '',
          region: detailRes.organization.region || '',
          website: detailRes.organization.website || '',
          description: detailRes.organization.description || ''
        });
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load workspace overview.');
    } finally {
      setLoading(false);
    }
  }, [orgId, profile?.id]);

  const loadMembersAndInvites = useCallback(async () => {
    if (!orgId || !canViewMembers) return;
    setLoading(true);
    setError(null);
    try {
      const [membersRes, invitesRes, hierarchyRes] = await Promise.all([
        listOrganizationMembersBackend({
          organization_id: orgId,
          search: memberSearch.trim() || undefined,
          page_size: 200
        }),
        canInviteMembers
          ? listOrganizationInvitationsBackend(orgId).catch(() => ({ status: 'ok', invitations: [] }))
          : Promise.resolve({ status: 'ok', invitations: [] }),
        getOrganizationHierarchyBackend({ organization_id: orgId }).catch(() => ({
          status: 'ok',
          units: []
        }))
      ]);
      setMembers(membersRes?.members || []);
      setOrgInvitations(invitesRes?.invitations || []);
      if (hierarchyRes?.units) setUnits(hierarchyRes.units);
    } catch (err: any) {
      setError(err?.message || 'Unable to load organization members.');
    } finally {
      setLoading(false);
    }
  }, [orgId, canViewMembers, canInviteMembers, memberSearch]);

  const loadHierarchyData = useCallback(async () => {
    if (!orgId || !canViewHierarchy) return;
    setLoading(true);
    setError(null);
    try {
      const [unitsRes, repRes, membersRes] = await Promise.all([
        getOrganizationHierarchyBackend({ organization_id: orgId }),
        getReportingHierarchyBackend({ organization_id: orgId }),
        canViewMembers
          ? listOrganizationMembersBackend({ organization_id: orgId, status: 'active', page_size: 200 })
          : Promise.resolve({ status: 'ok', members: [] })
      ]);
      setUnits(unitsRes?.units || []);
      setReportingNodes(repRes?.nodes || []);
      if (membersRes?.members) setMembers(membersRes.members);
    } catch (err: any) {
      setError(err?.message || 'Unable to load organization hierarchy.');
    } finally {
      setLoading(false);
    }
  }, [orgId, canViewHierarchy, canViewMembers]);

  const loadAuditLog = useCallback(async () => {
    if (!orgId || !canViewAudit) return;
    setLoading(true);
    setError(null);
    try {
      const res = await listOrganizationAuditEventsBackend({
        organization_id: orgId,
        event_type: auditFilter.trim() || undefined,
        limit: 100
      });
      setAuditEvents(res?.events || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load organization audit events.');
    } finally {
      setLoading(false);
    }
  }, [orgId, canViewAudit, auditFilter]);

  useEffect(() => {
    setError(null);
    setNotice(null);
    if (activeTab === 'overview') loadOverview();
    if (activeTab === 'members') loadMembersAndInvites();
    if (activeTab === 'hierarchy') loadHierarchyData();
    if (activeTab === 'audit') loadAuditLog();
  }, [activeTab, orgId, loadOverview, loadMembersAndInvites, loadHierarchyData, loadAuditLog]);

  // If current tab loses permission on org switch, fall back to overview
  useEffect(() => {
    if (activeTab === 'members' && !canViewMembers) setActiveTab('overview');
    if (activeTab === 'hierarchy' && !canViewHierarchy) setActiveTab('overview');
    if (activeTab === 'audit' && !canViewAudit) setActiveTab('overview');
  }, [activeTab, canViewMembers, canViewHierarchy, canViewAudit]);

  const handleSaveOrgProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId || !canUpdateOrg) return;
    setBusyAction(true);
    setError(null);
    setNotice(null);
    try {
      const res = await updateOrganizationDetailsBackend({
        organization_id: orgId,
        name: orgForm.name.trim(),
        industry: orgForm.industry.trim() || null,
        country: orgForm.country.trim() || null,
        region: orgForm.region.trim() || null,
        website: orgForm.website.trim() || null,
        description: orgForm.description.trim() || null
      });
      setOrgDetail(res.organization);
      await refreshProfile();
      setNotice('Organization profile updated.');
    } catch (err: any) {
      setError(err?.message || 'Failed to update organization profile.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleLifecycleChange = async (nextStatus: 'active' | 'suspended' | 'closed') => {
    if (!orgId) return;
    setBusyAction(true);
    setError(null);
    setNotice(null);
    try {
      await setOrganizationLifecycleStatusBackend({
        organization_id: orgId,
        status: nextStatus
      });
      await refreshProfile();
      await loadOverview();
      setNotice(`Organization status set to ${nextStatus}.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to update organization status.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAcceptMyInvite = async (inv: OrganizationInvitationRecord) => {
    setBusyAction(true);
    setError(null);
    setNotice(null);
    try {
      const res = await acceptOrganizationInvitationBackend({ invitation_id: inv.id });
      await refreshProfile();
      if (res?.organization_id) {
        await switchOrganization(res.organization_id);
      }
      await loadOverview();
      setNotice(`Joined ${inv.organization?.name || 'organization'} workspace.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to accept invitation.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId || !inviteForm.email.trim()) return;
    setBusyAction(true);
    setError(null);
    setNotice(null);
    try {
      await inviteOrganizationMemberBackend({
        organization_id: orgId,
        email: inviteForm.email.trim().toLowerCase(),
        role_key: inviteForm.role_key,
        organizational_unit_id: inviteForm.organizational_unit_id || null,
        manager_membership_id: inviteForm.manager_membership_id || null,
        job_title: inviteForm.job_title.trim() || null,
        allocate_seat_license: inviteForm.allocate_seat_license,
        redirect_to: `${window.location.origin}/auth`
      });
      setInviteModalOpen(false);
      setInviteForm({
        email: '',
        role_key: 'member',
        organizational_unit_id: '',
        manager_membership_id: '',
        job_title: '',
        allocate_seat_license: true
      });
      setNotice('Organization invitation sent.');
      await loadMembersAndInvites();
    } catch (err: any) {
      setError(err?.message || 'Unable to invite member.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleRevokeInvite = async (invitationId: string) => {
    if (!orgId) return;
    setBusyAction(true);
    setError(null);
    try {
      await revokeOrganizationInvitationBackend({
        organization_id: orgId,
        invitation_id: invitationId
      });
      setNotice('Invitation revoked.');
      await loadMembersAndInvites();
    } catch (err: any) {
      setError(err?.message || 'Unable to revoke invitation.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleOpenEditMember = (member: OrganizationMemberDetailView) => {
    setEditingMember(member);
    setEditMemberForm({
      job_title: member.job_title || '',
      organizational_unit_id: member.organizational_unit_id || '',
      role_key: (member.role_keys[0] as OrganizationRoleKey) || 'member'
    });
  };

  const handleSaveEditMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId || !editingMember) return;
    setBusyAction(true);
    setError(null);
    setNotice(null);
    try {
      await updateOrganizationMemberBackend({
        organization_id: orgId,
        membership_id: editingMember.id,
        job_title: editMemberForm.job_title.trim() || null,
        organizational_unit_id: editMemberForm.organizational_unit_id || null
      });
      if (canAssignRoles && editMemberForm.role_key !== editingMember.role_keys[0]) {
        await assignMembershipRoleBackend({
          organization_id: orgId,
          membership_id: editingMember.id,
          role_key: editMemberForm.role_key
        });
      }
      setEditingMember(null);
      setNotice('Member profile and role updated.');
      await loadMembersAndInvites();
    } catch (err: any) {
      setError(err?.message || 'Unable to update organization member.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleMemberStatus = async (member: OrganizationMemberDetailView) => {
    if (!orgId || member.id === activeMembership?.id) return;
    const nextStatus = member.status === 'active' ? 'suspended' : 'active';
    setBusyAction(true);
    setError(null);
    try {
      await setOrganizationMemberStatusBackend({
        organization_id: orgId,
        membership_id: member.id,
        status: nextStatus
      });
      setNotice(`Member ${member.full_name || member.email} set to ${nextStatus}.`);
      await loadMembersAndInvites();
    } catch (err: any) {
      setError(err?.message || 'Unable to update member status.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleSeatLicense = async (member: OrganizationMemberDetailView) => {
    if (!orgId) return;
    const hasSeat = member.license_allocation?.status === 'active';
    setBusyAction(true);
    setError(null);
    try {
      if (hasSeat) {
        await revokeMemberLicenseBackend({ organizationId: orgId, membershipId: member.id });
        setNotice(`Revoked seat license from ${member.full_name || member.email}.`);
      } else {
        await allocateMemberLicenseBackend({ organizationId: orgId, membershipId: member.id });
        setNotice(`Allocated seat license to ${member.full_name || member.email}.`);
      }
      await loadMembersAndInvites();
    } catch (err: any) {
      setError(err?.message || 'Unable to update seat license.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleTransferOwnership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId || !transferTargetId) return;
    setBusyAction(true);
    setError(null);
    try {
      await transferOrganizationOwnershipBackend({
        organization_id: orgId,
        target_membership_id: transferTargetId
      });
      setTransferModalOpen(false);
      setTransferTargetId('');
      await refreshProfile();
      await loadMembersAndInvites();
      setNotice('Organization ownership transferred.');
    } catch (err: any) {
      setError(err?.message || 'Unable to transfer organization ownership.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId || !unitForm.name.trim()) return;
    setBusyAction(true);
    setError(null);
    try {
      if (editingUnit) {
        await updateOrganizationUnitBackend({
          organization_id: orgId,
          unit_id: editingUnit.id,
          name: unitForm.name.trim(),
          unit_type: unitForm.unit_type,
          description: unitForm.description.trim() || null,
          manager_membership_id: unitForm.manager_membership_id || null
        });
        setNotice('Organizational unit updated.');
      } else {
        await createOrganizationUnitBackend({
          organization_id: orgId,
          name: unitForm.name.trim(),
          unit_type: unitForm.unit_type,
          parent_unit_id: unitForm.parent_unit_id || null,
          description: unitForm.description.trim() || null,
          manager_membership_id: unitForm.manager_membership_id || null
        });
        setNotice('Organizational unit created.');
      }
      setUnitModalOpen(false);
      setEditingUnit(null);
      await loadHierarchyData();
    } catch (err: any) {
      setError(err?.message || 'Unable to save organizational unit.');
    } finally {
      setBusyAction(false);
    }
  };

  const handlePreviewUnitMove = async (targetParentId: string) => {
    if (!orgId || !movingUnit) return;
    setMoveTargetParentId(targetParentId);
    setError(null);
    try {
      const res = await previewOrganizationUnitMoveBackend({
        organization_id: orgId,
        unit_id: movingUnit.id,
        new_parent_unit_id: targetParentId || null
      });
      setMovePreview(res.preview);
    } catch (err: any) {
      setMovePreview(null);
      setError(err?.message || 'Invalid unit move target.');
    }
  };

  const handleConfirmUnitMove = async () => {
    if (!orgId || !movingUnit) return;
    setBusyAction(true);
    setError(null);
    try {
      await moveOrganizationUnitBackend({
        organization_id: orgId,
        unit_id: movingUnit.id,
        new_parent_unit_id: moveTargetParentId || null
      });
      setMovingUnit(null);
      setMovePreview(null);
      setNotice('Organizational unit moved.');
      await loadHierarchyData();
    } catch (err: any) {
      setError(err?.message || 'Unable to move organizational unit.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleArchiveUnit = async (unit: OrganizationHierarchyUnitNode) => {
    if (!orgId) return;
    setBusyAction(true);
    setError(null);
    try {
      await archiveOrganizationUnitBackend({ organization_id: orgId, unit_id: unit.id });
      setNotice(`Archived unit "${unit.name}".`);
      await loadHierarchyData();
    } catch (err: any) {
      setError(err?.message || 'Unable to archive unit.');
    } finally {
      setBusyAction(false);
    }
  };

  const handlePreviewReportingChange = async (memberId: string, managerId: string) => {
    setReportingMemberId(memberId);
    setReportingManagerId(managerId);
    if (!orgId || !memberId) {
      setReportingPreview(null);
      return;
    }
    try {
      const res = await previewReportingChangeBackend({
        organization_id: orgId,
        membership_id: memberId,
        manager_membership_id: managerId || null
      });
      setReportingPreview(res.preview);
    } catch (err: any) {
      setReportingPreview(null);
      setError(err?.message || 'Reporting line preview check failed.');
    }
  };

  const handleApplyReportingChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId || !reportingMemberId) return;
    setBusyAction(true);
    setError(null);
    try {
      if (reportingManagerId) {
        await assignReportingManagerBackend({
          organization_id: orgId,
          membership_id: reportingMemberId,
          manager_membership_id: reportingManagerId
        });
        setNotice('Reporting manager assigned.');
      } else {
        await removeReportingManagerBackend({
          organization_id: orgId,
          membership_id: reportingMemberId
        });
        setNotice('Reporting manager removed.');
      }
      setReportingPreview(null);
      await loadHierarchyData();
    } catch (err: any) {
      setError(err?.message || 'Unable to update reporting line.');
    } finally {
      setBusyAction(false);
    }
  };

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === 'active'),
    [members]
  );

  const orderedUnits = useMemo(() => {
    const byParent = new Map<string | null, OrganizationHierarchyUnitNode[]>();
    for (const u of units) {
      const key = u.parent_unit_id || null;
      const list = byParent.get(key) || [];
      list.push(u);
      byParent.set(key, list);
    }
    const result: OrganizationHierarchyUnitNode[] = [];
    const walk = (parentId: string | null) => {
      const children = (byParent.get(parentId) || []).sort((a, b) => a.name.localeCompare(b.name));
      for (const child of children) {
        result.push(child);
        walk(child.id);
      }
    };
    walk(null);
    if (result.length < units.length) {
      const seen = new Set(result.map((u) => u.id));
      for (const u of units) {
        if (!seen.has(u.id)) result.push(u);
      }
    }
    return result;
  }, [units]);

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-5">
        <div className="space-y-1">
          <div className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-accent">
            Organization Workspace Settings
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-accent shrink-0" />
            <span>{orgDetail?.name || org?.name || 'Workspace Settings'}</span>
          </h1>
          <p className="text-xs text-text-secondary">
            Manage workspace identity, invitations, team roles, organizational units, reporting lines, and audit history.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (activeTab === 'overview') loadOverview();
            if (activeTab === 'members') loadMembersAndInvites();
            if (activeTab === 'hierarchy') loadHierarchyData();
            if (activeTab === 'audit') loadAuditLog();
          }}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-bg-surface text-xs font-bold text-text-primary hover:border-accent/40 transition-colors cursor-pointer self-start md:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-accent ${loading ? 'animate-spin' : ''}`} />
          <span>Sync</span>
        </button>
      </header>

      <nav className="flex items-center gap-1.5 overflow-x-auto border-b border-border pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-accent text-black'
              : 'text-text-secondary hover:text-text-primary hover:bg-bg-surface'
          }`}
        >
          Overview &amp; Invitations
        </button>

        {canViewMembers && (
          <button
            type="button"
            onClick={() => setActiveTab('members')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'members'
                ? 'bg-accent text-black'
                : 'text-text-secondary hover:text-text-primary hover:bg-bg-surface'
            }`}
          >
            Members &amp; Roles
          </button>
        )}

        {canViewHierarchy && (
          <button
            type="button"
            onClick={() => setActiveTab('hierarchy')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'hierarchy'
                ? 'bg-accent text-black'
                : 'text-text-secondary hover:text-text-primary hover:bg-bg-surface'
            }`}
          >
            Org Units &amp; Reporting
          </button>
        )}

        {canViewAudit && (
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-accent text-black'
                : 'text-text-secondary hover:text-text-primary hover:bg-bg-surface'
            }`}
          >
            Audit Log
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('avatar')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'avatar'
              ? 'bg-accent text-black'
              : 'text-text-secondary hover:text-text-primary hover:bg-bg-surface'
          }`}
        >
          <User className="h-3.5 w-3.5" />
          <span>Avatar &amp; Profile</span>
        </button>
      </nav>

      {error && (
        <div className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TAB 1: OVERVIEW & INVITATIONS */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-text-primary">Organization Profile</h2>
                <span className="text-[11px] font-mono text-text-secondary">
                  {(orgDetail?.org_type || org?.org_type || 'Personal')} · {(orgDetail?.status || org?.status || 'active')}
                </span>
              </div>

              <form onSubmit={handleSaveOrgProfile} className="space-y-3.5">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary mb-1">
                    Workspace Name
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!canUpdateOrg || busyAction}
                    value={orgForm.name}
                    onChange={(e) => setOrgForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent disabled:opacity-60"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary mb-1">
                      Industry
                    </label>
                    <input
                      type="text"
                      disabled={!canUpdateOrg || busyAction}
                      value={orgForm.industry}
                      onChange={(e) => setOrgForm((p) => ({ ...p, industry: e.target.value }))}
                      placeholder="B2B SaaS"
                      className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary mb-1">
                      Country
                    </label>
                    <input
                      type="text"
                      disabled={!canUpdateOrg || busyAction}
                      value={orgForm.country}
                      onChange={(e) => setOrgForm((p) => ({ ...p, country: e.target.value }))}
                      placeholder="United States"
                      className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary mb-1">
                      Region
                    </label>
                    <input
                      type="text"
                      disabled={!canUpdateOrg || busyAction}
                      value={orgForm.region}
                      onChange={(e) => setOrgForm((p) => ({ ...p, region: e.target.value }))}
                      placeholder="NAMER"
                      className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary mb-1">
                    Website
                  </label>
                  <input
                    type="text"
                    disabled={!canUpdateOrg || busyAction}
                    value={orgForm.website}
                    onChange={(e) => setOrgForm((p) => ({ ...p, website: e.target.value }))}
                    placeholder="https://company.com"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary mb-1">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    disabled={!canUpdateOrg || busyAction}
                    value={orgForm.description}
                    onChange={(e) => setOrgForm((p) => ({ ...p, description: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent disabled:opacity-60"
                  />
                </div>

                {canUpdateOrg && (
                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={busyAction}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      {busyAction ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      <span>Save Organization Profile</span>
                    </button>
                  </div>
                )}
              </form>
            </div>

            {org?.org_type === 'Enterprise' && (canSuspendOrg || canCloseOrg) && (
              <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-3">
                <h2 className="text-sm font-bold text-text-primary">Lifecycle Controls</h2>
                <p className="text-xs text-text-secondary">
                  Suspending pauses member access while preserving data for {orgDetail?.retention_days || org.retention_days || 90} days.
                </p>
                <div className="flex flex-wrap gap-2.5">
                  {canSuspendOrg && orgDetail?.status !== 'suspended' && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleLifecycleChange('suspended')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400 text-xs font-bold hover:bg-amber-500/20 cursor-pointer"
                    >
                      <PauseCircle className="h-3.5 w-3.5" />
                      <span>Suspend Organization</span>
                    </button>
                  )}
                  {canSuspendOrg && orgDetail?.status === 'suspended' && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleLifecycleChange('active')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs font-bold hover:bg-emerald-500/20 cursor-pointer"
                    >
                      <PlayCircle className="h-3.5 w-3.5" />
                      <span>Reactivate Organization</span>
                    </button>
                  )}
                  {canCloseOrg && orgDetail?.status !== 'closed' && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleLifecycleChange('closed')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 text-xs font-bold hover:bg-red-500/20 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Close Organization</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-6">
            {(() => {
              const effectiveSub = subscription || contextSubscription;
              const isEnterpriseWs = (orgDetail?.org_type || org?.org_type) === 'Enterprise';
              const snapReady = Boolean(usageSnapshot?.telemetryReady);
              const aiCreditsUsed = snapReady
                ? usageSnapshot!.aiCreditsConsumed
                : Number(effectiveSub?.org_ai_credits_used ?? 0);
              const aiCreditsPool = snapReady
                ? usageSnapshot!.aiCreditMonthlyLimit
                : Number(effectiveSub?.org_ai_credit_pool ?? 0);
              const rpmLimitVal = snapReady
                ? usageSnapshot!.rpmLimit
                : Number(effectiveSub?.org_rpm_limit ?? profile?.rpm_limit ?? 0);
              const rpdLimitVal = snapReady
                ? usageSnapshot!.rpdLimit
                : Number(effectiveSub?.org_rpd_limit ?? profile?.rpd_limit ?? 0);
              const gtmosUsed = snapReady
                ? usageSnapshot!.gtmosCampaignsUsed
                : Number(effectiveSub?.gtmos_campaigns_quantity_used ?? 0);
              const gtmosEntitled = snapReady
                ? usageSnapshot!.gtmosCampaignsEntitled
                : Number(effectiveSub?.gtmos_campaigns_quantity ?? 0);
              const leadsUsed = snapReady
                ? usageSnapshot!.leadsUsed
                : Number(effectiveSub?.leads_quantity_used ?? 0);
              const leadsEntitled = snapReady
                ? usageSnapshot!.leadsEntitled
                : Number(effectiveSub?.leads_quantity ?? 0);
              const pipeUsed = snapReady
                ? usageSnapshot!.pipelineOpportunitiesUsed
                : Number(effectiveSub?.pipeline_opportunities_quantity_used ?? 0);
              const pipeEntitled = snapReady
                ? usageSnapshot!.pipelineOpportunitiesEntitled
                : Number(effectiveSub?.pipeline_opportunities_quantity ?? 0);
              const veUsed = snapReady
                ? usageSnapshot!.veBusinessCaseUsed
                : effectiveSub?.ve_business_case_quantity_used ?? null;
              const veEntitled = snapReady
                ? usageSnapshot!.veBusinessCaseEntitled
                : Number(effectiveSub?.ve_business_case_quantity ?? 0);
              const retentionDaysVal = Number(
                orgDetail?.retention_days ??
                  effectiveSub?.retention_days ??
                  org?.retention_days ??
                  usageSnapshot?.dataRetentionDays ??
                  7
              );
              const purchasedSeats = Number(
                effectiveSub?.purchased_licenses ?? usageSnapshot?.purchasedLicenses ?? 1
              );
              const expDateStr =
                (effectiveSub?.expires_at ? String(effectiveSub.expires_at).slice(0, 10) : null) ||
                usageSnapshot?.expirationDate ||
                null;
              const periodMode = effectiveSub?.valid_period_mode;
              const validDaysCount = effectiveSub?.valid_days;
              const validPeriodSummary = expDateStr
                ? `Expires ${expDateStr}${validDaysCount ? ` (${validDaysCount}d)` : ''}`
                : periodMode === 'purchased_period'
                  ? 'Purchased Period (No Expiration)'
                  : periodMode === 'fixed_days' && validDaysCount
                    ? `${validDaysCount} Days`
                    : 'Configurable (No Expiration)';

              return (
            <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-text-primary">Subscription &amp; Quotas</h2>
                <span className="text-xs font-mono font-bold text-accent">
                  {effectiveSub?.plan_name || (isEnterpriseWs ? 'Enterprise Plan' : 'Personal Plan')}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-bg-primary/60 border border-border">
                  <div className="text-[10px] font-mono uppercase text-text-secondary">
                    User Seats {isEnterpriseWs ? '& Members' : ''}
                  </div>
                  <div className="text-base font-black font-mono tabular-nums text-text-primary mt-0.5">
                    {isEnterpriseWs
                      ? `${activeMemberCount} / ${purchasedSeats}`
                      : '1 / 1'}
                  </div>
                  <div className="text-[10px] text-text-secondary mt-0.5">
                    {isEnterpriseWs
                      ? `License: ${licenseAllocated ? 'Allocated' : 'Not Allocated'} · ${activeUnitCount} org units`
                      : 'Personal Workspace Seat'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-bg-primary/60 border border-border">
                  <div className="text-[10px] font-mono uppercase text-text-secondary">Monthly AI Credits</div>
                  <div className="text-base font-black font-mono tabular-nums text-text-primary mt-0.5">
                    {`${formatAiCreditCount(aiCreditsUsed)} / ${aiCreditsPool.toLocaleString()}`}
                  </div>
                  <div className="text-[10px] text-text-secondary mt-0.5">
                    {isEnterpriseWs ? 'Shared Organization Pool' : 'Monthly Workspace Allowance'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-[11px] font-mono">
                <div className="p-2.5 rounded-xl bg-bg-primary/40 border border-border/60">
                  <span className="text-text-secondary block text-[9.5px] uppercase">GTMOS Campaigns</span>
                  <span className="font-bold tabular-nums text-text-primary">
                    {gtmosUsed.toLocaleString()} / {gtmosEntitled.toLocaleString()}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-bg-primary/40 border border-border/60">
                  <span className="text-text-secondary block text-[9.5px] uppercase">Leads (MQL/SQL/OQ)</span>
                  <span className="font-bold tabular-nums text-text-primary">
                    {leadsUsed.toLocaleString()} / {leadsEntitled.toLocaleString()}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-bg-primary/40 border border-border/60">
                  <span className="text-text-secondary block text-[9.5px] uppercase">Pipeline Opportunities</span>
                  <span className="font-bold tabular-nums text-text-primary">
                    {pipeUsed.toLocaleString()} / {pipeEntitled.toLocaleString()}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-bg-primary/40 border border-border/60">
                  <span className="text-text-secondary block text-[9.5px] uppercase">VE-Business Case</span>
                  {veUsed === null || veUsed === undefined ? (
                    <>
                      <span className="font-bold tabular-nums text-text-primary block">
                        — / {veEntitled.toLocaleString()}
                      </span>
                      <span className="text-[9px] text-text-secondary block leading-tight mt-0.5">
                        (Tracking Pending VE Storage)
                      </span>
                    </>
                  ) : (
                    <span className="font-bold tabular-nums text-text-primary">
                      {veUsed.toLocaleString()} / {veEntitled.toLocaleString()}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px] font-mono">
                <div className="p-2 rounded-lg bg-bg-primary/40 border border-border/60">
                  <span className="text-text-secondary block text-[9px]">RPM</span>
                  <span className="font-bold tabular-nums text-text-primary">{rpmLimitVal.toLocaleString()}</span>
                </div>
                <div className="p-2 rounded-lg bg-bg-primary/40 border border-border/60">
                  <span className="text-text-secondary block text-[9px]">RPD</span>
                  <span className="font-bold tabular-nums text-text-primary">{rpdLimitVal.toLocaleString()}</span>
                </div>
                <div className="p-2 rounded-lg bg-bg-primary/40 border border-border/60">
                  <span className="text-text-secondary block text-[9px]">RETENTION</span>
                  <span className="font-bold tabular-nums text-text-primary">{retentionDaysVal} days</span>
                </div>
                <div className="p-2 rounded-lg bg-bg-primary/40 border border-border/60">
                  <span className="text-text-secondary block text-[9px]">VALID PERIOD</span>
                  <span className="font-bold text-[10px] text-text-primary leading-tight block mt-0.5">
                    {validPeriodSummary}
                  </span>
                </div>
              </div>

              <div className="border-t border-border/70 pt-3 space-y-2">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary">
                  Enabled Intelligence Engines
                </div>
                {entitledFeatureGroups.length === 0 ? (
                  <p className="text-xs text-text-secondary py-1">
                    No intelligence engines or features are currently entitled for this workspace.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {entitledFeatureGroups.map((group) => {
                      const isExpanded = Boolean(expandedFeatureCategories[group.key]);
                      const CatIcon = group.icon;
                      return (
                        <div
                          key={group.key}
                          className="rounded-xl border border-border/70 bg-bg-primary/40 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => toggleFeatureCategory(group.key)}
                            aria-expanded={isExpanded}
                            className="w-full flex items-center justify-between px-3 py-2 bg-bg-surface/40 hover:bg-bg-surface/70 transition-colors cursor-pointer text-left"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {isExpanded ? (
                                <ChevronDown size={13} className="text-text-secondary shrink-0" />
                              ) : (
                                <ChevronRight size={13} className="text-text-secondary shrink-0" />
                              )}
                              <CatIcon size={13} className="text-accent shrink-0" />
                              <span className="text-xs font-bold text-text-primary truncate">
                                {group.label}
                              </span>
                            </div>
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold bg-bg-primary border border-border text-emerald-400 shrink-0">
                              {group.items.length} Entitled
                            </span>
                          </button>

                          {isExpanded && (
                            <div className="p-2 border-t border-border/50 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {group.items.map((feat) => (
                                <div
                                  key={feat.id}
                                  className="px-2.5 py-1.5 rounded-lg border border-border/60 bg-bg-primary/60 flex items-center justify-between gap-2 text-[11px]"
                                >
                                  <div className="min-w-0 flex-1 leading-tight">
                                    <span className="block text-[9.5px] font-mono font-bold text-accent">
                                      {feat.id}
                                    </span>
                                    <span className="block truncate text-text-primary font-medium">
                                      {feat.feature_name}
                                    </span>
                                  </div>
                                  <span className="font-mono text-[10px] font-bold text-emerald-400 shrink-0">
                                    ON
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
              );
            })()}

            <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
                  <Mail className="h-4 w-4 text-accent" />
                  <span>My Pending Invitations</span>
                </h2>
                <span className="text-xs font-mono text-text-secondary tabular-nums">
                  {myPendingInvites.length}
                </span>
              </div>

              {myPendingInvites.length === 0 ? (
                <p className="text-xs text-text-secondary">
                  You have no pending invitations to other organizations.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {myPendingInvites.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-3 rounded-xl border border-border bg-bg-primary/50 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-text-primary truncate">
                          {inv.organization?.name || 'Enterprise Workspace'}
                        </div>
                        <div className="text-[10px] font-mono text-text-secondary">
                          Role: {inv.role_key} · Expires {new Date(inv.expires_at).toLocaleDateString()}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleAcceptMyInvite(inv)}
                        className="px-3 py-1.5 rounded-lg bg-accent text-black text-xs font-extrabold hover:opacity-90 disabled:opacity-50 shrink-0 cursor-pointer"
                      >
                        Accept
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MEMBERS & ROLES */}
      {activeTab === 'members' && canViewMembers && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Search members by name, email, or unit..."
              className="w-full sm:max-w-sm px-3.5 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
            />
            <div className="flex flex-wrap items-center gap-2">
              {isOrgOwner && org?.org_type === 'Enterprise' && (
                <button
                  type="button"
                  onClick={() => setTransferModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-bg-surface text-xs font-bold text-text-primary hover:border-accent/40 cursor-pointer"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5 text-accent" />
                  <span>Transfer Ownership</span>
                </button>
              )}
              {canInviteMembers && org?.org_type === 'Enterprise' && (
                <button
                  type="button"
                  onClick={() => setInviteModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Invite Member</span>
                </button>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-bg-surface overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-bg-primary/50 text-[10px] font-mono uppercase tracking-wider text-text-secondary">
                  <th className="p-3.5">Member</th>
                  <th className="p-3.5">Role</th>
                  <th className="p-3.5">Org Unit</th>
                  <th className="p-3.5">Seat License</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {members.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-text-secondary">
                      {loading ? 'Loading members...' : 'No organization members matched.'}
                    </td>
                  </tr>
                ) : (
                  members.map((m) => {
                    const hasSeat = m.license_allocation?.status === 'active';
                    const roleLabel =
                      ROLE_OPTIONS.find((r) => r.value === m.role_keys[0])?.label ||
                      m.role_keys[0] ||
                      m.membership_role;
                    return (
                      <tr key={m.id} className="hover:bg-bg-primary/35 transition-colors">
                        <td className="p-3.5">
                          <div className="font-bold text-text-primary">
                            {m.full_name || m.email || m.user_id}
                            {m.id === activeMembership?.id ? ' (You)' : ''}
                          </div>
                          <div className="text-[11px] text-text-secondary">
                            {m.email}
                            {m.job_title ? ` · ${m.job_title}` : ''}
                          </div>
                        </td>
                        <td className="p-3.5 font-mono text-[11px] text-text-primary">{roleLabel}</td>
                        <td className="p-3.5 text-text-secondary">
                          {m.organizational_unit_name || 'Unassigned'}
                        </td>
                        <td className="p-3.5">
                          {org?.org_type === 'Enterprise' ? (
                            <span
                              className={`font-mono font-bold text-[11px] ${
                                hasSeat ? 'text-emerald-400' : 'text-text-secondary'
                              }`}
                            >
                              {hasSeat ? 'Allocated' : 'None'}
                            </span>
                          ) : (
                            <span className="text-text-secondary font-mono">—</span>
                          )}
                        </td>
                        <td className="p-3.5 font-mono uppercase text-[11px]">
                          <span className={m.status === 'active' ? 'text-emerald-400' : 'text-amber-400'}>
                            {m.status}
                          </span>
                        </td>
                        <td className="p-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {canManageLicenses && org?.org_type === 'Enterprise' && m.status === 'active' && (
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => handleToggleSeatLicense(m)}
                                title={hasSeat ? 'Revoke seat license' : 'Allocate seat license'}
                                className="px-2 py-1 rounded-lg border border-border text-[11px] font-semibold text-text-secondary hover:text-accent hover:border-accent/40 cursor-pointer inline-flex items-center gap-1"
                              >
                                <Ticket className="h-3 w-3" />
                                <span>{hasSeat ? 'Revoke' : 'Grant Seat'}</span>
                              </button>
                            )}
                            {canManageMembers && (
                              <button
                                type="button"
                                onClick={() => handleOpenEditMember(m)}
                                className="p-1.5 rounded-lg border border-border text-text-secondary hover:text-accent hover:border-accent/40 cursor-pointer"
                                title="Edit member & role"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canManageMembers && m.id !== activeMembership?.id && (
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => handleToggleMemberStatus(m)}
                                title={m.status === 'active' ? 'Suspend member' : 'Reactivate member'}
                                className="p-1.5 rounded-lg border border-border text-text-secondary hover:text-amber-400 hover:border-amber-500/40 cursor-pointer"
                              >
                                {m.status === 'active' ? (
                                  <PauseCircle className="h-3.5 w-3.5" />
                                ) : (
                                  <PlayCircle className="h-3.5 w-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {canInviteMembers && orgInvitations.length > 0 && (
            <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-3">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-text-secondary">
                Organization Invitations ({orgInvitations.length})
              </h3>
              <div className="divide-y divide-border/50 text-xs">
                {orgInvitations.map((inv) => (
                  <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-text-primary">{inv.email}</div>
                      <div className="text-[11px] font-mono text-text-secondary">
                        Role: {inv.role_key} · Status: {inv.status} · Expires {new Date(inv.expires_at).toLocaleDateString()}
                      </div>
                    </div>
                    {inv.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleRevokeInvite(inv.id)}
                        className="px-2.5 py-1 rounded-lg border border-red-500/25 text-red-400 hover:bg-red-500/10 text-[11px] font-bold cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ORG UNITS & REPORTING */}
      {activeTab === 'hierarchy' && canViewHierarchy && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 p-5 rounded-2xl border border-border bg-bg-surface space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
                  <FolderTree className="h-4 w-4 text-accent" />
                  <span>Organizational Units</span>
                </h2>
                <p className="text-[11px] text-text-secondary">
                  Business units, divisions, departments, teams, and regions.
                </p>
              </div>
              {canManageUnits && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingUnit(null);
                    setUnitForm({
                      name: '',
                      unit_type: 'department',
                      parent_unit_id: '',
                      description: '',
                      manager_membership_id: ''
                    });
                    setUnitModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Unit</span>
                </button>
              )}
            </div>

            {orderedUnits.length === 0 ? (
              <p className="text-xs text-text-secondary py-6 text-center border border-dashed border-border rounded-xl">
                No organizational units defined yet.
              </p>
            ) : (
              <div className="space-y-2">
                {orderedUnits.map((u) => (
                  <div
                    key={u.id}
                    style={{ marginLeft: `${Math.min(u.depth, 4) * 16}px` }}
                    className="p-3 rounded-xl border border-border bg-bg-primary/50 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-text-primary truncate">{u.name}</div>
                      <div className="text-[10px] font-mono text-text-secondary">
                        {u.unit_type.replace('_', ' ')} · {u.total_member_count} members
                        {u.manager ? ` · Lead: ${u.manager.full_name || u.manager.email}` : ''}
                      </div>
                    </div>
                    {canManageUnits && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingUnit(u);
                            setUnitForm({
                              name: u.name,
                              unit_type: u.unit_type,
                              parent_unit_id: u.parent_unit_id || '',
                              description: u.description || '',
                              manager_membership_id: u.manager_membership_id || ''
                            });
                            setUnitModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg border border-border text-text-secondary hover:text-accent cursor-pointer"
                          title="Edit unit"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMovingUnit(u);
                            setMoveTargetParentId(u.parent_unit_id || '');
                            setMovePreview(null);
                          }}
                          className="p-1.5 rounded-lg border border-border text-text-secondary hover:text-accent cursor-pointer"
                          title="Move unit"
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => handleArchiveUnit(u)}
                          className="p-1.5 rounded-lg border border-border text-text-secondary hover:text-red-400 cursor-pointer"
                          title="Archive unit"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-5">
            {canManageReporting && (
              <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-3">
                <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
                  <Network className="h-4 w-4 text-accent" />
                  <span>Assign Reporting Manager</span>
                </h2>
                <form onSubmit={handleApplyReportingChange} className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                      Member
                    </label>
                    <select
                      value={reportingMemberId}
                      onChange={(e) => handlePreviewReportingChange(e.target.value, reportingManagerId)}
                      required
                      className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                    >
                      <option value="">Select member...</option>
                      {activeMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name || m.email}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                      Reports To (Blank removes manager)
                    </label>
                    <select
                      value={reportingManagerId}
                      onChange={(e) => handlePreviewReportingChange(reportingMemberId, e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                    >
                      <option value="">No Manager (Top Level)</option>
                      {activeMembers
                        .filter((m) => m.id !== reportingMemberId)
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.full_name || m.email}
                          </option>
                        ))}
                    </select>
                  </div>

                  {reportingPreview && (
                    <div className="p-2.5 rounded-xl border border-border bg-bg-primary/50 text-[11px] font-mono text-text-secondary">
                      Cycle check: {reportingPreview.valid ? 'Valid' : 'Cycle Detected'} · Descendants affected:{' '}
                      {reportingPreview.affected_descendant_memberships}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busyAction || !reportingMemberId || reportingPreview?.valid === false}
                      className="px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      Update Reporting Line
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-3">
              <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
                <Users className="h-4 w-4 text-accent" />
                <span>Reporting Lines ({reportingNodes.length})</span>
              </h2>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {reportingNodes.map((n) => {
                  const mgr = reportingNodes.find((x) => x.membership_id === n.manager_membership_id);
                  return (
                    <div
                      key={n.membership_id}
                      className="p-2.5 rounded-xl border border-border/70 bg-bg-primary/40 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-text-primary truncate">
                          {n.full_name || n.email}
                        </div>
                        <div className="text-[10px] font-mono text-text-secondary truncate">
                          {n.organizational_unit_name || 'No unit'}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-text-secondary shrink-0">
                        {mgr ? `→ ${mgr.full_name || mgr.email}` : 'Top Level'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: AUDIT LOG */}
      {activeTab === 'audit' && canViewAudit && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <input
              type="text"
              value={auditFilter}
              onChange={(e) => setAuditFilter(e.target.value)}
              placeholder="Filter by event_type (e.g. record.shared, membership.invited)..."
              className="w-full sm:max-w-md px-3.5 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
            />
            <span className="text-xs font-mono text-text-secondary tabular-nums">
              {auditEvents.length} events
            </span>
          </div>

          <div className="rounded-2xl border border-border bg-bg-surface overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-bg-primary/50 text-[10px] font-mono uppercase tracking-wider text-text-secondary">
                  <th className="p-3.5">Timestamp</th>
                  <th className="p-3.5">Event</th>
                  <th className="p-3.5">Resource</th>
                  <th className="p-3.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {auditEvents.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-text-secondary">
                      {loading ? 'Loading audit log...' : 'No audit events recorded yet.'}
                    </td>
                  </tr>
                ) : (
                  auditEvents.map((ev) => (
                    <tr key={ev.id} className="hover:bg-bg-primary/30">
                      <td className="p-3.5 font-mono text-[11px] text-text-secondary whitespace-nowrap">
                        {new Date(ev.created_at).toLocaleString()}
                      </td>
                      <td className="p-3.5 font-mono font-bold text-accent whitespace-nowrap">
                        {ev.event_type}
                      </td>
                      <td className="p-3.5 font-mono text-[11px] text-text-primary whitespace-nowrap">
                        {ev.resource_type}
                        {ev.resource_id ? ` (${ev.resource_id.slice(0, 8)})` : ''}
                      </td>
                      <td className="p-3.5 font-mono text-[10px] text-text-secondary max-w-md truncate">
                        {JSON.stringify(ev.after_data || ev.metadata || {})}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: USER AVATAR & PROFILE */}
      {activeTab === 'avatar' && (
        <UserAvatarSettingsTab />
      )}

      {/* INVITE MEMBER MODAL */}
      {inviteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setInviteModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-bg-surface shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-accent" />
                <span>Invite Organization Member</span>
              </h3>
              <button type="button" onClick={() => setInviteModalOpen(false)} className="cursor-pointer">
                <X className="h-4 w-4 text-text-secondary" />
              </button>
            </div>
            <form onSubmit={handleInviteSubmit} className="space-y-3">
              <div>
                <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="teammate@company.com"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Role
                  </label>
                  <select
                    value={inviteForm.role_key}
                    onChange={(e) =>
                      setInviteForm((p) => ({ ...p, role_key: e.target.value as OrganizationRoleKey }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                  >
                    {ROLE_OPTIONS.filter((r) => r.value !== 'org_owner').map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Job Title
                  </label>
                  <input
                    type="text"
                    value={inviteForm.job_title}
                    onChange={(e) => setInviteForm((p) => ({ ...p, job_title: e.target.value }))}
                    placeholder="Account Executive"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                  Organizational Unit
                </label>
                <select
                  value={inviteForm.organizational_unit_id}
                  onChange={(e) =>
                    setInviteForm((p) => ({ ...p, organizational_unit_id: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                >
                  <option value="">No unit assigned</option>
                  {orderedUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.unit_type})
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-text-primary cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={inviteForm.allocate_seat_license}
                  onChange={(e) =>
                    setInviteForm((p) => ({ ...p, allocate_seat_license: e.target.checked }))
                  }
                  className="w-4 h-4 rounded border-border text-accent"
                />
                <span>Allocate RevOS seat license automatically upon acceptance</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInviteModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs font-semibold text-text-secondary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  Send Invitation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MEMBER MODAL */}
      {editingMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setEditingMember(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-bg-surface shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-text-primary">
                Edit Member: {editingMember.full_name || editingMember.email}
              </h3>
              <button type="button" onClick={() => setEditingMember(null)} className="cursor-pointer">
                <X className="h-4 w-4 text-text-secondary" />
              </button>
            </div>
            <form onSubmit={handleSaveEditMember} className="space-y-3">
              <div>
                <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                  Job Title
                </label>
                <input
                  type="text"
                  value={editMemberForm.job_title}
                  onChange={(e) => setEditMemberForm((p) => ({ ...p, job_title: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                  Organizational Unit
                </label>
                <select
                  value={editMemberForm.organizational_unit_id}
                  onChange={(e) =>
                    setEditMemberForm((p) => ({ ...p, organizational_unit_id: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                >
                  <option value="">Unassigned</option>
                  {orderedUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              {canAssignRoles && (
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Role
                  </label>
                  <select
                    value={editMemberForm.role_key}
                    onChange={(e) =>
                      setEditMemberForm((p) => ({
                        ...p,
                        role_key: e.target.value as OrganizationRoleKey
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs font-semibold text-text-secondary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* OWNERSHIP TRANSFER MODAL */}
      {transferModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setTransferModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-bg-surface shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                <Shield className="h-4 w-4 text-accent" />
                <span>Transfer Organization Ownership</span>
              </h3>
              <button type="button" onClick={() => setTransferModalOpen(false)} className="cursor-pointer">
                <X className="h-4 w-4 text-text-secondary" />
              </button>
            </div>
            <form onSubmit={handleTransferOwnership} className="space-y-3">
              <p className="text-xs text-text-secondary">
                Select an active member to become the new Organization Owner. Your membership will transition to Organization Admin.
              </p>
              <select
                required
                value={transferTargetId}
                onChange={(e) => setTransferTargetId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
              >
                <option value="">Select active member...</option>
                {activeMembers
                  .filter((m) => m.id !== activeMembership?.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name || m.email}
                    </option>
                  ))}
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTransferModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs font-semibold text-text-secondary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction || !transferTargetId}
                  className="px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  Confirm Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE / EDIT UNIT MODAL */}
      {unitModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setUnitModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-bg-surface shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-text-primary">
                {editingUnit ? 'Edit Organizational Unit' : 'Create Organizational Unit'}
              </h3>
              <button type="button" onClick={() => setUnitModalOpen(false)} className="cursor-pointer">
                <X className="h-4 w-4 text-text-secondary" />
              </button>
            </div>
            <form onSubmit={handleSaveUnit} className="space-y-3">
              <div>
                <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                  Unit Name
                </label>
                <input
                  type="text"
                  required
                  value={unitForm.name}
                  onChange={(e) => setUnitForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Type
                  </label>
                  <select
                    value={unitForm.unit_type}
                    onChange={(e) =>
                      setUnitForm((p) => ({
                        ...p,
                        unit_type: e.target.value as OrganizationUnitType
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                  >
                    {UNIT_TYPE_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                {!editingUnit && (
                  <div>
                    <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                      Parent Unit
                    </label>
                    <select
                      value={unitForm.parent_unit_id}
                      onChange={(e) =>
                        setUnitForm((p) => ({ ...p, parent_unit_id: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                    >
                      <option value="">Top Level (Root)</option>
                      {orderedUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                  Unit Manager
                </label>
                <select
                  value={unitForm.manager_membership_id}
                  onChange={(e) =>
                    setUnitForm((p) => ({ ...p, manager_membership_id: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                >
                  <option value="">None assigned</option>
                  {activeMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name || m.email}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUnitModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs font-semibold text-text-secondary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {editingUnit ? 'Save Unit' : 'Create Unit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MOVE UNIT MODAL */}
      {movingUnit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setMovingUnit(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-bg-surface shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-text-primary">
                Move Unit: {movingUnit.name}
              </h3>
              <button type="button" onClick={() => setMovingUnit(null)} className="cursor-pointer">
                <X className="h-4 w-4 text-text-secondary" />
              </button>
            </div>
            <div className="space-y-3">
              <select
                value={moveTargetParentId}
                onChange={(e) => handlePreviewUnitMove(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
              >
                <option value="">Top Level (Root)</option>
                {orderedUnits
                  .filter((u) => u.id !== movingUnit.id)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
              </select>

              {movePreview && (
                <div className="p-3 rounded-xl border border-border bg-bg-primary/50 text-[11px] font-mono space-y-1">
                  <div>Current Path: {movePreview.current_path}</div>
                  <div>New Path: {movePreview.proposed_path}</div>
                  <div>
                    Affected Descendant Units: {movePreview.affected_descendant_units} · Memberships:{' '}
                    {movePreview.affected_memberships}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMovingUnit(null)}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs font-semibold text-text-secondary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyAction || movePreview?.valid === false}
                  onClick={handleConfirmUnitMove}
                  className="px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  Confirm Move
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrganizationWorkspaceSettings;
