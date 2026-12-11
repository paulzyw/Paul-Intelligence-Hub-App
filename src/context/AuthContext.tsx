import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { UserProfile, UserRole } from '../types';
import {
  getScopedStorageItem,
  removeScopedStorageItem,
  setActiveRevOSOrganizationId,
  setActiveRevOSUserId,
  setScopedStorageItem
} from '../apps/revos/utils/userIsolation';
import {
  AvailableOrganizationContext,
  CANONICAL_FEATURE_CATALOG,
  resolveSessionContextBackend,
  RevosAccountStatus,
  RevosOrganizationInfo
} from '../apps/revos/services/authAdminService';
import type {
  OrganizationMembershipRecord,
  OrganizationSubscriptionRecord
} from '../apps/revos/types/uoam';

interface ResolvedAuthSnapshot {
  profile: UserProfile | null;
  accountStatus: RevosAccountStatus;
  organization: RevosOrganizationInfo | null;
  activeMembership: OrganizationMembershipRecord | null;
  availableOrganizations: AvailableOrganizationContext[];
  orgRoleKeys: string[];
  orgPermissions: string[];
  subscription: OrganizationSubscriptionRecord | null;
  engineEntitlements: Record<string, boolean>;
  licenseAllocated: boolean;
  entitlements: string[];
  authorized: boolean;
  authorizationCode: string | null;
  authorizationMessage: string | null;
}

interface AuthContextType {
  user: any;
  profile: UserProfile | null;
  loading: boolean;
  accountStatus: RevosAccountStatus;
  organization: RevosOrganizationInfo | null;
  activeMembership: OrganizationMembershipRecord | null;
  availableOrganizations: AvailableOrganizationContext[];
  orgRoleKeys: string[];
  orgPermissions: string[];
  subscription: OrganizationSubscriptionRecord | null;
  engineEntitlements: Record<string, boolean>;
  licenseAllocated: boolean;
  entitlements: string[];
  authorized: boolean;
  authorizationCode: string | null;
  authorizationMessage: string | null;
  hasRole: (roles: UserRole[]) => boolean;
  hasEntitlement: (featureKey: string) => boolean;
  hasOrgPermission: (permissionKey: string) => boolean;
  isSuperAdmin: () => boolean;
  isRevOSAdmin: () => boolean;
  refreshAuthContext: () => Promise<void>;
  switchOrganization: (organizationId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const VALID_ROLES = new Set<UserRole>([
  'free_user',
  'paid_user',
  'super_paid_user',
  'enterprise_user',
  'strategic_partner',
  'revos_admin',
  'super_admin'
]);

const normalizeRole = (raw: unknown): UserRole => {
  const candidate = String(raw || '').trim().toLowerCase() as UserRole;
  return VALID_ROLES.has(candidate) ? candidate : 'free_user';
};

const ACTIVE_ORG_PREF_KEY = 'active_org_id';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [accountStatus, setAccountStatus] = useState<RevosAccountStatus>('active');
  const [organization, setOrganization] = useState<RevosOrganizationInfo | null>(null);
  const [activeMembership, setActiveMembership] = useState<OrganizationMembershipRecord | null>(null);
  const [availableOrganizations, setAvailableOrganizations] = useState<AvailableOrganizationContext[]>([]);
  const [orgRoleKeys, setOrgRoleKeys] = useState<string[]>([]);
  const [orgPermissions, setOrgPermissions] = useState<string[]>([]);
  const [subscription, setSubscription] = useState<OrganizationSubscriptionRecord | null>(null);
  const [engineEntitlements, setEngineEntitlements] = useState<Record<string, boolean>>({});
  const [licenseAllocated, setLicenseAllocated] = useState<boolean>(true);
  const [entitlements, setEntitlements] = useState<string[]>([]);
  const [authorized, setAuthorized] = useState<boolean>(true);
  const [authorizationCode, setAuthorizationCode] = useState<string | null>(null);
  const [authorizationMessage, setAuthorizationMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const activeResolvePromiseRef = useRef<Promise<ResolvedAuthSnapshot> | null>(null);
  const lastHandledUserIdRef = useRef<string | null>(null);

  const getCachedSnapshot = (userId: string): ResolvedAuthSnapshot | null => {
    try {
      const raw = sessionStorage.getItem(`revos_auth_ctx_${userId}`);
      return raw ? (JSON.parse(raw) as ResolvedAuthSnapshot) : null;
    } catch {
      return null;
    }
  };

  const setCachedSnapshot = (userId: string, snapshot: ResolvedAuthSnapshot | null) => {
    try {
      if (snapshot) {
        sessionStorage.setItem(`revos_auth_ctx_${userId}`, JSON.stringify(snapshot));
      } else {
        sessionStorage.removeItem(`revos_auth_ctx_${userId}`);
      }
    } catch {}
  };

  const clearAllCachedAuthSnapshots = () => {
    try {
      const keysToDelete: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && (k.startsWith('revos_auth_ctx_') || k.startsWith('revos_profile_'))) {
          keysToDelete.push(k);
        }
      }
      keysToDelete.forEach((k) => sessionStorage.removeItem(k));
    } catch {}
  };

  /**
   * Resolves the authenticated session's authoritative role, account status,
   * organization membership, and feature entitlements exclusively from the backend.
   * Never performs client-side role elevation or browser profile table inserts.
   */
  const fetchBackendAuthContext = useCallback(
    async (
      userId: string,
      email?: string,
      explicitOrgId?: string | null,
      forceNew = false
    ): Promise<ResolvedAuthSnapshot> => {
      if (activeResolvePromiseRef.current && !forceNew) {
        return activeResolvePromiseRef.current;
      }

      const resolvePromise = (async (): Promise<ResolvedAuthSnapshot> => {
        const preferredOrgId =
          explicitOrgId !== undefined
            ? explicitOrgId
            : getScopedStorageItem(ACTIVE_ORG_PREF_KEY, userId);

        try {
          let ctx;
          try {
            ctx = await resolveSessionContextBackend(preferredOrgId || undefined);
          } catch (orgErr: any) {
            // If stored org preference is stale or revoked, fall back to default membership
            if (preferredOrgId) {
              removeScopedStorageItem(ACTIVE_ORG_PREF_KEY, userId);
              ctx = await resolveSessionContextBackend();
            } else {
              throw orgErr;
            }
          }

          if (ctx.organization?.id) {
            setScopedStorageItem(ACTIVE_ORG_PREF_KEY, ctx.organization.id, userId);
          }

          const snapshot: ResolvedAuthSnapshot = {
            profile: {
              id: ctx.profile.id,
              email: ctx.profile.email || email || '',
              role: normalizeRole(ctx.profile.role),
              created_at: ctx.profile.created_at || new Date().toISOString()
            },
            accountStatus: ctx.account_status || 'active',
            organization: ctx.organization || null,
            activeMembership: ctx.active_membership || null,
            availableOrganizations: Array.isArray(ctx.available_organizations)
              ? ctx.available_organizations
              : [],
            orgRoleKeys: Array.isArray(ctx.org_role_keys) ? ctx.org_role_keys : [],
            orgPermissions: Array.isArray(ctx.org_permissions) ? ctx.org_permissions : [],
            subscription: ctx.subscription || null,
            engineEntitlements: ctx.engine_entitlements || {},
            licenseAllocated: ctx.license_allocated !== false,
            entitlements: Array.isArray(ctx.entitlements) ? ctx.entitlements : [],
            authorized: ctx.authorized !== false,
            authorizationCode: ctx.authorization_code || null,
            authorizationMessage: ctx.authorization_message || null
          };
          setCachedSnapshot(userId, snapshot);
          return snapshot;
        } catch (edgeErr) {
          console.warn('revos-auth-admin unavailable, using read-only RLS profile fallback:', edgeErr);
          // Read-only fallback against RLS-protected tables; never inserts or elevates privilege
          try {
            const [{ data: dbProfile }, { data: dbRevos }] = await Promise.all([
              supabase.from('profiles').select('id, email, role, created_at').eq('id', userId).maybeSingle(),
              supabase
                .from('revos_profiles')
                .select('id, role, is_active, account_status, org_id, organization_type, created_at')
                .eq('id', userId)
                .maybeSingle()
            ]);

            const resolvedRole = normalizeRole(dbRevos?.role || dbProfile?.role || 'free_user');
            const derivedStatus: RevosAccountStatus =
              (dbRevos?.account_status as RevosAccountStatus) ||
              (dbRevos?.is_active === false ? 'suspended' : 'active');

            const fallbackSnapshot: ResolvedAuthSnapshot = {
              profile: {
                id: userId,
                email: dbProfile?.email || email || '',
                role: resolvedRole,
                created_at: dbProfile?.created_at || dbRevos?.created_at || new Date().toISOString()
              },
              accountStatus: derivedStatus,
              organization: dbRevos?.org_id
                ? {
                    id: dbRevos.org_id,
                    name: dbRevos.organization_type === 'Enterprise' ? 'Enterprise Workspace' : 'Personal Workspace',
                    org_type: dbRevos.organization_type === 'Enterprise' ? 'Enterprise' : 'Personal',
                    status: 'active'
                  }
                : null,
              activeMembership: null,
              availableOrganizations: [],
              orgRoleKeys: [],
              orgPermissions: [],
              subscription: null,
              engineEntitlements: {
                gtmos: true,
                lead_qualification: true,
                pipeline_assessment: true,
                revenue_intelligence: true,
                value_engineering: true
              },
              licenseAllocated: true,
              entitlements: [
                'gtmos',
                'lead_qualification',
                'pipeline_assessment',
                'revenue_intelligence',
                'value_engineering'
              ],
              authorized: derivedStatus === 'active',
              authorizationCode: null,
              authorizationMessage: null
            };
            setCachedSnapshot(userId, fallbackSnapshot);
            return fallbackSnapshot;
          } catch {
            return {
              profile: {
                id: userId,
                email: email || '',
                role: 'free_user',
                created_at: new Date().toISOString()
              },
              accountStatus: 'active',
              organization: null,
              activeMembership: null,
              availableOrganizations: [],
              orgRoleKeys: [],
              orgPermissions: [],
              subscription: null,
              engineEntitlements: {
                gtmos: true,
                lead_qualification: true,
                pipeline_assessment: true,
                revenue_intelligence: true,
                value_engineering: true
              },
              licenseAllocated: true,
              entitlements: [
                'gtmos',
                'lead_qualification',
                'pipeline_assessment',
                'revenue_intelligence',
                'value_engineering'
              ],
              authorized: true,
              authorizationCode: null,
              authorizationMessage: null
            };
          }
        } finally {
          activeResolvePromiseRef.current = null;
        }
      })();

      activeResolvePromiseRef.current = resolvePromise;
      return resolvePromise;
    },
    []
  );

  const applySnapshot = useCallback((snapshot: ResolvedAuthSnapshot) => {
    setProfile(snapshot.profile);
    setAccountStatus(snapshot.accountStatus);
    setOrganization(snapshot.organization);
    setActiveMembership(snapshot.activeMembership);
    setAvailableOrganizations(snapshot.availableOrganizations);
    setOrgRoleKeys(snapshot.orgRoleKeys);
    setOrgPermissions(snapshot.orgPermissions);
    setSubscription(snapshot.subscription);
    setEngineEntitlements(snapshot.engineEntitlements);
    setLicenseAllocated(snapshot.licenseAllocated);
    setEntitlements(snapshot.entitlements);
    setAuthorized(snapshot.authorized);
    setAuthorizationCode(snapshot.authorizationCode);
    setAuthorizationMessage(snapshot.authorizationMessage);
    setActiveRevOSOrganizationId(snapshot.organization?.id || null);
  }, []);

  const refreshAuthContext = useCallback(async () => {
    if (!user?.id) return;
    const preferredOrgId = getScopedStorageItem(ACTIVE_ORG_PREF_KEY, user.id) || organization?.id || null;
    const snapshot = await fetchBackendAuthContext(user.id, user.email, preferredOrgId, true);
    applySnapshot(snapshot);
  }, [user?.id, user?.email, organization?.id, fetchBackendAuthContext, applySnapshot]);

  const switchOrganization = useCallback(
    async (organizationId: string) => {
      const targetId = String(organizationId || '').trim();
      if (!user?.id || !targetId) return;
      if (organization?.id === targetId) return;

      setScopedStorageItem(ACTIVE_ORG_PREF_KEY, targetId, user.id);
      setActiveRevOSOrganizationId(targetId);
      setCachedSnapshot(user.id, null);

      const snapshot = await fetchBackendAuthContext(user.id, user.email, targetId, true);
      applySnapshot(snapshot);
    },
    [user?.id, user?.email, organization?.id, fetchBackendAuthContext, applySnapshot]
  );

  useEffect(() => {
    let mounted = true;

    async function handleAuth(session: any) {
      if (!mounted) return;

      if (session?.user) {
        const userId = session.user.id;
        setActiveRevOSUserId(userId);
        setUser(session.user);

        const cached = getCachedSnapshot(userId);
        if (cached) {
          applySnapshot(cached);
          if (mounted) setLoading(false);
        }

        if (lastHandledUserIdRef.current === userId && cached) {
          return;
        }
        lastHandledUserIdRef.current = userId;

        try {
          if (!cached) {
            setLoading(true);
          }
          const snapshot = await fetchBackendAuthContext(userId, session.user.email);
          if (mounted) {
            applySnapshot(snapshot);
          }
        } catch (error) {
          console.error('Auth state backend context resolution error:', error);
          if (mounted && !cached) setProfile(null);
        } finally {
          if (mounted) setLoading(false);
        }
      } else {
        setActiveRevOSUserId(null);
        setActiveRevOSOrganizationId(null);
        lastHandledUserIdRef.current = null;
        clearAllCachedAuthSnapshots();
        if (mounted) {
          setUser(null);
          setProfile(null);
          setAccountStatus('active');
          setOrganization(null);
          setActiveMembership(null);
          setAvailableOrganizations([]);
          setOrgRoleKeys([]);
          setOrgPermissions([]);
          setSubscription(null);
          setEngineEntitlements({});
          setLicenseAllocated(true);
          setEntitlements([]);
          setAuthorized(true);
          setAuthorizationCode(null);
          setAuthorizationMessage(null);
          setLoading(false);
        }
      }
    }

    if (!isSupabaseConfigured) {
      console.warn('Supabase is not configured, skipping auth initialization.');
      if (mounted) setLoading(false);
      return;
    }

    supabase.auth
      .getSession()
      .then(({ data: { session }, error }) => {
        if (error) {
          console.warn('Supabase session initialization error, clearing stale session keys:', error.message);
          try {
            const keysToRemove: string[] = [];
            for (let i = 0; i < localStorage.length; i++) {
              const key = localStorage.key(i);
              if (key && (key.startsWith('sb-') || key.includes('supabase.auth.token'))) {
                keysToRemove.push(key);
              }
            }
            keysToRemove.forEach((k) => localStorage.removeItem(k));
          } catch (err) {
            console.error('Failed to clear stale storage keys:', err);
          }
          handleAuth(null);
        } else {
          handleAuth(session);
        }
      })
      .catch((err) => {
        console.error('Unexpected getSession error:', err);
        handleAuth(null);
      });

    const {
      data: { subscription: authSubscription }
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (
        event === 'INITIAL_SESSION' &&
        lastHandledUserIdRef.current &&
        lastHandledUserIdRef.current === session?.user?.id
      ) {
        return;
      }
      handleAuth(session);
    });

    return () => {
      mounted = false;
      authSubscription.unsubscribe();
    };
  }, [fetchBackendAuthContext, applySnapshot]);

  const hasRole = (roles: UserRole[]) => {
    return profile !== null && roles.includes(profile.role);
  };

  const hasEntitlement = (featureKey: string) => {
    const clean = String(featureKey || '').replace(/^feature\./, '').trim();
    if (!clean || !authorized) return false;
    if (profile?.role === 'super_admin') return true;
    const cleanLower = clean.toLowerCase();
    const cat = CANONICAL_FEATURE_CATALOG.find(
      (f) => f.id.toLowerCase() === cleanLower || f.feature_key.toLowerCase() === cleanLower
    );
    const normEnts = new Set(entitlements.map((e) => String(e).replace(/^feature\./, '').trim().toLowerCase()));
    if (normEnts.has(cleanLower)) return true;
    if (cat) {
      return normEnts.has(cat.id.toLowerCase()) || normEnts.has(cat.feature_key.toLowerCase());
    }
    return false;
  };

  const hasOrgPermission = (permissionKey: string) => {
    const clean = String(permissionKey || '').trim();
    if (!clean) return false;
    return orgPermissions.includes(clean);
  };

  const isSuperAdmin = () => profile?.role === 'super_admin';
  const isRevOSAdmin = () => profile?.role === 'revos_admin' || profile?.role === 'super_admin';

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        accountStatus,
        organization,
        activeMembership,
        availableOrganizations,
        orgRoleKeys,
        orgPermissions,
        subscription,
        engineEntitlements,
        licenseAllocated,
        entitlements,
        authorized,
        authorizationCode,
        authorizationMessage,
        hasRole,
        hasEntitlement,
        hasOrgPermission,
        isSuperAdmin,
        isRevOSAdmin,
        refreshAuthContext,
        switchOrganization
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
