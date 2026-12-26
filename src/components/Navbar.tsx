import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, LogOut, Settings, Shield, Key, Eye, EyeOff, AlertCircle, CheckCircle2, Loader2, ChevronDown } from 'lucide-react';
import { useState, useRef, useEffect, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { ThemeToggle } from './ThemeToggle';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../lib/supabase';
import { getRevOSRoleDisplayLabel } from '../lib/roleLabels';
import { FeatureGate, useFeatureAccess } from '../apps/revos/components/FeatureGate';
import { BackendUserAvatar } from '../apps/revos/components/BackendUserAvatar';

const AboutDropdown = lazy(() => import('./AboutDropdown').then((m) => ({ default: m.AboutDropdown })));
const ProductDropdown = lazy(() => import('./ProductDropdown').then((m) => ({ default: m.ProductDropdown })));
const SolutionsDropdown = lazy(() => import('./SolutionsDropdown').then((m) => ({ default: m.SolutionsDropdown })));
const ResourcesDropdown = lazy(() => import('./ResourcesDropdown').then((m) => ({ default: m.ResourcesDropdown })));

import apprevosLogoDark from '../../my_asset/apprevos_logo_dark.svg';
import apprevosLogoLight from '../../my_asset/apprevos_logo_light.svg';

export function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isAboutDropdownOpen, setIsAboutDropdownOpen] = useState(false);
  const [isProductDropdownOpen, setIsProductDropdownOpen] = useState(false);
  const [isSolutionsDropdownOpen, setIsSolutionsDropdownOpen] = useState(false);
  const [isResourcesDropdownOpen, setIsResourcesDropdownOpen] = useState(false);
  const [loadedDropdowns, setLoadedDropdowns] = useState({
    product: false,
    solutions: false,
    resources: false,
    about: false,
  });

  useEffect(() => {
    setLoadedDropdowns((prev) => {
      if (
        (!isProductDropdownOpen || prev.product) &&
        (!isSolutionsDropdownOpen || prev.solutions) &&
        (!isResourcesDropdownOpen || prev.resources) &&
        (!isAboutDropdownOpen || prev.about)
      ) {
        return prev;
      }
      return {
        product: prev.product || isProductDropdownOpen,
        solutions: prev.solutions || isSolutionsDropdownOpen,
        resources: prev.resources || isResourcesDropdownOpen,
        about: prev.about || isAboutDropdownOpen,
      };
    });
  }, [isProductDropdownOpen, isSolutionsDropdownOpen, isResourcesDropdownOpen, isAboutDropdownOpen]);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const mobileUserMenuRef = useRef<HTMLDivElement>(null);
  const mobileUserButtonRef = useRef<HTMLButtonElement>(null);
  const aboutDropdownContainerRef = useRef<HTMLDivElement>(null);
  const aboutButtonRef = useRef<HTMLButtonElement>(null);
  const productDropdownContainerRef = useRef<HTMLDivElement>(null);
  const productButtonRef = useRef<HTMLButtonElement>(null);
  const solutionsDropdownContainerRef = useRef<HTMLDivElement>(null);
  const solutionsButtonRef = useRef<HTMLButtonElement>(null);
  const resourcesDropdownContainerRef = useRef<HTMLDivElement>(null);
  const resourcesButtonRef = useRef<HTMLButtonElement>(null);
  const { theme } = useTheme();
  const { user, profile } = useAuth();
  const adminPanelAccess = useFeatureAccess('PA-001');
  const consoleAccess = useFeatureAccess('PA-002');
  const showAdminLinks =
    profile?.role === 'super_admin' ||
    profile?.role === 'revos_admin' ||
    adminPanelAccess.isAllowed ||
    consoleAccess.isAllowed;

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const clickedOutsideDesktop = !userMenuRef.current || !userMenuRef.current.contains(event.target as Node);
      const clickedOutsideMobileDropdown = !mobileUserMenuRef.current || !mobileUserMenuRef.current.contains(event.target as Node);
      const clickedOutsideMobileButton = !mobileUserButtonRef.current || !mobileUserButtonRef.current.contains(event.target as Node);
      
      if (clickedOutsideDesktop && clickedOutsideMobileDropdown && clickedOutsideMobileButton) {
        setIsUserMenuOpen(false);
      }

      const clickedOutsideAboutDropdown = !aboutDropdownContainerRef.current || !aboutDropdownContainerRef.current.contains(event.target as Node);
      const clickedOutsideAboutButton = !aboutButtonRef.current || !aboutButtonRef.current.contains(event.target as Node);
      if (clickedOutsideAboutDropdown && clickedOutsideAboutButton) {
        setIsAboutDropdownOpen(false);
      }

      const clickedOutsideProductDropdown = !productDropdownContainerRef.current || !productDropdownContainerRef.current.contains(event.target as Node);
      const clickedOutsideProductButton = !productButtonRef.current || !productButtonRef.current.contains(event.target as Node);
      if (clickedOutsideProductDropdown && clickedOutsideProductButton) {
        setIsProductDropdownOpen(false);
      }

      const clickedOutsideSolutionsDropdown = !solutionsDropdownContainerRef.current || !solutionsDropdownContainerRef.current.contains(event.target as Node);
      const clickedOutsideSolutionsButton = !solutionsButtonRef.current || !solutionsButtonRef.current.contains(event.target as Node);
      if (clickedOutsideSolutionsDropdown && clickedOutsideSolutionsButton) {
        setIsSolutionsDropdownOpen(false);
      }

      const clickedOutsideResourcesDropdown = !resourcesDropdownContainerRef.current || !resourcesDropdownContainerRef.current.contains(event.target as Node);
      const clickedOutsideResourcesButton = !resourcesButtonRef.current || !resourcesButtonRef.current.contains(event.target as Node);
      if (clickedOutsideResourcesDropdown && clickedOutsideResourcesButton) {
        setIsResourcesDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setIsAboutDropdownOpen(false);
    setIsProductDropdownOpen(false);
    setIsSolutionsDropdownOpen(false);
    setIsResourcesDropdownOpen(false);
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn('SignOut API failure, performing offline logout:', err);
    } finally {
      try {
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && (key.startsWith('sb-') || key.includes('supabase.auth.token'))) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach(k => localStorage.removeItem(k));
      } catch (e) {
        console.error('Failed to clear stale storage keys on signout:', e);
      }
      setIsUserMenuOpen(false);
      navigate('/');
    }
  };

  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [changePasswordLoading, setChangePasswordLoading] = useState(false);
  const [changePasswordError, setChangePasswordError] = useState<string | null>(null);
  const [changePasswordSuccess, setChangePasswordSuccess] = useState<string | null>(null);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangePasswordLoading(true);
    setChangePasswordError(null);
    setChangePasswordSuccess(null);

    try {
      if (newPassword.length < 6) {
        throw new Error('New password must be at least 6 characters long.');
      }
      if (newPassword !== confirmPassword) {
        throw new Error('Passwords do not match.');
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) throw updateError;

      setChangePasswordSuccess('Password updated successfully!');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setIsChangePasswordOpen(false);
        setChangePasswordSuccess(null);
      }, 2000);
    } catch (err: any) {
      setChangePasswordError(err.message || 'Failed to update password.');
    } finally {
      setChangePasswordLoading(false);
    }
  };

  const isAboutActive = [
    '/about',
    '/about/aboutRevos',
    '/about/aboutFounder',
    '/about/founderProfile',
    '/about/founderImpact',
    '/about/founderInsights',
    '/about/founderResearch',
    '/about/contact',
    '/founder',
    '/impact',
    '/research',
    '/contact'
  ].some(
    p => location.pathname === p || location.pathname.startsWith(p + '/')
  );
  const isProductActive = location.pathname.startsWith('/product');
  const isSolutionsActive = location.pathname.startsWith('/solutions');
  const isPricingActive = location.pathname === '/pricing' || location.pathname.startsWith('/pricing/');
  const isResourcesActive = [
    '/resources',
    '/resources/insights'
  ].some(
    p => location.pathname === p || location.pathname.startsWith(p + '/')
  );

  const isActive = (path: string) => {
    if (path === '/' && location.pathname !== '/') return false;
    return location.pathname.startsWith(path);
  };

  return (
    <nav className="sticky top-0 z-50 w-full border-b border-border bg-bg-surface/80 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <div className="flex-shrink-0">
            <Link to="/" className="flex items-center gap-2">
              <img 
                src={theme === 'dark' ? apprevosLogoDark : apprevosLogoLight} 
                alt="Apprevos Logo" 
                className="h-6 w-auto transition-opacity duration-300" 
              />
            </Link>
          </div>
          
          <div className="hidden md:flex items-center gap-6 lg:gap-8">
            <div className="flex items-center space-x-6 lg:space-x-8">
              <Link
                to="/"
                className={cn(
                  "text-sm font-medium transition-colors hover:text-accent",
                  isActive('/') ? "text-accent font-semibold" : "text-text-secondary"
                )}
              >
                Home
              </Link>

              {/* PRODUCT DROPDOWN BUTTON */}
              <button
                ref={productButtonRef}
                type="button"
                onClick={() => {
                  setIsProductDropdownOpen(prev => !prev);
                  setIsSolutionsDropdownOpen(false);
                  setIsResourcesDropdownOpen(false);
                  setIsAboutDropdownOpen(false);
                }}
                className={cn(
                  "text-sm font-medium transition-colors hover:text-accent flex items-center gap-1.5 focus:outline-none cursor-pointer",
                  (isProductDropdownOpen || isProductActive) ? "text-accent font-semibold" : "text-text-secondary"
                )}
                aria-expanded={isProductDropdownOpen}
              >
                <span>Product</span>
                <ChevronDown className={cn(
                  "w-3.5 h-3.5 transition-transform duration-200",
                  isProductDropdownOpen ? "rotate-180 text-accent" : "text-text-secondary"
                )} />
              </button>

              {/* SOLUTIONS DROPDOWN BUTTON */}
              <button
                ref={solutionsButtonRef}
                type="button"
                onClick={() => {
                  setIsSolutionsDropdownOpen(prev => !prev);
                  setIsProductDropdownOpen(false);
                  setIsResourcesDropdownOpen(false);
                  setIsAboutDropdownOpen(false);
                }}
                className={cn(
                  "text-sm font-medium transition-colors hover:text-accent flex items-center gap-1.5 focus:outline-none cursor-pointer",
                  (isSolutionsDropdownOpen || isSolutionsActive) ? "text-accent font-semibold" : "text-text-secondary"
                )}
                aria-expanded={isSolutionsDropdownOpen}
              >
                <span>Solutions</span>
                <ChevronDown className={cn(
                  "w-3.5 h-3.5 transition-transform duration-200",
                  isSolutionsDropdownOpen ? "rotate-180 text-accent" : "text-text-secondary"
                )} />
              </button>

              <Link
                to="/pricing"
                className={cn(
                  "text-sm font-medium transition-colors hover:text-accent cursor-pointer",
                  isPricingActive ? "text-accent font-semibold" : "text-text-secondary"
                )}
              >
                Pricing
              </Link>

              {/* RESOURCES DROPDOWN BUTTON */}
              <button
                ref={resourcesButtonRef}
                type="button"
                onClick={() => {
                  setIsResourcesDropdownOpen(prev => !prev);
                  setIsProductDropdownOpen(false);
                  setIsSolutionsDropdownOpen(false);
                  setIsAboutDropdownOpen(false);
                }}
                className={cn(
                  "text-sm font-medium transition-colors hover:text-accent flex items-center gap-1.5 focus:outline-none cursor-pointer",
                  (isResourcesDropdownOpen || isResourcesActive) ? "text-accent font-semibold" : "text-text-secondary"
                )}
                aria-expanded={isResourcesDropdownOpen}
              >
                <span>Resources</span>
                <ChevronDown className={cn(
                  "w-3.5 h-3.5 transition-transform duration-200",
                  isResourcesDropdownOpen ? "rotate-180 text-accent" : "text-text-secondary"
                )} />
              </button>

              {/* ABOUT DROPDOWN BUTTON */}
              <button
                ref={aboutButtonRef}
                type="button"
                onClick={() => {
                  setIsAboutDropdownOpen(prev => !prev);
                  setIsProductDropdownOpen(false);
                  setIsSolutionsDropdownOpen(false);
                  setIsResourcesDropdownOpen(false);
                }}
                className={cn(
                  "text-sm font-medium transition-colors hover:text-accent flex items-center gap-1.5 focus:outline-none cursor-pointer",
                  (isAboutDropdownOpen || isAboutActive) ? "text-accent font-semibold" : "text-text-secondary"
                )}
                aria-expanded={isAboutDropdownOpen}
              >
                <span>About</span>
                <ChevronDown className={cn(
                  "w-3.5 h-3.5 transition-transform duration-200",
                  isAboutDropdownOpen ? "rotate-180 text-accent" : "text-text-secondary"
                )} />
              </button>
            </div>
            
            <div className="flex items-center gap-4">
              <ThemeToggle />
              
              {user ? (
                <div className="relative" ref={userMenuRef}>
                  <button
                    onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                    className="flex items-center gap-2 p-1 rounded-full hover:bg-bg-primary transition-colors border border-transparent hover:border-border"
                  >
                    <BackendUserAvatar
                      userId={user.id}
                      fallbackName={user.user_metadata?.full_name}
                      fallbackEmail={user.email}
                      sizeClass="w-8 h-8"
                      textSizeClass="text-xs"
                    />
                  </button>

                  {isUserMenuOpen && (
                    <div className="absolute right-0 mt-2 w-48 rounded-md bg-bg-surface border border-border shadow-lg py-1 z-50">
                      <div className="px-4 py-2 border-b border-border">
                        <p className="text-xs text-text-secondary truncate">{user.email}</p>
                        <p className="text-xs font-semibold text-accent">{getRevOSRoleDisplayLabel(profile?.role, 'User')}</p>
                      </div>
                      
                      {showAdminLinks && (
                        <>
                          <FeatureGate featureId="PA-001" block>
                            <Link
                              to="/admin"
                              onClick={() => setIsUserMenuOpen(false)}
                              className="flex items-center gap-2 px-4 py-2 text-sm text-text-primary hover:bg-bg-primary transition-colors border-b border-border/50"
                            >
                              <Shield size={16} />
                              Admin Panel
                            </Link>
                          </FeatureGate>
                          <FeatureGate featureId="PA-002" block>
                            <Link
                              to="/product/revos/console"
                              onClick={() => setIsUserMenuOpen(false)}
                              className="flex items-center gap-2 px-4 py-2 text-sm text-accent hover:bg-bg-primary/50 transition-colors font-semibold"
                            >
                              <Settings size={16} className="text-accent" />
                              RevOS Console
                            </Link>
                          </FeatureGate>
                        </>
                      )}

                      {(profile?.role === 'revos_admin' || profile?.role === 'free_user') && (
                        <Link
                          to="/auth"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="flex items-center gap-2 px-4 py-2 text-sm text-text-primary hover:bg-bg-primary transition-colors"
                        >
                          <Settings size={16} />
                          Workplace
                        </Link>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setIsChangePasswordOpen(true);
                          setIsUserMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-4 py-2 text-sm text-text-primary hover:bg-bg-primary transition-colors text-left"
                        id="desktop-change-password-link"
                      >
                        <Key size={16} />
                        Change Password
                      </button>
                      
                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-500 hover:bg-red-500/10 transition-colors"
                      >
                        <LogOut size={16} />
                        Sign Out
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  to="/auth"
                  className="inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-accent hover:bg-accent/90 transition-colors"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>

          <div className="flex md:hidden items-center gap-4">
            <ThemeToggle />
            {user ? (
              <button
                ref={mobileUserButtonRef}
                onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                className="p-1 rounded-full text-text-secondary"
              >
                <BackendUserAvatar
                  userId={user.id}
                  fallbackName={user.user_metadata?.full_name}
                  fallbackEmail={user.email}
                  sizeClass="w-8 h-8"
                  textSizeClass="text-xs"
                />
              </button>
            ) : (
              <Link
                to="/auth"
                className="inline-flex items-center justify-center px-3 py-1.5 border border-border text-xs font-bold rounded-lg text-text-primary hover:bg-bg-primary transition-colors uppercase tracking-wider"
              >
                Sign In
              </Link>
            )}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="text-text-secondary hover:text-accent p-2"
            >
              {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>
      </div>

      {/* PRODUCT DROPDOWN COMPONENT */}
      <div ref={productDropdownContainerRef}>
        {(loadedDropdowns.product || isProductDropdownOpen) && (
          <Suspense fallback={null}>
            <ProductDropdown 
              isOpen={isProductDropdownOpen} 
              onClose={() => setIsProductDropdownOpen(false)} 
            />
          </Suspense>
        )}
      </div>

      {/* SOLUTIONS DROPDOWN COMPONENT */}
      <div ref={solutionsDropdownContainerRef}>
        {(loadedDropdowns.solutions || isSolutionsDropdownOpen) && (
          <Suspense fallback={null}>
            <SolutionsDropdown 
              isOpen={isSolutionsDropdownOpen} 
              onClose={() => setIsSolutionsDropdownOpen(false)} 
            />
          </Suspense>
        )}
      </div>

      {/* RESOURCES DROPDOWN COMPONENT */}
      <div ref={resourcesDropdownContainerRef}>
        {(loadedDropdowns.resources || isResourcesDropdownOpen) && (
          <Suspense fallback={null}>
            <ResourcesDropdown 
              isOpen={isResourcesDropdownOpen} 
              onClose={() => setIsResourcesDropdownOpen(false)} 
            />
          </Suspense>
        )}
      </div>

      {/* ABOUT DROPDOWN COMPONENT */}
      <div ref={aboutDropdownContainerRef}>
        {(loadedDropdowns.about || isAboutDropdownOpen) && (
          <Suspense fallback={null}>
            <AboutDropdown 
              isOpen={isAboutDropdownOpen} 
              onClose={() => setIsAboutDropdownOpen(false)} 
            />
          </Suspense>
        )}
      </div>

      {/* Mobile menu */}
      {isMobileMenuOpen && (
        <div className="md:hidden border-t border-border bg-bg-surface">
          <div className="space-y-1 px-2 pb-3 pt-2 sm:px-3">
            <Link
              to="/"
              onClick={() => setIsMobileMenuOpen(false)}
              className={cn(
                "block rounded-md px-3 py-2 text-base font-medium",
                isActive('/')
                  ? "bg-bg-primary text-accent font-semibold"
                  : "text-text-secondary hover:bg-bg-primary hover:text-accent"
              )}
            >
              Home
            </Link>

            {/* Mobile Product Button */}
            <div className="pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setIsAboutDropdownOpen(false);
                  setIsSolutionsDropdownOpen(false);
                  setIsResourcesDropdownOpen(false);
                  setIsProductDropdownOpen(true);
                }}
                className={cn(
                  "w-full flex items-center justify-between rounded-md px-3 py-2 text-base font-medium transition-colors cursor-pointer",
                  (isProductDropdownOpen || isProductActive)
                    ? "text-accent font-semibold"
                    : "text-text-secondary hover:bg-bg-primary hover:text-accent"
                )}
              >
                <span>Product</span>
                <ChevronDown className={cn("w-4 h-4 transition-transform duration-200", isProductDropdownOpen ? "rotate-180 text-accent" : "")} />
              </button>
            </div>

            {/* Mobile Solutions Button */}
            <div className="pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setIsAboutDropdownOpen(false);
                  setIsProductDropdownOpen(false);
                  setIsResourcesDropdownOpen(false);
                  setIsSolutionsDropdownOpen(true);
                }}
                className={cn(
                  "w-full flex items-center justify-between rounded-md px-3 py-2 text-base font-medium transition-colors cursor-pointer",
                  (isSolutionsDropdownOpen || isSolutionsActive)
                    ? "text-accent font-semibold"
                    : "text-text-secondary hover:bg-bg-primary hover:text-accent"
                )}
              >
                <span>Solutions</span>
                <ChevronDown className={cn("w-4 h-4 transition-transform duration-200", isSolutionsDropdownOpen ? "rotate-180 text-accent" : "")} />
              </button>
            </div>

            <Link
              to="/pricing"
              onClick={() => setIsMobileMenuOpen(false)}
              className={cn(
                "block rounded-md px-3 py-2 text-base font-medium transition-colors cursor-pointer",
                isPricingActive
                  ? "text-accent font-semibold bg-bg-primary/60"
                  : "text-text-secondary hover:bg-bg-primary hover:text-accent"
              )}
            >
              Pricing
            </Link>

            {/* Mobile Resources Button */}
            <div className="pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setIsAboutDropdownOpen(false);
                  setIsProductDropdownOpen(false);
                  setIsSolutionsDropdownOpen(false);
                  setIsResourcesDropdownOpen(true);
                }}
                className={cn(
                  "w-full flex items-center justify-between rounded-md px-3 py-2 text-base font-medium transition-colors cursor-pointer",
                  (isResourcesDropdownOpen || isResourcesActive)
                    ? "text-accent font-semibold"
                    : "text-text-secondary hover:bg-bg-primary hover:text-accent"
                )}
              >
                <span>Resources</span>
                <ChevronDown className={cn("w-4 h-4 transition-transform duration-200", isResourcesDropdownOpen ? "rotate-180 text-accent" : "")} />
              </button>
            </div>

            {/* Mobile About Button */}
            <div className="pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setIsProductDropdownOpen(false);
                  setIsSolutionsDropdownOpen(false);
                  setIsResourcesDropdownOpen(false);
                  setIsAboutDropdownOpen(true);
                }}
                className={cn(
                  "w-full flex items-center justify-between rounded-md px-3 py-2 text-base font-medium transition-colors cursor-pointer",
                  (isAboutDropdownOpen || isAboutActive)
                    ? "text-accent font-semibold"
                    : "text-text-secondary hover:bg-bg-primary hover:text-accent"
                )}
              >
                <span>About</span>
                <ChevronDown className={cn("w-4 h-4 transition-transform duration-200", isAboutDropdownOpen ? "rotate-180 text-accent" : "")} />
              </button>
            </div>
            {user ? (
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-3 py-2 text-base font-medium text-red-500 hover:bg-red-500/10 rounded-md"
              >
                <LogOut size={18} />
                Sign Out
              </button>
            ) : (
              <div className="px-3 pt-2">
                <Link
                  to="/auth"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="w-full flex items-center justify-center px-4 py-2.5 border border-transparent text-sm font-bold rounded-xl text-black bg-accent hover:bg-accent/90 transition-all text-center uppercase tracking-wider shadow-md shadow-accent/10"
                >
                  Sign In
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
      
      {/* Mobile User Dropdown Overlay */}
      {isMobileMenuOpen === false && isUserMenuOpen && (
        <div 
          ref={mobileUserMenuRef}
          className="md:hidden border-t border-border bg-bg-surface px-4 py-4 space-y-4"
        >
           <div className="flex items-center gap-3 pb-4 border-b border-border">
              <BackendUserAvatar
                userId={user?.id}
                fallbackName={user?.user_metadata?.full_name}
                fallbackEmail={user?.email}
                sizeClass="w-10 h-10"
                textSizeClass="text-sm"
              />
              <div>
                <p className="text-sm font-medium text-text-primary truncate">{user?.email}</p>
                <p className="text-xs text-accent font-semibold">{getRevOSRoleDisplayLabel(profile?.role, 'User')}</p>
              </div>
           </div>
           <div className="space-y-2">
              {showAdminLinks && (
                <>
                  <FeatureGate featureId="PA-001" block>
                    <Link
                      to="/admin"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="flex items-center gap-3 p-2 rounded-md hover:bg-bg-primary"
                    >
                      <Shield size={20} className="text-text-secondary" />
                      <span className="text-sm font-medium">Admin Panel</span>
                    </Link>
                  </FeatureGate>
                  <FeatureGate featureId="PA-002" block>
                    <Link
                      to="/product/revos/console"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="flex items-center gap-3 p-2 rounded-md text-accent hover:bg-bg-primary font-semibold"
                    >
                      <Settings size={20} className="text-accent" />
                      <span className="text-sm font-medium">RevOS Console</span>
                    </Link>
                  </FeatureGate>
                </>
              )}
              <Link
                to="/auth"
                onClick={() => setIsUserMenuOpen(false)}
                className="flex items-center gap-3 p-2 rounded-md hover:bg-bg-primary"
              >
                <Settings size={20} className="text-text-secondary" />
                <span className="text-sm font-medium">Workplace</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setIsChangePasswordOpen(true);
                  setIsUserMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 p-2 rounded-md hover:bg-bg-primary text-text-primary text-left"
                id="mobile-change-password-link"
              >
                <Key size={20} className="text-text-secondary" />
                <span className="text-sm font-medium">Change Password</span>
              </button>
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-3 p-2 rounded-md hover:bg-red-500/10 text-red-500"
              >
                <LogOut size={20} />
                <span className="text-sm font-medium">Sign Out</span>
              </button>
           </div>
        </div>
      )}

      {/* Change Password Modal */}
      <AnimatePresence>
        {isChangePasswordOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 overflow-y-auto w-screen h-screen">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!changePasswordLoading) {
                  setIsChangePasswordOpen(false);
                  setNewPassword('');
                  setConfirmPassword('');
                  setChangePasswordError(null);
                  setChangePasswordSuccess(null);
                }
              }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-0"
              id="change-password-backdrop"
            />

            {/* Modal Body */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: 'spring', duration: 0.3 }}
              className="relative w-full max-w-md bg-bg-surface border border-border rounded-2xl shadow-2xl p-6 my-auto max-h-[calc(100vh-2rem)] overflow-y-auto z-10"
              id="change-password-modal"
            >
              <button
                type="button"
                onClick={() => {
                  setIsChangePasswordOpen(false);
                  setNewPassword('');
                  setConfirmPassword('');
                  setChangePasswordError(null);
                  setChangePasswordSuccess(null);
                }}
                disabled={changePasswordLoading}
                className="absolute top-4 right-4 p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary transition-colors disabled:opacity-50"
                id="close-change-password-btn"
              >
                <X size={18} />
              </button>

              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center text-accent">
                  <Key size={20} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-text-primary">Change Password</h3>
                  <p className="text-xs text-text-secondary">Update your access credentials securely</p>
                </div>
              </div>

              <form onSubmit={handleUpdatePassword} className="space-y-4">
                {/* New Password */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-text-secondary uppercase tracking-wider block" htmlFor="new-password-input">
                    New Password
                  </label>
                  <div className="relative group">
                    <input
                      id="new-password-input"
                      type={showNewPassword ? "text" : "password"}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="block w-full px-4 pr-11 py-3 bg-bg-primary/50 border border-border rounded-xl text-text-primary placeholder-text-secondary/50 focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all font-medium text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute inset-y-0 right-0 pr-4 flex items-center text-text-secondary hover:text-text-primary focus:outline-none transition-colors"
                      aria-label={showNewPassword ? "Hide password" : "Show password"}
                    >
                      {showNewPassword ? (
                        <EyeOff size={16} />
                      ) : (
                        <Eye size={16} />
                      )}
                    </button>
                  </div>
                </div>

                {/* Confirm Password */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-text-secondary uppercase tracking-wider block" htmlFor="confirm-password-input">
                    Confirm New Password
                  </label>
                  <div className="relative group">
                    <input
                      id="confirm-password-input"
                      type={showConfirmPassword ? "text" : "password"}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat new password"
                      className="block w-full px-4 pr-11 py-3 bg-bg-primary/50 border border-border rounded-xl text-text-primary placeholder-text-secondary/50 focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all font-medium text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute inset-y-0 right-0 pr-4 flex items-center text-text-secondary hover:text-text-primary focus:outline-none transition-colors"
                      aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                    >
                      {showConfirmPassword ? (
                        <EyeOff size={16} />
                      ) : (
                        <Eye size={16} />
                      )}
                    </button>
                  </div>
                </div>

                {/* Messages / Alerts */}
                {changePasswordError && (
                  <div 
                    className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 flex items-start gap-2.5 animate-fadeIn"
                    id="change-password-error-alert"
                  >
                    <AlertCircle className="h-4.5 w-4.5 text-red-500 shrink-0" />
                    <span className="text-xs text-red-200 font-medium">{changePasswordError}</span>
                  </div>
                )}
                {changePasswordSuccess && (
                  <div 
                    className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-2.5 animate-fadeIn"
                    id="change-password-success-alert"
                  >
                    <CheckCircle2 className="h-4.5 w-4.5 text-emerald-500 shrink-0" />
                    <span className="text-xs text-emerald-200 font-medium">{changePasswordSuccess}</span>
                  </div>
                )}

                {/* Actions */}
                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsChangePasswordOpen(false);
                      setNewPassword('');
                      setConfirmPassword('');
                      setChangePasswordError(null);
                      setChangePasswordSuccess(null);
                    }}
                    disabled={changePasswordLoading}
                    className="flex-1 py-3 border border-border rounded-xl text-text-primary font-bold text-xs uppercase tracking-widest hover:bg-bg-primary/50 transition-all disabled:opacity-50"
                    id="cancel-change-password-btn"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={changePasswordLoading}
                    className="flex-1 py-3 bg-accent hover:bg-accent/90 disabled:bg-accent/50 text-white rounded-xl font-bold text-xs uppercase tracking-widest transition-all flex items-center justify-center gap-2"
                    id="submit-change-password-btn"
                  >
                    {changePasswordLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      'Change Password'
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </nav>
  );
}
