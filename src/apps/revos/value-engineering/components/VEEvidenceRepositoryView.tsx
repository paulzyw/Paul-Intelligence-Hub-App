import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Filter,
  Loader2,
  Paperclip,
  Plus,
  Search,
  ShieldCheck
} from 'lucide-react';
import type {
  VEConfidenceLevel,
  VEEvidenceRecord,
  VEEvidenceType,
  VEEvidenceValidationStatus,
  VEWorkshopRecord
} from '../types';
import {
  VE_EVIDENCE_ALLOWED_MIME_TYPES,
  VE_EVIDENCE_MAX_BYTES,
  VE_EVIDENCE_TYPE_OPTIONS,
  VE_EVIDENCE_VALIDATION_OPTIONS,
  formatEvidenceTypeLabel,
  formatFileSize,
  formatVEDateTime,
  valueEngineeringService
} from '../services/valueEngineeringService';

export interface VEEvidenceRepositoryViewProps {
  projectId: string;
  organizationId: string | null;
  workshops: VEWorkshopRecord[];
  onRefreshProject: () => Promise<void>;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

export const VEEvidenceRepositoryView: React.FC<VEEvidenceRepositoryViewProps> = ({
  projectId,
  organizationId,
  workshops,
  onRefreshProject,
  onNotice,
  onError
}) => {
  const [evidence, setEvidence] = useState<VEEvidenceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [validationFilter, setValidationFilter] = useState<string>('all');
  const [workshopFilter, setWorkshopFilter] = useState<string>('all');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCreatePanel, setShowCreatePanel] = useState(false);

  // Create form state
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newType, setNewType] = useState<VEEvidenceType>('verified_evidence');
  const [newSourceType, setNewSourceType] = useState('customer_document');
  const [newSourceRef, setNewSourceRef] = useState('');
  const [newValidation, setNewValidation] = useState<VEEvidenceValidationStatus>('unreviewed');
  const [newConfidence, setNewConfidence] = useState<VEConfidenceLevel>('medium');
  const [newWorkshopId, setNewWorkshopId] = useState<string>('');
  const [newFile, setNewFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);

  // Governance update state
  const [editValidation, setEditValidation] = useState<VEEvidenceValidationStatus>('unreviewed');
  const [editConfidence, setEditConfidence] = useState<VEConfidenceLevel>('medium');
  const [editType, setEditType] = useState<VEEvidenceType>('verified_evidence');
  const [editRationale, setEditRationale] = useState('');
  const [savingGovernance, setSavingGovernance] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const loadEvidence = useCallback(async () => {
    setLoading(true);
    try {
      const res = await valueEngineeringService.listEvidence(projectId, { organizationId });
      setEvidence(res.evidence || []);
      if (res.evidence?.length && !selectedId) {
        setSelectedId(res.evidence[0].id);
      }
    } catch (err: any) {
      onError(err?.message || 'Unable to load Evidence Repository.');
    } finally {
      setLoading(false);
    }
  }, [projectId, organizationId, selectedId, onError]);

  useEffect(() => {
    loadEvidence();
  }, [loadEvidence]);

  const selectedRecord = useMemo(
    () => evidence.find((e) => e.id === selectedId) || null,
    [evidence, selectedId]
  );

  useEffect(() => {
    if (!selectedRecord) return;
    setEditValidation(selectedRecord.validation_status);
    setEditConfidence(selectedRecord.confidence_level);
    setEditType(selectedRecord.evidence_type);
    setEditRationale(selectedRecord.confidence_rationale || '');
  }, [selectedRecord]);

  const filteredEvidence = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evidence.filter((ev) => {
      if (typeFilter !== 'all' && ev.evidence_type !== typeFilter) return false;
      if (validationFilter !== 'all' && ev.validation_status !== validationFilter) return false;
      if (workshopFilter !== 'all' && ev.workshop_id !== workshopFilter) return false;
      if (!q) return true;
      return (
        ev.evidence_name.toLowerCase().includes(q) ||
        (ev.evidence_description || '').toLowerCase().includes(q) ||
        (ev.source_reference || '').toLowerCase().includes(q) ||
        (ev.original_file_name || '').toLowerCase().includes(q)
      );
    });
  }, [evidence, searchQuery, typeFilter, validationFilter, workshopFilter]);

  const summaryCounts = useMemo(() => {
    let validated = 0;
    let requiresReview = 0;
    let withFiles = 0;
    for (const ev of evidence) {
      if (ev.validation_status === 'validated') validated += 1;
      if (ev.validation_status === 'unreviewed' || ev.validation_status === 'requires_verification') {
        requiresReview += 1;
      }
      if (ev.storage_path) withFiles += 1;
    }
    return { total: evidence.length, validated, requiresReview, withFiles };
  }, [evidence]);

  const workshopMap = useMemo(
    () => new Map(workshops.map((w) => [w.id, w])),
    [workshops]
  );

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setNewFile(null);
      return;
    }
    if (!VE_EVIDENCE_ALLOWED_MIME_TYPES.has(file.type)) {
      onError('Unsupported file MIME type. Allowed: PDF, PNG, JPEG, WEBP, TXT, CSV, JSON, XLSX, DOCX.');
      setNewFile(null);
      return;
    }
    if (file.size <= 0 || file.size > VE_EVIDENCE_MAX_BYTES) {
      onError('Evidence file size must be 20 MB or less.');
      setNewFile(null);
      return;
    }
    setNewFile(file);
    if (!newName.trim()) {
      setNewName(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const handleCreateEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      onError('Evidence title is required.');
      return;
    }
    setCreating(true);
    try {
      let uploadMeta: {
        evidence_id: string;
        storage_path: string;
        original_file_name: string;
        mime_type: string;
        file_size_bytes: number;
      } | null = null;

      if (newFile) {
        uploadMeta = await valueEngineeringService.uploadFileToPrivateEvidenceBucket(
          projectId,
          newFile,
          { organizationId }
        );
      }

      const res = await valueEngineeringService.createEvidence(
        {
          ve_project_id: projectId,
          evidence_id: uploadMeta?.evidence_id,
          evidence_name: newName.trim(),
          evidence_description: newDescription.trim(),
          evidence_type: newType,
          source_type: newFile ? 'uploaded_file' : newSourceType,
          source_reference: newSourceRef.trim() || null,
          storage_path: uploadMeta?.storage_path || null,
          original_file_name: uploadMeta?.original_file_name || null,
          mime_type: uploadMeta?.mime_type || null,
          file_size_bytes: uploadMeta?.file_size_bytes ?? null,
          validation_status: newValidation,
          confidence_level: newConfidence,
          workshop_id: newWorkshopId || null
        },
        { organizationId }
      );

      setNewName('');
      setNewDescription('');
      setNewSourceRef('');
      setNewFile(null);
      setShowCreatePanel(false);
      setSelectedId(res.evidence.id);
      await loadEvidence();
      await onRefreshProject();
      onNotice(`Added evidence record "${res.evidence.evidence_name}".`);
    } catch (err: any) {
      onError(err?.message || 'Failed to add evidence record.');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveGovernance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord) return;
    setSavingGovernance(true);
    try {
      await valueEngineeringService.validateEvidence(
        {
          ve_project_id: projectId,
          evidence_id: selectedRecord.id,
          validation_status: editValidation,
          confidence_level: editConfidence,
          evidence_type: editType,
          confidence_rationale: editRationale.trim()
        },
        { organizationId }
      );
      await loadEvidence();
      await onRefreshProject();
      onNotice(`Updated governance classification for "${selectedRecord.evidence_name}".`);
    } catch (err: any) {
      onError(err?.message || 'Failed to update evidence validation state.');
    } finally {
      setSavingGovernance(false);
    }
  };

  const handleDownloadFile = async (ev: VEEvidenceRecord) => {
    setDownloadingId(ev.id);
    try {
      const signed = await valueEngineeringService.getEvidenceDownloadUrl(projectId, ev.id, {
        organizationId
      });
      const anchor = document.createElement('a');
      anchor.href = signed.signed_url;
      anchor.download = signed.file_name || ev.original_file_name || 'evidence-file';
      anchor.rel = 'noopener noreferrer';
      anchor.target = '_blank';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } catch (err: any) {
      onError(err?.message || 'Failed to generate signed download URL.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Summary */}
      <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
              Private Evidence Repository · ve-evidence
            </div>
            <h2 className="text-lg font-bold text-text-primary mt-0.5">
              Project Evidence &amp; Source Governance
            </h2>
            <p className="text-xs text-text-secondary mt-1 max-w-2xl">
              Separate verified customer evidence, customer-reported inputs, documented capabilities, external benchmarks, and planning assumptions with independent validation status.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreatePanel((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showCreatePanel ? 'Close Form' : 'Upload / Add Evidence'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-border/70 text-xs">
          <div>
            <div className="text-[11px] text-text-secondary">Total Records</div>
            <div className="text-lg font-bold text-text-primary tabular-nums">{summaryCounts.total}</div>
          </div>
          <div>
            <div className="text-[11px] text-text-secondary">Validated</div>
            <div className="text-lg font-bold text-emerald-500 tabular-nums">{summaryCounts.validated}</div>
          </div>
          <div>
            <div className="text-[11px] text-text-secondary">Needs Verification</div>
            <div className="text-lg font-bold text-amber-500 tabular-nums">{summaryCounts.requiresReview}</div>
          </div>
          <div>
            <div className="text-[11px] text-text-secondary">Stored Artifacts</div>
            <div className="text-lg font-bold text-text-primary tabular-nums">{summaryCounts.withFiles}</div>
          </div>
        </div>
      </section>

      {/* Inline Create / Upload Form */}
      {showCreatePanel && (
        <section className="rounded-2xl border border-accent/40 bg-bg-surface p-5 sm:p-6">
          <h3 className="text-sm font-bold text-text-primary mb-4">Add New Evidence Record</h3>
          <form onSubmit={handleCreateEvidence} className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="md:col-span-2">
              <label className="block font-semibold text-text-primary mb-1">Evidence Title *</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Customer Operational Audit Report"
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="block font-semibold text-text-primary mb-1">Linked Workshop (Optional)</label>
              <select
                value={newWorkshopId}
                onChange={(e) => setNewWorkshopId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="">General Project Evidence</option>
                {workshops.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.workshop_type} · {w.workshop_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-text-primary mb-1">Provenance Type</label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as VEEvidenceType)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
              >
                {VE_EVIDENCE_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-text-primary mb-1">Validation Status</label>
              <select
                value={newValidation}
                onChange={(e) => setNewValidation(e.target.value as VEEvidenceValidationStatus)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
              >
                {VE_EVIDENCE_VALIDATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-text-primary mb-1">Confidence Level</label>
              <select
                value={newConfidence}
                onChange={(e) => setNewConfidence(e.target.value as VEConfidenceLevel)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
                <option value="unvalidated">Unvalidated</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-text-primary mb-1">Source Type</label>
              <select
                value={newSourceType}
                onChange={(e) => setNewSourceType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="customer_document">Customer Document</option>
                <option value="workshop_interview">Workshop Interview / Note</option>
                <option value="system_export">System Telemetry Export</option>
                <option value="product_documentation">Product Documentation</option>
                <option value="external_research">External Benchmark</option>
                <option value="manual_entry">Manual Entry</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block font-semibold text-text-primary mb-1">Source Reference</label>
              <input
                type="text"
                value={newSourceRef}
                onChange={(e) => setNewSourceRef(e.target.value)}
                placeholder="e.g., Internal ERP Dashboard Export · Date / Owner"
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block font-semibold text-text-primary mb-1">Description / Extract</label>
              <textarea
                rows={2}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Describe what this artifact proves, contradicts, or quantifies."
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
              />
            </div>

            <div className="md:col-span-2">
              <label className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-dashed border-border bg-bg-primary/60 hover:border-accent/60 cursor-pointer">
                <span className="inline-flex items-center gap-2 text-text-secondary truncate">
                  <Paperclip className="h-4 w-4 text-accent shrink-0" />
                  {newFile ? (
                    <span className="text-text-primary font-medium truncate">
                      {newFile.name} ({formatFileSize(newFile.size)})
                    </span>
                  ) : (
                    <span>Attach file to private ve-evidence bucket (Max 20 MB)</span>
                  )}
                </span>
                <input
                  type="file"
                  className="sr-only"
                  accept=".pdf,.txt,.csv,.json,.png,.jpg,.jpeg,.webp,.xlsx,.docx"
                  onChange={handleFileSelect}
                />
                <span className="text-accent font-semibold shrink-0">Choose File</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreatePanel(false)}
                className="px-3.5 py-2 rounded-xl border border-border text-text-secondary hover:text-text-primary cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Save Evidence</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Filter Bar + Split Table / Detail Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section className="xl:col-span-7 rounded-2xl border border-border bg-bg-surface overflow-hidden">
          <div className="p-4 border-b border-border flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-3.5 w-3.5 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, summary, or file name..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap text-xs">
              <Filter className="h-3.5 w-3.5 text-text-secondary" />
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label="Filter by evidence provenance"
                className="px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-xs text-text-primary"
              >
                <option value="all">All Types</option>
                {VE_EVIDENCE_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>

              <select
                value={validationFilter}
                onChange={(e) => setValidationFilter(e.target.value)}
                aria-label="Filter by validation status"
                className="px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-xs text-text-primary"
              >
                <option value="all">All Validation States</option>
                {VE_EVIDENCE_VALIDATION_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>

              <select
                value={workshopFilter}
                onChange={(e) => setWorkshopFilter(e.target.value)}
                aria-label="Filter by workshop"
                className="px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-xs text-text-primary"
              >
                <option value="all">All Workshops</option>
                {workshops.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.workshop_type}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-text-secondary">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              <span>Loading evidence records...</span>
            </div>
          ) : filteredEvidence.length === 0 ? (
            <div className="py-12 px-6 text-center text-xs text-text-secondary space-y-2">
              <FileText className="h-8 w-8 mx-auto text-text-secondary/60" />
              <p>No evidence records match the current filter criteria.</p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {filteredEvidence.map((ev) => {
                const isSelected = ev.id === selectedId;
                const linkedWs = ev.workshop_id ? workshopMap.get(ev.workshop_id) : null;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setSelectedId(ev.id)}
                    className={`w-full text-left px-5 py-3.5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-accent/10' : 'hover:bg-bg-primary/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-text-primary truncate">
                          {ev.evidence_name}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-secondary mt-1">
                          <span className="font-medium text-text-primary">
                            {formatEvidenceTypeLabel(ev.evidence_type)}
                          </span>
                          <span>·</span>
                          <span
                            className={
                              ev.validation_status === 'validated'
                                ? 'text-emerald-500 font-semibold'
                                : ev.validation_status === 'rejected'
                                  ? 'text-rose-500 font-semibold'
                                  : 'text-amber-500 font-semibold'
                            }
                          >
                            {ev.validation_status.replace(/_/g, ' ')}
                          </span>
                          <span>·</span>
                          <span className="capitalize">{ev.confidence_level} conf.</span>
                          {linkedWs && (
                            <>
                              <span>·</span>
                              <span className="font-mono text-accent">{linkedWs.workshop_type}</span>
                            </>
                          )}
                          {ev.original_file_name && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1 text-text-primary">
                                <Paperclip className="h-3 w-3" />
                                {ev.original_file_name}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-text-secondary shrink-0 tabular-nums">
                        {ev.links?.length || 0} link{(ev.links?.length || 0) === 1 ? '' : 's'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Detail & Validation Governance Inspector */}
        <section className="xl:col-span-5 rounded-2xl border border-border bg-bg-surface p-5 space-y-4">
          {!selectedRecord ? (
            <div className="py-12 text-center text-xs text-text-secondary">
              Select an evidence record to inspect metadata, download attached files, or govern validation status.
            </div>
          ) : (
            <>
              <div className="space-y-1.5 pb-3 border-b border-border">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-text-secondary">
                  <span>{formatEvidenceTypeLabel(selectedRecord.evidence_type)}</span>
                  <span className="tabular-nums">{formatVEDateTime(selectedRecord.created_at)}</span>
                </div>
                <h3 className="text-sm font-bold text-text-primary">{selectedRecord.evidence_name}</h3>
                {selectedRecord.evidence_description && (
                  <p className="text-xs text-text-secondary leading-relaxed">
                    {selectedRecord.evidence_description}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-text-secondary pt-1">
                  <span>
                    Source: <strong className="text-text-primary">{selectedRecord.source_type.replace(/_/g, ' ')}</strong>
                  </span>
                  {selectedRecord.source_reference && (
                    <span>
                      Ref: <strong className="text-text-primary">{selectedRecord.source_reference}</strong>
                    </span>
                  )}
                </div>
              </div>

              {selectedRecord.storage_path && (
                <div className="p-3 rounded-xl border border-border bg-bg-primary/50 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-text-primary truncate">
                      {selectedRecord.original_file_name || 'Attached Artifact'}
                    </div>
                    <div className="text-[11px] text-text-secondary tabular-nums">
                      {selectedRecord.mime_type || 'file'} · {formatFileSize(selectedRecord.file_size_bytes)} · 5m signed download
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={downloadingId === selectedRecord.id}
                    onClick={() => handleDownloadFile(selectedRecord)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:border-accent cursor-pointer shrink-0"
                  >
                    {downloadingId === selectedRecord.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5 text-accent" />
                    )}
                    <span>Download</span>
                  </button>
                </div>
              )}

              {/* Validation & Provenance Governance Form */}
              <form onSubmit={handleSaveGovernance} className="space-y-3 text-xs">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-text-secondary">
                  <ShieldCheck className="h-3.5 w-3.5 text-accent" />
                  <span>Independent Validation Governance</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-text-primary mb-1">Provenance Type</label>
                    <select
                      value={editType}
                      onChange={(e) => setEditType(e.target.value as VEEvidenceType)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-text-primary"
                    >
                      {VE_EVIDENCE_TYPE_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-text-primary mb-1">Validation Status</label>
                    <select
                      value={editValidation}
                      onChange={(e) => setEditValidation(e.target.value as VEEvidenceValidationStatus)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-text-primary"
                    >
                      {VE_EVIDENCE_VALIDATION_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-text-primary mb-1">Confidence Level</label>
                    <select
                      value={editConfidence}
                      onChange={(e) => setEditConfidence(e.target.value as VEConfidenceLevel)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-text-primary"
                    >
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                      <option value="unvalidated">Unvalidated</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-text-primary mb-1">Validation / Confidence Rationale</label>
                    <textarea
                      rows={2}
                      value={editRationale}
                      onChange={(e) => setEditRationale(e.target.value)}
                      placeholder="Explain corroboration steps or open verification conditions."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-text-primary"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-text-secondary">
                    {selectedRecord.validated_at
                      ? `Last reviewed ${formatVEDateTime(selectedRecord.validated_at)}`
                      : 'Not formally reviewed'}
                  </span>
                  <button
                    type="submit"
                    disabled={savingGovernance}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {savingGovernance ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    <span>Save Governance</span>
                  </button>
                </div>
              </form>

              {/* Linked Project Records */}
              <div className="pt-3 border-t border-border space-y-2 text-xs">
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-text-secondary">
                  Linked VE Objects ({selectedRecord.links?.length || 0})
                </div>
                {!selectedRecord.links?.length ? (
                  <p className="text-[11px] text-text-secondary">
                    Not yet linked to a Solution Capability or Workshop Response. Attach from Step 2 or Discovery Workshops.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {selectedRecord.links.map((lnk) => (
                      <li
                        key={lnk.id}
                        className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary/40 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="text-text-primary font-medium capitalize">
                          {lnk.related_object_type.replace(/_/g, ' ')}
                        </span>
                        <span className="font-mono text-text-secondary">{lnk.relationship_type}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
