export const REVOS_ROLE_DISPLAY_LABELS: Record<string, string> = {
  free_user: 'Free Account',
  paid_user: 'Professional',
  super_paid_user: 'Elite',
  enterprise_user: 'Enterprise',
  strategic_partner: 'VIP',
  revos_admin: 'RevOS Admin',
  super_admin: 'Super Admin'
};

export function getRevOSRoleDisplayLabel(
  role?: string | null,
  fallback = 'User'
): string {
  const normalized = String(role || '').trim().toLowerCase();
  if (!normalized) return fallback;
  if (REVOS_ROLE_DISPLAY_LABELS[normalized]) {
    return REVOS_ROLE_DISPLAY_LABELS[normalized];
  }
  return normalized.replace(/_/g, ' ');
}
