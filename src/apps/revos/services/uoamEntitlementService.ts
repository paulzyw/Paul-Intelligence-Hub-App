import { invokeAuthAdmin } from './authAdminService';
import type {
  EngineEntitlementKey,
  MembershipLicenseAllocationRecord,
  OrganizationEngineEntitlementRecord,
  OrganizationLifecycleStatus,
  OrganizationRecord,
  OrganizationSubscriptionRecord,
  PlatformEntitlementSettings
} from '../types/uoam';

export interface PlatformAiCreditDefinitionRecord {
  id: string;
  created_by: string;
  updated_by?: string | null;
  ai_model: string;
  input_price_currency: string;
  input_token_price_per_million: number;
  output_price_currency: string;
  output_token_price_per_million: number;
  credit_input_tokens: number;
  credit_output_tokens: number;
  equivalent_currency: string;
  one_unit_credit_equivalent: number;
  is_platform_global?: boolean;
  created_at: string;
  updated_at: string;
}

export interface PlatformOrganizationSummary extends OrganizationRecord {
  subscription: OrganizationSubscriptionRecord | null;
  engine_entitlements: OrganizationEngineEntitlementRecord[];
  active_license_count: number;
}

export interface OrganizationLicenseMemberView {
  id: string;
  user_id: string;
  membership_role: 'owner' | 'admin' | 'member';
  status: string;
  job_title?: string | null;
  organizational_unit_id?: string | null;
  joined_at?: string | null;
  email: string | null;
  full_name: string | null;
  license_allocation: MembershipLicenseAllocationRecord | null;
}

export const getEntitlementSummaryBackend = async (organizationId?: string): Promise<{
  status: string;
  organization: OrganizationRecord | null;
  subscription: OrganizationSubscriptionRecord | null;
  engine_entitlements: Record<string, boolean>;
  license_allocated: boolean;
  platform_settings: PlatformEntitlementSettings;
  ai_credit_definitions: PlatformAiCreditDefinitionRecord[];
}> => {
  return invokeAuthAdmin(
    'get-entitlement-summary',
    organizationId ? { organization_id: organizationId } : {}
  );
};

export const listOrganizationLicensesBackend = async (organizationId: string): Promise<{
  status: string;
  organization: OrganizationRecord;
  subscription: OrganizationSubscriptionRecord | null;
  engine_entitlements: OrganizationEngineEntitlementRecord[];
  members: OrganizationLicenseMemberView[];
  active_license_count: number;
}> => {
  return invokeAuthAdmin('list-organization-licenses', { organization_id: organizationId });
};

export const allocateMemberLicenseBackend = async (params: {
  organizationId: string;
  membershipId: string;
  licenseType?: string;
}): Promise<{ status: string; allocation: MembershipLicenseAllocationRecord }> => {
  return invokeAuthAdmin('allocate-member-license', {
    organization_id: params.organizationId,
    membership_id: params.membershipId,
    license_type: params.licenseType || 'revos_seat'
  });
};

export const revokeMemberLicenseBackend = async (params: {
  organizationId: string;
  membershipId: string;
  licenseType?: string;
}): Promise<{ status: string; allocation: MembershipLicenseAllocationRecord | null }> => {
  return invokeAuthAdmin('revoke-member-license', {
    organization_id: params.organizationId,
    membership_id: params.membershipId,
    license_type: params.licenseType || 'revos_seat'
  });
};

export const getPlatformEntitlementConfigBackend = async (): Promise<{
  status: string;
  settings: PlatformEntitlementSettings;
  ai_credit_definitions: PlatformAiCreditDefinitionRecord[];
  organizations: PlatformOrganizationSummary[];
}> => {
  return invokeAuthAdmin('get-platform-entitlement-config');
};

export const updatePlatformEntitlementSettingsBackend = async (params: {
  default_expiration_retention_days: number;
  enterprise_custom_retention_enabled: boolean;
  default_personal_rpm_limit: number;
  default_personal_rpd_limit: number;
}): Promise<{ status: string; settings: PlatformEntitlementSettings }> => {
  return invokeAuthAdmin('update-platform-entitlement-settings', params);
};

export const upsertAiCreditDefinitionBackend = async (params: {
  ai_model: string;
  input_price_currency?: string;
  input_token_price_per_million: number;
  output_price_currency?: string;
  output_token_price_per_million: number;
  credit_input_tokens: number;
  credit_output_tokens: number;
  equivalent_currency?: string;
  one_unit_credit_equivalent?: number;
}): Promise<{ status: string; definition: PlatformAiCreditDefinitionRecord }> => {
  return invokeAuthAdmin('upsert-ai-credit-definition', params);
};

export const deleteAiCreditDefinitionBackend = async (id: string): Promise<{
  status: string;
  id: string;
}> => {
  return invokeAuthAdmin('delete-ai-credit-definition', { id });
};

export const createEnterpriseOrganizationBackend = async (params: {
  name: string;
  admin_email: string;
  admin_full_name?: string;
  admin_password?: string;
  admin_mode?: 'create' | 'invite';
  assign_as_owner?: boolean;
  retention_days?: number;
  purchased_licenses?: number;
  org_rpm_limit?: number;
  org_rpd_limit?: number;
  org_ai_credit_pool?: number;
  gtmos_campaigns_quantity?: number;
  leads_quantity?: number;
  pipeline_opportunities_quantity?: number;
  ve_business_case_quantity?: number;
  expires_at?: string | null;
  plan_code?: string;
  plan_name?: string;
  engine_entitlements?: Partial<Record<EngineEntitlementKey, boolean>>;
  entitlement_overrides?: Record<string, boolean>;
  industry?: string;
  country?: string;
  region?: string;
  description?: string;
  website?: string;
  admin_job_title?: string;
  redirect_to?: string;
}): Promise<{
  status: string;
  organization: OrganizationRecord;
  initial_admin: {
    user_id: string;
    email: string;
    membership_id: string | null;
    mode: 'linked_existing' | 'created' | 'invited';
  };
}> => {
  return invokeAuthAdmin('create-enterprise-organization', params);
};

export const updateOrganizationEntitlementsBackend = async (params: {
  organization_id: string;
  retention_days?: number;
  status?: OrganizationLifecycleStatus;
  name?: string;
  plan_code?: string;
  plan_name?: string;
  subscription_status?: OrganizationSubscriptionRecord['status'];
  purchased_licenses?: number;
  org_rpm_limit?: number;
  org_rpd_limit?: number;
  org_ai_credit_pool?: number;
  gtmos_campaigns_quantity?: number;
  leads_quantity?: number;
  pipeline_opportunities_quantity?: number;
  ve_business_case_quantity?: number;
  expires_at?: string | null;
  engine_entitlements?: Partial<Record<EngineEntitlementKey, boolean>>;
}): Promise<{
  status: string;
  organization_id: string;
  subscription: OrganizationSubscriptionRecord | null;
}> => {
  return invokeAuthAdmin('update-organization-entitlements', params);
};
