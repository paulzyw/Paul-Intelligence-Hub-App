import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Link2,
  Loader2,
  Sparkles,
  X
} from 'lucide-react';
import { getVEConfigurationService } from '../config';
import { valueEngineeringService } from '../services/valueEngineeringService';
import type {
  CreateVEProjectInput,
  VELinkableOpportunity,
  VEProjectDetailPayload
} from '../types';
import {
  CustomerSegmentSelector,
  RevenueMotionSelector,
  SolutionCategorySelector
} from './VEClassificationSelectors';

const WIZARD_STEPS = [
  { id: 1, label: 'Basics & Customer' },
  { id: 2, label: 'Business Segment' },
  { id: 3, label: 'Revenue Motion' },
  { id: 4, label: 'Solution Category' },
  { id: 5, label: 'Proposed Solution' },
  { id: 6, label: 'Objective & Link' },
  { id: 7, label: 'Review & Create' }
] as const;

export interface VECreateProjectModalProps {
  isOpen: boolean;
  initialMode?: 'blank' | 'opportunity';
  organizationId: string | null;
  onClose: () => void;
  onCreated: (detail: VEProjectDetailPayload) => void;
}

export const VECreateProjectModal: React.FC<VECreateProjectModalProps> = ({
  isOpen,
  initialMode = 'blank',
  organizationId,
  onClose,
  onCreated
}) => {
  const veConfig = useMemo(() => getVEConfigurationService(), []);
  const sectors = useMemo(() => veConfig.listBusinessSectors(), [veConfig]);
  const revenueMotions = useMemo(() => veConfig.listRevenueMotions(), [veConfig]);
  const domains = useMemo(() => veConfig.listSolutionDomains(), [veConfig]);

  const [step, setStep] = useState<number>(1);
  const [linkableOpps, setLinkableOpps] = useState<VELinkableOpportunity[]>([]);
  const [loadingOpps, setLoadingOpps] = useState(false);
  const [oppsError, setOppsError] = useState<string | null>(null);
  const [showOppPicker, setShowOppPicker] = useState(false);

  // Form fields
  const [projectName, setProjectName] = useState('');
  const [customerOrgName, setCustomerOrgName] = useState('');
  const [customerOrgRef, setCustomerOrgRef] = useState('');
  const [customerBackground, setCustomerBackground] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  const [projectObjective, setProjectObjective] = useState('');
  const [analysisHorizonYears, setAnalysisHorizonYears] = useState('3');

  // 3D Classification
  const [segmentId, setSegmentId] = useState('not_yet_determined');
  const [secondarySegmentIds, setSecondarySegmentIds] = useState<string[]>([]);
  const [semId, setSemId] = useState('not_yet_determined');
  const [cgmId, setCgmId] = useState('not_yet_determined');
  const [solutionCategoryId, setSolutionCategoryId] = useState('not_yet_determined');
  const [secondarySolutionCategoryIds, setSecondarySolutionCategoryIds] = useState<string[]>([]);
  const [classificationSource, setClassificationSource] = useState<'manual' | 'opportunity_prefill' | 'hybrid'>('manual');

  // Actual Proposed Solution (separated from Solution Category)
  const [solutionName, setSolutionName] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [solutionForm, setSolutionForm] = useState('');
  const [deploymentModel, setDeploymentModel] = useState('');
  const [solutionDescription, setSolutionDescription] = useState('');

  // Linked RevOS Opportunity
  const [linkedOppId, setLinkedOppId] = useState<string | null>(null);
  const [linkedOppSource, setLinkedOppSource] = useState<'opportunities' | 'pipeline_opportunities' | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setProjectName('');
    setCustomerOrgName('');
    setCustomerOrgRef('');
    setCustomerBackground('');
    setProjectDescription('');
    setProjectObjective('');
    setAnalysisHorizonYears('3');
    setSegmentId('not_yet_determined');
    setSecondarySegmentIds([]);
    setSemId('not_yet_determined');
    setCgmId('not_yet_determined');
    setSolutionCategoryId('not_yet_determined');
    setSecondarySolutionCategoryIds([]);
    setClassificationSource('manual');
    setSolutionName('');
    setVendorName('');
    setSolutionForm('');
    setDeploymentModel('');
    setSolutionDescription('');
    setLinkedOppId(null);
    setLinkedOppSource(null);
    setSubmitError(null);
    setOppsError(null);
    setShowOppPicker(initialMode === 'opportunity');
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoadingOpps(true);
    setOppsError(null);
    valueEngineeringService
      .listLinkableOpportunities({ organizationId })
      .then((list) => {
        if (active) setLinkableOpps(list);
      })
      .catch((err: any) => {
        if (active) setOppsError(err?.message || 'Unable to load RevOS opportunities.');
      })
      .finally(() => {
        if (active) setLoadingOpps(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, organizationId]);

  const resolvedPreview = useMemo(
    () =>
      veConfig.resolveClassification({
        customer_business_segment_id: segmentId,
        secondary_segment_ids: secondarySegmentIds,
        solution_engagement_motion_id: semId,
        customer_growth_motion_id: cgmId,
        solution_category_id: solutionCategoryId,
        secondary_solution_category_ids: secondarySolutionCategoryIds
      }),
    [veConfig, segmentId, secondarySegmentIds, semId, cgmId, solutionCategoryId, secondarySolutionCategoryIds]
  );

  if (!isOpen) return null;

  const applyOpportunityPrefill = (opp: VELinkableOpportunity) => {
    setLinkedOppId(opp.id);
    setLinkedOppSource(opp.source);
    if (!customerOrgName.trim() || linkedOppId) {
      setCustomerOrgName(opp.customer_name || '');
    }
    if (!projectName.trim() || linkedOppId) {
      setProjectName(`${opp.customer_name} – ${opp.opportunity_name}`);
    }
    // Attempt non-destructive match against configured Solution Engagement Motions
    if (opp.revenue_motion) {
      const normalized = opp.revenue_motion.trim().toLowerCase();
      const matchedSem = revenueMotions.solution_engagement_motions.find(
        (m) =>
          m.id.toLowerCase() === normalized ||
          m.name.toLowerCase() === normalized ||
          (m.short_name && m.short_name.toLowerCase() === normalized)
      );
      if (matchedSem) {
        setSemId(matchedSem.id);
        setClassificationSource('opportunity_prefill');
      }
    }
    setShowOppPicker(false);
  };

  const selectedOppRecord = linkableOpps.find(
    (o) => o.id === linkedOppId && o.source === linkedOppSource
  );

  const parsedHorizonInput = Number(analysisHorizonYears);
  const resolvedHorizonYears =
    analysisHorizonYears.trim() !== '' && Number.isFinite(parsedHorizonInput)
      ? Math.max(1, Math.min(20, Math.round(parsedHorizonInput)))
      : 3;

  const canProceedBasics =
    Boolean(projectName.trim() && customerOrgName.trim()) &&
    analysisHorizonYears.trim() !== '' &&
    Number.isInteger(parsedHorizonInput) &&
    parsedHorizonInput >= 1 &&
    parsedHorizonInput <= 20;

  const handleSubmit = async () => {
    if (!projectName.trim() || !customerOrgName.trim()) {
      setSubmitError('Both Project Name and Customer Organization Name are required.');
      setStep(1);
      return;
    }
    if (!Number.isInteger(parsedHorizonInput) || parsedHorizonInput < 1 || parsedHorizonInput > 20) {
      setSubmitError('Financial Analysis Horizon must be a whole number between 1 and 20 years.');
      setStep(1);
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    const payload: CreateVEProjectInput = {
      project_name: projectName.trim(),
      customer_organization_name: customerOrgName.trim(),
      customer_organization_reference: customerOrgRef.trim() || null,
      project_description: projectDescription.trim(),
      project_objective: projectObjective.trim(),
      customer_background: customerBackground.trim(),
      analysis_horizon_years: resolvedHorizonYears,
      customer_business_segment_id: segmentId,
      secondary_segment_ids: secondarySegmentIds,
      solution_engagement_motion_id: semId,
      customer_growth_motion_id: cgmId,
      primary_solution_category_id: solutionCategoryId,
      secondary_solution_category_ids: secondarySolutionCategoryIds,
      classification_source: classificationSource,
      ...(linkedOppId && linkedOppSource
        ? {
            primary_opportunity_id: linkedOppId,
            primary_opportunity_source: linkedOppSource
          }
        : {}),
      ...(solutionName.trim()
        ? {
            initial_solution_profile: {
              solution_name: solutionName.trim(),
              vendor_name: vendorName.trim(),
              solution_form: solutionForm.trim(),
              deployment_model: deploymentModel.trim(),
              solution_description: solutionDescription.trim()
            }
          }
        : {})
    };

    try {
      const created = await valueEngineeringService.createProject(payload, { organizationId });
      onCreated(created);
    } catch (err: any) {
      setSubmitError(err?.message || 'Failed to create Value Engineering project.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ve-create-wizard-title"
        className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl border border-border bg-bg-surface shadow-2xl overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 id="ve-create-wizard-title" className="text-base sm:text-lg font-bold text-text-primary">
              Create Value Engineering Project
            </h2>
            <p className="text-xs text-text-secondary">
              Initial Project Configuration Framework v1.0 · Step {step} of 7
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="p-1.5 rounded-lg border border-border text-text-secondary hover:text-text-primary cursor-pointer"
            aria-label="Close wizard"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 7-Step Progress Bar */}
        <div className="px-5 py-3 border-b border-border bg-bg-primary/40 overflow-x-auto">
          <div className="flex items-center gap-1.5 min-w-max">
            {WIZARD_STEPS.map((s) => {
              const active = step === s.id;
              const completed = step > s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={submitting || (s.id > 1 && !canProceedBasics)}
                  onClick={() => setStep(s.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 ${
                    active
                      ? 'bg-accent text-black font-bold'
                      : completed
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                        : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <span className="font-mono tabular-nums">{s.id}.</span>
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar-vertical p-5 space-y-5">
          {submitError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              {/* Optional RevOS Opportunity Prefill Banner */}
              <div className="p-4 rounded-xl border border-border bg-bg-primary/50 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                      <Link2 className="h-3.5 w-3.5 text-accent" />
                      <span>Optional: Prefill from Existing RevOS Opportunity</span>
                    </div>
                    <p className="text-[11px] text-text-secondary">
                      Copies initial opportunity context without duplicating or mutating the master opportunity record.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowOppPicker((v) => !v)}
                    className="px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:border-accent/40 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {showOppPicker ? 'Hide Opportunities' : selectedOppRecord ? 'Change Opportunity' : 'Browse Opportunities'}
                  </button>
                </div>

                {selectedOppRecord && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-accent/30 bg-accent/10 text-xs">
                    <span className="text-text-primary font-medium truncate">
                      Linked: {selectedOppRecord.customer_name} · {selectedOppRecord.opportunity_name}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setLinkedOppId(null);
                        setLinkedOppSource(null);
                      }}
                      className="text-[11px] font-semibold text-text-secondary hover:text-text-primary shrink-0 cursor-pointer"
                    >
                      Unlink
                    </button>
                  </div>
                )}

                {showOppPicker && (
                  <div className="space-y-2">
                    {loadingOpps ? (
                      <div className="flex items-center gap-2 text-xs text-text-secondary py-2">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                        <span>Loading accessible workspace opportunities...</span>
                      </div>
                    ) : oppsError ? (
                      <div className="text-xs text-amber-600 dark:text-amber-400">
                        {oppsError}
                      </div>
                    ) : linkableOpps.length === 0 ? (
                      <div className="text-xs text-text-secondary">
                        No opportunities found in this organization. Create a standalone VE project below.
                      </div>
                    ) : (
                      <div className="max-h-44 overflow-y-auto custom-scrollbar-vertical rounded-lg border border-border divide-y divide-border bg-bg-surface">
                        {linkableOpps.map((opp) => (
                          <button
                            key={`${opp.source}-${opp.id}`}
                            type="button"
                            onClick={() => applyOpportunityPrefill(opp)}
                            className="w-full text-left px-3 py-2 hover:bg-bg-primary/60 flex items-center justify-between gap-3 text-xs cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-text-primary truncate">
                                {opp.opportunity_name}
                              </div>
                              <div className="text-[11px] text-text-secondary truncate">
                                {opp.customer_name}
                                {opp.sales_stage ? ` · ${opp.sales_stage}` : ''}
                                {opp.revenue_motion ? ` · ${opp.revenue_motion}` : ''}
                              </div>
                            </div>
                            <span className="text-[11px] font-mono text-accent shrink-0">
                              Prefill
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-primary">
                    VE Project Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="e.g., Customer Name – Initiative Value Assessment"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-primary">
                    External Customer Organization <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={customerOrgName}
                    onChange={(e) => setCustomerOrgName(e.target.value)}
                    placeholder="External customer entity name"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-primary">
                    Customer Account / Reference Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={customerOrgRef}
                    onChange={(e) => setCustomerOrgRef(e.target.value)}
                    placeholder="Optional CRM account ID or internal reference"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="ve-create-horizon-years" className="block text-xs font-semibold text-text-primary">
                    Financial Analysis Horizon (Years) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="ve-create-horizon-years"
                    type="number"
                    min={1}
                    max={20}
                    step={1}
                    value={analysisHorizonYears}
                    onChange={(e) => setAnalysisHorizonYears(e.target.value)}
                    onBlur={() => setAnalysisHorizonYears(String(resolvedHorizonYears))}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs font-mono tabular-nums text-text-primary focus:outline-none focus:border-accent"
                  />
                  <p className="text-[11px] text-text-secondary">
                    1–20 years (default: 3). Sets the period count and Step 10 benefit scorecards.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-primary">
                  Customer Business Background (Optional)
                </label>
                <textarea
                  rows={3}
                  value={customerBackground}
                  onChange={(e) => setCustomerBackground(e.target.value)}
                  placeholder="Summarize customer operating environment, scale, and business model context..."
                  className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-primary">
                  Project Description (Optional)
                </label>
                <textarea
                  rows={2}
                  value={projectDescription}
                  onChange={(e) => setProjectDescription(e.target.value)}
                  placeholder="Brief summary of the Value Engineering engagement scope..."
                  className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <CustomerSegmentSelector
              sectors={sectors}
              primarySegmentId={segmentId}
              secondarySegmentIds={secondarySegmentIds}
              onChangePrimary={setSegmentId}
              onChangeSecondary={setSecondarySegmentIds}
            />
          )}

          {step === 3 && (
            <RevenueMotionSelector
              solutionEngagementMotions={revenueMotions.solution_engagement_motions}
              customerGrowthMotions={revenueMotions.customer_growth_motions}
              semId={semId}
              cgmId={cgmId}
              onChangeSem={setSemId}
              onChangeCgm={setCgmId}
            />
          )}

          {step === 4 && (
            <SolutionCategorySelector
              domains={domains}
              primaryCategoryId={solutionCategoryId}
              secondaryCategoryIds={secondarySolutionCategoryIds}
              onChangePrimary={setSolutionCategoryId}
              onChangeSecondary={setSecondarySolutionCategoryIds}
            />
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl border border-border bg-bg-primary/40 text-xs text-text-secondary">
                Actual Proposed Solution captures the vendor/product being evaluated separately from the general Solution Category. You can leave this blank and complete it in Step 2 later.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-primary">
                    Actual Proposed Solution Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={solutionName}
                    onChange={(e) => setSolutionName(e.target.value)}
                    placeholder="Specific product or service offering name"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-primary">
                    Vendor / Provider Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="Vendor or internal delivery team"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-primary">
                    Solution Form (Optional)
                  </label>
                  <input
                    type="text"
                    value={solutionForm}
                    onChange={(e) => setSolutionForm(e.target.value)}
                    placeholder="e.g., SaaS Platform, Managed Service, OT Control Suite"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-primary">
                    Deployment Model (Optional)
                  </label>
                  <input
                    type="text"
                    value={deploymentModel}
                    onChange={(e) => setDeploymentModel(e.target.value)}
                    placeholder="e.g., Cloud SaaS, Hybrid, On-Premises"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-primary">
                  Initial Solution Summary (Optional)
                </label>
                <textarea
                  rows={3}
                  value={solutionDescription}
                  onChange={(e) => setSolutionDescription(e.target.value)}
                  placeholder="Initial description of what the proposed solution does..."
                  className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-primary">
                  Primary VE Engagement Objective
                </label>
                <textarea
                  rows={4}
                  value={projectObjective}
                  onChange={(e) => setProjectObjective(e.target.value)}
                  placeholder="Describe the executive investment decision or customer transformation goal this Value Engineering engagement must support..."
                  className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-text-primary">
                  Linked Primary RevOS Opportunity (Optional)
                </label>
                <select
                  value={linkedOppId && linkedOppSource ? `${linkedOppSource}:${linkedOppId}` : ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      setLinkedOppId(null);
                      setLinkedOppSource(null);
                      return;
                    }
                    const [src, id] = val.split(':');
                    if ((src === 'opportunities' || src === 'pipeline_opportunities') && id) {
                      setLinkedOppSource(src);
                      setLinkedOppId(id);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                >
                  <option value="">Standalone VE Project (No Linked Opportunity)</option>
                  {linkableOpps.map((opp) => (
                    <option key={`${opp.source}:${opp.id}`} value={`${opp.source}:${opp.id}`}>
                      {opp.customer_name} — {opp.opportunity_name} ({opp.source === 'pipeline_opportunities' ? 'Pipeline' : 'Lead Opportunity'})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-text-primary">
                    Configuration Summary
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                      resolvedPreview.missing_classifications.length === 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {resolvedPreview.missing_classifications.length === 0
                      ? 'All 4 Core Classifications Selected'
                      : `${4 - resolvedPreview.missing_classifications.length} / 4 Core Classifications Selected`}
                  </span>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-text-secondary">VE Project Name</dt>
                    <dd className="font-semibold text-text-primary">{projectName}</dd>
                  </div>
                  <div>
                    <dt className="text-text-secondary">Customer Organization</dt>
                    <dd className="font-semibold text-text-primary">{customerOrgName}</dd>
                  </div>
                  <div>
                    <dt className="text-text-secondary">Customer Business Segment</dt>
                    <dd className="font-semibold text-text-primary">
                      {resolvedPreview.customer_business_segment.segment
                        ? `${resolvedPreview.customer_business_segment.sector?.name} / ${resolvedPreview.customer_business_segment.segment.name}`
                        : 'Not Yet Determined'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-secondary">Revenue Motion (SEM / CGM)</dt>
                    <dd className="font-semibold text-text-primary">
                      {resolvedPreview.revenue_motion.solution_engagement_motion?.name || 'Not Yet Determined'}
                      {' · '}
                      {resolvedPreview.revenue_motion.customer_growth_motion?.name || 'Not Yet Determined'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-secondary">Primary Solution Category</dt>
                    <dd className="font-semibold text-text-primary">
                      {resolvedPreview.solution_category.category
                        ? `${resolvedPreview.solution_category.domain?.name} / ${resolvedPreview.solution_category.category.name}`
                        : 'Not Yet Determined'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-secondary">Actual Proposed Solution</dt>
                    <dd className="font-semibold text-text-primary">
                      {solutionName.trim() || 'To be defined in Step 2'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-secondary">Financial Analysis Horizon</dt>
                    <dd className="font-semibold text-text-primary tabular-nums">
                      {resolvedHorizonYears} {resolvedHorizonYears === 1 ? 'Year' : 'Years'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-secondary">Linked Opportunity</dt>
                    <dd className="font-semibold text-text-primary">
                      {selectedOppRecord
                        ? `${selectedOppRecord.customer_name} — ${selectedOppRecord.opportunity_name}`
                        : 'Standalone VE Project'}
                    </dd>
                  </div>
                </dl>
              </div>

              {resolvedPreview.missing_classifications.length > 0 && (
                <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
                  Projects can be created with &ldquo;Not Yet Determined&rdquo; classifications and finalized later in Step 1, or analyzed with VE-AI-01 after creation.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-border bg-bg-primary/40 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={() => (step > 1 ? setStep(step - 1) : onClose())}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:bg-bg-primary whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{step > 1 ? 'Back' : 'Cancel'}</span>
          </button>

          <div className="flex items-center gap-2.5">
            {step < 7 ? (
              <button
                type="button"
                disabled={submitting || (step === 1 && !canProceedBasics)}
                onClick={() => setStep(step + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Next Step</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting || !canProceedBasics}
                onClick={handleSubmit}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Creating Project...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Create VE Project</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
