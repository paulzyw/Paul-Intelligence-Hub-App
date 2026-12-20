import { lazy, Suspense, useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { MessageSquare } from 'lucide-react';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { ScrollToTop } from './ScrollToTop';
import { useTrafficTracking } from '../hooks/useTrafficTracking';
import { CookieConsentBanner } from './cookies/CookieConsentBanner';
import { useCookieConsent } from '../context/CookieConsentContext';

const ChatAssistant = lazy(() =>
  import('./ChatAssistant').then((m) => ({ default: m.ChatAssistant }))
);
const CookiePreferenceCenter = lazy(() =>
  import('./cookies/CookiePreferenceCenter').then((m) => ({
    default: m.CookiePreferenceCenter,
  }))
);

export function Layout() {
  useTrafficTracking();
  const { isPreferencesOpen } = useCookieConsent();
  const [chatActivated, setChatActivated] = useState(false);
  const [prefsActivated, setPrefsActivated] = useState(false);

  useEffect(() => {
    if (isPreferencesOpen && !prefsActivated) {
      setPrefsActivated(true);
    }
  }, [isPreferencesOpen, prefsActivated]);

  return (
    <div className="min-h-screen flex flex-col w-full">
      <Navbar />
      <main className="flex-grow">
        <Outlet />
      </main>
      <ScrollToTop />
      {chatActivated ? (
        <Suspense fallback={null}>
          <ChatAssistant defaultOpen />
        </Suspense>
      ) : (
        <div className="fixed bottom-6 right-6 z-50">
          <button
            type="button"
            onClick={() => setChatActivated(true)}
            aria-label="Open Assistant"
            className="w-10 h-10 bg-accent text-white rounded-full shadow-lg flex items-center justify-center hover:bg-accent/90 transition-colors cursor-pointer"
          >
            <MessageSquare size={20} />
          </button>
        </div>
      )}
      <Footer />
      <CookieConsentBanner />
      {(prefsActivated || isPreferencesOpen) && (
        <Suspense fallback={null}>
          <CookiePreferenceCenter />
        </Suspense>
      )}
    </div>
  );
}
