import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { RevOSState, RevOSProfile, RevOSOrg, GTMOSStrategy } from '../types';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../hooks/useAuth';
import {
  clearAllRevOSWorkspaceCaches,
  setActiveRevOSOrganizationId,
  setActiveRevOSUserId
} from '../utils/userIsolation';
import type { AvailableOrganizationContext } from '../services/authAdminService';
import type {
  OrganizationMembershipRecord,
  OrganizationSubscriptionRecord
} from '../types/uoam';

interface RevOSContextType extends RevOSState {
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  currentStrategy: GTMOSStrategy | null;
  availableOrganizations: AvailableOrganizationContext[];
  activeMembership: OrganizationMembershipRecord | null;
  orgRoleKeys: string[];
  orgPermissions: string[];
  subscription: OrganizationSubscriptionRecord | null;
  engineEntitlements: Record<string, boolean>;
  licenseAllocated: boolean;
  authorized: boolean;
  authorizationCode: string | null;
  authorizationMessage: string | null;
  hasOrgPermission: (permissionKey: string) => boolean;
  switchOrganization: (organizationId: string) => Promise<void>;
}

const RevOSContext = createContext<RevOSContextType | undefined>(undefined);

export function RevOSProvider({ children }: { children: React.ReactNode }) {
  const {
    user,
    profile: authProfile,
    loading: authLoading,
    organization,
    availableOrganizations,
    activeMembership,
    orgRoleKeys,
    orgPermissions,
    subscription,
    engineEntitlements,
    licenseAllocated,
    authorized,
    authorizationCode,
    authorizationMessage,
    hasOrgPermission,
    refreshAuthContext,
    switchOrganization
  } = useAuth();

  const [currentStrategy, setCurrentStrategy] = useState<GTMOSStrategy | null>(null);

  useEffect(() => {
    setActiveRevOSUserId(user?.id || null);
  }, [user?.id]);

  useEffect(() => {
    setActiveRevOSOrganizationId(organization?.id || null);
  }, [organization?.id]);

  const resolvedOrg: RevOSOrg | null = useMemo(() => {
    if (!organization) return null;
    const subscriptionTier: RevOSOrg['subscription_tier'] =
      organization.org_type === 'Enterprise'
        ? 'enterprise'
        : authProfile?.role === 'paid_user' || authProfile?.role === 'super_paid_user'
          ? 'pro'
          : 'free';

    return {
      id: organization.id,
      name: organization.name,
      subscription_tier: subscriptionTier,
      org_type: organization.org_type,
      status: organization.status,
      retention_days: organization.retention_days,
      created_at: authProfile?.created_at || new Date().toISOString()
    };
  }, [organization, authProfile?.role, authProfile?.created_at]);

  const resolvedProfile: RevOSProfile | null = useMemo(() => {
    if (!user || !authProfile) return null;
    return {
      id: authProfile.id,
      org_id: organization?.id || null,
      role: authProfile.role,
      is_active: authorized,
      api_usage_quota: subscription?.org_ai_credit_pool || 100,
      rpm_limit: subscription?.org_rpm_limit,
      rpd_limit: subscription?.org_rpd_limit,
      in_tpm_limit: subscription?.org_in_tpm_limit,
      out_tpm_limit: subscription?.org_out_tpm_limit,
      organization_type: organization?.org_type || 'Personal',
      created_at: authProfile.created_at
    };
  }, [user, authProfile, organization, subscription, authorized]);

  const state: RevOSState = useMemo(() => {
    if (authLoading) {
      return { profile: resolvedProfile, org: resolvedOrg, isLoading: true, error: null };
    }
    if (!user) {
      return { profile: null, org: null, isLoading: false, error: null };
    }
    if (!authProfile) {
      return {
        profile: null,
        org: null,
        isLoading: false,
        error: 'Authorization profile not found. Please contact support.'
      };
    }
    return {
      profile: resolvedProfile,
      org: resolvedOrg,
      isLoading: false,
      error: null
    };
  }, [authLoading, user, authProfile, resolvedProfile, resolvedOrg]);

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn('RevOS Context SignOut API failure, performing offline cleanup:', err);
    } finally {
      setActiveRevOSUserId(null);
      setActiveRevOSOrganizationId(null);
      clearAllRevOSWorkspaceCaches();
      setCurrentStrategy(null);
      try {
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && (key.startsWith('sb-') || key.includes('supabase.auth.token'))) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach((k) => localStorage.removeItem(k));
      } catch (e) {
        console.error('Failed to clear stale storage keys on workspace signout:', e);
      }
    }
  };

  return (
    <RevOSContext.Provider
      value={{
        ...state,
        refreshProfile: refreshAuthContext,
        signOut,
        currentStrategy,
        availableOrganizations,
        activeMembership,
        orgRoleKeys,
        orgPermissions,
        subscription,
        engineEntitlements,
        licenseAllocated,
        authorized,
        authorizationCode,
        authorizationMessage,
        hasOrgPermission,
        switchOrganization
      }}
    >
      {children}
    </RevOSContext.Provider>
  );
}

export function useRevOS() {
  const context = useContext(RevOSContext);
  if (context === undefined) {
    throw new Error('useRevOS must be used within a RevOSProvider');
  }
  return context;
}
