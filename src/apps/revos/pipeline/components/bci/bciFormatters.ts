export const formatAuthoritativeMoney = (
  value: number | null | undefined,
  currency = 'USD'
): string => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'Unavailable';
  const safeCurrency = String(currency || 'USD').trim().toUpperCase() || 'USD';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: safeCurrency,
      maximumFractionDigits: Math.abs(value) >= 100 ? 0 : 2
    }).format(value);
  } catch {
    return `${safeCurrency} ${value.toLocaleString('en-US', {
      maximumFractionDigits: Math.abs(value) >= 100 ? 0 : 2
    })}`;
  }
};

export const formatAuthoritativePercent = (value: number | null | undefined): string => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'Unavailable';
  return `${value.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`;
};

export const formatAuthoritativePayback = (value: number | null | undefined): string => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'Unavailable';
  const rounded = value.toLocaleString('en-US', { maximumFractionDigits: 1 });
  return `${rounded} ${Math.abs(value - 1) < 0.05 ? 'mo' : 'mos'}`;
};

export const formatBciDateTime = (iso?: string | null): string => {
  if (!iso) return 'Not available';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
};

export const getBcStatusPresentation = (
  status?: string | null
): { label: string; textClass: string; helperNote: string } => {
  const norm = String(status || '').trim().toLowerCase();
  if (norm === 'approved') {
    return {
      label: 'Approved',
      textClass: 'text-emerald-400',
      helperNote: 'Recommended authoritative business case'
    };
  }
  if (norm === 'in_review') {
    return {
      label: 'In Review',
      textClass: 'text-amber-400',
      helperNote: 'Unapproved review draft — figures subject to change'
    };
  }
  if (norm === 'draft') {
    return {
      label: 'Draft',
      textClass: 'text-amber-400',
      helperNote: 'Unapproved draft — treat assumptions cautiously'
    };
  }
  if (norm === 'outdated') {
    return {
      label: 'Outdated',
      textClass: 'text-red-400',
      helperNote: 'Superseded or requires Value Engineering update'
    };
  }
  if (norm === 'archived') {
    return {
      label: 'Archived',
      textClass: 'text-red-400',
      helperNote: 'Archived — ineligible for new assessments'
    };
  }
  return {
    label: status ? String(status) : 'Unknown',
    textClass: 'text-text-secondary',
    helperNote: 'Status pending verification'
  };
};

export const getBvaConfidenceTextClass = (confidence?: string | null): string => {
  const norm = String(confidence || '').trim().toLowerCase();
  if (norm === 'high') return 'text-emerald-400';
  if (norm === 'medium') return 'text-amber-400';
  if (norm === 'low') return 'text-red-400';
  return 'text-text-secondary';
};
