import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Lock,
  RefreshCw,
  X
} from 'lucide-react';
import { useRevOS } from '../context/RevOSContext';
import { useRevOSWorkspaceFullWidth } from '../hooks/useRevOSWorkspaceFullWidth';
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
  clampVisibilityScope,
  loadRevOSVisibilityContext,
  type RevOSVisibilityContext,
  type RevOSVisibilityScope,
  VISIBILITY_SCOPE_OPTIONS
} from '../utils/visibilityScope';
import { valueEngineeringService } from './services/valueEngineeringService';
import type {
  VEAppViewMode,
  VEProjectDetailPayload,
  VEProjectRecord,
  VEQuotaStatus,
  VEWorkshopType,
  VEWorkspaceSection
} from './types';
import { VEWorkspaceHeader } from './components/VEWorkspaceHeader';
import { VEProjectDashboard } from './components/VEProjectDashboard';
import { VEWorkflowRail } from './components/VEWorkflowRail';

function lazyVEComponent<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 2
) {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
        }
      }
    }
    throw lastError;
  });
}

const RecordAccessModal = lazyVEComponent(() =>
  import('../components/RecordAccessModal').then((m) => ({ default: m.RecordAccessModal }))
);
const VECreateProjectModal = lazyVEComponent(() =>
  import('./components/VECreateProjectModal').then((m) => ({ default: m.VECreateProjectModal }))
);
const VEExportArchiveModal = lazyVEComponent(() =>
  import('./components/VEArchiveModal').then((m) => ({ default: m.VEExportArchiveModal }))
);
const VEImportArchiveModal = lazyVEComponent(() =>
  import('./components/VEArchiveModal').then((m) => ({ default: m.VEImportArchiveModal }))
);
const VEManualModal = lazyVEComponent(() =>
  import('./components/VEManualModal').then((m) => ({ default: m.VEManualModal }))
);
const VEProjectOverviewView = lazyVEComponent(() =>
  import('./components/VEProjectOverviewView').then((m) => ({ default: m.VEProjectOverviewView }))
);
const VEInitialContextView = lazyVEComponent(() =>
  import('./components/VEInitialContextView').then((m) => ({ default: m.VEInitialContextView }))
);
const VESolutionDefinitionView = lazyVEComponent(() =>
  import('./components/VESolutionDefinitionView').then((m) => ({ default: m.VESolutionDefinitionView }))
);
const VEEvidenceRepositoryView = lazyVEComponent(() =>
  import('./components/VEEvidenceRepositoryView').then((m) => ({ default: m.VEEvidenceRepositoryView }))
);
const VEDiscoveryWorkshopsView = lazyVEComponent(() =>
  import('./components/VEDiscoveryWorkshopsView').then((m) => ({ default: m.VEDiscoveryWorkshopsView }))
);
const VEBusinessProblemsRootCausesView = lazyVEComponent(() =>
  import('./components/VEBusinessProblemsRootCausesView').then((m) => ({
    default: m.VEBusinessProblemsRootCausesView
  }))
);
const VEBusinessImpactDimensionsView = lazyVEComponent(() =>
  import('./components/VEBusinessImpactDimensionsView').then((m) => ({
    default: m.VEBusinessImpactDimensionsView
  }))
);
const VEValueDriverTreeView = lazyVEComponent(() =>
  import('./components/VEValueDriverTreeView').then((m) => ({ default: m.VEValueDriverTreeView }))
);
const VEValueHypothesesView = lazyVEComponent(() =>
  import('./components/VEValueHypothesesView').then((m) => ({ default: m.VEValueHypothesesView }))
);
const VEBaselinesKPIsView = lazyVEComponent(() =>
  import('./components/VEBaselinesKPIsView').then((m) => ({ default: m.VEBaselinesKPIsView }))
);
const VEEconomicBenefitsView = lazyVEComponent(() =>
  import('./components/VEEconomicBenefitsView').then((m) => ({ default: m.VEEconomicBenefitsView }))
);
const VEInvestmentTCOView = lazyVEComponent(() =>
  import('./components/VEInvestmentTCOView').then((m) => ({ default: m.VEInvestmentTCOView }))
);
const VEFinancialOutcomesView = lazyVEComponent(() =>
  import('./components/VEFinancialOutcomesView').then((m) => ({ default: m.VEFinancialOutcomesView }))
);
const VEBusinessCaseSynthesisView = lazyVEComponent(() =>
  import('./components/VEBusinessCaseSynthesisView').then((m) => ({
    default: m.VEBusinessCaseSynthesisView
  }))
);
const VEValueRealizationView = lazyVEComponent(() =>
  import('./components/VEValueRealizationView').then((m) => ({ default: m.VEValueRealizationView }))
);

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
    activeMembership,
    orgRoleKeys,
    engineEntitlements,
    licenseAllocated,
    authorized,
    hasOrgPermission
  } = useRevOS();
  const { isFullWidth } = useRevOSWorkspaceFullWidth();

  const [verifyingScope, setVerifyingScope] = useState<boolean>(true);
  const [authorizedUserId, setAuthorizedUserId] = useState<string | null>(null);
  const [visibilityCtx, setVisibilityCtx] = useState<RevOSVisibilityContext | null>(null);
  const [visibilityScope, setVisibilityScopeState] = useState<RevOSVisibilityScope>('my');

  // Workspace UI & Portfolio State
  const [viewMode, setViewMode] = useState<VEAppViewMode>('dashboard');
  const [returnViewMode, setReturnViewMode] = useState<'dashboard' | 'projects'>('dashboard');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [includeTrashed, setIncludeTrashed] = useState(false);
  const [projects, setProjects] = useState<VEProjectRecord[]>([]);
  const [trashCount, setTrashCount] = useState(0);
  const [quotaStatus, setQuotaStatus] = useState<VEQuotaStatus | null>(null);
  const [loadingPortfolio, setLoadingPortfolio] = useState(false);

  // Active Project Workspace State
  const [activeProjectDetail, setActiveProjectDetail] = useState<VEProjectDetailPayload | null>(null);
  const [activeSection, setActiveSection] = useState<VEWorkspaceSection>('overview');
  const [preferredWorkshopType, setPreferredWorkshopType] = useState<VEWorkshopType>('WS-01');
  const [openingProjectId, setOpeningProjectId] = useState<string | null>(null);
  const [archivingProject, setArchivingProject] = useState(false);
  const [trashingProjectId, setTrashingProjectId] = useState<string | null>(null);
  const [restoringProjectId, setRestoringProjectId] = useState<string | null>(null);
  const [deletingProjectId, setDeletingProjectId] = useState<string | null>(null);

  // Modals & Feedback Banners
  const [createWizardOpen, setCreateWizardOpen] = useState(false);
  const [createWizardMode, setCreateWizardMode] = useState<'blank' | 'opportunity'>('blank');
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportInitialProjectId, setExportInitialProjectId] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const orgRoleKeysSignature = orgRoleKeys.join(',');

  const resetLocalState = useCallback(() => {
    setVisibilityCtx(null);
    setVisibilityScopeState('my');
    setProjects([]);
    setTrashCount(0);
    setIncludeArchived(false);
    setIncludeTrashed(false);
    setQuotaStatus(null);
    setActiveProjectDetail(null);
    setViewMode('dashboard');
    setReturnViewMode('dashboard');
    setActiveSection('overview');
    setCreateWizardOpen(false);
    setExportModalOpen(false);
    setExportInitialProjectId(null);
    setImportModalOpen(false);
    setManualModalOpen(false);
    setShareModalOpen(false);
    setErrorMessage(null);
    setStatusNotice(null);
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

  const normalizedRole = String(profile?.role || '').toLowerCase();
  const isRoleAllowed = ALLOWED_VALUE_ENGINEERING_ROLES.has(normalizedRole);
  const isEngineEnabled = engineEntitlements.value_engineering !== false;
  const hasSeatAccess = org?.org_type !== 'Enterprise' || licenseAllocated !== false;
  const isWorkspacePermitted = Boolean(
    authorizedUserId &&
      profile?.id &&
      authorizedUserId === profile.id &&
      authorized &&
      isRoleAllowed &&
      isEngineEnabled &&
      hasSeatAccess
  );

  const loadPortfolio = useCallback(
    async (archivedOverride?: boolean, trashedOverride?: boolean) => {
      if (!isWorkspacePermitted || !authorizedUserId) return;
      const shouldIncludeArchived = archivedOverride ?? includeArchived;
      const shouldIncludeTrashed = trashedOverride ?? includeTrashed;
      setLoadingPortfolio(true);
      setErrorMessage(null);
      try {
        const [portfolioRes, quota] = await Promise.all([
          valueEngineeringService.listPortfolioProjects({
            includeArchived: shouldIncludeArchived,
            includeTrashed: shouldIncludeTrashed,
            expectedUserId: authorizedUserId,
            organizationId: org?.id ?? null
          }),
          valueEngineeringService.getQuotaStatus({
            expectedUserId: authorizedUserId,
            organizationId: org?.id ?? null
          })
        ]);
        setProjects(portfolioRes.projects);
        setTrashCount(portfolioRes.trash_count);
        setQuotaStatus(quota);
      } catch (err: any) {
        setErrorMessage(err?.message || 'Unable to load Value Engineering projects.');
      } finally {
        setLoadingPortfolio(false);
      }
    },
    [isWorkspacePermitted, authorizedUserId, includeArchived, includeTrashed, org?.id]
  );

  useEffect(() => {
    if (isWorkspacePermitted) {
      loadPortfolio();
    }
  }, [isWorkspacePermitted, loadPortfolio]);

  const openProject = async (projectId: string, initialSection: VEWorkspaceSection = 'overview') => {
    if (!authorizedUserId) return;
    setOpeningProjectId(projectId);
    setErrorMessage(null);
    try {
      const detail = await valueEngineeringService.getProject(projectId, {
        expectedUserId: authorizedUserId,
        organizationId: org?.id ?? null
      });
      if (viewMode === 'dashboard' || viewMode === 'projects') {
        setReturnViewMode(viewMode);
      }
      setActiveProjectDetail(detail);
      setActiveSection(initialSection);
      setViewMode('workspace');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to open Value Engineering project.');
    } finally {
      setOpeningProjectId(null);
    }
  };

  const refreshActiveProject = async () => {
    if (!activeProjectDetail || !authorizedUserId) return;
    const [detail, portfolioRes, quota] = await Promise.all([
      valueEngineeringService.getProject(activeProjectDetail.project.id, {
        expectedUserId: authorizedUserId,
        organizationId: org?.id ?? null
      }),
      valueEngineeringService.listPortfolioProjects({
        includeArchived,
        includeTrashed,
        expectedUserId: authorizedUserId,
        organizationId: org?.id ?? null
      }),
      valueEngineeringService.getQuotaStatus({
        expectedUserId: authorizedUserId,
        organizationId: org?.id ?? null
      })
    ]);
    setActiveProjectDetail(detail);
    setProjects(portfolioRes.projects);
    setTrashCount(portfolioRes.trash_count);
    setQuotaStatus(quota);
  };

  const handleToggleArchiveProject = async (targetProject: VEProjectRecord) => {
    if (!authorizedUserId) return;
    const isArchived = Boolean(targetProject.archived_at) || targetProject.workflow_status === 'archived';
    setArchivingProject(true);
    setErrorMessage(null);
    try {
      if (isArchived) {
        await valueEngineeringService.unarchiveProject(targetProject.id, {
          expectedUserId: authorizedUserId,
          organizationId: org?.id ?? null
        });
        setStatusNotice(`Restored "${targetProject.project_name}" to active VE projects.`);
      } else {
        await valueEngineeringService.archiveProject(targetProject.id, {
          expectedUserId: authorizedUserId,
          organizationId: org?.id ?? null
        });
        setStatusNotice(`Archived "${targetProject.project_name}".`);
      }
      if (activeProjectDetail?.project.id === targetProject.id) {
        await refreshActiveProject();
      } else {
        await loadPortfolio();
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to update project archive state.');
    } finally {
      setArchivingProject(false);
    }
  };

  const handleTrashProject = async (targetProject: VEProjectRecord) => {
    if (!authorizedUserId) return;
    setTrashingProjectId(targetProject.id);
    setErrorMessage(null);
    try {
      await valueEngineeringService.trashProject(targetProject.id, {
        expectedUserId: authorizedUserId,
        organizationId: org?.id ?? null
      });
      setStatusNotice(`Moved "${targetProject.project_name}" to Trash.`);
      if (activeProjectDetail?.project.id === targetProject.id) {
        setActiveProjectDetail(null);
        setViewMode('projects');
      }
      await loadPortfolio(includeArchived, includeTrashed);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to move Value Engineering project to Trash.');
    } finally {
      setTrashingProjectId(null);
    }
  };

  const handleRestoreProject = async (targetProject: VEProjectRecord) => {
    if (!authorizedUserId) return;
    setRestoringProjectId(targetProject.id);
    setErrorMessage(null);
    try {
      await valueEngineeringService.restoreProject(targetProject.id, {
        expectedUserId: authorizedUserId,
        organizationId: org?.id ?? null
      });
      const isArchived = Boolean(targetProject.archived_at) || targetProject.workflow_status === 'archived';
      setStatusNotice(
        isArchived
          ? `Restored "${targetProject.project_name}" to Archived VE projects.`
          : `Restored "${targetProject.project_name}" to Active VE projects.`
      );
      await loadPortfolio(includeArchived, includeTrashed);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to restore Value Engineering project from Trash.');
    } finally {
      setRestoringProjectId(null);
    }
  };

  const handleDeleteProject = async (targetProject: VEProjectRecord) => {
    if (!authorizedUserId) return;
    setDeletingProjectId(targetProject.id);
    setErrorMessage(null);
    try {
      await valueEngineeringService.deleteProject(targetProject.id, {
        expectedUserId: authorizedUserId,
        organizationId: org?.id ?? null
      });
      setStatusNotice(`Permanently deleted "${targetProject.project_name}".`);
      if (activeProjectDetail?.project.id === targetProject.id) {
        setActiveProjectDetail(null);
        setViewMode('projects');
      }
      await loadPortfolio(includeArchived, includeTrashed);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to permanently delete Value Engineering project.');
      throw err;
    } finally {
      setDeletingProjectId(null);
    }
  };

  const handleCreatedProject = async (detail: VEProjectDetailPayload) => {
    setCreateWizardOpen(false);
    if (viewMode === 'dashboard' || viewMode === 'projects') {
      setReturnViewMode(viewMode);
    }
    setActiveProjectDetail(detail);
    setActiveSection('overview');
    setViewMode('workspace');
    setStatusNotice(`Created Value Engineering project "${detail.project.project_name}" with Context Snapshot v1.`);
    await loadPortfolio();
  };

  const existingProjectTitles = useMemo(
    () => projects.filter((p) => !p.deleted_at).map((p) => p.project_name),
    [projects]
  );

  const exportableProjectsList = useMemo(() => {
    const nonTrashed = projects.filter((p) => !p.deleted_at);
    if (
      activeProjectDetail?.project &&
      !activeProjectDetail.project.deleted_at &&
      !nonTrashed.some((p) => p.id === activeProjectDetail.project.id)
    ) {
      return [activeProjectDetail.project, ...nonTrashed];
    }
    return nonTrashed;
  }, [projects, activeProjectDetail?.project]);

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

  const canShareProject = Boolean(
    org?.id &&
      org.org_type === 'Enterprise' &&
      (hasOrgPermission('revenue_record.share') || hasOrgPermission('revenue_record.reassign'))
  );

  return (
    <div
      className={`p-4 sm:p-6 md:p-8 space-y-6 transition-all duration-300 ${
        isFullWidth ? 'w-full max-w-none' : 'max-w-7xl mx-auto'
      }`}
    >
      <VEWorkspaceHeader
        organizationName={org ? org.name : 'Personal Workspace'}
        isEnterpriseOrg={org?.org_type === 'Enterprise'}
        viewMode={activeProjectDetail ? 'workspace' : viewMode}
        onChangeViewMode={(next) => {
          if (next === 'dashboard' || next === 'projects') {
            setReturnViewMode(next);
          }
          setActiveProjectDetail(null);
          setViewMode(next);
        }}
        activeProject={activeProjectDetail?.project ?? null}
        onExitProject={() => {
          setActiveProjectDetail(null);
          setViewMode(returnViewMode);
          loadPortfolio();
        }}
        quotaStatus={quotaStatus}
        allowedScopes={visibilityCtx?.allowedScopes || ['my']}
        visibilityScope={effectiveVisibilityScope}
        onChangeVisibilityScope={handleVisibilityScopeChange}
        canShareProject={canShareProject}
        onOpenShareModal={() => setShareModalOpen(true)}
        onToggleArchiveProject={() => {
          if (activeProjectDetail) {
            handleToggleArchiveProject(activeProjectDetail.project);
          }
        }}
        archivingProject={archivingProject}
        onOpenCreateWizard={() => {
          setCreateWizardMode('blank');
          setCreateWizardOpen(true);
        }}
        onOpenExportModal={() => {
          setExportInitialProjectId(activeProjectDetail?.project.id ?? null);
          setExportModalOpen(true);
        }}
        onOpenImportModal={() => setImportModalOpen(true)}
        onOpenManualModal={() => setManualModalOpen(true)}
        exportDisabled={!activeProjectDetail && exportableProjectsList.length === 0}
        onRefresh={() => {
          if (activeProjectDetail) {
            refreshActiveProject().catch((err: any) =>
              setErrorMessage(err?.message || 'Failed to refresh VE project.')
            );
          } else {
            loadPortfolio();
          }
        }}
        refreshing={loadingPortfolio}
      />

      {errorMessage && (
        <div className="flex items-start justify-between gap-3 p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="p-0.5 hover:opacity-75 cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {statusNotice && (
        <div className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{statusNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="p-0.5 hover:opacity-75 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {!activeProjectDetail ? (
        <VEProjectDashboard
          key={`${authorizedUserId}:${org?.id || 'personal'}`}
          viewMode={viewMode}
          projects={projects}
          loading={loadingPortfolio}
          quotaStatus={quotaStatus}
          trashCount={trashCount}
          includeArchived={includeArchived}
          includeTrashed={includeTrashed}
          onChangePortfolioFilter={(nextArchived, nextTrashed) => {
            setIncludeArchived(nextArchived);
            setIncludeTrashed(nextTrashed);
            loadPortfolio(nextArchived, nextTrashed);
          }}
          onOpenProject={(id) => openProject(id, 'overview')}
          onOpenCreateWizard={(mode) => {
            setCreateWizardMode(mode);
            setCreateWizardOpen(true);
          }}
          onOpenImportModal={() => setImportModalOpen(true)}
          onExportProject={(project) => {
            setExportInitialProjectId(project.id);
            setExportModalOpen(true);
          }}
          onArchiveToggle={handleToggleArchiveProject}
          onTrashProject={handleTrashProject}
          onRestoreProject={handleRestoreProject}
          onDeleteProject={handleDeleteProject}
          trashingProjectId={trashingProjectId}
          restoringProjectId={restoringProjectId}
          deletingProjectId={deletingProjectId}
          openingProjectId={openingProjectId}
        />
      ) : (
        <div className="flex flex-col gap-5 w-full">
          <VEWorkflowRail
            workflowSteps={activeProjectDetail.workflow_steps}
            activeSection={activeSection}
            onSelectSection={setActiveSection}
            classificationStatus={activeProjectDetail.project.classification_status}
            evidenceCount={activeProjectDetail.counts.evidence}
            completedWorkshopsCount={
              activeProjectDetail.workshops.filter((w) => w.status === 'completed').length
            }
          />

          <div className="w-full min-w-0">
            <Suspense
              fallback={
                <div className="rounded-2xl border border-border bg-bg-surface p-10 flex items-center justify-center gap-2.5 text-xs text-text-secondary">
                  <RefreshCw className="h-4 w-4 animate-spin text-accent" />
                  <span>Loading workspace section...</span>
                </div>
              }
            >
            {activeSection === 'overview' && (
              <VEProjectOverviewView
                detail={activeProjectDetail}
                onNavigateSection={setActiveSection}
                onOpenWorkshop={(wsType) => {
                  setPreferredWorkshopType(wsType);
                  setActiveSection(
                    wsType === 'WS-01' ? 'step_3' : wsType === 'WS-02' ? 'step_4' : 'workshops'
                  );
                }}
              />
            )}

            {activeSection === 'step_1' && (
              <VEInitialContextView
                detail={activeProjectDetail}
                organizationId={org?.id ?? null}
                onRefreshProject={async () => {
                  setErrorMessage(null);
                  await refreshActiveProject();
                }}
                onNotice={(msg) => {
                  setErrorMessage(null);
                  setStatusNotice(msg);
                }}
                onError={(msg) => {
                  setStatusNotice(null);
                  setErrorMessage(msg);
                }}
              />
            )}

            {activeSection === 'step_2' && (
              <VESolutionDefinitionView
                detail={activeProjectDetail}
                organizationId={org?.id ?? null}
                onRefreshProject={async () => {
                  setErrorMessage(null);
                  await refreshActiveProject();
                }}
                onNavigateSection={setActiveSection}
                onNotice={(msg) => {
                  setErrorMessage(null);
                  setStatusNotice(msg);
                }}
                onError={(msg) => {
                  setStatusNotice(null);
                  setErrorMessage(msg);
                }}
              />
            )}

            {activeSection === 'evidence' && (
              <VEEvidenceRepositoryView
                projectId={activeProjectDetail.project.id}
                organizationId={org?.id ?? null}
                workshops={activeProjectDetail.workshops}
                onRefreshProject={async () => {
                  setErrorMessage(null);
                  await refreshActiveProject();
                }}
                onNotice={(msg) => {
                  setErrorMessage(null);
                  setStatusNotice(msg);
                }}
                onError={(msg) => {
                  setStatusNotice(null);
                  setErrorMessage(msg);
                }}
              />
            )}

            {(activeSection === 'workshops' ||
              activeSection === 'step_3' ||
              activeSection === 'step_4') && (
              <VEDiscoveryWorkshopsView
                projectId={activeProjectDetail.project.id}
                organizationId={org?.id ?? null}
                workshops={activeProjectDetail.workshops}
                initialWorkshopType={
                  activeSection === 'step_3'
                    ? 'WS-01'
                    : activeSection === 'step_4'
                      ? 'WS-02'
                      : preferredWorkshopType
                }
                onRefreshProject={async () => {
                  setErrorMessage(null);
                  await refreshActiveProject();
                }}
                onNavigateSection={setActiveSection}
                onNotice={(msg) => {
                  setErrorMessage(null);
                  setStatusNotice(msg);
                }}
                onError={(msg) => {
                  setStatusNotice(null);
                  setErrorMessage(msg);
                }}
              />
            )}

            {activeSection === 'step_5' && (
              <VEBusinessProblemsRootCausesView
                detail={activeProjectDetail}
                organizationId={org?.id ?? null}
                onRefreshProject={async () => {
                  setErrorMessage(null);
                  await refreshActiveProject();
                }}
                onNavigateSection={setActiveSection}
                onNotice={(msg) => {
                  setErrorMessage(null);
                  setStatusNotice(msg);
                }}
                onError={(msg) => {
                  setStatusNotice(null);
                  setErrorMessage(msg);
                }}
              />
            )}

            {activeSection === 'step_6' && (
              <VEBusinessImpactDimensionsView
                detail={activeProjectDetail}
                organizationId={org?.id ?? null}
                onRefreshProject={async () => {
                  setErrorMessage(null);
                  await refreshActiveProject();
                }}
                onNavigateSection={setActiveSection}
                onNotice={(msg) => {
                  setErrorMessage(null);
                  setStatusNotice(msg);
                }}
                onError={(msg) => {
                  setStatusNotice(null);
                  setErrorMessage(msg);
                }}
              />
            )}

            {activeSection === 'step_7' && (
              <VEValueDriverTreeView
                detail={activeProjectDetail}
                organizationId={org?.id ?? null}
                onRefreshProject={async () => {
                  setErrorMessage(null);
                  await refreshActiveProject();
                }}
                onNavigateSection={setActiveSection}
                onNotice={(msg) => {
                  setErrorMessage(null);
                  setStatusNotice(msg);
                }}
                onError={(msg) => {
                  setStatusNotice(null);
                  setErrorMessage(msg);
                }}
              />
            )}

            {activeSection === 'step_8' && (
              <VEValueHypothesesView
                detail={activeProjectDetail}
                organizationId={org?.id ?? null}
                onRefreshProject={async () => {
                  setErrorMessage(null);
                  await refreshActiveProject();
                }}
                onNavigateSection={setActiveSection}
                onNotice={(msg) => {
                  setErrorMessage(null);
                  setStatusNotice(msg);
                }}
                onError={(msg) => {
                  setStatusNotice(null);
                  setErrorMessage(msg);
                }}
              />
            )}

            {activeSection === 'step_9' && (
              <VEBaselinesKPIsView
                detail={activeProjectDetail}
                organizationId={org?.id ?? null}
                onRefreshProject={async () => {
                  setErrorMessage(null);
                  await refreshActiveProject();
                }}
                onNavigateSection={setActiveSection}
                onNotice={(msg) => {
                  setErrorMessage(null);
                  setStatusNotice(msg);
                }}
                onError={(msg) => {
                  setStatusNotice(null);
                  setErrorMessage(msg);
                }}
              />
            )}

            {activeSection === 'step_10' && (
              <VEEconomicBenefitsView
                detail={activeProjectDetail}
                organizationId={org?.id ?? null}
                onRefreshProject={async () => {
                  setErrorMessage(null);
                  await refreshActiveProject();
                }}
                onNavigateSection={setActiveSection}
                onNotice={(msg) => {
                  setErrorMessage(null);
                  setStatusNotice(msg);
                }}
                onError={(msg) => {
                  setStatusNotice(null);
                  setErrorMessage(msg);
                }}
              />
            )}

            {activeSection === 'step_11' && (
              <VEInvestmentTCOView
                detail={activeProjectDetail}
                organizationId={org?.id ?? null}
                onRefreshProject={async () => {
                  setErrorMessage(null);
                  await refreshActiveProject();
                }}
                onNavigateSection={setActiveSection}
                onNotice={(msg) => {
                  setErrorMessage(null);
                  setStatusNotice(msg);
                }}
                onError={(msg) => {
                  setStatusNotice(null);
                  setErrorMessage(msg);
                }}
              />
            )}

            {activeSection === 'step_12' && (
              <VEFinancialOutcomesView
                detail={activeProjectDetail}
                organizationId={org?.id ?? null}
                onRefreshProject={async () => {
                  setErrorMessage(null);
                  await refreshActiveProject();
                }}
                onNavigateSection={setActiveSection}
                onNotice={(msg) => {
                  setErrorMessage(null);
                  setStatusNotice(msg);
                }}
                onError={(msg) => {
                  setStatusNotice(null);
                  setErrorMessage(msg);
                }}
              />
            )}

            {activeSection === 'step_13' && (
              <VEBusinessCaseSynthesisView
                detail={activeProjectDetail}
                organizationId={org?.id ?? null}
                quotaStatus={quotaStatus}
                onRefreshProject={async () => {
                  setErrorMessage(null);
                  await refreshActiveProject();
                }}
                onNavigateSection={setActiveSection}
                onNotice={(msg) => {
                  setErrorMessage(null);
                  setStatusNotice(msg);
                }}
                onError={(msg) => {
                  setStatusNotice(null);
                  setErrorMessage(msg);
                }}
              />
            )}

            {activeSection === 'step_14' && (
              <VEValueRealizationView
                detail={activeProjectDetail}
                organizationId={org?.id ?? null}
                onRefreshProject={async () => {
                  setErrorMessage(null);
                  await refreshActiveProject();
                }}
                onNavigateSection={setActiveSection}
                onNotice={(msg) => {
                  setErrorMessage(null);
                  setStatusNotice(msg);
                }}
                onError={(msg) => {
                  setStatusNotice(null);
                  setErrorMessage(msg);
                }}
              />
            )}
            </Suspense>
          </div>
        </div>
      )}

      {createWizardOpen && (
        <Suspense fallback={null}>
          <VECreateProjectModal
            isOpen={createWizardOpen}
            initialMode={createWizardMode}
            organizationId={org?.id ?? null}
            onClose={() => setCreateWizardOpen(false)}
            onCreated={handleCreatedProject}
          />
        </Suspense>
      )}

      {exportModalOpen && (
        <Suspense fallback={null}>
          <VEExportArchiveModal
            isOpen={exportModalOpen}
            projects={exportableProjectsList}
            initialSelectedProjectId={exportInitialProjectId}
            expectedUserId={authorizedUserId}
            organizationId={org?.id ?? null}
            onClose={() => {
              setExportModalOpen(false);
              setExportInitialProjectId(null);
            }}
          />
        </Suspense>
      )}

      {importModalOpen && (
        <Suspense fallback={null}>
          <VEImportArchiveModal
            isOpen={importModalOpen}
            existingTitles={existingProjectTitles}
            activeOrgId={org?.id ?? null}
            expectedUserId={authorizedUserId}
            membershipId={activeMembership?.id ?? null}
            organizationalUnitId={activeMembership?.organizational_unit_id ?? null}
            quotaStatus={quotaStatus}
            onClose={() => setImportModalOpen(false)}
            onImportSuccess={async (res) => {
              setErrorMessage(null);
              const count = res.importedCount || res.projects.length;
              setStatusNotice(
                count === 1 && res.projects[0]
                  ? `Imported Value Engineering project "${res.projects[0].project_name}" into your isolated workspace.`
                  : `Imported ${count} Value Engineering projects into your isolated workspace.`
              );
              await loadPortfolio();
              if (res.projects.length === 1 && !activeProjectDetail) {
                await openProject(res.projects[0].id, 'overview');
              }
            }}
          />
        </Suspense>
      )}

      {org?.id && activeProjectDetail && shareModalOpen && (
        <Suspense fallback={null}>
          <RecordAccessModal
            isOpen={shareModalOpen}
            onClose={() => setShareModalOpen(false)}
            organizationId={org.id}
            resourceType="ve_project"
            resourceId={activeProjectDetail.project.id}
            recordTitle={activeProjectDetail.project.project_name}
            onReassigned={() => {
              refreshActiveProject().catch(() => {});
            }}
          />
        </Suspense>
      )}
      {manualModalOpen && (
        <Suspense fallback={null}>
          <VEManualModal
            isOpen={manualModalOpen}
            onClose={() => setManualModalOpen(false)}
            hasActiveProject={Boolean(activeProjectDetail)}
            initialSectionId={
              activeProjectDetail
                ? activeSection.startsWith('step_')
                  ? activeSection
                  : activeSection === 'workshops' || activeSection === 'evidence'
                    ? 'cross_cutting'
                    : 'overview'
                : 'overview'
            }
            onJumpToSection={(section) => {
              setActiveSection(section);
              setViewMode('workspace');
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
