import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AVATARS_STORAGE_BUCKET,
  MAX_AVATAR_SIZE_BYTES,
  SUGGESTED_AVATAR_PIXELS,
  computeAvatarInitials,
  validateAvatarFile
} from '../src/apps/revos/services/avatarService.ts';

test('Avatar configuration constants enforce 100KB limit, 500px suggestion, and avatars bucket', () => {
  assert.equal(AVATARS_STORAGE_BUCKET, 'avatars');
  assert.equal(MAX_AVATAR_SIZE_BYTES, 100 * 1024);
  assert.equal(SUGGESTED_AVATAR_PIXELS, 500);
});

test('computeAvatarInitials matches User Role Management table initials formula', () => {
  assert.equal(computeAvatarInitials('Paul Wang', 'paul.zy.wang@hotmail.com'), 'PA');
  assert.equal(computeAvatarInitials('  Alice Smith ', 'alice@acme.com'), 'AL');
  assert.equal(computeAvatarInitials('', 'bob@acme.com'), 'BO');
  assert.equal(computeAvatarInitials(null, null), 'U');
});

test('validateAvatarFile rejects files over 100KB and non-WebP/PNG formats, accepts valid PNG/WebP', async () => {
  const oversizedBytes = new Uint8Array(100 * 1024 + 1);
  const oversizedFile = new File([oversizedBytes], 'huge.png', { type: 'image/png' });
  const oversizedRes = await validateAvatarFile(oversizedFile);
  assert.equal(oversizedRes.valid, false);
  assert.match(oversizedRes.error || '', /100KB/i);

  const jpgFile = new File([new Uint8Array(1024)], 'photo.jpg', { type: 'image/jpeg' });
  const jpgRes = await validateAvatarFile(jpgFile);
  assert.equal(jpgRes.valid, false);
  assert.match(jpgRes.error || '', /WebP.*PNG/i);

  const svgFile = new File(['<svg></svg>'], 'vector.svg', { type: 'image/svg+xml' });
  const svgRes = await validateAvatarFile(svgFile);
  assert.equal(svgRes.valid, false);

  const validPng = new File([new Uint8Array(2048)], 'avatar.png', { type: 'image/png' });
  const pngRes = await validateAvatarFile(validPng);
  assert.equal(pngRes.valid, true);

  const validWebp = new File([new Uint8Array(2048)], 'avatar.webp', { type: 'image/webp' });
  const webpRes = await validateAvatarFile(validWebp);
  assert.equal(webpRes.valid, true);
});

test('Backend revos-avatar edge function enforces JWT auth, 100KB cap, PNG/WebP, single-file replacement, and text initials', () => {
  const edgeSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/revos-avatar/index.ts'),
    'utf8'
  );
  assert.match(edgeSrc, /const MAX_AVATAR_BYTES = 100 \* 1024/);
  assert.match(edgeSrc, /const AVATAR_BUCKET = "avatars"/);
  assert.match(edgeSrc, /adminSupabase\.auth\.getUser\(token\)/);
  assert.match(edgeSrc, /account_status === "suspended"/);
  assert.match(edgeSrc, /isPng\(bytes\)/);
  assert.match(edgeSrc, /isWebp\(bytes\)/);
  assert.match(edgeSrc, /createSignedUrl/);
  assert.match(edgeSrc, /purgeOtherUserAvatarFiles\(adminSupabase, callerUserId, newFileName\)/);
  assert.match(edgeSrc, /resolveUserNameAndInitials/);
  assert.match(edgeSrc, /action === "render-avatar"/);
  assert.match(edgeSrc, /action === "upload-avatar"/);
  assert.match(edgeSrc, /action === "delete-avatar"/);
});

test('Workspace Settings, Banner (OrgSwitcherBar), Navbar, and BackendUserAvatar support uploaded images and text avatar fallback', () => {
  const settingsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/settings/OrganizationWorkspaceSettings.tsx'),
    'utf8'
  );
  assert.match(settingsSrc, /'avatar'/);
  assert.match(settingsSrc, /<UserAvatarSettingsTab \/>/);
  assert.match(settingsSrc, /Avatar &amp; Profile/);

  const tabSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/settings/components/UserAvatarSettingsTab.tsx'),
    'utf8'
  );
  assert.match(tabSrc, /onDrop=\{handleDrop\}/);
  assert.match(tabSrc, /accept="\.png,\.webp,image\/png,image\/webp"/);
  assert.match(tabSrc, /Maximum 100 KB/);
  assert.match(tabSrc, /Suggested 500 × 500 px/);
  assert.match(tabSrc, /rounded-full object-cover/);
  assert.match(tabSrc, /resolvedInitials/);
  assert.doesNotMatch(tabSrc, /\bwindow\.(confirm|alert|open)\b/);
  assert.doesNotMatch(tabSrc, /\bconfirm\(/);

  const backendAvatarSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/components/BackendUserAvatar.tsx'),
    'utf8'
  );
  assert.match(backendAvatarSrc, /bg-accent\/10 border border-accent\/25 text-accent/);
  assert.match(backendAvatarSrc, /\{effectiveInitials\}/);

  const switcherSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/components/OrgSwitcherBar.tsx'),
    'utf8'
  );
  assert.match(switcherSrc, /<BackendUserAvatar[\s\S]*?<div className="relative" ref=\{dropdownRef\}>/);
  assert.doesNotMatch(switcherSrc, /showFallbackIcon=\{false\}/);

  const navbarSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/Navbar.tsx'),
    'utf8'
  );
  const avatarMatches = navbarSrc.match(/<BackendUserAvatar/g) || [];
  assert.equal(avatarMatches.length >= 2, true);
});
