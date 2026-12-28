import { useCallback, useEffect, useRef } from 'react';
import {
  trackFeatureEvent,
  flushFuimTelemetryQueue,
  type FuimClientEventInput
} from '../services/fuimTelemetryService';

export const useFeatureTelemetry = () => {
  const track = useCallback((input: FuimClientEventInput) => {
    trackFeatureEvent(input);
  }, []);

  const trackView = useCallback(
    (featureId: string, actionName = 'view_open', resourceId?: string | null, metadata?: Record<string, unknown>) => {
      trackFeatureEvent({
        featureId,
        eventType: 'VIEW',
        actionName,
        resourceId,
        metadata
      });
    },
    []
  );

  const trackAccess = useCallback(
    (featureId: string, actionName = 'route_mount', resourceId?: string | null, metadata?: Record<string, unknown>) => {
      trackFeatureEvent({
        featureId,
        eventType: 'ACCESS',
        actionName,
        resourceId,
        metadata
      });
    },
    []
  );

  const trackExport = useCallback(
    (featureId: string, actionName = 'client_export', resourceId?: string | null, metadata?: Record<string, unknown>) => {
      trackFeatureEvent({
        featureId,
        eventType: 'EXPORT',
        actionName,
        resourceId,
        metadata
      });
    },
    []
  );

  const trackDenied = useCallback(
    (featureId: string, denialReason?: string | null, actionName = 'feature_gate_blocked', metadata?: Record<string, unknown>) => {
      trackFeatureEvent({
        featureId,
        eventType: 'DENIED',
        actionName,
        denialReason,
        metadata
      });
    },
    []
  );

  return {
    track,
    trackAccess,
    trackView,
    trackExport,
    trackDenied,
    flush: flushFuimTelemetryQueue
  };
};

interface UseTrackFeatureMountOptions {
  enabled?: boolean;
  eventType?: 'ACCESS' | 'VIEW';
  actionName?: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Automatically logs an ACCESS or VIEW telemetry event when a mounted engine or sub-feature view becomes active.
 */
export const useTrackFeatureMount = (
  featureId: string | null | undefined,
  options: UseTrackFeatureMountOptions = {}
) => {
  const {
    enabled = true,
    eventType = 'VIEW',
    actionName = 'feature_view_mount',
    resourceId = null,
    metadata
  } = options;
  const lastTrackedSigRef = useRef<string>('');

  useEffect(() => {
    if (!enabled || !featureId) return;
    const sig = `${featureId}|${eventType}|${actionName}|${resourceId || ''}`;
    if (lastTrackedSigRef.current === sig) return;
    lastTrackedSigRef.current = sig;

    trackFeatureEvent({
      featureId,
      eventType,
      actionName,
      resourceId,
      metadata
    });
  }, [enabled, featureId, eventType, actionName, resourceId, metadata]);
};
