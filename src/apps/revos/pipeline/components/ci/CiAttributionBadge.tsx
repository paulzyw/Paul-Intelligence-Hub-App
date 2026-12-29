import React from 'react';
import { Swords } from 'lucide-react';
import { ResolvedAssessmentCiState } from './ciAttribution';

export const CiProvenanceBadge: React.FC<{
  ciState?: ResolvedAssessmentCiState | null;
  showSnapshotMeta?: boolean;
}> = ({ ciState, showSnapshotMeta = false }) => {
  if (!ciState?.ciActive || !ciState.badgeLabel) return null;

  const shortSnap = ciState.snapshotId ? ciState.snapshotId.slice(0, 8) : null;

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-accent/40 bg-accent/10 text-[11px] font-semibold text-accent whitespace-nowrap"
      title={
        [
          ciState.badgeLabel,
          ciState.snapshotId ? `Snapshot: ${ciState.snapshotId}` : null,
          ciState.promptVersion ? `Prompt: ${ciState.promptVersion}` : null,
          ciState.workspaceStatus ? `CI Status: ${ciState.workspaceStatus}` : null
        ]
          .filter(Boolean)
          .join(' · ')
      }
    >
      <Swords className="h-3 w-3 shrink-0" />
      <span>{ciState.badgeLabel}</span>
      {showSnapshotMeta && (shortSnap || ciState.promptVersion) && (
        <span className="font-mono font-normal text-text-secondary tabular-nums">
          · {[shortSnap ? `snap ${shortSnap}` : null, ciState.promptVersion].filter(Boolean).join(' ')}
        </span>
      )}
    </span>
  );
};

export const CiSourceAttributionChip: React.FC<{
  label?: string | null;
}> = ({ label }) => {
  if (!label) return null;
  const lower = label.toLowerCase();
  const toneClass = lower.includes('combined')
    ? 'bg-accent/12 text-accent border-accent/35'
    : lower.includes('competitive')
      ? lower.includes('pa evidence')
        ? 'bg-sky-500/12 text-sky-500 border-sky-500/30'
        : 'bg-accent/10 text-accent border-accent/30'
      : 'bg-bg-primary text-text-secondary border-border';

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium whitespace-nowrap ${toneClass}`}
    >
      {lower.includes('competitive') || lower.includes('combined') ? (
        <Swords className="h-2.5 w-2.5 shrink-0" />
      ) : null}
      <span>{label}</span>
    </span>
  );
};
