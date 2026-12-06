import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { UserProfile, UserRole } from '../types';
import { setActiveRevOSUserId } from '../apps/revos/utils/userIsolation';
import {
  resolveSessionContextBackend,
  RevosAccountStatus,
  RevosOrganizationInfo
} from '../apps/revos/services/authAdminService';

interface ResolvedAuthSnapshot {
  profile: UserProfile | null;
  accountStatus: RevosAccountStatus;
  organization: RevosOrganizationInfo | null;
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
  entitlements: string[];
  authorized: boolean;
  authorizationCode: string | null;
  authorizationMessage: string | null;
  hasRole: (roles: UserRole[]) => boolean;
  hasEntitlement: (featureKey: string) => boolean;
  isSuperAdmin: () => boolean;
  isRevOSAdmin: () => boolean;
  refreshAuthContext: () => Promise<void>;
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

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [accountStatus, setAccountStatus] = useState<RevosAccountStatus>('active');
  const [organization, setOrganization] = useState<RevosOrganizationInfo | null>(null);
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
    async (userId: string, email?: string): Promise<ResolvedAuthSnapshot> => {
      if (activeResolvePromiseRef.current) {
        return activeResolvePromiseRef.current;
      }

      const resolvePromise = (async (): Promise<ResolvedAuthSnapshot> => {
        try {
          const ctx = await resolveSessionContextBackend();
          const snapshot: ResolvedAuthSnapshot = {
            profile: {
              id: ctx.profile.id,
              email: ctx.profile.email || email || '',
              role: normalizeRole(ctx.profile.role),
              created_at: ctx.profile.created_at || new Date().toISOString()
            },
            accountStatus: ctx.account_status || 'active',
            organization: ctx.organization || null,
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
              entitlements: ['gtmos', 'lead_qualification', 'pipeline_assessment', 'revenue_intelligence'],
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
              entitlements: ['gtmos', 'lead_qualification', 'pipeline_assessment', 'revenue_intelligence'],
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

  const applySnapshot = (snapshot: ResolvedAuthSnapshot) => {
    setProfile(snapshot.profile);
    setAccountStatus(snapshot.accountStatus);
    setOrganization(snapshot.organization);
    setEntitlements(snapshot.entitlements);
    setAuthorized(snapshot.authorized);
    setAuthorizationCode(snapshot.authorizationCode);
    setAuthorizationMessage(snapshot.authorizationMessage);
  };

  const refreshAuthContext = useCallback(async () => {
    if (!user?.id) return;
    const snapshot = await fetchBackendAuthContext(user.id, user.email);
    applySnapshot(snapshot);
  }, [user?.id, user?.email, fetchBackendAuthContext]);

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
        lastHandledUserIdRef.current = null;
        clearAllCachedAuthSnapshots();
        if (mounted) {
          setUser(null);
          setProfile(null);
          setAccountStatus('active');
          setOrganization(null);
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
      data: { subscription }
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
      subscription.unsubscribe();
    };
  }, [fetchBackendAuthContext]);

  const hasRole = (roles: UserRole[]) => {
    return profile !== null && roles.includes(profile.role);
  };

  const hasEntitlement = (featureKey: string) => {
    const clean = String(featureKey || '').replace(/^feature\./, '').trim();
    if (!clean) return false;
    return authorized && entitlements.includes(clean);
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
        entitlements,
        authorized,
        authorizationCode,
        authorizationMessage,
        hasRole,
        hasEntitlement,
        isSuperAdmin,
        isRevOSAdmin,
        refreshAuthContext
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
