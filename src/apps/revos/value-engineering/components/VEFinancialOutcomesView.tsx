import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
  XCircle
} from 'lucide-react';
import {
  BarChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { valueEngineeringService } from '../services/valueEngineeringService';
import type { VEProjectDetailPayload, VEWorkspaceSection } from '../types';

export interface VEFinancialOutcomesViewProps {
  detail: VEProjectDetailPayload;
  organizationId: string | null;
  onRefreshProject: () => Promise<void>;
  onNavigateSection: (section: VEWorkspaceSection) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

const fmtCurrency = (val: number, currency = 'USD') =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0
  }).format(val || 0);

export const VEFinancialOutcomesView: React.FC<VEFinancialOutcomesViewProps> = ({
  detail,
  organizationId,
  onRefreshProject,
  onNavigateSection,
  onNotice,
  onError
}) => {
  const { project, workflow_steps } = detail;
  const financialModel = detail.financial_model;
  const calculationRuns = detail.calculation_runs || [];
  const latestRun = detail.latest_calculation_run || calculationRuns[0] || null;
  const step12 = workflow_steps.find((s) => s.step_number === 12);

  const currency = financialModel?.reporting_currency || 'USD';

  const [selectedRunId, setSelectedRunId] = useState<string>(latestRun?.id || '');
  const [launchDelayMonths, setLaunchDelayMonths] = useState('0');
  const [runningCalc, setRunningCalc] = useState(false);
  const [runningAi, setRunningAi] = useState(false);
  const [aiInterpretation, setAiInterpretation] = useState<Record<string, any> | null>(null);
  const [updatingStep, setUpdatingStep] = useState(false);
  const [showAuditGrid, setShowAuditGrid] = useState(false);

  const activeRun = useMemo(
    () => calculationRuns.find((r) => r.id === selectedRunId) || latestRun,
    [calculationRuns, selectedRunId, latestRun]
  );

  const latestAiRun = useMemo(() => {
    const runs = detail.latest_ai_financial_runs || [];
    return (
      runs.find(
        (r) =>
          r.reasoning_component_id === 'VE-AI-09' &&
          typeof r.output_payload?.executive_financial_narrative === 'string'
      ) || null
    );
  }, [detail.latest_ai_financial_runs]);

  const effectiveInterpretation = aiInterpretation || latestAiRun?.output_payload || null;

  const handleRunCalculation = async () => {
    if (!financialModel?.id) {
      onError('Configure Benefit Streams or Cost Streams first so the financial model exists.');
      return;
    }
    try {
      setRunningCalc(true);
      const res = await valueEngineeringService.runFinancialModelCalculation(
        {
          ve_project_id: project.id,
          financial_model_id: financialModel.id,
          launch_delay_months: Math.max(0, Number(launchDelayMonths || 0))
        },
        { organizationId }
      );
      setSelectedRunId(res.calculation_run.id);
      await onRefreshProject();
      onNotice(
        `Calculation Run #${res.calculation_run.run_number} completed deterministically (${res.metrics.roi_percentage}% ROI, ${fmtCurrency(res.metrics.npv, currency)} NPV).`
      );
    } catch (err: any) {
      onError(err?.message || 'Failed to execute deterministic calculation.');
    } finally {
      setRunningCalc(false);
    }
  };

  const handleRunAiInterpretation = async () => {
    if (!activeRun?.id) {
      onError('Execute a deterministic financial calculation run first.');
      return;
    }
    try {
      setRunningAi(true);
      const res = await valueEngineeringService.runAiFinancialInterpretation(
        project.id,
        activeRun.id,
        { organizationId }
      );
      setAiInterpretation(res.interpretation);
      await onRefreshProject();
      onNotice('VE-AI-09 Financial Interpretation narrative synthesized.');
    } catch (err: any) {
      onError(err?.message || 'Failed to generate AI financial interpretation.');
    } finally {
      setRunningAi(false);
    }
  };

  const handleToggleStep12 = async () => {
    try {
      setUpdatingStep(true);
      const nextStatus = step12?.workflow_status === 'completed' ? 'in_progress' : 'completed';
      await valueEngineeringService.updateWorkflowStepStatus(
        {
          ve_project_id: project.id,
          step_number: 12,
          workflow_status: nextStatus
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(nextStatus === 'completed' ? 'Step 12 marked completed.' : 'Step 12 reopened.');
    } catch (err: any) {
      onError(err?.message || 'Failed to update step status.');
    } finally {
      setUpdatingStep(false);
    }
  };

  const metrics = activeRun?.metric_results;
  const cashFlow = activeRun?.cash_flow_results || [];
  const scenarios = activeRun?.scenario_results;
  const sensitivities = activeRun?.sensitivity_results || [];
  const isStale = financialModel?.model_status === 'stale' || activeRun?.calculation_status === 'stale';

  const benefitBreakdownData = useMemo(() => {
    if (metrics?.benefit_breakdown && metrics.benefit_breakdown.length > 0) {
      return metrics.benefit_breakdown.map((b) => ({
        name: b.label.length > 26 ? `${b.label.slice(0, 24)}…` : b.label,
        type: b.benefit_type,
        total: b.total
      }));
    }
    const streams = (detail.benefit_streams || []).filter((s) => s.is_active);
    const yrs = metrics?.analysis_period_count || financialModel?.analysis_period_count || 4;
    return streams.map((s) => ({
      name: s.benefit_name.length > 26 ? `${s.benefit_name.slice(0, 24)}…` : s.benefit_name,
      type: s.benefit_type,
      total: (s.full_run_rate_value || 0) * (s.recurrence_type === 'one_time' ? 1 : yrs)
    }));
  }, [metrics, detail.benefit_streams, financialModel?.analysis_period_count]);

  const tornadoData = useMemo(() => {
    if (!metrics || sensitivities.length === 0) return [];
    const baseNpv = metrics.npv || 0;
    return sensitivities
      .map((s) => {
        const npvs = (s.test_values || [])
          .map((tv: any) => (typeof tv.npv === 'number' ? tv.npv : null))
          .filter((v): v is number => v !== null);
        if (npvs.length === 0) return null;
        const minNpv = Math.min(...npvs);
        const maxNpv = Math.max(...npvs);
        return {
          variable: s.variable_name,
          downsideDelta: minNpv - baseNpv,
          upsideDelta: maxNpv - baseNpv,
          spread: maxNpv - minNpv,
          minNpv,
          maxNpv
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.spread - a.spread);
  }, [sensitivities, metrics]);

  const valChecks = activeRun?.validation_results?.val_checks || [];
  const recChecks = activeRun?.validation_results?.rec_checks || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600">
            <Calculator className="w-4 h-4" />
            Step 12 · Deterministic Financial Evaluation & Sensitivity
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            Authoritative Financial Calculation Run & Cash-Flow Outcomes
          </h2>
          <p className="text-sm text-slate-600">
            Executes deterministic ROI, NPV, IRR, and Payback evaluation on server-side financial
            schedules, preserving immutable calculation audit snapshots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs">
            <span className="text-slate-500 font-medium">Ramp Offset (mo):</span>
            <input
              type="number"
              min={0}
              max={24}
              value={launchDelayMonths}
              onChange={(e) => setLaunchDelayMonths(e.target.value)}
              className="w-12 bg-white border border-slate-300 rounded px-1.5 py-0.5 font-mono text-slate-900"
            />
          </div>

          <button
            type="button"
            onClick={handleRunCalculation}
            disabled={runningCalc || !financialModel}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
          >
            {runningCalc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            Execute Calculation Run
          </button>

          <button
            type="button"
            onClick={handleRunAiInterpretation}
            disabled={runningAi || !activeRun}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
          >
            {runningAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-amber-300" />}
            AI Narrative Interpreter
          </button>

          <button
            type="button"
            onClick={handleToggleStep12}
            disabled={updatingStep || !activeRun}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border ${
              step12?.workflow_status === 'completed'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-white text-slate-700 border-slate-300 disabled:opacity-40'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {step12?.workflow_status === 'completed' ? 'Completed' : 'Mark Step 12 Complete'}
          </button>
        </div>
      </div>

      {/* Run History Selector & Stale Alert */}
      {isStale && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Financial inputs or streams were modified after Run #{activeRun?.run_number || 1}. Execute a fresh deterministic calculation run before compiling or approving a Business Case.
            </span>
          </div>
          <button
            type="button"
            onClick={handleRunCalculation}
            disabled={runningCalc || !financialModel}
            className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700"
          >
            Re-Run Calculation
          </button>
        </div>
      )}

      {calculationRuns.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-slate-700 font-medium">
            <ShieldCheck className={`w-4 h-4 ${isStale ? 'text-amber-600' : 'text-emerald-600'}`} />
            <span>
              Viewing Calculation Run #{activeRun?.run_number} ({activeRun?.calculation_status}) · Engine v{activeRun?.calculation_engine_version}
            </span>
          </div>
          <select
            value={activeRun?.id || ''}
            onChange={(e) => setSelectedRunId(e.target.value)}
            className="bg-white border border-slate-300 rounded px-2.5 py-1 text-xs font-medium text-slate-700"
          >
            {calculationRuns.map((r) => (
              <option key={r.id} value={r.id}>
                Run #{r.run_number} ({r.calculation_status}) — {new Date(r.calculated_at).toLocaleString()} ({r.metric_results.roi_percentage}% ROI)
              </option>
            ))}
          </select>
        </div>
      )}

      {!activeRun || !metrics ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <Calculator className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-base font-semibold text-slate-900">No Calculation Run Executed Yet</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Click <strong>Execute Calculation Run</strong> above to compute authoritative NPV, IRR,
            ROI %, Payback Period, Cash Flow, and Scenario Sensitivity tables.
          </p>
        </div>
      ) : (
        <>
          {/* 4 Executive Financial KPIs (Matching Financial Model Dashboard Standard) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                ROI ({metrics.analysis_period_count} {metrics.analysis_period_unit === 'month' ? 'Months' : 'Years'})
              </div>
              <div className="text-3xl font-extrabold text-slate-900 font-mono tabular-nums mt-1.5">
                {metrics.roi_percentage.toLocaleString('en-US', { maximumFractionDigits: 0 })}%
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Net Benefit {fmtCurrency(metrics.total_net_benefit, currency)} / TCO {fmtCurrency(metrics.total_tco, currency)}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Net Present Value (NPV @ {(metrics.annual_discount_rate * 100).toFixed(2)}%)
              </div>
              <div className="text-3xl font-extrabold text-emerald-700 font-mono tabular-nums mt-1.5">
                {fmtCurrency(metrics.npv, currency)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Gross Benefits: {fmtCurrency(metrics.total_gross_benefits, currency)} · BCR: {metrics.benefit_to_cost_ratio}x
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Payback / Discounted Payback
              </div>
              <div className="text-3xl font-extrabold text-indigo-700 font-mono tabular-nums mt-1.5">
                {metrics.payback_period_months != null ? `${metrics.payback_period_months} mo` : 'N/A'}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Discounted Payback:{' '}
                <span className="font-semibold text-slate-700">
                  {metrics.discounted_payback_months != null ? `${metrics.discounted_payback_months} mo` : 'Not Achieved'}
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Internal Rate of Return (IRR)
              </div>
              <div className="text-3xl font-extrabold text-slate-900 font-mono tabular-nums mt-1.5">
                {metrics.irr_percentage != null
                  ? `${metrics.irr_percentage.toLocaleString('en-US', { maximumFractionDigits: 0 })}%`
                  : 'N/A'}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {metrics.is_viable ? 'Financially Viable' : 'Requires Review'}
              </div>
            </div>
          </div>

          {/* Chart: Benefits vs Costs & Cumulative Cash Flow */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Investment, Benefit & Cumulative Cash-Flow Trajectory
                </h3>
                <p className="text-xs text-slate-500">
                  Annual Gross Benefits vs Total Expenditures overlaid with Cumulative Net Cash Flow
                </p>
              </div>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={cashFlow}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="year_label" tick={{ fontSize: 12 }} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={(v) => `$${(Number(v) / 1000000).toFixed(1)}M`}
                  />
                  <Tooltip
                    formatter={(val: any) => fmtCurrency(Number(val), currency)}
                    contentStyle={{ borderRadius: '8px', borderColor: '#cbd5e1', fontSize: '12px' }}
                  />
                  <Bar dataKey="cost" name="Investment / Cost" fill="#475569" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="gross_benefit" name="Gross Benefit" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Line
                    type="monotone"
                    dataKey="cumulative_cash_flow"
                    name="Cumulative Cash Flow"
                    stroke="#059669"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Multi-Year Cash Flow Table */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Multi-Year Cash-Flow Schedule</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Period</th>
                    <th className="py-3 px-4 text-right">Gross Benefit</th>
                    <th className="py-3 px-4 text-right">Expenditures / Cost</th>
                    <th className="py-3 px-4 text-right">Net Cash Flow</th>
                    <th className="py-3 px-4 text-right">Cumulative Cash Flow</th>
                    <th className="py-3 px-4 text-right">Discounted CF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {cashFlow.map((row) => (
                    <tr key={row.period} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-sans font-semibold text-slate-900">{row.year_label}</td>
                      <td className="py-3 px-4 text-right text-slate-800">{fmtCurrency(row.gross_benefit, currency)}</td>
                      <td className="py-3 px-4 text-right text-slate-700">{fmtCurrency(row.cost, currency)}</td>
                      <td
                        className={`py-3 px-4 text-right font-semibold ${
                          row.net_cash_flow >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {fmtCurrency(row.net_cash_flow, currency)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-bold ${
                          row.cumulative_cash_flow >= 0 ? 'text-slate-900' : 'text-rose-600'
                        }`}
                      >
                        {fmtCurrency(row.cumulative_cash_flow, currency)}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-600">
                        {fmtCurrency(row.discounted_cash_flow, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Value Driver Breakdown & Sensitivity Tornado Charts */}
          {(benefitBreakdownData.length > 0 || tornadoData.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {benefitBreakdownData.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">Value Stream Breakdown</h3>
                    <p className="text-xs text-slate-500">Cumulative modeled contribution by benefit stream</p>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={benefitBreakdownData} layout="vertical" margin={{ left: 20, right: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          type="number"
                          tick={{ fontSize: 11 }}
                          tickFormatter={(v) => `$${(Number(v) / 1000).toFixed(0)}k`}
                        />
                        <YAxis dataKey="name" type="category" width={145} tick={{ fontSize: 11 }} />
                        <Tooltip
                          formatter={(val: any) => fmtCurrency(Number(val), currency)}
                          contentStyle={{ borderRadius: '8px', borderColor: '#cbd5e1', fontSize: '12px' }}
                        />
                        <Bar dataKey="total" name="Cumulative Value" fill="#2563eb" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {tornadoData.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">NPV Sensitivity Tornado</h3>
                    <p className="text-xs text-slate-500">
                      One-variable-at-a-time NPV swing relative to Base ({fmtCurrency(metrics.npv, currency)})
                    </p>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={tornadoData} layout="vertical" margin={{ left: 20, right: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          type="number"
                          tick={{ fontSize: 11 }}
                          tickFormatter={(v) => `${Number(v) >= 0 ? '+' : ''}$${(Number(v) / 1000).toFixed(0)}k`}
                        />
                        <YAxis dataKey="variable" type="category" width={155} tick={{ fontSize: 11 }} />
                        <ReferenceLine x={0} stroke="#475569" strokeWidth={1.5} />
                        <Tooltip
                          formatter={(val: any) => fmtCurrency(Number(val), currency)}
                          contentStyle={{ borderRadius: '8px', borderColor: '#cbd5e1', fontSize: '12px' }}
                        />
                        <Bar dataKey="downsideDelta" name="Downside NPV Delta" fill="#e11d48" radius={[4, 0, 0, 4]}>
                          {tornadoData.map((entry, idx) => (
                            <Cell key={`down-${idx}`} fill={entry.downsideDelta < 0 ? '#e11d48' : '#10b981'} />
                          ))}
                        </Bar>
                        <Bar dataKey="upsideDelta" name="Upside NPV Delta" fill="#10b981" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Scenarios & Sensitivity Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {scenarios && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-4">
                <h3 className="text-base font-semibold text-slate-900">Scenario Comparison</h3>
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                      <th className="py-2">Scenario</th>
                      <th className="py-2 text-right">Gross Benefit</th>
                      <th className="py-2 text-right">ROI</th>
                      <th className="py-2 text-right">NPV</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(['conservative', 'base', 'upside'] as const).map((key) => {
                      const s = scenarios[key];
                      if (!s) return null;
                      return (
                        <tr key={key} className={key === 'base' ? 'bg-indigo-50/40 font-semibold' : ''}>
                          <td className="py-2.5 capitalize text-slate-900">
                            <div>{key}</div>
                            <div className="text-[11px] font-normal text-slate-500">{s.remarks}</div>
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums">
                            {fmtCurrency(s.gross_benefits, currency)}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums">
                            {Math.round(s.roi_percentage)}%
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-emerald-700">
                            {fmtCurrency(s.npv, currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {sensitivities.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-4">
                <h3 className="text-base font-semibold text-slate-900">Sensitivity Analysis</h3>
                <div className="space-y-3">
                  {sensitivities.map((sens) => (
                    <div key={sens.variable_code} className="border border-slate-200 rounded-lg p-3">
                      <div className="text-xs font-semibold text-slate-800 mb-2">{sens.variable_name}</div>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        {sens.test_values.map((tv: any, idx: number) => (
                          <div key={idx} className="bg-slate-50 rounded p-2">
                            <div className="text-slate-500">{tv.label}</div>
                            <div className="font-mono font-bold text-slate-900 mt-0.5">
                              {fmtCurrency(tv.npv ?? tv.gross_benefits ?? tv.initial_cost ?? 0, currency)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 20 VAL-FIN + 10 REC-FIN Reconciliation Audit Matrix */}
          {(valChecks.length > 0 || recChecks.length > 0) && (
            <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAuditGrid((p) => !p)}
                className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50"
              >
                <div className="flex items-center gap-3">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Financial Model Input Validations & Reconciliation Audit (VAL-FIN-001..020 & REC-FIN-001..010)
                    </h3>
                    <p className="text-xs text-slate-500">
                      {activeRun.validation_results.summary
                        ? `${activeRun.validation_results.summary.passed_val}/${activeRun.validation_results.summary.total_val} input checks passed · ${activeRun.validation_results.summary.passed_rec}/${activeRun.validation_results.summary.total_rec} reconciliations verified`
                        : `${valChecks.filter((c) => c.passed).length}/${valChecks.length} checks passed`}
                    </p>
                  </div>
                </div>
                {showAuditGrid ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
              </button>

              {showAuditGrid && (
                <div className="p-6 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-2 gap-6 bg-slate-50/50">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                      Input Validations (VAL-FIN-001..020)
                    </div>
                    <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                      {valChecks.map((c) => (
                        <div key={c.rule_id} className="flex items-start gap-2 bg-white border border-slate-200 rounded px-3 py-2 text-xs">
                          {c.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="font-semibold text-slate-800">
                              <span className="font-mono text-indigo-600 mr-1.5">{c.rule_id}</span>
                              {c.name}
                            </div>
                            <div className="text-slate-500">{c.detail}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                      Schedule & Metric Reconciliations (REC-FIN-001..010)
                    </div>
                    <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                      {recChecks.map((c) => (
                        <div key={c.rule_id} className="flex items-start gap-2 bg-white border border-slate-200 rounded px-3 py-2 text-xs">
                          {c.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="font-semibold text-slate-800">
                              <span className="font-mono text-emerald-700 mr-1.5">{c.rule_id}</span>
                              {c.name}
                            </div>
                            <div className="text-slate-500">{c.detail}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* VE-AI-09 Narrative Interpretation */}
          {effectiveInterpretation && (
            <div className="bg-slate-900 text-slate-100 rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Sparkles className="w-4 h-4" />
                VE-AI-09 Executive Financial Narrative (Grounded Strictly in Run #{activeRun.run_number})
              </div>
              <p className="text-sm leading-relaxed text-slate-200">
                {effectiveInterpretation.executive_financial_narrative}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="bg-slate-800/70 border border-slate-700 rounded-lg p-4">
                  <div className="text-xs font-semibold text-slate-300 mb-1.5">Cash-Flow Dynamics</div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {effectiveInterpretation.cash_flow_dynamics_commentary}
                  </p>
                </div>
                <div className="bg-slate-800/70 border border-slate-700 rounded-lg p-4">
                  <div className="text-xs font-semibold text-slate-300 mb-1.5">Top Executive Talking Points</div>
                  <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                    {(effectiveInterpretation.recommended_executive_talking_points || []).map(
                      (pt: string, idx: number) => (
                        <li key={idx}>{pt}</li>
                      )
                    )}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Bottom Next Action */}
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={() => onNavigateSection('step_13')}
          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
        >
          Proceed to Step 13 · Executive Business Case →
        </button>
      </div>
    </div>
  );
};
