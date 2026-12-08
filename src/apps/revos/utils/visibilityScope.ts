import { supabase } from '../../../lib/supabase';
import type { RecordShareResourceType } from '../types/uoam';
import {
  getActiveRevOSOrganizationId,
  getActiveRevOSUserId,
  resolveAuthenticatedRevOSUserId
} from './userIsolation';

export type RevOSVisibilityScope = 'my' | 'descendants' | 'team' | 'org';
export type RIScopeType = 'personal' | 'reporting_subtree' | 'unit_subtree' | 'organization';

export interface VisibilityScopeOption {
  value: RevOSVisibilityScope;
  riScope: RIScopeType;
  label: string;
  description: string;
}

export const VISIBILITY_SCOPE_OPTIONS: VisibilityScopeOption[] = [
  {
    value: 'my',
    riScope: 'personal',
    label: 'My Records',
    description: 'Records you own or directly shared with you'
  },
  {
    value: 'descendants',
    riScope: 'reporting_subtree',
    label: 'Descendants',
    description: 'Your records plus direct and indirect reports'
  },
  {
    value: 'team',
    riScope: 'unit_subtree',
    label: 'Team / Dept',
    description: 'Your unit subtree and reporting descendants'
  },
  {
    value: 'org',
    riScope: 'organization',
    label: 'Organization',
    description: 'All active organization records'
  }
];

export interface RevOSOwnershipRecord {
  id?: string | null;
  org_id?: string | null;
  owner_membership_id?: string | null;
  organizational_unit_id?: string | null;
  created_by?: string | null;
  creator_id?: string | null;
  user_id?: string | null;
  scope_type?: RIScopeType | string | null;
  scope_unit_id?: string | null;
  scope_membership_id?: string | null;
}

export interface RevOSVisibilityContext {
  userId: string;
  organizationId: string;
  membershipId: string | null;
  organizationalUnitId: string | null;
  roleKeys: string[];
  allowedScopes: RevOSVisibilityScope[];
  defaultScope: RevOSVisibilityScope;
  isOrgWide: boolean;
  isDeptAdmin: boolean;
  isManager: boolean;
  reportingDescendantMembershipIds: Set<string>;
  unitSubtreeIds: Set<string>;
  unitSubtreeMembershipIds: Set<string>;
  explicitShares: Map<string, 'view' | 'edit'>;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const mapVisibilityScopeToRIScope = (scope: RevOSVisibilityScope): RIScopeType => {
  switch (scope) {
    case 'my':
      return 'personal';
    case 'descendants':
      return 'reporting_subtree';
    case 'team':
      return 'unit_subtree';
    case 'org':
      return 'organization';
  }
};

export const mapRIScopeToVisibilityScope = (riScope?: string | null): RevOSVisibilityScope => {
  switch (String(riScope || '').toLowerCase()) {
    case 'organization':
      return 'org';
    case 'unit_subtree':
      return 'team';
    case 'reporting_subtree':
      return 'descendants';
    case 'personal':
    default:
      return 'my';
  }
};

export const getAllowedVisibilityScopes = (
  roleKeys: string[] = [],
  hasReportingDescendants = false,
  hasManagedUnits = false
): RevOSVisibilityScope[] => {
  const normalized = new Set(roleKeys.map((r) => String(r || '').toLowerCase()));
  if (normalized.has('org_owner') || normalized.has('org_admin')) {
    return ['my', 'descendants', 'team', 'org'];
  }
  if (normalized.has('dept_admin')) {
    return ['my', 'descendants', 'team'];
  }
  if (normalized.has('manager') || hasManagedUnits) {
    return ['my', 'descendants'];
  }
  if (hasReportingDescendants) {
    return ['my', 'descendants'];
  }
  return ['my'];
};

export const getDefaultVisibilityScope = (
  roleKeys: string[] = [],
  hasReportingDescendants = false
): RevOSVisibilityScope => {
  const normalized = new Set(roleKeys.map((r) => String(r || '').toLowerCase()));
  if (normalized.has('org_owner') || normalized.has('org_admin')) return 'org';
  if (normalized.has('dept_admin')) return 'team';
  if (normalized.has('manager') || hasReportingDescendants) return 'descendants';
  return 'my';
};

export const clampVisibilityScope = (
  requested: RevOSVisibilityScope | string | null | undefined,
  allowedScopes: RevOSVisibilityScope[],
  fallback?: RevOSVisibilityScope
): RevOSVisibilityScope => {
  const normalized = String(requested || '').toLowerCase() as RevOSVisibilityScope;
  if (allowedScopes.includes(normalized)) return normalized;
  if (fallback && allowedScopes.includes(fallback)) return fallback;
  return allowedScopes[allowedScopes.length - 1] || 'my';
};

export const buildShareMapKey = (resourceType: string, resourceId: string): string =>
  `${String(resourceType).toLowerCase()}:${String(resourceId)}`;

export const loadRevOSVisibilityContext = async (params?: {
  userId?: string | null;
  organizationId?: string | null;
  roleKeys?: string[];
}): Promise<RevOSVisibilityContext | null> => {
  const userId = await resolveAuthenticatedRevOSUserId(params?.userId || getActiveRevOSUserId());
  const organizationId = params?.organizationId || getActiveRevOSOrganizationId();
  if (!userId || !organizationId) return null;

  const emptyContext: RevOSVisibilityContext = {
    userId,
    organizationId,
    membershipId: null,
    organizationalUnitId: null,
    roleKeys: params?.roleKeys?.length ? params.roleKeys : ['member'],
    allowedScopes: getAllowedVisibilityScopes(params?.roleKeys || ['member']),
    defaultScope: getDefaultVisibilityScope(params?.roleKeys || ['member']),
    isOrgWide: false,
    isDeptAdmin: false,
    isManager: false,
    reportingDescendantMembershipIds: new Set<string>(),
    unitSubtreeIds: new Set<string>(),
    unitSubtreeMembershipIds: new Set<string>(),
    explicitShares: new Map<string, 'view' | 'edit'>()
  };

  try {
    const { data: membership } = await supabase
      .from('organization_memberships')
      .select('id, organizational_unit_id, membership_role, status')
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .eq('status', 'active')
      .maybeSingle();

    if (!membership?.id) {
      return emptyContext;
    }

    const membershipId = String(membership.id);
    const organizationalUnitId = membership.organizational_unit_id
      ? String(membership.organizational_unit_id)
      : null;

    let resolvedRoleKeys = [...(params?.roleKeys || [])];
    if (resolvedRoleKeys.length === 0) {
      const { data: roleRows } = await supabase
        .from('membership_role_assignments')
        .select('role_id, organization_roles(role_key)')
        .eq('organization_id', organizationId)
        .eq('membership_id', membershipId);

      const extracted = (roleRows || [])
        .map((r: any) => r?.organization_roles?.role_key)
        .filter((k: any): k is string => typeof k === 'string' && k.trim().length > 0);

      if (extracted.length > 0) {
        resolvedRoleKeys = extracted;
      } else if (membership.membership_role === 'owner') {
        resolvedRoleKeys = ['org_owner'];
      } else if (membership.membership_role === 'admin') {
        resolvedRoleKeys = ['org_admin'];
      } else {
        resolvedRoleKeys = ['member'];
      }
    }

    const roleSet = new Set(resolvedRoleKeys.map((r) => r.toLowerCase()));
    const isOrgWide = roleSet.has('org_owner') || roleSet.has('org_admin');
    const isDeptAdmin = roleSet.has('dept_admin');
    const isManager = roleSet.has('manager');

    const [
      { data: reportingRows },
      { data: orgUnits },
      { data: unitClosureRows },
      { data: orgMembers },
      { data: shareRows }
    ] = await Promise.all([
      supabase
        .from('membership_reporting_closure')
        .select('descendant_membership_id, depth')
        .eq('organization_id', organizationId)
        .eq('ancestor_membership_id', membershipId),
      supabase
        .from('organization_units')
        .select('id, manager_membership_id, status')
        .eq('organization_id', organizationId)
        .eq('status', 'active'),
      supabase
        .from('organization_unit_closure')
        .select('ancestor_unit_id, descendant_unit_id')
        .eq('organization_id', organizationId),
      supabase
        .from('organization_memberships')
        .select('id, organizational_unit_id, status')
        .eq('organization_id', organizationId)
        .eq('status', 'active'),
      supabase
        .from('record_access_shares')
        .select('resource_type, resource_id, access_level')
        .eq('organization_id', organizationId)
        .eq('target_membership_id', membershipId)
    ]);

    const reportingDescendantMembershipIds = new Set<string>([membershipId]);
    let hasDescendantReports = false;
    for (const row of reportingRows || []) {
      const descId = row?.descendant_membership_id ? String(row.descendant_membership_id) : null;
      if (descId) {
        reportingDescendantMembershipIds.add(descId);
        if (descId !== membershipId && Number(row.depth ?? 1) >= 1) {
          hasDescendantReports = true;
        }
      }
    }

    const anchorUnitIds = new Set<string>();
    if (organizationalUnitId) anchorUnitIds.add(organizationalUnitId);
    for (const u of orgUnits || []) {
      if (u?.manager_membership_id === membershipId && u?.id) {
        anchorUnitIds.add(String(u.id));
      }
    }

    const unitSubtreeIds = new Set<string>(anchorUnitIds);
    for (const edge of unitClosureRows || []) {
      const anc = edge?.ancestor_unit_id ? String(edge.ancestor_unit_id) : null;
      const desc = edge?.descendant_unit_id ? String(edge.descendant_unit_id) : null;
      if (anc && desc && anchorUnitIds.has(anc)) {
        unitSubtreeIds.add(desc);
      }
    }

    const unitSubtreeMembershipIds = new Set<string>([membershipId]);
    for (const m of orgMembers || []) {
      if (m?.id && m?.organizational_unit_id && unitSubtreeIds.has(String(m.organizational_unit_id))) {
        unitSubtreeMembershipIds.add(String(m.id));
      }
    }

    const explicitShares = new Map<string, 'view' | 'edit'>();
    for (const s of shareRows || []) {
      if (s?.resource_type && s?.resource_id) {
        const level = s.access_level === 'edit' ? 'edit' : 'view';
        explicitShares.set(buildShareMapKey(String(s.resource_type), String(s.resource_id)), level);
      }
    }

    const allowedScopes = getAllowedVisibilityScopes(
      resolvedRoleKeys,
      hasDescendantReports,
      anchorUnitIds.size > 0 && isDeptAdmin
    );
    const defaultScope = getDefaultVisibilityScope(resolvedRoleKeys, hasDescendantReports);

    return {
      userId,
      organizationId,
      membershipId,
      organizationalUnitId,
      roleKeys: resolvedRoleKeys,
      allowedScopes,
      defaultScope,
      isOrgWide,
      isDeptAdmin,
      isManager,
      reportingDescendantMembershipIds,
      unitSubtreeIds,
      unitSubtreeMembershipIds,
      explicitShares
    };
  } catch (err) {
    console.warn('Unable to resolve RevOS visibility context, defaulting to personal scope:', err);
    return emptyContext;
  }
};

export const getRecordCreatorUserId = (record: RevOSOwnershipRecord): string | null => {
  if (record.created_by && UUID_REGEX.test(String(record.created_by))) {
    return String(record.created_by);
  }
  if (record.creator_id && UUID_REGEX.test(String(record.creator_id))) {
    return String(record.creator_id);
  }
  if (record.user_id && UUID_REGEX.test(String(record.user_id))) {
    return String(record.user_id);
  }
  return null;
};

export const isRecordOwnedByCaller = (
  record: RevOSOwnershipRecord,
  ctx: RevOSVisibilityContext
): boolean => {
  if (record.owner_membership_id && ctx.membershipId) {
    return String(record.owner_membership_id) === ctx.membershipId;
  }
  const creatorUid = getRecordCreatorUserId(record);
  return Boolean(creatorUid && creatorUid === ctx.userId);
};

export const getExplicitShareLevel = (
  record: RevOSOwnershipRecord,
  ctx: RevOSVisibilityContext,
  resourceType?: RecordShareResourceType
): 'view' | 'edit' | null => {
  if (!resourceType || !record.id) return null;
  return ctx.explicitShares.get(buildShareMapKey(resourceType, String(record.id))) || null;
};

export const isRecordVisibleInScope = (
  record: RevOSOwnershipRecord,
  scope: RevOSVisibilityScope,
  ctx: RevOSVisibilityContext,
  resourceType?: RecordShareResourceType
): boolean => {
  if (record.org_id && String(record.org_id) !== ctx.organizationId) {
    return false;
  }

  // Enforce scope ceiling: a caller cannot request a wider scope than their role allows
  const effectiveScope = clampVisibilityScope(scope, ctx.allowedScopes, ctx.defaultScope);

  // Additional scope-ceiling protection for RI runs
  if (resourceType === 'ri_analysis_run' && record.scope_type) {
    const shareLevel = getExplicitShareLevel(record, ctx, 'ri_analysis_run');
    if (!shareLevel && !ctx.isOrgWide) {
      const runScope = String(record.scope_type).toLowerCase();
      if (runScope === 'organization') return false;
      if (runScope === 'unit_subtree' && !ctx.isDeptAdmin) return false;
      if (runScope === 'reporting_subtree' && !ctx.isManager && !ctx.isDeptAdmin) return false;
    }
  }

  if (effectiveScope === 'org') {
    return ctx.isOrgWide;
  }

  const owned = isRecordOwnedByCaller(record, ctx);
  if (owned) return true;

  const shareLevel = getExplicitShareLevel(record, ctx, resourceType);
  if (shareLevel) return true;

  if (effectiveScope === 'my') {
    return false;
  }

  const ownerMemId = record.owner_membership_id ? String(record.owner_membership_id) : null;
  const isReportingDescendant = Boolean(
    ownerMemId && ctx.reportingDescendantMembershipIds.has(ownerMemId)
  );

  if (effectiveScope === 'descendants') {
    return isReportingDescendant;
  }

  if (effectiveScope === 'team') {
    if (isReportingDescendant) return true;
    const recordUnitId = record.organizational_unit_id ? String(record.organizational_unit_id) : null;
    if (recordUnitId && ctx.unitSubtreeIds.has(recordUnitId)) return true;
    if (ownerMemId && ctx.unitSubtreeMembershipIds.has(ownerMemId)) return true;
    return false;
  }

  return false;
};

export const canEditRevOSRecordClient = (
  record: RevOSOwnershipRecord,
  ctx: RevOSVisibilityContext | null,
  resourceType?: RecordShareResourceType
): boolean => {
  if (!ctx) return true; // If context hasn't hydrated yet, backend RLS / Edge Function remains authoritative
  if (record.org_id && String(record.org_id) !== ctx.organizationId) return false;
  if (ctx.isOrgWide) return true;
  if (isRecordOwnedByCaller(record, ctx)) return true;
  const shareLevel = getExplicitShareLevel(record, ctx, resourceType);
  return shareLevel === 'edit';
};

export const canDeleteRevOSRecordClient = (
  record: RevOSOwnershipRecord,
  ctx: RevOSVisibilityContext | null
): boolean => {
  if (!ctx) return true;
  if (record.org_id && String(record.org_id) !== ctx.organizationId) return false;
  if (ctx.isOrgWide) return true;
  return isRecordOwnedByCaller(record, ctx);
};

export const verifyRecordAccessRpc = async (params: {
  resourceType: RecordShareResourceType;
  resourceId: string;
  accessMode: 'view' | 'edit' | 'delete';
  organizationId?: string | null;
}): Promise<boolean> => {
  try {
    const { data, error } = await supabase.rpc('can_access_revos_record', {
      p_resource_type: params.resourceType,
      p_resource_id: params.resourceId,
      p_access_mode: params.accessMode,
      p_organization_id: params.organizationId ?? getActiveRevOSOrganizationId()
    });
    if (error) {
      console.warn('can_access_revos_record RPC fallback:', error.message);
      return true;
    }
    return Boolean(data);
  } catch {
    return true;
  }
};
