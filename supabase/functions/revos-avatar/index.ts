import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS"
};

const MAX_AVATAR_BYTES = 100 * 1024; // 100KB limit strictly enforced
const AVATAR_BUCKET = "avatars";
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24; // 24 hours

const getEnv = (key: string): string => {
  try {
    return Deno.env.get(key) || "";
  } catch {
    return "";
  }
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });

const extractBearerToken = (req: Request): string | null => {
  const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
};

// Validate PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
const isPng = (bytes: Uint8Array): boolean => {
  if (bytes.length < 8) return false;
  return (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  );
};

// Validate WebP magic bytes: RIFF....WEBP
const isWebp = (bytes: Uint8Array): boolean => {
  if (bytes.length < 12) return false;
  const riff =
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46; // "RIFF"
  const webp =
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50; // "WEBP"
  return riff && webp;
};

const decodeBase64ToUint8Array = (base64Input: string): Uint8Array => {
  // Strip optional data URL prefix e.g. "data:image/png;base64,"
  const cleanBase64 = base64Input.includes(",") ? base64Input.split(",")[1] : base64Input;
  const binaryString = atob(cleanBase64.replace(/\s/g, ""));
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
};

const computeInitials = (fullName?: string | null, email?: string | null): string => {
  const source = String(fullName || email || "U").trim();
  if (!source) return "U";
  return source.substring(0, 2).toUpperCase();
};

const resolveUserNameAndInitials = async (
  adminSupabase: any,
  callerUser: any
): Promise<{ fullName: string | null; initials: string }> => {
  const userId = callerUser.id;
  const email = String(callerUser.email || "").trim();

  let fullName: string | null =
    String(
      callerUser.user_metadata?.full_name ||
        callerUser.user_metadata?.name ||
        ""
    ).trim() || null;

  try {
    const [{ data: profileRow }, { data: revosRow }] = await Promise.all([
      adminSupabase
        .from("profiles")
        .select("full_name, email")
        .eq("id", userId)
        .maybeSingle(),
      adminSupabase
        .from("revos_profiles")
        .select("full_name")
        .eq("id", userId)
        .maybeSingle()
    ]);

    const dbName = String(
      profileRow?.full_name || revosRow?.full_name || ""
    ).trim();
    if (dbName) {
      fullName = dbName;
    }
  } catch (_) {
    // Ignore optional column mismatch
  }

  return {
    fullName,
    initials: computeInitials(fullName, email)
  };
};

/**
 * Generates an authorized render URL via signed URL (supporting private buckets)
 * with fallback to public URL if bucket is configured as public.
 */
const resolveBackendRenderUrl = async (
  adminSupabase: any,
  storagePath: string,
  cacheBust?: number
): Promise<string | null> => {
  try {
    const { data: signedData, error: signedErr } = await adminSupabase.storage
      .from(AVATAR_BUCKET)
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

    if (!signedErr && signedData?.signedUrl) {
      return signedData.signedUrl;
    }
  } catch (err) {
    console.warn("createSignedUrl failed, falling back to getPublicUrl:", err);
  }

  const { data: pubData } = adminSupabase.storage
    .from(AVATAR_BUCKET)
    .getPublicUrl(storagePath);

  if (!pubData?.publicUrl) return null;
  return cacheBust ? `${pubData.publicUrl}?t=${cacheBust}` : pubData.publicUrl;
};

/**
 * Deletes every file inside `${userId}/` except `keepFileName` (if provided),
 * ensuring strictly at most one avatar image is ever stored per user in Supabase.
 */
const purgeOtherUserAvatarFiles = async (
  adminSupabase: any,
  userId: string,
  keepFileName?: string
): Promise<void> => {
  try {
    const { data: files, error: listErr } = await adminSupabase.storage
      .from(AVATAR_BUCKET)
      .list(userId, { limit: 100 });

    if (listErr || !Array.isArray(files) || files.length === 0) return;

    const obsoletePaths = files
      .filter((f) => f?.name && f.name !== ".emptyFolderPlaceholder" && f.name !== keepFileName)
      .map((f) => `${userId}/${f.name}`);

    if (obsoletePaths.length > 0) {
      await adminSupabase.storage.from(AVATAR_BUCKET).remove(obsoletePaths);
    }
  } catch (cleanupErr) {
    console.warn("Failed cleaning up old avatar files:", cleanupErr);
  }
};

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseUrl = getEnv("SUPABASE_URL");
  const serviceRoleKey = getEnv("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = getEnv("SUPABASE_ANON_KEY");

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(
      { error: "Server misconfiguration: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing." },
      500
    );
  }

  const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  // 1. Mandatory JWT verification
  const token = extractBearerToken(req);
  if (!token || token === anonKey || token.split(".").length !== 3) {
    return jsonResponse({ error: "Unauthorized: valid authenticated session token required." }, 401);
  }

  const { data: authData, error: authError } = await adminSupabase.auth.getUser(token);
  if (authError || !authData?.user?.id) {
    return jsonResponse({ error: "Unauthorized: invalid or expired session token." }, 401);
  }

  const callerUser = authData.user;
  const callerUserId = callerUser.id;

  // 2. Verify RevOS account status is active (not suspended/terminated)
  try {
    const { data: revosProfile } = await adminSupabase
      .from("revos_profiles")
      .select("is_active, account_status")
      .eq("id", callerUserId)
      .maybeSingle();

    if (
      revosProfile &&
      (revosProfile.is_active === false ||
        revosProfile.account_status === "suspended" ||
        revosProfile.account_status === "terminated")
    ) {
      return jsonResponse(
        { error: `Account is ${revosProfile.account_status || "inactive"}.` },
        403
      );
    }
  } catch (statusErr) {
    console.warn("Account status lookup skipped:", statusErr);
  }

  try {
    let body: any = {};
    if (req.method === "POST") {
      try {
        body = await req.json();
      } catch {
        body = {};
      }
    }

    const action = String(
      body.action || new URL(req.url).searchParams.get("action") || "render-avatar"
    );
    const { fullName, initials } = await resolveUserNameAndInitials(adminSupabase, callerUser);

    // =========================================================================
    // 1. ACTION: render-avatar / get-avatar (Backend-controlled rendering)
    // =========================================================================
    if (action === "render-avatar" || action === "get-avatar") {
      const { data: files, error: listError } = await adminSupabase.storage
        .from(AVATAR_BUCKET)
        .list(callerUserId, { limit: 100 });

      if (!listError && Array.isArray(files) && files.length > 0) {
        const imageFiles = files.filter(
          (f) => f?.name && f.name !== ".emptyFolderPlaceholder" && /\.(png|webp)$/i.test(f.name)
        );
        // Prefer most recently updated file if multiple ever existed
        imageFiles.sort((a, b) => {
          const ta = a.updated_at ? new Date(a.updated_at).getTime() : 0;
          const tb = b.updated_at ? new Date(b.updated_at).getTime() : 0;
          return tb - ta;
        });

        const avatarFile = imageFiles[0];
        if (avatarFile && avatarFile.name) {
          const storagePath = `${callerUserId}/${avatarFile.name}`;
          const cacheBust = avatarFile.updated_at
            ? new Date(avatarFile.updated_at).getTime()
            : Date.now();
          const renderUrl = await resolveBackendRenderUrl(
            adminSupabase,
            storagePath,
            cacheBust
          );

          return jsonResponse({
            ok: true,
            avatarUrl: renderUrl,
            fullName,
            initials,
            storagePath,
            fileName: avatarFile.name,
            updatedAt: avatarFile.updated_at || callerUser.user_metadata?.avatar_updated_at || null
          });
        }
      }

      const storedPath = callerUser.user_metadata?.avatar_path || null;
      if (storedPath) {
        const renderUrl = await resolveBackendRenderUrl(adminSupabase, storedPath, Date.now());
        if (renderUrl) {
          return jsonResponse({
            ok: true,
            avatarUrl: renderUrl,
            fullName,
            initials,
            storagePath: storedPath,
            updatedAt: callerUser.user_metadata?.avatar_updated_at || null
          });
        }
      }

      return jsonResponse({
        ok: true,
        avatarUrl: null,
        fullName,
        initials,
        storagePath: null,
        updatedAt: callerUser.user_metadata?.avatar_updated_at || null
      });
    }

    // =========================================================================
    // 2. ACTION: upload-avatar (Strict single-file-per-user replacement)
    // =========================================================================
    if (action === "upload-avatar") {
      const fileBase64 = String(body.fileBase64 || body.image || "").trim();
      let contentType = String(body.contentType || body.mimeType || "image/png")
        .toLowerCase()
        .trim();

      if (!fileBase64) {
        return jsonResponse({ error: "Missing image payload. fileBase64 is required." }, 400);
      }

      let bytes: Uint8Array;
      try {
        bytes = decodeBase64ToUint8Array(fileBase64);
      } catch (err: any) {
        return jsonResponse(
          { error: `Failed to decode base64 image data: ${err?.message || err}` },
          400
        );
      }

      // Size constraint: strictly <= 100KB
      if (bytes.length === 0) {
        return jsonResponse({ error: "Uploaded image file is empty." }, 400);
      }
      if (bytes.length > MAX_AVATAR_BYTES) {
        const actualKb = (bytes.length / 1024).toFixed(1);
        return jsonResponse(
          {
            error: `File exceeds 100KB limit (${actualKb} KB). Please upload an image under 100KB.`
          },
          400
        );
      }

      // Format constraint: Only WebP or PNG verified via magic bytes
      const isFormatPng = isPng(bytes);
      const isFormatWebp = isWebp(bytes);

      if (!isFormatPng && !isFormatWebp) {
        return jsonResponse(
          {
            error: "Invalid file format. Only WebP and PNG formats are allowed."
          },
          400
        );
      }

      const extension = isFormatWebp ? "webp" : "png";
      contentType = isFormatWebp ? "image/webp" : "image/png";
      const timestamp = Date.now();
      const newFileName = `avatar-${timestamp}.${extension}`;
      const targetPath = `${callerUserId}/${newFileName}`;

      // Upload new avatar image first so existing image isn't lost if upload fails
      const { error: uploadError } = await adminSupabase.storage
        .from(AVATAR_BUCKET)
        .upload(targetPath, bytes, {
          contentType,
          upsert: true
        });

      if (uploadError) {
        console.error("Storage upload error:", uploadError);
        return jsonResponse(
          {
            error: `Failed to store avatar in bucket '${AVATAR_BUCKET}': ${uploadError.message}. Ensure the '${AVATAR_BUCKET}' bucket exists in Supabase Storage.`
          },
          500
        );
      }

      // Automatically delete ALL old avatar image files for this user so strictly 1 file remains
      await purgeOtherUserAvatarFiles(adminSupabase, callerUserId, newFileName);

      const renderUrl = await resolveBackendRenderUrl(
        adminSupabase,
        targetPath,
        timestamp
      );

      // Persist avatar_path and avatar_url in user_metadata
      try {
        await adminSupabase.auth.admin.updateUserById(callerUserId, {
          user_metadata: {
            ...callerUser.user_metadata,
            avatar_path: targetPath,
            avatar_url: renderUrl,
            avatar_updated_at: new Date().toISOString()
          }
        });
      } catch (metaErr) {
        console.warn("Failed updating user metadata with avatar:", metaErr);
      }

      try {
        await adminSupabase
          .from("profiles")
          .update({ avatar_url: renderUrl })
          .eq("id", callerUserId);
      } catch (_) {}

      return jsonResponse({
        ok: true,
        avatarUrl: renderUrl,
        fullName,
        initials,
        storagePath: targetPath,
        contentType,
        bytesSize: bytes.length
      });
    }

    // =========================================================================
    // 3. ACTION: delete-avatar
    // =========================================================================
    if (action === "delete-avatar") {
      await purgeOtherUserAvatarFiles(adminSupabase, callerUserId);

      try {
        await adminSupabase.auth.admin.updateUserById(callerUserId, {
          user_metadata: {
            ...callerUser.user_metadata,
            avatar_path: null,
            avatar_url: null,
            avatar_updated_at: new Date().toISOString()
          }
        });
      } catch (metaErr) {
        console.warn("Failed clearing user metadata avatar:", metaErr);
      }

      try {
        await adminSupabase
          .from("profiles")
          .update({ avatar_url: null })
          .eq("id", callerUserId);
      } catch (_) {}

      return jsonResponse({
        ok: true,
        avatarUrl: null,
        fullName,
        initials,
        message: "Avatar removed successfully."
      });
    }

    return jsonResponse({ error: `Unsupported avatar action '${action}'.` }, 400);
  } catch (err: any) {
    console.error("revos-avatar edge function unhandled error:", err);
    return jsonResponse({ error: err?.message || "Internal server error" }, 500);
  }
});
