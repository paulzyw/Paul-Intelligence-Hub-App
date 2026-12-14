export interface AiCreditSummaryOrganizationInput {
  id: string;
  name?: string | null;
  org_type: 'Personal' | 'Enterprise' | string;
  status?: string | null;
  subscription?: {
    org_ai_credit_pool?: number | null;
    org_ai_credits_used?: number | null;
  } | null;
}

export interface AiCreditSummaryUserInput {
  id: string;
  role?: string | null;
  org_id?: string | null;
  organization_type?: string | null;
  organization_name?: string | null;
  account_status?: string | null;
  ai_credit_monthly_limit?: number | null;
  ai_credits_consumed?: number | null;
}

export interface AiCreditConsumptionLookupEntry {
  ai_credits_consumed?: number | null;
}

export interface PlatformAiCreditSummary {
  entitledAiCredits: number;
  consumedAiCredits: number;
}

const isEnterpriseAdminRole = (role?: string | null): boolean =>
  role === 'super_admin' || role === 'revos_admin' || role === 'enterprise_user';

export const formatAiCreditSummaryNumber = (value: number): string => {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  return Number(safe.toFixed(4)).toLocaleString(undefined, { maximumFractionDigits: 4 });
};

export const computePlatformAiCreditSummary = ({
  organizations,
  users,
  aiCreditByOrgId = {},
  aiCreditByUserId = {},
}: {
  organizations: AiCreditSummaryOrganizationInput[];
  users: AiCreditSummaryUserInput[];
  aiCreditByOrgId?: Record<string, AiCreditConsumptionLookupEntry | undefined>;
  aiCreditByUserId?: Record<string, AiCreditConsumptionLookupEntry | undefined>;
}): PlatformAiCreditSummary => {
  const enterpriseOrgs = organizations.filter((o) => o.org_type === 'Enterprise');
  const enterpriseMemberUserIds = new Set<string>();

  for (const org of enterpriseOrgs) {
    const normalizedOrgName = (org.name || '').toLowerCase().trim();
    for (const u of users) {
      if (
        (u.org_id && u.org_id === org.id) ||
        (u.organization_name &&
          normalizedOrgName &&
          u.organization_name.toLowerCase().trim() === normalizedOrgName) ||
        u.organization_type === 'Enterprise'
      ) {
        enterpriseMemberUserIds.add(u.id);
      }
    }
  }

  let entitledAiCredits = 0;
  let consumedAiCredits = 0;

  // 1. Enterprise workspaces: sum shared organization AI credit pool & usage once per org (no per-member double-counting)
  for (const org of enterpriseOrgs) {
    const orgStatus = String(org.status || 'active').toLowerCase();
    if (orgStatus === 'closed' || orgStatus === 'terminated') {
      continue;
    }

    const normalizedOrgName = (org.name || '').toLowerCase().trim();
    const members = users.filter((u) => {
      if (u.org_id && u.org_id === org.id) return true;
      if (
        u.organization_name &&
        normalizedOrgName &&
        u.organization_name.toLowerCase().trim() === normalizedOrgName
      ) {
        return true;
      }
      return false;
    });

    const adminUser = members.find((m) => isEnterpriseAdminRole(m.role)) || members[0];
    const orgAiCreditPool = Math.max(
      0,
      Number(org.subscription?.org_ai_credit_pool ?? adminUser?.ai_credit_monthly_limit ?? 1000) || 0
    );
    const orgAiCreditsConsumed = Math.max(
      0,
      Number(
        aiCreditByOrgId[org.id]?.ai_credits_consumed ??
          org.subscription?.org_ai_credits_used ??
          adminUser?.ai_credits_consumed ??
          0
      ) || 0
    );

    entitledAiCredits += orgAiCreditPool;
    consumedAiCredits += orgAiCreditsConsumed;
  }

  // 2. Personal workspaces: sum per personal account matching the User Role Management directory
  const orgById = new Map<string, AiCreditSummaryOrganizationInput>();
  for (const org of organizations) {
    orgById.set(org.id, org);
  }

  const personalUsers = users.filter((u) => !enterpriseMemberUserIds.has(u.id));
  for (const u of personalUsers) {
    const accountStatus = String(u.account_status || 'active').toLowerCase();
    if (accountStatus === 'terminated') {
      continue;
    }

    const personalOrg = u.org_id ? orgById.get(u.org_id) : undefined;
    if (personalOrg) {
      const personalOrgStatus = String(personalOrg.status || 'active').toLowerCase();
      if (personalOrgStatus === 'closed' || personalOrgStatus === 'terminated') {
        continue;
      }
    }

    const personalAiCredit = Math.max(
      0,
      Number(u.ai_credit_monthly_limit ?? personalOrg?.subscription?.org_ai_credit_pool ?? 100) || 0
    );
    const personalAiCreditsConsumed = Math.max(
      0,
      Number(
        (u.org_id ? aiCreditByOrgId[u.org_id]?.ai_credits_consumed : undefined) ??
          aiCreditByUserId[u.id]?.ai_credits_consumed ??
          u.ai_credits_consumed ??
          personalOrg?.subscription?.org_ai_credits_used ??
          0
      ) || 0
    );

    entitledAiCredits += personalAiCredit;
    consumedAiCredits += personalAiCreditsConsumed;
  }

  return {
    entitledAiCredits,
    consumedAiCredits,
  };
};
