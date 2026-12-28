import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Lock } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import {
  CANONICAL_FEATURE_CATALOG,
  CANONICAL_ROLE_FEATURE_MATRIX
} from '../services/authAdminService';
import { trackFeatureEvent } from '../services/fuimTelemetryService';

const ROLE_LABELS: Record<string, string> = {
  free_user: 'Free User',
  paid_user: 'Paid User',
  super_paid_user: 'Super Paid User',
  enterprise_user: 'Enterprise User',
  strategic_partner: 'Strategic Partner',
  revos_admin: 'RevOS Admin',
  super_admin: 'Super Admin',
  guest: 'Guest'
};

export interface UseFeatureAccessResult {
  isAllowed: boolean;
  role: string;
  roleLabel: string;
  tooltipMessage: string;
  featureId?: string;
  featureKey?: string;
  featureName?: string;
}

export const useFeatureAccess = (featureIdentifier: string): UseFeatureAccessResult => {
  const { profile, entitlements, authorized } = useAuth();
  const rawRole = (profile?.role || 'free_user').toLowerCase().trim();
  const roleLabel = ROLE_LABELS[rawRole] || 'Free User';

  const cleanId = featureIdentifier.trim().toLowerCase();
  const catalogItem = CANONICAL_FEATURE_CATALOG.find(
    (f) =>
      f.id.toLowerCase() === cleanId ||
      f.feature_key.toLowerCase() === cleanId ||
      `feature.${f.feature_key.toLowerCase()}` === cleanId
  );

  const targetId = catalogItem?.id || featureIdentifier;
  const targetKey = catalogItem?.feature_key || featureIdentifier;
  const featureName = catalogItem?.feature_name || featureIdentifier;

  if (rawRole === 'super_admin') {
    return {
      isAllowed: true,
      role: rawRole,
      roleLabel,
      tooltipMessage: '',
      featureId: targetId,
      featureKey: targetKey,
      featureName
    };
  }

  let isAllowed = false;
  if (authorized && Array.isArray(entitlements) && entitlements.length > 0) {
    const normEnts = new Set(entitlements.map((e) => String(e).replace(/^feature\./, '').trim().toLowerCase()));
    isAllowed =
      normEnts.has(targetId.toLowerCase()) ||
      normEnts.has(targetKey.toLowerCase()) ||
      normEnts.has(cleanId);
  } else {
    const roleCells = CANONICAL_ROLE_FEATURE_MATRIX[rawRole] || CANONICAL_ROLE_FEATURE_MATRIX.free_user;
    isAllowed = Boolean(roleCells[targetId]);
  }

  const tooltipMessage = `Your current account type (${roleLabel}) is not eligible to access this feature. Please upgrade your account.`;

  return {
    isAllowed,
    role: rawRole,
    roleLabel,
    tooltipMessage,
    featureId: targetId,
    featureKey: targetKey,
    featureName
  };
};

interface FeatureGateProps {
  featureId: string;
  children: React.ReactNode;
  className?: string;
  asInline?: boolean;
  block?: boolean;
}

export const FeatureGate: React.FC<FeatureGateProps> = ({
  featureId,
  children,
  className = '',
  asInline = false,
  block = false
}) => {
  const { isAllowed, tooltipMessage, featureId: resolvedFeatureId } = useFeatureAccess(featureId);
  const [showTooltip, setShowTooltip] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placeBelow: boolean }>({
    top: 0,
    left: 0,
    placeBelow: false
  });
  const containerRef = useRef<HTMLDivElement & HTMLSpanElement>(null);
  const hideTimerRef = useRef<number | null>(null);

  const updateCoords = useCallback(() => {
    if (!containerRef.current || typeof window === 'undefined') return;
    const rect = containerRef.current.getBoundingClientRect();
    const placeBelow = rect.top < 110;
    const centerX = rect.left + rect.width / 2;
    const clampedX = Math.min(window.innerWidth - 156, Math.max(156, centerX));
    setCoords({
      top: placeBelow ? rect.bottom + 8 : rect.top - 8,
      left: clampedX,
      placeBelow
    });
  }, []);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  if (isAllowed) {
    return <>{children}</>;
  }

  const handleTriggerEnter = () => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    updateCoords();
    setShowTooltip(true);
  };

  const handleTriggerLeave = () => {
    hideTimerRef.current = window.setTimeout(() => {
      setShowTooltip(false);
    }, 200);
  };

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    updateCoords();
    setShowTooltip(true);
    trackFeatureEvent({
      featureId: resolvedFeatureId || featureId,
      eventType: 'DENIED',
      actionName: 'feature_gate_blocked_click',
      denialReason: tooltipMessage
    });
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      setShowTooltip(false);
    }, 4500);
  };

  const ContainerTag = asInline ? 'span' : 'div';
  const displayClass = block ? 'block w-full' : 'inline-block';

  const tooltipElement =
    showTooltip && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="tooltip"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              transform: coords.placeBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)'
            }}
            className="z-[9999] w-72 max-w-[calc(100vw-1rem)] p-3 rounded-xl bg-slate-900/95 border border-amber-500/40 text-white shadow-2xl backdrop-blur-md pointer-events-none select-none"
          >
            <div className="flex items-start gap-2.5">
              <div className="p-1 rounded-lg bg-amber-500/20 text-amber-400 shrink-0 mt-0.5 border border-amber-500/30">
                <Lock size={13} />
              </div>
              <div className="flex-1 text-left leading-snug">
                <div className="text-[10px] uppercase tracking-wider font-extrabold text-amber-400 mb-0.5">
                  Feature Access Restricted
                </div>
                <p className="text-xs text-slate-200 font-sans font-medium">
                  {tooltipMessage}
                </p>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <ContainerTag
      ref={containerRef}
      className={`relative ${displayClass} ${className}`}
      onMouseEnter={handleTriggerEnter}
      onMouseLeave={handleTriggerLeave}
      onClick={handleClick}
    >
      <div
        className={`opacity-45 grayscale contrast-75 cursor-not-allowed select-none pointer-events-none relative transition-all ${block ? 'w-full' : ''}`}
        aria-disabled="true"
      >
        {children}
      </div>
      {tooltipElement}
    </ContainerTag>
  );
};
