import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Briefcase, Plus, UserCheck, X } from 'lucide-react';
import { EligibleSqlLeadItem } from '../services/revosDashboardService';

interface SqlOpportunityQuickModalProps {
  isOpen: boolean;
  eligibleSqlLeads: EligibleSqlLeadItem[];
  onClose: () => void;
  onNavigate: (url: string) => void;
}

export const SqlOpportunityQuickModal: React.FC<SqlOpportunityQuickModalProps> = ({
  isOpen,
  eligibleSqlLeads,
  onClose,
  onNavigate
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sql-opp-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[85vh] flex flex-col my-auto rounded-2xl border border-border bg-bg-surface shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 p-5 sm:p-6 border-b border-border shrink-0">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-accent/15 border border-accent/25 text-accent">
                <Briefcase className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-accent">
                SQL-to-Opportunity Qualification
              </span>
            </div>
            <h3 id="sql-opp-modal-title" className="text-base sm:text-lg font-bold text-text-primary">
              Qualify Lead as Opportunity
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              {eligibleSqlLeads.length > 0
                ? 'Select an eligible SQL-qualified lead to launch the Opportunity Qualification workflow with full MQL & SQL context inheritance.'
                : 'Leads must reach the SQL stage before Opportunity Qualification can inherit their record.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 flex-1 min-h-0 overflow-y-auto custom-scrollbar-vertical space-y-2.5">
          {eligibleSqlLeads.length > 0 ? (
            eligibleSqlLeads.map((lead) => (
              <button
                key={lead.id}
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate(lead.targetUrl);
                }}
                className="w-full p-3.5 rounded-xl border border-border bg-bg-primary/50 hover:border-accent/50 hover:bg-accent/5 text-left transition-all flex items-center justify-between gap-3 group cursor-pointer"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors truncate">
                      {lead.contactName}
                    </span>
                    <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400">
                      SQL Ready
                    </span>
                  </div>
                  <p className="text-xs text-text-secondary truncate">
                    {lead.companyName}
                    {lead.jobTitle ? ` · ${lead.jobTitle}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {lead.score !== null && (
                    <span className="text-xs font-mono font-bold text-text-secondary tabular-nums">
                      Score {lead.score}
                    </span>
                  )}
                  <ArrowRight className="h-4 w-4 text-text-secondary group-hover:text-accent group-hover:translate-x-0.5 transition-all" />
                </div>
              </button>
            ))
          ) : (
            <div className="p-5 rounded-xl border border-dashed border-border bg-bg-primary/35 text-center space-y-3">
              <UserCheck className="h-8 w-8 text-text-secondary/50 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-text-primary">No Eligible SQL Leads Yet</p>
                <p className="text-xs text-text-secondary leading-relaxed max-w-sm mx-auto">
                  Promote a qualified MQL to SQL inside Lead Qualification first, or add a new lead to begin evaluation.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('/product/revos/leads?tab=lead_canvas');
                  }}
                  className="w-full sm:w-auto px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  Open Lead Canvas
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('/product/revos/leads?action=add_lead');
                  }}
                  className="w-full sm:w-auto px-4 py-2 rounded-xl border border-border bg-bg-surface hover:border-accent/40 text-text-primary text-xs font-bold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add New Lead
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
