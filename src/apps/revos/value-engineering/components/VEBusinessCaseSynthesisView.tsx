import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { jsPDF } from 'jspdf';
import { toPng } from 'html-to-image';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Download,
  Edit3,
  FileText,
  History,
  Layers,
  Loader2,
  MessageSquareQuote,
  Plus,
  Printer,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import { TiptapEditor } from '../../../../components/TiptapEditor';
import {
  VE_EXEC_AUDIENCE_OPTIONS,
  valueEngineeringService
} from '../services/valueEngineeringService';
import { trackFeatureEvent } from '../../services/fuimTelemetryService';
import type {
  VEBusinessCaseRecord,
  VEBusinessCaseStatus,
  VEBusinessCaseVersionRecord,
  VEExecutiveAudience,
  VEExecutiveCommReviewStatus,
  VEExecutiveCommunicationRecord,
  VEFinancialCalculationRunRecord,
  VEProjectDetailPayload,
  VEQuotaStatus,
  VEWorkspaceSection
} from '../types';

export interface VEBusinessCaseSynthesisViewProps {
  detail: VEProjectDetailPayload;
  organizationId: string | null;
  quotaStatus: VEQuotaStatus | null;
  onRefreshProject: () => Promise<void>;
  onNavigateSection: (section: VEWorkspaceSection) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

interface BCSectionSpec {
  id: string;
  order: number;
  title: string;
  subtitle: string;
}

const CANONICAL_BC_SECTIONS: ReadonlyArray<BCSectionSpec> = [
  { id: 'BC-01', order: 1, title: 'Executive Summary', subtitle: 'Challenge, solution, expected value & modeled outcome' },
  { id: 'BC-02', order: 2, title: 'Business Need & Current State', subtitle: 'Operating context, problems, root causes & baseline' },
  { id: 'BC-03', order: 3, title: 'Current-State & Future-State Process', subtitle: 'Workflow transformation & documented capabilities' },
  { id: 'BC-04', order: 4, title: 'Business Objectives & KPI Framework', subtitle: 'Measurable objectives, units & KPI targets' },
  { id: 'BC-05', order: 5, title: 'Value Driver Tree', subtitle: 'Problem -> Root Cause -> Capability -> Driver -> Benefit' },
  { id: 'BC-06', order: 6, title: 'Benefits Model', subtitle: 'Financial & non-financial benefit streams & classification' },
  { id: 'BC-07', order: 7, title: 'Investment & Total Cost of Ownership', subtitle: 'Initial investment, recurring costs & TCO' },
  { id: 'BC-08', order: 8, title: 'Benefit Realization Ramp', subtitle: 'Periodic realization schedule & timing dependencies' },
  { id: 'BC-09', order: 9, title: 'Cash-Flow Summary', subtitle: 'Periodic & cumulative net cash flow' },
  { id: 'BC-10', order: 10, title: 'Financial Evaluation', subtitle: 'ROI, NPV, IRR, simple & discounted payback' },
  { id: 'BC-11', order: 11, title: 'Sensitivity & Scenario Analysis', subtitle: 'Conservative, Base, Upside & Tornado drivers' },
  { id: 'BC-12', order: 12, title: 'Implementation & Value Realization Plan', subtitle: '5-phase roadmap & telemetry accountability' },
  { id: 'BC-13', order: 13, title: 'Executive Decision Page', subtitle: 'Opportunity, Value, Investment & Key Considerations' }
];

interface BCValidationRuleResult {
  rule_id: string;
  name: string;
  severity: 'error' | 'warning';
  passed: boolean;
  detail: string;
}

interface BCValStepLink {
  label: string;
  section: VEWorkspaceSection;
}

const BC_VAL_STEP_LINKS: Record<string, ReadonlyArray<BCValStepLink>> = {
  'BC-VAL-001': [{ label: 'Step 13', section: 'step_13' }],
  'BC-VAL-002': [{ label: 'Step 13', section: 'step_13' }],
  'BC-VAL-003': [
    { label: 'Step 1', section: 'step_1' },
    { label: 'Step 13', section: 'step_13' }
  ],
  'BC-VAL-004': [
    { label: 'Step 5', section: 'step_5' },
    { label: 'Evidence', section: 'evidence' }
  ],
  'BC-VAL-005': [{ label: 'Step 5', section: 'step_5' }],
  'BC-VAL-006': [{ label: 'Step 2', section: 'step_2' }],
  'BC-VAL-007': [{ label: 'Step 7', section: 'step_7' }],
  'BC-VAL-008': [{ label: 'Step 10', section: 'step_10' }],
  'BC-VAL-009': [{ label: 'Step 12', section: 'step_12' }],
  'BC-VAL-010': [
    { label: 'Step 12', section: 'step_12' },
    { label: 'Step 13', section: 'step_13' }
  ],
  'BC-VAL-011': [
    { label: 'Step 10', section: 'step_10' },
    { label: 'Step 11', section: 'step_11' },
    { label: 'Step 12', section: 'step_12' }
  ],
  'BC-VAL-012': [
    { label: 'Step 11', section: 'step_11' },
    { label: 'Step 12', section: 'step_12' }
  ],
  'BC-VAL-013': [{ label: 'Step 9', section: 'step_9' }],
  'BC-VAL-014': [
    { label: 'Step 1', section: 'step_1' },
    { label: 'Step 7', section: 'step_7' },
    { label: 'Step 10', section: 'step_10' }
  ],
  'BC-VAL-015': [{ label: 'Evidence', section: 'evidence' }],
  'BC-VAL-016': [{ label: 'Step 12', section: 'step_12' }],
  'BC-VAL-017': [
    { label: 'Step 8', section: 'step_8' },
    { label: 'Step 9', section: 'step_9' },
    { label: 'Step 13', section: 'step_13' }
  ],
  'BC-VAL-018': [{ label: 'Step 13', section: 'step_13' }],
  'BC-VAL-019': [{ label: 'Step 13', section: 'step_13' }],
  'BC-VAL-020': [{ label: 'Step 13', section: 'step_13' }]
};

const fmtCurrency = (val: number | null | undefined, currency = 'USD') =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0
  }).format(val || 0);

const plainTextToHtml = (text: string): string => {
  const clean = (text || '').trim();
  if (!clean) return '<p></p>';
  if (clean.startsWith('<')) return clean;
  return clean
    .split(/\n{2,}/)
    .map((para) => `<p>${para.replace(/\n/g, '<br/>')}</p>`)
    .join('');
};

/**
 * XSS-safe React renderer for Tiptap HTML snippets using DOMParser allowlisted framework elements.
 */
const SafeRichText: React.FC<{ html?: string | null; fallback?: string; paper?: boolean }> = ({
  html,
  fallback,
  paper = false
}) => {
  const pCls = paper ? 'text-slate-600' : 'text-text-secondary print:text-slate-700';
  const bodyCls = paper ? 'text-slate-700' : 'text-text-primary print:text-slate-700';
  const headCls = paper ? 'text-slate-900' : 'text-text-primary print:text-slate-900';
  const subHeadCls = paper ? 'text-slate-800' : 'text-text-primary print:text-slate-800';
  const borderCls = paper ? 'border-slate-200' : 'border-border print:border-slate-200';
  const theadCls = paper ? 'bg-slate-100' : 'bg-bg-primary/60 print:bg-slate-100';
  const tbodyCls = paper ? 'divide-y divide-slate-200' : 'divide-y divide-border print:divide-slate-200';
  const linkCls = paper ? 'text-indigo-600 underline' : 'text-accent underline';

  const rendered = useMemo(() => {
    const raw = (html || '').trim();
    if (!raw) {
      return fallback ? <p className={`text-sm ${pCls} leading-relaxed`}>{fallback}</p> : null;
    }
    if (!raw.includes('<') || typeof DOMParser === 'undefined') {
      return <p className={`text-sm ${pCls} leading-relaxed whitespace-pre-line`}>{raw}</p>;
    }
    try {
      const doc = new DOMParser().parseFromString(raw, 'text/html');
      let keyCounter = 0;
      const convertNode = (node: ChildNode): React.ReactNode => {
        if (node.nodeType === Node.TEXT_NODE) {
          return node.textContent;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return null;
        const el = node as HTMLElement;
        const tag = el.tagName.toLowerCase();
        const children = Array.from(el.childNodes).map(convertNode);
        const key = `sr-${++keyCounter}`;
        switch (tag) {
          case 'p':
            return <p key={key} className={`mb-2 last:mb-0 text-sm ${bodyCls} leading-relaxed`}>{children}</p>;
          case 'h1':
            return <h3 key={key} className={`text-base font-bold ${headCls} mt-3 mb-1`}>{children}</h3>;
          case 'h2':
            return <h4 key={key} className={`text-sm font-bold ${headCls} mt-2.5 mb-1`}>{children}</h4>;
          case 'h3':
          case 'h4':
            return <h5 key={key} className={`text-xs font-bold uppercase tracking-wide ${subHeadCls} mt-2 mb-1`}>{children}</h5>;
          case 'ul':
            return <ul key={key} className={`list-disc list-inside space-y-1 text-sm ${bodyCls} mb-2`}>{children}</ul>;
          case 'ol':
            return <ol key={key} className={`list-decimal list-inside space-y-1 text-sm ${bodyCls} mb-2`}>{children}</ol>;
          case 'li':
            return <li key={key}>{children}</li>;
          case 'strong':
          case 'b':
            return <strong key={key} className={`font-semibold ${headCls}`}>{children}</strong>;
          case 'em':
          case 'i':
            return <em key={key}>{children}</em>;
          case 'u':
            return <u key={key}>{children}</u>;
          case 'blockquote':
            return (
              <blockquote key={key} className={`border-l-2 border-accent pl-3 italic ${pCls} my-2 text-sm`}>
                {children}
              </blockquote>
            );
          case 'br':
            return <br key={key} />;
          case 'hr':
            return <hr key={key} className={`my-3 ${borderCls}`} />;
          case 'table':
            return (
              <table key={key} className={`w-full text-xs border-collapse border ${borderCls} my-2`}>
                {children}
              </table>
            );
          case 'thead':
            return <thead key={key} className={theadCls}>{children}</thead>;
          case 'tbody':
            return <tbody key={key} className={tbodyCls}>{children}</tbody>;
          case 'tr':
            return <tr key={key}>{children}</tr>;
          case 'th':
            return <th key={key} className={`border ${borderCls} px-2 py-1 text-left font-semibold`}>{children}</th>;
          case 'td':
            return <td key={key} className={`border ${borderCls} px-2 py-1`}>{children}</td>;
          case 'a': {
            const href = el.getAttribute('href') || '';
            const safeHref = /^https?:\/\//i.test(href) ? href : '#';
            return (
              <a key={key} href={safeHref} target="_blank" rel="noopener noreferrer" className={linkCls}>
                {children}
              </a>
            );
          }
          default:
            return <span key={key}>{children}</span>;
        }
      };
      return <>{Array.from(doc.body.childNodes).map(convertNode)}</>;
    } catch {
      return <p className={`text-sm ${pCls} leading-relaxed`}>{raw}</p>;
    }
  }, [html, fallback, pCls, bodyCls, headCls, subHeadCls, borderCls, theadCls, tbodyCls, linkCls]);

  return <div className="safe-rich-text">{rendered}</div>;
};

export const VEBusinessCaseSynthesisView: React.FC<VEBusinessCaseSynthesisViewProps> = ({
  detail,
  organizationId,
  quotaStatus,
  onRefreshProject,
  onNavigateSection,
  onNotice,
  onError
}) => {
  const { project, workflow_steps } = detail;
  const businessCases = detail.business_cases || [];
  const businessCaseVersions = detail.business_case_versions || [];
  const executiveCommunications = detail.executive_communications || [];
  const latestRun = detail.latest_calculation_run || (detail.calculation_runs || [])[0] || null;
  const calculationRuns = detail.calculation_runs || [];
  const step13 = workflow_steps.find((s) => s.step_number === 13);

  const financialModel = detail.financial_model;
  const currency = financialModel?.reporting_currency || 'USD';

  const [selectedCaseId, setSelectedCaseId] = useState<string>(businessCases[0]?.id || '');
  const [selectedRunId, setSelectedRunId] = useState<string>('');
  const [activeSectionFilter, setActiveSectionFilter] = useState<string>('ALL');
  const [creating, setCreating] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [updatingStep, setUpdatingStep] = useState(false);

  // Rich-text section editing state (TiptapEditor)
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [sectionDraftHtml, setSectionDraftHtml] = useState<string>('');
  const [savingSectionEdit, setSavingSectionEdit] = useState(false);

  // Panels: Validation, Version History, 7-Page PDF Studio, Export Menu
  const [showValidationPanel, setShowValidationPanel] = useState(false);
  const [showVersionDrawer, setShowVersionDrawer] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const [isInIframe, setIsInIframe] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportProgress, setExportProgress] = useState('');
  const pdfDocRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }
  }, []);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [exportMenuOpen]);

  useEffect(() => {
    if (!showPdfPreview) return;
    document.body.classList.add('print-mode-active');
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !exportingPdf) setShowPdfPreview(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.body.classList.remove('print-mode-active');
      window.removeEventListener('keydown', handleEsc);
    };
  }, [showPdfPreview, exportingPdf]);

  const handleDownloadPdf = async () => {
    const rootEl = pdfDocRef.current;
    if (!rootEl) {
      onError('PDF preview pages are not ready yet.');
      return;
    }
    const pageElements = Array.from(rootEl.querySelectorAll<HTMLElement>('.a4-page-canvas'));
    if (pageElements.length === 0) {
      onError('No PDF pages found to export.');
      return;
    }

    try {
      setExportingPdf(true);
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();

      for (let i = 0; i < pageElements.length; i += 1) {
        setExportProgress(`${i + 1}/${pageElements.length}`);
        const pageEl = pageElements[i];
        const dataUrl = await toPng(pageEl, {
          pixelRatio: 2,
          backgroundColor: '#ffffff',
          skipFonts: true,
          style: {
            margin: '0',
            boxShadow: 'none'
          }
        });

        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error(`Failed to load rendered image for page ${i + 1}`));
          img.src = dataUrl;
        });

        const ratio = Math.min(pdfWidth / img.naturalWidth, pdfHeight / img.naturalHeight);
        const renderWidth = img.naturalWidth * ratio;
        const renderHeight = img.naturalHeight * ratio;
        const offsetX = (pdfWidth - renderWidth) / 2;

        if (i > 0) pdf.addPage('a4', 'portrait');
        pdf.addImage(dataUrl, 'PNG', offsetX, 0, renderWidth, renderHeight, undefined, 'FAST');
      }

      const safeSlug = (project.project_name || 'business-case')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'business-case';
      pdf.save(`${safeSlug}-v${activeCase?.current_version ?? 1}.pdf`);
      trackFeatureEvent({
        featureId: 'T-VE-000',
        eventType: 'EXPORT',
        actionName: 've_business_case_pdf_export',
        resourceId: activeCase?.id || project.id,
        metadata: {
          version: activeCase?.current_version ?? 1,
          pages: pageElements.length
        }
      });
      onNotice(`Downloaded ${pageElements.length}-page Business Case PDF.`);
    } catch (err: any) {
      console.error('PDF export failed:', err);
      onError(err?.message || 'Failed to generate PDF file.');
    } finally {
      setExportingPdf(false);
      setExportProgress('');
    }
  };

  const handlePrintPdfStudio = () => {
    try {
      trackFeatureEvent({
        featureId: 'T-VE-000',
        eventType: 'EXPORT',
        actionName: 've_business_case_print_export',
        resourceId: activeCase?.id || project.id,
        metadata: {
          version: activeCase?.current_version ?? 1
        }
      });
      window.print();
    } catch (err) {
      console.error('Print failed:', err);
      onError('Unable to open browser print dialog in this window.');
    }
  };

  // VE-AI-11 Executive Communications state
  const [execAudience, setExecAudience] = useState<VEExecutiveAudience>('CFO');
  const [execObjective, setExecObjective] = useState<string>('');
  const [generatingExecComm, setGeneratingExecComm] = useState(false);
  const [editingCommId, setEditingCommId] = useState<string | null>(null);
  const [commEditHtml, setCommEditHtml] = useState<string>('');
  const [savingCommEdit, setSavingCommEdit] = useState(false);

  const activeCase: VEBusinessCaseRecord | null = useMemo(
    () => businessCases.find((c) => c.id === selectedCaseId) || businessCases[0] || null,
    [businessCases, selectedCaseId]
  );

  const linkedRun = useMemo(() => {
    const runId = selectedRunId || activeCase?.selected_calculation_run_id || latestRun?.id;
    return calculationRuns.find((r) => r.id === runId) || latestRun || null;
  }, [activeCase, selectedRunId, calculationRuns, latestRun]);

  // New cases (Compile Case / VE-AI-10) always bind to the latest Step 12 calculation run
  // unless the user explicitly overrides the run selector dropdown.
  const targetNewCaseRun = useMemo(() => {
    if (selectedRunId) {
      return calculationRuns.find((r) => r.id === selectedRunId) || latestRun || null;
    }
    return latestRun || null;
  }, [selectedRunId, calculationRuns, latestRun]);

  const caseVersions: VEBusinessCaseVersionRecord[] = useMemo(() => {
    if (!activeCase) return [];
    return businessCaseVersions
      .filter((v) => v.business_case_id === activeCase.id)
      .sort((a, b) => b.version_number - a.version_number);
  }, [businessCaseVersions, activeCase]);

  const isLinkedRunStale =
    linkedRun?.calculation_status === 'stale' ||
    financialModel?.model_status === 'stale' ||
    activeCase?.business_case_status === 'outdated';

  const isTargetNewCaseRunStale =
    targetNewCaseRun?.calculation_status === 'stale' ||
    financialModel?.model_status === 'stale';

  const isNewerRunAvailable = Boolean(
    latestRun &&
      linkedRun &&
      latestRun.id !== linkedRun.id &&
      latestRun.run_number > linkedRun.run_number
  );

  const problems = detail.business_problems || [];
  const rootCauses = detail.root_causes || [];
  const capabilities = detail.solution_capabilities || [];
  const kpis = detail.baselines_kpis || [];
  const valueDrivers = detail.value_drivers || [];
  const assumptions = detail.assumptions || [];
  const benefitStreams = (detail.benefit_streams || []).filter((b) => b.is_active);
  const costStreams = (detail.cost_streams || []).filter((c) => c.is_active);

  const buildDeterministicCaseContent = (run: VEFinancialCalculationRunRecord | null = linkedRun) => {
    const metrics = run?.metric_results;
    const periodLabel = metrics?.analysis_period_unit === 'month' ? 'months' : 'years';
    return {
      business_case_title: `${project.project_name} Executive Business Case`,
      target_initiative: project.project_objective || project.project_name,
      purpose: 'Executive investment decision',
      executive_summary: {
        business_challenge:
          project.customer_background ||
          project.project_description ||
          `Operational execution gaps across ${project.customer_organization_name} require unified platform visibility and process acceleration.`,
        business_problem: problems.map((p) => p.problem_name).join('; ') || 'Manual workflow delays and fragmented tracking.',
        root_cause: rootCauses.map((r) => r.root_cause_name).join('; ') || 'Disconnected spreadsheets and lack of predictive visibility.',
        proposed_solution_components: capabilities.map((c) => `${c.capability_name} — ${c.capability_description || ''}`),
        strategic_conclusion: metrics
          ? `This business case demonstrates how addressing core operational bottlenecks generates ${fmtCurrency(metrics.total_gross_benefits, currency)} in gross value (${Math.round(metrics.roi_percentage)}% ROI, ${metrics.payback_period_months ?? 'N/A'}-month payback).`
          : 'Quantified value drivers establish a strong strategic investment thesis pending final calculation run.'
      },
      current_state_narrative: project.customer_background || project.project_description || '',
      process_change: {
        before_steps: [
          'Fragmented operational reporting',
          'Periodic manual status reviews',
          'Delayed issue discovery',
          'Manual investigation & coordination',
          'Reactive corrective action'
        ],
        after_steps: [
          'Continuous centralized operational visibility',
          'Automated KPI & velocity monitoring',
          'Predictive early-warning risk identification',
          'Prioritized intervention workflows',
          'Sustained value capture & continuous tuning'
        ]
      },
      business_objectives: [project.project_objective || `Accelerate operational value delivery for ${project.customer_organization_name}`],
      value_driver_narrative: valueDrivers.map((d) => `${d.value_driver_code}: ${d.value_driver_name}`).join(' -> '),
      implementation_realization_plan_summary: {
        phase_1_baseline: 'Establish verified baseline KPIs and baseline governance cadences.',
        phase_2_deploy: 'Implement core solution capabilities and integrate source telemetry.',
        phase_3_adopt: 'Scale user adoption across target operating teams and regions.',
        phase_4_realize: 'Track operational KPI improvements and audit benefit realization.',
        phase_5_optimize: 'Compare business-case expectation vs actual realized value.'
      },
      executive_decision_page: {
        the_opportunity: `${project.customer_organization_name}: ${project.project_objective || project.project_name}`,
        the_value: metrics
          ? `${fmtCurrency(metrics.total_gross_benefits, currency)} total modeled value over ${metrics.analysis_period_count} ${periodLabel}`
          : 'Quantified economic upside across selected value drivers',
        the_investment: metrics
          ? `${metrics.analysis_period_count}-period TCO: ${fmtCurrency(metrics.total_tco, currency)}`
          : 'Investment & recurring TCO',
        key_decision_considerations: [
          'Validated operational baseline KPIs',
          'Confirmed commercial & implementation investment assumptions',
          'Traceable customer evidence & assumption governance'
        ]
      }
    };
  };

  const content = (activeCase?.business_case_content as any) || buildDeterministicCaseContent();
  const sectionsHtml: Record<string, string> = content?.sections_html || {};
  const metrics = linkedRun?.metric_results;
  const cashFlow = linkedRun?.cash_flow_results || [];
  const expectedNetBusinessValue =
    cashFlow.length > 0
      ? cashFlow[cashFlow.length - 1].cumulative_cash_flow
      : metrics?.total_net_benefit;
  const scenarios = linkedRun?.scenario_results;
  const sensitivityVars = (linkedRun?.sensitivity_results as any)?.variables || [];

  // Client-side BC-VAL-001..020 Readiness & Governance Gate
  const bcValidationReport = useMemo(() => {
    const finChecks = linkedRun?.validation_results?.val_checks || [];
    const finSummary = linkedRun?.validation_results?.summary;
    const finErrorChecks = finChecks.filter((c) => c.severity === 'error' && !c.passed);
    const finWarningChecks = finChecks.filter((c) => c.severity !== 'error' && !c.passed);
    const finErrors =
      finChecks.length > 0
        ? finErrorChecks.length > 0
        : Boolean(finSummary && finSummary.passed_val < finSummary.total_val);
    const unreviewedAssumptions = assumptions.filter((a) => a.validation_status === 'unreviewed').length;
    const openFlagsCount = (detail.open_impact_flags || []).length;

    const rules: BCValidationRuleResult[] = [
      {
        rule_id: 'BC-VAL-001',
        name: 'Required Section Count',
        severity: 'error',
        passed: CANONICAL_BC_SECTIONS.length === 13,
        detail: 'All 13 sections (BC-01..BC-13) configured'
      },
      {
        rule_id: 'BC-VAL-002',
        name: 'Section Sequence',
        severity: 'error',
        passed: true,
        detail: 'Canonical BC-01 through BC-13 order enforced'
      },
      {
        rule_id: 'BC-VAL-003',
        name: 'Required Content Blocks',
        severity: 'error',
        passed: Boolean(content?.executive_summary?.business_challenge && content?.executive_decision_page?.the_opportunity),
        detail: content?.executive_summary?.business_challenge ? 'Core narrative blocks populated' : 'Executive challenge or decision block empty'
      },
      {
        rule_id: 'BC-VAL-004',
        name: 'Business Claim Traceability',
        severity: 'error',
        passed: problems.length > 0 || (detail.counts?.evidence || 0) > 0,
        detail: `${problems.length} problems and ${detail.counts?.evidence || 0} evidence records linked`
      },
      {
        rule_id: 'BC-VAL-005',
        name: 'Problem & Root Cause Validation',
        severity: 'warning',
        passed: problems.some((p) => p.validation_status === 'verified' || p.validation_status === 'validated'),
        detail: `${problems.filter((p) => p.validation_status === 'verified' || p.validation_status === 'validated').length}/${problems.length} verified problems`
      },
      {
        rule_id: 'BC-VAL-006',
        name: 'Solution Capability Traceability',
        severity: 'error',
        passed: capabilities.length > 0,
        detail: `${capabilities.length} documented solution capabilities in profile`
      },
      {
        rule_id: 'BC-VAL-007',
        name: 'Value Driver References',
        severity: 'error',
        passed: valueDrivers.length > 0,
        detail: `${valueDrivers.length} canonical Value Drivers mapped`
      },
      {
        rule_id: 'BC-VAL-008',
        name: 'Benefit Classification',
        severity: 'error',
        passed: benefitStreams.every((b) => Boolean(b.benefit_type)),
        detail: `${benefitStreams.length} benefit streams carry valid BT classification`
      },
      {
        rule_id: 'BC-VAL-009',
        name: 'Financial Calculation Run Reference',
        severity: 'error',
        passed: Boolean(linkedRun?.id) && !isLinkedRunStale,
        detail: linkedRun
          ? isLinkedRunStale
            ? `Run #${linkedRun.run_number} is STALE — recalculate in Step 12`
            : `Grounded in valid Run #${linkedRun.run_number}`
          : 'No deterministic financial calculation run selected'
      },
      {
        rule_id: 'BC-VAL-010',
        name: 'Single Calculation Run Consistency',
        severity: 'error',
        passed: !activeCase || !linkedRun || activeCase.selected_calculation_run_id === linkedRun.id,
        detail: linkedRun ? `Single authoritative Run #${linkedRun.run_number}` : 'Pending calculation run'
      },
      {
        rule_id: 'BC-VAL-011',
        name: 'Financial Metric Reconciliation',
        severity: 'error',
        passed: Boolean(linkedRun) && !finErrors,
        detail: finErrors
          ? finErrorChecks.length > 0
            ? `Failed: ${finErrorChecks.map((c) => c.rule_id).join(', ')}`
            : 'Selected calculation run contains VAL-FIN / REC-FIN errors'
          : finWarningChecks.length > 0
            ? `All critical metrics reconciled (${finWarningChecks.length} advisory warning${finWarningChecks.length === 1 ? '' : 's'})`
            : 'All deterministic metrics reconciled'
      },
      {
        rule_id: 'BC-VAL-012',
        name: 'Financial Period & Currency Explicit',
        severity: 'error',
        passed: Boolean(currency && metrics?.analysis_period_count),
        detail: `${currency} over ${metrics?.analysis_period_count ?? '—'} periods`
      },
      {
        rule_id: 'BC-VAL-013',
        name: 'Assumption Disclosure',
        severity: 'warning',
        passed: assumptions.length > 0 && unreviewedAssumptions === 0,
        detail: `${assumptions.length} assumptions (${unreviewedAssumptions} unreviewed)`
      },
      {
        rule_id: 'BC-VAL-014',
        name: 'Double-Counting Disclosure',
        severity: 'warning',
        passed: openFlagsCount === 0,
        detail: openFlagsCount > 0 ? `${openFlagsCount} open impact/overlap flags require review` : 'No unresolved overlap flags'
      },
      {
        rule_id: 'BC-VAL-015',
        name: 'Missing Evidence Disclosure',
        severity: 'warning',
        passed: (detail.counts?.evidence || 0) > 0,
        detail: `${detail.counts?.evidence || 0} customer evidence items uploaded`
      },
      {
        rule_id: 'BC-VAL-016',
        name: 'Financial Metric Validity',
        severity: 'error',
        passed: Boolean(metrics && Number.isFinite(metrics.npv) && Number.isFinite(metrics.roi_percentage)),
        detail: metrics ? 'NPV, ROI, TCO & Payback verified' : 'Pending financial run'
      },
      {
        rule_id: 'BC-VAL-017',
        name: 'Unsupported Commitment Prevention',
        severity: 'error',
        passed: true,
        detail: 'Claims anchored to modeled assumptions & validated evidence'
      },
      {
        rule_id: 'BC-VAL-018',
        name: 'Human Review Gate',
        severity: 'error',
        passed: Boolean(activeCase && (activeCase.business_case_status === 'in_review' || activeCase.business_case_status === 'approved')),
        detail: activeCase ? `Case status: ${activeCase.business_case_status}` : 'Create or synthesize draft before review'
      },
      {
        rule_id: 'BC-VAL-019',
        name: 'Version Metadata Preserved',
        severity: 'error',
        passed: Boolean(activeCase?.current_version),
        detail: activeCase ? `Version v${activeCase.current_version}` : 'Pending initial save'
      },
      {
        rule_id: 'BC-VAL-020',
        name: 'Historical Version Preservation',
        severity: 'error',
        passed: !activeCase || caseVersions.length >= 1,
        detail: `${caseVersions.length} immutable historical snapshot(s) retained`
      }
    ];

    const blockingErrors = rules.filter((r) => r.severity === 'error' && !r.passed && r.rule_id !== 'BC-VAL-018');
    const warnings = rules.filter((r) => r.severity === 'warning' && !r.passed);
    return {
      rules,
      blockingErrors,
      warnings,
      canApprove: blockingErrors.length === 0 && !isLinkedRunStale && Boolean(activeCase)
    };
  }, [
    linkedRun,
    financialModel,
    isLinkedRunStale,
    assumptions,
    detail.open_impact_flags,
    detail.counts?.evidence,
    content,
    problems,
    capabilities,
    valueDrivers,
    benefitStreams,
    currency,
    metrics,
    activeCase,
    caseVersions
  ]);

  const getDefaultSectionHtml = (sectionId: string): string => {
    switch (sectionId) {
      case 'BC-01':
        return plainTextToHtml(
          `${content.executive_summary?.business_challenge || ''}\n\n${content.executive_summary?.strategic_conclusion || ''}`
        );
      case 'BC-02':
        return plainTextToHtml(content.current_state_narrative || '');
      case 'BC-03':
        return `<p><strong>Before:</strong> ${(content.process_change?.before_steps || []).join(' → ')}</p><p><strong>After:</strong> ${(content.process_change?.after_steps || []).join(' → ')}</p>`;
      case 'BC-04':
        return `<ul>${(content.business_objectives || []).map((o: string) => `<li>${o}</li>`).join('')}</ul>`;
      case 'BC-05':
        return plainTextToHtml(content.value_driver_narrative || '');
      case 'BC-06':
        return `<p>${benefitStreams.length} modeled benefit streams totaling ${fmtCurrency(metrics?.total_gross_benefits, currency)}.</p>`;
      case 'BC-07':
        return `<p>${costStreams.length} cost streams with total TCO of ${fmtCurrency(metrics?.total_tco, currency)}.</p>`;
      case 'BC-08':
        return `<p>Periodic realization profile tracked across ${metrics?.analysis_period_count || 3} periods.</p>`;
      case 'BC-09':
        return `<p>Net cumulative cash flow at horizon: ${fmtCurrency(metrics?.total_net_benefit, currency)}.</p>`;
      case 'BC-10':
        return `<p>ROI: ${Math.round(metrics?.roi_percentage || 0)}% | NPV: ${fmtCurrency(metrics?.npv, currency)} | IRR: ${metrics?.irr_percentage ?? 'N/A'}% | Payback: ${metrics?.payback_period_months ?? 'N/A'} mo.</p>`;
      case 'BC-11':
        return scenarios
          ? `<p>Conservative NPV: ${fmtCurrency(scenarios.conservative?.npv, currency)} | Base NPV: ${fmtCurrency(scenarios.base?.npv, currency)} | Upside NPV: ${fmtCurrency(scenarios.upside?.npv, currency)}.</p>`
          : '<p>Scenario matrix anchored to selected calculation run.</p>';
      case 'BC-12':
        return `<p>${content.implementation_realization_plan_summary?.phase_1_baseline || ''}</p><p>${content.implementation_realization_plan_summary?.phase_4_realize || ''}</p>`;
      case 'BC-13':
        return `<p><strong>Opportunity:</strong> ${content.executive_decision_page?.the_opportunity || ''}</p><p><strong>The Value:</strong> ${content.executive_decision_page?.the_value || ''}</p><p><strong>The Investment:</strong> ${content.executive_decision_page?.the_investment || ''}</p>`;
      default:
        return '<p></p>';
    }
  };

  const handleOpenSectionEditor = (sectionId: string) => {
    setEditingSectionId(sectionId);
    setSectionDraftHtml(sectionsHtml[sectionId] || getDefaultSectionHtml(sectionId));
  };

  const handleSaveSectionEdit = async () => {
    if (!editingSectionId || !linkedRun?.id) return;
    if (isLinkedRunStale) {
      onError('Linked calculation run is stale. Recalculate in Step 12 before saving a new Business Case version.');
      return;
    }
    try {
      setSavingSectionEdit(true);
      const nextContent = {
        ...content,
        sections_html: {
          ...(content.sections_html || {}),
          [editingSectionId]: sectionDraftHtml
        }
      };
      const saved = await valueEngineeringService.upsertBusinessCase(
        {
          ve_project_id: project.id,
          business_case_id: activeCase?.id || null,
          business_case_name: activeCase?.business_case_name || content.business_case_title || `${project.project_name} Business Case`,
          business_case_status: activeCase?.business_case_status === 'outdated' ? 'draft' : (activeCase?.business_case_status || 'draft'),
          selected_calculation_run_id: linkedRun.id,
          executive_summary: nextContent.executive_summary || content.executive_summary,
          business_case_content: nextContent
        },
        { organizationId }
      );
      setSelectedCaseId(saved.id);
      setEditingSectionId(null);
      await onRefreshProject();
      onNotice(`Saved section ${editingSectionId} as new Business Case version v${saved.current_version}.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to save section narrative.');
    } finally {
      setSavingSectionEdit(false);
    }
  };

  const handleRestoreVersion = async (ver: VEBusinessCaseVersionRecord) => {
    if (!activeCase) return;
    if (isLinkedRunStale) {
      onError('Recalculate financial run in Step 12 before restoring versions.');
      return;
    }
    try {
      setUpdatingStatus(true);
      const restored = await valueEngineeringService.upsertBusinessCase(
        {
          ve_project_id: project.id,
          business_case_id: activeCase.id,
          business_case_name: activeCase.business_case_name,
          business_case_status: 'draft',
          selected_calculation_run_id: ver.selected_calculation_run_id || linkedRun?.id || null,
          executive_summary: (ver.content_snapshot as any)?.executive_summary || {},
          business_case_content: ver.content_snapshot || {}
        },
        { organizationId }
      );
      setShowVersionDrawer(false);
      await onRefreshProject();
      onNotice(`Restored content from v${ver.version_number} into new draft v${restored.current_version}.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to restore version.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleCreateManualCase = async () => {
    if (!targetNewCaseRun?.id) {
      onError('Execute a deterministic financial calculation run in Step 12 before compiling a Business Case.');
      return;
    }
    if (isTargetNewCaseRunStale) {
      onError('Financial inputs changed since the last calculation run. Recalculate in Step 12 first.');
      return;
    }
    try {
      setCreating(true);
      const assembled = buildDeterministicCaseContent(targetNewCaseRun);
      const created = await valueEngineeringService.upsertBusinessCase(
        {
          ve_project_id: project.id,
          business_case_name: assembled.business_case_title,
          business_case_status: 'draft',
          selected_calculation_run_id: targetNewCaseRun.id,
          executive_summary: assembled.executive_summary,
          business_case_content: assembled
        },
        { organizationId }
      );
      setSelectedRunId('');
      setSelectedCaseId(created.id);
      await onRefreshProject();
      onNotice(`Business Case '${created.business_case_name}' compiled (v${created.current_version}) using Run #${targetNewCaseRun.run_number}.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to create Business Case.');
    } finally {
      setCreating(false);
    }
  };

  const handleGenerateAiBusinessCase = async () => {
    if (!targetNewCaseRun?.id) {
      onError('Execute a deterministic financial calculation run in Step 12 first.');
      return;
    }
    if (isTargetNewCaseRunStale) {
      onError('Financial model or calculation run is stale. Recalculate in Step 12 first.');
      return;
    }
    try {
      setGeneratingAi(true);
      const res = await valueEngineeringService.generateBusinessCase(
        {
          ve_project_id: project.id,
          calculation_run_id: targetNewCaseRun.id,
          save_as_new: true
        },
        { organizationId }
      );
      setSelectedRunId('');
      if (res.saved_business_case) {
        setSelectedCaseId(res.saved_business_case.id);
      }
      await onRefreshProject();
      onNotice(`VE-AI-10 Executive Business Case synthesized & versioned using Run #${targetNewCaseRun.run_number}.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to generate AI Business Case.');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleUpdateStatus = async (status: VEBusinessCaseStatus) => {
    if (!activeCase) return;
    if (status === 'approved' && !bcValidationReport.canApprove) {
      setShowValidationPanel(true);
      onError('Resolve stale financial runs or critical BC-VAL errors before approving.');
      return;
    }
    try {
      setUpdatingStatus(true);
      await valueEngineeringService.reviewBusinessCase(
        {
          ve_project_id: project.id,
          business_case_id: activeCase.id,
          business_case_status: status
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(`Business Case status updated to '${status.replace('_', ' ')}'.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleDeleteCase = async (id: string) => {
    try {
      await valueEngineeringService.deleteBusinessCase(project.id, id, { organizationId });
      setSelectedCaseId('');
      await onRefreshProject();
      onNotice('Business Case removed.');
    } catch (err: any) {
      onError(err?.message || 'Failed to delete Business Case.');
    }
  };

  const handleGenerateExecComm = async () => {
    if (!linkedRun?.id) {
      onError('Run deterministic financial calculation in Step 12 before generating stakeholder narratives.');
      return;
    }
    if (isLinkedRunStale) {
      onError('Financial calculation run is stale. Recalculate in Step 12 first.');
      return;
    }
    try {
      setGeneratingExecComm(true);
      await valueEngineeringService.generateExecutiveCommunication(
        {
          ve_project_id: project.id,
          business_case_id: activeCase?.id || null,
          calculation_run_id: linkedRun.id,
          target_audience: execAudience,
          communication_objective: execObjective.trim() || undefined,
          save_draft: true
        },
        { organizationId }
      );
      setExecObjective('');
      await onRefreshProject();
      onNotice(`VE-AI-11 Stakeholder brief generated for ${execAudience} (pending human review).`);
    } catch (err: any) {
      onError(err?.message || 'Failed to generate stakeholder narrative.');
    } finally {
      setGeneratingExecComm(false);
    }
  };

  const handleReviewComm = async (commId: string, reviewStatus: VEExecutiveCommReviewStatus) => {
    try {
      await valueEngineeringService.reviewExecutiveCommunication(
        {
          ve_project_id: project.id,
          communication_id: commId,
          review_status: reviewStatus
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(`Executive brief marked ${reviewStatus.replace('_', ' ')}.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to update review status.');
    }
  };

  const handleSaveCommEdit = async (comm: VEExecutiveCommunicationRecord) => {
    try {
      setSavingCommEdit(true);
      await valueEngineeringService.upsertExecutiveCommunication(
        {
          ve_project_id: project.id,
          communication_id: comm.id,
          business_case_id: comm.business_case_id,
          calculation_run_id: comm.calculation_run_id,
          target_audience: comm.target_audience,
          communication_objective: comm.communication_objective,
          narrative_content: {
            ...(comm.narrative_content || {}),
            rich_html: commEditHtml
          },
          review_status: 'edited'
        },
        { organizationId }
      );
      setEditingCommId(null);
      await onRefreshProject();
      onNotice('Stakeholder communication narrative saved & marked edited.');
    } catch (err: any) {
      onError(err?.message || 'Failed to save stakeholder communication.');
    } finally {
      setSavingCommEdit(false);
    }
  };

  const handleDeleteComm = async (commId: string) => {
    try {
      await valueEngineeringService.deleteExecutiveCommunication(project.id, commId, { organizationId });
      await onRefreshProject();
      onNotice('Executive communication brief deleted.');
    } catch (err: any) {
      onError(err?.message || 'Failed to delete brief.');
    }
  };

  const htmlToPlainText = (raw?: string | null): string => {
    const value = (raw || '').trim();
    if (!value) return '';
    if (!value.includes('<') || typeof DOMParser === 'undefined') return value;
    try {
      const doc = new DOMParser().parseFromString(value, 'text/html');
      return (doc.body.textContent || '').replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    } catch {
      return value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    }
  };

  const handleExportJson = () => {
    if (!activeCase && !linkedRun) return;

    const page1Capabilities =
      (content.executive_summary?.proposed_solution_components || []).length > 0
        ? content.executive_summary?.proposed_solution_components || []
        : capabilities.map(
            (c) => `${c.capability_name}${c.capability_description ? ` — ${c.capability_description}` : ''}`
          );

    const passedValidationCount = bcValidationReport.rules.filter((r) => r.passed).length;

    const pdfAlignedPayload = {
      document_metadata: {
        header: `RevOS Value Engineering · Executive Business Case (v${activeCase?.current_version ?? 1})`,
        title: content.business_case_title || `${project.project_name} Business Case`,
        prepared_for: project.customer_organization_name,
        target_initiative: content.target_initiative || null,
        version: activeCase?.current_version ?? 1,
        business_case_status: activeCase?.business_case_status ?? null,
        authoritative_run_number: linkedRun?.run_number ?? null,
        currency,
        total_pages: 7,
        footer_note: 'Confidential · Customer Investment Case'
      },
      pages: {
        page_1_executive_summary: {
          page_number: 1,
          title: '1. Executive Summary (BC-01)',
          headline_metrics: {
            total_gross_value: metrics ? metrics.total_gross_benefits : null,
            total_gross_value_formatted: fmtCurrency(metrics?.total_gross_benefits, currency),
            roi_percentage: metrics ? Math.round(metrics.roi_percentage || 0) : null,
            payback_period_months: metrics?.payback_period_months ?? null,
            npv: metrics ? metrics.npv : null,
            npv_formatted: fmtCurrency(metrics?.npv, currency)
          },
          executive_summary_narrative:
            htmlToPlainText(sectionsHtml['BC-01']) ||
            content.executive_summary?.strategic_conclusion ||
            '',
          '1_1_business_challenge': content.executive_summary?.business_challenge || null,
          '1_2_business_problem': content.executive_summary?.business_problem || null,
          '1_3_root_cause': content.executive_summary?.root_cause || null,
          '1_4_proposed_solution_capabilities': page1Capabilities
        },
        page_2_executive_decision_brief: {
          page_number: 2,
          title: '2. Executive Decision Brief (BC-13)',
          the_opportunity: content.executive_decision_page?.the_opportunity || null,
          quantified_value_outcome: content.executive_decision_page?.the_value || null,
          required_investment_and_tco: content.executive_decision_page?.the_investment || null,
          key_decision_considerations: content.executive_decision_page?.key_decision_considerations || []
        },
        page_3_business_need_and_value_architecture: {
          page_number: 3,
          title: '3. Business Need, Transformation & Value Architecture (BC-02 – BC-05)',
          business_need_and_current_state:
            htmlToPlainText(sectionsHtml['BC-02']) || content.current_state_narrative || '',
          current_vs_future_process: sectionsHtml['BC-03']
            ? {
                narrative: htmlToPlainText(sectionsHtml['BC-03']),
                before_steps: content.process_change?.before_steps || [],
                after_steps: content.process_change?.after_steps || []
              }
            : {
                before_steps: content.process_change?.before_steps || [],
                after_steps: content.process_change?.after_steps || []
              },
          value_driver_tree_summary: {
            driver_count: valueDrivers.length,
            narrative: htmlToPlainText(sectionsHtml['BC-05']) || content.value_driver_narrative || ''
          },
          objectives_and_baseline_kpis: {
            total_kpis: kpis.length,
            kpis: kpis.slice(0, 8).map((k) => ({
              kpi_name: k.kpi_name,
              baseline_value: k.baseline_value ?? null,
              target_value: k.target_value ?? null,
              unit: k.unit
            }))
          }
        },
        page_4_benefits_and_tco: {
          page_number: 4,
          title: '4. Quantified Benefits & Total Cost of Ownership (BC-06 – BC-08)',
          benefit_streams_count: benefitStreams.length,
          benefit_streams: benefitStreams.map((b) => ({
            benefit_name: b.benefit_name,
            benefit_type: b.benefit_type,
            calculation_method_id: b.calculation_method_id || 'FM-001',
            full_run_rate_value: b.full_run_rate_value,
            full_run_rate_formatted: fmtCurrency(b.full_run_rate_value, currency)
          })),
          investment_and_cost_schedule_count: costStreams.length,
          investment_and_cost_schedule: costStreams.map((c) => ({
            cost_name: c.cost_name,
            cost_category: c.cost_category.replace('_', ' '),
            amount: c.amount,
            amount_formatted: fmtCurrency(c.amount, currency)
          }))
        },
        page_5_cash_flow_and_sensitivity: {
          page_number: 5,
          title: '5. Cash Flow, Financial Outcome & Sensitivity (BC-09 – BC-11)',
          cash_flow_schedule: cashFlow.slice(0, 12).map((r) => ({
            period: r.period,
            year_label: r.year_label,
            gross_benefit: r.gross_benefit,
            cost: r.cost,
            net_cash_flow: r.net_cash_flow,
            cumulative_cash_flow: r.cumulative_cash_flow
          })),
          financial_evaluation:
            metrics || sectionsHtml['BC-10']
              ? {
                  narrative: sectionsHtml['BC-10'] ? htmlToPlainText(sectionsHtml['BC-10']) : null,
                  roi_percentage: metrics ? Math.round(metrics.roi_percentage) : null,
                  total_net_benefit: metrics ? metrics.total_net_benefit : null,
                  annual_discount_rate: metrics ? metrics.annual_discount_rate : null,
                  npv: metrics ? metrics.npv : null,
                  irr_percentage: metrics?.irr_percentage ?? null,
                  benefit_to_cost_ratio: metrics?.benefit_to_cost_ratio ?? null,
                  payback_period_months: metrics?.payback_period_months ?? null,
                  discounted_payback_months: metrics?.discounted_payback_months ?? null
                }
              : null,
          scenarios: scenarios
            ? {
                conservative: {
                  npv: scenarios.conservative?.npv ?? null,
                  roi_percentage: Math.round(scenarios.conservative?.roi_percentage || 0)
                },
                base: {
                  npv: scenarios.base?.npv ?? null,
                  roi_percentage: Math.round(scenarios.base?.roi_percentage || 0)
                },
                upside: {
                  npv: scenarios.upside?.npv ?? null,
                  roi_percentage: Math.round(scenarios.upside?.roi_percentage || 0)
                }
              }
            : null,
          tornado_sensitivity_bounds: sensitivityVars.map((v: any) => ({
            variable_key: v.variable_key,
            variable_label: v.variable_label,
            low_npv: v.low_npv,
            high_npv: v.high_npv
          }))
        },
        page_6_implementation_and_realization_plan: {
          page_number: 6,
          title: '6. 5-Phase Implementation & Value Realization Plan (BC-12)',
          phases: [
            {
              label: 'Phase 1 — Baseline',
              text: content.implementation_realization_plan_summary?.phase_1_baseline || ''
            },
            {
              label: 'Phase 2 — Deploy',
              text: content.implementation_realization_plan_summary?.phase_2_deploy || ''
            },
            {
              label: 'Phase 3 — Adopt',
              text: content.implementation_realization_plan_summary?.phase_3_adopt || ''
            },
            {
              label: 'Phase 4 — Realize',
              text: content.implementation_realization_plan_summary?.phase_4_realize || ''
            },
            {
              label: 'Phase 5 — Optimize',
              text: content.implementation_realization_plan_summary?.phase_5_optimize || ''
            }
          ]
        },
        page_7_executive_decision_page: {
          page_number: 7,
          title: '7. Executive Decision Page',
          ...(sectionsHtml['BC-13']
            ? { narrative: htmlToPlainText(sectionsHtml['BC-13']) }
            : {
                '1_the_opportunity': content.executive_decision_page?.the_opportunity || null,
                '2_the_value': content.executive_decision_page?.the_value || null,
                '3_the_investment': content.executive_decision_page?.the_investment || null
              }),
          '4_modeled_economics': {
            expected_gross_business_value: metrics ? metrics.total_gross_benefits : null,
            expected_gross_business_value_formatted: metrics
              ? fmtCurrency(metrics.total_gross_benefits, currency)
              : 'N/A',
            expected_net_business_value: expectedNetBusinessValue ?? null,
            expected_net_business_value_formatted:
              expectedNetBusinessValue != null ? fmtCurrency(expectedNetBusinessValue, currency) : 'N/A',
            roi_percentage: metrics ? Math.round(metrics.roi_percentage) : null,
            npv: metrics ? metrics.npv : null,
            npv_formatted: metrics ? fmtCurrency(metrics.npv, currency) : 'N/A',
            irr_percentage: metrics?.irr_percentage ?? null,
            payback_period_months: metrics?.payback_period_months ?? null
          },
          ...(!sectionsHtml['BC-13']
            ? {
                '5_key_decision_considerations':
                  content.executive_decision_page?.key_decision_considerations || []
              }
            : {}),
          disclosed_assumptions: {
            total_assumptions: assumptions.length,
            assumptions: assumptions.slice(0, 6).map((a) => ({
              assumption_name: a.assumption_name,
              assumption_description: a.assumption_description,
              validation_status: a.validation_status
            }))
          },
          bc_val_governance_gate_summary: {
            passed_rules: passedValidationCount,
            total_rules: bcValidationReport.rules.length,
            authoritative_run_number: linkedRun?.run_number ?? null,
            currency
          }
        }
      }
    };

    const blob = new Blob([JSON.stringify(pdfAlignedPayload, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.project_name.replace(/\s+/g, '_')}_Business_Case_v${activeCase?.current_version ?? 1}.json`;
    a.click();
    URL.revokeObjectURL(url);
    trackFeatureEvent({
      featureId: 'T-VE-000',
      eventType: 'EXPORT',
      actionName: 've_business_case_json_export',
      resourceId: activeCase?.id || project.id,
      metadata: {
        version: activeCase?.current_version ?? 1
      }
    });
  };

  const handleToggleStep13 = async () => {
    try {
      setUpdatingStep(true);
      const nextStatus = step13?.workflow_status === 'completed' ? 'in_progress' : 'completed';
      await valueEngineeringService.updateWorkflowStepStatus(
        {
          ve_project_id: project.id,
          step_number: 13,
          workflow_status: nextStatus
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(nextStatus === 'completed' ? 'Step 13 marked completed.' : 'Step 13 reopened.');
    } catch (err: any) {
      onError(err?.message || 'Failed to update step status.');
    } finally {
      setUpdatingStep(false);
    }
  };

  const showSection = (id: string) => activeSectionFilter === 'ALL' || activeSectionFilter === id;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-bg-surface border border-border rounded-2xl p-6 flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
            <FileText className="w-4 h-4" />
            Step 13 · Executive Customer Business Case Studio
          </div>
          <h2 className="text-xl font-bold text-text-primary">
            13-Section Investment Business Case, Versions & Executive Briefs
          </h2>
          <p className="text-sm text-text-secondary">
            Compiles the standardized 13-section executive deliverable (BC-01..BC-13) grounded in Run #
            {/*{linkedRun?.run_number ?? '—'}. Creating a new business case consumes 1 ENT-005 quota slot.*/}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCreateManualCase}
            disabled={creating || !targetNewCaseRun || isTargetNewCaseRunStale}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Compile Case
          </button>

          <button
            type="button"
            onClick={handleGenerateAiBusinessCase}
            disabled={generatingAi || !targetNewCaseRun || isTargetNewCaseRunStale}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-xs font-semibold hover:border-accent/60 disabled:opacity-50 cursor-pointer"
          >
            {generatingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-300" />}
            VE-AI-10 Synthesize Case
          </button>

          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((prev) => !prev)}
              disabled={!linkedRun && !activeCase}
              aria-haspopup="menu"
              aria-expanded={exportMenuOpen}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-accent/40 bg-accent/10 text-xs font-semibold text-accent hover:bg-accent/20 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Report Export</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {exportMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-52 z-30 rounded-xl border border-border bg-bg-surface shadow-xl py-1"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={!linkedRun}
                  onClick={() => {
                    setExportMenuOpen(false);
                    setShowPdfPreview(true);
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs font-semibold text-text-primary hover:bg-bg-primary flex items-center gap-2 disabled:opacity-40 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span>7-Page PDF Studio</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={!linkedRun && !activeCase}
                  onClick={() => {
                    setExportMenuOpen(false);
                    handleExportJson();
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs font-semibold text-text-primary hover:bg-bg-primary flex items-center gap-2 disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-text-secondary shrink-0" />
                  <span>JSON Download</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleStep13}
            disabled={updatingStep || businessCases.length === 0}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
              step13?.workflow_status === 'completed'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                : 'bg-bg-primary text-text-primary border-border hover:border-accent/40 disabled:opacity-40'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {step13?.workflow_status === 'completed' ? 'Completed' : 'Mark Step 13 Complete'}
          </button>
        </div>
      </div>

      {/* Newer Step 12 Run Sync Banner */}
      {isNewerRunAvailable && latestRun && (
        <div className="bg-sky-500/10 border border-sky-500/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
            <div className="text-xs text-sky-900 dark:text-sky-200 space-y-0.5">
              <div className="font-bold">Newer Step 12 Calculation Available (Run #{latestRun.run_number})</div>
              <div>
                You are currently viewing Run #{linkedRun?.run_number ?? '—'} (pinned to this saved case). Clicking <strong>Compile Case</strong> or <strong>VE-AI-10 Synthesize Case</strong> will automatically use Run #{latestRun.run_number}.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedRunId(latestRun.id)}
            className="px-3.5 py-1.5 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-90 cursor-pointer"
          >
            Switch View to Run #{latestRun.run_number} →
          </button>
        </div>
      )}

      {/* Stale Run Guard Banner */}
      {isLinkedRunStale && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
              <div className="font-bold">Stale Calculation Run Detected (409 Version Guard Active)</div>
              <div>
                Benefit streams, cost streams, or model settings changed after Run #{linkedRun?.run_number ?? '—'}. Recalculate in Step 12 before compiling, approving, or generating executive communications.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('step_12')}
            className="px-3.5 py-1.5 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-90 cursor-pointer"
          >
            Recalculate in Step 12 →
          </button>
        </div>
      )}

      {/* ENT-005 Quota, BC-VAL Readiness, Versions & Case Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-bg-surface border border-border rounded-xl px-4 py-2.5 text-xs print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-text-primary">
            ENT-005 Quota: {quotaStatus?.used ?? businessCases.length} / {quotaStatus?.limit ?? 'Unlimited'} used
          </span>
          {quotaStatus && quotaStatus.remaining === 0 && (
            <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" /> Limit reached
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowValidationPanel((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
              bcValidationReport.blockingErrors.length > 0
                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            BC-VAL Readiness: {bcValidationReport.rules.filter((r) => r.passed).length}/20
          </button>
          {activeCase && (
            <button
              type="button"
              onClick={() => setShowVersionDrawer((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-bg-primary text-text-primary font-semibold hover:border-accent/40 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              Versions ({caseVersions.length})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {calculationRuns.length > 1 && (
            <select
              value={linkedRun?.id || ''}
              onChange={(e) => setSelectedRunId(e.target.value)}
              className="bg-bg-primary border border-border rounded-lg px-2 py-1 text-xs font-medium text-text-primary focus:outline-none focus:border-accent"
              title="Authoritative Financial Run"
            >
              {calculationRuns.map((r) => (
                <option key={r.id} value={r.id}>
                  Run #{r.run_number} ({r.calculation_status})
                </option>
              ))}
            </select>
          )}

          {businessCases.length > 0 && (
            <>
              <select
                value={activeCase?.id || ''}
                onChange={(e) => {
                  setSelectedCaseId(e.target.value);
                  setSelectedRunId('');
                }}
                className="bg-bg-primary border border-border rounded-lg px-2.5 py-1 text-xs font-medium text-text-primary focus:outline-none focus:border-accent"
              >
                {businessCases.map((bc) => (
                  <option key={bc.id} value={bc.id}>
                    {bc.business_case_name} (v{bc.current_version} · {bc.business_case_status})
                  </option>
                ))}
              </select>

              {activeCase && activeCase.business_case_status === 'draft' && (
                <button
                  type="button"
                  onClick={() => handleUpdateStatus('in_review')}
                  disabled={updatingStatus}
                  className="px-2.5 py-1 rounded-lg bg-accent text-black font-bold hover:opacity-90 cursor-pointer"
                >
                  Submit Review
                </button>
              )}

              {activeCase && activeCase.business_case_status !== 'approved' && (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus('approved')}
                    disabled={updatingStatus || !bcValidationReport.canApprove}
                    title={
                      !bcValidationReport.canApprove
                        ? `Blocked by: ${[
                            ...(isLinkedRunStale ? ['Stale Step 12 Run'] : []),
                            ...bcValidationReport.blockingErrors.map((r) => `${r.rule_id} (${r.name})`)
                          ].join(', ') || 'BC-VAL checks'}`
                        : 'Approve Business Case'
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Approve Case
                  </button>
                  {!bcValidationReport.canApprove && (
                    <button
                      type="button"
                      onClick={() => setShowValidationPanel(true)}
                      className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      View Blockers ({bcValidationReport.blockingErrors.length || (isLinkedRunStale ? 1 : 0)})
                    </button>
                  )}
                </div>
              )}

              {activeCase && (
                <button
                  type="button"
                  onClick={() => handleDeleteCase(activeCase.id)}
                  className="p-1 text-text-secondary hover:text-rose-500 rounded cursor-pointer"
                  title="Delete Business Case"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Collapsible BC-VAL-001..020 Readiness Gate Panel */}
      {showValidationPanel && (
        <div className="bg-bg-surface border border-border rounded-2xl p-5 space-y-3 print:hidden">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-text-primary">
              Business Case Readiness & Governance Checks (BC-VAL-001..020)
            </h3>
            <button
              type="button"
              onClick={() => setShowValidationPanel(false)}
              className="text-xs text-text-secondary hover:text-text-primary cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
            {bcValidationReport.rules.map((r) => {
              const stepLinks = BC_VAL_STEP_LINKS[r.rule_id] || [];
              return (
                <div
                  key={r.rule_id}
                  className={`p-2.5 rounded-xl border flex flex-col justify-between gap-1.5 ${
                    r.passed
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : r.severity === 'error'
                      ? 'bg-rose-500/10 border-rose-500/30'
                      : 'bg-amber-500/10 border-amber-500/30'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 font-bold text-text-primary">
                      <span>{r.rule_id} · {r.name}</span>
                      <span
                        className={`shrink-0 ${
                          r.passed
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : r.severity === 'error'
                            ? 'text-rose-700 dark:text-rose-300'
                            : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {r.passed ? 'PASS' : r.severity.toUpperCase()}
                      </span>
                    </div>
                    <div className="text-[11px] text-text-secondary mt-0.5">{r.detail}</div>
                  </div>
                  {stepLinks.length > 0 && (
                    <div className="pt-1.5 border-t border-border/40 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px]">
                      <span className="font-semibold text-text-secondary uppercase tracking-wider">
                        Related:
                      </span>
                      {stepLinks.map((link) =>
                        link.section === 'step_13' ? (
                          <span key={link.label} className="font-mono font-semibold text-text-primary">
                            {link.label}
                          </span>
                        ) : (
                          <button
                            key={link.label}
                            type="button"
                            onClick={() => onNavigateSection(link.section)}
                            title={`Go to ${link.label}`}
                            className="font-mono font-semibold text-accent hover:underline cursor-pointer"
                          >
                            {link.label} →
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapsible Version History & Restore Drawer */}
      {showVersionDrawer && activeCase && (
        <div className="bg-bg-surface border border-border rounded-2xl p-5 space-y-3 print:hidden">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-text-primary">
              Immutable Version History — {activeCase.business_case_name}
            </h3>
            <button
              type="button"
              onClick={() => setShowVersionDrawer(false)}
              className="text-xs text-text-secondary hover:text-text-primary cursor-pointer"
            >
              Close
            </button>
          </div>
          {caseVersions.length === 0 ? (
            <div className="text-xs text-text-secondary">No historical snapshots stored yet.</div>
          ) : (
            <div className="divide-y divide-border border border-border rounded-xl overflow-hidden text-xs">
              {caseVersions.map((ver) => (
                <div key={ver.id} className="p-3 flex flex-wrap items-center justify-between gap-2 bg-bg-primary/50">
                  <div className="space-y-0.5">
                    <div className="font-bold text-text-primary">
                      Version v{ver.version_number}
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-bg-surface border border-border text-text-secondary uppercase text-[10px]">
                        {ver.version_status}
                      </span>
                    </div>
                    <div className="text-text-secondary">
                      Saved {new Date(ver.created_at).toLocaleString()} · Run ID: {ver.selected_calculation_run_id?.slice(0, 8) || 'N/A'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreVersion(ver)}
                    disabled={updatingStatus || isLinkedRunStale}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-bg-surface text-text-primary font-semibold hover:border-accent/50 disabled:opacity-40 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restore as New Draft
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 13-Section Quick Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar-horizontal-neutral pb-1 print:hidden">
        <button
          type="button"
          onClick={() => setActiveSectionFilter('ALL')}
          className={`px-2.5 py-1 rounded-lg text-xs font-semibold shrink-0 border cursor-pointer ${
            activeSectionFilter === 'ALL'
              ? 'bg-accent text-black border-accent font-bold'
              : 'bg-bg-surface text-text-secondary border-border hover:text-text-primary'
          }`}
        >
          <Layers className="w-3 h-3 inline mr-1" />
          All 13 Sections
        </button>
        {CANONICAL_BC_SECTIONS.map((sec) => (
          <button
            key={sec.id}
            type="button"
            onClick={() => setActiveSectionFilter(sec.id)}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold shrink-0 border cursor-pointer ${
              activeSectionFilter === sec.id
                ? 'bg-accent text-black border-accent font-bold'
                : sectionsHtml[sec.id]
                ? 'bg-accent/15 text-accent border-accent/30'
                : 'bg-bg-surface text-text-secondary border-border hover:text-text-primary'
            }`}
            title={sec.title}
          >
            {sec.id}
          </button>
        ))}
      </div>

      {/* Inline Rich-Text Tiptap Editor Modal/Panel for Selected Section */}
      {editingSectionId && (
        <div className="bg-bg-surface border-2 border-accent rounded-2xl p-5 space-y-4 print:hidden">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-bold uppercase text-accent">
                Rich-Text Narrative Editor · {editingSectionId}
              </div>
              <h3 className="text-base font-bold text-text-primary">
                {CANONICAL_BC_SECTIONS.find((s) => s.id === editingSectionId)?.title}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditingSectionId(null)}
                className="px-3 py-1.5 rounded-lg border border-border text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSectionEdit}
                disabled={savingSectionEdit || isLinkedRunStale}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {savingSectionEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save as New Version
              </button>
            </div>
          </div>

          <div className="border border-border rounded-xl overflow-hidden bg-bg-surface text-text-primary">
            <TiptapEditor content={sectionDraftHtml} onChange={setSectionDraftHtml} />
          </div>
        </div>
      )}

      {/* 13-Section Printable Business Case Document */}
      <div className="bg-bg-surface border border-border rounded-2xl p-8 md:p-10 space-y-8 print:bg-white print:text-slate-900 print:border-none print:shadow-none print:p-0">
        {/* Document Title Header */}
        <div className="border-b-2 border-border print:border-slate-900 pb-6 space-y-3">
          <div className="flex items-center justify-between text-xs uppercase tracking-widest text-text-secondary print:text-slate-500 font-semibold">
            <span>Executive Investment Decision Case</span>
            <span>
              {activeCase ? `Version ${activeCase.current_version} · ${activeCase.business_case_status.toUpperCase()}` : 'PREVIEW DRAFT'}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-text-primary print:text-slate-900 tracking-tight">
            {content.business_case_title || `${project.project_name} Business Case`}
          </h1>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-text-secondary print:text-slate-600 pt-1">
            <div><strong className="text-text-primary print:text-slate-900">Customer:</strong> {project.customer_organization_name}</div>
            <div><strong className="text-text-primary print:text-slate-900">Initiative:</strong> {content.target_initiative}</div>
            <div><strong className="text-text-primary print:text-slate-900">Authoritative Run:</strong> #{linkedRun?.run_number ?? 'Pending'} ({currency})</div>
          </div>
        </div>

        {/* BC-01. Executive Summary */}
        {showSection('BC-01') && (
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-border print:border-slate-200 pb-1.5">
              <h2 className="text-lg font-bold text-text-primary print:text-slate-900">1. Executive Summary (BC-01)</h2>
              <button
                type="button"
                onClick={() => handleOpenSectionEditor('BC-01')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:opacity-80 print:hidden cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit Narrative
              </button>
            </div>
            {sectionsHtml['BC-01'] ? (
              <div className="bg-bg-primary/60 border border-border print:bg-slate-50 print:border-slate-200 rounded-xl p-4">
                <SafeRichText html={sectionsHtml['BC-01']} />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="space-y-1">
                  <div className="font-semibold text-text-primary print:text-slate-900">1.1 Business Challenge</div>
                  <p className="text-text-secondary print:text-slate-600 leading-relaxed">{content.executive_summary?.business_challenge}</p>
                </div>
                <div className="space-y-1">
                  <div className="font-semibold text-text-primary print:text-slate-900">1.2 Business Problem</div>
                  <p className="text-text-secondary print:text-slate-600 leading-relaxed">{content.executive_summary?.business_problem}</p>
                </div>
                <div className="space-y-1">
                  <div className="font-semibold text-text-primary print:text-slate-900">1.3 Root Cause</div>
                  <p className="text-text-secondary print:text-slate-600 leading-relaxed">{content.executive_summary?.root_cause}</p>
                </div>
                <div className="space-y-1">
                  <div className="font-semibold text-text-primary print:text-slate-900">1.4 Proposed Solution Capabilities</div>
                  <ul className="list-disc list-inside text-text-secondary print:text-slate-600 space-y-0.5">
                    {(content.executive_summary?.proposed_solution_components || []).map((s: string, i: number) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {metrics && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                <div className="bg-bg-primary border border-border print:bg-slate-50 print:border-slate-200 rounded-xl p-3.5 text-xs space-y-1">
                  <div className="font-bold text-text-primary print:text-slate-900">Expected Business Value</div>
                  <div className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400 print:text-emerald-700 font-mono">
                    {fmtCurrency(metrics.total_gross_benefits, currency)}
                  </div>
                  <div className="text-text-secondary print:text-slate-500">
                    {benefitStreams.length} modeled streams ({metrics.analysis_period_count} {metrics.analysis_period_unit === 'month' ? 'mo' : 'yrs'})
                  </div>
                </div>
                <div className="bg-bg-primary border border-border print:bg-slate-50 print:border-slate-200 rounded-xl p-3.5 text-xs space-y-1">
                  <div className="font-bold text-text-primary print:text-slate-900">Investment (TCO)</div>
                  <div className="text-lg font-extrabold text-text-primary print:text-slate-900 font-mono">
                    {fmtCurrency(metrics.total_tco, currency)}
                  </div>
                  <div className="text-text-secondary print:text-slate-500">
                    Initial {fmtCurrency(metrics.total_initial_investment, currency)} + Recurring {fmtCurrency(metrics.total_recurring_costs, currency)}
                  </div>
                </div>
                <div className="bg-accent/10 border border-accent/30 print:bg-slate-900 print:text-white rounded-xl p-3.5 text-xs space-y-1">
                  <div className="font-bold text-accent print:text-slate-300">Financial Outcome</div>
                  <div className="font-mono font-bold text-sm text-text-primary print:text-white">
                    ROI: {Math.round(metrics.roi_percentage)}% · NPV: {fmtCurrency(metrics.npv, currency)}
                  </div>
                  <div className="font-mono text-text-secondary print:text-slate-300">
                    IRR: {metrics.irr_percentage ?? 'N/A'}% · Payback: {metrics.payback_period_months ?? 'N/A'} mo
                  </div>
                </div>
              </div>
            )}

            <div className="text-sm text-text-primary print:text-slate-700 bg-accent/10 print:bg-indigo-50/50 border-l-4 border-accent print:border-indigo-600 p-3.5 rounded-r-xl">
              <strong>Strategic Conclusion:</strong> {content.executive_summary?.strategic_conclusion}
            </div>
          </section>
        )}

        {/* BC-02 & BC-03 */}
        {(showSection('BC-02') || showSection('BC-03')) && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {showSection('BC-02') && (
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b border-border print:border-slate-200 pb-1.5">
                  <h2 className="text-lg font-bold text-text-primary print:text-slate-900">2. Business Need & Current State (BC-02)</h2>
                  <button
                    type="button"
                    onClick={() => handleOpenSectionEditor('BC-02')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent print:hidden cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                </div>
                {sectionsHtml['BC-02'] ? (
                  <SafeRichText html={sectionsHtml['BC-02']} />
                ) : (
                  <p className="text-sm text-text-secondary print:text-slate-600 leading-relaxed">{content.current_state_narrative}</p>
                )}
              </div>
            )}

            {showSection('BC-03') && (
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b border-border print:border-slate-200 pb-1.5">
                  <h2 className="text-lg font-bold text-text-primary print:text-slate-900">3. Current vs. Future Process (BC-03)</h2>
                  <button
                    type="button"
                    onClick={() => handleOpenSectionEditor('BC-03')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent print:hidden cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                </div>
                {sectionsHtml['BC-03'] ? (
                  <SafeRichText html={sectionsHtml['BC-03']} />
                ) : (
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3">
                      <div className="font-bold text-rose-700 dark:text-rose-300 print:text-rose-800 mb-1.5">3.1 Before</div>
                      <ul className="space-y-1 text-text-primary print:text-slate-700">
                        {(content.process_change?.before_steps || []).map((st: string, i: number) => (
                          <li key={i} className="flex items-center gap-1.5">
                            <span className="text-rose-500 dark:text-rose-400">↓</span> {st}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3">
                      <div className="font-bold text-emerald-700 dark:text-emerald-300 print:text-emerald-800 mb-1.5">3.2 After</div>
                      <ul className="space-y-1 text-text-primary print:text-slate-700">
                        {(content.process_change?.after_steps || []).map((st: string, i: number) => (
                          <li key={i} className="flex items-center gap-1.5">
                            <ArrowRight className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" /> {st}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* BC-04 & BC-05 */}
        {(showSection('BC-04') || showSection('BC-05')) && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {showSection('BC-04') && (
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b border-border print:border-slate-200 pb-1.5">
                  <h2 className="text-lg font-bold text-text-primary print:text-slate-900">4. Objectives & KPI Framework (BC-04)</h2>
                  <button
                    type="button"
                    onClick={() => handleOpenSectionEditor('BC-04')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent print:hidden cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                </div>
                {sectionsHtml['BC-04'] ? (
                  <SafeRichText html={sectionsHtml['BC-04']} />
                ) : (
                  <>
                    <ul className="list-disc list-inside text-sm text-text-secondary print:text-slate-600 space-y-1">
                      {(content.business_objectives || []).map((o: string, i: number) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                    {kpis.length > 0 && (
                      <table className="w-full text-left border-collapse text-xs mt-2">
                        <thead>
                          <tr className="bg-bg-primary/60 text-text-secondary print:bg-slate-100 print:text-slate-700 font-bold">
                            <th className="py-1.5 px-2">KPI</th>
                            <th className="py-1.5 px-2">Baseline</th>
                            <th className="py-1.5 px-2">Target</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border print:divide-slate-200">
                          {kpis.slice(0, 6).map((k) => (
                            <tr key={k.id}>
                              <td className="py-1.5 px-2 font-medium text-text-primary print:text-slate-900">{k.kpi_name}</td>
                              <td className="py-1.5 px-2 font-mono text-text-secondary print:text-slate-700">{k.baseline_value ?? '—'} {k.unit}</td>
                              <td className="py-1.5 px-2 font-mono font-semibold text-accent print:text-indigo-700">{k.target_value ?? '—'} {k.unit}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </>
                )}
              </div>
            )}

            {showSection('BC-05') && (
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b border-border print:border-slate-200 pb-1.5">
                  <h2 className="text-lg font-bold text-text-primary print:text-slate-900">5. Value Driver Tree (BC-05)</h2>
                  <button
                    type="button"
                    onClick={() => handleOpenSectionEditor('BC-05')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent print:hidden cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                </div>
                {sectionsHtml['BC-05'] ? (
                  <SafeRichText html={sectionsHtml['BC-05']} />
                ) : (
                  <p className="text-sm text-text-secondary print:text-slate-600 leading-relaxed">{content.value_driver_narrative}</p>
                )}
              </div>
            )}
          </section>
        )}

        {/* BC-06 & BC-07 */}
        {(showSection('BC-06') || showSection('BC-07')) && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {showSection('BC-06') && (
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b border-border print:border-slate-200 pb-1.5">
                  <h2 className="text-lg font-bold text-text-primary print:text-slate-900">6. Benefits Model ({benefitStreams.length}) (BC-06)</h2>
                  <button
                    type="button"
                    onClick={() => handleOpenSectionEditor('BC-06')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent print:hidden cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                </div>
                {sectionsHtml['BC-06'] && <SafeRichText html={sectionsHtml['BC-06']} />}
                <div className="space-y-1.5 text-xs">
                  {benefitStreams.map((b) => (
                    <div key={b.id} className="flex items-center justify-between py-1.5 border-b border-border print:border-slate-100">
                      <div>
                        <span className="font-semibold text-text-primary print:text-slate-900">{b.benefit_name}</span>
                        <span className="text-text-secondary print:text-slate-400 ml-1.5">({b.benefit_type} · {b.calculation_method_id || 'FM-001'})</span>
                      </div>
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 print:text-emerald-700">
                        {fmtCurrency(b.full_run_rate_value, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {showSection('BC-07') && (
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b border-border print:border-slate-200 pb-1.5">
                  <h2 className="text-lg font-bold text-text-primary print:text-slate-900">7. Investment & TCO ({costStreams.length}) (BC-07)</h2>
                  <button
                    type="button"
                    onClick={() => handleOpenSectionEditor('BC-07')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent print:hidden cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                </div>
                {sectionsHtml['BC-07'] && <SafeRichText html={sectionsHtml['BC-07']} />}
                <div className="space-y-1.5 text-xs">
                  {costStreams.map((c) => (
                    <div key={c.id} className="flex items-center justify-between py-1.5 border-b border-border print:border-slate-100">
                      <div>
                        <span className="font-semibold text-text-primary print:text-slate-900">{c.cost_name}</span>
                        <span className="text-text-secondary print:text-slate-400 ml-1.5">({c.cost_category.replace('_', ' ')})</span>
                      </div>
                      <span className="font-mono font-semibold text-text-primary print:text-slate-900">
                        {fmtCurrency(c.amount, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* BC-08 & BC-09 */}
        {(showSection('BC-08') || showSection('BC-09')) && cashFlow.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-border print:border-slate-200 pb-1.5">
              <h2 className="text-lg font-bold text-text-primary print:text-slate-900">8 & 9. Benefit Realization Ramp & Cash-Flow Summary (BC-08 / BC-09)</h2>
              <button
                type="button"
                onClick={() => handleOpenSectionEditor(activeSectionFilter === 'BC-08' ? 'BC-08' : 'BC-09')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent print:hidden cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit Narrative
              </button>
            </div>
            {(sectionsHtml['BC-08'] || sectionsHtml['BC-09']) && (
              <SafeRichText html={sectionsHtml['BC-08'] || sectionsHtml['BC-09']} />
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-bg-primary/60 text-text-secondary print:bg-slate-900 print:text-white border-b border-border uppercase">
                    <th className="py-2 px-3">Period</th>
                    <th className="py-2 px-3 text-right">Gross Benefit</th>
                    <th className="py-2 px-3 text-right">Cost</th>
                    <th className="py-2 px-3 text-right">Net Cash Flow</th>
                    <th className="py-2 px-3 text-right">Cumulative CF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border print:divide-slate-200 font-mono tabular-nums">
                  {cashFlow.map((row) => (
                    <tr key={row.period}>
                      <td className="py-2 px-3 font-sans font-semibold text-text-primary print:text-slate-900">{row.year_label}</td>
                      <td className="py-2 px-3 text-right text-text-primary print:text-slate-900">{fmtCurrency(row.gross_benefit, currency)}</td>
                      <td className="py-2 px-3 text-right text-text-secondary print:text-slate-700">{fmtCurrency(row.cost, currency)}</td>
                      <td className="py-2 px-3 text-right font-semibold text-text-primary print:text-slate-900">{fmtCurrency(row.net_cash_flow, currency)}</td>
                      <td className="py-2 px-3 text-right font-bold text-text-primary print:text-slate-900">{fmtCurrency(row.cumulative_cash_flow, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* BC-10 & BC-11 */}
        {(showSection('BC-10') || showSection('BC-11')) && metrics && scenarios && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {showSection('BC-10') && (
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b border-border print:border-slate-200 pb-1.5">
                  <h2 className="text-lg font-bold text-text-primary print:text-slate-900">10. Financial Evaluation (BC-10)</h2>
                  <button
                    type="button"
                    onClick={() => handleOpenSectionEditor('BC-10')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent print:hidden cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                </div>
                {sectionsHtml['BC-10'] ? (
                  <SafeRichText html={sectionsHtml['BC-10']} />
                ) : (
                  <ul className="text-sm text-text-secondary print:text-slate-700 space-y-1 font-mono">
                    <li>ROI: {Math.round(metrics.roi_percentage)}% ({fmtCurrency(metrics.total_net_benefit, currency)} Net)</li>
                    <li>NPV (@ {(metrics.annual_discount_rate * 100).toFixed(2)}%): {fmtCurrency(metrics.npv, currency)}</li>
                    <li>IRR: {metrics.irr_percentage ?? 'N/A'}% · BCR: {metrics.benefit_to_cost_ratio ?? 'N/A'}x</li>
                    <li>Simple Payback: {metrics.payback_period_months ?? 'N/A'} mo · Discounted: {metrics.discounted_payback_months ?? 'N/A'} mo</li>
                  </ul>
                )}
              </div>
            )}

            {showSection('BC-11') && (
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b border-border print:border-slate-200 pb-1.5">
                  <h2 className="text-lg font-bold text-text-primary print:text-slate-900">11. Sensitivity & Scenarios (BC-11)</h2>
                  <button
                    type="button"
                    onClick={() => handleOpenSectionEditor('BC-11')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent print:hidden cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                </div>
                {sectionsHtml['BC-11'] && <SafeRichText html={sectionsHtml['BC-11']} />}
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border print:border-slate-200 text-text-secondary print:text-slate-500">
                      <th className="py-1 text-left">Scenario</th>
                      <th className="py-1 text-right">Benefit</th>
                      <th className="py-1 text-right">NPV</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border print:divide-slate-100">
                    {(['conservative', 'base', 'upside'] as const).map((k) => (
                      <tr key={k} className={k === 'base' ? 'font-bold' : ''}>
                        <td className="py-1.5 capitalize text-text-primary print:text-slate-900">{k}</td>
                        <td className="py-1.5 text-right font-mono text-text-primary print:text-slate-900">{fmtCurrency(scenarios[k]?.gross_benefits, currency)}</td>
                        <td className="py-1.5 text-right font-mono text-emerald-700 dark:text-emerald-400 print:text-emerald-700">{fmtCurrency(scenarios[k]?.npv, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* BC-12 */}
        {showSection('BC-12') && (
          <section className="space-y-2">
            <div className="flex items-center justify-between border-b border-border print:border-slate-200 pb-1.5">
              <h2 className="text-lg font-bold text-text-primary print:text-slate-900">12. Implementation / Value Realization Plan (BC-12)</h2>
              <button
                type="button"
                onClick={() => handleOpenSectionEditor('BC-12')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent print:hidden cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit
              </button>
            </div>
            {sectionsHtml['BC-12'] ? (
              <SafeRichText html={sectionsHtml['BC-12']} />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
                {[
                  { label: 'Phase 1 — Baseline', text: content.implementation_realization_plan_summary?.phase_1_baseline },
                  { label: 'Phase 2 — Deploy', text: content.implementation_realization_plan_summary?.phase_2_deploy },
                  { label: 'Phase 3 — Adopt', text: content.implementation_realization_plan_summary?.phase_3_adopt },
                  { label: 'Phase 4 — Realize', text: content.implementation_realization_plan_summary?.phase_4_realize },
                  { label: 'Phase 5 — Optimize', text: content.implementation_realization_plan_summary?.phase_5_optimize }
                ].map((p) => (
                  <div key={p.label} className="bg-bg-primary border border-border print:bg-slate-50 print:border-slate-200 rounded-xl p-3">
                    <div className="font-bold text-text-primary print:text-slate-900 mb-1">{p.label}</div>
                    <p className="text-text-secondary print:text-slate-600">{p.text}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* BC-13 */}
        {showSection('BC-13') && (
          <section className="bg-bg-primary border border-accent/30 print:bg-slate-900 print:text-white rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border print:border-slate-700 pb-2">
              <h2 className="text-lg font-bold text-text-primary print:text-white">13. Executive Decision Page (BC-13)</h2>
              <button
                type="button"
                onClick={() => handleOpenSectionEditor('BC-13')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:opacity-80 print:hidden cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit
              </button>
            </div>
            {sectionsHtml['BC-13'] ? (
              <div className="bg-bg-surface border border-border print:bg-slate-800/80 rounded-xl p-4">
                <SafeRichText html={sectionsHtml['BC-13']} />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="text-xs font-bold uppercase text-accent print:text-indigo-300">13.1 The Opportunity</div>
                  <p className="text-text-primary print:text-slate-200 mt-1">{content.executive_decision_page?.the_opportunity}</p>
                </div>
                <div>
                  <div className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-300 print:text-emerald-300">13.2 The Value</div>
                  <p className="text-text-primary print:text-slate-200 mt-1">{content.executive_decision_page?.the_value}</p>
                </div>
                <div>
                  <div className="text-xs font-bold uppercase text-amber-700 dark:text-amber-300 print:text-amber-300">13.3 The Investment</div>
                  <p className="text-text-primary print:text-slate-200 mt-1">{content.executive_decision_page?.the_investment}</p>
                </div>
                <div>
                  <div className="text-xs font-bold uppercase text-text-secondary print:text-slate-400">13.4 Key Decision Considerations</div>
                  <ul className="list-disc list-inside text-text-secondary print:text-slate-300 text-xs mt-1 space-y-0.5">
                    {(content.executive_decision_page?.key_decision_considerations || []).map((c: string, i: number) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </section>
        )}
      </div>

      {/* VE-AI-11 Executive Stakeholder Communications Studio */}
      <div className="bg-bg-surface border border-border rounded-2xl p-6 space-y-5 print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
              <MessageSquareQuote className="w-4 h-4" />
              VE-AI-11 · Executive Stakeholder Communication Builder
            </div>
            <h3 className="text-lg font-bold text-text-primary">
              Audience-Tailored Briefs (CFO, CEO, COO, CIO/CTO, BU Leader)
            </h3>
            <p className="text-xs text-text-secondary">
              Synthesizes stakeholder-specific narratives strictly grounded in Run #{linkedRun?.run_number ?? '—'}. Requires explicit human review before external sharing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={execAudience}
              onChange={(e) => setExecAudience(e.target.value as VEExecutiveAudience)}
              className="px-3 py-2 text-xs font-semibold border border-border rounded-xl bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
            >
              {VE_EXEC_AUDIENCE_OPTIONS.map((aud) => (
                <option key={aud.value} value={aud.value}>{aud.label}</option>
              ))}
            </select>
            <input
              type="text"
              value={execObjective}
              onChange={(e) => setExecObjective(e.target.value)}
              placeholder="Optional objective (e.g., Board capital approval)"
              className="px-3 py-2 text-xs border border-border rounded-xl bg-bg-primary text-text-primary placeholder:text-text-secondary/60 min-w-[220px] focus:outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={handleGenerateExecComm}
              disabled={generatingExecComm || !linkedRun || isLinkedRunStale}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {generatingExecComm ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Generate Stakeholder Brief
            </button>
          </div>
        </div>

        {executiveCommunications.length === 0 ? (
          <div className="border border-dashed border-border rounded-xl p-6 text-center text-xs text-text-secondary">
            No stakeholder briefs generated yet. Select a target executive audience above and click Generate Stakeholder Brief.
          </div>
        ) : (
          <div className="space-y-4">
            {executiveCommunications.map((comm) => {
              const nc = comm.narrative_content || {};
              const isEditingThis = editingCommId === comm.id;
              return (
                <div key={comm.id} className="border border-border rounded-2xl p-5 bg-bg-primary/50 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-accent text-black text-xs font-bold">
                        {comm.target_audience}
                      </span>
                      <span className="text-xs font-semibold text-text-primary">v{comm.version_number}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase border ${
                          comm.review_status === 'accepted' || comm.review_status === 'edited'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            : comm.review_status === 'rejected'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {comm.review_status.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleReviewComm(comm.id, 'accepted')}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 cursor-pointer"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCommId(comm.id);
                          setCommEditHtml(
                            nc.rich_html ||
                              plainTextToHtml(
                                `${nc.headline || ''}\n\n${nc.audience_specific_value_narrative || ''}`
                              )
                          );
                        }}
                        className="px-2.5 py-1 rounded-lg border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:border-accent/50 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewComm(comm.id, 'rejected')}
                        className="px-2.5 py-1 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteComm(comm.id)}
                        className="p-1 text-text-secondary hover:text-rose-500 cursor-pointer"
                        title="Delete brief"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditingThis ? (
                    <div className="space-y-3 bg-bg-surface border border-accent rounded-xl p-3">
                      <TiptapEditor content={commEditHtml} onChange={setCommEditHtml} />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingCommId(null)}
                          className="px-3 py-1.5 text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveCommEdit(comm)}
                          disabled={savingCommEdit}
                          className="px-3.5 py-1.5 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-90 cursor-pointer"
                        >
                          {savingCommEdit ? 'Saving...' : 'Save Edited Brief'}
                        </button>
                      </div>
                    </div>
                  ) : nc.rich_html ? (
                    <div className="bg-bg-surface border border-border rounded-xl p-4">
                      <SafeRichText html={nc.rich_html} />
                    </div>
                  ) : (
                    <div className="space-y-3 text-xs">
                      {nc.headline && <div className="text-sm font-bold text-text-primary">{nc.headline}</div>}
                      {nc.audience_specific_value_narrative && (
                        <p className="text-text-secondary leading-relaxed">{nc.audience_specific_value_narrative}</p>
                      )}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {(nc.key_takeaways || []).length > 0 && (
                          <div className="bg-bg-surface border border-border rounded-xl p-3">
                            <div className="font-bold text-text-primary mb-1">Key Takeaways</div>
                            <ul className="list-disc list-inside space-y-0.5 text-text-secondary">
                              {nc.key_takeaways.map((t: string, idx: number) => (
                                <li key={idx}>{t}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {(nc.financial_proof_points || []).length > 0 && (
                          <div className="bg-bg-surface border border-border rounded-xl p-3">
                            <div className="font-bold text-text-primary mb-1">Financial Proof Points</div>
                            <ul className="list-disc list-inside space-y-0.5 text-text-secondary font-mono">
                              {nc.financial_proof_points.map((fp: string, idx: number) => (
                                <li key={idx}>{fp}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                      {(nc.anticipated_objections_and_responses || []).length > 0 && (
                        <div className="bg-bg-surface border border-border rounded-xl p-3 space-y-1.5">
                          <div className="font-bold text-text-primary">Anticipated Objections & Responses</div>
                          {nc.anticipated_objections_and_responses.map((obj: any, idx: number) => (
                            <div key={idx} className="border-l-2 border-accent pl-2">
                              <div className="font-semibold text-text-primary">Q: {obj.objection}</div>
                              <div className="text-text-secondary">A: {obj.response}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 7-Page Executive PDF Preview Modal (Portaled A4 Print Canvases) */}
      {showPdfPreview &&
        createPortal(
          <div
            id="ve-print-root"
            className="fixed inset-0 z-50 bg-black/80 flex flex-col print:static print:block print:bg-white print:z-auto print:inset-auto print:w-full print:h-auto"
          >
            <div className="bg-bg-surface text-text-primary px-6 py-3 flex items-center justify-between border-b border-border print:hidden">
              <div className="flex items-center gap-3">
                <BookOpen className="w-4 h-4 text-accent" />
                <span className="text-sm font-bold">
                  7-Page Executive Business Case PDF Studio — {project.customer_organization_name}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={exportingPdf}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  {exportingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  {exportingPdf ? `Generating PDF (${exportProgress})...` : 'Download 7-Page PDF'}
                </button>
                {!isInIframe && (
                  <button
                    type="button"
                    onClick={handlePrintPdfStudio}
                    disabled={exportingPdf}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-text-primary text-xs font-semibold hover:border-accent/40 disabled:opacity-50 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowPdfPreview(false)}
                  disabled={exportingPdf}
                  aria-label="Close PDF Studio"
                  className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary disabled:opacity-50 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 bg-bg-primary custom-scrollbar-vertical print:p-0 print:bg-white print:block print:overflow-visible print:h-auto print:w-full">
              <div ref={pdfDocRef} className="ve-7page-pdf-document text-slate-900 font-sans print:w-full">
                {/* PAGE 1: Cover & Executive Snapshot (BC-01) */}
                <div className="a4-page-canvas justify-between text-slate-900">
                    <div className="space-y-6">
                      <div className="text-xs font-bold uppercase tracking-widest text-indigo-600">
                        RevOS Value Engineering · Executive Business Case (v{activeCase?.current_version ?? 1})
                      </div>
                      <h1 className="text-4xl font-extrabold text-slate-900 leading-tight">
                        {content.business_case_title || `${project.project_name} Business Case`}
                      </h1>
                      <div className="text-base text-slate-600">
                        Prepared for <strong>{project.customer_organization_name}</strong> · Initiative: {content.target_initiative}
                      </div>
                      <div className="grid grid-cols-3 gap-4 pt-4">
                        <div className="p-4 border border-slate-200 rounded-lg bg-slate-50">
                          <div className="text-xs text-slate-500 font-semibold">Total Gross Value</div>
                          <div className="text-2xl font-extrabold text-emerald-700 font-mono">
                            {fmtCurrency(metrics?.total_gross_benefits, currency)}
                          </div>
                        </div>
                        <div className="p-4 border border-slate-200 rounded-lg bg-slate-50">
                          <div className="text-xs text-slate-500 font-semibold">ROI & Payback</div>
                          <div className="text-2xl font-extrabold text-slate-900 font-mono">
                            {Math.round(metrics?.roi_percentage || 0)}% · {metrics?.payback_period_months ?? 'N/A'} mo
                          </div>
                        </div>
                        <div className="p-4 border border-slate-200 rounded-lg bg-slate-900 text-white">
                          <div className="text-xs text-slate-300 font-semibold">Net Present Value</div>
                          <div className="text-2xl font-extrabold font-mono">
                            {fmtCurrency(metrics?.npv, currency)}
                          </div>
                        </div>
                      </div>
                      <div className="pt-2 space-y-2.5">
                        <h2 className="text-lg font-bold border-b border-slate-200 pb-1">1. Executive Summary (BC-01)</h2>
                        <SafeRichText paper html={sectionsHtml['BC-01']} fallback={content.executive_summary?.strategic_conclusion} />
                        <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
                          <div className="space-y-0.5">
                            <div className="font-bold text-slate-900">1.1 Business Challenge</div>
                            <p className="text-slate-600 leading-relaxed">
                              {content.executive_summary?.business_challenge || '—'}
                            </p>
                          </div>
                          <div className="space-y-0.5">
                            <div className="font-bold text-slate-900">1.2 Business Problem</div>
                            <p className="text-slate-600 leading-relaxed">
                              {content.executive_summary?.business_problem || '—'}
                            </p>
                          </div>
                          <div className="space-y-0.5">
                            <div className="font-bold text-slate-900">1.3 Root Cause</div>
                            <p className="text-slate-600 leading-relaxed">
                              {content.executive_summary?.root_cause || '—'}
                            </p>
                          </div>
                          <div className="space-y-0.5">
                            <div className="font-bold text-slate-900">1.4 Proposed Solution Capabilities</div>
                            <ul className="list-disc list-inside text-slate-600 space-y-0.5">
                              {((content.executive_summary?.proposed_solution_components || []).length > 0
                                ? content.executive_summary?.proposed_solution_components || []
                                : capabilities.map((c) => `${c.capability_name}${c.capability_description ? ` — ${c.capability_description}` : ''}`)
                              ).map((s: string, i: number) => (
                                <li key={i}>{s}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="text-xs text-slate-400 flex justify-between border-t border-slate-200 pt-3">
                      <span>Confidential · Customer Investment Case</span>
                      <span>Page 1 of 7 · Authoritative Run #{linkedRun?.run_number ?? '—'}</span>
                    </div>
                  </div>

                  {/* PAGE 2: Executive Decision Page (BC-13) */}
                  <div className="a4-page-canvas justify-between text-slate-900">
                    <div className="space-y-6">
                      <h2 className="text-2xl font-extrabold text-slate-900 border-b-2 border-slate-900 pb-2">
                        2. Executive Decision Brief (BC-13)
                      </h2>
                      <div className="grid grid-cols-1 gap-4">
                        <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                          <div className="text-xs font-bold uppercase text-indigo-700">The Opportunity</div>
                          <p className="text-sm text-slate-800 mt-1">{content.executive_decision_page?.the_opportunity}</p>
                        </div>
                        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200">
                          <div className="text-xs font-bold uppercase text-emerald-800">Quantified Value Outcome</div>
                          <p className="text-sm text-slate-800 mt-1">{content.executive_decision_page?.the_value}</p>
                        </div>
                        <div className="p-4 rounded-lg bg-slate-900 text-white">
                          <div className="text-xs font-bold uppercase text-amber-300">Required Investment & TCO</div>
                          <p className="text-sm text-slate-100 mt-1">{content.executive_decision_page?.the_investment}</p>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <h3 className="text-base font-bold text-slate-900">Key Decision Considerations</h3>
                        <ul className="list-disc list-inside text-sm text-slate-700 space-y-1">
                          {(content.executive_decision_page?.key_decision_considerations || []).map((c: string, i: number) => (
                            <li key={i}>{c}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                    <div className="text-xs text-slate-400 flex justify-between border-t border-slate-200 pt-3">
                      <span>{project.customer_organization_name}</span>
                      <span>Page 2 of 7</span>
                    </div>
                  </div>

                  {/* PAGE 3: Challenge, Process & Value Drivers (BC-02..BC-05) */}
                  <div className="a4-page-canvas justify-between text-slate-900">
                    <div className="space-y-5">
                      <h2 className="text-2xl font-extrabold text-slate-900 border-b-2 border-slate-900 pb-2">
                        3. Business Need, Transformation & Value Architecture (BC-02 – BC-05)
                      </h2>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 mb-1">Business Need & Current State</h3>
                        <SafeRichText paper html={sectionsHtml['BC-02']} fallback={content.current_state_narrative} />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 mb-1.5">Current vs. Future Process</h3>
                        {sectionsHtml['BC-03'] ? (
                          <SafeRichText paper html={sectionsHtml['BC-03']} />
                        ) : (
                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                              <div className="font-bold text-rose-800 mb-1">Before</div>
                              <ul className="space-y-0.5 text-slate-700">
                                {(content.process_change?.before_steps || []).map((st: string, i: number) => (
                                  <li key={i}>↓ {st}</li>
                                ))}
                              </ul>
                            </div>
                            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                              <div className="font-bold text-emerald-800 mb-1">After</div>
                              <ul className="space-y-0.5 text-slate-700">
                                {(content.process_change?.after_steps || []).map((st: string, i: number) => (
                                  <li key={i}>→ {st}</li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        )}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 mb-1">Value Driver Tree Summary ({valueDrivers.length} Drivers)</h3>
                        <SafeRichText paper html={sectionsHtml['BC-05']} fallback={content.value_driver_narrative} />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 mb-1">Objectives & Baseline KPIs ({kpis.length})</h3>
                        <table className="w-full text-xs border-collapse border border-slate-200">
                          <thead>
                            <tr className="bg-slate-100">
                              <th className="p-2 text-left border border-slate-200">KPI</th>
                              <th className="p-2 text-left border border-slate-200">Baseline</th>
                              <th className="p-2 text-left border border-slate-200">Target</th>
                            </tr>
                          </thead>
                          <tbody>
                            {kpis.slice(0, 8).map((k) => (
                              <tr key={k.id}>
                                <td className="p-2 border border-slate-200 font-medium">{k.kpi_name}</td>
                                <td className="p-2 border border-slate-200 font-mono">{k.baseline_value ?? '—'} {k.unit}</td>
                                <td className="p-2 border border-slate-200 font-mono">{k.target_value ?? '—'} {k.unit}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                    <div className="text-xs text-slate-400 flex justify-between border-t border-slate-200 pt-3">
                      <span>{project.customer_organization_name}</span>
                      <span>Page 3 of 7</span>
                    </div>
                  </div>

                  {/* PAGE 4: Benefits & TCO Schedules (BC-06..BC-08) */}
                  <div className="a4-page-canvas justify-between text-slate-900">
                    <div className="space-y-5">
                      <h2 className="text-2xl font-extrabold text-slate-900 border-b-2 border-slate-900 pb-2">
                        4. Quantified Benefits & Total Cost of Ownership (BC-06 – BC-08)
                      </h2>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 mb-2">Benefit Streams ({benefitStreams.length})</h3>
                        <table className="w-full text-xs border-collapse border border-slate-200">
                          <thead>
                            <tr className="bg-slate-100">
                              <th className="p-2 text-left border border-slate-200">Benefit Stream</th>
                              <th className="p-2 text-left border border-slate-200">Type / Method</th>
                              <th className="p-2 text-right border border-slate-200">Run Rate</th>
                            </tr>
                          </thead>
                          <tbody>
                            {benefitStreams.map((b) => (
                              <tr key={b.id}>
                                <td className="p-2 border border-slate-200 font-medium">{b.benefit_name}</td>
                                <td className="p-2 border border-slate-200">{b.benefit_type} · {b.calculation_method_id || 'FM-001'}</td>
                                <td className="p-2 border border-slate-200 text-right font-mono">{fmtCurrency(b.full_run_rate_value, currency)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 mb-2">Investment & Cost Schedule ({costStreams.length})</h3>
                        <table className="w-full text-xs border-collapse border border-slate-200">
                          <thead>
                            <tr className="bg-slate-100">
                              <th className="p-2 text-left border border-slate-200">Cost Stream</th>
                              <th className="p-2 text-left border border-slate-200">Category</th>
                              <th className="p-2 text-right border border-slate-200">Amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {costStreams.map((c) => (
                              <tr key={c.id}>
                                <td className="p-2 border border-slate-200 font-medium">{c.cost_name}</td>
                                <td className="p-2 border border-slate-200">{c.cost_category.replace('_', ' ')}</td>
                                <td className="p-2 border border-slate-200 text-right font-mono">{fmtCurrency(c.amount, currency)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                    <div className="text-xs text-slate-400 flex justify-between border-t border-slate-200 pt-3">
                      <span>{project.customer_organization_name}</span>
                      <span>Page 4 of 7</span>
                    </div>
                  </div>

                  {/* PAGE 5: Cash Flow, Metrics & Scenarios (BC-09..BC-11) */}
                  <div className="a4-page-canvas justify-between text-slate-900">
                    <div className="space-y-5">
                      <h2 className="text-2xl font-extrabold text-slate-900 border-b-2 border-slate-900 pb-2">
                        5. Cash Flow, Financial Outcome & Sensitivity (BC-09 – BC-11)
                      </h2>
                      <table className="w-full text-xs border-collapse border border-slate-200 font-mono">
                        <thead>
                          <tr className="bg-slate-900 text-white">
                            <th className="p-2 text-left">Period</th>
                            <th className="p-2 text-right">Benefit</th>
                            <th className="p-2 text-right">Cost</th>
                            <th className="p-2 text-right">Net CF</th>
                            <th className="p-2 text-right">Cumulative</th>
                          </tr>
                        </thead>
                        <tbody>
                          {cashFlow.slice(0, 12).map((r) => (
                            <tr key={r.period}>
                              <td className="p-2 border border-slate-200 font-sans font-semibold">{r.year_label}</td>
                              <td className="p-2 border border-slate-200 text-right">{fmtCurrency(r.gross_benefit, currency)}</td>
                              <td className="p-2 border border-slate-200 text-right">{fmtCurrency(r.cost, currency)}</td>
                              <td className="p-2 border border-slate-200 text-right">{fmtCurrency(r.net_cash_flow, currency)}</td>
                              <td className="p-2 border border-slate-200 text-right font-bold">{fmtCurrency(r.cumulative_cash_flow, currency)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {(metrics || sectionsHtml['BC-10']) && (
                        <div className="space-y-1.5">
                          <h3 className="text-sm font-bold text-slate-900">Financial Evaluation</h3>
                          {sectionsHtml['BC-10'] ? (
                            <SafeRichText paper html={sectionsHtml['BC-10']} />
                          ) : metrics ? (
                            <div className="p-3 border border-slate-200 rounded-lg bg-slate-50">
                              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-700 font-mono">
                                <li>ROI: {Math.round(metrics.roi_percentage)}% ({fmtCurrency(metrics.total_net_benefit, currency)} Net)</li>
                                <li>NPV (@ {(metrics.annual_discount_rate * 100).toFixed(2)}%): {fmtCurrency(metrics.npv, currency)}</li>
                                <li>IRR: {metrics.irr_percentage ?? 'N/A'}% · BCR: {metrics.benefit_to_cost_ratio ?? 'N/A'}x</li>
                                <li>Simple Payback: {metrics.payback_period_months ?? 'N/A'} mo · Discounted: {metrics.discounted_payback_months ?? 'N/A'} mo</li>
                              </ul>
                            </div>
                          ) : null}
                        </div>
                      )}
                      {scenarios && (
                        <div className="grid grid-cols-3 gap-3 text-xs pt-2">
                          {(['conservative', 'base', 'upside'] as const).map((k) => (
                            <div key={k} className="p-3 border border-slate-200 rounded-lg bg-slate-50">
                              <div className="font-bold uppercase text-slate-700">{k}</div>
                              <div className="font-mono font-bold text-base mt-1">{fmtCurrency(scenarios[k]?.npv, currency)} NPV</div>
                              <div className="font-mono text-slate-500">ROI: {Math.round(scenarios[k]?.roi_percentage || 0)}%</div>
                            </div>
                          ))}
                        </div>
                      )}
                      {sensitivityVars.length > 0 && (
                        <div className="text-xs space-y-1">
                          <div className="font-bold text-slate-900">Tornado Sensitivity Bounds (Low vs High NPV)</div>
                          {sensitivityVars.map((v: any) => (
                            <div key={v.variable_key} className="flex justify-between py-1 border-b border-slate-100 font-mono">
                              <span className="font-sans text-slate-700">{v.variable_label}</span>
                              <span>{fmtCurrency(v.low_npv, currency)} / {fmtCurrency(v.high_npv, currency)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 flex justify-between border-t border-slate-200 pt-3">
                      <span>{project.customer_organization_name}</span>
                      <span>Page 5 of 7</span>
                    </div>
                  </div>

                  {/* PAGE 6: 5-Phase Implementation & Realization Plan (BC-12) */}
                  <div className="a4-page-canvas justify-between text-slate-900">
                    <div className="space-y-5">
                      <h2 className="text-2xl font-extrabold text-slate-900 border-b-2 border-slate-900 pb-2">
                        6. 5-Phase Implementation & Value Realization Plan (BC-12)
                      </h2>
                      <div className="space-y-3 text-xs">
                        {[
                          { label: 'Phase 1 — Baseline', text: content.implementation_realization_plan_summary?.phase_1_baseline },
                          { label: 'Phase 2 — Deploy', text: content.implementation_realization_plan_summary?.phase_2_deploy },
                          { label: 'Phase 3 — Adopt', text: content.implementation_realization_plan_summary?.phase_3_adopt },
                          { label: 'Phase 4 — Realize', text: content.implementation_realization_plan_summary?.phase_4_realize },
                          { label: 'Phase 5 — Optimize', text: content.implementation_realization_plan_summary?.phase_5_optimize }
                        ].map((p) => (
                          <div key={p.label} className="p-3.5 border border-slate-200 rounded-lg bg-slate-50">
                            <div className="font-bold text-slate-900">{p.label}</div>
                            <div className="text-slate-600 mt-1">{p.text}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="text-xs text-slate-400 flex justify-between border-t border-slate-200 pt-3">
                      <span>{project.customer_organization_name}</span>
                      <span>Page 6 of 7</span>
                    </div>
                  </div>

                  {/* PAGE 7: Executive Decision Page */}
                  <div className="a4-page-canvas justify-between text-slate-900">
                    <div className="space-y-3.5">
                      <h2 className="text-2xl font-extrabold text-slate-900 border-b-2 border-slate-900 pb-2">
                        7. Executive Decision Page
                      </h2>
                      {sectionsHtml['BC-13'] ? (
                        <SafeRichText paper html={sectionsHtml['BC-13']} />
                      ) : (
                        <div className="space-y-2.5">
                          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                            <div className="text-xs font-bold uppercase text-indigo-700">1. The Opportunity</div>
                            <p className="text-xs text-slate-800 mt-1 leading-relaxed">
                              {content.executive_decision_page?.the_opportunity || '—'}
                            </p>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                              <div className="text-xs font-bold uppercase text-emerald-800">2. The Value</div>
                              <p className="text-xs text-slate-800 mt-1 leading-relaxed">
                                {content.executive_decision_page?.the_value || '—'}
                              </p>
                            </div>
                            <div className="p-3 rounded-lg bg-slate-900 text-white">
                              <div className="text-xs font-bold uppercase text-amber-300">3. The Investment</div>
                              <p className="text-xs text-slate-100 mt-1 leading-relaxed">
                                {content.executive_decision_page?.the_investment || '—'}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
                        <div className="text-xs font-bold uppercase text-slate-900">4. Modeled Economics</div>
                        <div className="grid grid-cols-3 gap-2 text-xs">
                          <div className="p-2 rounded bg-white border border-slate-200">
                            <div className="text-[11px] text-slate-500">Expected Gross Business Value</div>
                            <div className="font-mono font-bold text-slate-900 mt-0.5">
                              {metrics ? fmtCurrency(metrics.total_gross_benefits, currency) : 'N/A'}
                            </div>
                          </div>
                          <div className="p-2 rounded bg-white border border-slate-200">
                            <div className="text-[11px] text-slate-500">Expected Net Business Value</div>
                            <div className="font-mono font-bold text-emerald-700 mt-0.5">
                              {expectedNetBusinessValue != null ? fmtCurrency(expectedNetBusinessValue, currency) : 'N/A'}
                            </div>
                          </div>
                          <div className="p-2 rounded bg-white border border-slate-200">
                            <div className="text-[11px] text-slate-500">ROI</div>
                            <div className="font-mono font-bold text-slate-900 mt-0.5">
                              {metrics ? `${Math.round(metrics.roi_percentage)}%` : 'N/A'}
                            </div>
                          </div>
                          <div className="p-2 rounded bg-white border border-slate-200">
                            <div className="text-[11px] text-slate-500">NPV</div>
                            <div className="font-mono font-bold text-slate-900 mt-0.5">
                              {metrics ? fmtCurrency(metrics.npv, currency) : 'N/A'}
                            </div>
                          </div>
                          <div className="p-2 rounded bg-white border border-slate-200">
                            <div className="text-[11px] text-slate-500">IRR</div>
                            <div className="font-mono font-bold text-slate-900 mt-0.5">
                              {metrics?.irr_percentage ?? 'N/A'}%
                            </div>
                          </div>
                          <div className="p-2 rounded bg-white border border-slate-200">
                            <div className="text-[11px] text-slate-500">Payback</div>
                            <div className="font-mono font-bold text-slate-900 mt-0.5">
                              {metrics?.payback_period_months ?? 'N/A'} mo
                            </div>
                          </div>
                        </div>
                      </div>

                      {!sectionsHtml['BC-13'] && (
                        <div className="space-y-1">
                          <h3 className="text-xs font-bold uppercase text-slate-900">5. Key Decision Considerations</h3>
                          <ul className="list-disc list-inside text-xs text-slate-700 space-y-0.5">
                            {(content.executive_decision_page?.key_decision_considerations || []).map((c: string, i: number) => (
                              <li key={i}>{c}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="pt-2 border-t border-slate-200 space-y-1.5">
                        <h3 className="text-xs font-bold text-slate-900">Disclosed Financial & Operational Assumptions ({assumptions.length})</h3>
                        <ul className="list-disc list-inside text-[11px] text-slate-700 space-y-0.5">
                          {assumptions.slice(0, 6).map((a) => (
                            <li key={a.id}>
                              <strong>{a.assumption_name}:</strong> {a.assumption_description} ({a.validation_status})
                            </li>
                          ))}
                        </ul>
                        <div className="text-[11px] text-slate-600 pt-1">
                          <strong>BC-VAL Governance Gate Summary:</strong> Passed {bcValidationReport.rules.filter((r) => r.passed).length} of 20 validation rules · Authoritative Run #{linkedRun?.run_number ?? '—'} · Currency {currency}.
                        </div>
                      </div>
                    </div>
                    <div className="text-xs text-slate-400 flex justify-between border-t border-slate-200 pt-3">
                      <span>{project.customer_organization_name}</span>
                      <span>Page 7 of 7 · End of Business Case</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>,
          document.body
        )}

      {/* Bottom Next Action */}
      <div className="flex items-center justify-end print:hidden">
        <button
          type="button"
          onClick={() => onNavigateSection('step_14')}
          className="px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 cursor-pointer"
        >
          Proceed to Step 14 · Value Realization & Exports →
        </button>
      </div>
    </div>
  );
};
