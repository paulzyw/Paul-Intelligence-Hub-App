import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Edit3,
  Loader2,
  Plus,
  Save,
  Trash2
} from 'lucide-react';
import {
  VE_COST_CATEGORY_OPTIONS,
  computeClientFinancialPreview,
  valueEngineeringService
} from '../services/valueEngineeringService';
import type {
  VECostCategory,
  VECostStreamRecord,
  VEProjectDetailPayload,
  VEWorkspaceSection
} from '../types';

export interface VEInvestmentTCOViewProps {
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

export const VEInvestmentTCOView: React.FC<VEInvestmentTCOViewProps> = ({
  detail,
  organizationId,
  onRefreshProject,
  onNavigateSection,
  onNotice,
  onError
}) => {
  const { project, workflow_steps } = detail;
  const financialModel = detail.financial_model;
  const costStreams = detail.cost_streams || [];
  const benefitStreams = detail.benefit_streams || [];
  const step11 = workflow_steps.find((s) => s.step_number === 11);

  const [modelName, setModelName] = useState(
    financialModel?.model_name || `${project.project_name} Financial Model`
  );
  const [currency, setCurrency] = useState(financialModel?.reporting_currency || 'USD');
  const [periodUnit, setPeriodUnit] = useState<'year' | 'month'>(
    financialModel?.analysis_period_unit === 'month' ? 'month' : 'year'
  );
  const [periodCount, setPeriodCount] = useState(String(financialModel?.analysis_period_count || 3));
  const [discountRatePct, setDiscountRatePct] = useState(
    String(((financialModel?.annual_discount_rate ?? 0.095) * 100).toFixed(2))
  );
  const [cashFlowTiming, setCashFlowTiming] = useState<'end_of_period' | 'start_of_period'>(
    financialModel?.cash_flow_timing || 'end_of_period'
  );
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setModelName(financialModel?.model_name || `${project.project_name} Financial Model`);
    setCurrency(financialModel?.reporting_currency || 'USD');
    setPeriodUnit(financialModel?.analysis_period_unit === 'month' ? 'month' : 'year');
    setPeriodCount(String(financialModel?.analysis_period_count || 3));
    setDiscountRatePct(String(((financialModel?.annual_discount_rate ?? 0.095) * 100).toFixed(2)));
    setCashFlowTiming(financialModel?.cash_flow_timing || 'end_of_period');
  }, [financialModel, project.project_name]);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [costName, setCostName] = useState('');
  const [costDesc, setCostDesc] = useState('');
  const [costCategory, setCostCategory] = useState<VECostCategory>('initial_investment');
  const [costType, setCostType] = useState('implementation');
  const [amount, setAmount] = useState('');
  const [startPeriod, setStartPeriod] = useState('0');
  const [durationPeriods, setDurationPeriods] = useState('');
  const [recurrence, setRecurrence] = useState<'one_time' | 'recurring'>('one_time');
  const [savingCost, setSavingCost] = useState(false);
  const [updatingStep, setUpdatingStep] = useState(false);
  const [inlineCostCell, setInlineCostCell] = useState<{ streamId: string; value: string } | null>(null);
  const [savingInlineCost, setSavingInlineCost] = useState(false);

  const maxHorizon = periodUnit === 'month' ? 120 : 20;
  const numPeriods = Math.max(1, Math.min(maxHorizon, Number(periodCount) || (periodUnit === 'month' ? 36 : 3)));

  const preview = useMemo(
    () =>
      computeClientFinancialPreview({
        periodCount: numPeriods,
        periodUnit,
        discountRate: (Number(discountRatePct) || 9.5) / 100,
        cashFlowTiming,
        benefitStreams,
        costStreams
      }),
    [numPeriods, periodUnit, discountRatePct, cashFlowTiming, benefitStreams, costStreams]
  );

  const ensureModel = async (): Promise<string> => {
    if (financialModel?.id) return financialModel.id;
    const created = await valueEngineeringService.upsertFinancialModel(
      {
        ve_project_id: project.id,
        model_name: modelName.trim() || `${project.project_name} Financial Model`,
        reporting_currency: currency.trim() || 'USD',
        analysis_period_count: numPeriods,
        analysis_period_unit: periodUnit,
        annual_discount_rate: (Number(discountRatePct) || 9.5) / 100,
        cash_flow_timing: cashFlowTiming
      },
      { organizationId }
    );
    await onRefreshProject();
    return created.id;
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingSettings(true);
      await valueEngineeringService.upsertFinancialModel(
        {
          ve_project_id: project.id,
          model_name: modelName.trim(),
          reporting_currency: currency.trim() || 'USD',
          analysis_period_count: numPeriods,
          analysis_period_unit: periodUnit,
          annual_discount_rate: Math.max(0, Number(discountRatePct) || 0) / 100,
          cash_flow_timing: cashFlowTiming
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice('Financial model parameters saved.');
    } catch (err: any) {
      onError(err?.message || 'Failed to save model parameters.');
    } finally {
      setSavingSettings(false);
    }
  };

  const openEditor = (existing?: VECostStreamRecord) => {
    if (existing) {
      setEditingId(existing.id);
      setCostName(existing.cost_name);
      setCostDesc(existing.cost_description || '');
      setCostCategory(existing.cost_category || 'recurring_cost');
      setCostType(existing.cost_type || 'subscription');
      setAmount(String(existing.amount || 0));
      setStartPeriod(String(existing.start_period ?? 0));
      setDurationPeriods(existing.duration_periods != null ? String(existing.duration_periods) : '');
      setRecurrence(existing.recurrence_type || 'recurring');
    } else {
      setEditingId(null);
      setCostName('');
      setCostDesc('');
      setCostCategory('initial_investment');
      setCostType('implementation');
      setAmount('');
      setStartPeriod('0');
      setDurationPeriods('');
      setRecurrence('one_time');
    }
    setEditorOpen(true);
  };

  const handleCategoryChange = (cat: VECostCategory) => {
    setCostCategory(cat);
    if (!editingId) {
      if (cat === 'initial_investment') {
        setCostType('implementation');
        setStartPeriod('0');
        setRecurrence('one_time');
        setDurationPeriods('');
      } else {
        setCostType('subscription');
        setStartPeriod('1');
        setRecurrence('recurring');
      }
    }
  };

  const handleSaveCost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!costName.trim()) {
      onError('Cost item name is required.');
      return;
    }
    try {
      setSavingCost(true);
      const modelId = await ensureModel();
      await valueEngineeringService.upsertCostStream(
        {
          ve_project_id: project.id,
          financial_model_id: modelId,
          stream_id: editingId,
          cost_name: costName.trim(),
          cost_description: costDesc.trim(),
          cost_category: costCategory,
          cost_type: costType.trim() || 'services',
          amount: Math.max(0, Number(amount || 0)),
          currency_code: currency,
          start_period: Math.max(0, Number(startPeriod || 0)),
          duration_periods: durationPeriods.trim() !== '' ? Number(durationPeriods) : null,
          recurrence_type: recurrence,
          is_active: true
        },
        { organizationId }
      );
      setEditorOpen(false);
      await onRefreshProject();
      onNotice(editingId ? 'Cost stream updated.' : 'Investment / cost stream added.');
    } catch (err: any) {
      onError(err?.message || 'Failed to save cost stream.');
    } finally {
      setSavingCost(false);
    }
  };

  const handleCommitInlineCost = async (stream: VECostStreamRecord) => {
    if (!inlineCostCell || inlineCostCell.streamId !== stream.id) return;
    const parsedVal = Number(inlineCostCell.value);
    if (isNaN(parsedVal) || parsedVal < 0) {
      setInlineCostCell(null);
      return;
    }
    try {
      setSavingInlineCost(true);
      await valueEngineeringService.upsertCostStream(
        {
          ve_project_id: project.id,
          financial_model_id: stream.financial_model_id,
          stream_id: stream.id,
          cost_name: stream.cost_name,
          cost_description: stream.cost_description,
          cost_category: stream.cost_category,
          cost_type: stream.cost_type,
          amount: parsedVal,
          currency_code: stream.currency_code,
          start_period: stream.start_period,
          duration_periods: stream.duration_periods,
          recurrence_type: stream.recurrence_type,
          is_active: stream.is_active
        },
        { organizationId }
      );
      setInlineCostCell(null);
      await onRefreshProject();
      onNotice(`Updated amount for '${stream.cost_name}'.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to update cost amount.');
    } finally {
      setSavingInlineCost(false);
    }
  };

  const handleDeleteCost = async (id: string) => {
    try {
      await valueEngineeringService.deleteCostStream(project.id, id, { organizationId });
      await onRefreshProject();
      onNotice('Cost stream deleted.');
    } catch (err: any) {
      onError(err?.message || 'Failed to delete cost stream.');
    }
  };

  const handleToggleStep11 = async () => {
    try {
      setUpdatingStep(true);
      const nextStatus = step11?.workflow_status === 'completed' ? 'in_progress' : 'completed';
      await valueEngineeringService.updateWorkflowStepStatus(
        {
          ve_project_id: project.id,
          step_number: 11,
          workflow_status: nextStatus
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(nextStatus === 'completed' ? 'Step 11 marked completed.' : 'Step 11 reopened.');
    } catch (err: any) {
      onError(err?.message || 'Failed to update step status.');
    } finally {
      setUpdatingStep(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-bg-surface border border-border rounded-2xl p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
            <Coins className="w-4 h-4" />
            Step 11 · Investment, TCO & Discount Rate Configuration
          </div>
          <h2 className="text-xl font-bold text-text-primary">
            Total Cost of Ownership (TCO) & Financial Parameters
          </h2>
          <p className="text-sm text-text-secondary">
            Define Year 0 implementation capital, ongoing subscription/services expenditures, and
            the project discount rate (Hurdle Rate / WACC).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openEditor()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Cost Item
          </button>
          <button
            type="button"
            onClick={handleToggleStep11}
            disabled={updatingStep || costStreams.length === 0}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
              step11?.workflow_status === 'completed'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                : 'bg-bg-primary text-text-primary border-border hover:border-accent/40 disabled:opacity-40'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {step11?.workflow_status === 'completed' ? 'Completed' : 'Mark Step 11 Complete'}
          </button>
        </div>
      </div>

      {/* Model Configuration Parameters */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-bg-surface border border-border rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text-primary">Model Financial Parameters</h3>
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-bg-primary border border-border text-text-primary text-xs font-semibold hover:border-accent/60 disabled:opacity-50 cursor-pointer"
          >
            {savingSettings ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Model Parameters
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-text-primary mb-1">Model Title</label>
            <input
              type="text"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-primary mb-1">Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="CAD">CAD (C$)</option>
              <option value="AUD">AUD (A$)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-primary mb-1">Granularity</label>
            <select
              value={periodUnit}
              onChange={(e) => {
                const next = e.target.value === 'month' ? 'month' : 'year';
                setPeriodUnit(next);
                if (next === 'month' && Number(periodCount) <= 10) setPeriodCount('36');
                if (next === 'year' && Number(periodCount) > 20) setPeriodCount('3');
              }}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="year">Annual (Years)</option>
              <option value="month">Monthly (Months)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-primary mb-1">
              Horizon ({periodUnit === 'month' ? 'Months' : 'Years'})
            </label>
            <input
              type="number"
              min={1}
              max={maxHorizon}
              value={periodCount}
              onChange={(e) => setPeriodCount(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary font-mono focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-primary mb-1">Annual Discount Rate (%)</label>
            <input
              type="number"
              step="0.1"
              min={0}
              max={100}
              value={discountRatePct}
              onChange={(e) => setDiscountRatePct(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary font-mono focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="flex items-center gap-6 text-xs text-text-secondary">
          <span className="font-semibold text-text-primary">Cash Flow Timing:</span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="cf_timing"
              checked={cashFlowTiming === 'end_of_period'}
              onChange={() => setCashFlowTiming('end_of_period')}
              className="accent-accent"
            />
            End of Period (Standard NPV)
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="cf_timing"
              checked={cashFlowTiming === 'start_of_period'}
              onChange={() => setCashFlowTiming('start_of_period')}
              className="accent-accent"
            />
            Start of Period
          </label>
        </div>
      </form>

      {/* TCO Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-bg-surface border border-border rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
            Year 0 Initial Implementation
          </div>
          <div className="text-xl font-bold text-text-primary font-mono tabular-nums mt-1">
            {fmtCurrency(preview.metrics.total_initial_investment, currency)}
          </div>
        </div>
        <div className="bg-bg-surface border border-border rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
            {numPeriods}-{periodUnit === 'month' ? 'Month' : 'Year'} Recurring Costs
          </div>
          <div className="text-xl font-bold text-text-primary font-mono tabular-nums mt-1">
            {fmtCurrency(preview.metrics.total_recurring_costs, currency)}
          </div>
        </div>
        <div className="bg-accent/10 border border-accent/30 rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-accent">
            Total Cost of Ownership ({numPeriods}-{periodUnit === 'month' ? 'Mo' : 'Yr'} TCO)
          </div>
          <div className="text-xl font-bold text-text-primary font-mono tabular-nums mt-1">
            {fmtCurrency(preview.metrics.total_tco, currency)}
          </div>
        </div>
      </div>

      {/* Cost Streams Table */}
      <div className="bg-bg-surface border border-border rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-text-primary">Investment & Recurring Cost Line Items</h3>
            <p className="text-xs text-text-secondary">
              Separates upfront implementation capital from multi-year subscription and services outlays
            </p>
          </div>
          <span className="text-xs font-semibold text-text-secondary tabular-nums">{costStreams.length} line items</span>
        </div>

        {editorOpen && (
          <form onSubmit={handleSaveCost} className="p-6 bg-bg-primary/60 border-b border-border space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-text-primary mb-1">Cost Line Item Name *</label>
                <input
                  type="text"
                  value={costName}
                  onChange={(e) => setCostName(e.target.value)}
                  placeholder="e.g., Initial Implementation & Data Integration"
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Cost Category</label>
                <select
                  value={costCategory}
                  onChange={(e) => handleCategoryChange(e.target.value as VECostCategory)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                >
                  {VE_COST_CATEGORY_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">
                  Amount per Period ({currency}) *
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="450000"
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary font-mono focus:outline-none focus:border-accent"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Cost Type</label>
                <input
                  type="text"
                  value={costType}
                  onChange={(e) => setCostType(e.target.value)}
                  placeholder="subscription, services, license"
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Recurrence</label>
                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as any)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                >
                  <option value="one_time">One-Time</option>
                  <option value="recurring">Recurring Annual</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Start Year (0 = Initial)</label>
                <input
                  type="number"
                  min={0}
                  max={numPeriods}
                  value={startPeriod}
                  onChange={(e) => setStartPeriod(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary font-mono focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Duration (Years)</label>
                <input
                  type="number"
                  min={1}
                  max={numPeriods}
                  value={durationPeriods}
                  onChange={(e) => setDurationPeriods(e.target.value)}
                  placeholder={recurrence === 'one_time' ? '1' : 'All'}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary font-mono focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">Commercial & Deployment Notes</label>
              <textarea
                rows={2}
                value={costDesc}
                onChange={(e) => setCostDesc(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCost}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {savingCost && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editingId ? 'Save Cost Changes' : 'Add Cost Item'}
              </button>
            </div>
          </form>
        )}

        {costStreams.length === 0 ? (
          <div className="p-10 text-center text-sm text-text-secondary">
            No investment or recurring cost streams added yet. Click <strong className="text-text-primary">Add Cost Item</strong> to enter implementation and subscription outlays.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-bg-primary/60 text-[11px] font-bold uppercase tracking-wider text-text-secondary">
                  <th className="py-3 px-4">Cost Component</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Timing / Recurrence</th>
                  <th className="py-3 px-4 text-right">Amount / Period</th>
                  <th className="py-3 px-4 text-right">Total Spend</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {costStreams.map((c) => {
                  let totalSpend = 0;
                  for (let t = 0; t <= numPeriods; t++) {
                    if (c.cost_category === 'initial_investment') {
                      if (t === (c.start_period ?? 0)) totalSpend += c.amount;
                    } else if (t >= (c.start_period ?? 1)) {
                      if (c.recurrence_type === 'one_time' && t === c.start_period) totalSpend += c.amount;
                      else if (c.recurrence_type !== 'one_time') {
                        if (c.duration_periods == null || t < (c.start_period ?? 1) + c.duration_periods) {
                          totalSpend += c.amount;
                        }
                      }
                    }
                  }

                  return (
                    <tr key={c.id} className="hover:bg-bg-primary/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-text-primary">{c.cost_name}</div>
                        {c.cost_description && (
                          <div className="text-xs text-text-secondary line-clamp-1">{c.cost_description}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-text-secondary">
                        {c.cost_category === 'initial_investment' ? 'Initial (Year 0)' : 'Recurring Opex'} · {c.cost_type}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-text-secondary">
                        Start Year {c.start_period} · {c.recurrence_type.replace('_', '-')}
                        {c.duration_periods != null ? ` (${c.duration_periods} yrs)` : ''}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-text-primary">
                        {inlineCostCell?.streamId === c.id ? (
                          <input
                            type="number"
                            autoFocus
                            disabled={savingInlineCost}
                            value={inlineCostCell.value}
                            onChange={(e) => setInlineCostCell({ streamId: c.id, value: e.target.value })}
                            onBlur={() => handleCommitInlineCost(c)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleCommitInlineCost(c);
                              } else if (e.key === 'Escape') {
                                setInlineCostCell(null);
                              }
                            }}
                            className="w-28 px-2 py-1 text-right text-xs border border-accent rounded bg-bg-primary text-text-primary focus:outline-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setInlineCostCell({ streamId: c.id, value: String(c.amount || 0) })}
                            title="Click to edit amount inline"
                            className="px-1.5 py-1 rounded hover:bg-accent/15 hover:text-accent transition-colors cursor-pointer"
                          >
                            {fmtCurrency(c.amount, currency)}
                          </button>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-text-primary">
                        {fmtCurrency(totalSpend, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => openEditor(c)}
                          className="p-1.5 text-text-secondary hover:text-accent rounded hover:bg-bg-primary cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCost(c.id)}
                          className="p-1.5 text-text-secondary hover:text-rose-500 rounded hover:bg-rose-500/10 cursor-pointer"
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
          onClick={() => onNavigateSection('step_12')}
          className="px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 cursor-pointer"
        >
          Proceed to Step 12 · Financial Outcomes & Cash Flow →
        </button>
      </div>
    </div>
  );
};
