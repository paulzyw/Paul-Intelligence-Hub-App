import { supabase } from '../../../lib/supabase';
import { UserRole } from '../../../types';
import type {
  OrganizationLifecycleStatus,
  OrganizationMembershipRecord,
  OrganizationSubscriptionRecord
} from '../types/uoam';

export type RevosAccountStatus = 'active' | 'suspended' | 'expired' | 'terminated';

export interface RevosOrganizationInfo {
  id: string;
  name: string;
  org_type: 'Personal' | 'Enterprise';
  status: OrganizationLifecycleStatus;
  retention_days?: number;
}

export interface AvailableOrganizationContext {
  id: string;
  name: string;
  org_type: 'Personal' | 'Enterprise';
  status: OrganizationLifecycleStatus;
  retention_days: number;
  membership_id: string;
  membership_role: 'owner' | 'admin' | 'member';
  membership_status: string;
  organizational_unit_id: string | null;
}

export type RevosFeatureKey =
  | 'gtmos'
  | 'lead_qualification'
  | 'pipeline_assessment'
  | 'revenue_intelligence'
  | 'governance_console';

export const REVOS_FEATURE_OPTIONS: Array<{ key: RevosFeatureKey; label: string }> = [
  { key: 'gtmos', label: 'GTMOS Engine' },
  { key: 'lead_qualification', label: 'Lead Qualification' },
  { key: 'pipeline_assessment', label: 'Pipeline Assessment' },
  { key: 'revenue_intelligence', label: 'Revenue Intelligence' },
  { key: 'governance_console', label: 'Governance Console' }
];

export interface BackendSessionContext {
  status: string;
  profile: {
    id: string;
    email: string;
    full_name?: string;
    role: UserRole;
    created_at: string;
  };
  revos_profile: {
    id: string;
    org_id?: string | null;
    role: string;
    is_active: boolean;
    account_status?: RevosAccountStatus;
    api_usage_quota: number;
    rpm_limit: number;
    rpd_limit: number;
    ai_credit_monthly_limit?: number;
    gtmos_campaigns_quantity?: number;
    leads_quantity?: number;
    pipeline_opportunities_quantity?: number;
    ve_business_case_quantity?: number;
    gtmos_campaigns_quantity_used?: number;
    leads_quantity_used?: number;
    pipeline_opportunities_quantity_used?: number;
    ve_business_case_quantity_used?: number | null;
    data_retention_days?: number;
    valid_days?: number | null;
    organization_type: 'Personal' | 'Enterprise';
    expiration_date: string | null;
  } | null;
  organization: RevosOrganizationInfo | null;
  active_membership?: OrganizationMembershipRecord | null;
  available_organizations?: AvailableOrganizationContext[];
  org_role_keys?: string[];
  org_permissions?: string[];
  subscription?: OrganizationSubscriptionRecord | null;
  engine_entitlements?: Record<string, boolean>;
  license_allocated?: boolean;
  account_status: RevosAccountStatus;
  authorized: boolean;
  authorization_code: string | null;
  authorization_message: string | null;
  entitlements: string[];
}

export interface BackendAdminIdentity {
  id: string;
  email: string;
  full_name?: string;
  role: string;
  is_active: boolean;
  account_status?: RevosAccountStatus;
  api_usage_quota: number;
  rpm_limit: number;
  rpd_limit: number;
  ai_credit_monthly_limit?: number;
  input_token_per_month?: number;
  output_token_per_month?: number;
  ai_credits_consumed?: number;
  gtmos_campaigns_quantity?: number;
  leads_quantity?: number;
  pipeline_opportunities_quantity?: number;
  ve_business_case_quantity?: number;
  gtmos_campaigns_quantity_used?: number;
  leads_quantity_used?: number;
  pipeline_opportunities_quantity_used?: number;
  ve_business_case_quantity_used?: number | null;
  data_retention_days?: number;
  valid_days?: number | null;
  organization_type: 'Personal' | 'Enterprise';
  org_id?: string | null;
  organization_name?: string | null;
  membership_id?: string | null;
  membership_role?: string | null;
  membership_status?: string;
  expiration_date: string | null;
  suspended_at?: string | null;
  terminated_at?: string | null;
  email_confirmed?: boolean;
  entitlement_overrides?: Record<string, boolean>;
  created_at: string;
}

export const invokeAuthAdmin = async <T = any>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> => {
  const { data, error } = await supabase.functions.invoke('revos-auth-admin', {
    body: { action, ...payload }
  });

  if (error) {
    let detailedMessage = error.message || 'Backend authentication operation failed.';
    try {
      const ctx = (error as any)?.context;
      if (ctx && typeof ctx.json === 'function') {
        const errBody = await ctx.json();
        if (errBody?.error) detailedMessage = String(errBody.error);
      }
    } catch {
      // keep default error message
    }
    throw new Error(detailedMessage);
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String((data as any).error));
  }

  return data as T;
};

export const registerAccountBackend = async (params: {
  email: string;
  password: string;
  fullName: string;
  termsAccepted: boolean;
  emailRedirectTo?: string;
}): Promise<{
  status: string;
  requires_email_verification: boolean;
  message: string;
}> => {
  return invokeAuthAdmin('register-account', {
    email: params.email,
    password: params.password,
    full_name: params.fullName,
    terms_accepted: params.termsAccepted,
    email_redirect_to: params.emailRedirectTo
  });
};

export const resolveSessionContextBackend = async (
  organizationId?: string
): Promise<BackendSessionContext> => {
  return invokeAuthAdmin<BackendSessionContext>(
    'resolve-session-context',
    organizationId ? { organization_id: organizationId } : {}
  );
};

export const verifyFeatureAccessBackend = async (
  featureKey: RevosFeatureKey,
  organizationId?: string
): Promise<{
  authorized: boolean;
  code?: string;
  message?: string;
  role?: string;
  org_id?: string | null;
  membership_id?: string | null;
  organizational_unit_id?: string | null;
  organization_type?: 'Personal' | 'Enterprise';
  license_allocated?: boolean;
  entitlements?: string[];
}> => {
  return invokeAuthAdmin('verify-access', {
    feature_key: featureKey,
    ...(organizationId ? { organization_id: organizationId } : {})
  });
};

export const listIdentitiesBackend = async (): Promise<{
  identities: BackendAdminIdentity[];
  organizations: RevosOrganizationInfo[];
}> => {
  return invokeAuthAdmin('list-identities');
};

export const provisionIdentityBackend = async (params: {
  email: string;
  password?: string;
  full_name: string;
  role: string;
  organization_type: 'Personal' | 'Enterprise';
  organization_name?: string;
  org_id?: string | null;
  is_active: boolean;
  api_usage_quota: number;
  rpm_limit: number;
  rpd_limit: number;
  ai_credit_monthly_limit?: number;
  gtmos_campaigns_quantity?: number;
  leads_quantity?: number;
  pipeline_opportunities_quantity?: number;
  ve_business_case_quantity?: number;
  data_retention_days?: number;
  expiration_date: string | null;
}): Promise<{ status: string; user_id: string; email: string; role: string }> => {
  return invokeAuthAdmin('provision-identity', params);
};

export const inviteEnterpriseUserBackend = async (params: {
  email: string;
  password?: string;
  full_name: string;
  role: string;
  organization_name?: string;
  org_id?: string | null;
  is_active: boolean;
  api_usage_quota: number;
  rpm_limit: number;
  rpd_limit: number;
  ai_credit_monthly_limit?: number;
  gtmos_campaigns_quantity?: number;
  leads_quantity?: number;
  pipeline_opportunities_quantity?: number;
  ve_business_case_quantity?: number;
  data_retention_days?: number;
  expiration_date: string | null;
  redirect_to?: string;
}): Promise<{ status: string; user_id: string; email: string; role: string }> => {
  return invokeAuthAdmin('invite-enterprise-user', {
    ...params,
    organization_type: 'Enterprise'
  });
};

export const updateIdentityBackend = async (params: {
  user_id: string;
  full_name: string;
  role: string;
  is_active: boolean;
  account_status?: RevosAccountStatus;
  api_usage_quota: number;
  rpm_limit: number;
  rpd_limit: number;
  ai_credit_monthly_limit?: number;
  gtmos_campaigns_quantity?: number;
  leads_quantity?: number;
  pipeline_opportunities_quantity?: number;
  ve_business_case_quantity?: number;
  data_retention_days?: number;
  organization_type: 'Personal' | 'Enterprise';
  expiration_date: string | null;
  entitlement_overrides?: Record<string, boolean>;
}): Promise<{ status: string; user_id: string }> => {
  return invokeAuthAdmin('update-identity', params);
};

export const setAccountStatusBackend = async (
  userId: string,
  accountStatus: 'active' | 'suspended',
  reason?: string
): Promise<{ status: string; user_id: string; account_status: string }> => {
  return invokeAuthAdmin('set-account-status', {
    user_id: userId,
    account_status: accountStatus,
    reason
  });
};

export const updateUserEntitlementsBackend = async (
  userId: string,
  entitlements: Record<string, boolean>
): Promise<{ status: string; user_id: string }> => {
  return invokeAuthAdmin('update-user-entitlements', {
    user_id: userId,
    entitlements
  });
};

export const terminateIdentityBackend = async (
  userId: string,
  immediate = true
): Promise<{ status: string; user_id: string; immediate: boolean }> => {
  return invokeAuthAdmin('terminate-identity', {
    user_id: userId,
    immediate
  });
};

export const runLifecycleMaintenanceBackend = async (): Promise<{
  status: string;
  expired_accounts_updated: number;
  purged_accounts_deleted: number;
  monthly_ai_credits_reset?: number;
}> => {
  return invokeAuthAdmin('run-lifecycle-maintenance');
};
