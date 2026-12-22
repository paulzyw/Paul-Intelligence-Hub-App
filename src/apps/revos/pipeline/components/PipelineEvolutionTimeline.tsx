import React, { useMemo, useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import {
  History,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Minus,
  ShieldCheck
} from 'lucide-react';
import {
  PipelineAssessmentSnapshot,
  PipelineBusinessCaseSnapshotRecord
} from '../../types/pipeline';
import { PipelineConfigService } from '../services/PipelineConfigService';

export interface PipelineEvolutionTimelineProps {
  snapshots: PipelineAssessmentSnapshot[];
  bciSnapshots?: PipelineBusinessCaseSnapshotRecord[];
}

export function formatSnapshotMMDDYYYY(ts?: string): string {
  if (!ts) return '--';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '--';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
}

function getSnapshotDayKey(snap: PipelineAssessmentSnapshot): string {
  if (snap.snapshot_timestamp) {
    const d = new Date(snap.snapshot_timestamp);
    if (!Number.isNaN(d.getTime())) {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  return `snap_${snap.snapshot_id}`;
}

export function consolidateDailySnapshots(
  snapshots: PipelineAssessmentSnapshot[]
): PipelineAssessmentSnapshot[] {
  const sortedAsc = [...snapshots].sort((a, b) => {
    const seqDiff = (a.snapshot_sequence || 0) - (b.snapshot_sequence || 0);
    if (seqDiff !== 0) return seqDiff;
    const tA = a.snapshot_timestamp ? new Date(a.snapshot_timestamp).getTime() : 0;
    const tB = b.snapshot_timestamp ? new Date(b.snapshot_timestamp).getTime() : 0;
    return tA - tB;
  });

  const byDay = new Map<string, PipelineAssessmentSnapshot>();
  for (const snap of sortedAsc) {
    const key = getSnapshotDayKey(snap);
    const existing = byDay.get(key);
    if (!existing) {
      byDay.set(key, snap);
      continue;
    }

    const existingPadf = existing.full_snapshot_payload?.padf_results;
    const currentPadf = snap.full_snapshot_payload?.padf_results;
    const mergedPadf =
      Array.isArray(currentPadf) && currentPadf.length > 0
        ? currentPadf
        : Array.isArray(existingPadf)
          ? existingPadf
          : [];

    byDay.set(key, {
      ...snap,
      full_snapshot_payload: {
        ...(existing.full_snapshot_payload || {}),
        ...(snap.full_snapshot_payload || {}),
        assessment:
          snap.full_snapshot_payload?.assessment || existing.full_snapshot_payload?.assessment,
        padf_results: mergedPadf
      }
    });
  }

  return Array.from(byDay.values());
}

export const PipelineEvolutionTimeline: React.FC<PipelineEvolutionTimelineProps> = ({
  snapshots,
  bciSnapshots = []
}) => {
  const canonicalDims = useMemo(() => PipelineConfigService.getCanonicalPADFDimensions(), []);

  const ordered = useMemo(() => consolidateDailySnapshots(snapshots), [snapshots]);

  const bciSnapshotByAssessmentId = useMemo(() => {
    const map = new Map<string, PipelineBusinessCaseSnapshotRecord>();
    for (const s of bciSnapshots) {
      if (s.assessment_id && !map.has(String(s.assessment_id))) {
        map.set(String(s.assessment_id), s);
      }
    }
    return map;
  }, [bciSnapshots]);

  const resolveSnapBciInfo = (snap?: PipelineAssessmentSnapshot) => {
    if (!snap) return null;
    const payload = snap.full_snapshot_payload;
    const assess = payload?.assessment;
    const linked = bciSnapshotByAssessmentId.get(String(snap.assessment_id));
    const mode =
      assess?.reasoning_mode ||
      payload?.reasoning_mode ||
      linked?.reasoning_mode ||
      'standard';
    const used = Boolean(
      mode === 'business_case_enhanced' ||
        assess?.business_case_used ||
        payload?.business_case_used
    );
    if (!used) return null;
    const prov = assess?.business_case_provenance || payload?.business_case_provenance || linked?.provenance_summary;
    const bcName = prov?.business_case_name || linked?.business_case_name || 'Linked Business Case';
    const bcVersion =
      prov?.ve_business_case_version_number ??
      prov?.business_case_version ??
      linked?.ve_business_case_version_number ??
      null;
    const bcStatus = prov?.business_case_status || linked?.business_case_status || null;
    return {
      bcName,
      bcVersion,
      bcStatus,
      calcRunId: prov?.ve_calculation_run_id || linked?.ve_calculation_run_id || null
    };
  };

  const hasAnyEnhancedSnapshot = useMemo(
    () => ordered.some((s) => Boolean(resolveSnapBciInfo(s))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ordered, bciSnapshotByAssessmentId]
  );

  const [baselineId, setBaselineId] = useState<string>(
    ordered.length >= 2 ? ordered[ordered.length - 2].snapshot_id : ordered[0]?.snapshot_id || ''
  );
  const [targetId, setTargetId] = useState<string>(
    ordered[ordered.length - 1]?.snapshot_id || ''
  );

  useEffect(() => {
    if (ordered.length >= 2) {
      setBaselineId(ordered[ordered.length - 2].snapshot_id);
      setTargetId(ordered[ordered.length - 1].snapshot_id);
    } else if (ordered.length === 1) {
      setBaselineId(ordered[0].snapshot_id);
      setTargetId(ordered[0].snapshot_id);
    }
  }, [ordered]);

  const chartData = useMemo(
    () =>
      ordered.map((snap) => {
        const assess = snap.full_snapshot_payload?.assessment;
        const formattedDate = formatSnapshotMMDDYYYY(snap.snapshot_timestamp);
        return {
          name: formattedDate,
          dateLabel: formattedDate,
          baseWinability: assess?.base_winability ?? 0,
          riskAdjustedWinability: assess?.risk_adjusted_winability ?? 0,
          confidence: assess?.assessment_confidence ?? 0,
          health: assess?.pipeline_health || 'MODERATE'
        };
      }),
    [ordered]
  );

  const baselineSnap = ordered.find((s) => s.snapshot_id === baselineId) || ordered[0];
  const targetSnap =
    ordered.find((s) => s.snapshot_id === targetId) || ordered[ordered.length - 1];

  const padfComparison = useMemo(() => {
    if (!baselineSnap || !targetSnap) return [];
    const baseMap = new Map<string, number>();
    (baselineSnap.full_snapshot_payload?.padf_results || []).forEach((r) => {
      baseMap.set(PipelineConfigService.normalizePADFDimensionId(r.dimension_id), r.dimension_score);
    });
    const targetMap = new Map<string, number>();
    (targetSnap.full_snapshot_payload?.padf_results || []).forEach((r) => {
      targetMap.set(PipelineConfigService.normalizePADFDimensionId(r.dimension_id), r.dimension_score);
    });

    return canonicalDims.map((dim) => {
      const s1 = baseMap.get(dim.id) ?? 0;
      const s2 = targetMap.get(dim.id) ?? 0;
      return {
        ...dim,
        scoreA: s1,
        scoreB: s2,
        delta: s2 - s1
      };
    });
  }, [baselineSnap, targetSnap, canonicalDims]);

  if (ordered.length === 0) {
    return (
      <div className="bg-bg-surface border border-border rounded-2xl p-10 text-center space-y-2">
        <History className="h-8 w-8 text-text-secondary/50 mx-auto" />
        <div className="text-sm font-bold text-text-primary">No Historical Snapshots Yet</div>
        <p className="text-xs text-text-secondary">
          Execute an assessment or reassessment to generate immutable point-in-time pipeline snapshots.
        </p>
      </div>
    );
  }

  const assessA = baselineSnap?.full_snapshot_payload?.assessment;
  const assessB = targetSnap?.full_snapshot_payload?.assessment;
  const bciMetaA = hasAnyEnhancedSnapshot ? resolveSnapBciInfo(baselineSnap) : null;
  const bciMetaB = hasAnyEnhancedSnapshot ? resolveSnapBciInfo(targetSnap) : null;
  const baselineDateLabel = formatSnapshotMMDDYYYY(baselineSnap?.snapshot_timestamp);
  const targetDateLabel = formatSnapshotMMDDYYYY(targetSnap?.snapshot_timestamp);
  const baseDelta = (assessB?.base_winability ?? 0) - (assessA?.base_winability ?? 0);
  const riskAdjDelta =
    (assessB?.risk_adjusted_winability ?? 0) - (assessA?.risk_adjusted_winability ?? 0);

  const DeltaBadge = ({ val }: { val: number }) => {
    if (val > 0) {
      return (
        <span className="inline-flex items-center gap-0.5 text-emerald-400 font-mono tabular-nums font-bold">
          <TrendingUp className="h-3.5 w-3.5" />+{val}
        </span>
      );
    }
    if (val < 0) {
      return (
        <span className="inline-flex items-center gap-0.5 text-red-400 font-mono tabular-nums font-bold">
          <TrendingDown className="h-3.5 w-3.5" />
          {val}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-0.5 text-text-secondary font-mono tabular-nums">
        <Minus className="h-3 w-3" />0
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Winability Trajectory Line Chart */}
      <div className="bg-bg-surface border border-border rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <History className="h-4 w-4 text-accent" />
              <span>Winability Trajectory ({ordered.length} Assessment Snapshots)</span>
            </h3>
            <p className="text-xs text-text-secondary">
              Tracks Base Winability vs. Risk-Adjusted Winability momentum across reassessment cycles.
            </p>
          </div>
        </div>

        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.14)" strokeDasharray="3 3" />
              <XAxis
                dataKey="name"
                tick={{ fill: '#94a3b8', fontSize: 11, fontFamily: 'monospace' }}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fill: '#94a3b8', fontSize: 11, fontFamily: 'monospace' }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: 'rgba(148,163,184,0.25)',
                  borderRadius: '0.75rem',
                  fontSize: '12px',
                  color: '#f8fafc'
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line
                type="monotone"
                dataKey="baseWinability"
                name="Base Winability (%)"
                stroke="#38bdf8"
                strokeWidth={2}
                dot={{ r: 4 }}
              />
              <Line
                type="monotone"
                dataKey="riskAdjustedWinability"
                name="Risk-Adjusted Winability (%)"
                stroke="#10b981"
                strokeWidth={2.5}
                dot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Point-in-Time Snapshot Delta Comparison */}
      <div className="bg-bg-surface border border-border rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border/60">
          <div>
            <h3 className="text-sm font-bold text-text-primary">
              Point-in-Time Snapshot Comparison
            </h3>
            <p className="text-xs text-text-secondary">
              Compare PADF scores, risk pressure, and governance version trace across two snapshots.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={baselineSnap?.snapshot_id || baselineId}
              onChange={(e) => setBaselineId(e.target.value)}
              className="px-3 py-1.5 bg-bg-primary border border-border rounded-xl font-mono text-text-primary focus:outline-none focus:border-accent"
            >
              {ordered.map((s) => (
                <option key={s.snapshot_id} value={s.snapshot_id}>
                  Baseline ({formatSnapshotMMDDYYYY(s.snapshot_timestamp)})
                </option>
              ))}
            </select>
            <ArrowRight className="h-3.5 w-3.5 text-text-secondary" />
            <select
              value={targetSnap?.snapshot_id || targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="px-3 py-1.5 bg-bg-primary border border-border rounded-xl font-mono text-text-primary focus:outline-none focus:border-accent"
            >
              {ordered.map((s) => (
                <option key={s.snapshot_id} value={s.snapshot_id}>
                  Target ({formatSnapshotMMDDYYYY(s.snapshot_timestamp)})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Top Delta Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 bg-bg-primary border border-border/70 rounded-xl space-y-1">
            <div className="text-[11px] text-text-secondary">Base Winability Delta</div>
            <div className="flex items-center justify-between font-mono tabular-nums text-sm">
              <span className="text-text-primary">
                {assessA?.base_winability ?? '--'}% → {assessB?.base_winability ?? '--'}%
              </span>
              <DeltaBadge val={baseDelta} />
            </div>
          </div>

          <div className="p-4 bg-bg-primary border border-border/70 rounded-xl space-y-1">
            <div className="text-[11px] text-text-secondary">Risk-Adjusted Winability Delta</div>
            <div className="flex items-center justify-between font-mono tabular-nums text-sm">
              <span className="text-text-primary">
                {assessA?.risk_adjusted_winability ?? '--'}% →{' '}
                {assessB?.risk_adjusted_winability ?? '--'}%
              </span>
              <DeltaBadge val={riskAdjDelta} />
            </div>
          </div>

          <div className="p-4 bg-bg-primary border border-border/70 rounded-xl space-y-1">
            <div className="text-[11px] text-text-secondary">Health Status Shift</div>
            <div className="font-mono text-sm text-text-primary">
              {assessA?.pipeline_health || '--'} →{' '}
              <span className="text-accent font-bold">{assessB?.pipeline_health || '--'}</span>
            </div>
          </div>
        </div>

        {/* Business Case Mode & Version Comparison (Hidden when all snapshots are Standard Mode) */}
        {hasAnyEnhancedSnapshot && (
          <div className="p-3.5 bg-bg-primary border border-border/70 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono">
            <div className="text-text-secondary">
              <span className="text-sky-400 font-semibold mr-2">Business Case Context Shift:</span>
              <span className="text-text-primary">
                {bciMetaA
                  ? `${bciMetaA.bcName}${bciMetaA.bcVersion != null ? ` v${bciMetaA.bcVersion}` : ''}`
                  : 'Standard Mode (No BC)'}
              </span>
              <span className="mx-2 text-text-secondary" aria-hidden="true">→</span>
              <span className="text-text-primary font-semibold">
                {bciMetaB
                  ? `${bciMetaB.bcName}${bciMetaB.bcVersion != null ? ` v${bciMetaB.bcVersion}` : ''}`
                  : 'Standard Mode (No BC)'}
              </span>
            </div>
            {bciMetaB?.bcStatus && (
              <span className="text-text-secondary uppercase text-[11px]">
                Target BC Status: {bciMetaB.bcStatus}
              </span>
            )}
          </div>
        )}

        {/* PADF Dimension Delta Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border/70 text-text-secondary font-mono">
                <th className="py-2.5 pr-4">Dimension</th>
                <th className="py-2.5 px-3 text-right">Baseline ({baselineDateLabel})</th>
                <th className="py-2.5 px-3 text-right">Target ({targetDateLabel})</th>
                <th className="py-2.5 pl-3 text-right">Delta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {padfComparison.map((row) => (
                <tr key={row.id}>
                  <td className="py-2.5 pr-4 text-text-primary font-medium">
                    <span className="font-mono text-accent mr-2">{row.shortCode}</span>
                    {row.name}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-text-secondary">
                    {row.scoreA}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-text-primary font-semibold">
                    {row.scoreB}
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    <DeltaBadge val={row.delta} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Governance Version Traceability */}
        {assessB && (
          <div className="p-3.5 bg-bg-primary border border-border/60 rounded-xl flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] font-mono text-text-secondary">
            <span className="inline-flex items-center gap-1 text-text-primary font-semibold">
              <ShieldCheck className="h-3.5 w-3.5 text-accent" />
              Audit Trace ({targetDateLabel}):
            </span>
            <span>Config v{assessB.configuration_version}</span>
            <span>KB v{assessB.evidence_kb_version}</span>
            <span>Rules v{assessB.rules_version}</span>
            {/*<span>Model: {assessB.model_identifier}</span>*/}
            <span>Trigger: {assessB.trigger_type}</span>
            {hasAnyEnhancedSnapshot && bciMetaB && (
              <span className="text-sky-400">
                BC: {bciMetaB.bcName}
                {bciMetaB.bcVersion != null ? ` v${bciMetaB.bcVersion}` : ''}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default PipelineEvolutionTimeline;
