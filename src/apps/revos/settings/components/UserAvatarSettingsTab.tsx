import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  Upload,
  Trash2,
  Camera,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  Info,
  Image as ImageIcon,
  Check
} from 'lucide-react';
import {
  computeAvatarInitials,
  useUserAvatar,
  validateAvatarFile
} from '../../services/avatarService';
import { useAuth } from '../../../../hooks/useAuth';

export const UserAvatarSettingsTab: React.FC = () => {
  const { user, profile } = useAuth();
  const {
    avatarUrl,
    fullName,
    initials,
    uploadAvatar,
    deleteAvatar,
    refresh
  } = useUserAvatar(user?.id);
  const resolvedInitials =
    initials && initials !== 'U'
      ? initials
      : computeAvatarInitials(user?.user_metadata?.full_name || fullName, user?.email);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileDetails, setFileDetails] = useState<{
    name: string;
    sizeKb: string;
    format: string;
    width?: number;
    height?: number;
  } | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Clear object URLs when changing preview to avoid memory leaks
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const processFile = useCallback(async (file: File) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    // Validate using avatarService rules (<=100KB, WebP/PNG only)
    const validation = await validateAvatarFile(file);
    if (!validation.valid) {
      setErrorMsg(validation.error || 'Invalid avatar image.');
      setSelectedFile(null);
      setPreviewUrl(null);
      setFileDetails(null);
      return;
    }

    setSelectedFile(file);
    const objUrl = URL.createObjectURL(file);
    setPreviewUrl(objUrl);

    setFileDetails({
      name: file.name,
      sizeKb: (file.size / 1024).toFixed(1),
      format: file.type.replace('image/', '').toUpperCase() || (file.name.endsWith('.webp') ? 'WEBP' : 'PNG'),
      width: validation.width,
      height: validation.height
    });
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleSaveAvatar = async () => {
    if (!selectedFile) return;
    setIsUploading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await uploadAvatar(selectedFile);
      setSuccessMsg('Avatar successfully updated across your RevOS workspace and navbar!');
      setSelectedFile(null);
      setPreviewUrl(null);
      setFileDetails(null);
      await refresh();
    } catch (err: any) {
      console.error('Avatar upload failed:', err);
      setErrorMsg(err?.message || 'Failed to upload avatar. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setIsDeleting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      await deleteAvatar();
      setSelectedFile(null);
      setPreviewUrl(null);
      setFileDetails(null);
      setConfirmRemove(false);
      setSuccessMsg('Avatar successfully removed.');
      await refresh();
    } catch (err: any) {
      console.error('Avatar deletion failed:', err);
      setErrorMsg(err?.message || 'Failed to remove avatar.');
    } finally {
      setIsDeleting(false);
    }
  };

  const activeDisplayAvatar = previewUrl || avatarUrl;

  return (
    <div className="space-y-6">
      {/* Header card */}
      <div className="p-6 rounded-2xl border border-border bg-bg-surface space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-accent/15 border border-accent/30 text-accent text-[10px] font-mono font-bold uppercase tracking-wider">
              <Camera className="w-3 h-3" />
              <span>Personal Identity &amp; Profile</span>
            </div>
            <h2 className="text-base sm:text-lg font-black text-text-primary tracking-tight">
              User Profile Avatar
            </h2>
            <p className="text-xs text-text-secondary leading-relaxed max-w-2xl">
              Build your customized RevOS avatar by uploading or dropping an image. Your avatar is displayed in the RevOS workspace banner prior to your workspace label and replaces the generic user icon in the top navbar.
            </p>
          </div>

          {avatarUrl && (
            confirmRemove ? (
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setConfirmRemove(false)}
                  disabled={isDeleting}
                  className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-secondary hover:text-text-primary text-xs font-semibold transition-all cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  disabled={isDeleting || isUploading}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-500/50 bg-red-500 text-white hover:bg-red-600 text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>Confirm Remove</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmRemove(true)}
                disabled={isDeleting || isUploading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 text-xs font-bold transition-all cursor-pointer whitespace-nowrap self-start sm:self-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Avatar</span>
              </button>
            )
          )}
        </div>

        {/* Notifications */}
        {errorMsg && (
          <div className="p-3.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-400 text-xs flex items-start gap-2.5 animate-in fade-in duration-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="flex-1">{errorMsg}</div>
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 text-xs flex items-start gap-2.5 animate-in fade-in duration-200">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="flex-1">{successMsg}</div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Drag & Drop Zone and File Upload Controls */}
        <div className="lg:col-span-7 space-y-6">
          <div className="p-6 rounded-2xl border border-border bg-bg-surface space-y-5">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-text-primary flex items-center gap-2">
              <Upload className="w-4 h-4 text-accent" />
              <span>Upload Image File</span>
            </h3>

            {/* Hidden native input */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.webp,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />

            {/* Drag & Drop Area */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-8 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-3.5 ${
                isDragging
                  ? 'border-accent bg-accent/10 scale-[1.01]'
                  : 'border-border/80 bg-bg-primary/40 hover:border-accent/50 hover:bg-bg-primary/70'
              }`}
            >
              <div className="w-14 h-14 rounded-full bg-accent/15 border border-accent/30 flex items-center justify-center text-accent">
                {isDragging ? (
                  <Sparkles className="w-6 h-6 animate-pulse" />
                ) : (
                  <Upload className="w-6 h-6" />
                )}
              </div>

              <div className="space-y-1">
                <p className="text-sm font-bold text-text-primary">
                  Click to select or drag and drop your avatar image
                </p>
                <p className="text-xs text-text-secondary">
                  Local folder browsing or direct drag &amp; drop supported
                </p>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                className="px-4 py-2 rounded-xl bg-accent text-black font-black text-xs hover:opacity-90 transition-all cursor-pointer shadow-sm"
              >
                Choose Local File
              </button>
            </div>

            {/* Strict Constraints Card */}
            <div className="p-4 rounded-xl border border-border/80 bg-bg-primary/50 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
                <Info className="w-4 h-4 text-accent" />
                <span>Avatar Upload Specifications</span>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-text-secondary">
                <li className="p-2.5 rounded-lg border border-border/60 bg-bg-surface/50">
                  <span className="block font-mono text-[10px] text-accent font-bold uppercase">1. File Size</span>
                  <span className="font-semibold text-text-primary">Maximum 100 KB</span>
                  <span className="block text-[10px] opacity-70">Strictly enforced</span>
                </li>
                <li className="p-2.5 rounded-lg border border-border/60 bg-bg-surface/50">
                  <span className="block font-mono text-[10px] text-accent font-bold uppercase">2. Image Format</span>
                  <span className="font-semibold text-text-primary">WebP or PNG only</span>
                  <span className="block text-[10px] opacity-70">.webp, .png verified</span>
                </li>
                <li className="p-2.5 rounded-lg border border-border/60 bg-bg-surface/50">
                  <span className="block font-mono text-[10px] text-accent font-bold uppercase">3. Dimensions</span>
                  <span className="font-semibold text-text-primary">Suggested 500 × 500 px</span>
                  <span className="block text-[10px] opacity-70">Auto-trimmed to circle</span>
                </li>
              </ul>
            </div>

            {/* Staged file review & action */}
            {selectedFile && fileDetails && (
              <div className="p-4 rounded-xl border border-accent/40 bg-accent/5 space-y-3 animate-in fade-in duration-200">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ImageIcon className="w-5 h-5 text-accent shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-text-primary truncate">{fileDetails.name}</p>
                      <p className="text-[10px] font-mono text-text-secondary">
                        {fileDetails.sizeKb} KB · {fileDetails.format}
                        {fileDetails.width && fileDetails.height
                          ? ` · ${fileDetails.width} × ${fileDetails.height} px`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        setPreviewUrl(null);
                        setFileDetails(null);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveAvatar}
                      disabled={isUploading}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-accent text-black font-black text-xs hover:opacity-90 transition-all cursor-pointer shadow-sm"
                    >
                      {isUploading ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Save &amp; Apply Avatar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Live Preview & Rendering Context */}
        <div className="lg:col-span-5 space-y-6">
          <div className="p-6 rounded-2xl border border-border bg-bg-surface space-y-5">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-text-primary flex items-center gap-2">
              <Camera className="w-4 h-4 text-accent" />
              <span>Live Avatar Shape &amp; Preview</span>
            </h3>

            {/* Circular Preview Area */}
            <div className="flex flex-col items-center justify-center py-4 space-y-3">
              <div className="relative group">
                <div className="w-36 h-36 rounded-full border-4 border-accent/40 p-1 bg-bg-primary shadow-xl overflow-hidden flex items-center justify-center">
                  {activeDisplayAvatar ? (
                    <img
                      src={activeDisplayAvatar}
                      alt="Avatar Preview"
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full rounded-full bg-accent/10 border border-accent/25 flex items-center justify-center text-accent font-black text-4xl font-mono select-none">
                      {resolvedInitials}
                    </div>
                  )}
                </div>

                <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-accent text-black font-mono font-black text-[10px] uppercase tracking-wider shadow">
                  {activeDisplayAvatar ? 'Circle Trim' : 'Text Avatar'}
                </div>
              </div>

              <div className="text-center space-y-0.5 pt-2">
                {(fullName || user?.user_metadata?.full_name) && (
                  <p className="text-sm font-black text-text-primary">
                    {fullName || user?.user_metadata?.full_name}
                  </p>
                )}
                <p className="text-xs font-bold text-text-secondary">
                  {user?.email || 'Authenticated User'}
                </p>
                <p className="text-[11px] font-mono text-accent">
                  {profile?.role ? profile.role.toUpperCase() : 'REVOS MEMBER'}
                </p>
              </div>
            </div>

            {/* Live Appearance Simulation */}
            <div className="space-y-3 border-t border-border/80 pt-4">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary block">
                Workspace Display Previews
              </span>

              {/* Banner Simulation */}
              <div className="p-3 rounded-xl border border-border/70 bg-bg-primary/60 space-y-1.5">
                <span className="text-[10px] font-mono text-text-secondary uppercase">
                  1. RevOS Workspace Top Banner:
                </span>
                <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl border border-border bg-bg-surface text-xs font-bold text-text-primary">
                  {activeDisplayAvatar ? (
                    <img
                      src={activeDisplayAvatar}
                      alt="Avatar mini"
                      className="w-6 h-6 rounded-full object-cover border border-accent/40 shrink-0"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-accent/10 border border-accent/25 flex items-center justify-center text-accent font-black text-[10px] font-mono shrink-0 select-none">
                      {resolvedInitials}
                    </div>
                  )}
                  <span className="text-[10px] font-mono uppercase text-text-secondary">Personal</span>
                  <span className="text-border">·</span>
                  <span className="truncate max-w-[120px]">Workspace</span>
                  <span className="text-border">·</span>
                  <span className="text-[10px] font-mono text-text-secondary">Role: Owner</span>
                </div>
              </div>

              {/* Navbar Simulation */}
              <div className="p-3 rounded-xl border border-border/70 bg-bg-primary/60 space-y-1.5">
                <span className="text-[10px] font-mono text-text-secondary uppercase">
                  2. Top Navbar User Button:
                </span>
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full border border-accent/25 bg-bg-surface flex items-center justify-center overflow-hidden">
                    {activeDisplayAvatar ? (
                      <img
                        src={activeDisplayAvatar}
                        alt="Avatar navbar"
                        className="w-full h-full rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-accent/10 flex items-center justify-center text-accent font-black text-xs font-mono select-none">
                        {resolvedInitials}
                      </div>
                    )}
                  </div>
                  <span className="text-xs text-text-secondary">
                    {activeDisplayAvatar ? 'Custom uploaded avatar' : 'Name-based text avatar fallback'}
                  </span>
                </div>
              </div>

              {/* Supabase Bucket Reference */}
              <div className="p-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 text-[11px] text-text-secondary space-y-1">
                <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Supabase Storage Integration</span>
                </div>
                <p>
                  Images are stored in the <code className="text-accent font-mono">avatars</code> bucket and authorized through the backend Edge Function <code className="text-accent font-mono">revos-avatar</code>.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
