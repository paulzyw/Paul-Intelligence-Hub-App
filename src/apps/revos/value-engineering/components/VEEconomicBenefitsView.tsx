import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Trash2,
  TrendingUp
} from 'lucide-react';
import {
  VE_BENEFIT_TYPE_OPTIONS,
  VE_CALCULATION_METHOD_OPTIONS,
  computeClientFinancialPreview,
  valueEngineeringService
} from '../services/valueEngineeringService';
import type {
  VEBenefitStreamRecord,
  VEBenefitType,
  VEProjectDetailPayload,
  VEWorkspaceSection
} from '../types';

export interface VEEconomicBenefitsViewProps {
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

export const VEEconomicBenefitsView: React.FC<VEEconomicBenefitsViewProps> = ({
  detail,
  organizationId,
  onRefreshProject,
  onNavigateSection,
  onNotice,
  onError
}) => {
  const { project, workflow_steps } = detail;
  const financialModel = detail.financial_model;
  const benefitStreams = detail.benefit_streams || [];
  const costStreams = detail.cost_streams || [];
  const valueDrivers = detail.value_drivers || [];
  const hypotheses = detail.value_hypotheses || [];
  const step10 = workflow_steps.find((s) => s.step_number === 10);

  const periodCount = financialModel?.analysis_period_count || 4;
  const periodUnit = financialModel?.analysis_period_unit === 'month' ? 'month' : 'year';
  const displayCols = Math.min(periodCount, periodUnit === 'month' ? 12 : periodCount);
  const currency = financialModel?.reporting_currency || 'USD';

  const [initializingModel, setInitializingModel] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [benefitName, setBenefitName] = useState('');
  const [benefitDesc, setBenefitDesc] = useState('');
  const [benefitType, setBenefitType] = useState<VEBenefitType>('BT-02');
  const [calculationMethodId, setCalculationMethodId] = useState('run_rate_ramp');
  const [valueDriverId, setValueDriverId] = useState('');
  const [hypothesisId, setHypothesisId] = useState('');
  const [runRateVal, setRunRateVal] = useState('');
  const [recurrence, setRecurrence] = useState<'recurring' | 'one_time' | 'milestone'>('recurring');
  const [startPeriod, setStartPeriod] = useState('1');
  const [durationPeriods, setDurationPeriods] = useState('');
  const [customRampMap, setCustomRampMap] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [updatingStep, setUpdatingStep] = useState(false);
  const [editingCell, setEditingCell] = useState<{ streamId: string; period: number; value: string } | null>(null);
  const [savingCell, setSavingCell] = useState(false);

  const preview = useMemo(
    () =>
      computeClientFinancialPreview({
        periodCount,
        periodUnit,
        discountRate: financialModel?.annual_discount_rate ?? 0.095,
        cashFlowTiming: financialModel?.cash_flow_timing || 'end_of_period',
        benefitStreams,
        costStreams
      }),
    [periodCount, periodUnit, financialModel?.annual_discount_rate, financialModel?.cash_flow_timing, benefitStreams, costStreams]
  );

  const ensureModel = async (): Promise<string> => {
    if (financialModel?.id) return financialModel.id;
    const created = await valueEngineeringService.upsertFinancialModel(
      {
        ve_project_id: project.id,
        model_name: `${project.project_name} Financial Model`,
        reporting_currency: 'USD',
        analysis_period_count: 4,
        annual_discount_rate: 0.095
      },
      { organizationId }
    );
    await onRefreshProject();
    return created.id;
  };

  const handleInitModel = async () => {
    try {
      setInitializingModel(true);
      await ensureModel();
      onNotice('Financial model initialized (4-Year horizon, 9.5% discount rate).');
    } catch (err: any) {
      onError(err?.message || 'Failed to initialize financial model.');
    } finally {
      setInitializingModel(false);
    }
  };

  const openEditor = (existing?: VEBenefitStreamRecord) => {
    if (existing) {
      setEditingId(existing.id);
      setBenefitName(existing.benefit_name);
      setBenefitDesc(existing.benefit_description || '');
      setBenefitType((existing.benefit_type as VEBenefitType) || 'BT-02');
      setCalculationMethodId(existing.calculation_method_id || 'run_rate_ramp');
      setValueDriverId(existing.value_driver_id || '');
      setHypothesisId(existing.hypothesis_id || '');
      setRunRateVal(String(existing.full_run_rate_value || 0));
      setRecurrence(existing.recurrence_type || 'recurring');
      setStartPeriod(String(existing.start_period ?? 1));
      setDurationPeriods(existing.duration_periods != null ? String(existing.duration_periods) : '');
      const rampStrings: Record<string, string> = {};
      for (let t = 1; t <= periodCount; t++) {
        const val = existing.ramp_profile?.[String(t)] ?? existing.ramp_profile?.[`year_${t}`];
        if (val != null) rampStrings[String(t)] = String(val);
      }
      setCustomRampMap(rampStrings);
    } else {
      setEditingId(null);
      setBenefitName('');
      setBenefitDesc('');
      setBenefitType('BT-02');
      setCalculationMethodId('run_rate_ramp');
      setValueDriverId(valueDrivers[0]?.id || '');
      setHypothesisId('');
      setRunRateVal('');
      setRecurrence('recurring');
      setStartPeriod('1');
      setDurationPeriods('');
      setCustomRampMap({});
    }
    setEditorOpen(true);
  };

  const handleSaveStream = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!benefitName.trim()) {
      onError('Benefit stream name is required.');
      return;
    }
    try {
      setSaving(true);
      const modelId = await ensureModel();
      const rampObj: Record<string, number> = {};
      for (const [yr, val] of Object.entries(customRampMap)) {
        if (val.trim() !== '' && !isNaN(Number(val))) {
          rampObj[yr] = Number(val);
        }
      }

      await valueEngineeringService.upsertBenefitStream(
        {
          ve_project_id: project.id,
          financial_model_id: modelId,
          stream_id: editingId,
          benefit_name: benefitName.trim(),
          benefit_description: benefitDesc.trim(),
          benefit_type: benefitType,
          calculation_method_id: calculationMethodId,
          value_driver_id: valueDriverId || null,
          hypothesis_id: hypothesisId || null,
          full_run_rate_value: Number(runRateVal || 0),
          currency_code: currency,
          start_period: Number(startPeriod || 1),
          duration_periods: durationPeriods.trim() !== '' ? Number(durationPeriods) : null,
          recurrence_type: recurrence,
          ramp_profile: rampObj,
          is_active: true
        },
        { organizationId }
      );

      setEditorOpen(false);
      await onRefreshProject();
      onNotice(editingId ? 'Benefit stream updated.' : 'Benefit stream added.');
    } catch (err: any) {
      onError(err?.message || 'Failed to save benefit stream.');
    } finally {
      setSaving(false);
    }
  };

  const handleCommitInlineCell = async (stream: VEBenefitStreamRecord) => {
    if (!editingCell || editingCell.streamId !== stream.id) return;
    const parsedVal = Number(editingCell.value);
    if (isNaN(parsedVal) || parsedVal < 0) {
      setEditingCell(null);
      return;
    }
    try {
      setSavingCell(true);
      const nextRamp = {
        ...(stream.ramp_profile || {}),
        [String(editingCell.period)]: parsedVal
      };
      await valueEngineeringService.upsertBenefitStream(
        {
          ve_project_id: project.id,
          financial_model_id: stream.financial_model_id,
          stream_id: stream.id,
          benefit_name: stream.benefit_name,
          benefit_description: stream.benefit_description,
          benefit_type: stream.benefit_type,
          calculation_method_id: stream.calculation_method_id || 'run_rate_ramp',
          value_driver_id: stream.value_driver_id,
          hypothesis_id: stream.hypothesis_id,
          full_run_rate_value: stream.full_run_rate_value,
          currency_code: stream.currency_code,
          start_period: stream.start_period,
          duration_periods: stream.duration_periods,
          recurrence_type: stream.recurrence_type,
          ramp_profile: nextRamp,
          is_active: stream.is_active
        },
        { organizationId }
      );
      setEditingCell(null);
      await onRefreshProject();
      onNotice(`Updated ${periodUnit === 'month' ? 'Month' : 'Year'} ${editingCell.period} override for '${stream.benefit_name}'.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to update periodic cell.');
    } finally {
      setSavingCell(false);
    }
  };

  const handleDeleteStream = async (id: string) => {
    try {
      await valueEngineeringService.deleteBenefitStream(project.id, id, { organizationId });
      await onRefreshProject();
      onNotice('Benefit stream removed.');
    } catch (err: any) {
      onError(err?.message || 'Failed to delete benefit stream.');
    }
  };

  const handleToggleStep10 = async () => {
    try {
      setUpdatingStep(true);
      const nextStatus = step10?.workflow_status === 'completed' ? 'in_progress' : 'completed';
      await valueEngineeringService.updateWorkflowStepStatus(
        {
          ve_project_id: project.id,
          step_number: 10,
          workflow_status: nextStatus
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(nextStatus === 'completed' ? 'Step 10 marked completed.' : 'Step 10 reopened.');
    } catch (err: any) {
      onError(err?.message || 'Failed to update step status.');
    } finally {
      setUpdatingStep(false);
    }
  };

  const driverMap = useMemo(
    () => new Map(valueDrivers.map((d) => [d.id, `${d.value_driver_code} · ${d.value_driver_name}`])),
    [valueDrivers]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-600">
            <TrendingUp className="w-4 h-4" />
            Step 10 · Economic Benefits Model & Realization Ramp
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            Quantified Value Streams & Multi-Year Benefit Ramp
          </h2>
          <p className="text-sm text-slate-600">
            Model recurring, one-time, and milestone economic benefits across Benefit Types BT-01
            through BT-11 linked directly to your canonical Value Drivers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!financialModel && (
            <button
              type="button"
              onClick={handleInitModel}
              disabled={initializingModel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
            >
              {initializingModel && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Initialize Model Settings
            </button>
          )}
          <button
            type="button"
            onClick={() => openEditor()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Benefit Stream
          </button>
          <button
            type="button"
            onClick={handleToggleStep10}
            disabled={updatingStep || benefitStreams.length === 0}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border ${
              step10?.workflow_status === 'completed'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-white text-slate-700 border-slate-300 disabled:opacity-40'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {step10?.workflow_status === 'completed' ? 'Completed' : 'Mark Step 10 Complete'}
          </button>
        </div>
      </div>

      {/* Live Preview Banner */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Total {periodCount}-Yr Gross Benefits
          </div>
          <div className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {fmtCurrency(preview.metrics.total_gross_benefits, currency)}
          </div>
        </div>
        {preview.cashFlow.slice(1).map((cf) => (
          <div key={cf.period} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {cf.year_label} Gross Benefit
            </div>
            <div className="text-lg font-bold text-emerald-700 font-mono tabular-nums mt-1">
              {fmtCurrency(cf.gross_benefit, currency)}
            </div>
          </div>
        ))}
      </div>

      {/* Benefit Streams Registry */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Modeled Benefit Streams</h3>
            <p className="text-xs text-slate-500">
              Enter either standard run-rate + start period or explicit annual override values in the Ramp Matrix
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            {benefitStreams.length} stream{benefitStreams.length === 1 ? '' : 's'}
          </span>
        </div>

        {editorOpen && (
          <form onSubmit={handleSaveStream} className="p-6 bg-slate-50 border-b border-slate-200 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Benefit Name *</label>
                <input
                  type="text"
                  value={benefitName}
                  onChange={(e) => setBenefitName(e.target.value)}
                  placeholder="e.g., Operational Productivity & Cycle-Time Cost Avoidance"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Benefit Type</label>
                <select
                  value={benefitType}
                  onChange={(e) => setBenefitType(e.target.value as VEBenefitType)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {VE_BENEFIT_TYPE_OPTIONS.map((b) => (
                    <option key={b.value} value={b.value}>{b.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Run-Rate Value ({currency})
                </label>
                <input
                  type="number"
                  step="any"
                  value={runRateVal}
                  onChange={(e) => setRunRateVal(e.target.value)}
                  placeholder="500000"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Recurrence</label>
                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as any)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="recurring">Recurring Annual</option>
                  <option value="one_time">One-Time / Single Year</option>
                  <option value="milestone">Milestone Triggered</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Start Period (Year)</label>
                <input
                  type="number"
                  min={0}
                  max={periodCount}
                  value={startPeriod}
                  onChange={(e) => setStartPeriod(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Duration (Periods)</label>
                <input
                  type="number"
                  min={1}
                  max={periodCount}
                  value={durationPeriods}
                  onChange={(e) => setDurationPeriods(e.target.value)}
                  placeholder="All remaining"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono"
                />
              </div>
            </div>

            {/* Per-Year Explicit Ramp / Override Inputs */}
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2">
              <div className="text-xs font-semibold text-slate-700">
                Annual Benefit Realization Override ({currency} or 0.0–1.0 ramp factor per year; optional)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                {Array.from({ length: periodCount }, (_, idx) => String(idx + 1)).map((yr) => (
                  <div key={yr}>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Year {yr}</label>
                    <input
                      type="number"
                      step="any"
                      value={customRampMap[yr] ?? ''}
                      onChange={(e) =>
                        setCustomRampMap((prev) => ({ ...prev, [yr]: e.target.value }))
                      }
                      placeholder="Auto"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded font-mono"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Calculation Method (FM-001..015)</label>
                <select
                  value={calculationMethodId}
                  onChange={(e) => setCalculationMethodId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {VE_CALCULATION_METHOD_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Linked Value Driver</label>
                <select
                  value={valueDriverId}
                  onChange={(e) => setValueDriverId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Select Value Driver --</option>
                  {valueDrivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.value_driver_code} · {d.value_driver_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Linked Value Hypothesis</label>
                <select
                  value={hypothesisId}
                  onChange={(e) => setHypothesisId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Optional Hypothesis Link --</option>
                  {hypotheses.map((h) => (
                    <option key={h.id} value={h.id}>{h.hypothesis_title}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Calculation Logic / Formula Notes</label>
              <textarea
                rows={2}
                value={benefitDesc}
                onChange={(e) => setBenefitDesc(e.target.value)}
                placeholder="Explicit formula basis, unit savings x volume, and customer assumptions..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editingId ? 'Save Benefit Stream' : 'Create Benefit Stream'}
              </button>
            </div>
          </form>
        )}

        {benefitStreams.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No economic benefit streams defined yet. Click <strong>Add Benefit Stream</strong> to begin modeling value generation.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Benefit Stream & Logic</th>
                  <th className="py-3 px-4">Type / Method</th>
                  <th className="py-3 px-4">Run Rate</th>
                  {Array.from({ length: displayCols }, (_, idx) => idx + 1).map((yr) => (
                    <th key={yr} className="py-3 px-3 text-right" title="Click any cell value to edit inline">
                      {periodUnit === 'month' ? `M${yr}` : `Year ${yr}`}
                    </th>
                  ))}
                  <th className="py-3 px-4 text-right">{periodCount}-{periodUnit === 'month' ? 'Mo' : 'Yr'} Total</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {benefitStreams.map((b) => {
                  let rowTotal = 0;
                  const yrVals: number[] = [];
                  for (let t = 1; t <= periodCount; t++) {
                    const rampV = b.ramp_profile?.[String(t)] ?? b.ramp_profile?.[`year_${t}`];
                    let v = 0;
                    if (rampV != null && !isNaN(Number(rampV))) {
                      v = Number(rampV) > 1.0 ? Number(rampV) : b.full_run_rate_value * Number(rampV);
                    } else if (t >= (b.start_period ?? 1)) {
                      if (b.recurrence_type === 'one_time' && t === b.start_period) v = b.full_run_rate_value;
                      else if (b.recurrence_type !== 'one_time') {
                        if (b.duration_periods == null || t < (b.start_period ?? 1) + b.duration_periods) {
                          v = b.full_run_rate_value;
                        }
                      }
                    }
                    rowTotal += v;
                    if (t <= displayCols) yrVals.push(v);
                  }

                  return (
                    <tr key={b.id} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{b.benefit_name}</div>
                        <div className="text-xs text-slate-500 line-clamp-1">{b.benefit_description}</div>
                        {b.value_driver_id && driverMap.has(b.value_driver_id) && (
                          <div className="text-[11px] font-medium text-indigo-600 mt-0.5">
                            Driver: {driverMap.get(b.value_driver_id)}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600">
                        <div>{b.benefit_type}</div>
                        <div className="text-[10px] text-slate-400">{b.calculation_method_id || 'run_rate_ramp'}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                        {fmtCurrency(b.full_run_rate_value, currency)}
                      </td>
                      {yrVals.map((val, idx) => {
                        const periodNum = idx + 1;
                        const isCellEditing =
                          editingCell?.streamId === b.id && editingCell?.period === periodNum;
                        return (
                          <td key={idx} className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                            {isCellEditing ? (
                              <input
                                type="number"
                                autoFocus
                                disabled={savingCell}
                                value={editingCell.value}
                                onChange={(e) =>
                                  setEditingCell({ streamId: b.id, period: periodNum, value: e.target.value })
                                }
                                onBlur={() => handleCommitInlineCell(b)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleCommitInlineCell(b);
                                  } else if (e.key === 'Escape') {
                                    setEditingCell(null);
                                  }
                                }}
                                className="w-24 px-1.5 py-1 text-right text-xs border border-indigo-400 rounded bg-white"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingCell({
                                    streamId: b.id,
                                    period: periodNum,
                                    value: String(Math.round(val))
                                  })
                                }
                                title="Click to edit period value inline"
                                className="px-1.5 py-1 rounded hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
                              >
                                {val > 0 ? fmtCurrency(val, currency) : '—'}
                              </button>
                            )}
                          </td>
                        );
                      })}
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                        {fmtCurrency(rowTotal, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => openEditor(b)}
                          className="p-1.5 text-slate-500 hover:text-indigo-600 rounded hover:bg-slate-100"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStream(b.id)}
                          className="p-1.5 text-slate-500 hover:text-rose-600 rounded hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bottom Next Action */}
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={() => onNavigateSection('step_11')}
          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
        >
          Proceed to Step 11 · Investment & TCO →
        </button>
      </div>
    </div>
  );
};
