import { isRevOSAccountActive } from '../dashboard/services/geminiResetTimeUtils';

export interface SeatCapacityOrganizationInput {
  id: string;
  name?: string | null;
  org_type: 'Personal' | 'Enterprise' | string;
  status?: string | null;
  owner_user_id?: string | null;
  active_license_count?: number | null;
  subscription?: {
    status?: string | null;
    purchased_licenses?: number | null;
  } | null;
}

export interface SeatCapacityUserInput {
  id: string;
  org_id?: string | null;
  organization_name?: string | null;
  is_active?: boolean;
  account_status?: string | null;
  expiration_date?: string | null;
  membership_status?: string | null;
}

export interface AllocatedSeatsSummary {
  allocatedSeats: number;
  purchasedSeats: number;
}

export const isSeatUserCompliantActive = (
  user: SeatCapacityUserInput,
  now: Date = new Date()
): boolean => {
  const accountStatus = String(user.account_status || 'active').toLowerCase();
  if (
    accountStatus === 'suspended' ||
    accountStatus === 'terminated' ||
    accountStatus === 'expired'
  ) {
    return false;
  }

  const membershipStatus = String(user.membership_status || 'active').toLowerCase();
  if (
    membershipStatus === 'removed' ||
    membershipStatus === 'suspended' ||
    membershipStatus === 'deactivated'
  ) {
    return false;
  }

  return isRevOSAccountActive(user.is_active !== false, user.expiration_date ?? null, now);
};

export const computeAllocatedSeatsSummary = (
  organizations: SeatCapacityOrganizationInput[],
  users: SeatCapacityUserInput[],
  now: Date = new Date()
): AllocatedSeatsSummary => {
  const usersById = new Map<string, SeatCapacityUserInput>();
  const usersByOrgId = new Map<string, SeatCapacityUserInput[]>();
  for (const u of users) {
    usersById.set(u.id, u);
    if (u.org_id) {
      const list = usersByOrgId.get(u.org_id) || [];
      list.push(u);
      usersByOrgId.set(u.org_id, list);
    }
  }

  let allocatedSeats = 0;
  let purchasedSeats = 0;

  for (const org of organizations) {
    const orgStatus = String(org.status || 'active').toLowerCase();
    if (orgStatus === 'closed' || orgStatus === 'terminated') {
      continue;
    }

    const subStatus = String(org.subscription?.status || 'active').toLowerCase();
    const orgIsActive =
      orgStatus === 'active' &&
      !['suspended', 'expired', 'canceled'].includes(subStatus);

    const orgPurchased =
      org.org_type === 'Personal'
        ? 1
        : Math.max(1, Number(org.subscription?.purchased_licenses ?? 1) || 1);

    if (org.org_type === 'Personal') {
      const matchedMap = new Map<string, SeatCapacityUserInput>();
      for (const u of usersByOrgId.get(org.id) || []) {
        matchedMap.set(u.id, u);
      }
      if (org.owner_user_id && usersById.has(org.owner_user_id)) {
        const ownerUser = usersById.get(org.owner_user_id)!;
        if (!ownerUser.org_id || ownerUser.org_id === org.id) {
          matchedMap.set(ownerUser.id, ownerUser);
        }
      }
      const matchedUsers = Array.from(matchedMap.values());

      if (users.length > 0 && matchedUsers.length === 0 && !org.owner_user_id) {
        continue;
      }

      purchasedSeats += orgPurchased;

      if (!orgIsActive) {
        continue;
      }

      if (matchedUsers.length > 0) {
        if (matchedUsers.some((u) => isSeatUserCompliantActive(u, now))) {
          allocatedSeats += 1;
        }
      } else if (users.length === 0) {
        if (Number(org.active_license_count ?? 0) > 0 || Boolean(org.owner_user_id)) {
          allocatedSeats += 1;
        }
      }
      continue;
    }

    purchasedSeats += orgPurchased;
    if (!orgIsActive) {
      continue;
    }

    let orgActiveSeats = Math.min(
      orgPurchased,
      Math.max(0, Number(org.active_license_count ?? 0) || 0)
    );

    if (users.length > 0) {
      const normalizedOrgName = (org.name || '').trim().toLowerCase();
      const orgMemberMap = new Map<string, SeatCapacityUserInput>();
      for (const u of usersByOrgId.get(org.id) || []) {
        orgMemberMap.set(u.id, u);
      }
      if (normalizedOrgName) {
        for (const u of users) {
          if (!u.org_id && (u.organization_name || '').trim().toLowerCase() === normalizedOrgName) {
            orgMemberMap.set(u.id, u);
          }
        }
      }
      const orgMembers = Array.from(orgMemberMap.values());
      if (orgMembers.length > 0) {
        const activeMembersCount = orgMembers.filter((u) => isSeatUserCompliantActive(u, now)).length;
        orgActiveSeats = Math.min(orgActiveSeats, activeMembersCount);
      }
    }

    allocatedSeats += orgActiveSeats;
  }

  return { allocatedSeats, purchasedSeats };
};
