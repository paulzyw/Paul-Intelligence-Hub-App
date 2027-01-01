import { useState, useEffect, lazy, Suspense, Component, type ErrorInfo, type ReactNode, type ComponentType } from 'react';
import { Routes, Route, Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LayoutDashboard, 
  Target, 
  UserCheck, 
  PieChart, 
  Settings, 
  ChevronRight,
  ChevronLeft,
  ShieldAlert,
  Loader2,
  Lock,
  Command,
  Shield,
  ShieldCheck,
  BrainCircuit,
  Calculator
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { RevOSProvider, useRevOS } from './context/RevOSContext';
import { GeminiQuotaNoticeToast } from './components/GeminiQuotaNoticeToast';
import { OrgSwitcherBar } from './components/OrgSwitcherBar';
import { FloatingUsageMonitor } from './dashboard/components/FloatingUsageMonitor';
import { FeatureGate, useFeatureAccess } from './components/FeatureGate';
import { trackFeatureEvent } from './services/fuimTelemetryService';
import { useRevOSWorkspaceFullWidth } from './hooks/useRevOSWorkspaceFullWidth';

function lazyWithRetry<T extends ComponentType<any>>(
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
          await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
        }
      }
    }
    throw lastError;
  });
}

class ModuleErrorBoundary extends Component<
  { children: ReactNode; resetKey: string },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode; resetKey: string }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Failed to load module.' };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('RevOS module load error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 sm:p-12 text-center bg-bg-surface border border-border rounded-2xl max-w-md mx-auto my-12">
          <ShieldAlert className="h-10 w-10 text-amber-500 mx-auto mb-3" />
          <h3 className="text-base font-bold text-text-primary mb-2">Module Temporarily Unavailable</h3>
          <p className="text-xs text-text-secondary mb-5">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-accent text-black font-bold text-xs rounded-xl hover:opacity-90 transition-all cursor-pointer"
          >
            Reload Workspace
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Modular lazy loading of business engines
const MQLModule = lazyWithRetry(() => import('./leads/MQLModule').then(m => ({ default: m.MQLModule })));
const GTMOSModule = lazyWithRetry(() => import('./gtmos/GTMOSModule').then(m => ({ default: m.GTMOSModule })));
const PipelineModule = lazyWithRetry(() => import('./pipeline/PipelineModule').then(m => ({ default: m.PipelineModule })));
const RevOSConsole = lazyWithRetry(() => import('../../pages/RevOSConsole').then(m => ({ default: m.RevOSConsole })));
const RevOSDashboardPage = lazyWithRetry(() => import('./dashboard/RevOSDashboardPage').then(m => ({ default: m.RevOSDashboardPage })));
const RevenueIntelligenceModule = lazyWithRetry(() => import('./intelligence/RevenueIntelligenceModule').then(m => ({ default: m.RevenueIntelligenceModule })));
const ValueEngineeringModule = lazyWithRetry(() => import('./value-engineering/ValueEngineeringModule').then(m => ({ default: m.ValueEngineeringModule })));
const OrganizationWorkspaceSettings = lazyWithRetry(() => import('./settings/OrganizationWorkspaceSettings').then(m => ({ default: m.OrganizationWorkspaceSettings })));

const EngineEntitlementGate = ({
  engineKey,
  engineLabel,
  enabled,
  children
}: {
  engineKey: string;
  engineLabel: string;
  enabled: boolean;
  children: ReactNode;
}) => {
  if (enabled) return <>{children}</>;
  return (
    <div className="p-8 sm:p-12 flex flex-col items-center justify-center min-h-[50vh] text-center">
      <div className="max-w-md w-full p-6 sm:p-8 rounded-2xl border border-amber-500/30 bg-bg-surface space-y-3">
        <Lock className="h-9 w-9 text-amber-500 mx-auto" />
        <h2 className="text-lg font-bold text-text-primary">{engineLabel} Disabled</h2>
        <p className="text-xs text-text-secondary leading-relaxed">
          Your active organization subscription does not currently enable <code className="font-mono">{engineKey}</code>. Contact your Organization Admin or Platform Super Admin to enable this module.
        </p>
        <Link
          to="/product/revos/settings"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 transition-opacity"
        >
          Open Workspace Settings
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
};

const navigation = [
  { name: 'Dashboard', path: '', icon: LayoutDashboard },
  { name: 'GTMOS', path: 'gtmos', icon: Target },
  { name: 'Lead Qualification', path: 'leads', icon: UserCheck },
  { name: 'Pipeline Assessment', path: 'pipeline', icon: PieChart },
  { name: 'Revenue Intelligence', path: 'revenue-intelligence', icon: BrainCircuit },
  { name: 'Value Engineering', path: 'value-engineering', icon: Calculator },
  { name: 'Settings', path: 'settings', icon: Settings },
];

function RevOSContent() {
  const location = useLocation();
  const {
    isLoading,
    profile,
    error,
    signOut,
    authorized,
    authorizationMessage,
    engineEntitlements
  } = useRevOS();
  const currentPath = location.pathname.split('/').pop();
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const revIntelAccess = useFeatureAccess('REV-000');
  const adminPanelAccess = useFeatureAccess('PA-001');
  const consoleAccess = useFeatureAccess('PA-002');
  const showGovernanceLink =
    profile?.role === 'super_admin' ||
    profile?.role === 'revos_admin' ||
    adminPanelAccess.isAllowed ||
    consoleAccess.isAllowed;

  useEffect(() => {
    if (isLoading || error || !profile?.id) return;
    const p = location.pathname.toLowerCase();
    let mountedFeatureId: string | null = null;
    if (p.includes('/product/revos/gtmos')) {
      mountedFeatureId = engineEntitlements.gtmos !== false ? 'GTMOS-000' : null;
    } else if (p.includes('/product/revos/leads')) {
      mountedFeatureId = engineEntitlements.lead_qualification !== false ? 'LEAD-000' : null;
    } else if (p.includes('/product/revos/pipeline')) {
      mountedFeatureId = engineEntitlements.pipeline_assessment !== false ? 'PIPE-000' : null;
    } else if (p.includes('/product/revos/revenue-intelligence')) {
      mountedFeatureId =
        engineEntitlements.revenue_intelligence !== false && revIntelAccess.isAllowed ? 'REV-000' : null;
    } else if (p.includes('/product/revos/value-engineering')) {
      mountedFeatureId = engineEntitlements.value_engineering !== false ? 'T-VE-000' : null;
    } else if (p.includes('/product/revos/console')) {
      mountedFeatureId =
        consoleAccess.isAllowed || profile?.role === 'super_admin' ? 'PA-002' : null;
    }

    if (mountedFeatureId) {
      trackFeatureEvent({
        featureId: mountedFeatureId,
        eventType: 'ACCESS',
        actionName: 'engine_route_mount',
        metadata: { route: location.pathname }
      });
    }
  }, [
    location.pathname,
    isLoading,
    error,
    profile?.id,
    profile?.role,
    engineEntitlements.gtmos,
    engineEntitlements.lead_qualification,
    engineEntitlements.pipeline_assessment,
    engineEntitlements.revenue_intelligence,
    engineEntitlements.value_engineering,
    revIntelAccess.isAllowed,
    consoleAccess.isAllowed
  ]);

  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-[70vh]">
        <Loader2 className="h-8 w-8 text-accent animate-spin mb-4" />
        <p className="text-text-secondary font-medium uppercase tracking-[0.2em] text-xs">Calibrating Reasoners...</p>
      </div>
    );
  }

  // Display error if one exists
  if (error) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-[70vh] p-8 text-center animate-in fade-in duration-500">
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 mb-8 max-w-md mx-auto">
          <ShieldAlert className="h-8 w-8 text-red-500 mx-auto mb-4" />
          <h3 className="text-lg font-bold text-red-200 mb-2">Intelligence Sync Error</h3>
          <p className="text-sm text-red-200/80 mb-4">{error}</p>
          <button 
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-200 text-xs font-bold rounded-lg transition-all"
          >
            Retry Connection
          </button>
        </div>
        <button 
          onClick={() => signOut()}
          className="text-text-secondary hover:text-accent transition-colors text-xs font-bold uppercase tracking-widest"
        >
          Clear Session
        </button>
      </div>
    );
  }

  // Basic access check for the sandbox
  if (!profile && !isLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] p-4 sm:p-6 md:p-8 text-center animate-in fade-in zoom-in-95 duration-700">
        <div className="relative mb-6 sm:mb-10">
          <div className="absolute -inset-4 bg-accent/20 rounded-full blur-2xl animate-pulse" />
          <div className="relative p-6 sm:p-8 rounded-[2rem] bg-bg-surface border border-border/50 shadow-2xl">
            <Command className="h-10 w-10 sm:h-12 sm:w-12 text-accent" />
          </div>
        </div>
        
        <h2 className="text-2xl sm:text-3xl font-bold mb-4 tracking-tight px-2">Intelligence Access Restricted</h2>
        <p className="text-text-secondary text-xs sm:text-sm max-w-md mb-6 sm:mb-10 mx-auto leading-relaxed px-4">
          RevOS requires an authenticated commercial identity to access the intelligence graph. 
          Please sign in with your enterprise account to continue.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center items-center w-full max-w-xs sm:max-w-none px-4">
          <Link 
            to="/auth" 
            state={{ from: location }}
            className="w-full sm:w-auto px-6 py-3 sm:px-10 sm:py-4 bg-accent text-black font-bold rounded-2xl hover:scale-105 active:scale-95 transition-all shadow-xl shadow-accent/20 flex items-center justify-center gap-2 group text-sm"
          >
            Sign In to revOS
            <ChevronRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
          </Link>
          <button 
            onClick={() => signOut()}
            className="w-full sm:w-auto px-6 py-3 sm:px-8 sm:py-4 text-text-secondary hover:text-accent font-bold uppercase tracking-[0.2em] text-[10px] transition-colors"
          >
            Clear Stale Session
          </button>
        </div>
        
        <div className="mt-12 sm:mt-16 pt-6 sm:pt-8 border-t border-border/50 w-full max-w-xs mx-auto">
          <p className="text-[9px] sm:text-[10px] uppercase tracking-[0.3em] font-extrabold text-text-secondary/50 mb-3 sm:mb-4">Security Protocol</p>
          <div className="flex justify-center gap-4 opacity-30">
            <div className="h-1 w-8 bg-border rounded-full" />
            <div className="h-1 w-8 bg-border rounded-full" />
            <div className="h-1 w-8 bg-border rounded-full" />
          </div>
        </div>
      </div>
    );
  }

  const isConsole = location.pathname.includes('/product/revos/console');

  return (
    <div className="flex flex-col md:flex-row min-h-[60vh] md:min-h-[80vh] w-full">
      {/* RevOS Desktop Sidebar */}
      {!isConsole && (
        <aside className={cn(
          "border-r border-border bg-bg-hero-primary/90 hidden md:block shrink-0 transition-all duration-300 ease-in-out select-none",
          isSidebarExpanded ? "w-64" : "w-18"
        )}>
          <div className={cn("transition-all duration-300", isSidebarExpanded ? "p-6" : "p-3")}>
            {/* Header / Logo */}
            {isSidebarExpanded ? (
              <div className="flex items-center justify-between px-2 py-4 border-b border-border mb-6">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-accent flex items-center justify-center text-black font-extrabold shadow-md shadow-accent/10 shrink-0">
                    R
                  </div>
                  <span className="font-bold tracking-tight text-sm text-text-hero-primary animate-in fade-in duration-300">
                    RevOS <span className="text-[9px] bg-accent/20 text-accent px-1.5 py-0.5 rounded ml-1">V1.0</span>
                  </span>
                </div>
                <button 
                  onClick={() => setIsSidebarExpanded(false)}
                  className="p-1 rounded-lg hover:bg-bg-hero-primary text-text-hero-secondary hover:text-text-hero-primary transition-all cursor-pointer mr-1"
                  title="Collapse Sidebar"
                >
                  <ChevronLeft size={16} />
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center py-4 border-b border-border mb-6 gap-3">
                <div className="h-8 w-8 rounded-lg bg-accent flex items-center justify-center text-black font-extrabold shadow-md shadow-accent/15 shrink-0">
                  R
                </div>
                <button 
                  onClick={() => setIsSidebarExpanded(true)}
                  className="p-1 rounded-lg hover:bg-bg-primary text-text-secondary hover:text-text-primary transition-all cursor-pointer"
                  title="Expand Sidebar"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
            
            <nav className="space-y-1">
              {navigation.map((item) => {
                const isActive = (item.path === '' && (currentPath === 'revos' || currentPath === '')) || currentPath === item.path;
                const navLink = (
                  <Link
                    key={item.name}
                    to={item.path === '' ? '/product/revos' : `/product/revos/${item.path}`}
                    title={!isSidebarExpanded ? item.name : undefined}
                    className={cn(
                      "flex items-center rounded-xl transition-all",
                      isSidebarExpanded ? "gap-3 px-3 py-2 text-sm font-medium" : "justify-center p-3 text-sm",
                      isActive 
                        ? "bg-accent text-black shadow-lg shadow-accent/20" 
                        : "text-text-hero-secondary hover:text-text-hero-primary hover:bg-bg-hero-primary"
                    )}
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    {isSidebarExpanded && (
                      <span className="animate-in fade-in duration-200 truncate">{item.name}</span>
                    )}
                    {isSidebarExpanded && isActive && <ChevronRight className="ml-auto h-4 w-4 shrink-0" />}
                  </Link>
                );
                if (item.path === 'revenue-intelligence') {
                  return (
                    <FeatureGate key={item.name} featureId="REV-000" block>
                      {navLink}
                    </FeatureGate>
                  );
                }
                return navLink;
              })}

              {showGovernanceLink && (
                <div className={cn("pt-4 border-t border-border/60", isSidebarExpanded ? "mt-6" : "mt-4")}>
                  {isSidebarExpanded ? (
                    <p className="text-[9px] uppercase tracking-[0.2em] font-extrabold text-accent/60 mb-2 px-3 truncate">
                      Administration
                    </p>
                  ) : (
                    <div className="h-px bg-border/20 my-2" />
                  )}
                  <FeatureGate featureId="PA-002" block>
                    <Link
                      to="/product/revos/console"
                      title={!isSidebarExpanded ? "Governance Console" : undefined}
                      className={cn(
                        "flex items-center font-extrabold rounded-xl transition-all border",
                        isSidebarExpanded ? "gap-3 px-3 py-2.5 text-xs sm:text-sm" : "justify-center p-3",
                        currentPath === 'console' 
                          ? "bg-accent border-accent text-black shadow-lg shadow-accent/20" 
                          : "text-accent border-accent/20 bg-accent/5 hover:bg-accent/15 hover:text-text-hero-primary"
                      )}
                    >
                      <Shield size={14} className="shrink-0 text-accent" />
                      {isSidebarExpanded && (
                        <span className="animate-in fade-in duration-200 truncate">Governance Console</span>
                      )}
                    </Link>
                  </FeatureGate>
                  <FeatureGate featureId="PA-001" block>
                    <Link
                      to="/admin"
                      title={!isSidebarExpanded ? "Admin Panel" : undefined}
                      className={cn(
                        "mt-1.5 flex items-center font-extrabold rounded-xl transition-all border",
                        isSidebarExpanded ? "gap-3 px-3 py-2.5 text-xs sm:text-sm" : "justify-center p-3",
                        location.pathname === '/admin'
                          ? "bg-accent border-accent text-black shadow-lg shadow-accent/20"
                          : "text-accent border-accent/20 bg-accent/5 hover:bg-accent/15 hover:text-text-hero-primary"
                      )}
                    >
                      <ShieldCheck size={14} className="shrink-0 text-accent" />
                      {isSidebarExpanded && (
                        <span className="animate-in fade-in duration-200 truncate">Admin Panel</span>
                      )}
                    </Link>
                  </FeatureGate>
                </div>
              )}
            </nav>
          </div>
        </aside>
      )}

      {/* RevOS Mobile Sub-Navigation Header Bar */}
      {!isConsole && (
        <div className="md:hidden border-b border-border bg-bg-primary/40 backdrop-blur-md relative w-full shrink-0">
          {/* Elegant horizontal gradient mask cued to show horizontal scrolling indicator */}
          <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-bg-surface via-bg-surface/70 to-transparent pointer-events-none z-10" />
          
          <div 
            className="overflow-x-auto touch-pan-x scrollbar-none w-full"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            <div className="flex px-4 py-3 min-w-max gap-2 items-center pr-12">
              <div className="h-6 w-6 rounded bg-accent flex items-center justify-center text-black font-bold text-xs mr-1 shrink-0">R</div>
              {navigation.map((item) => {
                const isActive = (item.path === '' && (currentPath === 'revos' || currentPath === '')) || currentPath === item.path;
                const mobileLink = (
                  <Link
                    key={item.name}
                    to={item.path === '' ? '/product/revos' : `/product/revos/${item.path}`}
                    className={cn(
                      "flex items-center gap-1.5 px-3 py-1.5 text-[10px] sm:text-xs font-bold uppercase tracking-wider rounded-lg transition-all border shrink-0",
                      isActive 
                        ? "bg-accent border-accent text-black shadow-md shadow-accent/10" 
                        : "text-text-secondary border-transparent hover:text-text-primary hover:bg-bg-primary"
                    )}
                  >
                    <item.icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.name}</span>
                  </Link>
                );
                if (item.path === 'revenue-intelligence') {
                  return (
                    <FeatureGate key={item.name} featureId="REV-000" asInline>
                      {mobileLink}
                    </FeatureGate>
                  );
                }
                return mobileLink;
              })}

              {showGovernanceLink && (
                <>
                  <FeatureGate featureId="PA-002" asInline>
                    <Link
                      to="/product/revos/console"
                      className={cn(
                        "flex items-center gap-1.5 px-3 py-1.5 text-[10px] sm:text-xs font-bold uppercase tracking-wider rounded-lg transition-all border shrink-0",
                        currentPath === 'console' 
                          ? "bg-accent border-accent text-black shadow-md shadow-accent/10" 
                          : "text-accent border-accent/20 bg-accent/5"
                      )}
                    >
                      <Shield className="h-3.5 w-3.5 shrink-0 text-accent" />
                      <span>Console</span>
                    </Link>
                  </FeatureGate>
                  <FeatureGate featureId="PA-001" asInline>
                    <Link
                      to="/admin"
                      className={cn(
                        "flex items-center gap-1.5 px-3 py-1.5 text-[10px] sm:text-xs font-bold uppercase tracking-wider rounded-lg transition-all border shrink-0",
                        location.pathname === '/admin'
                          ? "bg-accent border-accent text-black shadow-md shadow-accent/10"
                          : "text-accent border-accent/20 bg-accent/5"
                      )}
                    >
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-accent" />
                      <span>Admin Panel</span>
                    </Link>
                  </FeatureGate>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-x-clip relative bg-bg-surface/30 backdrop-blur-sm w-full min-w-0">
        {!isConsole && <OrgSwitcherBar />}
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.2 }}
            className="flex-1 w-full min-w-0"
          >
            <ModuleErrorBoundary resetKey={location.pathname}>
              <Suspense fallback={
                <div className="p-12 flex flex-col items-center justify-center min-h-[40vh]">
                  <Loader2 className="h-8 w-8 text-accent animate-spin mb-3" />
                  <span className="text-xs text-text-secondary uppercase tracking-widest font-semibold">Loading Module...</span>
                </div>
              }>
                {!authorized && !isConsole && currentPath !== 'settings' ? (
                  <div className="p-8 sm:p-12 flex flex-col items-center justify-center min-h-[50vh] text-center">
                    <div className="max-w-md w-full p-6 sm:p-8 rounded-2xl border border-amber-500/30 bg-bg-surface space-y-3">
                      <ShieldAlert className="h-10 w-10 text-amber-500 mx-auto" />
                      <h2 className="text-lg font-bold text-text-primary">Workspace Access Restricted</h2>
                      <p className="text-xs text-text-secondary leading-relaxed">
                        {authorizationMessage || 'Your active workspace requires an active seat license or active organization subscription.'}
                      </p>
                      <Link
                        to="/product/revos/settings"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 transition-opacity"
                      >
                        Go to Workspace Settings
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                ) : (
                  <Routes>
                    <Route index element={<RevOSDashboardPage />} />
                    <Route
                      path="gtmos"
                      element={
                        <EngineEntitlementGate
                          engineKey="gtmos"
                          engineLabel="GTMOS Engine"
                          enabled={engineEntitlements.gtmos !== false}
                        >
                          <GTMOSModule />
                        </EngineEntitlementGate>
                      }
                    />
                    <Route
                      path="leads/*"
                      element={
                        <EngineEntitlementGate
                          engineKey="lead_qualification"
                          engineLabel="Lead Qualification"
                          enabled={engineEntitlements.lead_qualification !== false}
                        >
                          <MQLModule />
                        </EngineEntitlementGate>
                      }
                    />
                    <Route
                      path="pipeline/*"
                      element={
                        <EngineEntitlementGate
                          engineKey="pipeline_assessment"
                          engineLabel="Pipeline Assessment"
                          enabled={engineEntitlements.pipeline_assessment !== false}
                        >
                          <PipelineModule />
                        </EngineEntitlementGate>
                      }
                    />
                    <Route
                      path="revenue-intelligence/*"
                      element={
                        <EngineEntitlementGate
                          engineKey="revenue_intelligence"
                          engineLabel="Revenue Intelligence"
                          enabled={engineEntitlements.revenue_intelligence !== false && revIntelAccess.isAllowed}
                        >
                          <RevenueIntelligenceModule />
                        </EngineEntitlementGate>
                      }
                    />
                    <Route
                      path="value-engineering/*"
                      element={
                        <EngineEntitlementGate
                          engineKey="value_engineering"
                          engineLabel="Value Engineering"
                          enabled={engineEntitlements.value_engineering !== false}
                        >
                          <ValueEngineeringModule />
                        </EngineEntitlementGate>
                      }
                    />
                    <Route path="settings" element={<OrganizationWorkspaceSettings />} />
                    <Route 
                      path="console/*" 
                      element={
                        (consoleAccess.isAllowed || profile?.role === 'super_admin') ? (
                          <RevOSConsole />
                        ) : (
                          <div className="p-8 sm:p-12 text-center bg-bg-surface border border-red-500/20 rounded-2xl max-w-md mx-auto my-12 animate-in fade-in">
                            <Lock className="h-10 w-10 text-red-500 mx-auto mb-4 animate-bounce" />
                            <h3 className="text-lg font-black text-red-200">System Elevation Required</h3>
                            <p className="text-xs text-text-secondary mt-1.5 max-w-sm mx-auto leading-relaxed">
                              {consoleAccess.tooltipMessage || 'This controller is exclusively restricted to super administrators of the system directory.'}
                            </p>
                          </div>
                        )
                      } 
                    />
                  </Routes>
                )}
              </Suspense>
            </ModuleErrorBoundary>
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

export function RevOSApp() {
  const location = useLocation();
  const isConsole = location.pathname.includes('/product/revos/console');
  const [isConsoleFullWidth, setIsConsoleFullWidth] = useState<boolean>(() => {
    try {
      return localStorage.getItem('revos_console_full_width') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleWidthChange = (e: Event) => {
      const customEvent = e as CustomEvent<boolean>;
      if (typeof customEvent?.detail === 'boolean') {
        setIsConsoleFullWidth((prev) => (prev === customEvent.detail ? prev : customEvent.detail));
      } else {
        try {
          const stored = localStorage.getItem('revos_console_full_width') === 'true';
          setIsConsoleFullWidth((prev) => (prev === stored ? prev : stored));
        } catch {}
      }
    };
    window.addEventListener('revos-console-full-width', handleWidthChange);
    window.addEventListener('storage', handleWidthChange);
    return () => {
      window.removeEventListener('revos-console-full-width', handleWidthChange);
      window.removeEventListener('storage', handleWidthChange);
    };
  }, []);

  const { isFullWidth: isWorkspaceFullWidth } = useRevOSWorkspaceFullWidth();
  const showFullWidth = isConsole ? isConsoleFullWidth : isWorkspaceFullWidth;

  return (
    <RevOSProvider>
      <GeminiQuotaNoticeToast />
      <FloatingUsageMonitor />
      <div className={cn(
        "w-full transition-all duration-300",
        showFullWidth
          ? "max-w-none px-2 sm:px-4 lg:px-6 my-2 sm:my-4"
          : "max-w-7xl mx-auto px-1.5 sm:px-6 lg:px-8 my-3 sm:my-8 md:my-10"
      )}>
        <div className={cn(
          "border border-border bg-bg-surface overflow-hidden shadow-2xl relative w-full transition-all duration-300",
          showFullWidth
            ? "rounded-xl sm:rounded-2xl"
            : "rounded-2xl sm:rounded-3xl"
        )}>
          <div className="absolute inset-0 bg-gradient-to-tr from-accent/5 via-transparent to-blue-500/5 pointer-events-none" />
          <RevOSContent />
        </div>
      </div>
    </RevOSProvider>
  );
}

