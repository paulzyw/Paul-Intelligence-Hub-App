import { supabase } from '../../../lib/supabase';
import type {
  DataAccessScope,
  OrganizationAuditEventRecord,
  OrganizationEngineEntitlementRecord,
  OrganizationHierarchyUnitNode,
  OrganizationInvitationRecord,
  OrganizationLifecycleStatus,
  OrganizationMemberDetailView,
  OrganizationMembershipRecord,
  OrganizationRecord,
  OrganizationRoleKey,
  OrganizationRoleWithPermissions,
  OrganizationSubscriptionRecord,
  OrganizationUnitMovePreview,
  OrganizationUnitRecord,
  OrganizationUnitType,
  RecordAccessShareDetail,
  RecordAccessShareRecord,
  RecordOwnershipReassignmentResult,
  RecordShareResourceType,
  ReportingChangePreview,
  ReportingHierarchyNode,
  ReportingRelationshipRecord
} from '../types/uoam';

export const invokeUoamAdmin = async <T = any>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> => {
  const { data, error } = await supabase.functions.invoke('revos-uoam-admin', {
    body: { action, ...payload }
  });

  if (error) {
    let detailedMessage = error.message || 'Backend organization management operation failed.';
    try {
      const ctx = (error as any)?.context;
      if (ctx && typeof ctx.json === 'function') {
        const errBody = await ctx.json();
        if (errBody?.error) detailedMessage = String(errBody.error);
      }
    } catch {
      // preserve error.message
    }
    throw new Error(detailedMessage);
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String((data as any).error));
  }

  return data as T;
};

// ---------------------------------------------------------------------------
// Organization Profile & Lifecycle
// ---------------------------------------------------------------------------
export const getOrganizationDetailsBackend = async (organizationId: string): Promise<{
  status: string;
  organization: OrganizationRecord;
  subscription: OrganizationSubscriptionRecord | null;
  engine_entitlements: Array<Pick<OrganizationEngineEntitlementRecord, 'engine_key' | 'is_enabled'>>;
  active_member_count: number;
  total_member_count: number;
  active_unit_count: number;
  my_membership: OrganizationMembershipRecord;
  my_role_keys: string[];
  my_permissions: string[];
  effective_data_scope: DataAccessScope;
}> => {
  return invokeUoamAdmin('get-organization-details', { organization_id: organizationId });
};

export const updateOrganizationDetailsBackend = async (params: {
  organization_id: string;
  name?: string;
  industry?: string | null;
  country?: string | null;
  region?: string | null;
  description?: string | null;
  website?: string | null;
  logo_url?: string | null;
}): Promise<{ status: string; organization: OrganizationRecord }> => {
  return invokeUoamAdmin('update-organization-details', params);
};

export const setOrganizationLifecycleStatusBackend = async (params: {
  organization_id: string;
  status: Extract<OrganizationLifecycleStatus, 'active' | 'suspended' | 'closed'>;
}): Promise<{ status: string; organization: OrganizationRecord }> => {
  return invokeUoamAdmin('set-organization-lifecycle-status', params);
};

// ---------------------------------------------------------------------------
// Membership Management & Ownership Transfer
// ---------------------------------------------------------------------------
export const listOrganizationMembersBackend = async (params: {
  organization_id: string;
  status?: string;
  unit_id?: string;
  search?: string;
  page?: number;
  page_size?: number;
}): Promise<{
  status: string;
  members: OrganizationMemberDetailView[];
  pagination: { page: number; page_size: number; total: number };
}> => {
  return invokeUoamAdmin('list-organization-members', params);
};

export const updateOrganizationMemberBackend = async (params: {
  organization_id: string;
  membership_id: string;
  job_title?: string | null;
  organizational_unit_id?: string | null;
}): Promise<{ status: string; membership: OrganizationMembershipRecord }> => {
  return invokeUoamAdmin('update-organization-member', params);
};

export const setOrganizationMemberStatusBackend = async (params: {
  organization_id: string;
  membership_id: string;
  status: 'active' | 'suspended' | 'deactivated';
}): Promise<{ status: string; membership: OrganizationMembershipRecord }> => {
  return invokeUoamAdmin('set-organization-member-status', params);
};

export const transferOrganizationOwnershipBackend = async (params: {
  organization_id: string;
  target_membership_id: string;
}): Promise<{ status: string; new_owner_membership_id: string; new_owner_user_id: string }> => {
  return invokeUoamAdmin('transfer-organization-ownership', params);
};

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------
export const listMyPendingInvitationsBackend = async (): Promise<{
  status: string;
  invitations: OrganizationInvitationRecord[];
}> => {
  return invokeUoamAdmin('list-my-pending-invitations');
};

export const acceptOrganizationInvitationBackend = async (params: {
  invitation_id?: string;
  invite_token?: string;
}): Promise<{
  status: string;
  organization_id: string;
  membership: OrganizationMembershipRecord;
  role_key: string;
  license_allocated: boolean;
}> => {
  return invokeUoamAdmin('accept-organization-invitation', params);
};

export const listOrganizationInvitationsBackend = async (organizationId: string): Promise<{
  status: string;
  invitations: OrganizationInvitationRecord[];
}> => {
  return invokeUoamAdmin('list-organization-invitations', { organization_id: organizationId });
};

export const inviteOrganizationMemberBackend = async (params: {
  organization_id: string;
  email: string;
  role_key?: OrganizationRoleKey;
  organizational_unit_id?: string | null;
  manager_membership_id?: string | null;
  job_title?: string | null;
  allocate_seat_license?: boolean;
  expires_in_days?: number;
  send_auth_invite?: boolean;
  redirect_to?: string;
}): Promise<{
  status: string;
  invitation: OrganizationInvitationRecord;
  invite_token: string;
  existing_identity_found: boolean;
  dispatched_auth_email: boolean;
}> => {
  return invokeUoamAdmin('invite-organization-member', params);
};

export const revokeOrganizationInvitationBackend = async (params: {
  organization_id: string;
  invitation_id: string;
}): Promise<{ status: string; invitation: OrganizationInvitationRecord }> => {
  return invokeUoamAdmin('revoke-organization-invitation', params);
};

// ---------------------------------------------------------------------------
// Organizational Unit Hierarchy Engine
// ---------------------------------------------------------------------------
export const getOrganizationHierarchyBackend = async (params: {
  organization_id: string;
  root_unit_id?: string | null;
  max_depth?: number;
  include_archived?: boolean;
}): Promise<{
  status: string;
  units: OrganizationHierarchyUnitNode[];
  closure_edges: Array<{
    organization_id: string;
    ancestor_unit_id: string;
    descendant_unit_id: string;
    depth: number;
  }>;
}> => {
  return invokeUoamAdmin('get-organization-hierarchy', params);
};

export const getOrganizationUnitDetailsBackend = async (params: {
  organization_id: string;
  unit_id: string;
}): Promise<{
  status: string;
  unit: OrganizationUnitRecord;
  path: Array<{ id: string; name: string; unit_type: OrganizationUnitType }>;
  children: OrganizationUnitRecord[];
  descendant_unit_count: number;
  direct_members: Array<{
    id: string;
    user_id: string;
    email: string | null;
    full_name: string | null;
    status: string;
    job_title: string | null;
    membership_role: string;
  }>;
}> => {
  return invokeUoamAdmin('get-organization-unit-details', params);
};

export const createOrganizationUnitBackend = async (params: {
  organization_id: string;
  name: string;
  unit_type?: OrganizationUnitType;
  parent_unit_id?: string | null;
  description?: string | null;
  manager_membership_id?: string | null;
}): Promise<{ status: string; unit: OrganizationUnitRecord }> => {
  return invokeUoamAdmin('create-organization-unit', params);
};

export const updateOrganizationUnitBackend = async (params: {
  organization_id: string;
  unit_id: string;
  name?: string;
  unit_type?: OrganizationUnitType;
  description?: string | null;
  manager_membership_id?: string | null;
}): Promise<{ status: string; unit: OrganizationUnitRecord }> => {
  return invokeUoamAdmin('update-organization-unit', params);
};

export const previewOrganizationUnitMoveBackend = async (params: {
  organization_id: string;
  unit_id: string;
  new_parent_unit_id?: string | null;
}): Promise<{ status: string; preview: OrganizationUnitMovePreview }> => {
  return invokeUoamAdmin('preview-organization-unit-move', params);
};

export const moveOrganizationUnitBackend = async (params: {
  organization_id: string;
  unit_id: string;
  new_parent_unit_id?: string | null;
}): Promise<{ status: string; unit: OrganizationUnitRecord; preview: OrganizationUnitMovePreview }> => {
  return invokeUoamAdmin('move-organization-unit', params);
};

export const archiveOrganizationUnitBackend = async (params: {
  organization_id: string;
  unit_id: string;
}): Promise<{ status: string; unit: OrganizationUnitRecord }> => {
  return invokeUoamAdmin('archive-organization-unit', params);
};

// ---------------------------------------------------------------------------
// Reporting Hierarchy Engine
// ---------------------------------------------------------------------------
export const getReportingHierarchyBackend = async (params: {
  organization_id: string;
  root_membership_id?: string | null;
}): Promise<{
  status: string;
  scope: DataAccessScope;
  nodes: ReportingHierarchyNode[];
  relationships: ReportingRelationshipRecord[];
  closure_edges: Array<{
    organization_id: string;
    ancestor_membership_id: string;
    descendant_membership_id: string;
    depth: number;
  }>;
}> => {
  return invokeUoamAdmin('get-reporting-hierarchy', params);
};

export const previewReportingChangeBackend = async (params: {
  organization_id: string;
  membership_id: string;
  manager_membership_id?: string | null;
}): Promise<{ status: string; preview: ReportingChangePreview }> => {
  return invokeUoamAdmin('preview-reporting-change', params);
};

export const assignReportingManagerBackend = async (params: {
  organization_id: string;
  membership_id: string;
  manager_membership_id: string;
}): Promise<{
  status: string;
  relationship: ReportingRelationshipRecord | null;
  preview: ReportingChangePreview;
}> => {
  return invokeUoamAdmin('assign-reporting-manager', params);
};

export const removeReportingManagerBackend = async (params: {
  organization_id: string;
  membership_id: string;
}): Promise<{
  status: string;
  relationship: null;
  preview: ReportingChangePreview;
}> => {
  return invokeUoamAdmin('remove-reporting-manager', params);
};

// ---------------------------------------------------------------------------
// Roles, Permissions & Audit Events
// ---------------------------------------------------------------------------
export const getOrganizationRolesAndPermissionsBackend = async (organizationId: string): Promise<{
  status: string;
  roles: OrganizationRoleWithPermissions[];
  permissions_catalog: Array<{ id: string; permission_key: string; category: string; description: string | null }>;
  my_role_keys: string[];
  my_permissions: string[];
  effective_data_scope: DataAccessScope;
}> => {
  return invokeUoamAdmin('get-organization-roles-and-permissions', { organization_id: organizationId });
};

export const assignMembershipRoleBackend = async (params: {
  organization_id: string;
  membership_id: string;
  role_key: OrganizationRoleKey;
}): Promise<{ status: string; membership_id: string; role_key: string }> => {
  return invokeUoamAdmin('assign-membership-role', params);
};

export const listOrganizationAuditEventsBackend = async (params: {
  organization_id: string;
  event_type?: string;
  limit?: number;
}): Promise<{ status: string; events: OrganizationAuditEventRecord[] }> => {
  return invokeUoamAdmin('list-organization-audit-events', params);
};

// ---------------------------------------------------------------------------
// Business Record Sharing & Ownership Reassignment (Phase 4)
// ---------------------------------------------------------------------------
export const listRecordSharesBackend = async (params: {
  organization_id: string;
  resource_type: RecordShareResourceType;
  resource_id: string;
}): Promise<{ status: string; shares: RecordAccessShareDetail[] }> => {
  return invokeUoamAdmin('list-record-shares', params);
};

export const shareBusinessRecordBackend = async (params: {
  organization_id: string;
  resource_type: RecordShareResourceType;
  resource_id: string;
  target_membership_id: string;
  access_level: 'view' | 'edit';
}): Promise<{ status: string; share: RecordAccessShareRecord }> => {
  return invokeUoamAdmin('share-business-record', params);
};

export const revokeRecordShareBackend = async (params: {
  organization_id: string;
  resource_type: RecordShareResourceType;
  resource_id: string;
  target_membership_id: string;
}): Promise<{ status: string; revoked: boolean }> => {
  return invokeUoamAdmin('revoke-record-share', params);
};

export const reassignRecordOwnerBackend = async (params: {
  organization_id: string;
  resource_type: RecordShareResourceType;
  resource_id: string;
  new_owner_membership_id: string;
}): Promise<RecordOwnershipReassignmentResult> => {
  return invokeUoamAdmin('reassign-record-owner', params);
};

