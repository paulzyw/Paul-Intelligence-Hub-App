import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calculator,
  Clock,
  Database,
  Layers,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users
} from 'lucide-react';
import { useRevOS } from '../context/RevOSContext';
import { getRevOSRoleDisplayLabel } from '../../../lib/roleLabels';
import {
  getScopedOrgStorageItem,
  getScopedStorageItem,
  resolveAuthenticatedRevOSUser,
  setScopedOrgStorageItem,
  setScopedStorageItem,
  subscribeRevOSOrgChange,
  subscribeRevOSUserChange
} from '../utils/userIsolation';
import {
  VISIBILITY_SCOPE_OPTIONS,
  clampVisibilityScope,
  loadRevOSVisibilityContext,
  type RevOSVisibilityContext,
  type RevOSVisibilityScope
} from '../utils/visibilityScope';

const ALLOWED_VALUE_ENGINEERING_ROLES = new Set<string>([
  'free_user',
  'paid_user',
  'super_paid_user',
  'enterprise_user',
  'strategic_partner',
  'revos_admin',
  'super_admin'
]);

const SCOPE_STORAGE_BASE_KEY = 'revos_value_engineering_scope';

export const ValueEngineeringModule: React.FC = () => {
  const {
    profile,
    org,
    orgRoleKeys,
    subscription,
    engineEntitlements,
    licenseAllocated,
    authorized
  } = useRevOS();

  const [verifyingScope, setVerifyingScope] = useState<boolean>(true);
  const [authorizedUserId, setAuthorizedUserId] = useState<string | null>(null);
  const [visibilityCtx, setVisibilityCtx] = useState<RevOSVisibilityContext | null>(null);
  const [visibilityScope, setVisibilityScopeState] = useState<RevOSVisibilityScope>('my');

  const orgRoleKeysSignature = orgRoleKeys.join(',');

  const resetLocalState = useCallback(() => {
    setVisibilityCtx(null);
    setVisibilityScopeState('my');
  }, []);

  // Verify authenticated per-user session scope and subscribe to user/org switch events
  useEffect(() => {
    let active = true;

    const verifyScope = async () => {
      setVerifyingScope(true);
      const authUser = await resolveAuthenticatedRevOSUser();
      if (!active) return;

      if (!authUser?.id || !profile?.id || authUser.id !== profile.id) {
        setAuthorizedUserId(null);
        resetLocalState();
      } else {
        setAuthorizedUserId(authUser.id);
      }
      setVerifyingScope(false);
    };

    verifyScope();

    const unsubUser = subscribeRevOSUserChange((nextUserId) => {
      if (!active) return;
      resetLocalState();
      if (!nextUserId || !profile?.id || nextUserId !== profile.id) {
        setAuthorizedUserId(null);
      } else {
        setAuthorizedUserId(nextUserId);
      }
    });

    const unsubOrg = subscribeRevOSOrgChange(() => {
      if (!active) return;
      resetLocalState();
    });

    return () => {
      active = false;
      unsubUser();
      unsubOrg();
    };
  }, [profile?.id, resetLocalState]);

  // Hydrate Enterprise hierarchy visibility context and scoped scope preference
  useEffect(() => {
    if (!authorizedUserId) {
      setVisibilityCtx(null);
      setVisibilityScopeState('my');
      return;
    }

    if (!org?.id || org.org_type !== 'Enterprise') {
      setVisibilityCtx(null);
      const savedPersonal = getScopedStorageItem(SCOPE_STORAGE_BASE_KEY, authorizedUserId);
      if (savedPersonal === 'my') {
        setVisibilityScopeState('my');
      } else {
        setVisibilityScopeState('my');
        setScopedStorageItem(SCOPE_STORAGE_BASE_KEY, 'my', authorizedUserId);
      }
      return;
    }

    let active = true;
    loadRevOSVisibilityContext({
      userId: authorizedUserId,
      organizationId: org.id,
      roleKeys: orgRoleKeys
    }).then((ctx) => {
      if (!active || !ctx) return;
      setVisibilityCtx(ctx);
      const savedOrgScope = getScopedOrgStorageItem(SCOPE_STORAGE_BASE_KEY, org.id, authorizedUserId);
      const resolvedScope = clampVisibilityScope(
        savedOrgScope || ctx.defaultScope,
        ctx.allowedScopes,
        ctx.defaultScope
      );
      setVisibilityScopeState(resolvedScope);
    });

    return () => {
      active = false;
    };
  }, [authorizedUserId, org?.id, org?.org_type, orgRoleKeysSignature]);

  const effectiveVisibilityScope = useMemo<RevOSVisibilityScope>(() => {
    if (!visibilityCtx || org?.org_type !== 'Enterprise') return 'my';
    return clampVisibilityScope(visibilityScope, visibilityCtx.allowedScopes, visibilityCtx.defaultScope);
  }, [visibilityCtx, visibilityScope, org?.org_type]);

  const handleVisibilityScopeChange = (nextScope: RevOSVisibilityScope) => {
    if (!authorizedUserId) return;
    const clamped =
      visibilityCtx && org?.org_type === 'Enterprise'
        ? clampVisibilityScope(nextScope, visibilityCtx.allowedScopes, visibilityCtx.defaultScope)
        : 'my';
    setVisibilityScopeState(clamped);
    if (org?.id && org.org_type === 'Enterprise') {
      setScopedOrgStorageItem(SCOPE_STORAGE_BASE_KEY, clamped, org.id, authorizedUserId);
    } else {
      setScopedStorageItem(SCOPE_STORAGE_BASE_KEY, clamped, authorizedUserId);
    }
  };

  if (verifyingScope) {
    return (
      <div className="p-6 sm:p-8 flex flex-col items-center justify-center min-h-[55vh] text-text-secondary space-y-3">
        <RefreshCw className="h-6 w-6 animate-spin text-accent" />
        <span className="text-xs font-mono uppercase tracking-wider">
          Verifying Isolated Workspace Scope...
        </span>
      </div>
    );
  }

  if (!authorizedUserId || !profile?.id || authorizedUserId !== profile.id) {
    return (
      <div className="p-6 sm:p-8 flex flex-col items-center justify-center min-h-[55vh] text-center">
        <div className="max-w-md w-full p-6 sm:p-8 rounded-2xl border border-rose-500/30 bg-bg-surface space-y-3">
          <Lock className="h-9 w-9 text-rose-500 mx-auto" />
          <h1 className="text-lg font-bold text-text-primary">Authentication Required</h1>
          <p className="text-xs text-text-secondary leading-relaxed">
            Value Engineering enforces strict per-user workspace isolation. Sign in with an authenticated RevOS account to access this module.
          </p>
          <Link
            to="/auth"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 transition-opacity"
          >
            Sign In
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  const normalizedRole = String(profile.role || '').toLowerCase();
  const isRoleAllowed = ALLOWED_VALUE_ENGINEERING_ROLES.has(normalizedRole);
  const isEngineEnabled = engineEntitlements.value_engineering !== false;
  const hasSeatAccess = org?.org_type !== 'Enterprise' || licenseAllocated !== false;

  if (!authorized || !isRoleAllowed || !isEngineEnabled || !hasSeatAccess) {
    return (
      <div className="p-6 sm:p-8 flex flex-col items-center justify-center min-h-[55vh] text-center">
        <div className="max-w-md w-full p-6 sm:p-8 rounded-2xl border border-amber-500/30 bg-bg-surface space-y-3">
          <Lock className="h-9 w-9 text-amber-500 mx-auto" />
          <h1 className="text-lg font-bold text-text-primary">Value Engineering Access Restricted</h1>
          <p className="text-xs text-text-secondary leading-relaxed">
            {!hasSeatAccess
              ? 'An active Enterprise seat license allocation is required to access Value Engineering.'
              : !isEngineEnabled
                ? 'Value Engineering is not currently enabled in your active organization subscription.'
                : 'Your account status or role entitlement does not currently permit access to Value Engineering.'}
          </p>
          <Link
            to="/product/revos/settings"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 transition-opacity"
          >
            Open Workspace Settings
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  const activeScopeOption =
    VISIBILITY_SCOPE_OPTIONS.find((opt) => opt.value === effectiveVisibilityScope) ||
    VISIBILITY_SCOPE_OPTIONS[0];
  const retentionDays = subscription?.retention_days ?? org?.retention_days ?? 7;
  const veQuantityLimit = subscription?.ve_business_case_quantity;

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border pb-5">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 text-xs font-mono text-text-secondary flex-wrap">
            <Calculator className="h-4 w-4 text-accent shrink-0" />
            <span className="font-bold uppercase tracking-wider text-accent">
              ROI &amp; Business Case Layer
            </span>
            <span>·</span>
            <span>{org ? org.name : 'Personal Workspace'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
            Value Engineering
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary max-w-2xl">
            Quantify customer ROI, TCO reduction, payback timelines, and executive value cases grounded in GTMOS, Lead Qualification, and Pipeline Assessment records.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          {org?.org_type === 'Enterprise' && visibilityCtx && visibilityCtx.allowedScopes.length > 1 && (
            <div className="flex items-center gap-2 bg-bg-surface border border-border rounded-xl px-3 py-1.5 shadow-sm">
              <span className="text-[10px] font-mono font-bold text-text-secondary uppercase whitespace-nowrap">
                Team View:
              </span>
              <select
                value={effectiveVisibilityScope}
                onChange={(e) => handleVisibilityScopeChange(e.target.value as RevOSVisibilityScope)}
                className="bg-transparent text-text-primary font-sans text-xs font-bold focus:outline-none cursor-pointer pr-1"
                aria-label="Value Engineering Hierarchy Scope"
              >
                {VISIBILITY_SCOPE_OPTIONS.filter((opt) =>
                  visibilityCtx.allowedScopes.includes(opt.value)
                ).map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-bg-surface text-text-primary font-medium">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </header>

      <section className="rounded-2xl border border-border bg-bg-surface p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-5 border-b border-border/70">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
              <Clock className="h-3.5 w-3.5" />
              <span>Engine Workspace Holder — Coming Soon</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-text-primary">
              Value Engineering Engine Scheduled for Upcoming Release
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
              This workspace placeholder reserves the Value Engineering engine route and already enforces all RevOS account governance, RBAC role entitlements, Enterprise hierarchy visibility rules, and strict per-user multi-tenant data isolation.
            </p>
          </div>

          <Link
            to="/product/revos"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent/40 hover:text-accent transition-colors whitespace-nowrap shrink-0 self-start"
          >
            Back to Dashboard
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl border border-border/80 bg-bg-primary/50 space-y-1.5">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-text-secondary">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span>Account Entitlement</span>
            </div>
            <div className="text-sm font-bold text-text-primary">
              {getRevOSRoleDisplayLabel(profile.role)}
            </div>
            <p className="text-[11px] text-text-secondary">
              Verified active license &amp; RBAC access for Value Engineering
            </p>
          </div>

          <div className="p-4 rounded-xl border border-border/80 bg-bg-primary/50 space-y-1.5">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-text-secondary">
              <Users className="h-3.5 w-3.5 text-accent shrink-0" />
              <span>Hierarchy Visibility</span>
            </div>
            <div className="text-sm font-bold text-text-primary">
              {org?.org_type === 'Enterprise' ? activeScopeOption.label : 'Personal Isolated'}
            </div>
            <p className="text-[11px] text-text-secondary">
              {org?.org_type === 'Enterprise'
                ? activeScopeOption.description
                : 'Strict owner-only per-user tenant isolation'}
            </p>
          </div>

          <div className="p-4 rounded-xl border border-border/80 bg-bg-primary/50 space-y-1.5">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-text-secondary">
              <Layers className="h-3.5 w-3.5 text-accent shrink-0" />
              <span>VE Business Case Quota</span>
            </div>
            <div className="text-sm font-bold text-text-primary tabular-nums">
              {typeof veQuantityLimit === 'number' ? `${veQuantityLimit} Cases Entitled` : 'Configured by Plan'}
            </div>
            <p className="text-[11px] text-text-secondary">
              Managed via Workspace Subscription &amp; Governance Console
            </p>
          </div>

          <div className="p-4 rounded-xl border border-border/80 bg-bg-primary/50 space-y-1.5">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-text-secondary">
              <Database className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span>Data Governance</span>
            </div>
            <div className="text-sm font-bold text-text-primary tabular-nums">
              {retentionDays}d Retention · Isolated
            </div>
            <p className="text-[11px] text-text-secondary">
              Cache &amp; workspace state scrub automatically on user/org switch
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
