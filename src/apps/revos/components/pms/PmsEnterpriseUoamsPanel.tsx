import React, { useEffect, useState } from 'react';
import { Building2, Calculator, CheckCircle2, Lock, Plus, Save, Trash2, AlertTriangle } from 'lucide-react';
import {
  computeEnterpriseIndicativePreview,
  formatPmsMoney,
  PMS_CAPABILITY_STATUSES,
  SUPPORTED_PMS_CURRENCIES,
  type LiveUoamsInspection,
  type PmsAccountPlan,
  type PmsEnterpriseCapabilityPresentation,
  type PmsEnterprisePricingConfig,
  type PmsPricingVersion
} from '../../services/pmsAdminService';

interface PmsEnterpriseUoamsPanelProps {
  version: PmsPricingVersion;
  accountPlans: PmsAccountPlan[];
  enterpriseConfig: PmsEnterprisePricingConfig | null;
  capabilities: PmsEnterpriseCapabilityPresentation[];
  liveUoams: LiveUoamsInspection;
  isEditable: boolean;
  canEdit: boolean;
  busyAction: boolean;
  onSaveEnterpriseConfig: (
    id: string,
    patch: {
      indicative_price_per_seat: number;
      currency_code: string;
      reference_period: 'MONTH' | 'YEAR';
      minimum_term_months: number;
      prepaid_required: boolean;
      minimum_seats: number;
      default_seats: number;
      maximum_display_seats: number | null;
      show_calculator: boolean;
      pricing_disclaimer: string | null;
      contact_sales_label: string;
      contact_sales_route: string;
    }
  ) => Promise<void>;
  onSaveCapability: (
    operation: 'CREATE' | 'UPDATE' | 'DELETE',
    entityId?: string,
    data?: Record<string, any>
  ) => Promise<boolean | void>;
}

export const PmsEnterpriseUoamsPanel: React.FC<PmsEnterpriseUoamsPanelProps> = ({
  version,
  accountPlans,
  enterpriseConfig,
  capabilities,
  liveUoams,
  isEditable,
  canEdit,
  busyAction,
  onSaveEnterpriseConfig,
  onSaveCapability
}) => {
  const readOnly = !isEditable || !canEdit;
  const enterprisePlan = accountPlans.find((p) => p.plan_code === 'ENTERPRISE');

  const [pricePerSeat, setPricePerSeat] = useState('399');
  const [currencyCode, setCurrencyCode] = useState('USD');
  const [referencePeriod, setReferencePeriod] = useState<'MONTH' | 'YEAR'>('MONTH');
  const [minimumTermMonths, setMinimumTermMonths] = useState('24');
  const [prepaidRequired, setPrepaidRequired] = useState(true);
  const [minimumSeats, setMinimumSeats] = useState('1');
  const [defaultSeats, setDefaultSeats] = useState('5');
  const [maxSeats, setMaxSeats] = useState('250');
  const [showCalculator, setShowCalculator] = useState(true);
  const [disclaimer, setDisclaimer] = useState('');
  const [contactLabel, setContactLabel] = useState('Contact Sales');
  const [contactRoute, setContactRoute] = useState('/about/contact');
  const [previewSeats, setPreviewSeats] = useState(5);

  const [newCapCode, setNewCapCode] = useState('');
  const [newCapName, setNewCapName] = useState('');
  const [newCapRef, setNewCapRef] = useState('organizations');
  const [newCapDesc, setNewCapDesc] = useState('');

  useEffect(() => {
    if (!enterpriseConfig) return;
    setPricePerSeat(String(enterpriseConfig.indicative_price_per_seat));
    setCurrencyCode(enterpriseConfig.currency_code);
    setReferencePeriod(enterpriseConfig.reference_period);
    setMinimumTermMonths(String(enterpriseConfig.minimum_term_months));
    setPrepaidRequired(enterpriseConfig.prepaid_required);
    setMinimumSeats(String(enterpriseConfig.minimum_seats));
    setDefaultSeats(String(enterpriseConfig.default_seats));
    setMaxSeats(enterpriseConfig.maximum_display_seats ? String(enterpriseConfig.maximum_display_seats) : '');
    setShowCalculator(enterpriseConfig.show_calculator);
    setDisclaimer(enterpriseConfig.pricing_disclaimer || '');
    setContactLabel(enterpriseConfig.contact_sales_label);
    setContactRoute(enterpriseConfig.contact_sales_route);
    setPreviewSeats(enterpriseConfig.default_seats || 5);
  }, [enterpriseConfig]);

  const numericPrice = Number(pricePerSeat || 0);
  const preview = computeEnterpriseIndicativePreview(
    numericPrice,
    previewSeats,
    referencePeriod,
    Number(minimumTermMonths || 24)
  );

  const handleSaveEnterprise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enterpriseConfig) return;
    await onSaveEnterpriseConfig(enterpriseConfig.id, {
      indicative_price_per_seat: Number(pricePerSeat || 0),
      currency_code: currencyCode,
      reference_period: referencePeriod,
      minimum_term_months: Math.max(1, Number(minimumTermMonths || 24)),
      prepaid_required: prepaidRequired,
      minimum_seats: Math.max(1, Number(minimumSeats || 1)),
      default_seats: Math.max(1, Number(defaultSeats || 5)),
      maximum_display_seats: maxSeats.trim() ? Math.max(1, Number(maxSeats)) : null,
      show_calculator: showCalculator,
      pricing_disclaimer: disclaimer.trim() || null,
      contact_sales_label: contactLabel.trim() || 'Contact Sales',
      contact_sales_route: contactRoute.trim() || '/about/contact'
    });
  };

  return (
    <div className="space-y-6">
      {readOnly && (
        <div className="rounded-xl border border-border bg-bg-surface px-4 py-3 flex items-center gap-2.5 text-xs text-text-secondary">
          <Lock size={14} className="text-amber-500 shrink-0" />
          <span>
            {isEditable
              ? 'Read-only access: your role cannot edit Enterprise pricing or UOAMS verification.'
              : `Version "${version.version_code}" is locked (${version.status}). Clone into a Draft to edit.`}
          </span>
        </div>
      )}

      {/* Enterprise Indicative Commercial Pricing */}
      <form
        onSubmit={handleSaveEnterprise}
        className="rounded-xl border border-border bg-bg-surface overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Building2 size={16} className="text-accent" />
            <div>
              <h3 className="text-sm font-bold text-text-primary">
                Enterprise Offline Contract & Per-Seat Configuration
              </h3>
              <p className="text-xs text-text-secondary">
                Controls indicative per-seat pricing, prepaid contract floor, seat estimator bounds, and Sales CTA routing. Online checkout stays disabled.
              </p>
            </div>
          </div>
          {!readOnly && enterpriseConfig && (
            <button
              type="submit"
              disabled={busyAction}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Save size={13} />
              <span>Save Enterprise Config</span>
            </button>
          )}
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Indicative Price Per Seat (0 = Contact Sales Only)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                disabled={readOnly}
                value={pricePerSeat}
                onChange={(e) => setPricePerSeat(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary tabular-nums font-semibold disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Currency & Billing Reference Period
              </label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  disabled={readOnly}
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value)}
                  className="rounded-lg border border-border bg-bg-primary px-2.5 py-2 text-sm text-text-primary disabled:opacity-60"
                >
                  {SUPPORTED_PMS_CURRENCIES.map((cur) => (
                    <option key={cur} value={cur}>
                      {cur}
                    </option>
                  ))}
                </select>
                <select
                  disabled={readOnly}
                  value={referencePeriod}
                  onChange={(e) => setReferencePeriod(e.target.value as 'MONTH' | 'YEAR')}
                  className="rounded-lg border border-border bg-bg-primary px-2.5 py-2 text-sm text-text-primary disabled:opacity-60"
                >
                  <option value="MONTH">Per Month</option>
                  <option value="YEAR">Per Year</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Minimum Prepaid Term (Months)
              </label>
              <input
                type="number"
                min="1"
                disabled={readOnly}
                value={minimumTermMonths}
                onChange={(e) => setMinimumTermMonths(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary tabular-nums disabled:opacity-60"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-text-secondary mb-1">
                  Min Seats
                </label>
                <input
                  type="number"
                  min="1"
                  disabled={readOnly}
                  value={minimumSeats}
                  onChange={(e) => setMinimumSeats(e.target.value)}
                  className="w-full rounded-lg border border-border bg-bg-primary px-2.5 py-2 text-xs text-text-primary tabular-nums disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-text-secondary mb-1">
                  Default Seats
                </label>
                <input
                  type="number"
                  min="1"
                  disabled={readOnly}
                  value={defaultSeats}
                  onChange={(e) => setDefaultSeats(e.target.value)}
                  className="w-full rounded-lg border border-border bg-bg-primary px-2.5 py-2 text-xs text-text-primary tabular-nums disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-text-secondary mb-1">
                  Max Seats
                </label>
                <input
                  type="number"
                  min="1"
                  disabled={readOnly}
                  value={maxSeats}
                  onChange={(e) => setMaxSeats(e.target.value)}
                  className="w-full rounded-lg border border-border bg-bg-primary px-2.5 py-2 text-xs text-text-primary tabular-nums disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Sales CTA Label
              </label>
              <input
                type="text"
                disabled={readOnly}
                value={contactLabel}
                onChange={(e) => setContactLabel(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Sales CTA Route
              </label>
              <input
                type="text"
                disabled={readOnly}
                value={contactRoute}
                onChange={(e) => setContactRoute(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm font-mono text-text-primary disabled:opacity-60"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Public Commercial Disclaimer
              </label>
              <textarea
                rows={2}
                disabled={readOnly}
                value={disclaimer}
                onChange={(e) => setDisclaimer(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-xs text-text-primary disabled:opacity-60 resize-none"
              />
            </div>

            <div className="sm:col-span-2 flex flex-wrap gap-5 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={prepaidRequired}
                  onChange={(e) => setPrepaidRequired(e.target.checked)}
                  className="rounded border-border accent-accent"
                />
                <span>Prepaid Multi-Year Contract Required</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={showCalculator}
                  onChange={(e) => setShowCalculator(e.target.checked)}
                  className="rounded border-border accent-accent"
                />
                <span>Show Interactive Seat Calculator on /pricing</span>
              </label>
            </div>
          </div>

          {/* Live Enterprise Calculator Preview */}
          <div className="rounded-xl border border-border bg-bg-primary p-4 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
                <Calculator size={14} className="text-accent" />
                <span>Indicative Calculator Preview</span>
              </div>
              <p className="text-[11px] text-text-secondary">
                Simulates public seat estimator behavior (`online_checkout: false` locked).
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-text-secondary">Simulated Seats</span>
                <span className="font-bold text-text-primary tabular-nums">{previewSeats} seats</span>
              </div>
              <input
                type="range"
                min={Math.max(1, Number(minimumSeats || 1))}
                max={Math.max(20, Number(maxSeats || 100))}
                value={previewSeats}
                onChange={(e) => setPreviewSeats(Number(e.target.value))}
                className="w-full accent-accent"
              />
            </div>

            <div className="pt-3 border-t border-border space-y-2 text-xs tabular-nums">
              {numericPrice > 0 ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-text-secondary">Per {referencePeriod.toLowerCase()} total</span>
                    <span className="font-bold text-text-primary">
                      {formatPmsMoney(preview.perPeriodTotal, currencyCode)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-text-secondary">
                      {minimumTermMonths}-month prepaid contract
                    </span>
                    <span className="font-bold text-accent">
                      {formatPmsMoney(preview.minCommitmentTotal, currencyCode)}
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-xs font-semibold text-text-primary">
                  Contact Sales Only Mode Active
                </p>
              )}
              <p className="text-[11px] text-text-secondary leading-relaxed">
                Online Checkout: Disabled (Handled offline by Enterprise Sales at {contactRoute}).
              </p>
            </div>
          </div>
        </div>
      </form>

      {/* UOAMS Enterprise Capabilities Verification */}
      <div className="rounded-xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-text-primary">
              UOAMS Organizational Capabilities & Source Verification
            </h3>
            <p className="text-xs text-text-secondary">
              Enterprise org/seat allocation capabilities inspected against live UOAMS schema tables. Only Verified capabilities can be set visible.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {liveUoams.tables.map((tbl) => (
              <span
                key={tbl.table}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-mono ${
                  tbl.reachable
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                }`}
              >
                {tbl.reachable ? <CheckCircle2 size={11} /> : <AlertTriangle size={11} />}
                <span>{tbl.table}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="divide-y divide-border">
          {capabilities.map((cap) => {
            const liveImplemented = liveUoams.implemented_by_capability_code[cap.capability_code] === true;
            const canPublishCap = cap.implementation_status === 'VERIFIED' && cap.source_verified;

            return (
              <div key={cap.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-text-primary">{cap.capability_code}</span>
                    <span className="text-sm font-semibold text-text-primary">{cap.capability_name}</span>
                    <span className="text-[11px] font-mono text-text-secondary px-2 py-0.5 rounded border border-border bg-bg-primary">
                      {cap.uoams_reference}
                    </span>
                    {liveImplemented ? (
                      <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                        Live UOAMS Reachable
                      </span>
                    ) : (
                      <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                        Unmapped in UOAMS check
                      </span>
                    )}
                  </div>
                  {cap.capability_description && (
                    <p className="text-xs text-text-secondary">{cap.capability_description}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    disabled={readOnly || busyAction}
                    value={cap.implementation_status}
                    onChange={(e) =>
                      void onSaveCapability('UPDATE', cap.id, {
                        implementation_status: e.target.value,
                        source_verified: e.target.value === 'VERIFIED' ? cap.source_verified : false,
                        is_visible: e.target.value === 'VERIFIED' && cap.source_verified ? cap.is_visible : false
                      })
                    }
                    className="rounded-lg border border-border bg-bg-primary px-2.5 py-1.5 text-xs text-text-primary disabled:opacity-60"
                  >
                    {PMS_CAPABILITY_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>

                  <label className="inline-flex items-center gap-1.5 text-xs text-text-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={readOnly || busyAction || cap.implementation_status !== 'VERIFIED'}
                      checked={cap.source_verified}
                      onChange={(e) =>
                        void onSaveCapability('UPDATE', cap.id, {
                          source_verified: e.target.checked,
                          is_visible: e.target.checked ? cap.is_visible : false
                        })
                      }
                      className="rounded border-border accent-accent"
                    />
                    <span>Verified</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-xs text-text-primary cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={readOnly || busyAction || !canPublishCap}
                      checked={cap.is_visible}
                      onChange={(e) =>
                        void onSaveCapability('UPDATE', cap.id, {
                          is_visible: e.target.checked
                        })
                      }
                      className="rounded border-border accent-accent"
                    />
                    <span>Visible</span>
                  </label>

                  {!readOnly && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void onSaveCapability('DELETE', cap.id)}
                      className="p-1.5 rounded border border-border text-text-secondary hover:text-rose-500 hover:border-rose-500"
                      title="Delete capability"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {!readOnly && enterprisePlan && (
          <div className="p-4 bg-bg-primary/50 border-t border-border grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] font-medium text-text-secondary mb-1">
                Code
              </label>
              <input
                type="text"
                placeholder="ORG_SSO_POLICY"
                value={newCapCode}
                onChange={(e) => setNewCapCode(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs font-mono text-text-primary"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-secondary mb-1">
                Capability Name
              </label>
              <input
                type="text"
                placeholder="Centralized Seat Allocation"
                value={newCapName}
                onChange={(e) => setNewCapName(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs text-text-primary"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-secondary mb-1">
                UOAMS Reference
              </label>
              <input
                type="text"
                value={newCapRef}
                onChange={(e) => setNewCapRef(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs font-mono text-text-primary"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-secondary mb-1">
                Description
              </label>
              <input
                type="text"
                placeholder="Public capability summary"
                value={newCapDesc}
                onChange={(e) => setNewCapDesc(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs text-text-primary"
              />
            </div>
            <button
              type="button"
              disabled={busyAction || !newCapCode.trim() || !newCapName.trim()}
              onClick={async () => {
                const ok = await onSaveCapability('CREATE', undefined, {
                  plan_id: enterprisePlan.id,
                  capability_code: newCapCode.trim().toUpperCase(),
                  capability_name: newCapName.trim(),
                  capability_description: newCapDesc.trim() || null,
                  uoams_reference: newCapRef.trim() || 'organizations',
                  implementation_status: 'NOT_VERIFIED',
                  source_verified: false,
                  display_order: capabilities.length + 1,
                  is_visible: false
                });
                if (ok !== false) {
                  setNewCapCode('');
                  setNewCapName('');
                  setNewCapDesc('');
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Plus size={13} />
              <span>Add Capability</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
