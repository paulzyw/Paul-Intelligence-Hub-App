import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BrainCircuit,
  Lock,
  PieChart,
  RefreshCw,
  ShieldCheck,
  Target,
  TrendingUp,
  UserCheck
} from 'lucide-react';
import { useRevOS } from '../context/RevOSContext';
import {
  isValidAuthenticatedRevOSUserId,
  resolveRevenueIntelligenceUserScope,
  subscribeRevenueIntelligenceUserChange
} from './services/revenueIntelligenceLayerService';

export const RevenueIntelligenceModule: React.FC = () => {
  const { profile, org } = useRevOS();
  const [authorizedUserId, setAuthorizedUserId] = useState<string | null>(() =>
    isValidAuthenticatedRevOSUserId(profile?.id) ? profile.id : null
  );
  const [verifyingScope, setVerifyingScope] = useState<boolean>(true);

  useEffect(() => {
    let active = true;

    const verifyScope = async () => {
      setVerifyingScope(true);
      const scope = await resolveRevenueIntelligenceUserScope(profile?.id ?? null);
      if (!active) return;
      setAuthorizedUserId(scope.authorized ? scope.userId : null);
      setVerifyingScope(false);
    };

    verifyScope();

    const unsubscribe = subscribeRevenueIntelligenceUserChange((nextUserId) => {
      if (!active) return;
      if (!isValidAuthenticatedRevOSUserId(nextUserId)) {
        setAuthorizedUserId(null);
      } else if (!profile?.id || nextUserId === profile.id) {
        setAuthorizedUserId(nextUserId);
      } else {
        setAuthorizedUserId(null);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [profile?.id]);

  if (verifyingScope) {
    return (
      <div className="p-6 sm:p-8 flex flex-col items-center justify-center min-h-[50vh] text-text-secondary space-y-3">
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
        <div className="max-w-md w-full p-6 sm:p-8 rounded-2xl border border-red-500/25 bg-bg-surface space-y-3">
          <Lock className="h-9 w-9 text-red-500 mx-auto" />
          <h1 className="text-lg font-bold text-text-primary">
            Authentication Required
          </h1>
          <p className="text-xs text-text-secondary leading-relaxed">
            Revenue Intelligence enforces strict per-user workspace isolation. Sign in with an authenticated RevOS account to access this layer.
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

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] sm:text-xs font-mono font-bold uppercase tracking-[0.2em] text-accent inline-flex items-center gap-1.5">
              <BrainCircuit className="h-4 w-4 text-accent shrink-0" />
              Cross-Engine Intelligence Layer
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
            Revenue Intelligence
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary max-w-2xl">
            {org ? `Enterprise Layer: ${org.name}` : 'Personal Workspace'} · Cross-engine pattern discovery and optimization feedback across GTMOS, Lead Qualification, and Pipeline Assessment.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border bg-bg-surface text-[11px] font-mono text-text-secondary shrink-0 self-start sm:self-auto">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400 shrink-0" />
          <span>Isolated Workspace</span>
        </div>
      </div>

      {/* Main Placeholder Overview Card */}
      <div className="p-6 sm:p-8 rounded-2xl border border-border bg-bg-surface space-y-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="p-3.5 rounded-2xl bg-accent/10 border border-accent/25 text-accent shrink-0">
              <BrainCircuit className="h-7 w-7" />
            </div>
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-text-primary">
                  Revenue Pattern Learning &amp; Optimization Feedback
                </h2>
                <span className="px-2 py-0.5 rounded-md border border-accent/30 bg-accent/10 text-accent text-[10px] font-mono font-bold uppercase tracking-wider">
                  Module Placeholder
                </span>
              </div>
              <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                This layer is reserved to analyze end-to-end commercial signals across your GTMOS strategies, Lead Qualification funnels, and Pipeline Assessment outcomes—identifying recurring positive drivers, diagnosing friction or failure patterns, and generating targeted optimization guidance.
              </p>
            </div>
          </div>
        </div>

        {/* Cross-Engine Signal Scope Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <Link
            to="/product/revos/gtmos"
            className="p-4 rounded-xl border border-border bg-bg-primary/50 hover:border-accent/45 hover:bg-accent/5 transition-all group space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-bold text-text-primary group-hover:text-accent transition-colors">
                <Target className="h-4 w-4 text-accent shrink-0" />
                GTMOS Engine
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-text-secondary group-hover:text-accent group-hover:translate-x-0.5 transition-all" />
            </div>
            <p className="text-[11px] text-text-secondary leading-relaxed">
              Strategic positioning, readiness signals, and market execution assumptions scoped exclusively to your account.
            </p>
          </Link>

          <Link
            to="/product/revos/leads"
            className="p-4 rounded-xl border border-border bg-bg-primary/50 hover:border-accent/45 hover:bg-accent/5 transition-all group space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-bold text-text-primary group-hover:text-accent transition-colors">
                <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                Lead Qualification Engine
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-text-secondary group-hover:text-accent group-hover:translate-x-0.5 transition-all" />
            </div>
            <p className="text-[11px] text-text-secondary leading-relaxed">
              MQL, SQL, and Opportunity conversion trajectories revealing high-yield ICP segments and drop-off points.
            </p>
          </Link>

          <Link
            to="/product/revos/pipeline"
            className="p-4 rounded-xl border border-border bg-bg-primary/50 hover:border-accent/45 hover:bg-accent/5 transition-all group space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-bold text-text-primary group-hover:text-accent transition-colors">
                <PieChart className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                Pipeline Assessment Engine
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-text-secondary group-hover:text-accent group-hover:translate-x-0.5 transition-all" />
            </div>
            <p className="text-[11px] text-text-secondary leading-relaxed">
              PADF health dimensions, winability outcomes, SWOT risks, and playbook execution feedback across active and closed deals.
            </p>
          </Link>
        </div>

        {/* Strict Isolation Notice */}
        <div className="p-4 rounded-xl border border-border/70 bg-bg-primary/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <TrendingUp className="h-4 w-4 text-accent shrink-0 mt-0.5" />
            <div className="text-xs text-text-secondary leading-relaxed">
              <span className="font-semibold text-text-primary">Strict Multi-Tenant Isolation Active:</span>{' '}
              Pattern learning models, positive/negative operational feedback, and workspace intelligence remain strictly bound to your authenticated user identity with zero cross-user or admin bypass access.
            </div>
          </div>
          <Link
            to="/product/revos"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-accent hover:underline shrink-0"
          >
            Back to Dashboard
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
};

export default RevenueIntelligenceModule;
