import React, { useEffect, useRef, useState } from 'react';
import { FileText, HelpCircle, Lock, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import {
  PMS_BENEFIT_CATEGORIES,
  type PmsAccountPlan,
  type PmsPageContentBlock,
  type PmsPlanBenefitProfile,
  type PmsPlanVersionConfig,
  type PmsPricingVersion
} from '../../services/pmsAdminService';

interface PmsCopyBenefitsContentPanelProps {
  version: PmsPricingVersion;
  accountPlans: PmsAccountPlan[];
  planConfigs: PmsPlanVersionConfig[];
  benefitProfiles: PmsPlanBenefitProfile[];
  pageContents: PmsPageContentBlock[];
  isEditable: boolean;
  canEditCopy: boolean;
  canManageFaqs: boolean;
  busyAction: boolean;
  liveFreeValidityDays?: number | null;
  onSavePlanConfig: (planConfigId: string, data: Record<string, any>) => Promise<void>;
  onSaveBenefit: (
    operation: 'CREATE' | 'UPDATE' | 'DELETE',
    entityId?: string,
    data?: Record<string, any>
  ) => Promise<boolean | void>;
  onSavePageContent: (
    operation: 'CREATE' | 'UPDATE' | 'DELETE',
    entityId?: string,
    data?: Record<string, any>
  ) => Promise<boolean | void>;
}

interface PlanCopyDraft {
  display_name: string;
  display_badge: string;
  highlighted: boolean;
  short_description: string;
  long_description: string;
  target_customer_description: string;
  value_proposition: string;
  validity_days: string;
  cta_label: string;
  cta_route: string;
  is_visible: boolean;
}

const extractTextBody = (body: any): string => {
  if (typeof body === 'string') return body;
  if (body && typeof body === 'object') {
    if (typeof body.text === 'string') return body.text;
    return JSON.stringify(body, null, 2);
  }
  return '';
};

const extractFaqArray = (body: any): Array<{ question: string; answer: string }> => {
  if (!Array.isArray(body)) return [];
  return body.map((item) => ({
    question: String(item?.question || ''),
    answer: String(item?.answer || '')
  }));
};

export const PmsCopyBenefitsContentPanel: React.FC<PmsCopyBenefitsContentPanelProps> = ({
  version,
  accountPlans,
  planConfigs,
  benefitProfiles,
  pageContents,
  isEditable,
  canEditCopy,
  canManageFaqs,
  busyAction,
  liveFreeValidityDays,
  onSavePlanConfig,
  onSaveBenefit,
  onSavePageContent
}) => {
  const copyReadOnly = !isEditable || !canEditCopy;
  const faqReadOnly = !isEditable || !canManageFaqs;

  const planById = new Map(accountPlans.map((p) => [p.id, p]));
  const [planDrafts, setPlanDrafts] = useState<Record<string, PlanCopyDraft>>({});
  const [benefitPlanFilter, setBenefitPlanFilter] = useState<string>('ALL');

  const [newBenefitPlanId, setNewBenefitPlanId] = useState<string>('');
  const [newBenefitCode, setNewBenefitCode] = useState<string>('');
  const [newBenefitTitle, setNewBenefitTitle] = useState<string>('');
  const [newBenefitDesc, setNewBenefitDesc] = useState<string>('');
  const [newBenefitCategory, setNewBenefitCategory] = useState<string>('CORE_CAPABILITY');

  const [contentTextDrafts, setContentTextDrafts] = useState<Record<string, { title: string; text: string; visible: boolean }>>({});
  const [faqDrafts, setFaqDrafts] = useState<Record<string, { title: string; items: Array<{ question: string; answer: string }>; visible: boolean }>>({});

  const [newBlockKey, setNewBlockKey] = useState('');
  const [newBlockType, setNewBlockType] = useState<'TEXT' | 'FAQ_LIST'>('TEXT');
  const [newBlockTitle, setNewBlockTitle] = useState('');
  const [newBlockLocation, setNewBlockLocation] = useState('NOTICES');
  const [newBlockText, setNewBlockText] = useState('');

  const syncedContentSigRef = useRef<Record<string, string>>({});

  useEffect(() => {
    const map: Record<string, PlanCopyDraft> = {};
    for (const c of planConfigs) {
      map[c.id] = {
        display_name: c.display_name,
        display_badge: c.display_badge || '',
        highlighted: c.highlighted,
        short_description: c.short_description || '',
        long_description: c.long_description || '',
        target_customer_description: c.target_customer_description || '',
        value_proposition: c.value_proposition || '',
        validity_days: c.validity_days !== null && c.validity_days !== undefined ? String(c.validity_days) : '',
        cta_label: c.cta_label,
        cta_route: c.cta_route || '',
        is_visible: c.is_visible
      };
    }
    setPlanDrafts(map);
    if (
      accountPlans.length > 0 &&
      (!newBenefitPlanId || !accountPlans.some((p) => p.id === newBenefitPlanId))
    ) {
      setNewBenefitPlanId(accountPlans[0].id);
    }
  }, [planConfigs, accountPlans, newBenefitPlanId]);

  useEffect(() => {
    const prevSigs = syncedContentSigRef.current;
    const nextSigs: Record<string, string> = {};
    for (const block of pageContents) {
      nextSigs[block.id] = JSON.stringify({
        t: block.content_title || '',
        b: block.content_body,
        v: block.is_visible
      });
    }

    setContentTextDrafts((prev) => {
      const next: Record<string, { title: string; text: string; visible: boolean }> = {};
      for (const block of pageContents) {
        if (block.content_type === 'FAQ_LIST') continue;
        if (prev[block.id] && prevSigs[block.id] === nextSigs[block.id]) {
          next[block.id] = prev[block.id];
        } else {
          next[block.id] = {
            title: block.content_title || block.content_key,
            text: extractTextBody(block.content_body),
            visible: block.is_visible
          };
        }
      }
      return next;
    });

    setFaqDrafts((prev) => {
      const next: Record<string, { title: string; items: Array<{ question: string; answer: string }>; visible: boolean }> = {};
      for (const block of pageContents) {
        if (block.content_type !== 'FAQ_LIST') continue;
        if (prev[block.id] && prevSigs[block.id] === nextSigs[block.id]) {
          next[block.id] = prev[block.id];
        } else {
          next[block.id] = {
            title: block.content_title || 'Frequently Asked Questions',
            items: extractFaqArray(block.content_body),
            visible: block.is_visible
          };
        }
      }
      return next;
    });

    syncedContentSigRef.current = nextSigs;
  }, [pageContents]);

  const filteredBenefits =
    benefitPlanFilter === 'ALL'
      ? benefitProfiles
      : benefitProfiles.filter((b) => b.plan_id === benefitPlanFilter);

  return (
    <div className="space-y-6">
      {copyReadOnly && (
        <div className="rounded-xl border border-border bg-bg-surface px-4 py-3 flex items-center gap-2.5 text-xs text-text-secondary">
          <Lock size={14} className="text-amber-500 shrink-0" />
          <span>
            {isEditable
              ? 'Read-only access for plan copy editing.'
              : `Version "${version.version_code}" is locked (${version.status}). Clone into a Draft to edit plan copy, benefits, or FAQs.`}
          </span>
        </div>
      )}

      {/* 1. Plan Metadata, Descriptions & CTAs */}
      <div className="rounded-xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center gap-2">
          <FileText size={16} className="text-accent" />
          <div>
            <h3 className="text-sm font-bold text-text-primary">
              Public Plan Titles, Badges, Descriptions & CTA Routing
            </h3>
            <p className="text-xs text-text-secondary">
              Free maps to Free (validity synced from EFME ENT-010: {liveFreeValidityDays ?? 7}-day); Paid maps to Professional; Super Paid maps to Elite; Enterprise routes offline to Contact Sales. Leave Paid/Elite CTA routes blank until Paddle checkout is added.
            </p>
          </div>
        </div>

        <div className="divide-y divide-border">
          {planConfigs.map((cfg) => {
            const plan = planById.get(cfg.plan_id);
            const draft = planDrafts[cfg.id];
            if (!draft) return null;
            const isFree = plan?.plan_code === 'FREE';

            return (
              <div key={cfg.id} className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold text-text-primary">
                      {plan?.plan_code}
                    </span>
                    <span className="text-xs text-text-secondary">
                      Internal role: <code className="font-mono">{plan?.efme_role_key}</code>
                    </span>
                  </div>
                  {!copyReadOnly && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() =>
                        void onSavePlanConfig(cfg.id, {
                          display_name: draft.display_name.trim(),
                          display_badge: draft.display_badge.trim() || null,
                          highlighted: draft.highlighted,
                          short_description: draft.short_description.trim() || null,
                          long_description: draft.long_description.trim() || null,
                          target_customer_description: draft.target_customer_description.trim() || null,
                          value_proposition: draft.value_proposition.trim() || null,
                          validity_days: isFree
                            ? (liveFreeValidityDays ?? cfg.validity_days ?? 7)
                            : draft.validity_days.trim()
                              ? Number(draft.validity_days)
                              : null,
                          cta_label: draft.cta_label.trim(),
                          cta_route: draft.cta_route.trim(),
                          is_visible: draft.is_visible
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                    >
                      <Save size={13} />
                      <span>Save {draft.display_name}</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-text-secondary mb-1">
                      Public Display Name
                    </label>
                    <input
                      type="text"
                      disabled={copyReadOnly}
                      value={draft.display_name}
                      onChange={(e) =>
                        setPlanDrafts((p) => ({ ...p, [cfg.id]: { ...p[cfg.id], display_name: e.target.value } }))
                      }
                      className="w-full rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-text-secondary mb-1">
                      Plan Badge
                    </label>
                    <input
                      type="text"
                      disabled={copyReadOnly}
                      placeholder="Most Popular"
                      value={draft.display_badge}
                      onChange={(e) =>
                        setPlanDrafts((p) => ({ ...p, [cfg.id]: { ...p[cfg.id], display_badge: e.target.value } }))
                      }
                      className="w-full rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-text-secondary mb-1">
                      CTA Button Label
                    </label>
                    <input
                      type="text"
                      disabled={copyReadOnly}
                      value={draft.cta_label}
                      onChange={(e) =>
                        setPlanDrafts((p) => ({ ...p, [cfg.id]: { ...p[cfg.id], cta_label: e.target.value } }))
                      }
                      className="w-full rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-text-secondary mb-1">
                      CTA Route {isFree ? '(Fixed Signup)' : '(Blank Allowed pre-Paddle)'}
                    </label>
                    <input
                      type="text"
                      disabled={copyReadOnly}
                      placeholder={plan?.plan_code === 'PAID' || plan?.plan_code === 'SUPER_PAID' ? '(deferred for Paddle)' : '/auth?mode=signup'}
                      value={draft.cta_route}
                      onChange={(e) =>
                        setPlanDrafts((p) => ({ ...p, [cfg.id]: { ...p[cfg.id], cta_route: e.target.value } }))
                      }
                      className="w-full rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs font-mono text-text-primary disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-text-secondary mb-1">
                      Short Public Summary
                    </label>
                    <textarea
                      rows={2}
                      disabled={copyReadOnly}
                      value={draft.short_description}
                      onChange={(e) =>
                        setPlanDrafts((p) => ({
                          ...p,
                          [cfg.id]: { ...p[cfg.id], short_description: e.target.value }
                        }))
                      }
                      className="w-full rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary disabled:opacity-60 resize-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-text-secondary mb-1">
                      Target Customer Description (Card Footer)
                    </label>
                    <textarea
                      rows={2}
                      disabled={copyReadOnly}
                      placeholder="Short note shown just above the card CTA button"
                      value={draft.target_customer_description}
                      onChange={(e) =>
                        setPlanDrafts((p) => ({
                          ...p,
                          [cfg.id]: { ...p[cfg.id], target_customer_description: e.target.value }
                        }))
                      }
                      className="w-full rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary disabled:opacity-60 resize-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-text-secondary mb-1">
                      Value Proposition
                    </label>
                    <textarea
                      rows={2}
                      disabled={copyReadOnly}
                      value={draft.value_proposition}
                      onChange={(e) =>
                        setPlanDrafts((p) => ({
                          ...p,
                          [cfg.id]: { ...p[cfg.id], value_proposition: e.target.value }
                        }))
                      }
                      className="w-full rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary disabled:opacity-60 resize-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-5 text-xs">
                  <label className="inline-flex items-center gap-2 text-text-primary cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={copyReadOnly}
                      checked={draft.highlighted}
                      onChange={(e) =>
                        setPlanDrafts((p) => ({ ...p, [cfg.id]: { ...p[cfg.id], highlighted: e.target.checked } }))
                      }
                      className="rounded border-border accent-accent"
                    />
                    <span>Highlight Featured Card</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-text-primary cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={copyReadOnly}
                      checked={draft.is_visible}
                      onChange={(e) =>
                        setPlanDrafts((p) => ({ ...p, [cfg.id]: { ...p[cfg.id], is_visible: e.target.checked } }))
                      }
                      className="rounded border-border accent-accent"
                    />
                    <span>Visible on Public Page</span>
                  </label>
                  {isFree && (
                    <span className="text-[11px] font-mono text-text-secondary">
                      Validity synced to {liveFreeValidityDays ?? cfg.validity_days ?? 7} days (EFME ENT-010)
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Plan Benefit Profiles */}
      <div className="rounded-xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-accent" />
            <div>
              <h3 className="text-sm font-bold text-text-primary">Plan Highlights & Benefit Bullets</h3>
              <p className="text-xs text-text-secondary">
                Concise customer-facing bullets displayed directly on public pricing cards.
              </p>
            </div>
          </div>
          <select
            value={benefitPlanFilter}
            onChange={(e) => setBenefitPlanFilter(e.target.value)}
            className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary"
          >
            <option value="ALL">All Plans</option>
            {accountPlans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.plan_code} ({p.efme_role_key})
              </option>
            ))}
          </select>
        </div>

        <div className="divide-y divide-border">
          {filteredBenefits.map((b) => {
            const plan = planById.get(b.plan_id);
            return (
              <div key={b.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded border border-border bg-bg-primary text-[10px] font-mono font-bold text-text-secondary">
                      {plan?.plan_code}
                    </span>
                    <span className="text-xs font-semibold text-text-primary">{b.benefit_title}</span>
                    <span className="text-[10px] font-mono text-text-secondary">
                      [{b.benefit_category}]
                    </span>
                  </div>
                  <p className="text-xs text-text-secondary">{b.benefit_description}</p>
                </div>

                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-text-primary cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={copyReadOnly || busyAction}
                      checked={b.is_visible}
                      onChange={(e) =>
                        void onSaveBenefit('UPDATE', b.id, { is_visible: e.target.checked })
                      }
                      className="rounded border-border accent-accent"
                    />
                    <span>Visible</span>
                  </label>
                  {!copyReadOnly && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void onSaveBenefit('DELETE', b.id)}
                      className="p-1.5 rounded border border-border text-text-secondary hover:text-rose-500 hover:border-rose-500"
                      title="Delete benefit"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {filteredBenefits.length === 0 && (
            <p className="px-5 py-4 text-xs text-text-secondary">No benefit bullets found for this filter.</p>
          )}
        </div>

        {!copyReadOnly && (
          <div className="p-4 bg-bg-primary/50 border-t border-border flex flex-col lg:flex-row lg:items-end gap-2.5">
            <div className="w-full lg:w-28 shrink-0">
              <label className="block text-[11px] font-medium text-text-secondary mb-1">Plan</label>
              <select
                value={newBenefitPlanId}
                onChange={(e) => setNewBenefitPlanId(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs text-text-primary"
              >
                {accountPlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.plan_code}
                  </option>
                ))}
              </select>
            </div>
            <div className="w-full lg:w-36 shrink-0">
              <label className="block text-[11px] font-medium text-text-secondary mb-1">Code</label>
              <input
                type="text"
                placeholder="PRO_AI_CREDITS"
                value={newBenefitCode}
                onChange={(e) => setNewBenefitCode(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs font-mono text-text-primary"
              />
            </div>
            <div className="w-full lg:flex-1 min-w-0">
              <label className="block text-[11px] font-medium text-text-secondary mb-1">Title</label>
              <input
                type="text"
                placeholder="500 Monthly AI Credits"
                value={newBenefitTitle}
                onChange={(e) => setNewBenefitTitle(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs text-text-primary"
              />
            </div>
            <div className="w-full lg:flex-[1.3] min-w-0">
              <label className="block text-[11px] font-medium text-text-secondary mb-1">Description</label>
              <input
                type="text"
                placeholder="Full GTMOS & Pipeline AI execution"
                value={newBenefitDesc}
                onChange={(e) => setNewBenefitDesc(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs text-text-primary"
              />
            </div>
            <div className="flex items-end gap-2 shrink-0 w-full lg:w-auto">
              <div className="min-w-0 flex-1 lg:w-36 lg:flex-none">
                <label className="block text-[11px] font-medium text-text-secondary mb-1">Category</label>
                <select
                  value={newBenefitCategory}
                  onChange={(e) => setNewBenefitCategory(e.target.value)}
                  className="w-full rounded-lg border border-border bg-bg-surface px-2 py-1.5 text-xs text-text-primary"
                >
                  {PMS_BENEFIT_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={busyAction || !newBenefitPlanId || !newBenefitCode.trim() || !newBenefitTitle.trim() || !newBenefitDesc.trim()}
                onClick={async () => {
                  const ok = await onSaveBenefit('CREATE', undefined, {
                    plan_id: newBenefitPlanId,
                    benefit_code: newBenefitCode.trim().toUpperCase(),
                    benefit_title: newBenefitTitle.trim(),
                    benefit_description: newBenefitDesc.trim(),
                    benefit_category: newBenefitCategory,
                    source_system: 'PMS',
                    display_order: benefitProfiles.length + 1,
                    is_visible: true
                  });
                  if (ok !== false) {
                    setNewBenefitCode('');
                    setNewBenefitTitle('');
                    setNewBenefitDesc('');
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50 shrink-0 whitespace-nowrap"
              >
                <Plus size={13} />
                <span>Add</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 3. Public Notices, Disclaimers & FAQs */}
      <div className="rounded-xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center gap-2">
          <HelpCircle size={16} className="text-accent" />
          <div>
            <h3 className="text-sm font-bold text-text-primary">
              Public Page Hero Copy, Commercial Disclosures & FAQ Manager
            </h3>
            <p className="text-xs text-text-secondary">
              Served strictly from the active PUBLISHED version to customers visiting /pricing.
            </p>
          </div>
        </div>

        <div className="divide-y divide-border">
          {pageContents.map((block) => {
            if (block.content_type === 'FAQ_LIST') {
              const faqState = faqDrafts[block.id];
              if (!faqState) return null;
              return (
                <div key={block.id} className="p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-text-primary">{block.content_key}</span>
                        <span className="px-2 py-0.5 rounded border border-border bg-bg-primary text-[10px] text-text-secondary">
                          FAQ_LIST · {faqState.items.length} items
                        </span>
                      </div>
                      <p className="text-xs text-text-secondary">{faqState.title}</p>
                    </div>

                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-xs text-text-primary cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={faqReadOnly}
                          checked={faqState.visible}
                          onChange={(e) =>
                            setFaqDrafts((prev) => ({
                              ...prev,
                              [block.id]: { ...prev[block.id], visible: e.target.checked }
                            }))
                          }
                          className="rounded border-border accent-accent"
                        />
                        <span>Visible</span>
                      </label>
                      {!faqReadOnly && (
                        <button
                          type="button"
                          disabled={
                            busyAction ||
                            faqState.items.some((it) => !it.question.trim() || !it.answer.trim())
                          }
                          title={
                            faqState.items.some((it) => !it.question.trim() || !it.answer.trim())
                              ? 'Fill in both question and answer for every FAQ item before saving.'
                              : 'Save FAQ changes'
                          }
                          onClick={() =>
                            void onSavePageContent('UPDATE', block.id, {
                              content_type: 'FAQ_LIST',
                              content_title: faqState.title.trim(),
                              content_body: faqState.items.map((it) => ({
                                question: it.question.trim(),
                                answer: it.answer.trim()
                              })),
                              is_visible: faqState.visible
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                        >
                          <Save size={13} />
                          <span>Save FAQs</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {!faqReadOnly &&
                    faqState.items.some((it) => !it.question.trim() || !it.answer.trim()) && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">
                        Complete both question and answer for each draft FAQ row, then click <strong>Save FAQs</strong> to save.
                      </p>
                    )}

                  <div className="space-y-3">
                    {faqState.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-border bg-bg-primary p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono text-text-secondary">FAQ #{idx + 1}</span>
                          {!faqReadOnly && (
                            <button
                              type="button"
                              onClick={() =>
                                setFaqDrafts((prev) => ({
                                  ...prev,
                                  [block.id]: {
                                    ...prev[block.id],
                                    items: prev[block.id].items.filter((_, i) => i !== idx)
                                  }
                                }))
                              }
                              className="text-xs text-text-secondary hover:text-rose-500"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          disabled={faqReadOnly}
                          value={item.question}
                          onChange={(e) =>
                            setFaqDrafts((prev) => ({
                              ...prev,
                              [block.id]: {
                                ...prev[block.id],
                                items: prev[block.id].items.map((it, i) =>
                                  i === idx ? { ...it, question: e.target.value } : it
                                )
                              }
                            }))
                          }
                          placeholder="Question"
                          className="w-full rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-semibold text-text-primary disabled:opacity-60"
                        />
                        <textarea
                          rows={2}
                          disabled={faqReadOnly}
                          value={item.answer}
                          onChange={(e) =>
                            setFaqDrafts((prev) => ({
                              ...prev,
                              [block.id]: {
                                ...prev[block.id],
                                items: prev[block.id].items.map((it, i) =>
                                  i === idx ? { ...it, answer: e.target.value } : it
                                )
                              }
                            }))
                          }
                          placeholder="Answer"
                          className="w-full rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs text-text-primary disabled:opacity-60 resize-none"
                        />
                      </div>
                    ))}
                    {!faqReadOnly && (
                      <button
                        type="button"
                        onClick={() =>
                          setFaqDrafts((prev) => ({
                            ...prev,
                            [block.id]: {
                              ...prev[block.id],
                              items: [...prev[block.id].items, { question: '', answer: '' }]
                            }
                          }))
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent"
                      >
                        <Plus size={13} />
                        <span>Add FAQ Question</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            const textState = contentTextDrafts[block.id];
            if (!textState) return null;

            return (
              <div key={block.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-text-primary">{block.content_key}</span>
                    <span className="px-2 py-0.5 rounded border border-border bg-bg-primary text-[10px] text-text-secondary">
                      {block.display_location} · {block.content_type}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-xs text-text-primary cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={faqReadOnly}
                        checked={textState.visible}
                        onChange={(e) =>
                          setContentTextDrafts((prev) => ({
                            ...prev,
                            [block.id]: { ...prev[block.id], visible: e.target.checked }
                          }))
                        }
                        className="rounded border-border accent-accent"
                      />
                      <span>Visible</span>
                    </label>
                    {!faqReadOnly && (
                      <>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            void onSavePageContent('UPDATE', block.id, {
                              content_type: block.content_type,
                              content_title: textState.title.trim() || null,
                              content_body:
                                block.content_type === 'TEXT'
                                  ? { text: textState.text }
                                  : JSON.parse(textState.text),
                              is_visible: textState.visible
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                        >
                          <Save size={13} />
                          <span>Save Block</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void onSavePageContent('DELETE', block.id)}
                          className="p-1.5 rounded border border-border text-text-secondary hover:text-rose-500"
                          title="Delete content block"
                        >
                          <Trash2 size={12} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-text-secondary mb-1">Title</label>
                    <input
                      type="text"
                      disabled={copyReadOnly}
                      value={textState.title}
                      onChange={(e) =>
                        setContentTextDrafts((prev) => ({
                          ...prev,
                          [block.id]: { ...prev[block.id], title: e.target.value }
                        }))
                      }
                      className="w-full rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary disabled:opacity-60"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-text-secondary mb-1">Content Body</label>
                    <textarea
                      rows={2}
                      disabled={copyReadOnly}
                      value={textState.text}
                      onChange={(e) =>
                        setContentTextDrafts((prev) => ({
                          ...prev,
                          [block.id]: { ...prev[block.id], text: e.target.value }
                        }))
                      }
                      className="w-full rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary disabled:opacity-60 resize-none"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {!faqReadOnly && (
          <div className="p-4 bg-bg-primary/50 border-t border-border grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] font-medium text-text-secondary mb-1">Block Key</label>
              <input
                type="text"
                placeholder="BILLING_NOTICE"
                value={newBlockKey}
                onChange={(e) => setNewBlockKey(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs font-mono text-text-primary"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-secondary mb-1">Type / Location</label>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={newBlockType}
                  onChange={(e) => setNewBlockType(e.target.value as 'TEXT' | 'FAQ_LIST')}
                  className="rounded-lg border border-border bg-bg-surface px-2 py-1.5 text-xs text-text-primary"
                >
                  <option value="TEXT">TEXT</option>
                  <option value="FAQ_LIST">FAQ_LIST</option>
                </select>
                <input
                  type="text"
                  value={newBlockLocation}
                  onChange={(e) => setNewBlockLocation(e.target.value)}
                  className="rounded-lg border border-border bg-bg-surface px-2 py-1.5 text-xs font-mono text-text-primary"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-secondary mb-1">Title</label>
              <input
                type="text"
                placeholder="Section Heading"
                value={newBlockTitle}
                onChange={(e) => setNewBlockTitle(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs text-text-primary"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-secondary mb-1">
                {newBlockType === 'FAQ_LIST' ? 'First FAQ Question' : 'Text'}
              </label>
              <input
                type="text"
                placeholder="Copy shown on /pricing"
                value={newBlockText}
                onChange={(e) => setNewBlockText(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs text-text-primary"
              />
            </div>
            <button
              type="button"
              disabled={busyAction || !newBlockKey.trim() || !newBlockText.trim()}
              onClick={async () => {
                const ok = await onSavePageContent('CREATE', undefined, {
                  content_key: newBlockKey.trim().toUpperCase(),
                  content_type: newBlockType,
                  content_title: newBlockTitle.trim() || null,
                  content_body:
                    newBlockType === 'FAQ_LIST'
                      ? [{ question: newBlockText.trim(), answer: 'Update answer above.' }]
                      : { text: newBlockText.trim() },
                  display_location: newBlockLocation.trim().toUpperCase() || 'GENERAL',
                  display_order: pageContents.length + 1,
                  is_visible: true
                });
                if (ok !== false) {
                  setNewBlockKey('');
                  setNewBlockTitle('');
                  setNewBlockText('');
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Plus size={13} />
              <span>Add Content</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
