import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  FileText,
  Link2,
  Loader2,
  Paperclip,
  Upload,
  X
} from 'lucide-react';
import type {
  VEConfidenceLevel,
  VEEvidenceLinkObjectType,
  VEEvidenceLinkRecord,
  VEEvidenceRecord,
  VEEvidenceRelationshipType,
  VEEvidenceType,
  VEEvidenceValidationStatus
} from '../types';
import {
  VE_EVIDENCE_ALLOWED_MIME_TYPES,
  VE_EVIDENCE_MAX_BYTES,
  VE_EVIDENCE_TYPE_OPTIONS,
  VE_EVIDENCE_VALIDATION_OPTIONS,
  formatEvidenceTypeLabel,
  formatFileSize,
  valueEngineeringService
} from '../services/valueEngineeringService';

export interface VEEvidenceAttachModalProps {
  isOpen: boolean;
  projectId: string;
  organizationId: string | null;
  targetType: VEEvidenceLinkObjectType;
  targetId: string;
  targetLabel: string;
  workshopId?: string | null;
  defaultEvidenceType?: VEEvidenceType;
  onClose: () => void;
  onAttached: (payload: { evidence: VEEvidenceRecord; link: VEEvidenceLinkRecord | null }) => void;
  onError?: (message: string) => void;
}

const RELATIONSHIP_OPTIONS: ReadonlyArray<{ value: VEEvidenceRelationshipType; label: string }> = [
  { value: 'supports', label: 'Supports' },
  { value: 'validates', label: 'Validates' },
  { value: 'quantifies', label: 'Quantifies' },
  { value: 'contextualizes', label: 'Contextualizes' },
  { value: 'contradicts', label: 'Contradicts' }
];

export const VEEvidenceAttachModal: React.FC<VEEvidenceAttachModalProps> = ({
  isOpen,
  projectId,
  organizationId,
  targetType,
  targetId,
  targetLabel,
  workshopId = null,
  defaultEvidenceType = 'customer_reported',
  onClose,
  onAttached,
  onError
}) => {
  const [tab, setTab] = useState<'create' | 'existing'>('create');
  const [existingList, setExistingList] = useState<VEEvidenceRecord[]>([]);
  const [loadingExisting, setLoadingExisting] = useState(false);

  // Create & Upload form state
  const [evidenceName, setEvidenceName] = useState('');
  const [evidenceDescription, setEvidenceDescription] = useState('');
  const [evidenceType, setEvidenceType] = useState<VEEvidenceType>(defaultEvidenceType);
  const [sourceType, setSourceType] = useState('customer_document');
  const [sourceReference, setSourceReference] = useState('');
  const [validationStatus, setValidationStatus] = useState<VEEvidenceValidationStatus>('unreviewed');
  const [confidenceLevel, setConfidenceLevel] = useState<VEConfidenceLevel>('medium');
  const [relationshipType, setRelationshipType] = useState<VEEvidenceRelationshipType>('supports');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Existing link state
  const [selectedExistingId, setSelectedExistingId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLocalError(null);
    setEvidenceType(defaultEvidenceType);
    setSelectedFile(null);
    setEvidenceName('');
    setEvidenceDescription('');
    setSourceReference('');

    let active = true;
    setLoadingExisting(true);
    valueEngineeringService
      .listEvidence(projectId, { organizationId })
      .then((res) => {
        if (!active) return;
        setExistingList(res.evidence || []);
        if (res.evidence?.length) {
          setSelectedExistingId(res.evidence[0].id);
        }
      })
      .catch(() => {
        if (!active) return;
        setExistingList([]);
      })
      .finally(() => {
        if (active) setLoadingExisting(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, projectId, organizationId, defaultEvidenceType]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setLocalError(null);
    const file = e.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!VE_EVIDENCE_ALLOWED_MIME_TYPES.has(file.type)) {
      setLocalError(
        'Unsupported file MIME type. Allowed: PDF, PNG, JPEG, WEBP, TXT, CSV, JSON, XLSX, DOCX.'
      );
      setSelectedFile(null);
      return;
    }
    if (file.size <= 0 || file.size > VE_EVIDENCE_MAX_BYTES) {
      setLocalError('Evidence file must be 2 MB or smaller.');
      setSelectedFile(null);
      e.target.value = '';
      return;
    }
    setSelectedFile(file);
    if (!evidenceName.trim()) {
      setEvidenceName(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evidenceName.trim()) {
      setLocalError('Evidence title is required.');
      return;
    }
    if (!selectedFile && !evidenceDescription.trim()) {
      setLocalError(
        'Provide either a written note/description (with any relevant references) or upload a supporting file.'
      );
      return;
    }
    setSubmitting(true);
    setLocalError(null);
    try {
      let uploadMeta: {
        evidence_id: string;
        storage_path: string;
        original_file_name: string;
        mime_type: string;
        file_size_bytes: number;
      } | null = null;

      if (selectedFile) {
        uploadMeta = await valueEngineeringService.uploadFileToPrivateEvidenceBucket(
          projectId,
          selectedFile,
          { organizationId }
        );
      }

      const created = await valueEngineeringService.createEvidence(
        {
          ve_project_id: projectId,
          evidence_id: uploadMeta?.evidence_id,
          evidence_name: evidenceName.trim(),
          evidence_description: evidenceDescription.trim(),
          evidence_type: evidenceType,
          source_type: selectedFile ? 'uploaded_file' : sourceType,
          source_reference: sourceReference.trim() || null,
          storage_path: uploadMeta?.storage_path || null,
          original_file_name: uploadMeta?.original_file_name || null,
          mime_type: uploadMeta?.mime_type || null,
          file_size_bytes: uploadMeta?.file_size_bytes ?? null,
          validation_status: validationStatus,
          confidence_level: confidenceLevel,
          workshop_id: workshopId,
          link_target: {
            related_object_type: targetType,
            related_object_id: targetId,
            relationship_type: relationshipType
          }
        },
        { organizationId }
      );

      onAttached(created);
      onClose();
    } catch (err: any) {
      const msg = err?.message || 'Failed to save and attach evidence.';
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLinkExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExistingId) {
      setLocalError('Select an existing evidence record first.');
      return;
    }
    const found = existingList.find((item) => item.id === selectedExistingId);
    if (!found) {
      setLocalError('Selected evidence record was not found.');
      return;
    }

    setSubmitting(true);
    setLocalError(null);
    try {
      const res = await valueEngineeringService.linkEvidence(
        {
          ve_project_id: projectId,
          evidence_id: found.id,
          related_object_type: targetType,
          related_object_id: targetId,
          relationship_type: relationshipType
        },
        { organizationId }
      );
      onAttached({ evidence: found, link: res.link });
      onClose();
    } catch (err: any) {
      const msg = err?.message || 'Failed to link evidence record.';
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ve-attach-evidence-title"
        className="w-full max-w-2xl rounded-2xl border border-border bg-bg-surface shadow-2xl overflow-hidden flex flex-col max-h-[90vh] my-auto"
      >
        <div className="px-6 py-4 border-b border-border flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="ve-attach-evidence-title" className="text-base font-bold text-text-primary">
              Project Evidence
            </h2>
            <p className="text-xs text-text-secondary mt-0.5 truncate">
              Linking to: <span className="text-text-primary font-medium">{targetLabel}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 pt-3 border-b border-border flex items-center gap-6 text-xs">
          <button
            type="button"
            onClick={() => setTab('create')}
            className={`pb-2.5 font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'create'
                ? 'border-accent text-text-primary'
                : 'border-transparent text-text-secondary hover:text-text-primary'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            Create &amp; Upload New
          </button>
          <button
            type="button"
            onClick={() => setTab('existing')}
            className={`pb-2.5 font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'existing'
                ? 'border-accent text-text-primary'
                : 'border-transparent text-text-secondary hover:text-text-primary'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            Link Existing ({existingList.length})
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {localError && (
            <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
              {localError}
            </div>
          )}

          {tab === 'create' ? (
            <form id="ve-evidence-create-form" onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-text-primary mb-1">
                    Evidence Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={evidenceName}
                    onChange={(e) => setEvidenceName(e.target.value)}
                    placeholder="e.g., Q4 Operations Throughput Export or Technical Spec v2.1"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text-primary mb-1">
                    Evidence Provenance Type *
                  </label>
                  <select
                    value={evidenceType}
                    onChange={(e) => setEvidenceType(e.target.value as VEEvidenceType)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  >
                    {VE_EVIDENCE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text-primary mb-1">
                    Relationship to Record
                  </label>
                  <select
                    value={relationshipType}
                    onChange={(e) => setRelationshipType(e.target.value as VEEvidenceRelationshipType)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  >
                    {RELATIONSHIP_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text-primary mb-1">
                    Validation Status
                  </label>
                  <select
                    value={validationStatus}
                    onChange={(e) => setValidationStatus(e.target.value as VEEvidenceValidationStatus)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  >
                    {VE_EVIDENCE_VALIDATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text-primary mb-1">
                    Confidence Level
                  </label>
                  <select
                    value={confidenceLevel}
                    onChange={(e) => setConfidenceLevel(e.target.value as VEConfidenceLevel)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                    <option value="unvalidated">Unvalidated</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text-primary mb-1">
                    Source Type
                  </label>
                  <select
                    value={sourceType}
                    onChange={(e) => setSourceType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  >
                    <option value="customer_document">Customer Document</option>
                    <option value="workshop_interview">Workshop Interview / Transcript</option>
                    <option value="system_export">System Telemetry / Export</option>
                    <option value="product_documentation">Product Documentation</option>
                    <option value="external_research">External Benchmark / Study</option>
                    <option value="manual_entry">Manual Note</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text-primary mb-1">
                    Source Reference / Citation
                  </label>
                  <input
                    type="text"
                    value={sourceReference}
                    onChange={(e) => setSourceReference(e.target.value)}
                    placeholder="e.g., Sponsor Ops Review · Slide 14"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-text-primary mb-1">
                    Summary / Notes <span className="font-normal text-text-secondary">(alternative to file upload)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={evidenceDescription}
                    onChange={(e) => setEvidenceDescription(e.target.value)}
                    placeholder="Write your evidence note, key observation, metric, or capability fact, and include any references above or here."
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                  <p className="mt-1 text-[11px] text-text-secondary">
                    Provide either a written note with source references, an uploaded supporting file, or both.
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-text-primary mb-1">
                    Upload Supporting File (Optional · Private Encrypted Bucket · Max 2 MB)
                  </label>
                  <label className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-dashed border-border bg-bg-primary/60 hover:border-accent/60 transition-colors cursor-pointer text-xs">
                    <span className="inline-flex items-center gap-2 text-text-secondary truncate">
                      <Paperclip className="h-4 w-4 text-accent shrink-0" />
                      {selectedFile ? (
                        <span className="text-text-primary font-medium truncate">
                          {selectedFile.name} ({formatFileSize(selectedFile.size)})
                        </span>
                      ) : (
                        <span>Choose PDF, CSV, XLSX, DOCX, TXT, JSON, or Image...</span>
                      )}
                    </span>
                    <input
                      type="file"
                      className="sr-only"
                      accept=".pdf,.txt,.csv,.json,.png,.jpg,.jpeg,.webp,.xlsx,.docx"
                      onChange={handleFileChange}
                    />
                    <span className="text-accent font-semibold shrink-0">Browse</span>
                  </label>
                </div>
              </div>
            </form>
          ) : (
            <form id="ve-evidence-existing-form" onSubmit={handleLinkExisting} className="space-y-4">
              {loadingExisting ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-text-secondary">
                  <Loader2 className="h-4 w-4 animate-spin text-accent" />
                  <span>Loading project evidence repository...</span>
                </div>
              ) : existingList.length === 0 ? (
                <div className="py-8 text-center text-xs text-text-secondary space-y-2">
                  <FileText className="h-7 w-7 mx-auto text-text-secondary/60" />
                  <p>No existing evidence records in this project yet.</p>
                  <button
                    type="button"
                    onClick={() => setTab('create')}
                    className="text-accent font-semibold hover:underline cursor-pointer"
                  >
                    Create &amp; Upload First Evidence →
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-text-primary mb-1">
                      Select Evidence Record *
                    </label>
                    <select
                      value={selectedExistingId}
                      onChange={(e) => setSelectedExistingId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                    >
                      {existingList.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.evidence_name} · {formatEvidenceTypeLabel(ev.evidence_type)} ({ev.validation_status})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-text-primary mb-1">
                      Relationship Type
                    </label>
                    <select
                      value={relationshipType}
                      onChange={(e) => setRelationshipType(e.target.value as VEEvidenceRelationshipType)}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                    >
                      {RELATIONSHIP_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </form>
          )}
        </div>

        <div className="px-6 py-4 border-t border-border flex items-center justify-end gap-3 bg-bg-surface">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={tab === 'create' ? 've-evidence-create-form' : 've-evidence-existing-form'}
            disabled={submitting || (tab === 'existing' && existingList.length === 0)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{tab === 'create' ? 'Save Evidence' : 'Link Evidence'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
