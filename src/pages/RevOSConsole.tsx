import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../hooks/useAuth';
import { Link } from 'react-router-dom';
import {
  Users, 
  Shield, 
  Check, 
  Trash2, 
  Edit, 
  Plus, 
  Search, 
  Loader2, 
  AlertCircle, 
  Lock, 
  Activity, 
  Database,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Info,
  Sliders,
  UserPlus,
  RefreshCw,
  CheckCircle2,
  KeyRound,
  PauseCircle,
  PlayCircle,
  Building2,
  Layers,
  Ticket,
  Maximize2,
  Minimize2,
  Coins
} from 'lucide-react';
import {
  DEFAULT_GEMINI_LIMITS,
  formatCompactTokenCount,
  isRevOSAccountActive,
  isWithinExpirationDate
} from '../apps/revos/dashboard/services/geminiUsageService';
import { AiCreditDefinitionSection } from '../apps/revos/components/AiCreditDefinitionSection';
import { EntitlementAccessMatrixManager } from '../apps/revos/components/EntitlementAccessMatrixManager';
import { FeatureAccessMatrixManager } from '../apps/revos/components/FeatureAccessMatrixManager';
import { FeatureEntitlementsSelector } from '../apps/revos/components/FeatureEntitlementsSelector';
import {
  BackendAdminIdentity,
  CANONICAL_FEATURE_CATALOG,
  EntitlementMatrixRow,
  FeatureMatrixRow,
  REVOS_FEATURE_OPTIONS,
  RevosAccountStatus,
  computeRoleDefaultExpirationDate,
  getEffectiveEntitlementsForRole,
  getEffectiveFeaturesForRole,
  getEntitlementAccessMatrixBackend,
  getFeatureAccessMatrixBackend,
  inviteEnterpriseUserBackend,
  listIdentitiesBackend,
  provisionIdentityBackend,
  setAccountStatusBackend,
  terminateIdentityBackend,
  updateIdentityBackend
} from '../apps/revos/services/authAdminService';
import {
  OrganizationLicenseMemberView,
  PlatformOrganizationSummary,
  allocateMemberLicenseBackend,
  createEnterpriseOrganizationBackend,
  getPlatformEntitlementConfigBackend,
  listOrganizationLicensesBackend,
  revokeMemberLicenseBackend,
  updateOrganizationEntitlementsBackend
} from '../apps/revos/services/uoamEntitlementService';
import {
  OrgAiCreditConsumptionEntry,
  UserAiCreditConsumptionEntry,
  calculateAiCreditConsumptionBackend
} from '../apps/revos/services/entitlementAdminService';
import type {
  EngineEntitlementKey,
  OrganizationLifecycleStatus,
  OrganizationSubscriptionRecord
} from '../apps/revos/types/uoam';
import { computeAllocatedSeatsSummary } from '../apps/revos/utils/seatCapacitySummary';
import {
  computePlatformAiCreditSummary,
  formatAiCreditSummaryNumber
} from '../apps/revos/utils/aiCreditSummary';

// Types for Admin Console
export type AdminUser = BackendAdminIdentity;

// User Role Hierarchy configuration
const ROLE_CONFIG: Record<string, { label: string; description: string; colorClass: string }> = {
  free_user: { 
    label: 'Free User', 
    description: 'Limited self-service usage with constrained quotas.',
    colorClass: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25' 
  },
  paid_user: { 
    label: 'Paid User', 
    description: 'Professional tier with full personal usage quotas.',
    colorClass: 'bg-blue-500/10 text-blue-400 border-blue-500/25' 
  },
  super_paid_user: { 
    label: 'Super Paid User', 
    description: 'Expanded high-volume professional access with elevated quotas.',
    colorClass: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/25' 
  },
  enterprise_user: { 
    label: 'Enterprise User', 
    description: 'Collaborative enterprise access to assessments and intelligence workflows.',
    colorClass: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/25' 
  },
  strategic_partner: { 
    label: 'Strategic Partner', 
    description: 'Partner co-selling and strategic collaboration access across GTM initiatives.',
    colorClass: 'bg-amber-500/10 text-amber-400 border-amber-500/25' 
  },
  revos_admin: { 
    label: 'RevOS Admin', 
    description: 'Platform operations management and client organization administration.',
    colorClass: 'bg-purple-500/10 text-purple-400 border-purple-500/25' 
  },
  super_admin: { 
    label: 'Super Admin', 
    description: 'Full system-level authority and platform configuration capabilities.',
    colorClass: 'bg-red-500/10 text-red-500 border-red-500/25' 
  },
};

export function RevOSConsole() {
  const { user, refreshAuthContext } = useAuth();

  // Selected Function Sidebar state
  const [activeTab, setActiveTab] = useState<'users' | 'entitlements' | 'orgs' | 'licenses' | 'compliance'>('users');
  const [liveMatrixRows, setLiveMatrixRows] = useState<FeatureMatrixRow[] | null>(null);
  const [liveEntitlementMatrix, setLiveEntitlementMatrix] = useState<EntitlementMatrixRow[] | null>(null);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);

  // Full-width view toggle state with browser preference persistence
  const [isFullWidth, setIsFullWidth] = useState<boolean>(() => {
    try {
      return localStorage.getItem('revos_console_full_width') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleFullWidth = () => {
    const next = !isFullWidth;
    setIsFullWidth(next);
    try {
      localStorage.setItem('revos_console_full_width', String(next));
    } catch {}
    // Defer event dispatch to next tick so it never triggers during React's render/updater phase
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('revos-console-full-width', { detail: next }));
    }, 0);
  };

  useEffect(() => {
    const handleSync = (e: Event) => {
      const customEvent = e as CustomEvent<boolean>;
      if (typeof customEvent?.detail === 'boolean') {
        setIsFullWidth((prev) => (prev === customEvent.detail ? prev : customEvent.detail));
      } else {
        try {
          const stored = localStorage.getItem('revos_console_full_width') === 'true';
          setIsFullWidth((prev) => (prev === stored ? prev : stored));
        } catch {}
      }
    };
    window.addEventListener('revos-console-full-width', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('revos-console-full-width', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  // Component states
  const [usersList, setUsersList] = useState<AdminUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  
  // Organization workspace states
  const [organizationsList, setOrganizationsList] = useState<PlatformOrganizationSummary[]>([]);
  const [expandedOrgIds, setExpandedOrgIds] = useState<Record<string, boolean>>({});

  // Org Entitlements Edit Form state
  const [editingOrg, setEditingOrg] = useState<PlatformOrganizationSummary | null>(null);
  const [editOrgManuallyEdited, setEditOrgManuallyEdited] = useState<Record<string, boolean>>({});
  const [editOrgForm, setEditOrgForm] = useState({
    name: '',
    status: 'active' as OrganizationLifecycleStatus,
    retention_days: 21,
    plan_code: 'enterprise_standard',
    plan_name: 'Enterprise Standard',
    subscription_status: 'active' as OrganizationSubscriptionRecord['status'],
    purchased_licenses: 1,
    org_rpm_limit: 6,
    org_rpd_limit: 50,
    org_ai_credit_pool: 1500,
    gtmos_campaigns_quantity: 30,
    leads_quantity: 200,
    pipeline_opportunities_quantity: 100,
    ve_business_case_quantity: 30,
    expires_at: '',
    engine_entitlements: {
      gtmos: true,
      lead_qualification: true,
      pipeline_assessment: true,
      revenue_intelligence: true,
      value_engineering: true
    } as Record<EngineEntitlementKey, boolean>
  });

  // Create Enterprise Org Modal state (defaults to 1 Purchased Seat scaled against enterprise_user matrix)
  const [isCreateOrgModalOpen, setIsCreateOrgModalOpen] = useState(false);
  const [createOrgManuallyEdited, setCreateOrgManuallyEdited] = useState<Record<string, boolean>>({});
  const [createOrgForm, setCreateOrgForm] = useState(() => {
    const entDefaults = getEffectiveEntitlementsForRole('enterprise_user', null, 1);
    return {
      name: '',
      admin_email: '',
      admin_full_name: '',
      admin_mode: 'invite' as 'create' | 'invite',
      admin_password: '',
      assign_as_owner: true,
      plan_code: 'enterprise_standard',
      plan_name: 'Enterprise Standard',
      purchased_licenses: 1,
      retention_days: entDefaults.data_retention_days,
      org_rpm_limit: entDefaults.rpm_limit,
      org_rpd_limit: entDefaults.rpd_limit,
      org_ai_credit_pool: entDefaults.monthly_ai_credits,
      gtmos_campaigns_quantity: entDefaults.gtmos_campaigns_quantity,
      leads_quantity: entDefaults.leads_quantity,
      pipeline_opportunities_quantity: entDefaults.pipeline_opportunities_quantity,
      ve_business_case_quantity: entDefaults.ve_business_case_quantity,
      expires_at: '',
      feature_entitlements: getEffectiveFeaturesForRole('enterprise_user') as Record<string, boolean>
    };
  });
  
  // Form states
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteByEmail, setInviteByEmail] = useState(false);
  const [organizationName, setOrganizationName] = useState('');
  const [role, setRole] = useState('free_user');
  const [isActive, setIsActive] = useState(true);
  const [accountStatus, setAccountStatus] = useState<RevosAccountStatus>('active');
  const [entitlementOverrides, setEntitlementOverrides] = useState<Record<string, boolean>>({});
  const [addEntitlementOverrides, setAddEntitlementOverrides] = useState<Record<string, boolean>>(() =>
    getEffectiveFeaturesForRole('free_user')
  );
  const [rpmLimit, setRpmLimit] = useState<number>(1);
  const [rpdLimit, setRpdLimit] = useState<number>(20);
  const [organizationType, setOrganizationType] = useState<'Personal' | 'Enterprise'>('Personal');
  const [expirationDate, setExpirationDate] = useState<string>('');
  const [aiCreditMonthly, setAiCreditMonthly] = useState<number>(100);
  const [gtmosCampaignsQuantity, setGtmosCampaignsQuantity] = useState<number>(1);
  const [leadsQuantity, setLeadsQuantity] = useState<number>(5);
  const [pipelineOpportunitiesQuantity, setPipelineOpportunitiesQuantity] = useState<number>(2);
  const [veBusinessCaseQuantity, setVeBusinessCaseQuantity] = useState<number>(1);
  const [dataRetentionDays, setDataRetentionDays] = useState<number>(7);
  const [editModalManuallyEdited, setEditModalManuallyEdited] = useState<Record<string, boolean>>({});

  // Seats state inside Entitlement Edit Tool modal
  const [editSeatOrgId, setEditSeatOrgId] = useState<string | null>(null);
  const [editPurchasedSeats, setEditPurchasedSeats] = useState<number>(1);
  const [editInitialPurchasedSeats, setEditInitialPurchasedSeats] = useState<number>(1);
  const [editActiveSeatsCount, setEditActiveSeatsCount] = useState<number>(0);
  const [editSeatMembers, setEditSeatMembers] = useState<OrganizationLicenseMemberView[]>([]);
  const [editSeatsLoading, setEditSeatsLoading] = useState(false);
  const [editSeatBusyId, setEditSeatBusyId] = useState<string | null>(null);
  const [editSeatError, setEditSeatError] = useState<string | null>(null);
  
  // AI Credit Consumption map computed authoritatively by entitlement-admin Edge Function
  const [aiCreditByOrgId, setAiCreditByOrgId] = useState<
    Record<string, OrgAiCreditConsumptionEntry>
  >({});
  const [aiCreditByUserId, setAiCreditByUserId] = useState<
    Record<string, UserAiCreditConsumptionEntry>
  >({});

  // Action Feedback states
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    setActionError(null);
    try {
      const [identitiesRes, entitlementRes, consumptionRes, matrixRes, entitlementMatrixRes] = await Promise.all([
        listIdentitiesBackend().catch((err) => {
          console.warn('Failed to load identities:', err);
          return { identities: [], organizations: [] };
        }),
        getPlatformEntitlementConfigBackend().catch((err) => {
          console.warn('Failed to load platform organizations:', err);
          return { status: 'error', settings: undefined, ai_credit_definitions: [], organizations: [] };
        }),
        calculateAiCreditConsumptionBackend().catch((err) => {
          console.warn('Failed to calculate AI credit consumption via entitlement-admin:', err);
          return {
            status: 'error',
            current_pt_month: '',
            active_definition: null,
            by_organization_id: {} as Record<string, OrgAiCreditConsumptionEntry>,
            by_user_id: {} as Record<string, UserAiCreditConsumptionEntry>
          };
        }),
        getFeatureAccessMatrixBackend().catch((err) => {
          console.warn('Failed to load feature matrix:', err);
          return { features: [] as FeatureMatrixRow[], source: 'canonical' as const };
        }),
        getEntitlementAccessMatrixBackend().catch((err) => {
          console.warn('Failed to load entitlement matrix:', err);
          return { entitlements: [] as EntitlementMatrixRow[], source: 'canonical' as const };
        })
      ]);
      if (Array.isArray(matrixRes?.features) && matrixRes.features.length > 0) {
        setLiveMatrixRows(matrixRes.features);
      }
      if (Array.isArray(entitlementMatrixRes?.entitlements) && entitlementMatrixRes.entitlements.length > 0) {
        setLiveEntitlementMatrix(entitlementMatrixRes.entitlements);
      }

      const byOrg = consumptionRes?.by_organization_id || {};
      const byUser = consumptionRes?.by_user_id || {};
      setAiCreditByOrgId(byOrg);
      setAiCreditByUserId(byUser);

      const loadedIdentities = (identitiesRes?.identities || []).map((identity) => {
        const orgUsage = identity.org_id ? byOrg[identity.org_id] : undefined;
        const userUsage = byUser[identity.id];
        if (!orgUsage && !userUsage) return identity;
        return {
          ...identity,
          input_token_per_month:
            orgUsage?.input_token_per_month ??
            userUsage?.input_token_per_month ??
            identity.input_token_per_month,
          output_token_per_month:
            orgUsage?.output_token_per_month ??
            userUsage?.output_token_per_month ??
            identity.output_token_per_month,
          ai_credits_consumed:
            orgUsage?.ai_credits_consumed ??
            userUsage?.ai_credits_consumed ??
            identity.ai_credits_consumed
        };
      });
      setUsersList(loadedIdentities);

      const loadedOrgs = (entitlementRes?.organizations || []).map((org) => {
        const orgUsage = byOrg[org.id];
        if (!orgUsage || !org.subscription) return org;
        return {
          ...org,
          subscription: {
            ...org.subscription,
            input_token_per_month: orgUsage.input_token_per_month,
            output_token_per_month: orgUsage.output_token_per_month,
            org_ai_credits_used: orgUsage.ai_credits_consumed
          }
        };
      });
      setOrganizationsList(loadedOrgs);

      // Auto-expand all organizations by default
      const initialExpanded: Record<string, boolean> = {};
      loadedOrgs.forEach((o) => {
        initialExpanded[o.id] = true;
      });
      setExpandedOrgIds(prev => ({ ...initialExpanded, ...prev }));
    } catch (err: any) {
      console.error('Failed to load backend identity and workspace directory:', err);
      setActionError(err?.message || 'Unable to load backend identity and workspace directory.');
      setUsersList([]);
      setOrganizationsList([]);
    } finally {
      setIsLoading(false);
    }
  };

  const loadUsers = loadData;

  useEffect(() => {
    loadData();
  }, []);

  const toggleOrgExpanded = (orgId: string) => {
    setExpandedOrgIds(prev => ({
      ...prev,
      [orgId]: !prev[orgId]
    }));
  };

  const applyRoleDefaultsToAddForm = (nextRole: string) => {
    const defs = getEffectiveEntitlementsForRole(nextRole, liveEntitlementMatrix, 1);
    setRole(nextRole);
    setAddEntitlementOverrides(getEffectiveFeaturesForRole(nextRole, liveMatrixRows));
    setRpmLimit(defs.rpm_limit);
    setRpdLimit(defs.rpd_limit);
    setAiCreditMonthly(defs.monthly_ai_credits);
    setGtmosCampaignsQuantity(defs.gtmos_campaigns_quantity);
    setLeadsQuantity(defs.leads_quantity);
    setPipelineOpportunitiesQuantity(defs.pipeline_opportunities_quantity);
    setVeBusinessCaseQuantity(defs.ve_business_case_quantity);
    setDataRetentionDays(defs.data_retention_days);
    setExpirationDate(computeRoleDefaultExpirationDate(nextRole, liveEntitlementMatrix) || '');
  };

  const applyRoleDefaultsToEditForm = (nextRole: string, seats = 1, applyExpiration = true) => {
    const defs = getEffectiveEntitlementsForRole(
      nextRole,
      liveEntitlementMatrix,
      organizationType === 'Enterprise' ? seats : 1
    );
    setRpmLimit(defs.rpm_limit);
    setRpdLimit(defs.rpd_limit);
    setAiCreditMonthly(defs.monthly_ai_credits);
    setGtmosCampaignsQuantity(defs.gtmos_campaigns_quantity);
    setLeadsQuantity(defs.leads_quantity);
    setPipelineOpportunitiesQuantity(defs.pipeline_opportunities_quantity);
    setVeBusinessCaseQuantity(defs.ve_business_case_quantity);
    setDataRetentionDays(defs.data_retention_days);
    if (applyExpiration) {
      setExpirationDate(computeRoleDefaultExpirationDate(nextRole, liveEntitlementMatrix) || '');
    }
    setEditModalManuallyEdited({});
  };

  const openEditOrg = (org: PlatformOrganizationSummary) => {
    const engines: Record<EngineEntitlementKey, boolean> = {
      gtmos: true,
      lead_qualification: true,
      pipeline_assessment: true,
      revenue_intelligence: true,
      value_engineering: true
    };
    for (const ent of org.engine_entitlements || []) {
      engines[ent.engine_key] = ent.is_enabled;
    }
    const seats = Math.max(1, Number(org.subscription?.purchased_licenses || 1));
    const entDefaults = getEffectiveEntitlementsForRole('enterprise_user', liveEntitlementMatrix, seats);
    setEditOrgManuallyEdited({});
    setEditingOrg(org);
    setEditOrgForm({
      name: org.name,
      status: org.status,
      retention_days: Number(org.retention_days ?? entDefaults.data_retention_days),
      plan_code: org.subscription?.plan_code || 'enterprise_standard',
      plan_name: org.subscription?.plan_name || 'Enterprise Standard',
      subscription_status: org.subscription?.status || 'active',
      purchased_licenses: seats,
      org_rpm_limit: Number(org.subscription?.org_rpm_limit ?? entDefaults.rpm_limit),
      org_rpd_limit: Number(org.subscription?.org_rpd_limit ?? entDefaults.rpd_limit),
      org_ai_credit_pool: Number(org.subscription?.org_ai_credit_pool ?? entDefaults.monthly_ai_credits),
      gtmos_campaigns_quantity: Number(
        org.subscription?.gtmos_campaigns_quantity ?? entDefaults.gtmos_campaigns_quantity
      ),
      leads_quantity: Number(org.subscription?.leads_quantity ?? entDefaults.leads_quantity),
      pipeline_opportunities_quantity: Number(
        org.subscription?.pipeline_opportunities_quantity ?? entDefaults.pipeline_opportunities_quantity
      ),
      ve_business_case_quantity: Number(
        org.subscription?.ve_business_case_quantity ?? entDefaults.ve_business_case_quantity
      ),
      expires_at: org.subscription?.expires_at ? String(org.subscription.expires_at).slice(0, 10) : '',
      engine_entitlements: engines
    });
  };

  const handleSaveEditOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrg) return;
    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await updateOrganizationEntitlementsBackend({
        organization_id: editingOrg.id,
        name: editOrgForm.name.trim(),
        status: editOrgForm.status,
        retention_days: Math.max(1, Number(editOrgForm.retention_days || 21)),
        plan_code: editOrgForm.plan_code.trim(),
        plan_name: editOrgForm.plan_name.trim(),
        subscription_status: editOrgForm.subscription_status,
        purchased_licenses: Math.max(1, Number(editOrgForm.purchased_licenses || 1)),
        org_rpm_limit: Math.max(0, Number(editOrgForm.org_rpm_limit || 0)),
        org_rpd_limit: Math.max(0, Number(editOrgForm.org_rpd_limit || 0)),
        org_ai_credit_pool: Math.max(0, Number(editOrgForm.org_ai_credit_pool || 0)),
        gtmos_campaigns_quantity: Math.max(0, Math.round(Number(editOrgForm.gtmos_campaigns_quantity || 0))),
        leads_quantity: Math.max(0, Math.round(Number(editOrgForm.leads_quantity || 0))),
        pipeline_opportunities_quantity: Math.max(
          0,
          Math.round(Number(editOrgForm.pipeline_opportunities_quantity || 0))
        ),
        ve_business_case_quantity: Math.max(0, Math.round(Number(editOrgForm.ve_business_case_quantity || 0))),
        expires_at: editOrgForm.expires_at ? editOrgForm.expires_at : null,
        engine_entitlements: editOrgForm.engine_entitlements
      });
      setEditingOrg(null);
      setActionSuccess(`Updated organization entitlements and policies for "${editOrgForm.name.trim()}".`);
      await loadData();
    } catch (err: any) {
      setActionError(err?.message || 'Unable to update organization entitlements.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateEnterpriseOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const feats = createOrgForm.feature_entitlements || {};
      const derivedEngineEntitlements: Record<EngineEntitlementKey, boolean> = {
        gtmos: Boolean(feats['GTMOS-000'] ?? feats['gtmos'] ?? true),
        lead_qualification: Boolean(feats['LEAD-000'] ?? feats['lead_qualification'] ?? true),
        pipeline_assessment: Boolean(feats['PIPE-000'] ?? feats['pipeline_assessment'] ?? true),
        revenue_intelligence: Boolean(feats['REV-000'] ?? feats['revenue_intelligence'] ?? true),
        value_engineering: Boolean(feats['T-VE-000'] ?? feats['value_engineering'] ?? true)
      };

      const platformAdminKeys = new Set(
        CANONICAL_FEATURE_CATALOG.filter((f) => f.category === 'Platform Admin').flatMap((f) => [
          f.id,
          f.feature_key
        ])
      );
      const filteredOverrides: Record<string, boolean> = {};
      for (const [key, val] of Object.entries(feats)) {
        if (!platformAdminKeys.has(key)) {
          filteredOverrides[key] = Boolean(val);
        }
      }

      await createEnterpriseOrganizationBackend({
        name: createOrgForm.name.trim(),
        admin_email: createOrgForm.admin_email.trim().toLowerCase(),
        admin_full_name: createOrgForm.admin_full_name.trim() || undefined,
        admin_mode: createOrgForm.admin_mode,
        admin_password:
          createOrgForm.admin_mode === 'create' ? createOrgForm.admin_password : undefined,
        assign_as_owner: createOrgForm.assign_as_owner,
        plan_code: createOrgForm.plan_code.trim() || 'enterprise_standard',
        plan_name: createOrgForm.plan_name.trim() || 'Enterprise Standard',
        purchased_licenses: Math.max(1, Number(createOrgForm.purchased_licenses || 1)),
        retention_days: Math.max(1, Number(createOrgForm.retention_days || 21)),
        org_rpm_limit: Math.max(0, Number(createOrgForm.org_rpm_limit || 0)),
        org_rpd_limit: Math.max(0, Number(createOrgForm.org_rpd_limit || 0)),
        org_ai_credit_pool: Math.max(0, Number(createOrgForm.org_ai_credit_pool || 0)),
        gtmos_campaigns_quantity: Math.max(0, Math.round(Number(createOrgForm.gtmos_campaigns_quantity || 0))),
        leads_quantity: Math.max(0, Math.round(Number(createOrgForm.leads_quantity || 0))),
        pipeline_opportunities_quantity: Math.max(
          0,
          Math.round(Number(createOrgForm.pipeline_opportunities_quantity || 0))
        ),
        ve_business_case_quantity: Math.max(0, Math.round(Number(createOrgForm.ve_business_case_quantity || 0))),
        expires_at: createOrgForm.expires_at ? createOrgForm.expires_at : null,
        engine_entitlements: derivedEngineEntitlements,
        entitlement_overrides: filteredOverrides,
        redirect_to: `${window.location.origin}/auth`
      });
      setIsCreateOrgModalOpen(false);
      setActionSuccess(`Enterprise organization "${createOrgForm.name.trim()}" created successfully.`);
      await loadData();
    } catch (err: any) {
      setActionError(err?.message || 'Unable to create enterprise organization.');
    } finally {
      setActionLoading(false);
    }
  };

  // 1. ADD / INVITE USER ACTION (Backend Controlled)
  const handleAddUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const isEnterpriseInvite = organizationType === 'Enterprise' && inviteByEmail;
      if (!fullName.trim() || !email.trim()) {
        throw new Error('Full name and email address are required.');
      }
      if (!isEnterpriseInvite && (!password || password.length < 6)) {
        throw new Error('Password must be at least 6 characters unless sending an email invitation.');
      }

      const payload = {
        email: email.trim().toLowerCase(),
        ...(isEnterpriseInvite ? {} : { password }),
        full_name: fullName.trim(),
        role,
        organization_type: organizationType,
        organization_name: organizationName.trim() || undefined,
        is_active: isActive,
        rpm_limit: Math.max(0, Math.round(rpmLimit)),
        rpd_limit: Math.max(0, Math.round(rpdLimit)),
        ai_credit_monthly_limit: Math.max(0, Number(aiCreditMonthly) || 0),
        gtmos_campaigns_quantity: Math.max(0, Math.round(gtmosCampaignsQuantity)),
        leads_quantity: Math.max(0, Math.round(leadsQuantity)),
        pipeline_opportunities_quantity: Math.max(0, Math.round(pipelineOpportunitiesQuantity)),
        ve_business_case_quantity: Math.max(0, Math.round(veBusinessCaseQuantity)),
        data_retention_days: Math.min(3650, Math.max(1, Math.round(dataRetentionDays))),
        expiration_date: expirationDate ? expirationDate : null,
        redirect_to: `${window.location.origin}/auth`,
        entitlement_overrides: addEntitlementOverrides
      };

      if (isEnterpriseInvite) {
        await inviteEnterpriseUserBackend(payload);
        setActionSuccess(
          `Enterprise invitation dispatched to ${email.trim()} with role ${ROLE_CONFIG[role]?.label || role}.`
        );
      } else {
        await provisionIdentityBackend(payload);
        setActionSuccess(
          `User ${fullName.trim()} (${email.trim()}) has been provisioned via backend authority as ${ROLE_CONFIG[role]?.label || role}.`
        );
      }

      setIsAddModalOpen(false);
      setFullName('');
      setEmail('');
      setPassword('');
      setInviteByEmail(false);
      setOrganizationName('');
      setOrganizationType('Personal');
      setIsActive(true);
      applyRoleDefaultsToAddForm('free_user');

      await loadUsers();
    } catch (err: any) {
      setActionError(err.message || 'An error occurred during backend user provisioning.');
    } finally {
      setActionLoading(false);
    }
  };

  const loadEditModalSeats = async (orgId: string) => {
    setEditSeatsLoading(true);
    setEditSeatError(null);
    try {
      const res = await listOrganizationLicensesBackend(orgId);
      const purchased = res.subscription?.purchased_licenses ?? 1;
      setEditPurchasedSeats(purchased);
      setEditInitialPurchasedSeats(purchased);
      setEditActiveSeatsCount(res.active_license_count || 0);
      setEditSeatMembers(res.members || []);
    } catch (err: any) {
      setEditSeatError(err?.message || 'Unable to load workspace seat allocations.');
      setEditSeatMembers([]);
    } finally {
      setEditSeatsLoading(false);
    }
  };

  const handleToggleEditModalSeat = async (member: OrganizationLicenseMemberView) => {
    if (!editSeatOrgId) return;
    const hasSeat = member.license_allocation?.status === 'active';
    setEditSeatBusyId(member.id);
    setEditSeatError(null);
    try {
      if (hasSeat) {
        await revokeMemberLicenseBackend({
          organizationId: editSeatOrgId,
          membershipId: member.id
        });
      } else {
        await allocateMemberLicenseBackend({
          organizationId: editSeatOrgId,
          membershipId: member.id
        });
      }
      await loadEditModalSeats(editSeatOrgId);
      await loadData();
    } catch (err: any) {
      setEditSeatError(err?.message || 'Unable to update seat allocation.');
    } finally {
      setEditSeatBusyId(null);
    }
  };

  // 2. EDIT USER ACTION (Backend Controlled)
  const handleEditClick = (targetUser: AdminUser) => {
    setSelectedUser(targetUser);
    setFullName(targetUser.full_name || '');
    setRole(targetUser.role);
    setIsActive(targetUser.is_active);
    setAccountStatus(targetUser.account_status || (targetUser.is_active ? 'active' : 'suspended'));
    const roleDefaults = getEffectiveFeaturesForRole(targetUser.role, liveMatrixRows);
    const initialOverrides: Record<string, boolean> = { ...roleDefaults };
    if (targetUser.entitlement_overrides) {
      for (const [k, v] of Object.entries(targetUser.entitlement_overrides)) {
        initialOverrides[k] = Boolean(v);
      }
    }
    setEntitlementOverrides(initialOverrides);
    const resolvedOrgType = targetUser.organization_type === 'Enterprise' ? 'Enterprise' : 'Personal';
    const matchedOrg = organizationsList.find(
      (o) =>
        (targetUser.org_id && o.id === targetUser.org_id) ||
        (targetUser.organization_name &&
          o.name.toLowerCase().trim() === targetUser.organization_name.toLowerCase().trim())
    );
    const purchased =
      resolvedOrgType === 'Enterprise' ? Math.max(1, Number(matchedOrg?.subscription?.purchased_licenses ?? 1)) : 1;
    const roleEntDefaults = getEffectiveEntitlementsForRole(targetUser.role, liveEntitlementMatrix, purchased);

    setRpmLimit(targetUser.rpm_limit ?? roleEntDefaults.rpm_limit);
    setRpdLimit(targetUser.rpd_limit ?? roleEntDefaults.rpd_limit);
    setOrganizationType(resolvedOrgType);
    setExpirationDate(targetUser.expiration_date ? String(targetUser.expiration_date).slice(0, 10) : '');

    // Initialize Seats, AI Credit, Module Quantities & Data Retention for the entitlement edit tool
    setEditSeatError(null);
    setEditModalManuallyEdited({});
    setAiCreditMonthly(
      resolvedOrgType === 'Enterprise'
        ? Number(
            matchedOrg?.subscription?.org_ai_credit_pool ??
              targetUser.ai_credit_monthly_limit ??
              roleEntDefaults.monthly_ai_credits
          )
        : Number(
            targetUser.ai_credit_monthly_limit ??
              matchedOrg?.subscription?.org_ai_credit_pool ??
              roleEntDefaults.monthly_ai_credits
          )
    );
    setGtmosCampaignsQuantity(
      Number(
        matchedOrg?.subscription?.gtmos_campaigns_quantity ??
          targetUser.gtmos_campaigns_quantity ??
          roleEntDefaults.gtmos_campaigns_quantity
      )
    );
    setLeadsQuantity(
      Number(matchedOrg?.subscription?.leads_quantity ?? targetUser.leads_quantity ?? roleEntDefaults.leads_quantity)
    );
    setPipelineOpportunitiesQuantity(
      Number(
        matchedOrg?.subscription?.pipeline_opportunities_quantity ??
          targetUser.pipeline_opportunities_quantity ??
          roleEntDefaults.pipeline_opportunities_quantity
      )
    );
    setVeBusinessCaseQuantity(
      Number(
        matchedOrg?.subscription?.ve_business_case_quantity ??
          targetUser.ve_business_case_quantity ??
          roleEntDefaults.ve_business_case_quantity
      )
    );
    setDataRetentionDays(
      Number(
        matchedOrg?.retention_days ??
          matchedOrg?.subscription?.retention_days ??
          targetUser.data_retention_days ??
          roleEntDefaults.data_retention_days
      )
    );

    if (resolvedOrgType === 'Enterprise' && matchedOrg?.id) {
      setEditSeatOrgId(matchedOrg.id);
      setEditPurchasedSeats(purchased);
      setEditInitialPurchasedSeats(purchased);
      setEditActiveSeatsCount(matchedOrg.active_license_count ?? 0);
      setEditSeatMembers([]);
      void loadEditModalSeats(matchedOrg.id);
    } else {
      setEditSeatOrgId(matchedOrg?.id || null);
      setEditPurchasedSeats(1);
      setEditInitialPurchasedSeats(1);
      setEditActiveSeatsCount(1);
      setEditSeatMembers([]);
    }

    setIsEditModalOpen(true);
  };

  const handleEditUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);

    const targetId = selectedUser.id;
    const normalizedRpm = Math.max(0, Math.round(Number(rpmLimit) || 0));
    const normalizedRpd = Math.max(0, Math.round(Number(rpdLimit) || 0));
    const normalizedAiCreditMonthly = Math.max(0, Number(aiCreditMonthly) || 0);
    const normalizedGtmosQty = Math.max(0, Math.round(Number(gtmosCampaignsQuantity) || 0));
    const normalizedLeadsQty = Math.max(0, Math.round(Number(leadsQuantity) || 0));
    const normalizedPipelineQty = Math.max(0, Math.round(Number(pipelineOpportunitiesQuantity) || 0));
    const normalizedVeQty = Math.max(0, Math.round(Number(veBusinessCaseQuantity) || 0));
    const normalizedRetentionDays = Math.min(3650, Math.max(1, Math.round(Number(dataRetentionDays) || 7)));
    const normalizedExpiration = expirationDate ? expirationDate : null;
    const hasEnterpriseSeatAuthority =
      organizationType === 'Enterprise' &&
      (isEnterpriseAdminRole(role) ||
        selectedUser.membership_role === 'owner' ||
        selectedUser.membership_role === 'admin');

    try {
      if (!targetId.startsWith('admin-')) {
        await updateIdentityBackend({
          user_id: targetId,
          full_name: fullName.trim(),
          role,
          is_active: accountStatus === 'active' ? isActive : false,
          account_status: isActive ? accountStatus : 'suspended',
          rpm_limit: normalizedRpm,
          rpd_limit: normalizedRpd,
          ai_credit_monthly_limit: normalizedAiCreditMonthly,
          gtmos_campaigns_quantity: normalizedGtmosQty,
          leads_quantity: normalizedLeadsQty,
          pipeline_opportunities_quantity: normalizedPipelineQty,
          ve_business_case_quantity: normalizedVeQty,
          data_retention_days: normalizedRetentionDays,
          organization_type: organizationType,
          expiration_date: normalizedExpiration,
          entitlement_overrides: entitlementOverrides
        });
      } else if (editSeatOrgId) {
        await updateOrganizationEntitlementsBackend({
          organization_id: editSeatOrgId,
          retention_days: normalizedRetentionDays,
          org_ai_credit_pool: normalizedAiCreditMonthly,
          gtmos_campaigns_quantity: normalizedGtmosQty,
          leads_quantity: normalizedLeadsQty,
          pipeline_opportunities_quantity: normalizedPipelineQty,
          ve_business_case_quantity: normalizedVeQty,
          expires_at: normalizedExpiration
        });
      }

      if (
        hasEnterpriseSeatAuthority &&
        editSeatOrgId &&
        editPurchasedSeats !== editInitialPurchasedSeats
      ) {
        await updateOrganizationEntitlementsBackend({
          organization_id: editSeatOrgId,
          purchased_licenses: Math.max(1, Math.round(Number(editPurchasedSeats) || 1))
        });
      }

      setActionSuccess(`Backend authority profile updated for ${fullName.trim() || selectedUser.email}.`);
      setIsEditModalOpen(false);
      setSelectedUser(null);
      await loadUsers();
      await refreshAuthContext();
    } catch (err: any) {
      setActionError(err.message || 'Error occurred while updating backend identity.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleAccountSuspension = async (targetUser: AdminUser) => {
    if (targetUser.id === user?.id) return;
    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const nextStatus: 'active' | 'suspended' =
        targetUser.account_status === 'suspended' || !targetUser.is_active ? 'active' : 'suspended';
      await setAccountStatusBackend(
        targetUser.id,
        nextStatus,
        nextStatus === 'suspended' ? 'Suspended from Governance Console' : undefined
      );
      setActionSuccess(
        `Account ${targetUser.email} is now ${nextStatus === 'active' ? 'active' : 'suspended'}.`
      );
      await loadUsers();
    } catch (err: any) {
      setActionError(err.message || 'Unable to update account status.');
    } finally {
      setActionLoading(false);
    }
  };

  // 3. DELETE / TERMINATE USER ACTION (Backend Controlled)
  const handleDeleteClick = (targetUser: AdminUser) => {
    setSelectedUser(targetUser);
    setIsDeleteModalOpen(true);
  };

  const handleDeleteUserSubmit = async () => {
    if (!selectedUser) return;

    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      if (selectedUser.id === user?.id) {
        throw new Error('Protection Mechanism Bypass Denied: You cannot terminate your own logged-in identity.');
      }

      await terminateIdentityBackend(selectedUser.id, true);

      setActionSuccess(`Identity ${selectedUser.full_name || selectedUser.email} has been terminated.`);
      setIsDeleteModalOpen(false);
      setSelectedUser(null);
      await loadUsers();
    } catch (err: any) {
      setActionError(err.message || 'Error terminating identity.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetSandbox = async () => {
    await loadUsers();
    setActionSuccess('Synchronized identity directory from backend auth service.');
  };

  const isEnterpriseAdminRole = (role?: string) => {
    return role === 'super_admin' || role === 'revos_admin' || role === 'enterprise_user';
  };

  const formatPtDateStr = (iso?: string | null): string => {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Los_Angeles',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(new Date(iso));
    } catch {
      return String(iso).slice(0, 10);
    }
  };

  const getValidDaysValue = (
    expirationDateStr?: string | null,
    createdAt?: string | null,
    storedValidDays?: number | null
  ): number | null => {
    if (!expirationDateStr) return null;
    if (storedValidDays !== undefined && storedValidDays !== null && Number.isFinite(Number(storedValidDays))) {
      return Number(storedValidDays);
    }
    const expStr = String(expirationDateStr).slice(0, 10);
    const regStr = formatPtDateStr(createdAt);
    const expMs = Date.parse(`${expStr}T00:00:00Z`);
    const regMs = Date.parse(`${regStr}T00:00:00Z`);
    if (!Number.isFinite(expMs) || !Number.isFinite(regMs)) return null;
    return Math.round((expMs - regMs) / (24 * 60 * 60 * 1000));
  };

  const getOrgMembers = (org: PlatformOrganizationSummary): AdminUser[] => {
    return usersList.filter((u) => {
      if (u.org_id && u.org_id === org.id) return true;
      if (u.organization_name && org.name && u.organization_name.toLowerCase().trim() === org.name.toLowerCase().trim()) return true;
      return false;
    });
  };

  // Enterprise organizations
  const enterpriseOrgs = useMemo(() => {
    return organizationsList.filter((o) => o.org_type === 'Enterprise');
  }, [organizationsList]);

  // All user IDs belonging to an enterprise organization
  const enterpriseMemberUserIds = useMemo(() => {
    const set = new Set<string>();
    enterpriseOrgs.forEach((org) => {
      usersList.forEach((u) => {
        if (
          (u.org_id && u.org_id === org.id) ||
          (u.organization_name && org.name && u.organization_name.toLowerCase().trim() === org.name.toLowerCase().trim()) ||
          (u.organization_type === 'Enterprise')
        ) {
          set.add(u.id);
        }
      });
    });
    return set;
  }, [enterpriseOrgs, usersList]);

  // Personal users: individual accounts operating in personal workspaces
  const personalUsers = useMemo(() => {
    return usersList.filter((u) => !enterpriseMemberUserIds.has(u.id));
  }, [usersList, enterpriseMemberUserIds]);

  // Filtered enterprise orgs by search
  const filteredEnterpriseOrgs = useMemo(() => {
    if (!searchQuery.trim()) return enterpriseOrgs;
    const q = searchQuery.toLowerCase().trim();
    return enterpriseOrgs.filter((org) => {
      if (org.name.toLowerCase().includes(q)) return true;
      if (org.org_type.toLowerCase().includes(q)) return true;
      const members = getOrgMembers(org);
      return members.some(
        (m) =>
          (m.full_name || '').toLowerCase().includes(q) ||
          (m.email || '').toLowerCase().includes(q) ||
          (m.role || '').toLowerCase().includes(q)
      );
    });
  }, [enterpriseOrgs, searchQuery, usersList]);

  // Filtered personal users by search
  const filteredPersonalUsers = useMemo(() => {
    if (!searchQuery.trim()) return personalUsers;
    const q = searchQuery.toLowerCase().trim();
    return personalUsers.filter(
      (u) =>
        (u.full_name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q) ||
        (u.organization_name || '').toLowerCase().includes(q)
    );
  }, [personalUsers, searchQuery]);

  // Backward compatibility alias
  const filteredOrgs = filteredEnterpriseOrgs;
  const filteredStandaloneUsers = filteredPersonalUsers;

  const { allocatedSeats: totalSeatsAllocated, purchasedSeats: totalSeatsPurchased } = useMemo(() => {
    return computeAllocatedSeatsSummary(organizationsList, usersList);
  }, [organizationsList, usersList]);

  const { entitledAiCredits: totalEntitledAiCredits, consumedAiCredits: totalConsumedAiCredits } = useMemo(() => {
    return computePlatformAiCreditSummary({
      organizations: organizationsList,
      users: usersList,
      aiCreditByOrgId,
      aiCreditByUserId
    });
  }, [organizationsList, usersList, aiCreditByOrgId, aiCreditByUserId]);

  // Backward compatibility filter
  const filteredUsers = usersList.filter(u => {
    const textSearch = (u.full_name || '').toLowerCase() + ' ' + u.email.toLowerCase() + ' ' + u.role;
    return textSearch.includes(searchQuery.toLowerCase());
  });

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary">
      <div className={`transition-all duration-300 ${isFullWidth ? 'w-full max-w-none px-2 sm:px-4 lg:px-6 py-4 sm:py-6' : 'max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 py-6 sm:py-8'}`}>
        
        {/* Top Header Row with Back button */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 sm:mb-8">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4">
            <Link 
              to="/product/revos"
              className="p-2 sm:p-2.5 rounded-xl border border-border bg-bg-surface hover:text-accent hover:border-accent/40 transition-all flex items-center justify-center gap-2 text-xs sm:text-sm font-bold shadow-sm"
              id="back-to-revos-app"
            >
              <ArrowLeft size={16} />
              <span>Back to RevOS</span>
            </Link>
            
            <div className="h-6 w-px bg-border/80 hidden sm:block" />

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <Shield className="h-4 w-4 sm:h-5 sm:w-5 text-accent shrink-0" />
                <h1 className="text-lg sm:text-xl md:text-2xl font-black uppercase tracking-wider break-words line-clamp-1">RevOS Governance Console</h1>
              </div>
              <p className="text-[10px] sm:text-xs text-text-secondary mt-0.5">Role Authorization Layer (L1-RBAC)</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleFullWidth}
              className={`p-2 rounded-lg border transition-all cursor-pointer shadow-sm flex items-center justify-center shrink-0 ${
                isFullWidth
                  ? 'border-accent bg-accent/15 text-accent shadow-accent/10'
                  : 'border-border text-text-secondary hover:text-accent hover:border-accent/40 hover:bg-accent/5'
              }`}
              title={isFullWidth ? "Collapse to standard width" : "Expand to full screen width"}
              aria-label={isFullWidth ? "Switch to standard width" : "Switch to full width"}
            >
              {isFullWidth ? (
                <Minimize2 size={15} className="text-accent shrink-0" />
              ) : (
                <Maximize2 size={15} className="text-accent shrink-0" />
              )}
            </button>

            <button
              onClick={handleResetSandbox}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-xs text-text-secondary hover:text-accent hover:bg-accent/5 transition-all"
              title="Reset any custom overlays to sync with database"
            >
              <RefreshCw size={13} className="animate-spin-slow" />
              <span>Sync Cloud State</span>
            </button>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-500/10 border border-red-500/20 text-[10px] sm:text-xs font-bold text-red-400 capitalize">
              <Lock size={12} />
              <span>Identity: Super Admin</span>
            </div>
          </div>
        </div>

        {/* Global Action Feedbacks */}
        {actionSuccess && (
          <div className="p-4 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-xs sm:text-sm flex items-center gap-3 mb-6 animate-in fade-in slide-in-from-top-2 duration-300">
            <CheckCircle2 className="h-5 w-5 text-green-500 shrink-0" />
            <div className="flex-1 font-medium">{actionSuccess}</div>
            <button onClick={() => setActionSuccess(null)} className="hover:text-white font-bold opacity-60">✕</button>
          </div>
        )}

        {actionError && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs sm:text-sm flex items-center gap-3 mb-6 animate-in fade-in slide-in-from-top-2 duration-300">
            <AlertCircle className="h-5 w-5 text-red-500 shrink-0" />
            <div className="flex-1 font-medium">{actionError}</div>
            <button onClick={() => setActionError(null)} className="hover:text-white font-bold opacity-60">✕</button>
          </div>
        )}

        {/* Console Layout: Collapsible Sidebar + Workspace */}
        <div className="flex flex-col lg:flex-row items-start gap-6">
          
          {/* FUNCTION SIDEBAR MENU */}
          <aside
            className={`space-y-2 shrink-0 transition-all duration-300 ease-in-out w-full ${
              isSidebarExpanded ? 'lg:w-64' : 'lg:w-[72px]'
            }`}
          >
            {isSidebarExpanded ? (
              <>
                <div className="p-4 rounded-2xl border border-border bg-bg-surface/50">
                  <div className="flex items-center justify-between mb-3 px-2">
                    <div className="text-[10px] uppercase tracking-[0.2em] font-extrabold text-text-secondary truncate">
                      Console Functions
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSidebarExpanded(false)}
                      className="p-1 rounded-lg hover:bg-bg-primary text-text-secondary hover:text-text-primary transition-all cursor-pointer"
                      title="Collapse Sidebar"
                      aria-label="Collapse Console Functions Sidebar"
                    >
                      <ChevronLeft size={16} />
                    </button>
                  </div>

                  <nav className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab('users')}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all ${
                        activeTab === 'users' 
                          ? 'bg-accent text-black shadow-md shadow-accent/20' 
                          : 'text-text-secondary hover:text-text-primary hover:bg-bg-primary'
                      }`}
                    >
                      <Users size={16} className="shrink-0" />
                      <span className="truncate">User Role Management</span>
                      <ChevronRight size={14} className="ml-auto opacity-70 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('entitlements')}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all ${
                        activeTab === 'entitlements' 
                          ? 'bg-accent text-black shadow-md shadow-accent/20' 
                          : 'text-text-secondary hover:text-text-primary hover:bg-bg-primary'
                      }`}
                    >
                      <KeyRound size={16} className="shrink-0" />
                      <span className="truncate">Entitlement Management</span>
                      <ChevronRight size={14} className="ml-auto opacity-70 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('orgs')}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all ${
                        activeTab === 'orgs' 
                          ? 'bg-accent text-black shadow-md shadow-accent/20' 
                          : 'text-text-secondary hover:text-text-primary hover:bg-bg-primary'
                      }`}
                    >
                      <Database size={16} className="shrink-0" />
                      <span className="flex-1 text-left truncate">Enterprise Orgs</span>
                      <ChevronRight size={14} className="ml-auto opacity-70 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('licenses')}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all ${
                        activeTab === 'licenses' 
                          ? 'bg-accent text-black shadow-md shadow-accent/20' 
                          : 'text-text-secondary hover:text-text-primary hover:bg-bg-primary'
                      }`}
                    >
                      <Sliders size={16} className="shrink-0" />
                      <span className="flex-1 text-left truncate">Licenses & Quotas</span>
                      <ChevronRight size={14} className="ml-auto opacity-70 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('compliance')}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all ${
                        activeTab === 'compliance' 
                          ? 'bg-accent text-black' 
                          : 'text-text-secondary opacity-60 cursor-not-allowed hover:bg-transparent'
                      }`}
                      disabled
                    >
                      <Activity size={16} className="shrink-0" />
                      <span className="flex-1 text-left truncate">GTM Compliance</span>
                      <span className="text-[8px] tracking-wide bg-border px-1.5 py-0.5 rounded uppercase font-black shrink-0">Hold</span>
                    </button>
                  </nav>
                </div>

                {/* Quick Context Tip */}
                <div className="p-4 rounded-2xl border border-border bg-bg-surface/20 text-xs text-text-secondary leading-relaxed">
                  <div className="flex items-center gap-1.5 font-bold text-text-primary mb-1 text-[11px] uppercase tracking-wider">
                    <Info size={13} className="text-accent shrink-0" />
                    <span>Backend Auth Governance</span>
                  </div>
                  Identity provisioning, role authority, organizations, account suspension, and entitlements are enforced strictly by the backend Edge Function and database RLS.
                </div>
              </>
            ) : (
              <div className="p-3 rounded-2xl border border-border bg-bg-surface/50 flex flex-row lg:flex-col items-center justify-between lg:justify-start gap-2">
                <button
                  type="button"
                  onClick={() => setIsSidebarExpanded(true)}
                  className="p-2 rounded-xl hover:bg-bg-primary text-text-secondary hover:text-text-primary transition-all cursor-pointer"
                  title="Expand Sidebar"
                  aria-label="Expand Console Functions Sidebar"
                >
                  <ChevronRight size={16} />
                </button>

                <div className="h-5 w-px lg:h-px lg:w-full bg-border/60" />

                <nav className="flex flex-row lg:flex-col items-center gap-1.5 lg:w-full">
                  <button
                    type="button"
                    onClick={() => setActiveTab('users')}
                    title="User Role Management"
                    aria-label="User Role Management"
                    className={`p-3 rounded-xl transition-all flex items-center justify-center lg:w-full ${
                      activeTab === 'users'
                        ? 'bg-accent text-black shadow-md shadow-accent/20'
                        : 'text-text-secondary hover:text-text-primary hover:bg-bg-primary'
                    }`}
                  >
                    <Users size={16} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('entitlements')}
                    title="Entitlement Management"
                    aria-label="Entitlement Management"
                    className={`p-3 rounded-xl transition-all flex items-center justify-center lg:w-full ${
                      activeTab === 'entitlements'
                        ? 'bg-accent text-black shadow-md shadow-accent/20'
                        : 'text-text-secondary hover:text-text-primary hover:bg-bg-primary'
                    }`}
                  >
                    <KeyRound size={16} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('orgs')}
                    title="Enterprise Orgs"
                    aria-label="Enterprise Orgs"
                    className={`p-3 rounded-xl transition-all flex items-center justify-center lg:w-full ${
                      activeTab === 'orgs'
                        ? 'bg-accent text-black shadow-md shadow-accent/20'
                        : 'text-text-secondary hover:text-text-primary hover:bg-bg-primary'
                    }`}
                  >
                    <Database size={16} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('licenses')}
                    title="Licenses & Quotas"
                    aria-label="Licenses & Quotas"
                    className={`p-3 rounded-xl transition-all flex items-center justify-center lg:w-full ${
                      activeTab === 'licenses'
                        ? 'bg-accent text-black shadow-md shadow-accent/20'
                        : 'text-text-secondary hover:text-text-primary hover:bg-bg-primary'
                    }`}
                  >
                    <Sliders size={16} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('compliance')}
                    title="GTM Compliance (Hold)"
                    aria-label="GTM Compliance (Hold)"
                    className={`p-3 rounded-xl transition-all flex items-center justify-center lg:w-full ${
                      activeTab === 'compliance'
                        ? 'bg-accent text-black'
                        : 'text-text-secondary opacity-50 cursor-not-allowed hover:bg-transparent'
                    }`}
                    disabled
                  >
                    <Activity size={16} />
                  </button>
                </nav>

                <div
                  className="hidden lg:flex items-center justify-center pt-2 mt-1 border-t border-border/60 w-full"
                  title="Sandbox Governance: Identity creation, role mapping, and removal are immediately simulated across the front-end layers. Valid Supabase configurations sync seamlessly to cloud records dynamically."
                >
                  <Info size={14} className="text-accent opacity-80" />
                </div>
              </div>
            )}
          </aside>

          {/* ACTIVE WORKSPACE WORK AREA */}
          <main className="flex-1 min-w-0 w-full">
            
            {/* 1. USER ROLE MANAGEMENT WORKSPACE (Organization Workspace Level Master View) */}
            {activeTab === 'users' && (
              <div className="space-y-6">
                
                {/* Statistics Banner */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    {
                      label: 'Workspaces & Orgs',
                      value: organizationsList.length,
                      subtext: `${organizationsList.filter(o => o.org_type === 'Enterprise').length} Enterprise · ${organizationsList.filter(o => o.org_type === 'Personal').length} Personal`,
                      icon: Building2,
                      color: 'text-accent'
                    },
                    {
                      label: 'Total AI Credits',
                      value: formatAiCreditSummaryNumber(totalEntitledAiCredits),
                      subtext: `${formatAiCreditSummaryNumber(totalConsumedAiCredits)} / ${formatAiCreditSummaryNumber(totalEntitledAiCredits)} Consumed / Entitled`,
                      icon: Coins,
                      color: 'text-sky-400'
                    },
                    {
                      label: 'Allocated Seats',
                      value: `${totalSeatsAllocated} / ${totalSeatsPurchased}`,
                      subtext: 'Active / Purchased capacity',
                      icon: Ticket,
                      color: 'text-purple-400'
                    },
                    {
                      label: 'Compliance Active',
                      value: usersList.filter(u => u.account_status !== 'suspended' && u.account_status !== 'terminated' && isRevOSAccountActive(u.is_active, u.expiration_date)).length,
                      subtext: 'Non-suspended & valid',
                      icon: Check,
                      color: 'text-emerald-400'
                    },
                  ].map((stat, i) => (
                    <div key={i} className="p-4 rounded-2xl border border-border bg-bg-surface flex items-center justify-between shadow-sm">
                      <div>
                        <span className="text-[10px] text-text-secondary uppercase tracking-wider block font-bold">{stat.label}</span>
                        <span className="text-lg sm:text-xl font-black mt-1 block font-mono">{stat.value}</span>
                        <span className="text-[10px] text-text-secondary mt-0.5 block">{stat.subtext}</span>
                      </div>
                      <stat.icon className={`h-5 w-5 ${stat.color} opacity-80`} />
                    </div>
                  ))}
                </div>

                {/* Search & Actions Bar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 rounded-2xl border border-border bg-bg-surface/40">
                  
                  {/* Search box */}
                  <div className="relative flex-1 max-w-md">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-text-secondary">
                      <Search size={16} />
                    </span>
                    <input
                      type="text"
                      className="w-full pl-9 pr-4 py-2 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-accent transition-colors"
                      placeholder="Search workspaces, organizations, member credentials or roles..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

                  {/* Actions Buttons */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        const entDefs = getEffectiveEntitlementsForRole('enterprise_user', liveEntitlementMatrix, 1);
                        setOrganizationName('');
                        setOrganizationType('Enterprise');
                        setFullName('');
                        setEmail('');
                        setPassword('');
                        setInviteByEmail(true);
                        setRole('enterprise_user');
                        setCreateOrgManuallyEdited({});
                        setCreateOrgForm((p) => ({
                          ...p,
                          name: '',
                          admin_email: '',
                          admin_full_name: '',
                          admin_password: '',
                          purchased_licenses: 1,
                          retention_days: entDefs.data_retention_days,
                          org_rpm_limit: entDefs.rpm_limit,
                          org_rpd_limit: entDefs.rpd_limit,
                          org_ai_credit_pool: entDefs.monthly_ai_credits,
                          gtmos_campaigns_quantity: entDefs.gtmos_campaigns_quantity,
                          leads_quantity: entDefs.leads_quantity,
                          pipeline_opportunities_quantity: entDefs.pipeline_opportunities_quantity,
                          ve_business_case_quantity: entDefs.ve_business_case_quantity,
                          expires_at: '',
                          feature_entitlements: getEffectiveFeaturesForRole('enterprise_user', liveMatrixRows)
                        }));
                        setIsCreateOrgModalOpen(true);
                      }}
                      className="px-4 py-2.5 rounded-xl border border-border bg-bg-surface hover:border-accent/40 text-text-primary text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                      title="Provision a new Enterprise Organization"
                    >
                      <Building2 size={15} className="text-accent" />
                      <span>Create Enterprise Org</span>
                    </button>

                    <button
                      onClick={() => {
                        setFullName('');
                        setEmail('');
                        setPassword('');
                        setInviteByEmail(false);
                        setOrganizationName('');
                        setIsActive(true);
                        setOrganizationType('Personal');
                        applyRoleDefaultsToAddForm('free_user');
                        setIsAddModalOpen(true);
                      }}
                      className="px-4 py-2.5 bg-accent text-black font-extrabold text-xs sm:text-sm rounded-xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2 shadow-lg shadow-accent/15 shrink-0 cursor-pointer"
                      id="add-user-trigger"
                    >
                      <Plus size={16} />
                      <span>Create User Account</span>
                    </button>

                    <button
                      type="button"
                      onClick={loadData}
                      disabled={isLoading}
                      className="p-2.5 rounded-xl border border-border bg-bg-surface hover:text-accent transition-colors cursor-pointer text-text-secondary"
                      title="Sync Workspaces & Identities"
                      aria-label="Sync Workspaces and Identities"
                    >
                      <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
                    </button>
                  </div>
                </div>

                {/* Organization Workspace Master Directory */}
                <div className="border border-border rounded-2xl bg-bg-surface overflow-hidden shadow-md">
                  
                  {isLoading ? (
                    <div className="p-12 flex flex-col items-center justify-center">
                      <Loader2 className="h-8 w-8 text-accent animate-spin mb-3" />
                      <span className="text-xs text-text-secondary uppercase tracking-widest font-bold">Querying workspace &amp; identity hierarchy...</span>
                    </div>
                  ) : filteredEnterpriseOrgs.length === 0 && filteredPersonalUsers.length === 0 ? (
                    <div className="p-12 text-center text-text-secondary text-sm">
                      No organizations or identities found matching the query context.
                    </div>
                  ) : (
                    <div>
                      {/* Desktop Table (medium devices and up) */}
                      <div className="overflow-x-auto custom-scrollbar-horizontal">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-bg-primary/60 border-b border-border text-[10px] uppercase font-black text-text-secondary tracking-wider">
                              <th className="p-4 pl-6 whitespace-nowrap">User Identity</th>
                              <th className="p-4 whitespace-nowrap">Authorized Role</th>
                              <th className="p-4 whitespace-nowrap">AI Credit</th>
                              <th className="p-4 whitespace-nowrap">AI Credit Consumption</th>
                              <th className="p-4 whitespace-nowrap">RPM</th>
                              <th className="p-4 whitespace-nowrap">RPD</th>
                              <th className="p-4 whitespace-nowrap">Registered</th>
                              <th className="p-4 whitespace-nowrap">Expiration Date</th>
                              <th className="p-4 whitespace-nowrap">Days to Expiration</th>
                              <th className="p-4 whitespace-nowrap">Status</th>
                              <th className="p-4 whitespace-nowrap">Organization</th>
                              <th className="p-4 text-right pr-6 whitespace-nowrap">Identity Controls</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/40">
                            {/* Enterprise Organization & Admin Rows (Expandable Workspace + Add Member Icon) */}
                            {filteredEnterpriseOrgs.map((org) => {
                              const members = getOrgMembers(org);
                              const isExpanded = expandedOrgIds[org.id] ?? false;
                              const adminUser: AdminUser = members.find(m => isEnterpriseAdminRole(m.role)) || members[0] || {
                                id: `admin-${org.id}`,
                                email: `${org.name.toLowerCase().replace(/\s+/g, '')}.admin@revos.ai`,
                                full_name: `${org.name} Workspace Admin`,
                                role: 'enterprise_user',
                                is_active: org.status === 'active',
                                account_status: (org.status === 'active' ? 'active' : 'suspended') as RevosAccountStatus,
                                rpm_limit: org.subscription?.org_rpm_limit ?? DEFAULT_GEMINI_LIMITS.rpmLimit,
                                rpd_limit: org.subscription?.org_rpd_limit ?? DEFAULT_GEMINI_LIMITS.rpdLimit,
                                ai_credit_monthly_limit: org.subscription?.org_ai_credit_pool ?? 1000,
                                ai_credits_consumed: org.subscription?.org_ai_credits_used ?? 0,
                                gtmos_campaigns_quantity: org.subscription?.gtmos_campaigns_quantity ?? 10,
                                leads_quantity: org.subscription?.leads_quantity ?? 50,
                                pipeline_opportunities_quantity: org.subscription?.pipeline_opportunities_quantity ?? 25,
                                ve_business_case_quantity: org.subscription?.ve_business_case_quantity ?? 10,
                                data_retention_days: org.retention_days ?? org.subscription?.retention_days ?? 7,
                                organization_type: 'Enterprise' as const,
                                org_id: org.id,
                                organization_name: org.name,
                                expiration_date: org.subscription?.expires_at ? String(org.subscription.expires_at).slice(0, 10) : null,
                                created_at: org.created_at || new Date().toISOString()
                              };

                              const orgAiCreditPool = Number(
                                org.subscription?.org_ai_credit_pool ?? adminUser.ai_credit_monthly_limit ?? 1000
                              );
                              const orgAiCreditsConsumed = Number(
                                aiCreditByOrgId[org.id]?.ai_credits_consumed ??
                                  org.subscription?.org_ai_credits_used ??
                                  adminUser.ai_credits_consumed ??
                                  0
                              );
                              const adminRegisteredDate = formatPtDateStr(adminUser.created_at || org.created_at);
                              const adminValidDays = getValidDaysValue(
                                adminUser.expiration_date,
                                adminUser.created_at || org.created_at,
                                adminUser.valid_days
                              );

                              const adminRoleDetails = ROLE_CONFIG[adminUser.role] || { label: adminUser.role, colorClass: 'bg-border text-text-primary' };
                              const withinExpiration = isWithinExpirationDate(adminUser.expiration_date);
                              const effectiveActive = adminUser.account_status !== 'suspended' && adminUser.account_status !== 'terminated' && isRevOSAccountActive(adminUser.is_active, adminUser.expiration_date);
                              const statusLabel = adminUser.account_status === 'terminated'
                                ? 'Terminated'
                                : adminUser.account_status === 'suspended'
                                  ? 'Suspended'
                                  : effectiveActive
                                    ? 'Active'
                                    : adminUser.is_active && !withinExpiration
                                      ? 'Expired'
                                      : 'Restricted';

                              return (
                                <React.Fragment key={org.id}>
                                  {/* Enterprise Admin User Row */}
                                  <tr className={`transition-colors text-xs sm:text-sm ${isExpanded ? 'bg-bg-primary/40' : 'hover:bg-bg-primary/20'}`}>
                                    {/* User Identity with Expand Chevron for Enterprise Admin */}
                                    <td className="p-4 pl-6 whitespace-nowrap">
                                      <div className="flex items-center gap-3">
                                        <button
                                          type="button"
                                          onClick={() => toggleOrgExpanded(org.id)}
                                          className="p-1 rounded-md hover:bg-bg-primary text-text-secondary hover:text-accent transition-all cursor-pointer"
                                          title={isExpanded ? 'Collapse Workspace Members' : 'Expand Workspace Members'}
                                        >
                                          {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                        </button>
                                        <div className="w-8 h-8 rounded-full bg-sky-500/10 border border-sky-500/25 text-sky-400 flex items-center justify-center font-black text-xs font-mono shrink-0">
                                          {(adminUser.full_name || adminUser.email || org.name).substring(0, 2).toUpperCase()}
                                        </div>
                                        <div>
                                          <div className="font-bold text-text-primary flex items-center gap-1.5">
                                            <span>{adminUser.full_name || `${org.name} Workspace Admin`}</span>
                                            {adminUser.id === user?.id && (
                                              <span className="text-[9px] uppercase tracking-wider bg-accent/20 text-accent px-1.5 py-0.5 rounded font-bold">Self</span>
                                            )}
                                          </div>
                                          <span className="text-[11px] text-text-secondary block mt-0.5">{adminUser.email}</span>
                                        </div>
                                      </div>
                                    </td>

                                    {/* Authorized Role */}
                                    <td className="p-4 whitespace-nowrap">
                                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] border font-bold uppercase tracking-wider ${adminRoleDetails.colorClass}`}>
                                        {adminRoleDetails.label}
                                      </span>
                                    </td>

                                    {/* AI Credit (Enterprise Pool) */}
                                    <td className="p-4 font-mono text-xs text-text-secondary whitespace-nowrap">
                                      <span className="text-text-primary font-bold">{orgAiCreditPool.toLocaleString()}</span> AI Credits Pool/mo
                                    </td>

                                    {/* AI Credit Consumption */}
                                    <td className="p-4 font-mono text-xs text-text-secondary whitespace-nowrap">
                                      <span className="text-accent font-bold">
                                        {Number(orgAiCreditsConsumed.toFixed(4)).toLocaleString()}
                                      </span>{' '}
                                      AI Credit Consumed
                                    </td>

                                    {/* RPM */}
                                    <td className="p-4 font-mono text-xs text-text-primary font-bold tabular-nums whitespace-nowrap">
                                      {adminUser.rpm_limit.toLocaleString()}
                                    </td>

                                    {/* RPD */}
                                    <td className="p-4 font-mono text-xs text-text-primary font-bold tabular-nums whitespace-nowrap">
                                      {adminUser.rpd_limit.toLocaleString()}
                                    </td>

                                    {/* Registered Date */}
                                    <td className="p-4 font-mono text-xs text-text-secondary tabular-nums whitespace-nowrap">
                                      {adminRegisteredDate}
                                    </td>

                                    {/* Expiration Date */}
                                    <td className="p-4 font-mono text-xs tabular-nums whitespace-nowrap">
                                      <span className={!withinExpiration ? 'text-red-400 font-bold' : 'text-text-secondary'}>
                                        {adminUser.expiration_date || 'No Expiration'}
                                      </span>
                                    </td>

                                    {/* Days to Expiration (valid_days) */}
                                    <td className="p-4 font-mono text-xs tabular-nums whitespace-nowrap">
                                      {adminValidDays === null ? (
                                        <span className="text-text-secondary">No Expiration</span>
                                      ) : (
                                        <span className={!withinExpiration || adminValidDays <= 0 ? 'text-red-400 font-bold' : 'text-text-primary font-bold'}>
                                          {adminValidDays} days
                                        </span>
                                      )}
                                    </td>

                                    {/* Status */}
                                    <td className="p-4 whitespace-nowrap">
                                      <div className="flex items-center gap-2">
                                        <span className={`h-2 w-2 rounded-full ${effectiveActive ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                                        <span className={`text-[11px] font-medium uppercase tracking-wider ${effectiveActive ? 'text-text-secondary' : 'text-red-400 font-bold'}`}>
                                          {statusLabel}
                                        </span>
                                      </div>
                                    </td>

                                    {/* Organization */}
                                    <td className="p-4 whitespace-nowrap">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-bold text-text-primary text-xs">{org.name}</span>
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-sky-500/10 text-sky-400 border border-sky-500/25">
                                          Enterprise
                                        </span>
                                        <span className="text-[10px] text-text-secondary">
                                          ({members.length} {members.length === 1 ? 'member' : 'members'})
                                        </span>
                                      </div>
                                    </td>

                                    {/* Identity Controls (Enterprise: Toggle status, Add member icon, Edit role & entitlement icon, Terminate icon) */}
                                    <td className="p-4 text-right pr-6 whitespace-nowrap">
                                      <div className="flex items-center justify-end gap-1">
                                        <button
                                          type="button"
                                          onClick={() => handleToggleAccountSuspension(adminUser)}
                                          className={`p-1.5 rounded-lg border border-transparent transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                                            adminUser.account_status === 'suspended' || !adminUser.is_active
                                              ? 'text-emerald-400 hover:text-white hover:bg-emerald-500/10 hover:border-emerald-500/20'
                                              : 'text-amber-400 hover:text-white hover:bg-amber-500/10 hover:border-amber-500/20'
                                          }`}
                                          disabled={adminUser.id === user?.id}
                                          title={
                                            adminUser.id === user?.id
                                              ? 'Self status change locked'
                                              : adminUser.account_status === 'suspended' || !adminUser.is_active
                                                ? 'Activate account'
                                                : 'Suspend account'
                                          }
                                        >
                                          {adminUser.account_status === 'suspended' || !adminUser.is_active ? (
                                            <PlayCircle size={14} />
                                          ) : (
                                            <PauseCircle size={14} />
                                          )}
                                        </button>

                                        {/* Add member to workspace icon - ONLY FOR ENTERPRISE */}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOrganizationName(org.name);
                                            setOrganizationType('Enterprise');
                                            setFullName('');
                                            setEmail('');
                                            setPassword('');
                                            setInviteByEmail(true);
                                            applyRoleDefaultsToAddForm('enterprise_user');
                                            setIsAddModalOpen(true);
                                          }}
                                          className="p-1.5 text-text-secondary hover:text-accent hover:bg-accent/10 rounded-lg transition-colors border border-transparent hover:border-accent/20 cursor-pointer"
                                          title="Add member to workspace"
                                        >
                                          <UserPlus size={14} />
                                        </button>

                                        {/* Edit authorized user role & entitlement icon */}
                                        <button
                                          type="button"
                                          onClick={() => handleEditClick(adminUser)}
                                          className="p-1.5 text-blue-400 hover:text-white hover:bg-blue-500/10 rounded-lg transition-colors border border-transparent hover:border-blue-500/20 cursor-pointer"
                                          title="Edit authorized user role & entitlement"
                                        >
                                          <Edit size={14} />
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => handleDeleteClick(adminUser)}
                                          className="p-1.5 text-red-400 hover:text-white hover:bg-red-500/10 rounded-lg transition-colors border border-transparent hover:border-red-500/20 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                          disabled={adminUser.id === user?.id}
                                          title={adminUser.id === user?.id ? 'Self deletion locked' : 'Terminate identity profile'}
                                        >
                                          <Trash2 size={14} />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>

                                  {/* Inline Member Drill-Down Roster for Enterprise Workspace */}
                                  {isExpanded && (
                                    <tr key={`${org.id}-members`} className="bg-bg-primary/20 border-b border-border/80">
                                      <td colSpan={12} className="p-0">
                                        <div className="py-3 px-6 bg-gradient-to-r from-bg-primary/60 via-bg-surface/30 to-bg-primary/40 border-l-4 border-l-accent">
                                          <div className="flex items-center justify-between mb-3">
                                            <div className="flex items-center gap-2">
                                              <Users size={14} className="text-accent" />
                                              <span className="text-[11px] font-black uppercase tracking-wider text-text-primary">
                                                Workspace Members in {org.name} ({members.length})
                                              </span>
                                            </div>
                                            {/* Add member to workspace icon */}
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setOrganizationName(org.name);
                                                setOrganizationType('Enterprise');
                                                setFullName('');
                                                setEmail('');
                                                setPassword('');
                                                setInviteByEmail(true);
                                                applyRoleDefaultsToAddForm('enterprise_user');
                                                setIsAddModalOpen(true);
                                              }}
                                              className="p-1.5 rounded-lg border border-border bg-bg-surface hover:text-accent hover:border-accent/40 text-text-secondary transition-all cursor-pointer"
                                              title="Add member to workspace"
                                            >
                                              <UserPlus size={13} />
                                            </button>
                                          </div>

                                          {members.length === 0 ? (
                                            <div className="py-4 text-center text-xs text-text-secondary border border-dashed border-border/60 rounded-xl bg-bg-surface/30">
                                              No member identities allocated to this workspace yet. Click the add member icon above to add users.
                                            </div>
                                          ) : (
                                            <div className="overflow-x-auto rounded-xl border border-border/70 bg-bg-surface shadow-xs">
                                              <table className="w-full text-left border-collapse text-xs">
                                                <thead>
                                                  <tr className="bg-bg-primary/70 border-b border-border text-[9.5px] uppercase font-black text-text-secondary tracking-wider">
                                                    <th className="p-3 pl-4 whitespace-nowrap">Member Identity</th>
                                                    <th className="p-3 whitespace-nowrap">Authorized Role</th>
                                                    <th className="p-3 whitespace-nowrap">Personal RPM</th>
                                                    <th className="p-3 whitespace-nowrap">Personal RPD</th>
                                                    <th className="p-3 whitespace-nowrap">Expiration Date</th>
                                                    <th className="p-3 whitespace-nowrap">Status</th>
                                                    <th className="p-3 text-right pr-4 whitespace-nowrap">Identity Controls</th>
                                                  </tr>
                                                </thead>
                                                <tbody className="divide-y divide-border/40">
                                                  {members.map((u) => {
                                                    const roleDetails = ROLE_CONFIG[u.role] || { label: u.role, colorClass: 'bg-border text-text-primary' };
                                                    const withinExpiration = isWithinExpirationDate(u.expiration_date);
                                                    const effectiveActive = u.account_status !== 'suspended' && u.account_status !== 'terminated' && isRevOSAccountActive(u.is_active, u.expiration_date);
                                                    const statusLabel = u.account_status === 'terminated'
                                                      ? 'Terminated'
                                                      : u.account_status === 'suspended'
                                                        ? 'Suspended'
                                                        : effectiveActive
                                                          ? 'Active'
                                                          : u.is_active && !withinExpiration
                                                            ? 'Expired'
                                                            : 'Restricted';

                                                    return (
                                                      <tr key={u.id} className="hover:bg-bg-primary/40 transition-colors">
                                                        <td className="p-3 pl-4 whitespace-nowrap">
                                                          <div className="flex items-center gap-2.5">
                                                            <div className="w-7 h-7 rounded-full bg-accent/10 border border-accent/25 text-accent flex items-center justify-center font-black text-[11px] font-mono shrink-0">
                                                              {(u.full_name || u.email).substring(0, 2).toUpperCase()}
                                                            </div>
                                                            <div>
                                                              <div className="font-bold text-text-primary flex items-center gap-1.5">
                                                                <span>{u.full_name || 'Anonymous User'}</span>
                                                                {u.id === user?.id && (
                                                                  <span className="text-[8.5px] uppercase tracking-wider bg-accent/20 text-accent px-1.5 py-0.2 rounded font-bold">Self</span>
                                                                )}
                                                              </div>
                                                              <span className="text-[10.5px] text-text-secondary block">{u.email}</span>
                                                            </div>
                                                          </div>
                                                        </td>
                                                        <td className="p-3 whitespace-nowrap">
                                                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9.5px] border font-bold uppercase tracking-wider ${roleDetails.colorClass}`}>
                                                            {roleDetails.label}
                                                          </span>
                                                        </td>
                                                        <td className="p-3 font-mono text-[11px] text-text-primary font-bold tabular-nums whitespace-nowrap">
                                                          {u.rpm_limit.toLocaleString()}
                                                        </td>
                                                        <td className="p-3 font-mono text-[11px] text-text-primary font-bold tabular-nums whitespace-nowrap">
                                                          {u.rpd_limit.toLocaleString()}
                                                        </td>
                                                        <td className="p-3 font-mono text-[11px] whitespace-nowrap">
                                                          <span className={!withinExpiration ? 'text-red-400 font-bold' : 'text-text-secondary'}>
                                                            {u.expiration_date || 'No Expiration'}
                                                          </span>
                                                        </td>
                                                        <td className="p-3 whitespace-nowrap">
                                                          <div className="flex items-center gap-1.5">
                                                            <span className={`h-2 w-2 rounded-full ${effectiveActive ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                                                            <span className={`text-[10px] font-bold uppercase tracking-wider ${effectiveActive ? 'text-text-secondary' : 'text-red-400'}`}>
                                                              {statusLabel}
                                                            </span>
                                                          </div>
                                                        </td>
                                                        <td className="p-3 text-right pr-4 whitespace-nowrap">
                                                          <div className="flex items-center justify-end gap-1">
                                                            <button
                                                              type="button"
                                                              onClick={() => handleToggleAccountSuspension(u)}
                                                              className={`p-1.5 rounded-lg border border-transparent transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                                                                u.account_status === 'suspended' || !u.is_active
                                                                  ? 'text-emerald-400 hover:text-white hover:bg-emerald-500/10 hover:border-emerald-500/20'
                                                                  : 'text-amber-400 hover:text-white hover:bg-amber-500/10 hover:border-amber-500/20'
                                                              }`}
                                                              disabled={u.id === user?.id}
                                                              title={
                                                                u.id === user?.id
                                                                  ? 'Self status change locked'
                                                                  : u.account_status === 'suspended' || !u.is_active
                                                                    ? 'Activate account'
                                                                    : 'Suspend account'
                                                              }
                                                            >
                                                              {u.account_status === 'suspended' || !u.is_active ? (
                                                                <PlayCircle size={14} />
                                                              ) : (
                                                                <PauseCircle size={14} />
                                                              )}
                                                            </button>

                                                            {/* Edit authorized user role & entitlement icon */}
                                                            <button
                                                              type="button"
                                                              onClick={() => handleEditClick(u)}
                                                              className="p-1.5 text-blue-400 hover:text-white hover:bg-blue-500/10 rounded-lg transition-colors border border-transparent hover:border-blue-500/20 cursor-pointer"
                                                              title="Edit authorized user role & entitlement"
                                                            >
                                                              <Edit size={14} />
                                                            </button>

                                                            <button
                                                              type="button"
                                                              onClick={() => handleDeleteClick(u)}
                                                              className="p-1.5 text-red-400 hover:text-white hover:bg-red-500/10 rounded-lg transition-colors border border-transparent hover:border-red-500/20 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                                              disabled={u.id === user?.id}
                                                              title={u.id === user?.id ? 'Self deletion locked' : 'Terminate identity profile'}
                                                            >
                                                              <Trash2 size={14} />
                                                            </button>
                                                          </div>
                                                        </td>
                                                      </tr>
                                                    );
                                                  })}
                                                </tbody>
                                              </table>
                                            </div>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  )}
                                </React.Fragment>
                              );
                            })}

                            {/* Personal User Accounts (No Expand Chevron, No Add Member Icon) */}
                            {filteredPersonalUsers.map((u) => {
                              const roleDetails = ROLE_CONFIG[u.role] || { label: u.role, colorClass: 'bg-border text-text-primary' };
                              const withinExpiration = isWithinExpirationDate(u.expiration_date);
                              const effectiveActive = u.account_status !== 'suspended' && u.account_status !== 'terminated' && isRevOSAccountActive(u.is_active, u.expiration_date);
                              const statusLabel = u.account_status === 'terminated'
                                ? 'Terminated'
                                : u.account_status === 'suspended'
                                  ? 'Suspended'
                                  : effectiveActive
                                    ? 'Active'
                                    : u.is_active && !withinExpiration
                                      ? 'Expired'
                                      : 'Restricted';
                              const personalOrg = organizationsList.find((o) => u.org_id && o.id === u.org_id);
                              const personalAiCredit = Number(
                                u.ai_credit_monthly_limit ?? personalOrg?.subscription?.org_ai_credit_pool ?? 100
                              );
                              const personalAiCreditsConsumed = Number(
                                (u.org_id ? aiCreditByOrgId[u.org_id]?.ai_credits_consumed : undefined) ??
                                  aiCreditByUserId[u.id]?.ai_credits_consumed ??
                                  u.ai_credits_consumed ??
                                  personalOrg?.subscription?.org_ai_credits_used ??
                                  0
                              );
                              const personalRegisteredDate = formatPtDateStr(u.created_at);
                              const personalValidDays = getValidDaysValue(
                                u.expiration_date,
                                u.created_at,
                                u.valid_days
                              );

                              return (
                                <tr key={u.id} className="hover:bg-bg-primary/30 transition-colors text-xs sm:text-sm">
                                  {/* User Identity (Clean alignment with spacing instead of expand chevron) */}
                                  <td className="p-4 pl-6 whitespace-nowrap">
                                    <div className="flex items-center gap-3">
                                      <div className="w-6 shrink-0" />
                                      <div className="w-8 h-8 rounded-full bg-accent/10 border border-accent/25 text-accent flex items-center justify-center font-black text-xs font-mono shrink-0">
                                        {(u.full_name || u.email).substring(0, 2).toUpperCase()}
                                      </div>
                                      <div>
                                        <div className="font-bold text-text-primary flex items-center gap-1.5">
                                          <span>{u.full_name || 'Anonymous User'}</span>
                                          {u.id === user?.id && (
                                            <span className="text-[9px] uppercase tracking-wider bg-accent/20 text-accent px-1.5 py-0.5 rounded font-bold">Self</span>
                                          )}
                                        </div>
                                        <span className="text-[11px] text-text-secondary block mt-0.5">{u.email}</span>
                                      </div>
                                    </div>
                                  </td>

                                  {/* Authorized Role */}
                                  <td className="p-4 whitespace-nowrap">
                                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] border font-bold uppercase tracking-wider ${roleDetails.colorClass}`}>
                                      {roleDetails.label}
                                    </span>
                                  </td>

                                  {/* AI Credit (Personal) */}
                                  <td className="p-4 font-mono text-xs text-text-secondary whitespace-nowrap">
                                    <span className="text-text-primary font-bold">{personalAiCredit.toLocaleString()}</span> AI Credits/mo
                                  </td>

                                  {/* AI Credit Consumption */}
                                  <td className="p-4 font-mono text-xs text-text-secondary whitespace-nowrap">
                                    <span className="text-accent font-bold">
                                      {Number(personalAiCreditsConsumed.toFixed(4)).toLocaleString()}
                                    </span>{' '}
                                    AI Credit Consumed
                                  </td>

                                  {/* RPM */}
                                  <td className="p-4 font-mono text-xs text-text-primary font-bold tabular-nums whitespace-nowrap">
                                    {u.rpm_limit.toLocaleString()}
                                  </td>

                                  {/* RPD */}
                                  <td className="p-4 font-mono text-xs text-text-primary font-bold tabular-nums whitespace-nowrap">
                                    {u.rpd_limit.toLocaleString()}
                                  </td>

                                  {/* Registered Date */}
                                  <td className="p-4 font-mono text-xs text-text-secondary tabular-nums whitespace-nowrap">
                                    {personalRegisteredDate}
                                  </td>

                                  {/* Expiration Date */}
                                  <td className="p-4 font-mono text-xs tabular-nums whitespace-nowrap">
                                    <span className={!withinExpiration ? 'text-red-400 font-bold' : 'text-text-secondary'}>
                                      {u.expiration_date || 'No Expiration'}
                                    </span>
                                  </td>

                                  {/* Days to Expiration (valid_days) */}
                                  <td className="p-4 font-mono text-xs tabular-nums whitespace-nowrap">
                                    {personalValidDays === null ? (
                                      <span className="text-text-secondary">No Expiration</span>
                                    ) : (
                                      <span className={!withinExpiration || personalValidDays <= 0 ? 'text-red-400 font-bold' : 'text-text-primary font-bold'}>
                                        {personalValidDays} days
                                      </span>
                                    )}
                                  </td>

                                  {/* Status */}
                                  <td className="p-4 whitespace-nowrap">
                                    <div className="flex items-center gap-2">
                                      <span className={`h-2 w-2 rounded-full ${effectiveActive ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                                      <span className={`text-[11px] font-medium uppercase tracking-wider ${effectiveActive ? 'text-text-secondary' : 'text-red-400 font-bold'}`}>
                                        {statusLabel}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Organization */}
                                  <td className="p-4 whitespace-nowrap">
                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[9.5px] font-bold uppercase tracking-wider bg-bg-primary text-text-secondary border border-border">
                                      Personal
                                    </span>
                                  </td>

                                  {/* Identity Controls (Personal: Toggle status, Edit role & entitlement icon, Terminate icon. NO Add Member icon) */}
                                  <td className="p-4 text-right pr-6 whitespace-nowrap">
                                    <div className="flex items-center justify-end gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleToggleAccountSuspension(u)}
                                        className={`p-1.5 rounded-lg border border-transparent transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                                          u.account_status === 'suspended' || !u.is_active
                                            ? 'text-emerald-400 hover:text-white hover:bg-emerald-500/10 hover:border-emerald-500/20'
                                            : 'text-amber-400 hover:text-white hover:bg-amber-500/10 hover:border-amber-500/20'
                                        }`}
                                        disabled={u.id === user?.id}
                                        title={
                                          u.id === user?.id
                                            ? 'Self status change locked'
                                            : u.account_status === 'suspended' || !u.is_active
                                              ? 'Activate account'
                                              : 'Suspend account'
                                        }
                                      >
                                        {u.account_status === 'suspended' || !u.is_active ? <PlayCircle size={14} /> : <PauseCircle size={14} />}
                                      </button>

                                      {/* Edit authorized user role & entitlement icon */}
                                      <button
                                        type="button"
                                        onClick={() => handleEditClick(u)}
                                        className="p-1.5 text-blue-400 hover:text-white hover:bg-blue-500/10 rounded-lg transition-colors border border-transparent hover:border-blue-500/20 cursor-pointer"
                                        title="Edit authorized user role & entitlement"
                                      >
                                        <Edit size={14} />
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => handleDeleteClick(u)}
                                        className="p-1.5 text-red-400 hover:text-white hover:bg-red-500/10 rounded-lg transition-colors border border-transparent hover:border-red-500/20 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                        disabled={u.id === user?.id}
                                        title={u.id === user?.id ? 'Self deletion locked' : 'Terminate identity profile'}
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                </div>

              </div>
            )}

            {/* 2. ENTITLEMENT MANAGEMENT WORKSPACE */}
            {activeTab === 'entitlements' && (
              <div className="space-y-6">
                <div className="p-5 sm:p-6 rounded-2xl border border-border bg-bg-surface shadow-sm flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/25 text-accent flex items-center justify-center shrink-0">
                    <KeyRound size={20} />
                  </div>
                  <div>
                    <h2 className="text-lg sm:text-xl font-black uppercase tracking-wider text-text-primary">
                      Entitlement Management
                    </h2>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Role-based feature access, capability grants, and quota policy allocation
                    </p>
                  </div>
                </div>

                <AiCreditDefinitionSection
                  userId={user?.id}
                  onDefinitionsUpdated={() => void loadData()}
                />

                <div className="mt-8">
                  <EntitlementAccessMatrixManager
                    onMatrixSaved={(rows) => {
                      if (rows) setLiveEntitlementMatrix(rows);
                      void loadData();
                      void refreshAuthContext();
                    }}
                  />
                </div>

                <div className="mt-8">
                  <FeatureAccessMatrixManager
                    onMatrixSaved={() => {
                      void loadData();
                      void refreshAuthContext();
                    }}
                  />
                </div>
              </div>
            )}

            {/* 3. ENTERPRISE ORGS WORKSPACE (Placeholder) */}
            {activeTab === 'orgs' && (
              <div className="p-8 sm:p-10 rounded-2xl border border-border bg-bg-surface shadow-sm text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-accent/10 border border-accent/25 text-accent flex items-center justify-center mx-auto">
                  <Database size={22} />
                </div>
                <div className="space-y-1.5 max-w-md mx-auto">
                  <div className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-bg-primary border border-border text-text-secondary">
                    Placeholder
                  </div>
                  <h2 className="text-lg sm:text-xl font-black uppercase tracking-wider text-text-primary">
                    Enterprise Orgs &amp; Policies
                  </h2>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    This workspace is reserved as a placeholder. Enterprise organizations and policies are managed directly in User Role Management.
                  </p>
                </div>
              </div>
            )}

            {/* 4. LICENSES & QUOTAS WORKSPACE (Placeholder) */}
            {activeTab === 'licenses' && (
              <div className="p-8 sm:p-10 rounded-2xl border border-border bg-bg-surface shadow-sm text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-accent/10 border border-accent/25 text-accent flex items-center justify-center mx-auto">
                  <Sliders size={22} />
                </div>
                <div className="space-y-1.5 max-w-md mx-auto">
                  <div className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-bg-primary border border-border text-text-secondary">
                    Placeholder
                  </div>
                  <h2 className="text-lg sm:text-xl font-black uppercase tracking-wider text-text-primary">
                    Licenses &amp; Quotas
                  </h2>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    This workspace is reserved as a placeholder. Seat capacity and user entitlements are managed directly in User Role Management.
                  </p>
                </div>
              </div>
            )}

          </main>
        </div>

      </div>

      {/* ======================================= */}
      {/* ADD IDENTITY PROFILE MODAL */}
      {/* ======================================= */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
          <div className="bg-bg-surface border border-border w-full max-w-[666px] max-h-[calc(100vh-2rem)] rounded-2xl shadow-2xl relative flex flex-col overflow-hidden animate-zoom-in">
            <div className="h-1.5 bg-accent w-full shrink-0" />

            <div className="flex justify-between items-center px-5 py-3 border-b border-border/60 shrink-0">
              <div className="flex items-center gap-2">
                <UserPlus size={18} className="text-accent" />
                <h3 className="text-sm sm:text-base font-black uppercase tracking-wider">Integrate New Identity</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-text-secondary hover:text-white font-bold p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddUserSubmit} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar-vertical px-5 py-3.5 space-y-3">
                {/* Identity Row: 3 compact columns */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-4">
                    <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">Identity Full Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Paul Wang"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-accent"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      placeholder="name@enterprise.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-accent"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">
                      {organizationType === 'Enterprise' && inviteByEmail ? 'Invitation Mode' : 'Password'}
                    </label>
                    <input
                      type="password"
                      required={!(organizationType === 'Enterprise' && inviteByEmail)}
                      disabled={organizationType === 'Enterprise' && inviteByEmail}
                      placeholder={organizationType === 'Enterprise' && inviteByEmail ? 'Email invite link will be sent' : 'Min 6 characters'}
                      value={organizationType === 'Enterprise' && inviteByEmail ? '' : password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-accent disabled:opacity-50"
                    />
                  </div>
                </div>

                {/* Role, Organization & Expiration Row */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start">
                  <div className="sm:col-span-5">
                    <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">System Role Authority</label>
                    <select
                      value={role}
                      onChange={(e) => applyRoleDefaultsToAddForm(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent capitalize"
                    >
                      {Object.entries(ROLE_CONFIG).map(([key, config]) => (
                        <option key={key} value={key}>{config.label}</option>
                      ))}
                    </select>
                    <p className="text-[10px] text-text-secondary mt-1 italic leading-tight">
                      {ROLE_CONFIG[role]?.description}
                    </p>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">Organization</label>
                    <select
                      value={organizationType}
                      onChange={(e) => {
                        const next = e.target.value === 'Enterprise' ? 'Enterprise' : 'Personal';
                        setOrganizationType(next);
                        if (next === 'Personal') setInviteByEmail(false);
                      }}
                      className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                    >
                      <option value="Personal">Personal</option>
                      <option value="Enterprise">Enterprise</option>
                    </select>
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">
                      Expiration Date{' '}
                      <span className="text-[9px] font-normal lowercase text-text-secondary">
                        ({getEffectiveEntitlementsForRole(role, liveEntitlementMatrix, 1).valid_period_label})
                      </span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={expirationDate}
                        onChange={(e) => setExpirationDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                      {expirationDate && (
                        <button
                          type="button"
                          onClick={() => setExpirationDate('')}
                          className="px-2 py-1.5 border border-border rounded-lg text-[10px] font-bold text-text-secondary hover:text-text-primary cursor-pointer shrink-0"
                          title="Clear expiration date"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Compact Functional Status & Enterprise Invite Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-border/60 bg-bg-primary/40">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-[10px] uppercase tracking-wider font-extrabold text-text-secondary">
                      Functional Status
                    </span>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isActive}
                        onChange={(e) => setIsActive(e.target.checked)}
                        className="w-3.5 h-3.5 rounded border-border text-accent focus:ring-accent bg-bg-primary"
                      />
                      <span className="text-xs text-text-primary font-bold">RevOS License Active</span>
                    </label>
                  </div>
                  {organizationType === 'Enterprise' && (
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inviteByEmail}
                        onChange={(e) => setInviteByEmail(e.target.checked)}
                        className="w-3.5 h-3.5 rounded border-border text-accent focus:ring-accent bg-bg-primary"
                      />
                      <span className="text-[11px] text-text-secondary font-medium">Send email invitation instead of password</span>
                    </label>
                  )}
                </div>

                {/* Role Entitlement Quotas (Compact 4-column rows) */}
                <div className="pt-2.5 border-t border-border/60 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase tracking-wider font-extrabold text-text-secondary">
                      Role Entitlement Quotas
                    </span>
                    <button
                      type="button"
                      onClick={() => applyRoleDefaultsToAddForm(role)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-accent/35 bg-accent/10 text-accent text-[10px] font-bold hover:bg-accent/20 transition-colors cursor-pointer"
                    >
                      <RefreshCw size={10} />
                      <span>Reset to Role Matrix Defaults</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">RPM</label>
                      <input
                        type="number"
                        required
                        min={0}
                        max={1000000}
                        value={rpmLimit}
                        onChange={(e) => setRpmLimit(Math.max(0, Number(e.target.value)))}
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">RPD</label>
                      <input
                        type="number"
                        required
                        min={0}
                        max={10000000}
                        value={rpdLimit}
                        onChange={(e) => setRpdLimit(Math.max(0, Number(e.target.value)))}
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">Monthly AI Credits</label>
                      <input
                        type="number"
                        required
                        min={0}
                        step="any"
                        value={aiCreditMonthly}
                        onChange={(e) => setAiCreditMonthly(Math.max(0, Number(e.target.value)))}
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">Retention Days</label>
                      <input
                        type="number"
                        required
                        min={1}
                        max={3650}
                        value={dataRetentionDays}
                        onChange={(e) => setDataRetentionDays(Math.min(3650, Math.max(1, Number(e.target.value) || 7)))}
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">GTMOS Campaigns</label>
                      <input
                        type="number"
                        required
                        min={0}
                        max={1000000}
                        value={gtmosCampaignsQuantity}
                        onChange={(e) => setGtmosCampaignsQuantity(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">Leads Quantity</label>
                      <input
                        type="number"
                        required
                        min={0}
                        max={1000000}
                        value={leadsQuantity}
                        onChange={(e) => setLeadsQuantity(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">Pipeline Opps</label>
                      <input
                        type="number"
                        required
                        min={0}
                        max={1000000}
                        value={pipelineOpportunitiesQuantity}
                        onChange={(e) =>
                          setPipelineOpportunitiesQuantity(Math.max(0, Math.round(Number(e.target.value) || 0)))
                        }
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">VE-Business Case</label>
                      <input
                        type="number"
                        required
                        min={0}
                        max={1000000}
                        value={veBusinessCaseQuantity}
                        onChange={(e) =>
                          setVeBusinessCaseQuantity(Math.max(0, Math.round(Number(e.target.value) || 0)))
                        }
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                    </div>
                  </div>
                </div>

                {/* Categorized Feature Entitlements Auto-Wired to Role Matrix */}
                <FeatureEntitlementsSelector
                  role={role}
                  entitlements={addEntitlementOverrides}
                  roleDefaults={getEffectiveFeaturesForRole(role, liveMatrixRows)}
                  onChange={setAddEntitlementOverrides}
                />
              </div>

              <div className="flex justify-end gap-2.5 px-5 py-3 border-t border-border/60 bg-bg-surface shrink-0">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-1.5 border border-border rounded-xl text-xs sm:text-sm text-text-primary hover:bg-bg-primary transition-colors font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-1.5 bg-accent text-black font-extrabold text-xs sm:text-sm rounded-xl hover:bg-accent/90 transition-colors flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {actionLoading ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                  <span>Provision Account</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================= */}
      {/* EDIT IDENTITY VALUE MODAL */}
      {/* ======================================= */}
      {isEditModalOpen && selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
          <div className="bg-bg-surface border border-border w-full max-w-[666px] max-h-[calc(100vh-2rem)] rounded-2xl shadow-2xl relative flex flex-col overflow-hidden animate-zoom-in">
            <div className="h-1.5 bg-accent w-full shrink-0" />

            <div className="flex justify-between items-center px-5 py-3 border-b border-border/60 shrink-0">
              <div className="flex items-center gap-2">
                <Edit size={18} className="text-accent" />
                <h3 className="text-sm sm:text-base font-black uppercase tracking-wider">Configure Authority Level</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="text-text-secondary hover:text-white font-bold p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleEditUserSubmit} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar-vertical px-5 py-3.5 space-y-3">
                {/* Identity Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">Profile Email</label>
                    <input
                      type="text"
                      disabled
                      value={selectedUser.email}
                      className="w-full px-2.5 py-1.5 border border-border/85 rounded-lg bg-bg-surface opacity-60 text-xs font-mono text-text-secondary cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">Identity Full Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Sarah Jenkins"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                    />
                  </div>
                </div>

                {/* Role, Organization & Expiration Row */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                  <div className="sm:col-span-5">
                    <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">System Role Authority</label>
                    <select
                      value={role}
                      onChange={(e) => {
                        const nextRole = e.target.value;
                        setRole(nextRole);
                        setEntitlementOverrides(getEffectiveFeaturesForRole(nextRole, liveMatrixRows));
                        applyRoleDefaultsToEditForm(
                          nextRole,
                          organizationType === 'Enterprise' ? editPurchasedSeats : 1,
                          true
                        );
                      }}
                      className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent capitalize"
                    >
                      {Object.entries(ROLE_CONFIG).map(([key, config]) => (
                        <option key={key} value={key}>{config.label}</option>
                      ))}
                    </select>
                    <p className="text-[10px] text-text-secondary mt-1 italic leading-tight">
                      {ROLE_CONFIG[role]?.description}
                    </p>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">Organization</label>
                    <select
                      value={organizationType}
                      onChange={(e) => setOrganizationType(e.target.value === 'Enterprise' ? 'Enterprise' : 'Personal')}
                      className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                    >
                      <option value="Personal">Personal</option>
                      <option value="Enterprise">Enterprise</option>
                    </select>
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">Expiration Date</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={expirationDate}
                        onChange={(e) => setExpirationDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                      {expirationDate && (
                        <button
                          type="button"
                          onClick={() => setExpirationDate('')}
                          className="px-2 py-1.5 border border-border rounded-lg text-[10px] font-bold text-text-secondary hover:text-text-primary cursor-pointer shrink-0"
                          title="Clear expiration date"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Compact Account Status & License Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-border/60 bg-bg-primary/40">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-[10px] uppercase tracking-wider font-extrabold text-text-secondary">
                      Account Status &amp; License
                    </span>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isActive}
                        onChange={(e) => {
                          setIsActive(e.target.checked);
                          setAccountStatus(e.target.checked ? 'active' : 'suspended');
                        }}
                        className="w-3.5 h-3.5 rounded border-border text-accent focus:ring-accent bg-bg-primary"
                      />
                      <span className="text-xs text-text-primary font-bold">RevOS License Active</span>
                    </label>
                    <select
                      value={accountStatus}
                      onChange={(e) => {
                        const st = e.target.value as RevosAccountStatus;
                        setAccountStatus(st);
                        setIsActive(st === 'active');
                      }}
                      className="px-2 py-1 border border-border rounded-lg bg-bg-primary text-[11px] font-bold text-text-primary focus:outline-none focus:border-accent"
                    >
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                      <option value="expired">Expired</option>
                    </select>
                  </div>
                  <span className={`text-[10px] font-mono font-bold ${accountStatus === 'active' && isRevOSAccountActive(isActive, expirationDate || null) ? 'text-green-400' : 'text-red-400'}`}>
                    Effective: {accountStatus === 'suspended' ? 'Suspended' : isRevOSAccountActive(isActive, expirationDate || null) ? 'Active' : isActive && !isWithinExpirationDate(expirationDate || null) ? 'Expired (outside Expiration Date)' : 'Restricted'}
                  </span>
                </div>

                {/* RPM, RPD, AI Credit (Monthly) & Data Retention */}
                <div className="pt-2.5 border-t border-border/60 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase tracking-wider font-extrabold text-text-secondary">
                      Entitlement Quotas ({ROLE_CONFIG[role]?.label || role})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        applyRoleDefaultsToEditForm(
                          role,
                          organizationType === 'Enterprise' ? editPurchasedSeats : 1,
                          false
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-accent/35 bg-accent/10 text-accent text-[10px] font-bold hover:bg-accent/20 transition-colors cursor-pointer"
                    >
                      <RefreshCw size={10} />
                      <span>Reset to Role Matrix Defaults</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">RPM</label>
                      <input
                        type="number"
                        required
                        min={0}
                        max={1000000}
                        value={rpmLimit}
                        onChange={(e) => setRpmLimit(Math.max(0, Number(e.target.value)))}
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">RPD</label>
                      <input
                        type="number"
                        required
                        min={0}
                        max={10000000}
                        value={rpdLimit}
                        onChange={(e) => setRpdLimit(Math.max(0, Number(e.target.value)))}
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">
                        AI Credit (Monthly)
                      </label>
                      <input
                        type="number"
                        required
                        min={0}
                        step="any"
                        value={aiCreditMonthly}
                        onChange={(e) => {
                          setEditModalManuallyEdited((p) => ({ ...p, aiCreditMonthly: true }));
                          setAiCreditMonthly(Math.max(0, Number(e.target.value)));
                        }}
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                      <span className="text-[9px] text-text-secondary mt-0.5 block leading-tight">
                        {organizationType === 'Enterprise'
                          ? 'AI Credits Pool/mo'
                          : 'Personal AI Credits/mo'}
                      </span>
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">
                        Data Retention (Days)
                      </label>
                      <input
                        type="number"
                        required
                        min={1}
                        max={3650}
                        value={dataRetentionDays}
                        onChange={(e) =>
                          setDataRetentionDays(Math.min(3650, Math.max(1, Number(e.target.value) || 7)))
                        }
                        className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                      />
                      <span className="text-[9px] text-text-secondary mt-0.5 block leading-tight">
                        After Expiration Date
                      </span>
                    </div>
                  </div>
                </div>

                {/* Engine Quantities (4-column compact row) */}
                {(() => {
                  const matchedEditOrg = organizationsList.find(
                    (o) =>
                      (selectedUser.org_id && o.id === selectedUser.org_id) ||
                      (selectedUser.organization_name &&
                        o.name.toLowerCase().trim() ===
                          selectedUser.organization_name.toLowerCase().trim())
                  );
                  const gtmosUsed = Number(
                    selectedUser.gtmos_campaigns_quantity_used ??
                      matchedEditOrg?.subscription?.gtmos_campaigns_quantity_used ??
                      0
                  );
                  const leadsUsed = Number(
                    selectedUser.leads_quantity_used ??
                      matchedEditOrg?.subscription?.leads_quantity_used ??
                      0
                  );
                  const pipelineUsed = Number(
                    selectedUser.pipeline_opportunities_quantity_used ??
                      matchedEditOrg?.subscription?.pipeline_opportunities_quantity_used ??
                      0
                  );
                  const veUsed =
                    selectedUser.ve_business_case_quantity_used ??
                    matchedEditOrg?.subscription?.ve_business_case_quantity_used ??
                    null;

                  return (
                    <div className="pt-2.5 border-t border-border/60 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary leading-tight min-h-[24px] flex items-end mb-1">
                          GTMOS Campaigns Quantity
                        </label>
                        <input
                          type="number"
                          required
                          min={0}
                          max={1000000}
                          value={gtmosCampaignsQuantity}
                          onChange={(e) => {
                            setEditModalManuallyEdited((p) => ({ ...p, gtmosCampaignsQuantity: true }));
                            setGtmosCampaignsQuantity(Math.max(0, Math.round(Number(e.target.value) || 0)));
                          }}
                          className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                        />
                        <span className="text-[9px] text-text-secondary mt-0.5 block">
                          Used: <span className="font-mono font-bold text-text-primary">{gtmosUsed.toLocaleString()}</span>
                        </span>
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary leading-tight min-h-[24px] flex items-end mb-1">
                          Leads Quantity
                        </label>
                        <input
                          type="number"
                          required
                          min={0}
                          max={1000000}
                          value={leadsQuantity}
                          onChange={(e) => {
                            setEditModalManuallyEdited((p) => ({ ...p, leadsQuantity: true }));
                            setLeadsQuantity(Math.max(0, Math.round(Number(e.target.value) || 0)));
                          }}
                          className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                        />
                        <span className="text-[9px] text-text-secondary mt-0.5 block">
                          Used: <span className="font-mono font-bold text-text-primary">{leadsUsed.toLocaleString()}</span>
                        </span>
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary leading-tight min-h-[24px] flex items-end mb-1">
                          Pipeline Opportunities Quantity
                        </label>
                        <input
                          type="number"
                          required
                          min={0}
                          max={1000000}
                          value={pipelineOpportunitiesQuantity}
                          onChange={(e) => {
                            setEditModalManuallyEdited((p) => ({
                              ...p,
                              pipelineOpportunitiesQuantity: true
                            }));
                            setPipelineOpportunitiesQuantity(
                              Math.max(0, Math.round(Number(e.target.value) || 0))
                            );
                          }}
                          className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                        />
                        <span className="text-[9px] text-text-secondary mt-0.5 block">
                          Used: <span className="font-mono font-bold text-text-primary">{pipelineUsed.toLocaleString()}</span>
                        </span>
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary leading-tight min-h-[24px] flex items-end mb-1">
                          VE-Business Case Quantity
                        </label>
                        <input
                          type="number"
                          required
                          min={0}
                          max={1000000}
                          value={veBusinessCaseQuantity}
                          onChange={(e) => {
                            setEditModalManuallyEdited((p) => ({ ...p, veBusinessCaseQuantity: true }));
                            setVeBusinessCaseQuantity(Math.max(0, Math.round(Number(e.target.value) || 0)));
                          }}
                          className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                        />
                        <span className="text-[9px] text-text-secondary mt-0.5 block">
                          {veUsed !== null && veUsed !== undefined ? (
                            <>
                              Used:{' '}
                              <span className="font-mono font-bold text-text-primary">
                                {Number(veUsed).toLocaleString()}
                              </span>
                            </>
                          ) : (
                            <span className="font-mono text-text-secondary">
                              — / {veBusinessCaseQuantity.toLocaleString()} (Tracking Pending VE Storage)
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* Seats Entitlement & Allocation Section */}
                <div className="pt-2.5 border-t border-border/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Ticket size={13} className="text-accent" />
                      <span className="text-[10px] uppercase tracking-wider font-extrabold text-text-secondary">
                        Seats
                      </span>
                    </div>
                    {organizationType === 'Personal' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                        <CheckCircle2 size={10} />
                        <span>1 / 1 Seat Allocated to Self</span>
                      </span>
                    ) : (
                      <span className="text-[11px] font-mono font-bold text-text-primary">
                        {editActiveSeatsCount} / {editPurchasedSeats} Seats Allocated
                      </span>
                    )}
                  </div>

                  {organizationType === 'Personal' ? (
                    <div className="p-2.5 rounded-xl border border-border/70 bg-bg-primary/50 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-text-secondary font-medium">
                          Entitled Seats: <span className="font-mono font-bold text-text-primary">1 Seat (Fixed)</span>
                        </span>
                        <span className="font-bold text-emerald-400 text-[11px]">
                          Allocated to {selectedUser.full_name || selectedUser.email}
                        </span>
                      </div>
                      <p className="text-[10px] text-text-secondary leading-tight">
                        Personal accounts are entitled to 1 seat automatically allocated to the user themselves.
                      </p>
                    </div>
                  ) : (isEnterpriseAdminRole(role) ||
                      selectedUser.membership_role === 'owner' ||
                      selectedUser.membership_role === 'admin') ? (
                    <div className="p-2.5 rounded-xl border border-border/70 bg-bg-primary/50 space-y-2">
                      {editSeatError && (
                        <div className="p-2 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 text-[11px] flex items-center gap-1.5">
                          <AlertCircle size={13} className="shrink-0" />
                          <span>{editSeatError}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                        <div className="sm:col-span-4">
                          <label className="block text-[10px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">
                            Entitled Seats (Capacity)
                          </label>
                          <input
                            type="number"
                            min={Math.max(1, editActiveSeatsCount)}
                            max={100000}
                            disabled={!editSeatOrgId}
                            value={editPurchasedSeats}
                            onChange={(e) => {
                              const nextSeats = Math.max(1, Math.round(Number(e.target.value) || 1));
                              setEditPurchasedSeats(nextSeats);
                              const scaled = getEffectiveEntitlementsForRole(
                                'enterprise_user',
                                liveEntitlementMatrix,
                                nextSeats
                              );
                              if (!editModalManuallyEdited.aiCreditMonthly) {
                                setAiCreditMonthly(scaled.monthly_ai_credits);
                              }
                              if (!editModalManuallyEdited.gtmosCampaignsQuantity) {
                                setGtmosCampaignsQuantity(scaled.gtmos_campaigns_quantity);
                              }
                              if (!editModalManuallyEdited.leadsQuantity) {
                                setLeadsQuantity(scaled.leads_quantity);
                              }
                              if (!editModalManuallyEdited.pipelineOpportunitiesQuantity) {
                                setPipelineOpportunitiesQuantity(scaled.pipeline_opportunities_quantity);
                              }
                              if (!editModalManuallyEdited.veBusinessCaseQuantity) {
                                setVeBusinessCaseQuantity(scaled.ve_business_case_quantity);
                              }
                            }}
                            className="w-full px-2.5 py-1.5 border border-border rounded-lg bg-bg-surface text-xs font-mono text-text-primary focus:outline-none focus:border-accent disabled:opacity-50"
                          />
                        </div>
                        <div className="sm:col-span-8 text-[11px] text-text-secondary leading-tight space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-text-primary">Admin Seat Authority</span>
                            <button
                              type="button"
                              onClick={() => {
                                const scaled = getEffectiveEntitlementsForRole(
                                  'enterprise_user',
                                  liveEntitlementMatrix,
                                  editPurchasedSeats
                                );
                                setAiCreditMonthly(scaled.monthly_ai_credits);
                                setGtmosCampaignsQuantity(scaled.gtmos_campaigns_quantity);
                                setLeadsQuantity(scaled.leads_quantity);
                                setPipelineOpportunitiesQuantity(scaled.pipeline_opportunities_quantity);
                                setVeBusinessCaseQuantity(scaled.ve_business_case_quantity);
                                setEditModalManuallyEdited({});
                              }}
                              className="px-2 py-0.5 rounded border border-accent/35 bg-accent/10 text-accent text-[10px] font-bold hover:bg-accent/20 cursor-pointer"
                            >
                              Sync with Seats
                            </button>
                          </div>
                          <div>
                            Changing Seats auto-scales Items 1–5 against Enterprise matrix baselines (unless manually overridden).
                          </div>
                        </div>
                      </div>

                      {editSeatOrgId ? (
                        editSeatsLoading ? (
                          <div className="py-2 flex items-center justify-center gap-2 text-xs text-text-secondary">
                            <Loader2 size={13} className="animate-spin text-accent" />
                            <span>Loading workspace member seats...</span>
                          </div>
                        ) : editSeatMembers.length === 0 ? (
                          <div className="py-1.5 text-center text-[11px] text-text-secondary">
                            No members found in this Enterprise workspace yet.
                          </div>
                        ) : (
                          <div className="max-h-32 overflow-y-auto custom-scrollbar-vertical divide-y divide-border/40 rounded-lg border border-border/60 bg-bg-surface">
                            {editSeatMembers.map((m) => {
                              const hasSeat = m.license_allocation?.status === 'active';
                              const isBusy = editSeatBusyId === m.id;
                              return (
                                <div
                                  key={m.id}
                                  className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs"
                                >
                                  <div className="min-w-0">
                                    <div className="font-bold text-text-primary truncate flex items-center gap-1.5">
                                      <span>{m.full_name || m.email || 'Member'}</span>
                                      <span className="text-[9px] font-mono uppercase px-1.5 py-0.2 rounded bg-bg-primary border border-border text-text-secondary">
                                        {m.membership_role}
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-text-secondary truncate">
                                      {m.email}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleToggleEditModalSeat(m)}
                                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold border transition-all cursor-pointer shrink-0 disabled:opacity-50 ${
                                      hasSeat
                                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30'
                                        : 'border-accent/40 bg-accent/10 text-accent hover:bg-accent hover:text-black'
                                    }`}
                                  >
                                    {isBusy ? (
                                      <Loader2 size={12} className="animate-spin" />
                                    ) : hasSeat ? (
                                      'Revoke Seat'
                                    ) : (
                                      'Allocate Seat'
                                    )}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )
                      ) : (
                        <div className="text-[10.5px] text-amber-400">
                          Link or provision an Enterprise organization workspace to allocate member seats.
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-xl border border-border/70 bg-bg-primary/50 space-y-1">
                      {(() => {
                        const selfSeat = editSeatMembers.find((m) => m.user_id === selectedUser.id);
                        const selfAllocated = selfSeat?.license_allocation?.status === 'active';
                        return (
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-text-secondary font-medium">Member Seat Status</span>
                            <span className={`font-bold ${selfAllocated ? 'text-emerald-400' : 'text-amber-400'}`}>
                              {editSeatsLoading
                                ? 'Checking...'
                                : selfAllocated
                                  ? 'Seat Allocated'
                                  : 'Unallocated'}
                            </span>
                          </div>
                        );
                      })()}
                      <p className="text-[10px] text-text-secondary leading-tight">
                        Seat allocation authority is only available for Enterprise users with an admin Authorized Role (Enterprise User, RevOS Admin, or Super Admin).
                      </p>
                    </div>
                  )}
                </div>

                {/* Categorized Feature Entitlements Auto-Wired to Role Matrix */}
                <FeatureEntitlementsSelector
                  role={role}
                  entitlements={entitlementOverrides}
                  roleDefaults={getEffectiveFeaturesForRole(role, liveMatrixRows)}
                  onChange={setEntitlementOverrides}
                />
              </div>

              <div className="flex justify-end gap-2.5 px-5 py-3 border-t border-border/60 bg-bg-surface shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-1.5 border border-border rounded-xl text-xs sm:text-sm text-text-primary hover:bg-bg-primary transition-colors font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-1.5 bg-accent text-black font-extrabold text-xs sm:text-sm rounded-xl hover:bg-accent/90 transition-colors flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {actionLoading ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                  <span>Save Authorities</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================= */}
      {/* DELETE CONFIRMATION MODAL */}
      {/* ======================================= */}
      {isDeleteModalOpen && selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
          
          <div className="bg-bg-surface border border-border w-full max-w-md rounded-2xl shadow-2xl p-6 relative animate-zoom-in">
            <div className="absolute top-0 inset-x-0 h-1.5 bg-red-500" />

            <div className="flex items-start gap-3 mb-4">
              <AlertCircle size={24} className="text-red-500 shrink-0" />
              <div>
                <h3 className="text-base sm:text-lg font-black uppercase tracking-wider text-text-primary">Erase Identity Profile?</h3>
                <p className="text-xs text-text-secondary mt-1">This operation is irreversible. All roles, organization ties, and entitlements logs linked to this profile will be terminated.</p>
              </div>
            </div>

            <div className="p-4 bg-red-500/5 border border-red-500/10 rounded-xl space-y-1 mb-6 text-xs font-medium text-text-secondary">
              <div>Name: <span className="text-text-primary font-bold">{selectedUser.full_name || 'Anonymous User'}</span></div>
              <div>Email: <span className="text-text-primary font-bold">{selectedUser.email}</span></div>
              <div>Assigned Authority: <span className="text-red-400 font-bold uppercase">{ROLE_CONFIG[selectedUser.role]?.label || selectedUser.role}</span></div>
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2 border border-border rounded-xl text-xs sm:text-sm text-text-primary hover:bg-bg-primary transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteUserSubmit}
                disabled={actionLoading}
                className="px-5 py-2 bg-red-500 hover:bg-red-600 text-white font-extrabold text-xs sm:text-sm rounded-xl transition-colors flex items-center gap-2"
              >
                {actionLoading && <Loader2 size={16} className="animate-spin" />}
                <span>Erase User</span>
              </button>
            </div>

          </div>

        </div>
      )}

      {/* ======================================= */}
      {/* CONFIGURE ORGANIZATION ENTITLEMENTS MODAL */}
      {/* ======================================= */}
      {editingOrg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in"
          onClick={() => setEditingOrg(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-border bg-bg-surface shadow-2xl p-6 max-h-[90vh] overflow-y-auto space-y-4 animate-zoom-in relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-0 inset-x-0 h-1.5 bg-accent" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sliders size={20} className="text-accent" />
                <h3 className="text-base sm:text-lg font-black uppercase tracking-wider text-text-primary">
                  Configure Workspace: {editingOrg.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingOrg(null)}
                className="text-text-secondary hover:text-white font-bold p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEditOrg} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Workspace Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editOrgForm.name}
                    onChange={(e) => setEditOrgForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Lifecycle Status
                  </label>
                  <select
                    value={editOrgForm.status}
                    onChange={(e) =>
                      setEditOrgForm((p) => ({
                        ...p,
                        status: e.target.value as OrganizationLifecycleStatus
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                  >
                    <option value="active">Active</option>
                    <option value="pending_setup">Pending Setup</option>
                    <option value="suspended">Suspended</option>
                    <option value="expired">Expired</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Retention Days
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editOrgForm.retention_days}
                    onChange={(e) =>
                      setEditOrgForm((p) => ({ ...p, retention_days: Number(e.target.value || 90) }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Subscription Plan
                  </label>
                  <input
                    type="text"
                    value={editOrgForm.plan_name}
                    onChange={(e) => setEditOrgForm((p) => ({ ...p, plan_name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Purchased Seats
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editOrgForm.purchased_licenses}
                    onChange={(e) => {
                      const nextSeats = Math.max(1, Math.round(Number(e.target.value) || 1));
                      const scaled = getEffectiveEntitlementsForRole(
                        'enterprise_user',
                        liveEntitlementMatrix,
                        nextSeats
                      );
                      setEditOrgForm((p) => ({
                        ...p,
                        purchased_licenses: nextSeats,
                        ...(!editOrgManuallyEdited.org_ai_credit_pool
                          ? { org_ai_credit_pool: scaled.monthly_ai_credits }
                          : {}),
                        ...(!editOrgManuallyEdited.gtmos_campaigns_quantity
                          ? { gtmos_campaigns_quantity: scaled.gtmos_campaigns_quantity }
                          : {}),
                        ...(!editOrgManuallyEdited.leads_quantity
                          ? { leads_quantity: scaled.leads_quantity }
                          : {}),
                        ...(!editOrgManuallyEdited.pipeline_opportunities_quantity
                          ? { pipeline_opportunities_quantity: scaled.pipeline_opportunities_quantity }
                          : {}),
                        ...(!editOrgManuallyEdited.ve_business_case_quantity
                          ? { ve_business_case_quantity: scaled.ve_business_case_quantity }
                          : {})
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Expires At
                  </label>
                  <input
                    type="date"
                    value={editOrgForm.expires_at}
                    onChange={(e) => setEditOrgForm((p) => ({ ...p, expires_at: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[10px] font-mono text-text-secondary">
                  Seat scaling multiplier: <strong className="text-accent">{editOrgForm.purchased_licenses}×</strong> Enterprise Baseline (Items 1–5)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const scaled = getEffectiveEntitlementsForRole(
                      'enterprise_user',
                      liveEntitlementMatrix,
                      editOrgForm.purchased_licenses
                    );
                    setEditOrgManuallyEdited({});
                    setEditOrgForm((p) => ({
                      ...p,
                      retention_days: scaled.data_retention_days,
                      org_rpm_limit: scaled.rpm_limit,
                      org_rpd_limit: scaled.rpd_limit,
                      org_ai_credit_pool: scaled.monthly_ai_credits,
                      gtmos_campaigns_quantity: scaled.gtmos_campaigns_quantity,
                      leads_quantity: scaled.leads_quantity,
                      pipeline_opportunities_quantity: scaled.pipeline_opportunities_quantity,
                      ve_business_case_quantity: scaled.ve_business_case_quantity
                    }));
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-accent/35 bg-accent/10 text-accent text-[10px] font-bold hover:bg-accent/20 cursor-pointer"
                >
                  <RefreshCw size={10} />
                  <span>Reset to Seat-Scaled Defaults</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    AI Pool
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editOrgForm.org_ai_credit_pool}
                    onChange={(e) => {
                      setEditOrgManuallyEdited((p) => ({ ...p, org_ai_credit_pool: true }));
                      setEditOrgForm((p) => ({
                        ...p,
                        org_ai_credit_pool: Number(e.target.value || 0)
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Org RPM
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editOrgForm.org_rpm_limit}
                    onChange={(e) =>
                      setEditOrgForm((p) => ({ ...p, org_rpm_limit: Number(e.target.value || 0) }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Org RPD
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editOrgForm.org_rpd_limit}
                    onChange={(e) =>
                      setEditOrgForm((p) => ({ ...p, org_rpd_limit: Number(e.target.value || 0) }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    GTMOS Campaigns
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editOrgForm.gtmos_campaigns_quantity}
                    onChange={(e) => {
                      setEditOrgManuallyEdited((p) => ({ ...p, gtmos_campaigns_quantity: true }));
                      setEditOrgForm((p) => ({
                        ...p,
                        gtmos_campaigns_quantity: Math.max(0, Math.round(Number(e.target.value || 0)))
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Leads Quantity
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editOrgForm.leads_quantity}
                    onChange={(e) => {
                      setEditOrgManuallyEdited((p) => ({ ...p, leads_quantity: true }));
                      setEditOrgForm((p) => ({
                        ...p,
                        leads_quantity: Math.max(0, Math.round(Number(e.target.value || 0)))
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Pipeline Opps
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editOrgForm.pipeline_opportunities_quantity}
                    onChange={(e) => {
                      setEditOrgManuallyEdited((p) => ({ ...p, pipeline_opportunities_quantity: true }));
                      setEditOrgForm((p) => ({
                        ...p,
                        pipeline_opportunities_quantity: Math.max(0, Math.round(Number(e.target.value || 0)))
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    VE-Business Case
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editOrgForm.ve_business_case_quantity}
                    onChange={(e) => {
                      setEditOrgManuallyEdited((p) => ({ ...p, ve_business_case_quantity: true }));
                      setEditOrgForm((p) => ({
                        ...p,
                        ve_business_case_quantity: Math.max(0, Math.round(Number(e.target.value || 0)))
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                  <span className="text-[9px] text-text-secondary mt-0.5 block">
                    — / {editOrgForm.ve_business_case_quantity.toLocaleString()} (Tracking Pending VE Storage)
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-border">
                <span className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-2">
                  Engine Entitlements (Workspace Gateways)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { key: 'gtmos' as EngineEntitlementKey, label: 'GTM Strategy Engine (gtmos)' },
                    { key: 'lead_qualification' as EngineEntitlementKey, label: 'Lead Qualification' },
                    { key: 'pipeline_assessment' as EngineEntitlementKey, label: 'Pipeline Assessment' },
                    { key: 'revenue_intelligence' as EngineEntitlementKey, label: 'Revenue Intelligence' },
                    { key: 'value_engineering' as EngineEntitlementKey, label: 'Value Engineering' }
                  ].map((eng) => (
                    <label
                      key={eng.key}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl border border-border bg-bg-primary/50 cursor-pointer hover:border-accent/40"
                    >
                      <input
                        type="checkbox"
                        checked={editOrgForm.engine_entitlements[eng.key]}
                        onChange={(e) =>
                          setEditOrgForm((p) => ({
                            ...p,
                            engine_entitlements: {
                              ...p.engine_entitlements,
                              [eng.key]: e.target.checked
                            }
                          }))
                        }
                        className="w-3.5 h-3.5 rounded border-border text-accent"
                      />
                      <span className="font-semibold text-text-primary">{eng.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setEditingOrg(null)}
                  className="px-4 py-2 rounded-xl border border-border font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-xl bg-accent text-black font-extrabold hover:opacity-90 disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  {actionLoading ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  <span>Save Entitlements</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================= */}
      {/* PROVISION ENTERPRISE ORG MODAL */}
      {/* ======================================= */}
      {isCreateOrgModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in"
          onClick={() => setIsCreateOrgModalOpen(false)}
        >
          <div
            className="w-full max-w-[666px] rounded-2xl border border-border bg-bg-surface shadow-2xl p-6 max-h-[90vh] overflow-y-auto custom-scrollbar-vertical space-y-4 animate-zoom-in relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-0 inset-x-0 h-1.5 bg-accent" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 size={20} className="text-accent" />
                <h3 className="text-base sm:text-lg font-black uppercase tracking-wider text-text-primary">
                  Provision Enterprise Organization
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOrgModalOpen(false)}
                className="text-text-secondary hover:text-white font-bold p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateEnterpriseOrg} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Organization Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Acme Corp Enterprise"
                    value={createOrgForm.name}
                    onChange={(e) => setCreateOrgForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Administrator Email
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="admin@acmecorp.com"
                    value={createOrgForm.admin_email}
                    onChange={(e) =>
                      setCreateOrgForm((p) => ({ ...p, admin_email: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Admin Full Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Jane Doe"
                    value={createOrgForm.admin_full_name}
                    onChange={(e) =>
                      setCreateOrgForm((p) => ({ ...p, admin_full_name: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Admin Provisioning Mode
                  </label>
                  <select
                    value={createOrgForm.admin_mode}
                    onChange={(e) =>
                      setCreateOrgForm((p) => ({
                        ...p,
                        admin_mode: e.target.value as 'invite' | 'create'
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                  >
                    <option value="invite">Send Email Invitation Link</option>
                    <option value="create">Set Initial Password</option>
                  </select>
                </div>
              </div>

              {createOrgForm.admin_mode === 'create' && (
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Initial Password
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="At least 6 characters"
                    value={createOrgForm.admin_password}
                    onChange={(e) =>
                      setCreateOrgForm((p) => ({ ...p, admin_password: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary"
                  />
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[10px] font-mono text-text-secondary">
                  Enterprise Matrix Entitlements (<strong className="text-accent">{createOrgForm.purchased_licenses}×</strong> Seats scaling on Items 1–5)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const scaled = getEffectiveEntitlementsForRole(
                      'enterprise_user',
                      liveEntitlementMatrix,
                      createOrgForm.purchased_licenses
                    );
                    setCreateOrgManuallyEdited({});
                    setCreateOrgForm((p) => ({
                      ...p,
                      retention_days: scaled.data_retention_days,
                      org_rpm_limit: scaled.rpm_limit,
                      org_rpd_limit: scaled.rpd_limit,
                      org_ai_credit_pool: scaled.monthly_ai_credits,
                      gtmos_campaigns_quantity: scaled.gtmos_campaigns_quantity,
                      leads_quantity: scaled.leads_quantity,
                      pipeline_opportunities_quantity: scaled.pipeline_opportunities_quantity,
                      ve_business_case_quantity: scaled.ve_business_case_quantity
                    }));
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-accent/35 bg-accent/10 text-accent text-[10px] font-bold hover:bg-accent/20 cursor-pointer"
                >
                  <RefreshCw size={10} />
                  <span>Reset to Seat-Scaled Defaults</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Purchased Seats
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={createOrgForm.purchased_licenses}
                    onChange={(e) => {
                      const nextSeats = Math.max(1, Math.round(Number(e.target.value) || 1));
                      const scaled = getEffectiveEntitlementsForRole(
                        'enterprise_user',
                        liveEntitlementMatrix,
                        nextSeats
                      );
                      setCreateOrgForm((p) => ({
                        ...p,
                        purchased_licenses: nextSeats,
                        ...(!createOrgManuallyEdited.org_ai_credit_pool
                          ? { org_ai_credit_pool: scaled.monthly_ai_credits }
                          : {}),
                        ...(!createOrgManuallyEdited.gtmos_campaigns_quantity
                          ? { gtmos_campaigns_quantity: scaled.gtmos_campaigns_quantity }
                          : {}),
                        ...(!createOrgManuallyEdited.leads_quantity
                          ? { leads_quantity: scaled.leads_quantity }
                          : {}),
                        ...(!createOrgManuallyEdited.pipeline_opportunities_quantity
                          ? { pipeline_opportunities_quantity: scaled.pipeline_opportunities_quantity }
                          : {}),
                        ...(!createOrgManuallyEdited.ve_business_case_quantity
                          ? { ve_business_case_quantity: scaled.ve_business_case_quantity }
                          : {})
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    AI Credit Pool
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createOrgForm.org_ai_credit_pool}
                    onChange={(e) => {
                      setCreateOrgManuallyEdited((p) => ({ ...p, org_ai_credit_pool: true }));
                      setCreateOrgForm((p) => ({
                        ...p,
                        org_ai_credit_pool: Number(e.target.value || 0)
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Org RPM
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createOrgForm.org_rpm_limit}
                    onChange={(e) =>
                      setCreateOrgForm((p) => ({
                        ...p,
                        org_rpm_limit: Number(e.target.value || 0)
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Org RPD
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createOrgForm.org_rpd_limit}
                    onChange={(e) =>
                      setCreateOrgForm((p) => ({
                        ...p,
                        org_rpd_limit: Number(e.target.value || 0)
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    GTMOS Campaigns
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createOrgForm.gtmos_campaigns_quantity}
                    onChange={(e) => {
                      setCreateOrgManuallyEdited((p) => ({ ...p, gtmos_campaigns_quantity: true }));
                      setCreateOrgForm((p) => ({
                        ...p,
                        gtmos_campaigns_quantity: Math.max(0, Math.round(Number(e.target.value || 0)))
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Leads Quantity
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createOrgForm.leads_quantity}
                    onChange={(e) => {
                      setCreateOrgManuallyEdited((p) => ({ ...p, leads_quantity: true }));
                      setCreateOrgForm((p) => ({
                        ...p,
                        leads_quantity: Math.max(0, Math.round(Number(e.target.value || 0)))
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Pipeline Opps
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createOrgForm.pipeline_opportunities_quantity}
                    onChange={(e) => {
                      setCreateOrgManuallyEdited((p) => ({ ...p, pipeline_opportunities_quantity: true }));
                      setCreateOrgForm((p) => ({
                        ...p,
                        pipeline_opportunities_quantity: Math.max(0, Math.round(Number(e.target.value || 0)))
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    VE-Business Case
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createOrgForm.ve_business_case_quantity}
                    onChange={(e) => {
                      setCreateOrgManuallyEdited((p) => ({ ...p, ve_business_case_quantity: true }));
                      setCreateOrgForm((p) => ({
                        ...p,
                        ve_business_case_quantity: Math.max(0, Math.round(Number(e.target.value || 0)))
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Data Retention Days After Expiration
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    value={createOrgForm.retention_days}
                    onChange={(e) =>
                      setCreateOrgForm((p) => ({
                        ...p,
                        retention_days: Math.min(3650, Math.max(1, Number(e.target.value || 21)))
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-text-secondary mb-1">
                    Expiration Date (Leave blank until billing)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={createOrgForm.expires_at}
                      onChange={(e) => setCreateOrgForm((p) => ({ ...p, expires_at: e.target.value }))}
                      className="w-full px-2.5 py-2 rounded-xl border border-border bg-bg-primary font-mono text-text-primary"
                    />
                    {createOrgForm.expires_at && (
                      <button
                        type="button"
                        onClick={() => setCreateOrgForm((p) => ({ ...p, expires_at: '' }))}
                        className="px-2 py-2 border border-border rounded-xl text-[10px] font-bold text-text-secondary hover:text-text-primary cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <FeatureEntitlementsSelector
                role="enterprise_user"
                entitlements={createOrgForm.feature_entitlements}
                roleDefaults={getEffectiveFeaturesForRole('enterprise_user', liveMatrixRows)}
                excludeCategories={['Platform Admin']}
                onChange={(updated) =>
                  setCreateOrgForm((p) => ({ ...p, feature_entitlements: updated }))
                }
              />

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsCreateOrgModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-xl bg-accent text-black font-extrabold hover:opacity-90 disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  {actionLoading ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                  <span>Provision Organization</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
