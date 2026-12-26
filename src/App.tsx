/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Component, lazy, Suspense, type ComponentType, type ErrorInfo, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { CookieConsentProvider } from './context/CookieConsentContext';
import { Layout } from './components/Layout';
import { ScrollReset } from './components/ScrollReset';
import { DynamicTitle } from './components/DynamicTitle';
import { ProtectedRoute } from './components/ProtectedRoute';
import { PageSkeleton } from './components/PageSkeleton';
import { Home } from './pages/Home';

function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 2
) {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
        }
      }
    }
    throw lastError;
  });
}

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error?.message || 'An unexpected display error occurred.'
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Root application error boundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full flex items-center justify-center p-6 bg-slate-950 text-slate-100">
          <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8 text-center space-y-4 shadow-xl">
            <h1 className="text-lg font-bold text-white">Something went wrong</h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              The preview ran into a temporary loading or display issue. Reloading usually restores the page right away.
            </p>
            <p className="text-[11px] font-mono text-slate-400 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-amber-500 text-black text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Route-level code-splitting: Lazy load secondary pages to eliminate monolithic bundle payload
const AboutRevos = lazyWithRetry(() => import('./pages/AboutRevos').then(m => ({ default: m.AboutRevos })));
const FounderProfile = lazyWithRetry(() => import('./pages/founderProfile').then(m => ({ default: m.FounderProfile })));
const AboutFounder = lazyWithRetry(() => import('./pages/aboutFounder').then(m => ({ default: m.AboutFounder })));
const FounderInsights = lazyWithRetry(() => import('./pages/founderInsights').then(m => ({ default: m.FounderInsights })));
const Contact = lazyWithRetry(() => import('./pages/Contact').then(m => ({ default: m.Contact })));
const Admin = lazyWithRetry(() => import('./pages/Admin').then(m => ({ default: m.Admin })));
const PostDetail = lazyWithRetry(() => import('./pages/PostDetail').then(m => ({ default: m.PostDetail })));
const Insights = lazyWithRetry(() => import('./pages/Insights').then(m => ({ default: m.Insights })));
const InsightDetail = lazyWithRetry(() => import('./pages/InsightDetail').then(m => ({ default: m.InsightDetail })));
const FounderResearch = lazyWithRetry(() => import('./pages/founderResearch').then(m => ({ default: m.FounderResearch })));
const ResearchDetail = lazyWithRetry(() => import('./pages/ResearchDetail').then(m => ({ default: m.ResearchDetail })));
const FounderImpact = lazyWithRetry(() => import('./pages/founderImpact').then(m => ({ default: m.FounderImpact })));
const ProductOverviewRevos = lazyWithRetry(() => import('./pages/ProductOverviewRevos').then(m => ({ default: m.ProductOverviewRevos })));
const Pricing = lazyWithRetry(() => import('./pages/Pricing').then(m => ({ default: m.Pricing })));
const Auth = lazyWithRetry(() => import('./pages/Auth').then(m => ({ default: m.Auth })));
const RevOSApp = lazyWithRetry(() => import('./apps/revos/RevOSApp').then(m => ({ default: m.RevOSApp })));
const CookiePolicy = lazyWithRetry(() => import('./pages/CookiePolicy').then(m => ({ default: m.CookiePolicy })));
const PrivacyPolicy = lazyWithRetry(() => import('./pages/PrivacyPolicy').then(m => ({ default: m.PrivacyPolicy })));
const TermsOfService = lazyWithRetry(() => import('./pages/TermsOfService').then(m => ({ default: m.TermsOfService })));
const RefundPolicy = lazyWithRetry(() => import('./pages/RefundPolicy').then(m => ({ default: m.RefundPolicy })));
const AiDisclaimer = lazyWithRetry(() => import('./pages/AiDisclaimer').then(m => ({ default: m.AiDisclaimer })));

export default function App() {
  return (
    <AppErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
        <CookieConsentProvider>
          <BrowserRouter>
            <ScrollReset />
            <DynamicTitle />
            <Suspense fallback={<PageSkeleton />}>
              <Routes>
                <Route path="/" element={<Layout />}>
                  <Route index element={<Home />} />
                  {/* About / Founder Routes */}
                  <Route path="about/aboutRevos" element={<AboutRevos />} />
                  <Route path="about/aboutFounder" element={<AboutFounder />} />
                  <Route path="about/founderProfile" element={<FounderProfile />} />
                  <Route path="about/founderImpact" element={<FounderImpact />} />
                  <Route path="about/founderInsights" element={<FounderInsights />} />
                  <Route path="about/founderResearch" element={<FounderResearch />} />
                  <Route path="about/contact" element={<Contact />} />

                  {/* Backward-compatibility redirects */}
                  <Route path="about/revos" element={<Navigate to="/about/aboutRevos" replace />} />
                  <Route path="about" element={<Navigate to="/about/aboutRevos" replace />} />
                  <Route path="founder" element={<Navigate to="/about/founderProfile" replace />} />
                  <Route path="impact" element={<Navigate to="/about/founderImpact" replace />} />
                  {/* Revenue Insights Module */}
                  <Route path="resources/insights" element={<Insights />} />
                  <Route path="resources/insights/:slug" element={<InsightDetail />} />
                  <Route path="insights" element={<Navigate to="/resources/insights" replace />} />
                  <Route path="insights/:slug" element={<Navigate to="/resources/insights/:slug" replace />} />
                  
                  <Route path="research" element={<Navigate to="/about/founderResearch" replace />} />
                  <Route path="contact" element={<Navigate to="/about/contact" replace />} />
                  <Route path="theme" element={<Navigate to="/" replace />} />
                  <Route path="auth" element={<Auth />} />
                  <Route path="product" element={<Navigate to="/product/overview/revos" replace />} />
                  <Route path="product/overview" element={<Navigate to="/product/overview/revos" replace />} />
                  <Route path="product/feature" element={<Navigate to="/product/overview/revos" replace />} />
                  <Route path="product/overview/revos" element={<ProductOverviewRevos />} />
                  <Route path="pricing" element={<Pricing />} />
                  
                  {/* RevOS App Protected Routes */}
                  <Route 
                    path="product/revos/*" 
                    element={
                      <ProtectedRoute allowedRoles={[
                        'free_user', 
                        'paid_user', 
                        'super_paid_user',
                        'enterprise_user', 
                        'strategic_partner',
                        'revos_admin', 
                        'super_admin'
                      ]}>
                        <RevOSApp />
                      </ProtectedRoute>
                    } 
                  />

                  {/* Backward-compatibility redirects */}
                  <Route path="solutions" element={<Navigate to="/product/overview/revos" replace />} />
                  <Route path="solutions/revos/*" element={<Navigate to="/product/revos" replace />} />
                  
                  <Route path="post/:slug" element={<PostDetail />} />
                  <Route path="blog/:slug" element={<PostDetail />} />
                  <Route path="blog" element={<Navigate to="/about/founderInsights" replace />} />
                  <Route path="research/:slug" element={<ResearchDetail />} />
                  <Route path="cookie-policy" element={<CookiePolicy />} />
                  <Route path="privacy-policy" element={<PrivacyPolicy />} />
                  <Route path="privacy" element={<Navigate to="/privacy-policy" replace />} />
                  <Route path="terms-of-service" element={<TermsOfService />} />
                  <Route path="terms" element={<Navigate to="/terms-of-service" replace />} />
                  <Route path="refund-policy" element={<RefundPolicy />} />
                  <Route path="refund-cancellation-policy" element={<Navigate to="/refund-policy" replace />} />
                  <Route path="refund" element={<Navigate to="/refund-policy" replace />} />
                  <Route path="ai-disclaimer" element={<AiDisclaimer />} />
                  <Route path="ai-notice" element={<Navigate to="/ai-disclaimer" replace />} />
                  
                  {/* Admin Dashboard Protected Route */}
                  <Route 
                    path="admin" 
                    element={
                      <ProtectedRoute allowedRoles={['revos_admin', 'super_admin']}>
                        <Admin />
                      </ProtectedRoute>
                    } 
                  />
                </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
        </CookieConsentProvider>
        </AuthProvider>
      </ThemeProvider>
    </AppErrorBoundary>
  );
}
