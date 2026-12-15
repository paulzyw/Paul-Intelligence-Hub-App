import React, { useEffect, useState } from 'react';
import { computeAvatarInitials, useUserAvatar } from '../services/avatarService';

interface BackendUserAvatarProps {
  userId?: string | null;
  fallbackName?: string | null;
  fallbackEmail?: string | null;
  sizeClass?: string;
  textSizeClass?: string;
  showFallbackIcon?: boolean;
  alt?: string;
  className?: string;
}

/**
 * Renders the user's backend-authorized circular avatar resolved through the
 * `revos-avatar` Edge Function (`render-avatar`).
 * - When an uploaded image exists, trims it to a circular crop (`rounded-full object-cover`).
 * - When no image is uploaded, renders a circular name-based text avatar matching the
 *   User Role Management table style (e.g., "Paul Wang" -> "PA").
 */
export const BackendUserAvatar: React.FC<BackendUserAvatarProps> = ({
  userId,
  fallbackName,
  fallbackEmail,
  sizeClass = 'w-8 h-8',
  textSizeClass = 'text-xs',
  showFallbackIcon = true,
  alt = 'User avatar',
  className = ''
}) => {
  const { avatarUrl, fullName, initials, refresh } = useUserAvatar(userId);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  const effectiveName = fullName || fallbackName || null;
  const effectiveInitials =
    initials && initials !== 'U'
      ? initials
      : computeAvatarInitials(effectiveName, fallbackEmail);

  if (avatarUrl && !imgError) {
    return (
      <div
        className={`${sizeClass} rounded-full overflow-hidden border border-accent/40 bg-bg-surface shrink-0 ${className}`}
        title={effectiveName || alt}
      >
        <img
          src={avatarUrl}
          alt={alt}
          className="w-full h-full object-cover rounded-full block"
          onError={() => {
            setImgError(true);
            void refresh();
          }}
        />
      </div>
    );
  }

  if (!showFallbackIcon) {
    return null;
  }

  return (
    <div
      className={`${sizeClass} rounded-full bg-accent/10 border border-accent/25 text-accent flex items-center justify-center font-black ${textSizeClass} font-mono shrink-0 select-none ${className}`}
      title={effectiveName || alt}
      aria-label={effectiveName ? `${effectiveName} avatar` : alt}
    >
      {effectiveInitials}
    </div>
  );
};
