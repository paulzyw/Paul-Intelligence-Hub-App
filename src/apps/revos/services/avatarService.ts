import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../../lib/supabase';
import {
  getScopedStorageItem,
  resolveAuthenticatedRevOSUserId,
  setScopedStorageItem,
  removeScopedStorageItem,
  subscribeRevOSUserChange
} from '../utils/userIsolation';

export const REVOS_AVATAR_CHANGED_EVENT = 'revos_avatar_changed';
export const AVATARS_STORAGE_BUCKET = 'avatars';
export const MAX_AVATAR_SIZE_BYTES = 100 * 1024; // 100 KB limit strictly enforced
export const SUGGESTED_AVATAR_PIXELS = 500; // 500x500px suggested

export interface AvatarValidationResult {
  valid: boolean;
  error?: string;
  bytes?: number;
  width?: number;
  height?: number;
}

export interface UserAvatarData {
  avatarUrl: string | null;
  fullName: string | null;
  initials: string;
}

/**
 * Computes two-character uppercase initials matching the User Role Management table:
 * `(fullName || email).trim().substring(0, 2).toUpperCase()`
 */
export function computeAvatarInitials(
  fullName?: string | null,
  email?: string | null
): string {
  const source = String(fullName || email || 'U').trim();
  if (!source) return 'U';
  return source.substring(0, 2).toUpperCase();
}

/**
 * Validates a candidate avatar file against RevOS business rules:
 * 1) Size strictly <= 100KB
 * 2) Format WebP or PNG only
 * 3) Inspects image dimensions (suggested 500x500)
 */
export async function validateAvatarFile(file: File): Promise<AvatarValidationResult> {
  if (!file) {
    return { valid: false, error: 'No file provided.' };
  }

  // 1. Size constraint <= 100KB
  if (file.size > MAX_AVATAR_SIZE_BYTES) {
    const sizeKb = (file.size / 1024).toFixed(1);
    return {
      valid: false,
      bytes: file.size,
      error: `File size exceeds 100KB limit (current: ${sizeKb} KB). Please optimize or choose a smaller image.`
    };
  }

  // 2. MIME type & extension check (WebP or PNG only)
  const isMimeValid = file.type === 'image/webp' || file.type === 'image/png';
  const lowerName = file.name.toLowerCase();
  const isExtValid = lowerName.endsWith('.webp') || lowerName.endsWith('.png');

  if (!isMimeValid && !isExtValid) {
    return {
      valid: false,
      bytes: file.size,
      error: 'Invalid image format. Only WebP (.webp) and PNG (.png) files are allowed.'
    };
  }

  // 3. Inspect image dimensions for guidance
  try {
    const dimensions = await inspectImageDimensions(file);
    return {
      valid: true,
      bytes: file.size,
      width: dimensions.width,
      height: dimensions.height
    };
  } catch {
    return {
      valid: true,
      bytes: file.size
    };
  }
}

/**
 * Reads image width and height using an in-memory Image element
 */
export function inspectImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Unable to read image dimensions.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Converts a File into a base64 encoded string
 */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === 'string') {
        resolve(result);
      } else {
        reject(new Error('Failed reading file as data URL.'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsDataURL(file);
  });
}

/**
 * Broadcasts avatar update to all listening components across the application
 */
export function broadcastAvatarChange(
  avatarUrl: string | null,
  extra?: { fullName?: string | null; initials?: string }
): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(REVOS_AVATAR_CHANGED_EVENT, {
        detail: {
          avatarUrl,
          fullName: extra?.fullName ?? null,
          initials: extra?.initials
        }
      })
    );
  }
}

async function extractEdgeFunctionErrorDetails(
  error: any
): Promise<{ message: string; isUnavailable: boolean }> {
  if (!error) return { message: '', isUnavailable: false };

  const status = error?.context?.status ?? error?.status;
  let serverMessage = '';
  try {
    if (error?.context && typeof error.context.json === 'function') {
      const body = await error.context.json();
      if (body?.error) {
        serverMessage = String(body.error);
      }
    }
  } catch {
    // ignore JSON parse failure
  }

  const rawMessage = serverMessage || String(error?.message || error || '');
  const lower = rawMessage.toLowerCase();
  const isUnavailable =
    status === 404 ||
    lower.includes('failed to send a request') ||
    lower.includes('failed to fetch') ||
    lower.includes('not found') ||
    lower.includes('functionsfetcherror');

  return { message: rawMessage, isUnavailable };
}

async function resolveClientUserNameAndInitials(userId: string): Promise<{
  fullName: string | null;
  initials: string;
}> {
  let fullName: string | null = null;
  let email: string | null = null;

  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData?.user;
    if (user) {
      email = user.email || null;
      fullName =
        String(user.user_metadata?.full_name || user.user_metadata?.name || '').trim() || null;
    }
  } catch (_) {}

  try {
    const [{ data: profileRow }, { data: revosRow }] = await Promise.all([
      supabase.from('profiles').select('full_name, email').eq('id', userId).maybeSingle(),
      supabase.from('revos_profiles').select('full_name').eq('id', userId).maybeSingle()
    ]);

    const dbName = String(profileRow?.full_name || revosRow?.full_name || '').trim();
    if (dbName) fullName = dbName;
    if (!email && profileRow?.email) email = profileRow.email;
  } catch (_) {}

  const initials = computeAvatarInitials(fullName, email);
  return { fullName, initials };
}

async function purgeClientOldAvatarFiles(userId: string, keepFileName?: string): Promise<void> {
  try {
    const { data: files } = await supabase.storage
      .from(AVATARS_STORAGE_BUCKET)
      .list(userId, { limit: 100 });
    if (!Array.isArray(files) || files.length === 0) return;

    const obsoletePaths = files
      .filter((f) => f?.name && f.name !== '.emptyFolderPlaceholder' && f.name !== keepFileName)
      .map((f) => `${userId}/${f.name}`);

    if (obsoletePaths.length > 0) {
      await supabase.storage.from(AVATARS_STORAGE_BUCKET).remove(obsoletePaths);
    }
  } catch (_) {}
}

/**
 * Resolves the authenticated user's avatar & text initials strictly through the backend
 * edge function (`revos-avatar`), with graceful client fallback only if unreachable.
 */
export async function fetchUserAvatarBackend(): Promise<UserAvatarData> {
  const userId = await resolveAuthenticatedRevOSUserId();
  if (!userId) {
    return { avatarUrl: null, fullName: null, initials: 'U' };
  }

  // 1. Primary path: Backend-controlled Edge Function `revos-avatar`
  try {
    const { data, error } = await supabase.functions.invoke('revos-avatar', {
      body: { action: 'render-avatar' }
    });

    if (!error && data && data.ok) {
      const url = data.avatarUrl || null;
      const fullName = data.fullName || null;
      const initials = data.initials || computeAvatarInitials(fullName, null);

      if (url) {
        setScopedStorageItem('avatar_url', url);
      } else {
        removeScopedStorageItem('avatar_url');
      }
      setScopedStorageItem('avatar_initials', initials);
      if (fullName) {
        setScopedStorageItem('avatar_full_name', fullName);
      }

      return { avatarUrl: url, fullName, initials };
    }

    if (error) {
      const details = await extractEdgeFunctionErrorDetails(error);
      if (!details.isUnavailable) {
        console.warn('revos-avatar backend render error:', details.message);
      }
    }
  } catch (edgeErr) {
    console.debug('revos-avatar edge function call unreachable, using fallback:', edgeErr);
  }

  // 2. Fallback if Edge Function is not deployed yet: resolve name/initials + bucket image
  const { fullName, initials } = await resolveClientUserNameAndInitials(userId);
  setScopedStorageItem('avatar_initials', initials);
  if (fullName) {
    setScopedStorageItem('avatar_full_name', fullName);
  }

  try {
    const { data: files } = await supabase.storage
      .from(AVATARS_STORAGE_BUCKET)
      .list(userId, { limit: 100 });
    if (files && files.length > 0) {
      const imageFiles = files.filter(
        (f) => f?.name && f.name !== '.emptyFolderPlaceholder' && /\.(png|webp)$/i.test(f.name)
      );
      imageFiles.sort((a, b) => {
        const ta = a.updated_at ? new Date(a.updated_at).getTime() : 0;
        const tb = b.updated_at ? new Date(b.updated_at).getTime() : 0;
        return tb - ta;
      });
      const avatarFile = imageFiles[0];
      if (avatarFile) {
        const storagePath = `${userId}/${avatarFile.name}`;
        const { data: signedData } = await supabase.storage
          .from(AVATARS_STORAGE_BUCKET)
          .createSignedUrl(storagePath, 60 * 60 * 24);
        if (signedData?.signedUrl) {
          setScopedStorageItem('avatar_url', signedData.signedUrl);
          return { avatarUrl: signedData.signedUrl, fullName, initials };
        }
        const { data: pubData } = supabase.storage
          .from(AVATARS_STORAGE_BUCKET)
          .getPublicUrl(storagePath);
        const publicUrl = pubData?.publicUrl ? `${pubData.publicUrl}?t=${Date.now()}` : null;
        if (publicUrl) {
          setScopedStorageItem('avatar_url', publicUrl);
          return { avatarUrl: publicUrl, fullName, initials };
        }
      }
    }
  } catch (_) {}

  try {
    const { data: userData } = await supabase.auth.getUser();
    const metaUrl = userData?.user?.user_metadata?.avatar_url;
    if (metaUrl) {
      setScopedStorageItem('avatar_url', metaUrl);
      return { avatarUrl: metaUrl, fullName, initials };
    }
  } catch (_) {}

  const cachedUrl = getScopedStorageItem('avatar_url');
  return {
    avatarUrl: cachedUrl || null,
    fullName,
    initials
  };
}

/**
 * Uploads a user avatar through the backend-controlled edge function,
 * enforcing <= 100KB limit, WebP/PNG formats, and strictly single-file replacement per user.
 */
export async function uploadUserAvatarBackend(
  file: File
): Promise<{ ok: boolean; avatarUrl: string }> {
  const validation = await validateAvatarFile(file);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid avatar image.');
  }

  const userId = await resolveAuthenticatedRevOSUserId();
  if (!userId) {
    throw new Error('Authentication required to upload an avatar.');
  }

  const base64Data = await fileToBase64(file);
  const isWebp = file.type === 'image/webp' || file.name.toLowerCase().endsWith('.webp');
  const contentType = isWebp ? 'image/webp' : 'image/png';
  const fileExtension = isWebp ? 'webp' : 'png';

  // 1. Primary path: Backend Edge Function revos-avatar
  let shouldFallbackToClientStorage = false;
  try {
    const { data, error } = await supabase.functions.invoke('revos-avatar', {
      body: {
        action: 'upload-avatar',
        fileBase64: base64Data,
        contentType,
        fileName: `avatar.${fileExtension}`
      }
    });

    if (!error && data?.ok && data?.avatarUrl) {
      const avatarUrl = data.avatarUrl;
      setScopedStorageItem('avatar_url', avatarUrl);
      if (data.initials) setScopedStorageItem('avatar_initials', data.initials);
      if (data.fullName) setScopedStorageItem('avatar_full_name', data.fullName);
      broadcastAvatarChange(avatarUrl, {
        fullName: data.fullName,
        initials: data.initials
      });
      return { ok: true, avatarUrl };
    }

    if (error) {
      const details = await extractEdgeFunctionErrorDetails(error);
      if (!details.isUnavailable) {
        throw new Error(details.message || 'Avatar upload rejected by backend.');
      }
      shouldFallbackToClientStorage = true;
    } else if (data?.error) {
      throw new Error(String(data.error));
    }
  } catch (edgeErr: any) {
    const msg = String(edgeErr?.message || '');
    const lower = msg.toLowerCase();
    const isNetworkOrMissing =
      lower.includes('failed to send a request') ||
      lower.includes('failed to fetch') ||
      lower.includes('not found');

    if (!isNetworkOrMissing && !shouldFallbackToClientStorage) {
      throw edgeErr;
    }
    shouldFallbackToClientStorage = true;
  }

  if (!shouldFallbackToClientStorage) {
    throw new Error('Failed to upload avatar.');
  }

  // 2. Fallback if Edge Function is not deployed yet: Upload new file and purge all prior files
  const timestamp = Date.now();
  const newFileName = `avatar-${timestamp}.${fileExtension}`;
  const targetPath = `${userId}/${newFileName}`;
  const { error: uploadError } = await supabase.storage
    .from(AVATARS_STORAGE_BUCKET)
    .upload(targetPath, file, {
      contentType,
      upsert: true
    });

  if (uploadError) {
    throw new Error(
      `Upload to '${AVATARS_STORAGE_BUCKET}' bucket failed: ${uploadError.message}. Ensure the 'avatars' bucket and storage policies exist, and deploy the 'revos-avatar' Edge Function.`
    );
  }

  // Strictly keep only the newly uploaded image for this user
  await purgeClientOldAvatarFiles(userId, newFileName);

  let finalUrl = '';
  const { data: signedData } = await supabase.storage
    .from(AVATARS_STORAGE_BUCKET)
    .createSignedUrl(targetPath, 60 * 60 * 24);

  if (signedData?.signedUrl) {
    finalUrl = signedData.signedUrl;
  } else {
    const { data: pubData } = supabase.storage
      .from(AVATARS_STORAGE_BUCKET)
      .getPublicUrl(targetPath);
    finalUrl = pubData?.publicUrl ? `${pubData.publicUrl}?t=${timestamp}` : '';
  }

  try {
    await supabase.auth.updateUser({
      data: {
        avatar_path: targetPath,
        avatar_url: finalUrl,
        avatar_updated_at: new Date().toISOString()
      }
    });
  } catch (updateErr) {
    console.warn('Failed updating user auth metadata with avatar:', updateErr);
  }

  const { fullName, initials } = await resolveClientUserNameAndInitials(userId);
  setScopedStorageItem('avatar_url', finalUrl);
  setScopedStorageItem('avatar_initials', initials);
  if (fullName) setScopedStorageItem('avatar_full_name', fullName);
  broadcastAvatarChange(finalUrl, { fullName, initials });
  return { ok: true, avatarUrl: finalUrl };
}

/**
 * Removes the user's avatar through the backend edge function (with storage fallback).
 */
export async function deleteUserAvatarBackend(): Promise<{ ok: boolean }> {
  const userId = await resolveAuthenticatedRevOSUserId();
  if (!userId) {
    throw new Error('Authentication required to delete avatar.');
  }

  // 1. Try Backend Edge Function revos-avatar
  try {
    const { data, error } = await supabase.functions.invoke('revos-avatar', {
      body: { action: 'delete-avatar' }
    });

    if (!error && data?.ok) {
      removeScopedStorageItem('avatar_url');
      if (data.initials) setScopedStorageItem('avatar_initials', data.initials);
      if (data.fullName) setScopedStorageItem('avatar_full_name', data.fullName);
      broadcastAvatarChange(null, {
        fullName: data.fullName,
        initials: data.initials
      });
      return { ok: true };
    }

    if (error) {
      const details = await extractEdgeFunctionErrorDetails(error);
      if (!details.isUnavailable) {
        throw new Error(details.message || 'Avatar removal rejected by server.');
      }
    }
  } catch (edgeErr: any) {
    const msg = String(edgeErr?.message || '').toLowerCase();
    if (
      !msg.includes('failed to send a request') &&
      !msg.includes('failed to fetch') &&
      !msg.includes('not found')
    ) {
      throw edgeErr;
    }
  }

  // 2. Direct storage fallback
  await purgeClientOldAvatarFiles(userId);

  try {
    await supabase.auth.updateUser({
      data: {
        avatar_path: null,
        avatar_url: null,
        avatar_updated_at: new Date().toISOString()
      }
    });
  } catch (_) {}

  const { fullName, initials } = await resolveClientUserNameAndInitials(userId);
  removeScopedStorageItem('avatar_url');
  setScopedStorageItem('avatar_initials', initials);
  if (fullName) setScopedStorageItem('avatar_full_name', fullName);
  broadcastAvatarChange(null, { fullName, initials });
  return { ok: true };
}

/**
 * React Hook for consuming the backend-rendered user avatar (or name-based text initials fallback)
 */
export function useUserAvatar(userIdHint?: string | null) {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => {
    return getScopedStorageItem('avatar_url');
  });
  const [fullName, setFullName] = useState<string | null>(() => {
    return getScopedStorageItem('avatar_full_name');
  });
  const [initials, setInitials] = useState<string>(() => {
    return getScopedStorageItem('avatar_initials') || 'U';
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchUserAvatarBackend();
      setAvatarUrl(res.avatarUrl);
      setFullName(res.fullName);
      setInitials(res.initials);
    } catch (err: any) {
      setError(err?.message || 'Failed to load avatar.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh, userIdHint]);

  useEffect(() => {
    const handleAvatarChange = (e: Event) => {
      const customEvent = e as CustomEvent<{
        avatarUrl: string | null;
        fullName?: string | null;
        initials?: string;
      }>;
      if (customEvent.detail) {
        setAvatarUrl(customEvent.detail.avatarUrl);
        if (customEvent.detail.fullName !== undefined) {
          setFullName(customEvent.detail.fullName);
        }
        if (customEvent.detail.initials) {
          setInitials(customEvent.detail.initials);
        }
      } else {
        void refresh();
      }
    };

    window.addEventListener(REVOS_AVATAR_CHANGED_EVENT, handleAvatarChange);
    const unsubscribeUser = subscribeRevOSUserChange(() => {
      setAvatarUrl(null);
      setFullName(null);
      setInitials('U');
      void refresh();
    });

    const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setAvatarUrl(null);
        setFullName(null);
        setInitials('U');
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void refresh();
      }
    });

    return () => {
      window.removeEventListener(REVOS_AVATAR_CHANGED_EVENT, handleAvatarChange);
      unsubscribeUser();
      authSub?.subscription?.unsubscribe();
    };
  }, [refresh]);

  return {
    avatarUrl,
    fullName,
    initials,
    loading,
    error,
    refresh,
    uploadAvatar: uploadUserAvatarBackend,
    deleteAvatar: deleteUserAvatarBackend
  };
}
