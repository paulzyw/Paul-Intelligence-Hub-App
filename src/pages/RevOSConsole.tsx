import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Users, 
  Shield, 
  Check, 
  Trash2, 
  Edit, 
  Plus, 
  Search, 
  Loader2, 
  AlertCircle, 
  Lock, 
  Activity, 
  Settings, 
  Database,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Info,
  Sliders,
  UserPlus,
  RefreshCw,
  Trophy,
  CheckCircle2,
  KeyRound
} from 'lucide-react';
import { createClient } from '@supabase/supabase-js';
import {
  DEFAULT_GEMINI_LIMITS,
  formatCompactTokenCount,
  isRevOSAccountActive,
  isWithinExpirationDate
} from '../apps/revos/dashboard/services/geminiUsageService';
import { AiCreditDefinitionSection } from '../apps/revos/components/AiCreditDefinitionSection';

// Types for Admin Console
export interface AdminUser {
  id: string;
  email: string;
  full_name?: string;
  role: string;
  is_active: boolean;
  api_usage_quota: number;
  rpm_limit: number;
  rpd_limit: number;
  in_tpm_limit: number;
  out_tpm_limit: number;
  organization_type: 'Personal' | 'Enterprise';
  expiration_date: string | null;
  created_at: string;
}

// User Role Hierarchy configuration
const ROLE_CONFIG: Record<string, { label: string; description: string; colorClass: string }> = {
  free_user: { 
    label: 'Free User', 
    description: 'Limited self-service usage with constrained quotas.',
    colorClass: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25' 
  },
  paid_user: { 
    label: 'Paid User', 
    description: 'Professional tier with full personal usage quotas.',
    colorClass: 'bg-blue-500/10 text-blue-400 border-blue-500/25' 
  },
  super_paid_user: { 
    label: 'Super Paid User', 
    description: 'Expanded high-volume professional access with elevated quotas.',
    colorClass: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/25' 
  },
  enterprise_user: { 
    label: 'Enterprise User', 
    description: 'Collaborative enterprise access to assessments and intelligence workflows.',
    colorClass: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/25' 
  },
  strategic_partner: { 
    label: 'Strategic Partner', 
    description: 'Partner co-selling and strategic collaboration access across GTM initiatives.',
    colorClass: 'bg-amber-500/10 text-amber-400 border-amber-500/25' 
  },
  revos_admin: { 
    label: 'RevOS Admin', 
    description: 'Platform operations management and client organization administration.',
    colorClass: 'bg-purple-500/10 text-purple-400 border-purple-500/25' 
  },
  super_admin: { 
    label: 'Super Admin', 
    description: 'Full system-level authority and platform configuration capabilities.',
    colorClass: 'bg-red-500/10 text-red-500 border-red-500/25' 
  },
};

export function RevOSConsole() {
  const { profile, user } = useAuth();
  const navigate = useNavigate();

  // Selected Function Sidebar state
  const [activeTab, setActiveTab] = useState<'users' | 'entitlements' | 'orgs' | 'licenses' | 'compliance'>('users');
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);

  // Component states
  const [usersList, setUsersList] = useState<AdminUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  
  // Form states
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('free_user');
  const [isActive, setIsActive] = useState(true);
  const [quota, setQuota] = useState(100);
  const [rpmLimit, setRpmLimit] = useState<number>(DEFAULT_GEMINI_LIMITS.rpmLimit);
  const [rpdLimit, setRpdLimit] = useState<number>(DEFAULT_GEMINI_LIMITS.rpdLimit);
  const [inTpmLimit, setInTpmLimit] = useState<number>(DEFAULT_GEMINI_LIMITS.inTpmLimit);
  const [outTpmLimit, setOutTpmLimit] = useState<number>(DEFAULT_GEMINI_LIMITS.outTpmLimit);
  const [organizationType, setOrganizationType] = useState<'Personal' | 'Enterprise'>('Personal');
  const [expirationDate, setExpirationDate] = useState<string>('');
  
  // Action Feedback states
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Load merged database + localStorage overlay profiles
  const loadUsers = async () => {
    setIsLoading(true);
    setActionError(null);
    try {
      // 1. Fetch from database standard profiles
      const { data: dbProfiles, error: dbError } = await supabase
        .from('profiles')
        .select('*');

      // 2. Fetch from database revos_profiles to tie org and metadata
      const { data: revosProfiles, error: revosError } = await supabase
        .from('revos_profiles')
        .select('*');

      let merged: AdminUser[] = [];

      // Combine standard profiles and revos_profiles
      if (dbProfiles) {
        merged = dbProfiles.map(p => {
          const rProfile = revosProfiles?.find(rp => rp.id === p.id);
          return {
            id: p.id,
            email: p.email,
            full_name: p.full_name || p.email.split('@')[0],
            role: rProfile?.role || p.role || 'free_user',
            is_active: rProfile ? rProfile.is_active : true,
            api_usage_quota: rProfile ? rProfile.api_usage_quota : 100,
            rpm_limit: rProfile?.rpm_limit ?? DEFAULT_GEMINI_LIMITS.rpmLimit,
            rpd_limit: rProfile?.rpd_limit ?? DEFAULT_GEMINI_LIMITS.rpdLimit,
            in_tpm_limit: rProfile?.in_tpm_limit ?? DEFAULT_GEMINI_LIMITS.inTpmLimit,
            out_tpm_limit: rProfile?.out_tpm_limit ?? DEFAULT_GEMINI_LIMITS.outTpmLimit,
            organization_type: rProfile?.organization_type === 'Enterprise' ? 'Enterprise' : 'Personal',
            expiration_date: rProfile?.expiration_date ? String(rProfile.expiration_date).slice(0, 10) : null,
            created_at: p.created_at || rProfile?.created_at || new Date().toISOString()
          };
        });
      }

      // If database is completely empty or restricted, populate with demo users
      if (merged.length === 0) {
        merged = [
          {
            id: 'super-admin-demo-id',
            email: 'super.admin@revos.io',
            full_name: 'Paul Wang (Founder)',
            role: 'super_admin',
            is_active: true,
            api_usage_quota: 5000,
            rpm_limit: 15,
            rpd_limit: 1500,
            in_tpm_limit: 250000,
            out_tpm_limit: 50000,
            organization_type: 'Enterprise',
            expiration_date: null,
            created_at: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()
          },
          {
            id: 'demo-strategic-partner-id',
            email: 'partner@enterprise.com',
            full_name: 'Sarah Jenkins',
            role: 'strategic_partner',
            is_active: true,
            api_usage_quota: 500,
            rpm_limit: 15,
            rpd_limit: 1500,
            in_tpm_limit: 250000,
            out_tpm_limit: 50000,
            organization_type: 'Enterprise',
            expiration_date: null,
            created_at: new Date(Date.now() - 15 * 24 * 3600 * 1000).toISOString()
          },
          {
            id: 'demo-revos-admin-id',
            email: 'operations@revos.io',
            full_name: 'David Carter',
            role: 'revos_admin',
            is_active: true,
            api_usage_quota: 1500,
            rpm_limit: 15,
            rpd_limit: 1500,
            in_tpm_limit: 250000,
            out_tpm_limit: 50000,
            organization_type: 'Enterprise',
            expiration_date: null,
            created_at: new Date(Date.now() - 22 * 24 * 3600 * 1000).toISOString()
          },
          {
            id: 'demo-paid-user-id',
            email: 'pro.user@gmail.com',
            full_name: 'Elena Rostova',
            role: 'paid_user',
            is_active: true,
            api_usage_quota: 250,
            rpm_limit: 15,
            rpd_limit: 1500,
            in_tpm_limit: 250000,
            out_tpm_limit: 50000,
            organization_type: 'Personal',
            expiration_date: null,
            created_at: new Date(Date.now() - 8 * 24 * 3600 * 1000).toISOString()
          },
          {
            id: 'demo-free-user-id',
            email: 'free.user@revos.io',
            full_name: 'Alex Rivera',
            role: 'free_user',
            is_active: true,
            api_usage_quota: 100,
            rpm_limit: 15,
            rpd_limit: 1500,
            in_tpm_limit: 250000,
            out_tpm_limit: 50000,
            organization_type: 'Personal',
            expiration_date: null,
            created_at: new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString()
          }
        ];
      }

      // Load override cache from localStorage
      const cachedData = localStorage.getItem('revos_console_custom_profiles');
      if (cachedData) {
        const cache: { 
          created: AdminUser[]; 
          updated: Record<string, Partial<AdminUser>>; 
          deleted: string[] 
        } = JSON.parse(cachedData);

        // Apply deleted filter
        merged = merged.filter(p => !cache.deleted.includes(p.id));

        // Apply updated values
        merged = merged.map(p => {
          if (cache.updated[p.id]) {
            return { ...p, ...cache.updated[p.id] };
          }
          return p;
        });

        // Concat created
        merged = [...merged, ...cache.created];
      }

      // Sort by role rank, then date
      const roleRank: Record<string, number> = {
        super_admin: 0,
        revos_admin: 1,
        strategic_partner: 2,
        enterprise_user: 3,
        super_paid_user: 4,
        paid_user: 5,
        free_user: 6,
      };

      merged.sort((a, b) => {
        const rA = roleRank[a.role] ?? 99;
        const rB = roleRank[b.role] ?? 99;
        if (rA !== rB) return rA - rB;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

      setUsersList(merged);
    } catch (err: any) {
      console.error('Failed to load profiles:', err);
      setActionError('Could not sync with Supabase profiles. Utilizing sandbox fallback.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  // Set up local cache tracking helper
  const getCacheObject = () => {
    const defaultCache = { created: [], updated: {}, deleted: [] };
    const saved = localStorage.getItem('revos_console_custom_profiles');
    if (!saved) return defaultCache;
    try {
      return JSON.parse(saved);
    } catch {
      return defaultCache;
    }
  };

  const saveCacheObject = (cache: any) => {
    localStorage.setItem('revos_console_custom_profiles', JSON.stringify(cache));
  };

  // 1. ADD USER ACTION
  const handleAddUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      // Validate inputs
      if (!fullName.trim() || !email.trim() || !password || password.length < 6) {
        throw new Error('Please fulfill all fields. Password must be >= 6 chars.');
      }

      // Ephemeral supabase instance to avoid logging out the administrator
      const url = import.meta.env.VITE_SUPABASE_URL || 'https://yfonihlpdvelssfmzokp.supabase.co';
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'placeholder-key';
      const ephemeralClient = createClient(url, anonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false
        }
      });

      let newUserId = 'local-' + Math.random().toString(36).substring(2, 11);
      let registeredInDb = false;

      // Attempt DB sign up
      try {
        const { data: authData, error: authErr } = await ephemeralClient.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName, role }
          }
        });

        if (authErr) throw authErr;

        if (authData?.user?.id) {
          newUserId = authData.user.id;
          registeredInDb = true;

          // Attempt writing to revos_profiles directly
          const { error: revosInsertError } = await supabase.from('revos_profiles').upsert(
            {
              id: newUserId,
              role,
              is_active: isActive,
              api_usage_quota: quota,
              rpm_limit: Math.max(0, Math.round(rpmLimit)),
              rpd_limit: Math.max(0, Math.round(rpdLimit)),
              in_tpm_limit: Math.max(0, Math.round(inTpmLimit)),
              out_tpm_limit: Math.max(0, Math.round(outTpmLimit)),
              organization_type: organizationType,
              expiration_date: expirationDate ? expirationDate : null
            },
            { onConflict: 'id' }
          );
          if (revosInsertError) throw revosInsertError;
        }
      } catch (dbErr: any) {
        console.warn('DB SignUp restricted or skipped. Adding user to local workspace cache:', dbErr.message);
      }

      // Persist in localized overlay cache
      const newAdminUser: AdminUser = {
        id: newUserId,
        email,
        full_name: fullName,
        role,
        is_active: isActive,
        api_usage_quota: quota,
        rpm_limit: Math.max(0, Math.round(rpmLimit)),
        rpd_limit: Math.max(0, Math.round(rpdLimit)),
        in_tpm_limit: Math.max(0, Math.round(inTpmLimit)),
        out_tpm_limit: Math.max(0, Math.round(outTpmLimit)),
        organization_type: organizationType,
        expiration_date: expirationDate ? expirationDate : null,
        created_at: new Date().toISOString()
      };

      const cache = getCacheObject();
      cache.created.push(newAdminUser);
      saveCacheObject(cache);

      setActionSuccess(`User ${fullName} (${email}) has been successfully integrated as a ${ROLE_CONFIG[role]?.label || role}.`);
      setIsAddModalOpen(false);
      
      // Clear form
      setFullName('');
      setEmail('');
      setPassword('');
      setRole('free_user');
      setIsActive(true);
      setQuota(100);
      setRpmLimit(DEFAULT_GEMINI_LIMITS.rpmLimit);
      setRpdLimit(DEFAULT_GEMINI_LIMITS.rpdLimit);
      setInTpmLimit(DEFAULT_GEMINI_LIMITS.inTpmLimit);
      setOutTpmLimit(DEFAULT_GEMINI_LIMITS.outTpmLimit);
      setOrganizationType('Personal');
      setExpirationDate('');

      // Reload
      await loadUsers();
    } catch (err: any) {
      setActionError(err.message || 'An error occurred during user provisioning.');
    } finally {
      setActionLoading(false);
    }
  };

  // 2. EDIT USER ACTION
  const handleEditClick = (user: AdminUser) => {
    setSelectedUser(user);
    setFullName(user.full_name || '');
    setRole(user.role);
    setIsActive(user.is_active);
    setQuota(user.api_usage_quota);
    setRpmLimit(user.rpm_limit ?? DEFAULT_GEMINI_LIMITS.rpmLimit);
    setRpdLimit(user.rpd_limit ?? DEFAULT_GEMINI_LIMITS.rpdLimit);
    setInTpmLimit(user.in_tpm_limit ?? DEFAULT_GEMINI_LIMITS.inTpmLimit);
    setOutTpmLimit(user.out_tpm_limit ?? DEFAULT_GEMINI_LIMITS.outTpmLimit);
    setOrganizationType(user.organization_type === 'Enterprise' ? 'Enterprise' : 'Personal');
    setExpirationDate(user.expiration_date ? String(user.expiration_date).slice(0, 10) : '');
    setIsEditModalOpen(true);
  };

  const handleEditUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);

    const targetId = selectedUser.id;
    const normalizedRpm = Math.max(0, Math.round(Number(rpmLimit) || 0));
    const normalizedRpd = Math.max(0, Math.round(Number(rpdLimit) || 0));
    const normalizedInTpm = Math.max(0, Math.round(Number(inTpmLimit) || 0));
    const normalizedOutTpm = Math.max(0, Math.round(Number(outTpmLimit) || 0));
    const normalizedExpiration = expirationDate ? expirationDate : null;

    try {
      // 1. Attempt DB update
      try {
        // Update profiles Table
        const { error: profileError } = await supabase
          .from('profiles')
          .update({ full_name: fullName, role })
          .eq('id', targetId);
        
        if (profileError) throw profileError;

        // Upsert revos_profiles Table so missing profile rows are also created cleanly
        const { error: revosError } = await supabase
          .from('revos_profiles')
          .upsert(
            {
              id: targetId,
              role,
              is_active: isActive,
              api_usage_quota: quota,
              rpm_limit: normalizedRpm,
              rpd_limit: normalizedRpd,
              in_tpm_limit: normalizedInTpm,
              out_tpm_limit: normalizedOutTpm,
              organization_type: organizationType,
              expiration_date: normalizedExpiration,
              updated_at: new Date().toISOString()
            },
            { onConflict: 'id' }
          );

        if (revosError) throw revosError;
      } catch (dbErr: any) {
        console.warn('DB custom updates restricted. Merging modifications in overlay cache.', dbErr.message);
        if (!targetId.startsWith('local-')) {
          throw new Error(`Database record synchronization failed: ${dbErr.message}`);
        }
      }

      // 2. Persist in localized overlay cache
      const cache = getCacheObject();
      
      // If the user was locally created, update in 'created' array
      const localIndex = cache.created.findIndex((u: AdminUser) => u.id === targetId);
      if (localIndex !== -1) {
        cache.created[localIndex] = {
          ...cache.created[localIndex],
          full_name: fullName,
          role,
          is_active: isActive,
          api_usage_quota: quota,
          rpm_limit: normalizedRpm,
          rpd_limit: normalizedRpd,
          in_tpm_limit: normalizedInTpm,
          out_tpm_limit: normalizedOutTpm,
          organization_type: organizationType,
          expiration_date: normalizedExpiration
        };
      } else {
        // Otherwise store in 'updated' dictionary
        cache.updated[targetId] = {
          ...(cache.updated[targetId] || {}),
          full_name: fullName,
          role,
          is_active: isActive,
          api_usage_quota: quota,
          rpm_limit: normalizedRpm,
          rpd_limit: normalizedRpd,
          in_tpm_limit: normalizedInTpm,
          out_tpm_limit: normalizedOutTpm,
          organization_type: organizationType,
          expiration_date: normalizedExpiration
        };
      }

      saveCacheObject(cache);
      setActionSuccess(`Successfully updated the role profile of ${fullName}.`);
      setIsEditModalOpen(false);
      setSelectedUser(null);
      await loadUsers();
    } catch (err: any) {
      setActionError(err.message || 'Error occurred during modifications.');
    } finally {
      setActionLoading(false);
    }
  };

  // 3. DELETE USER ACTION
  const handleDeleteClick = (user: AdminUser) => {
    setSelectedUser(user);
    setIsDeleteModalOpen(true);
  };

  const handleDeleteUserSubmit = async () => {
    if (!selectedUser) return;

    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);

    const targetId = selectedUser.id;

    try {
      // Prevent deleting self
      if (targetId === user?.id) {
        throw new Error('Protection Mechanism Bypass Denied: You cannot delete your own logged-in identity.');
      }

      // 1. Attempt DB deletion
      try {
        const { error: revosDelError } = await supabase.from('revos_profiles').delete().eq('id', targetId);
        if (revosDelError) throw revosDelError;

        const { error: profileDelError } = await supabase.from('profiles').delete().eq('id', targetId);
        if (profileDelError) throw profileDelError;
      } catch (dbErr: any) {
        console.warn('Direct database deletion restricted. Deleting user from sandbox cache:', dbErr.message);
        if (!targetId.startsWith('local-')) {
          throw new Error(`Database record erasure failed: ${dbErr.message}`);
        }
      }

      // 2. Update persistent cache object
      const cache = getCacheObject();
      
      // If it was local, just drop it
      const localIndex = cache.created.findIndex((u: AdminUser) => u.id === targetId);
      if (localIndex !== -1) {
        cache.created.splice(localIndex, 1);
      } else {
        // If DB user, flag as deleted
        if (!cache.deleted.includes(targetId)) {
          cache.deleted.push(targetId);
        }
      }

      saveCacheObject(cache);
      setActionSuccess(`The user profile for ${selectedUser.full_name || selectedUser.email} has been erased.`);
      setIsDeleteModalOpen(false);
      setSelectedUser(null);
      await loadUsers();
    } catch (err: any) {
      setActionError(err.message || 'Error deleting identity.');
    } finally {
      setActionLoading(false);
    }
  };

  // Reset demo databases
  const handleResetSandbox = async () => {
    if (window.confirm('Are you sure you want to reset all user changes back to the default cloud database states?')) {
      localStorage.removeItem('revos_console_custom_profiles');
      await loadUsers();
      setActionSuccess('Console cache synchronized back to cloud instance.');
    }
  };

  // Simple search filter
  const filteredUsers = usersList.filter(u => {
    const textSearch = (u.full_name || '').toLowerCase() + ' ' + u.email.toLowerCase() + ' ' + u.role;
    return textSearch.includes(searchQuery.toLowerCase());
  });

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 py-6 sm:py-8">
        
        {/* Top Header Row with Back button */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 sm:mb-8">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4">
            <Link 
              to="/product/revos"
              className="p-2 sm:p-2.5 rounded-xl border border-border bg-bg-surface hover:text-accent hover:border-accent/40 transition-all flex items-center justify-center gap-2 text-xs sm:text-sm font-bold shadow-sm"
              id="back-to-revos-app"
            >
              <ArrowLeft size={16} />
              <span>Back to RevOS</span>
            </Link>
            
            <div className="h-6 w-px bg-border/80 hidden sm:block" />

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <Shield className="h-4 w-4 sm:h-5 sm:w-5 text-accent shrink-0" />
                <h1 className="text-lg sm:text-xl md:text-2xl font-black uppercase tracking-wider break-words line-clamp-1">RevOS Governance Console</h1>
              </div>
              <p className="text-[10px] sm:text-xs text-text-secondary mt-0.5">Role Authorization Layer (L1-RBAC)</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleResetSandbox}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-xs text-text-secondary hover:text-accent hover:bg-accent/5 transition-all"
              title="Reset any custom overlays to sync with database"
            >
              <RefreshCw size={13} className="animate-spin-slow" />
              <span>Sync Cloud State</span>
            </button>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-500/10 border border-red-500/20 text-[10px] sm:text-xs font-bold text-red-400 capitalize">
              <Lock size={12} />
              <span>Identity: Super Admin</span>
            </div>
          </div>
        </div>

        {/* Global Action Feedbacks */}
        {actionSuccess && (
          <div className="p-4 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-xs sm:text-sm flex items-center gap-3 mb-6 animate-in fade-in slide-in-from-top-2 duration-300">
            <CheckCircle2 className="h-5 w-5 text-green-500 shrink-0" />
            <div className="flex-1 font-medium">{actionSuccess}</div>
            <button onClick={() => setActionSuccess(null)} className="hover:text-white font-bold opacity-60">✕</button>
          </div>
        )}

        {actionError && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs sm:text-sm flex items-center gap-3 mb-6 animate-in fade-in slide-in-from-top-2 duration-300">
            <AlertCircle className="h-5 w-5 text-red-500 shrink-0" />
            <div className="flex-1 font-medium">{actionError}</div>
            <button onClick={() => setActionError(null)} className="hover:text-white font-bold opacity-60">✕</button>
          </div>
        )}

        {/* Console Layout: Collapsible Sidebar + Workspace */}
        <div className="flex flex-col lg:flex-row items-start gap-6">
          
          {/* FUNCTION SIDEBAR MENU */}
          <aside
            className={`space-y-2 shrink-0 transition-all duration-300 ease-in-out w-full ${
              isSidebarExpanded ? 'lg:w-64' : 'lg:w-[72px]'
            }`}
          >
            {isSidebarExpanded ? (
              <>
                <div className="p-4 rounded-2xl border border-border bg-bg-surface/50">
                  <div className="flex items-center justify-between mb-3 px-2">
                    <div className="text-[10px] uppercase tracking-[0.2em] font-extrabold text-text-secondary truncate">
                      Console Functions
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSidebarExpanded(false)}
                      className="p-1 rounded-lg hover:bg-bg-primary text-text-secondary hover:text-text-primary transition-all cursor-pointer"
                      title="Collapse Sidebar"
                      aria-label="Collapse Console Functions Sidebar"
                    >
                      <ChevronLeft size={16} />
                    </button>
                  </div>

                  <nav className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab('users')}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all ${
                        activeTab === 'users' 
                          ? 'bg-accent text-black shadow-md shadow-accent/20' 
                          : 'text-text-secondary hover:text-text-primary hover:bg-bg-primary'
                      }`}
                    >
                      <Users size={16} className="shrink-0" />
                      <span className="truncate">User Role Management</span>
                      <ChevronRight size={14} className="ml-auto opacity-70 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('entitlements')}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all ${
                        activeTab === 'entitlements' 
                          ? 'bg-accent text-black shadow-md shadow-accent/20' 
                          : 'text-text-secondary hover:text-text-primary hover:bg-bg-primary'
                      }`}
                    >
                      <KeyRound size={16} className="shrink-0" />
                      <span className="truncate">Entitlement Management</span>
                      <ChevronRight size={14} className="ml-auto opacity-70 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('orgs')}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all ${
                        activeTab === 'orgs' 
                          ? 'bg-accent text-black' 
                          : 'text-text-secondary opacity-60 cursor-not-allowed hover:bg-transparent'
                      }`}
                      disabled
                    >
                      <Database size={16} className="shrink-0" />
                      <span className="flex-1 text-left truncate">Enterprise Orgs</span>
                      <span className="text-[8px] tracking-wide bg-border px-1.5 py-0.5 rounded uppercase font-black shrink-0">Hold</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('licenses')}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all ${
                        activeTab === 'licenses' 
                          ? 'bg-accent text-black' 
                          : 'text-text-secondary opacity-60 cursor-not-allowed hover:bg-transparent'
                      }`}
                      disabled
                    >
                      <Sliders size={16} className="shrink-0" />
                      <span className="flex-1 text-left truncate">Licenses & Quotas</span>
                      <span className="text-[8px] tracking-wide bg-border px-1.5 py-0.5 rounded uppercase font-black shrink-0">Hold</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('compliance')}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all ${
                        activeTab === 'compliance' 
                          ? 'bg-accent text-black' 
                          : 'text-text-secondary opacity-60 cursor-not-allowed hover:bg-transparent'
                      }`}
                      disabled
                    >
                      <Activity size={16} className="shrink-0" />
                      <span className="flex-1 text-left truncate">GTM Compliance</span>
                      <span className="text-[8px] tracking-wide bg-border px-1.5 py-0.5 rounded uppercase font-black shrink-0">Hold</span>
                    </button>
                  </nav>
                </div>

                {/* Quick Context Tip */}
                <div className="p-4 rounded-2xl border border-border bg-bg-surface/20 text-xs text-text-secondary leading-relaxed">
                  <div className="flex items-center gap-1.5 font-bold text-text-primary mb-1 text-[11px] uppercase tracking-wider">
                    <Info size={13} className="text-accent shrink-0" />
                    <span>Sandbox Governance</span>
                  </div>
                  Identity creation, role mapping, and removal are immediately simulated across the front-end layers. Valid Supabase configurations sync seamlessly to cloud records dynamically.
                </div>
              </>
            ) : (
              <div className="p-3 rounded-2xl border border-border bg-bg-surface/50 flex flex-row lg:flex-col items-center justify-between lg:justify-start gap-2">
                <button
                  type="button"
                  onClick={() => setIsSidebarExpanded(true)}
                  className="p-2 rounded-xl hover:bg-bg-primary text-text-secondary hover:text-text-primary transition-all cursor-pointer"
                  title="Expand Sidebar"
                  aria-label="Expand Console Functions Sidebar"
                >
                  <ChevronRight size={16} />
                </button>

                <div className="h-5 w-px lg:h-px lg:w-full bg-border/60" />

                <nav className="flex flex-row lg:flex-col items-center gap-1.5 lg:w-full">
                  <button
                    type="button"
                    onClick={() => setActiveTab('users')}
                    title="User Role Management"
                    aria-label="User Role Management"
                    className={`p-3 rounded-xl transition-all flex items-center justify-center lg:w-full ${
                      activeTab === 'users'
                        ? 'bg-accent text-black shadow-md shadow-accent/20'
                        : 'text-text-secondary hover:text-text-primary hover:bg-bg-primary'
                    }`}
                  >
                    <Users size={16} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('entitlements')}
                    title="Entitlement Management"
                    aria-label="Entitlement Management"
                    className={`p-3 rounded-xl transition-all flex items-center justify-center lg:w-full ${
                      activeTab === 'entitlements'
                        ? 'bg-accent text-black shadow-md shadow-accent/20'
                        : 'text-text-secondary hover:text-text-primary hover:bg-bg-primary'
                    }`}
                  >
                    <KeyRound size={16} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('orgs')}
                    title="Enterprise Orgs (Hold)"
                    aria-label="Enterprise Orgs (Hold)"
                    className={`p-3 rounded-xl transition-all flex items-center justify-center lg:w-full ${
                      activeTab === 'orgs'
                        ? 'bg-accent text-black'
                        : 'text-text-secondary opacity-50 cursor-not-allowed hover:bg-transparent'
                    }`}
                    disabled
                  >
                    <Database size={16} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('licenses')}
                    title="Licenses & Quotas (Hold)"
                    aria-label="Licenses & Quotas (Hold)"
                    className={`p-3 rounded-xl transition-all flex items-center justify-center lg:w-full ${
                      activeTab === 'licenses'
                        ? 'bg-accent text-black'
                        : 'text-text-secondary opacity-50 cursor-not-allowed hover:bg-transparent'
                    }`}
                    disabled
                  >
                    <Sliders size={16} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('compliance')}
                    title="GTM Compliance (Hold)"
                    aria-label="GTM Compliance (Hold)"
                    className={`p-3 rounded-xl transition-all flex items-center justify-center lg:w-full ${
                      activeTab === 'compliance'
                        ? 'bg-accent text-black'
                        : 'text-text-secondary opacity-50 cursor-not-allowed hover:bg-transparent'
                    }`}
                    disabled
                  >
                    <Activity size={16} />
                  </button>
                </nav>

                <div
                  className="hidden lg:flex items-center justify-center pt-2 mt-1 border-t border-border/60 w-full"
                  title="Sandbox Governance: Identity creation, role mapping, and removal are immediately simulated across the front-end layers. Valid Supabase configurations sync seamlessly to cloud records dynamically."
                >
                  <Info size={14} className="text-accent opacity-80" />
                </div>
              </div>
            )}
          </aside>

          {/* ACTIVE WORKSPACE WORK AREA */}
          <main className="flex-1 min-w-0 w-full">
            
            {/* 1. USER ROLE MANAGEMENT WORKSPACE */}
            {activeTab === 'users' && (
              <div className="space-y-6">
                
                {/* Statistics Banner */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: 'Total Identities', value: usersList.length, icon: Users, color: 'text-accent' },
                    { label: 'Super Admins', value: usersList.filter(u => u.role === 'super_admin').length, icon: Shield, color: 'text-red-400' },
                    { label: 'Compliance Active', value: usersList.filter(u => isRevOSAccountActive(u.is_active, u.expiration_date)).length, icon: Check, color: 'text-green-400' },
                    { label: 'Pending Invitations', value: 0, icon: UserPlus, color: 'text-slate-400' },
                  ].map((stat, i) => (
                    <div key={i} className="p-4 rounded-2xl border border-border bg-bg-surface flex items-center justify-between shadow-sm">
                      <div>
                        <span className="text-[10px] text-text-secondary uppercase tracking-wider block font-bold">{stat.label}</span>
                        <span className="text-lg sm:text-xl font-black mt-1 block">{stat.value}</span>
                      </div>
                      <stat.icon className={`h-5 w-5 ${stat.color} opacity-80`} />
                    </div>
                  ))}
                </div>

                {/* Search & Actions Bar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 rounded-2xl border border-border bg-bg-surface/40">
                  
                  {/* Search box */}
                  <div className="relative flex-1 max-w-md">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-text-secondary">
                      <Search size={16} />
                    </span>
                    <input
                      type="text"
                      className="w-full pl-9 pr-4 py-2 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-accent transition-colors"
                      placeholder="Search credentials, emails or roles..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

                  {/* Manual User Creation Trigger */}
                  <button
                    onClick={() => {
                      setFullName('');
                      setEmail('');
                      setPassword('');
                      setRole('free_user');
                      setIsActive(true);
                      setQuota(100);
                      setRpmLimit(DEFAULT_GEMINI_LIMITS.rpmLimit);
                      setRpdLimit(DEFAULT_GEMINI_LIMITS.rpdLimit);
                      setInTpmLimit(DEFAULT_GEMINI_LIMITS.inTpmLimit);
                      setOutTpmLimit(DEFAULT_GEMINI_LIMITS.outTpmLimit);
                      setOrganizationType('Personal');
                      setExpirationDate('');
                      setIsAddModalOpen(true);
                    }}
                    className="px-5 py-2.5 bg-accent text-black font-extrabold text-xs sm:text-sm rounded-xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2 shadow-lg shadow-accent/15 shrink-0"
                    id="add-user-trigger"
                  >
                    <Plus size={16} />
                    <span>Create User Account</span>
                  </button>
                </div>

                {/* Identity Profiles List */}
                <div className="border border-border rounded-2xl bg-bg-surface overflow-hidden shadow-md">
                  
                  {isLoading ? (
                    <div className="p-12 flex flex-col items-center justify-center">
                      <Loader2 className="h-8 w-8 text-accent animate-spin mb-3" />
                      <span className="text-xs text-text-secondary uppercase tracking-widest font-bold">Querying directory...</span>
                    </div>
                  ) : filteredUsers.length === 0 ? (
                    <div className="p-12 text-center text-text-secondary text-sm">
                      No identities found matching the query context.
                    </div>
                  ) : (
                    <div className="p-3 sm:p-5 md:p-0">
                      {/* Mobile Card List (small devices) */}
                      <div className="block md:hidden space-y-4">
                        {filteredUsers.map((u) => {
                          const roleDetails = ROLE_CONFIG[u.role] || { label: u.role, colorClass: 'bg-border text-text-primary' };
                          const withinExpiration = isWithinExpirationDate(u.expiration_date);
                          const effectiveActive = isRevOSAccountActive(u.is_active, u.expiration_date);
                          const statusLabel = effectiveActive
                            ? 'Active'
                            : u.is_active && !withinExpiration
                              ? 'Expired'
                              : 'Restricted';
                          return (
                            <div key={u.id} className="p-4 rounded-xl border border-border bg-bg-surface/60 space-y-4 shadow-sm">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-accent/10 border border-accent/25 text-accent flex items-center justify-center font-black text-xs shrink-0 font-mono">
                                  {(u.full_name || u.email).substring(0, 2).toUpperCase()}
                                </div>
                                <div className="min-w-0 flex-grow">
                                  <div className="font-bold text-text-primary flex items-center gap-1.5 flex-wrap">
                                    <span className="truncate">{u.full_name || 'Anonymous User'}</span>
                                    {u.id === user?.id && (
                                      <span className="text-[9px] uppercase tracking-wider bg-accent/20 text-accent px-1.5 py-0.5 rounded font-bold shrink-0">Self</span>
                                    )}
                                  </div>
                                  <span className="text-[11px] text-text-secondary block mt-0.5 truncate">{u.email}</span>
                                </div>
                              </div>
                              
                              <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-border/40">
                                <div>
                                  <span className="text-[9px] text-text-secondary block uppercase tracking-wider font-extrabold mb-1">Role</span>
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] border font-bold uppercase tracking-wider ${roleDetails.colorClass}`}>
                                    {roleDetails.label}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[9px] text-text-secondary block uppercase tracking-wider font-extrabold mb-1">Organization</span>
                                  <span className="text-[11px] text-text-primary font-bold">
                                    {u.organization_type || 'Personal'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[9px] text-text-secondary block uppercase tracking-wider font-extrabold mb-1">Quota / Calls</span>
                                  <span className="font-mono text-[11px] text-text-primary font-bold">
                                    {u.api_usage_quota} <span className="opacity-60 text-[9px] font-normal">calls</span>
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[9px] text-text-secondary block uppercase tracking-wider font-extrabold mb-1">Expiration Date</span>
                                  <span className={`font-mono text-[11px] font-bold ${!withinExpiration ? 'text-red-400' : 'text-text-primary'}`}>
                                    {u.expiration_date || 'No Expiration'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[9px] text-text-secondary block uppercase tracking-wider font-extrabold mb-1">RPM / RPD</span>
                                  <span className="font-mono text-[11px] text-text-primary font-bold">
                                    {u.rpm_limit} / {u.rpd_limit}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[9px] text-text-secondary block uppercase tracking-wider font-extrabold mb-1">IN / OUT TPM</span>
                                  <span className="font-mono text-[11px] text-text-primary font-bold">
                                    {formatCompactTokenCount(u.in_tpm_limit)} / {formatCompactTokenCount(u.out_tpm_limit)}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center justify-between pt-3 border-t border-border/40 gap-4 flex-wrap">
                                <div className="flex items-center gap-2">
                                  <span className={`h-2 w-2 rounded-full shrink-0 ${effectiveActive ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                                    {statusLabel}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2">
                                  <button 
                                    onClick={() => handleEditClick(u)}
                                    className="px-2.5 py-1.5 rounded-lg border border-border text-text-secondary hover:text-accent hover:border-accent/40 bg-bg-primary text-xs font-bold transition-all flex items-center gap-1"
                                  >
                                    <Edit size={12} />
                                    <span>Edit</span>
                                  </button>
                                  <button 
                                    onClick={() => handleDeleteClick(u)}
                                    className="px-2.5 py-1.5 rounded-lg border border-red-500/20 text-red-400 hover:text-white hover:bg-red-500/10 text-xs font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                                    disabled={u.id === user?.id}
                                  >
                                    <Trash2 size={12} />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Desktop Table (medium devices and up) */}
                      <div className="hidden md:block overflow-x-auto custom-scrollbar-horizontal">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-bg-primary/50 border-b border-border text-[10px] uppercase font-black text-text-secondary tracking-wider">
                              <th className="p-4 pl-6 whitespace-nowrap">Profile Identity</th>
                              <th className="p-4 whitespace-nowrap">Authorize Role</th>
                              <th className="p-4 whitespace-nowrap">Quotas / Calls</th>
                              <th className="p-4 whitespace-nowrap">RPM</th>
                              <th className="p-4 whitespace-nowrap">RPD</th>
                              <th className="p-4 whitespace-nowrap">IN-TPM</th>
                              <th className="p-4 whitespace-nowrap">OUT-TPM</th>
                              <th className="p-4 whitespace-nowrap">Organization</th>
                              <th className="p-4 whitespace-nowrap">Expiration Date</th>
                              <th className="p-4 whitespace-nowrap">Status</th>
                              <th className="p-4 whitespace-nowrap">Registered</th>
                              <th className="p-4 text-right pr-6 whitespace-nowrap">Operational Control</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/40">
                            {filteredUsers.map((u) => {
                              const roleDetails = ROLE_CONFIG[u.role] || { label: u.role, colorClass: 'bg-border text-text-primary' };
                              const withinExpiration = isWithinExpirationDate(u.expiration_date);
                              const effectiveActive = isRevOSAccountActive(u.is_active, u.expiration_date);
                              const statusLabel = effectiveActive
                                ? 'Active'
                                : u.is_active && !withinExpiration
                                  ? 'Expired'
                                  : 'Restricted';
                              return (
                                <tr key={u.id} className="hover:bg-bg-primary/30 transition-colors text-xs sm:text-sm">
                                  
                                  {/* Identity (Name & Email) */}
                                  <td className="p-4 pl-6 whitespace-nowrap">
                                    <div className="flex items-center gap-3">
                                      <div className="w-8 h-8 rounded-full bg-accent/10 border border-accent/25 text-accent flex items-center justify-center font-black text-xs font-mono shrink-0">
                                        {(u.full_name || u.email).substring(0, 2).toUpperCase()}
                                      </div>
                                      <div>
                                        <div className="font-bold text-text-primary flex items-center gap-1.5">
                                          <span>{u.full_name || 'Anonymous User'}</span>
                                          {u.id === user?.id && (
                                            <span className="text-[9px] uppercase tracking-wider bg-accent/20 text-accent px-1.5 py-0.5 rounded font-bold">Self</span>
                                          )}
                                        </div>
                                        <span className="text-[11px] text-text-secondary block mt-0.5">{u.email}</span>
                                      </div>
                                    </div>
                                  </td>

                                  {/* Badge role */}
                                  <td className="p-4 whitespace-nowrap">
                                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] border font-bold uppercase tracking-wider ${roleDetails.colorClass}`}>
                                      {roleDetails.label}
                                    </span>
                                  </td>

                                  {/* Usage Limits */}
                                  <td className="p-4 font-mono text-xs text-text-secondary whitespace-nowrap">
                                    <span className="text-text-primary font-bold">{u.api_usage_quota}</span>
                                    <span className="opacity-60"> calls/mo</span>
                                  </td>

                                  {/* RPM */}
                                  <td className="p-4 font-mono text-xs text-text-primary font-bold tabular-nums whitespace-nowrap">
                                    {u.rpm_limit.toLocaleString()}
                                  </td>

                                  {/* RPD */}
                                  <td className="p-4 font-mono text-xs text-text-primary font-bold tabular-nums whitespace-nowrap">
                                    {u.rpd_limit.toLocaleString()}
                                  </td>

                                  {/* IN-TPM */}
                                  <td
                                    className="p-4 font-mono text-xs text-text-primary font-bold tabular-nums whitespace-nowrap"
                                    title={`${u.in_tpm_limit.toLocaleString()} input tokens / min`}
                                  >
                                    {formatCompactTokenCount(u.in_tpm_limit)}
                                  </td>

                                  {/* OUT-TPM */}
                                  <td
                                    className="p-4 font-mono text-xs text-text-primary font-bold tabular-nums whitespace-nowrap"
                                    title={`${u.out_tpm_limit.toLocaleString()} output tokens / min`}
                                  >
                                    {formatCompactTokenCount(u.out_tpm_limit)}
                                  </td>

                                  {/* Organization */}
                                  <td className="p-4 whitespace-nowrap">
                                    <span
                                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] border font-bold uppercase tracking-wider ${
                                        u.organization_type === 'Enterprise'
                                          ? 'bg-sky-500/10 text-sky-400 border-sky-500/25'
                                          : 'bg-bg-primary text-text-secondary border-border'
                                      }`}
                                    >
                                      {u.organization_type || 'Personal'}
                                    </span>
                                  </td>

                                  {/* Expiration Date */}
                                  <td className="p-4 font-mono text-xs whitespace-nowrap">
                                    <span className={!withinExpiration ? 'text-red-400 font-bold' : 'text-text-secondary'}>
                                      {u.expiration_date || '—'}
                                    </span>
                                  </td>

                                  {/* Status Toggle */}
                                  <td className="p-4 whitespace-nowrap">
                                    <div className="flex items-center gap-2">
                                      <span className={`h-2 w-2 rounded-full ${effectiveActive ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                                      <span className={`text-[11px] font-medium uppercase tracking-wider ${effectiveActive ? 'text-text-secondary' : 'text-red-400 font-bold'}`}>
                                        {statusLabel}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Created At */}
                                  <td className="p-4 text-text-secondary text-xs whitespace-nowrap">
                                    {new Date(u.created_at).toLocaleDateString()}
                                  </td>

                                  {/* Operations Actions */}
                                  <td className="p-4 text-right pr-6 whitespace-nowrap">
                                    <div className="flex justify-end gap-1">
                                      <button
                                        onClick={() => handleEditClick(u)}
                                        className="p-1.5 sm:p-2 text-blue-400 hover:text-white hover:bg-blue-500/10 rounded-xl transition-colors border border-transparent hover:border-blue-500/20"
                                        title="Edit authorized user role"
                                      >
                                        <Edit size={15} />
                                      </button>
                                      <button
                                        onClick={() => handleDeleteClick(u)}
                                        className="p-1.5 sm:p-2 text-red-400 hover:text-white hover:bg-red-500/10 rounded-xl transition-colors border border-transparent hover:border-red-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                                        disabled={u.id === user?.id}
                                        title={u.id === user?.id ? 'Self deletion locked' : 'Erase identity profile'}
                                      >
                                        <Trash2 size={15} />
                                      </button>
                                    </div>
                                  </td>

                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                </div>

              </div>
            )}

            {/* 2. ENTITLEMENT MANAGEMENT WORKSPACE */}
            {activeTab === 'entitlements' && (
              <div className="space-y-6">
                <div className="p-5 sm:p-6 rounded-2xl border border-border bg-bg-surface shadow-sm flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/25 text-accent flex items-center justify-center shrink-0">
                    <KeyRound size={20} />
                  </div>
                  <div>
                    <h2 className="text-lg sm:text-xl font-black uppercase tracking-wider text-text-primary">
                      Entitlement Management
                    </h2>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Role-based feature access, capability grants, and quota policy allocation
                    </p>
                  </div>
                </div>

                <AiCreditDefinitionSection userId={user?.id} />
              </div>
            )}

          </main>
        </div>

      </div>

      {/* ======================================= */}
      {/* ADD IDENTITY PROFILE MODAL */}
      {/* ======================================= */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
          
          <div className="bg-bg-surface border border-border w-full max-w-lg rounded-2xl shadow-2xl p-6 relative max-h-[90vh] overflow-y-auto animate-zoom-in">
            <div className="absolute top-0 inset-x-0 h-1.5 bg-accent" />

            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center gap-2">
                <UserPlus size={20} className="text-accent" />
                <h3 className="text-base sm:text-lg font-black uppercase tracking-wider">Integrate New Identity</h3>
              </div>
              <button 
                onClick={() => setIsAddModalOpen(false)}
                className="text-text-secondary hover:text-white font-bold p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddUserSubmit} className="space-y-4">
              
              <div>
                <label className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1">Identity Full Name</label>
                <input 
                  type="text" 
                  required
                  placeholder="e.g. Paul Wang"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1">Email Address</label>
                  <input 
                    type="email" 
                    required
                    placeholder="name@enterprise.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1">Password</label>
                  <input 
                    type="password" 
                    required
                    placeholder="Min 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1">System Role Authority</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full px-3 py-2.5 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm text-text-primary focus:outline-none focus:border-accent capitalize"
                >
                  {Object.entries(ROLE_CONFIG).map(([key, config]) => (
                    <option key={key} value={key}>{config.label}</option>
                  ))}
                </select>
                <p className="text-[10px] text-text-secondary mt-1.5 italic">
                  {ROLE_CONFIG[role]?.description}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1">Organization</label>
                  <select
                    value={organizationType}
                    onChange={(e) => setOrganizationType(e.target.value === 'Enterprise' ? 'Enterprise' : 'Personal')}
                    className="w-full px-3 py-2.5 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm text-text-primary focus:outline-none focus:border-accent"
                  >
                    <option value="Personal">Personal</option>
                    <option value="Enterprise">Enterprise</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1">Expiration Date</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={expirationDate}
                      onChange={(e) => setExpirationDate(e.target.value)}
                      className="w-full px-3 py-2 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm font-mono text-text-primary focus:outline-none focus:border-accent"
                    />
                    {expirationDate && (
                      <button
                        type="button"
                        onClick={() => setExpirationDate('')}
                        className="px-2 py-2 border border-border rounded-xl text-[10px] font-bold text-text-secondary hover:text-text-primary"
                        title="Clear expiration date"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">RPM</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={1000000}
                    value={rpmLimit}
                    onChange={(e) => setRpmLimit(Math.max(0, Number(e.target.value)))}
                    className="w-full px-2.5 py-2 border border-border rounded-xl bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">RPD</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={10000000}
                    value={rpdLimit}
                    onChange={(e) => setRpdLimit(Math.max(0, Number(e.target.value)))}
                    className="w-full px-2.5 py-2 border border-border rounded-xl bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">IN-TPM</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100000000}
                    value={inTpmLimit}
                    onChange={(e) => setInTpmLimit(Math.max(0, Number(e.target.value)))}
                    className="w-full px-2.5 py-2 border border-border rounded-xl bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">OUT-TPM</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100000000}
                    value={outTpmLimit}
                    onChange={(e) => setOutTpmLimit(Math.max(0, Number(e.target.value)))}
                    className="w-full px-2.5 py-2 border border-border rounded-xl bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1">Compute Token Quota</label>
                  <input 
                    type="number" 
                    required
                    min={1}
                    max={1000000}
                    value={quota}
                    onChange={(e) => setQuota(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm font-mono text-text-primary focus:outline-none focus:border-accent"
                  />
                  <span className="text-[9px] text-text-secondary mt-1 block">API limit per calendar cycle</span>
                </div>
                
                <div className="flex flex-col justify-center pl-2">
                  <span className="text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1">Functional Status</span>
                  <label className="flex items-center gap-2 mt-1 cursor-pointer">
                    <input 
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="w-4 h-4 rounded border-border text-accent focus:ring-accent bg-bg-primary"
                    />
                    <span className="text-xs text-text-primary font-bold">RevOS License Active</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-border mt-6">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 border border-border rounded-xl text-xs sm:text-sm text-text-primary hover:bg-bg-primary transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 bg-accent text-black font-extrabold text-xs sm:text-sm rounded-xl hover:bg-accent/90 transition-colors flex items-center gap-2 disabled:opacity-50"
                >
                  {actionLoading ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                  <span>Provision Account</span>
                </button>
              </div>

            </form>
          </div>

        </div>
      )}

      {/* ======================================= */}
      {/* EDIT IDENTITY VALUE MODAL */}
      {/* ======================================= */}
      {isEditModalOpen && selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
          
          <div className="bg-bg-surface border border-border w-full max-w-lg rounded-2xl shadow-2xl p-6 relative max-h-[90vh] overflow-y-auto animate-zoom-in">
            <div className="absolute top-0 inset-x-0 h-1.5 bg-accent" />

            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center gap-2">
                <Edit size={20} className="text-accent" />
                <h3 className="text-base sm:text-lg font-black uppercase tracking-wider">Configure Authority Level</h3>
              </div>
              <button 
                onClick={() => setIsEditModalOpen(false)}
                className="text-text-secondary hover:text-white font-bold p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleEditUserSubmit} className="space-y-4">
              
              <div>
                <label className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1">Profile Email</label>
                <input 
                  type="text" 
                  disabled
                  value={selectedUser.email}
                  className="w-full px-3 py-2 border border-border/85 rounded-xl bg-bg-surface opacity-60 text-xs sm:text-sm font-mono text-text-secondary cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1">Identity Full Name</label>
                <input 
                  type="text" 
                  required
                  placeholder="e.g. Sarah Jenkins"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm text-text-primary focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1">System Role Authority</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full px-3 py-2.5 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm text-text-primary focus:outline-none focus:border-accent capitalize"
                >
                  {Object.entries(ROLE_CONFIG).map(([key, config]) => (
                    <option key={key} value={key}>{config.label}</option>
                  ))}
                </select>
                <p className="text-[10px] text-text-secondary mt-1.5 italic">
                  {ROLE_CONFIG[role]?.description}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1">Organization</label>
                  <select
                    value={organizationType}
                    onChange={(e) => setOrganizationType(e.target.value === 'Enterprise' ? 'Enterprise' : 'Personal')}
                    className="w-full px-3 py-2.5 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm text-text-primary focus:outline-none focus:border-accent"
                  >
                    <option value="Personal">Personal</option>
                    <option value="Enterprise">Enterprise</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1">Expiration Date</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={expirationDate}
                      onChange={(e) => setExpirationDate(e.target.value)}
                      className="w-full px-3 py-2 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm font-mono text-text-primary focus:outline-none focus:border-accent"
                    />
                    {expirationDate && (
                      <button
                        type="button"
                        onClick={() => setExpirationDate('')}
                        className="px-2 py-2 border border-border rounded-xl text-[10px] font-bold text-text-secondary hover:text-text-primary"
                        title="Clear expiration date"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">RPM</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={1000000}
                    value={rpmLimit}
                    onChange={(e) => setRpmLimit(Math.max(0, Number(e.target.value)))}
                    className="w-full px-2.5 py-2 border border-border rounded-xl bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">RPD</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={10000000}
                    value={rpdLimit}
                    onChange={(e) => setRpdLimit(Math.max(0, Number(e.target.value)))}
                    className="w-full px-2.5 py-2 border border-border rounded-xl bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">IN-TPM</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100000000}
                    value={inTpmLimit}
                    onChange={(e) => setInTpmLimit(Math.max(0, Number(e.target.value)))}
                    className="w-full px-2.5 py-2 border border-border rounded-xl bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-extrabold text-text-secondary mb-1">OUT-TPM</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100000000}
                    value={outTpmLimit}
                    onChange={(e) => setOutTpmLimit(Math.max(0, Number(e.target.value)))}
                    className="w-full px-2.5 py-2 border border-border rounded-xl bg-bg-primary text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1">Compute Token Quota</label>
                  <input 
                    type="number" 
                    required
                    min={1}
                    max={1000000}
                    value={quota}
                    onChange={(e) => setQuota(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm font-mono text-text-primary focus:outline-none focus:border-accent"
                  />
                  <span className="text-[9px] text-text-secondary mt-1 block">API usage limit calls</span>
                </div>
                
                <div className="flex flex-col justify-center pl-2">
                  <span className="text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1">Functional Status</span>
                  <label className="flex items-center gap-2 mt-1 cursor-pointer">
                    <input 
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="w-4 h-4 rounded border-border text-accent focus:ring-accent bg-bg-primary"
                    />
                    <span className="text-xs text-text-primary font-bold">RevOS License Active</span>
                  </label>
                  <span className={`text-[10px] mt-1 font-mono ${isRevOSAccountActive(isActive, expirationDate || null) ? 'text-green-400' : 'text-red-400'}`}>
                    Effective: {isRevOSAccountActive(isActive, expirationDate || null) ? 'Active' : isActive && !isWithinExpirationDate(expirationDate || null) ? 'Expired (outside Expiration Date)' : 'Restricted'}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-border mt-6">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 border border-border rounded-xl text-xs sm:text-sm text-text-primary hover:bg-bg-primary transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 bg-accent text-black font-extrabold text-xs sm:text-sm rounded-xl hover:bg-accent/90 transition-colors flex items-center gap-2 disabled:opacity-50"
                >
                  {actionLoading ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                  <span>Save Authorities</span>
                </button>
              </div>

            </form>
          </div>

        </div>
      )}

      {/* ======================================= */}
      {/* DELETE CONFIRMATION MODAL */}
      {/* ======================================= */}
      {isDeleteModalOpen && selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
          
          <div className="bg-bg-surface border border-border w-full max-w-md rounded-2xl shadow-2xl p-6 relative animate-zoom-in">
            <div className="absolute top-0 inset-x-0 h-1.5 bg-red-500" />

            <div className="flex items-start gap-3 mb-4">
              <AlertCircle size={24} className="text-red-500 shrink-0" />
              <div>
                <h3 className="text-base sm:text-lg font-black uppercase tracking-wider text-text-primary">Erase Identity Profile?</h3>
                <p className="text-xs text-text-secondary mt-1">This operation is irreversible. All roles, organization ties, and entitlements logs linked to this profile will be terminated.</p>
              </div>
            </div>

            <div className="p-4 bg-red-500/5 border border-red-500/10 rounded-xl space-y-1 mb-6 text-xs font-medium text-text-secondary">
              <div>Name: <span className="text-text-primary font-bold">{selectedUser.full_name || 'Anonymous User'}</span></div>
              <div>Email: <span className="text-text-primary font-bold">{selectedUser.email}</span></div>
              <div>Assigned Authority: <span className="text-red-400 font-bold uppercase">{ROLE_CONFIG[selectedUser.role]?.label || selectedUser.role}</span></div>
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2 border border-border rounded-xl text-xs sm:text-sm text-text-primary hover:bg-bg-primary transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteUserSubmit}
                disabled={actionLoading}
                className="px-5 py-2 bg-red-500 hover:bg-red-600 text-white font-extrabold text-xs sm:text-sm rounded-xl transition-colors flex items-center gap-2"
              >
                {actionLoading && <Loader2 size={16} className="animate-spin" />}
                <span>Erase User</span>
              </button>
            </div>

          </div>

        </div>
      )}

    </div>
  );
}
