import { supabase } from '../../../lib/supabase';

export type FuimClientEventType = 'ACCESS' | 'VIEW' | 'EXPORT' | 'DENIED';

export interface FuimClientEventInput {
  featureId: string;
  eventType: FuimClientEventType;
  actionName?: string;
  resourceId?: string | null;
  traceId?: string | null;
  denialReason?: string | null;
  durationMs?: number | null;
  metadata?: Record<string, unknown>;
}

interface QueuedFuimClientEvent {
  feature_id: string;
  event_type: FuimClientEventType;
  action_name: string;
  resource_id?: string | null;
  trace_id?: string | null;
  denial_reason?: string | null;
  duration_ms?: number | null;
  metadata?: Record<string, unknown>;
}

export const FUIM_CLIENT_BATCH_SIZE = 15;
export const FUIM_CLIENT_FLUSH_DELAY_MS = 1200;
export const FUIM_CLIENT_DEDUP_MS = 20_000;

let eventQueue: QueuedFuimClientEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushInFlight: Promise<void> | null = null;
const recentEventTimestamps = new Map<string, number>();

type InvokeFn = (
  functionName: string,
  options: { body: Record<string, unknown> }
) => Promise<{ data?: any; error?: any }>;

type GetSessionFn = () => Promise<{ data: { session: { access_token?: string; user?: { id?: string } } | null } }>;

let customInvoker: InvokeFn | null = null;
let customSessionGetter: GetSessionFn | null = null;
let lifecycleListenersRegistered = false;

export const __setFuimTelemetryTransportForTests = (opts?: {
  invoke?: InvokeFn | null;
  getSession?: GetSessionFn | null;
}) => {
  customInvoker = opts?.invoke ?? null;
  customSessionGetter = opts?.getSession ?? null;
};

export const __resetFuimTelemetryQueueForTests = () => {
  eventQueue = [];
  recentEventTimestamps.clear();
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  flushInFlight = null;
};

const pruneOldDedupKeys = (nowMs: number) => {
  if (recentEventTimestamps.size <= 150) return;
  for (const [k, ts] of recentEventTimestamps.entries()) {
    if (nowMs - ts >= FUIM_CLIENT_DEDUP_MS) {
      recentEventTimestamps.delete(k);
    }
  }
};

const ensureLifecycleFlushListeners = () => {
  if (lifecycleListenersRegistered || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  lifecycleListenersRegistered = true;

  const handleVisibilityOrHide = () => {
    if (document.visibilityState === 'hidden' && eventQueue.length > 0) {
      void flushFuimTelemetryQueue();
    }
  };
  window.addEventListener('pagehide', () => {
    if (eventQueue.length > 0) {
      void flushFuimTelemetryQueue();
    }
  });
  document.addEventListener('visibilitychange', handleVisibilityOrHide);
};

const hasActiveAuthenticatedSession = async (): Promise<boolean> => {
  try {
    if (customSessionGetter) {
      const res = await customSessionGetter();
      return Boolean(res?.data?.session?.access_token && res?.data?.session?.user?.id);
    }
    const { data } = await supabase.auth.getSession();
    return Boolean(data?.session?.access_token && data?.session?.user?.id);
  } catch {
    return false;
  }
};

const invokeFuimTracker = async (events: QueuedFuimClientEvent[]): Promise<void> => {
  if (events.length === 0) return;
  const authed = await hasActiveAuthenticatedSession();
  if (!authed) return;

  const payload = {
    action: 'track-client-event',
    payload: {
      events
    }
  };

  if (customInvoker) {
    await customInvoker('feature-usage-monitoring', { body: payload });
    return;
  }

  await supabase.functions.invoke('feature-usage-monitoring', {
    body: payload
  });
};

export const flushFuimTelemetryQueue = async (): Promise<void> => {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }

  if (eventQueue.length === 0) return;
  if (flushInFlight) {
    try {
      await flushInFlight;
    } catch {
      // Non-blocking
    }
  }

  while (eventQueue.length > 0) {
    const batch = eventQueue.splice(0, FUIM_CLIENT_BATCH_SIZE);
    const run = invokeFuimTracker(batch).catch(() => {
      // Telemetry failures are strictly non-blocking and must never disrupt RevOS UI workflows
    });
    flushInFlight = run;
    try {
      await run;
    } finally {
      flushInFlight = null;
    }
  }
};

export const trackFeatureEvent = (input: FuimClientEventInput): void => {
  try {
    const featureId = String(input?.featureId || '').trim();
    if (!featureId) return;

    const eventType = input.eventType;
    if (!eventType || !['ACCESS', 'VIEW', 'EXPORT', 'DENIED'].includes(eventType)) return;

    const actionName =
      String(input.actionName || '').trim().slice(0, 120) || `client_${eventType.toLowerCase()}`;
    const resourceId = input.resourceId ? String(input.resourceId).trim().slice(0, 120) : null;
    const nowMs = Date.now();

    const dedupKey = `${featureId}|${eventType}|${actionName}|${resourceId || ''}`;
    const lastSentAt = recentEventTimestamps.get(dedupKey);
    if (lastSentAt !== undefined && nowMs - lastSentAt < FUIM_CLIENT_DEDUP_MS) {
      return;
    }

    recentEventTimestamps.set(dedupKey, nowMs);
    pruneOldDedupKeys(nowMs);

    const routePath =
      typeof window !== 'undefined' && window.location?.pathname ? window.location.pathname : undefined;

    const serializedEvent: QueuedFuimClientEvent = {
      feature_id: featureId.slice(0, 120),
      event_type: eventType,
      action_name: actionName,
      ...(resourceId ? { resource_id: resourceId } : {}),
      ...(input.traceId ? { trace_id: String(input.traceId).trim().slice(0, 120) } : {}),
      ...(eventType === 'DENIED' && input.denialReason
        ? { denial_reason: String(input.denialReason).trim().slice(0, 300) }
        : {}),
      ...(typeof input.durationMs === 'number' && Number.isFinite(input.durationMs)
        ? { duration_ms: Math.max(0, Math.round(input.durationMs)) }
        : {}),
      metadata: {
        ...(input.metadata || {}),
        ...(routePath && !input.metadata?.route ? { route: routePath } : {})
      }
    };

    ensureLifecycleFlushListeners();
    eventQueue.push(serializedEvent);

    // Flush immediately on export/denied or when batch threshold is reached
    if (
      eventType === 'EXPORT' ||
      eventType === 'DENIED' ||
      eventQueue.length >= FUIM_CLIENT_BATCH_SIZE
    ) {
      void flushFuimTelemetryQueue();
      return;
    }

    if (!flushTimer) {
      flushTimer = setTimeout(() => {
        void flushFuimTelemetryQueue();
      }, FUIM_CLIENT_FLUSH_DELAY_MS);
    }
  } catch {
    // Non-blocking telemetry
  }
};
