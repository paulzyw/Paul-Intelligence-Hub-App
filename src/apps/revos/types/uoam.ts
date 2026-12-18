/**
 * Unified Organization & Access Management System (UOAMS) Domain Types
 * Foundation contracts for Organization Context, Hierarchies, Permissions,
 * Subscriptions, Licenses, and Record Access Sharing.
 */

export type OrganizationLifecycleStatus =
  | 'pending_setup'
  | 'active'
  | 'suspended'
  | 'expired'
  | 'closed'
  | 'terminated';

export type MembershipLifecycleStatus =
  | 'invited'
  | 'active'
  | 'suspended'
  | 'deactivated'
  | 'removed';

export type OrganizationUnitType =
  | 'business_unit'
  | 'department'
  | 'team'
  | 'division'
  | 'region';

export type OrganizationRoleKey =
  | 'org_owner'
  | 'org_admin'
  | 'dept_admin'
  | 'manager'
  | 'member';

export type DataAccessScope =
  | 'personal'
  | 'team'
  | 'department'
  | 'business_unit'
  | 'hierarchical_descendants'
  | 'organization';

export type EngineEntitlementKey =
  | 'gtmos'
  | 'lead_qualification'
  | 'pipeline_assessment'
  | 'revenue_intelligence'
  | 'value_engineering';

export type RecordShareResourceType =
  | 'gtmos_strategy'
  | 'mql_campaign'
  | 'mql_lead'
  | 'opportunity'
  | 'pipeline_opportunity'
  | 'ri_analysis_run'
  | 've_project';

export interface PlatformEntitlementSettings {
  setting_key: string;
  default_expiration_retention_days: number;
  enterprise_custom_retention_enabled: boolean;
  default_personal_rpm_limit: number;
  default_personal_rpd_limit: number;
  updated_at: string;
}

export interface OrganizationRecord {
  id: string;
  name: string;
  org_type: 'Personal' | 'Enterprise';
  status: OrganizationLifecycleStatus;
  owner_user_id: string | null;
  industry?: string | null;
  country?: string | null;
  region?: string | null;
  description?: string | null;
  website?: string | null;
  logo_url?: string | null;
  retention_days: number;
  created_at: string;
  updated_at: string;
}

export interface OrganizationMembershipRecord {
  id: string;
  organization_id: string;
  user_id: string;
  membership_role: 'owner' | 'admin' | 'member';
  status: MembershipLifecycleStatus;
  job_title?: string | null;
  organizational_unit_id?: string | null;
  invited_by?: string | null;
  joined_at?: string | null;
  suspended_at?: string | null;
  deactivated_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrganizationUnitRecord {
  id: string;
  organization_id: string;
  parent_unit_id: string | null;
  name: string;
  unit_type: OrganizationUnitType;
  description?: string | null;
  manager_membership_id?: string | null;
  status: 'active' | 'archived';
  created_at: string;
  updated_at: string;
}

export interface ReportingRelationshipRecord {
  id: string;
  organization_id: string;
  membership_id: string;
  manager_membership_id: string;
  created_at: string;
  updated_at: string;
}

export interface OrganizationSubscriptionRecord {
  id: string;
  organization_id: string;
  plan_code: string;
  plan_name: string;
  status: 'pending_setup' | 'trialing' | 'active' | 'past_due' | 'suspended' | 'expired' | 'canceled';
  purchased_licenses: number;
  retention_days: number;
  org_rpm_limit: number;
  org_rpd_limit: number;
  org_ai_credit_pool: number;
  org_ai_credits_used: number;
  input_token_per_month?: number;
  output_token_per_month?: number;
  ai_credit_reset_month?: string;
  gtmos_campaigns_quantity?: number;
  leads_quantity?: number;
  pipeline_opportunities_quantity?: number;
  ve_business_case_quantity?: number;
  gtmos_campaigns_quantity_used?: number;
  leads_quantity_used?: number;
  pipeline_opportunities_quantity_used?: number;
  ve_business_case_quantity_used?: number | null;
  valid_period_mode?: 'fixed_days' | 'purchased_period' | 'configurable';
  valid_days?: number | null;
  starts_at: string;
  expires_at: string | null;
}

export interface OrganizationEngineEntitlementRecord {
  id: string;
  organization_id: string;
  engine_key: EngineEntitlementKey;
  is_enabled: boolean;
  granted_by?: string | null;
  updated_at: string;
}

export interface MembershipLicenseAllocationRecord {
  id: string;
  organization_id: string;
  membership_id: string;
  license_type: string;
  status: 'active' | 'revoked';
  allocated_by?: string | null;
  allocated_at: string;
  revoked_at?: string | null;
}

export interface OrganizationRoleRecord {
  id: string;
  organization_id: string | null;
  role_key: OrganizationRoleKey | string;
  role_name: string;
  description?: string | null;
  default_data_scope: DataAccessScope;
  is_system_role: boolean;
}

export interface RecordAccessShareRecord {
  id: string;
  organization_id: string;
  resource_type: RecordShareResourceType;
  resource_id: string;
  target_membership_id: string;
  access_level: 'view' | 'edit';
  granted_by_membership_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrganizationInvitationRecord {
  id: string;
  organization_id: string;
  email: string;
  role_key: OrganizationRoleKey | string;
  organizational_unit_id?: string | null;
  manager_membership_id?: string | null;
  job_title?: string | null;
  allocate_seat_license: boolean;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  invited_by?: string | null;
  expires_at: string;
  accepted_at?: string | null;
  revoked_at?: string | null;
  created_at: string;
  organization?: Pick<OrganizationRecord, 'id' | 'name' | 'org_type' | 'status'> | null;
}

export interface OrganizationHierarchyUnitNode extends OrganizationUnitRecord {
  depth: number;
  direct_member_count: number;
  total_member_count: number;
  manager?: {
    membership_id: string;
    user_id: string;
    full_name: string | null;
    email: string | null;
  } | null;
}

export interface OrganizationUnitMovePreview {
  valid: boolean;
  unit_id: string;
  current_parent_unit_id: string | null;
  proposed_parent_unit_id: string | null;
  affected_descendant_units: number;
  affected_memberships: number;
  current_path: string;
  proposed_path: string;
}

export interface ReportingHierarchyNode {
  membership_id: string;
  user_id: string;
  email: string | null;
  full_name: string | null;
  job_title: string | null;
  membership_role: 'owner' | 'admin' | 'member';
  status: MembershipLifecycleStatus;
  organizational_unit_id: string | null;
  organizational_unit_name: string | null;
  manager_membership_id: string | null;
}

export interface ReportingChangePreview {
  valid: boolean;
  membership_id: string;
  current_manager_membership_id: string | null;
  proposed_manager_membership_id: string | null;
  affected_descendant_memberships: number;
}

export interface OrganizationMemberDetailView extends OrganizationMembershipRecord {
  email: string | null;
  full_name: string | null;
  organizational_unit_name: string | null;
  role_keys: string[];
  manager_membership_id: string | null;
  license_allocation: MembershipLicenseAllocationRecord | null;
}

export interface OrganizationRoleWithPermissions extends OrganizationRoleRecord {
  permissions: string[];
}

export interface OrganizationAuditEventRecord {
  id: string;
  organization_id: string;
  actor_user_id?: string | null;
  actor_membership_id?: string | null;
  event_type: string;
  resource_type: string;
  resource_id?: string | null;
  before_data: Record<string, unknown>;
  after_data: Record<string, unknown>;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface RecordAccessShareDetail extends RecordAccessShareRecord {
  target_member?: {
    membership_id: string;
    user_id: string;
    email: string | null;
    full_name: string | null;
    job_title: string | null;
    membership_role: 'owner' | 'admin' | 'member';
    status: MembershipLifecycleStatus;
    organizational_unit_id: string | null;
  } | null;
}

export interface RecordOwnershipReassignmentResult {
  status: string;
  organization_id: string;
  resource_type: RecordShareResourceType;
  resource_id: string;
  previous_owner_membership_id: string | null;
  new_owner_membership_id: string;
  new_organizational_unit_id: string | null;
}
