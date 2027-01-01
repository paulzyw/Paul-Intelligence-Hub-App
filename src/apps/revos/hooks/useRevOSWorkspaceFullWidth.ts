import { useCallback, useEffect, useState } from 'react';

const WORKSPACE_FULL_WIDTH_STORAGE_KEY = 'revos_workspace_full_width';
const WORKSPACE_FULL_WIDTH_EVENT = 'revos-workspace-full-width';

function readStoredFullWidth(): boolean {
  try {
    return localStorage.getItem(WORKSPACE_FULL_WIDTH_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function useRevOSWorkspaceFullWidth() {
  const [isFullWidth, setIsFullWidth] = useState<boolean>(readStoredFullWidth);

  useEffect(() => {
    const handleWidthChange = (e: Event) => {
      const customEvent = e as CustomEvent<boolean>;
      if (typeof customEvent?.detail === 'boolean') {
        setIsFullWidth((prev) => (prev === customEvent.detail ? prev : customEvent.detail));
        return;
      }
      const stored = readStoredFullWidth();
      setIsFullWidth((prev) => (prev === stored ? prev : stored));
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== WORKSPACE_FULL_WIDTH_STORAGE_KEY) return;
      const stored = readStoredFullWidth();
      setIsFullWidth((prev) => (prev === stored ? prev : stored));
    };

    window.addEventListener(WORKSPACE_FULL_WIDTH_EVENT, handleWidthChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(WORKSPACE_FULL_WIDTH_EVENT, handleWidthChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const toggleFullWidth = useCallback(() => {
    setIsFullWidth((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(WORKSPACE_FULL_WIDTH_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage write errors (e.g. restricted browsing mode)
      }
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent<boolean>(WORKSPACE_FULL_WIDTH_EVENT, { detail: next }));
      }, 0);
      return next;
    });
  }, []);

  return { isFullWidth, toggleFullWidth };
}
