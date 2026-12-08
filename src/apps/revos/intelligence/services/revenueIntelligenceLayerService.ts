import {
  getScopedStorageItem,
  removeScopedStorageItem,
  resolveAuthenticatedRevOSUserId,
  setScopedStorageItem,
  subscribeRevOSOrgChange,
  subscribeRevOSUserChange
} from '../../utils/userIsolation';

const REVENUE_INTELLIGENCE_KEY_PREFIX = 'revos_revenue_intelligence_';

export interface RevenueIntelligenceUserScope {
  authorized: boolean;
  userId: string | null;
}

export function isValidAuthenticatedRevOSUserId(
  userId?: string | null
): userId is string {
  if (!userId) return false;
  const trimmed = String(userId).trim();
  if (!trimmed) return false;
  if (trimmed === 'workspace_default' || trimmed === 'anonymous' || trimmed === 'null') {
    return false;
  }
  return true;
}

export async function resolveRevenueIntelligenceUserScope(
  expectedUserId?: string | null
): Promise<RevenueIntelligenceUserScope> {
  const verifiedId = await resolveAuthenticatedRevOSUserId();
  if (!isValidAuthenticatedRevOSUserId(verifiedId)) {
    return { authorized: false, userId: null };
  }
  if (expectedUserId !== undefined) {
    if (!isValidAuthenticatedRevOSUserId(expectedUserId) || verifiedId !== expectedUserId.trim()) {
      return { authorized: false, userId: null };
    }
  }
  return { authorized: true, userId: verifiedId };
}

export function readRevenueIntelligenceScopedState<T>(
  keySuffix: string,
  userId?: string | null
): T | null {
  if (!isValidAuthenticatedRevOSUserId(userId)) return null;
  const raw = getScopedStorageItem(`${REVENUE_INTELLIGENCE_KEY_PREFIX}${keySuffix}`, userId);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeRevenueIntelligenceScopedState<T>(
  keySuffix: string,
  value: T,
  userId?: string | null
): boolean {
  if (!isValidAuthenticatedRevOSUserId(userId)) return false;
  setScopedStorageItem(
    `${REVENUE_INTELLIGENCE_KEY_PREFIX}${keySuffix}`,
    JSON.stringify(value),
    userId
  );
  return true;
}

export function clearRevenueIntelligenceScopedState(
  keySuffix: string,
  userId?: string | null
): void {
  if (!isValidAuthenticatedRevOSUserId(userId)) return;
  removeScopedStorageItem(`${REVENUE_INTELLIGENCE_KEY_PREFIX}${keySuffix}`, userId);
}

export function subscribeRevenueIntelligenceUserChange(
  listener: (userId: string | null) => void
): () => void {
  return subscribeRevOSUserChange(listener);
}

export function subscribeRevenueIntelligenceOrgChange(
  listener: (orgId: string | null) => void
): () => void {
  return subscribeRevOSOrgChange(listener);
}
