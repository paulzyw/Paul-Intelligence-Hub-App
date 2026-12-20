import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Log chunk preload failures cleanly and let lazyWithRetry / AppErrorBoundary recover without full-page reload storms
window.addEventListener('vite:preloadError', (event) => {
  console.warn('Dynamic module preload failed; falling back to retry/error boundary.', event?.payload);
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

(window as any).__REVOS_MOUNTED__ = true;
if (typeof (window as any).__REVOS_CLEAR_BOOT_WATCHDOG__ === 'function') {
  (window as any).__REVOS_CLEAR_BOOT_WATCHDOG__();
}
