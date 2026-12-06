import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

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

const VALID_REVOS_ROLES = new Set([
  "free_user",
  "paid_user",
  "super_paid_user",
  "enterprise_user",
  "strategic_partner",
  "revos_admin",
  "super_admin"
]);

const DEFAULT_ROLE_FEATURES: Record<string, string[]> = {
  guest: [],
  free_user: ["gtmos", "lead_qualification", "pipeline_assessment", "revenue_intelligence"],
  paid_user: ["gtmos", "lead_qualification", "pipeline_assessment", "revenue_intelligence"],
  super_paid_user: ["gtmos", "lead_qualification", "pipeline_assessment", "revenue_intelligence"],
  enterprise_user: ["gtmos", "lead_qualification", "pipeline_assessment", "revenue_intelligence"],
  strategic_partner: ["gtmos", "lead_qualification", "pipeline_assessment", "revenue_intelligence"],
  revos_admin: [
    "gtmos",
    "lead_qualification",
    "pipeline_assessment",
    "revenue_intelligence",
    "governance_console"
  ],
  super_admin: [
    "gtmos",
    "lead_qualification",
    "pipeline_assessment",
    "revenue_intelligence",
    "governance_console"
  ]
};

const DEFAULT_LIMITS = {
  rpm_limit: 15,
  rpd_limit: 1500,
  in_tpm_limit: 250000,
  out_tpm_limit: 50000,
  api_usage_quota: 100
};

const getPtTodayDateStr = (date: Date = new Date()): string => {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Los_Angeles",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
};

const isBootstrapSuperAdminEmail = (email: string | null | undefined): boolean => {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  const configuredEnv = getEnv("BOOTSTRAP_SUPER_ADMIN_EMAILS")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const bootstrapList =
    configuredEnv.length > 0
      ? configuredEnv
      : ["paul.zy.wang@gmail.com", "paul.zy.wang@hotmail.com", "super.admin@revos.io", "paul@revos.io"];
  return bootstrapList.includes(clean);
};

const sanitizeRole = (rawRole: unknown, fallback = "free_user"): string => {
  const candidate = String(rawRole || "")
    .trim()
    .toLowerCase();
  return VALID_REVOS_ROLES.has(candidate) ? candidate : fallback;
};

const extractBearerToken = (req: Request): string => {
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  return authHeader.replace(/^Bearer\s+/i, "").trim();
};

const recordAuthAudit = async (
  adminSupabase: any,
  entry: {
    actorUserId?: string | null;
    targetUserId?: string | null;
    action: string;
    details?: Record<string, unknown>;
  }
) => {
  try {
    await adminSupabase.from("revos_auth_audit_logs").insert({
      actor_user_id: entry.actorUserId || null,
      target_user_id: entry.targetUserId || null,
      action: entry.action,
      details: entry.details || {}
    });
  } catch {
    // Do not fail auth workflow if audit table is unmigrated
  }
};

/**
 * Ensures profiles, organizations, organization_memberships, and revos_profiles exist
 * strictly under backend authority.
 */
const ensureBackendProvisionedUser = async (
  adminSupabase: any,
  params: {
    userId: string;
    email: string;
    fullName?: string;
    roleOverride?: string;
    organizationType?: "Personal" | "Enterprise";
    orgId?: string | null;
    organizationName?: string;
    isActive?: boolean;
    accountStatus?: "active" | "suspended" | "expired" | "terminated";
    apiUsageQuota?: number;
    rpmLimit?: number;
    rpdLimit?: number;
    inTpmLimit?: number;
    outTpmLimit?: number;
    expirationDate?: string | null;
    invitedBy?: string | null;
    allowBootstrapAdmin?: boolean;
  }
) => {
  const { userId, email } = params;
  const { data: existingProfile } = await adminSupabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  const { data: existingRevos } = await adminSupabase
    .from("revos_profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  const derivedBootstrapRole =
    params.allowBootstrapAdmin && isBootstrapSuperAdminEmail(email) ? "super_admin" : "free_user";

  const effectiveRole = sanitizeRole(
    params.roleOverride || existingRevos?.role || existingProfile?.role || derivedBootstrapRole
  );
  const cleanFullName =
    params.fullName !== undefined
      ? params.fullName.trim()
      : existingProfile?.full_name || email.split("@")[0];

  if (!existingProfile) {
    await adminSupabase.from("profiles").upsert(
      {
        id: userId,
        email,
        full_name: cleanFullName,
        role: effectiveRole,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      { onConflict: "id" }
    );
  }

  let resolvedOrgId: string | null = params.orgId || existingRevos?.org_id || null;
  const orgType: "Personal" | "Enterprise" =
    params.organizationType ||
    (existingRevos?.organization_type === "Enterprise" ? "Enterprise" : "Personal");

  if (!resolvedOrgId) {
    const { data: existingMembership } = await adminSupabase
      .from("organization_memberships")
      .select("organization_id")
      .eq("user_id", userId)
      .neq("status", "removed")
      .limit(1)
      .maybeSingle();

    if (existingMembership?.organization_id) {
      resolvedOrgId = existingMembership.organization_id;
    } else {
      const workspaceName =
        params.organizationName?.trim() || `${cleanFullName || email.split("@")[0]} Workspace`;
      const { data: createdOrg } = await adminSupabase
        .from("organizations")
        .insert({
          name: workspaceName,
          org_type: orgType,
          status: "active",
          owner_user_id: userId
        })
        .select("id")
        .single();
      if (createdOrg?.id) {
        resolvedOrgId = createdOrg.id;
      }
    }
  }

  if (resolvedOrgId) {
    await adminSupabase.from("organization_memberships").upsert(
      {
        organization_id: resolvedOrgId,
        user_id: userId,
        membership_role: params.invitedBy ? "member" : "owner",
        status: "active",
        invited_by: params.invitedBy || null
      },
      { onConflict: "organization_id,user_id" }
    );
  }

  if (!existingRevos) {
    await adminSupabase.from("revos_profiles").upsert(
      {
        id: userId,
        org_id: resolvedOrgId,
        role: effectiveRole,
        is_active: params.isActive !== undefined ? params.isActive : true,
        account_status: params.accountStatus || "active",
        api_usage_quota:
          params.apiUsageQuota !== undefined
            ? params.apiUsageQuota
            : effectiveRole === "super_admin"
              ? 5000
              : DEFAULT_LIMITS.api_usage_quota,
        rpm_limit: params.rpmLimit ?? DEFAULT_LIMITS.rpm_limit,
        rpd_limit: params.rpdLimit ?? DEFAULT_LIMITS.rpd_limit,
        in_tpm_limit: params.inTpmLimit ?? DEFAULT_LIMITS.in_tpm_limit,
        out_tpm_limit: params.outTpmLimit ?? DEFAULT_LIMITS.out_tpm_limit,
        organization_type: orgType,
        expiration_date: params.expirationDate ?? null,
        updated_at: new Date().toISOString()
      },
      { onConflict: "id" }
    );
  }

  const { data: finalProfile } = await adminSupabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  const { data: finalRevos } = await adminSupabase
    .from("revos_profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  return {
    profile: finalProfile,
    revosProfile: finalRevos,
    orgId: resolvedOrgId
  };
};

const verifyUserAccessBackend = async (
  adminSupabase: any,
  userId: string,
  featureKey?: string
) => {
  if (typeof adminSupabase.rpc === "function" && featureKey) {
    try {
      const { data, error } = await adminSupabase.rpc("verify_revos_authorization", {
        p_user_id: userId,
        p_feature_key: featureKey
      });
      if (!error && data && typeof data === "object" && "authorized" in data) {
        return data;
      }
    } catch {
      // Fallback to direct evaluation if RPC is not yet deployed
    }
  }

  const [{ data: profile }, { data: revosProfile }, { data: overrides }] = await Promise.all([
    adminSupabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    adminSupabase.from("revos_profiles").select("*").eq("id", userId).maybeSingle(),
    adminSupabase.from("user_entitlements").select("*").eq("user_id", userId)
  ]);

  const role = sanitizeRole(revosProfile?.role || profile?.role || "free_user", "guest");
  const accountStatus = String(revosProfile?.account_status || "active");
  const isActive = revosProfile ? revosProfile.is_active !== false : true;
  const expirationDate = revosProfile?.expiration_date
    ? String(revosProfile.expiration_date).slice(0, 10)
    : null;
  const ptToday = getPtTodayDateStr();
  const isExpired = Boolean(
    accountStatus === "expired" || (expirationDate && ptToday > expirationDate)
  );

  if (revosProfile?.terminated_at || accountStatus === "terminated") {
    return {
      authorized: false,
      http_status: 403,
      code: "ACCOUNT_TERMINATED",
      message: "This account has been terminated."
    };
  }
  if (accountStatus === "suspended") {
    return {
      authorized: false,
      http_status: 403,
      code: "ACCOUNT_SUSPENDED",
      message: "This account has been suspended by an administrator."
    };
  }
  if (!isActive) {
    return {
      authorized: false,
      http_status: 403,
      code: "LICENSE_INACTIVE",
      limit_type: "license",
      message: "RevOS License Active is disabled for this account."
    };
  }
  if (isExpired) {
    return {
      authorized: false,
      http_status: 403,
      code: "LICENSE_EXPIRED",
      limit_type: "expiration_date",
      expiration_date: expirationDate,
      message: `Your RevOS license expired on ${expirationDate}.`
    };
  }

  if (revosProfile?.org_id) {
    const [{ data: org }, { data: membership }] = await Promise.all([
      adminSupabase
        .from("organizations")
        .select("id, name, org_type, status")
        .eq("id", revosProfile.org_id)
        .maybeSingle(),
      adminSupabase
        .from("organization_memberships")
        .select("status, membership_role")
        .eq("organization_id", revosProfile.org_id)
        .eq("user_id", userId)
        .maybeSingle()
    ]);

    if (org && org.status !== "active") {
      return {
        authorized: false,
        http_status: 403,
        code: "ORG_MEMBERSHIP_INACTIVE",
        message: "Organization workspace is suspended or inactive."
      };
    }
    if (membership && membership.status !== "active" && membership.status !== "invited") {
      return {
        authorized: false,
        http_status: 403,
        code: "ORG_MEMBERSHIP_INACTIVE",
        message: "Organization membership is inactive or removed."
      };
    }
  }

  if (role === "guest") {
    return {
      authorized: false,
      http_status: 403,
      code: "ROLE_UNAUTHORIZED",
      message: "Guest role cannot access protected RevOS capabilities."
    };
  }

  const baseFeatures = new Set<string>(DEFAULT_ROLE_FEATURES[role] || DEFAULT_ROLE_FEATURES.free_user);
  for (const row of overrides || []) {
    const cleanFeat = String(row.feature_key || "")
      .replace(/^feature\./, "")
      .trim();
    if (!cleanFeat) continue;
    if (row.is_enabled) {
      baseFeatures.add(cleanFeat);
    } else {
      baseFeatures.delete(cleanFeat);
    }
  }

  if (featureKey) {
    const cleanKey = featureKey.replace(/^feature\./, "").trim();
    if (!baseFeatures.has(cleanKey)) {
      return {
        authorized: false,
        http_status: 403,
        code: "FEATURE_ENTITLEMENT_DENIED",
        feature: cleanKey,
        role,
        message: `Access to "${cleanKey}" is not enabled for this account.`
      };
    }
  }

  return {
    authorized: true,
    http_status: 200,
    role,
    account_status: accountStatus,
    entitlements: Array.from(baseFeatures)
  };
};

const authenticateRequestUser = async (
  req: Request,
  adminSupabase: any,
  anonKey: string
): Promise<{ ok: boolean; status: number; error?: string; user?: any }> => {
  const token = extractBearerToken(req);
  if (!token || token === anonKey || token.split(".").length !== 3) {
    return { ok: false, status: 401, error: "Unauthorized: valid JWT session required." };
  }
  const { data, error } = await adminSupabase.auth.getUser(token);
  if (error || !data?.user?.id) {
    return { ok: false, status: 401, error: "Unauthorized: invalid or expired session token." };
  }
  return { ok: true, status: 200, user: data.user };
};

const authenticateAdminCaller = async (
  req: Request,
  adminSupabase: any,
  anonKey: string
): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  user?: any;
  callerRole?: string;
}> => {
  const auth = await authenticateRequestUser(req, adminSupabase, anonKey);
  if (!auth.ok || !auth.user) {
    return { ok: false, status: auth.status, error: auth.error };
  }

  const [{ data: profile }, { data: revosProfile }] = await Promise.all([
    adminSupabase.from("profiles").select("role").eq("id", auth.user.id).maybeSingle(),
    adminSupabase
      .from("revos_profiles")
      .select("role, is_active, account_status, expiration_date, terminated_at")
      .eq("id", auth.user.id)
      .maybeSingle()
  ]);

  const role = String(revosProfile?.role || profile?.role || "").toLowerCase();
  if (role !== "super_admin" && role !== "revos_admin") {
    return {
      ok: false,
      status: 403,
      error: "Forbidden: administrative role (RevOS Admin or Super Admin) is required."
    };
  }

  if (
    revosProfile &&
    (revosProfile.terminated_at ||
      revosProfile.account_status === "suspended" ||
      revosProfile.account_status === "terminated" ||
      revosProfile.is_active === false ||
      (revosProfile.expiration_date &&
        getPtTodayDateStr() > String(revosProfile.expiration_date).slice(0, 10)))
  ) {
    return {
      ok: false,
      status: 403,
      error: "Forbidden: your administrative license or account status is inactive."
    };
  }

  return { ok: true, status: 200, user: auth.user, callerRole: role };
};

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = getEnv("SUPABASE_URL").trim();
    const anonKey = getEnv("SUPABASE_ANON_KEY").trim();
    const serviceRoleKey = getEnv("SUPABASE_SERVICE_ROLE_KEY").trim();

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse(
        { error: "Backend auth service misconfigured: SUPABASE_SERVICE_ROLE_KEY is required." },
        500
      );
    }

    const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "").trim();

    // =========================================================================
    // 1. PUBLIC BACKEND-CONTROLLED REGISTRATION (Always assigns 'free_user')
    // =========================================================================
    if (action === "register-account") {
      const email = String(body?.email || "")
        .trim()
        .toLowerCase();
      const password = String(body?.password || "");
      const fullName = String(body?.full_name || body?.fullName || "").trim();
      const termsAccepted = body?.terms_accepted === true;
      const emailRedirectTo = String(body?.email_redirect_to || "").trim();

      if (!email || !email.includes("@")) {
        return jsonResponse({ error: "A valid email address is required." }, 400);
      }
      if (!password || password.length < 6) {
        return jsonResponse({ error: "Password must be at least 6 characters long." }, 400);
      }
      if (!termsAccepted) {
        return jsonResponse(
          { error: "Terms of Service and Privacy Policy acceptance is required." },
          400
        );
      }

      const autoConfirm = getEnv("REVOS_AUTO_CONFIRM_SIGNUP").toLowerCase() === "true";

      const { data: createdData, error: createErr } = await adminSupabase.auth.admin.createUser({
        email,
        password,
        email_confirm: autoConfirm,
        user_metadata: {
          full_name: fullName,
          terms_version: "1.0",
          terms_accepted_at: new Date().toISOString()
        }
      });

      if (createErr || !createdData?.user) {
        return jsonResponse(
          { error: createErr?.message || "Failed to provision user account." },
          400
        );
      }

      // Strictly provision public registration as 'free_user' + Personal workspace
      await ensureBackendProvisionedUser(adminSupabase, {
        userId: createdData.user.id,
        email,
        fullName,
        roleOverride: "free_user",
        organizationType: "Personal",
        allowBootstrapAdmin: false
      });

      // Trigger standard Supabase confirmation email when email confirmation is required
      let verificationSent = false;
      if (!autoConfirm && anonKey) {
        try {
          const anonClient = createClient(supabaseUrl, anonKey, {
            auth: { persistSession: false, autoRefreshToken: false }
          });
          const { error: resendErr } = await anonClient.auth.resend({
            type: "signup",
            email,
            options: emailRedirectTo ? { emailRedirectTo } : undefined
          });
          verificationSent = !resendErr;
        } catch {
          verificationSent = false;
        }
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: createdData.user.id,
        targetUserId: createdData.user.id,
        action: "register-account",
        details: { email, role: "free_user", autoConfirm, verificationSent }
      });

      return jsonResponse({
        status: "created",
        requires_email_verification: !autoConfirm,
        message: autoConfirm
          ? "Account created! You can now sign in."
          : "Account created! Please check your email to confirm your identity."
      });
    }

    // =========================================================================
    // 2. SESSION CONTEXT RESOLUTION (JWT-verified, provisions missing records)
    // =========================================================================
    if (action === "resolve-session-context") {
      const auth = await authenticateRequestUser(req, adminSupabase, anonKey);
      if (!auth.ok || !auth.user) {
        return jsonResponse({ error: auth.error }, auth.status);
      }

      const provisioned = await ensureBackendProvisionedUser(adminSupabase, {
        userId: auth.user.id,
        email: auth.user.email || "",
        fullName:
          String(auth.user.user_metadata?.full_name || "").trim() ||
          (auth.user.email ? auth.user.email.split("@")[0] : "User"),
        allowBootstrapAdmin: true
      });

      const verdict = await verifyUserAccessBackend(adminSupabase, auth.user.id);

      let organization: any = null;
      if (provisioned.orgId) {
        const { data: orgData } = await adminSupabase
          .from("organizations")
          .select("id, name, org_type, status")
          .eq("id", provisioned.orgId)
          .maybeSingle();
        organization = orgData || null;
      }

      const role = sanitizeRole(
        provisioned.revosProfile?.role || provisioned.profile?.role || "free_user"
      );

      return jsonResponse({
        status: "ok",
        profile: {
          id: auth.user.id,
          email: provisioned.profile?.email || auth.user.email || "",
          full_name: provisioned.profile?.full_name || "",
          role,
          created_at: provisioned.profile?.created_at || auth.user.created_at
        },
        revos_profile: provisioned.revosProfile || null,
        organization,
        account_status: provisioned.revosProfile?.account_status || "active",
        authorized: verdict.authorized !== false,
        authorization_code: verdict.code || null,
        authorization_message: verdict.message || null,
        entitlements: verdict.entitlements || DEFAULT_ROLE_FEATURES[role] || []
      });
    }

    // =========================================================================
    // 3. FEATURE ACCESS VERIFICATION (Called by frontends / gates)
    // =========================================================================
    if (action === "verify-access") {
      const auth = await authenticateRequestUser(req, adminSupabase, anonKey);
      if (!auth.ok || !auth.user) {
        return jsonResponse({ error: auth.error }, auth.status);
      }
      const featureKey = String(body?.feature_key || body?.feature || "").trim();
      const verdict = await verifyUserAccessBackend(adminSupabase, auth.user.id, featureKey);
      return jsonResponse(verdict, verdict.http_status || (verdict.authorized ? 200 : 403));
    }

    // =========================================================================
    // 4. ADMINISTRATIVE ACTIONS (Strictly RevOS Admin / Super Admin)
    // =========================================================================
    const adminAuth = await authenticateAdminCaller(req, adminSupabase, anonKey);
    if (!adminAuth.ok || !adminAuth.user) {
      return jsonResponse({ error: adminAuth.error || "Forbidden" }, adminAuth.status);
    }
    const actorUser = adminAuth.user;
    const actorRole = adminAuth.callerRole!;

    // -------------------------------------------------------------------------
    // 4a. LIST IDENTITIES
    // -------------------------------------------------------------------------
    if (action === "list-identities") {
      const [
        { data: profiles },
        { data: revosProfiles },
        { data: organizations },
        { data: memberships },
        { data: entitlements },
        authUsersRes
      ] = await Promise.all([
        adminSupabase.from("profiles").select("*"),
        adminSupabase.from("revos_profiles").select("*"),
        adminSupabase.from("organizations").select("*"),
        adminSupabase.from("organization_memberships").select("*"),
        adminSupabase.from("user_entitlements").select("*"),
        adminSupabase.auth.admin.listUsers({ perPage: 500 })
      ]);

      const authUsers = authUsersRes?.data?.users || [];
      const orgMap = new Map<string, any>((organizations || []).map((o: any) => [o.id, o]));
      const profileMap = new Map<string, any>((profiles || []).map((p: any) => [p.id, p]));
      const revosMap = new Map<string, any>((revosProfiles || []).map((rp: any) => [rp.id, rp]));
      const memByUser = new Map<string, any>();
      for (const m of memberships || []) {
        if (m.status !== "removed" && !memByUser.has(m.user_id)) {
          memByUser.set(m.user_id, m);
        }
      }
      const entByUser = new Map<string, Record<string, boolean>>();
      for (const e of entitlements || []) {
        const cur = entByUser.get(e.user_id) || {};
        cur[e.feature_key] = Boolean(e.is_enabled);
        entByUser.set(e.user_id, cur);
      }

      const idSet = new Set<string>([
        ...(profiles || []).map((p: any) => p.id),
        ...(revosProfiles || []).map((rp: any) => rp.id),
        ...authUsers.map((au: any) => au.id)
      ]);

      const identities = Array.from(idSet).map((id) => {
        const p = profileMap.get(id);
        const rp = revosMap.get(id);
        const au = authUsers.find((u: any) => u.id === id);
        const mem = memByUser.get(id);
        const org = rp?.org_id ? orgMap.get(rp.org_id) : mem?.organization_id ? orgMap.get(mem.organization_id) : null;
        const email = p?.email || au?.email || "";
        const role = sanitizeRole(rp?.role || p?.role || "free_user");

        return {
          id,
          email,
          full_name: p?.full_name || au?.user_metadata?.full_name || email.split("@")[0] || "User",
          role,
          is_active: rp ? rp.is_active !== false : true,
          account_status: rp?.account_status || "active",
          api_usage_quota: rp?.api_usage_quota ?? DEFAULT_LIMITS.api_usage_quota,
          rpm_limit: rp?.rpm_limit ?? DEFAULT_LIMITS.rpm_limit,
          rpd_limit: rp?.rpd_limit ?? DEFAULT_LIMITS.rpd_limit,
          in_tpm_limit: rp?.in_tpm_limit ?? DEFAULT_LIMITS.in_tpm_limit,
          out_tpm_limit: rp?.out_tpm_limit ?? DEFAULT_LIMITS.out_tpm_limit,
          organization_type: org?.org_type === "Enterprise" || rp?.organization_type === "Enterprise" ? "Enterprise" : "Personal",
          org_id: org?.id || rp?.org_id || null,
          organization_name: org?.name || null,
          membership_status: mem?.status || "active",
          expiration_date: rp?.expiration_date ? String(rp.expiration_date).slice(0, 10) : null,
          suspended_at: rp?.suspended_at || null,
          terminated_at: rp?.terminated_at || null,
          email_confirmed: Boolean(au?.email_confirmed_at),
          entitlement_overrides: entByUser.get(id) || {},
          created_at: p?.created_at || rp?.created_at || au?.created_at || new Date().toISOString()
        };
      });

      const roleRank: Record<string, number> = {
        super_admin: 0,
        revos_admin: 1,
        strategic_partner: 2,
        enterprise_user: 3,
        super_paid_user: 4,
        paid_user: 5,
        free_user: 6
      };

      identities.sort((a, b) => {
        const rA = roleRank[a.role] ?? 99;
        const rB = roleRank[b.role] ?? 99;
        if (rA !== rB) return rA - rB;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

      return jsonResponse({
        status: "ok",
        identities,
        organizations: organizations || []
      });
    }

    // -------------------------------------------------------------------------
    // 4b. PROVISION IDENTITY / INVITE ENTERPRISE USER
    // -------------------------------------------------------------------------
    if (action === "provision-identity" || action === "invite-enterprise-user") {
      const email = String(body?.email || "")
        .trim()
        .toLowerCase();
      const fullName = String(body?.full_name || "").trim();
      const requestedRole = sanitizeRole(body?.role, "free_user");
      const password = String(body?.password || "");
      const orgType: "Personal" | "Enterprise" =
        action === "invite-enterprise-user" || body?.organization_type === "Enterprise"
          ? "Enterprise"
          : "Personal";
      const organizationName = String(body?.organization_name || "").trim();
      const orgId = body?.org_id ? String(body.org_id).trim() : null;
      const isActive = body?.is_active !== false;
      const quota = Math.max(1, Math.round(Number(body?.api_usage_quota ?? 100) || 100));
      const rpmLimit = Math.max(0, Math.round(Number(body?.rpm_limit ?? DEFAULT_LIMITS.rpm_limit) || 0));
      const rpdLimit = Math.max(0, Math.round(Number(body?.rpd_limit ?? DEFAULT_LIMITS.rpd_limit) || 0));
      const inTpmLimit = Math.max(0, Math.round(Number(body?.in_tpm_limit ?? DEFAULT_LIMITS.in_tpm_limit) || 0));
      const outTpmLimit = Math.max(0, Math.round(Number(body?.out_tpm_limit ?? DEFAULT_LIMITS.out_tpm_limit) || 0));
      const expirationDate = body?.expiration_date ? String(body.expiration_date).slice(0, 10) : null;

      if (!email || !email.includes("@")) {
        return jsonResponse({ error: "A valid email address is required." }, 400);
      }
      if (requestedRole === "super_admin" && actorRole !== "super_admin") {
        return jsonResponse(
          { error: "Forbidden: only a Super Admin can assign the Super Admin role." },
          403
        );
      }

      let createdAuthUser: any = null;
      let mode: "created" | "invited" = "created";

      if (action === "invite-enterprise-user" && !password) {
        mode = "invited";
        const redirectTo = String(body?.redirect_to || "").trim();
        const { data: invData, error: invErr } = await adminSupabase.auth.admin.inviteUserByEmail(
          email,
          {
            data: { full_name: fullName },
            ...(redirectTo ? { redirectTo } : {})
          }
        );
        if (invErr || !invData?.user) {
          return jsonResponse(
            { error: invErr?.message || "Failed to send enterprise invitation." },
            400
          );
        }
        createdAuthUser = invData.user;
      } else {
        if (!password || password.length < 6) {
          return jsonResponse({ error: "Password must be at least 6 characters long." }, 400);
        }
        const { data: createData, error: createErr } = await adminSupabase.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: fullName }
        });
        if (createErr || !createData?.user) {
          return jsonResponse(
            { error: createErr?.message || "Failed to create auth user." },
            400
          );
        }
        createdAuthUser = createData.user;
      }

      await ensureBackendProvisionedUser(adminSupabase, {
        userId: createdAuthUser.id,
        email,
        fullName,
        roleOverride: requestedRole,
        organizationType: orgType,
        orgId,
        organizationName: organizationName || (orgType === "Enterprise" ? `${fullName || email.split("@")[0]} Enterprise` : undefined),
        isActive,
        accountStatus: isActive ? "active" : "suspended",
        apiUsageQuota: quota,
        rpmLimit,
        rpdLimit,
        inTpmLimit,
        outTpmLimit,
        expirationDate,
        invitedBy: action === "invite-enterprise-user" ? actorUser.id : null,
        allowBootstrapAdmin: false
      });

      // Ensure provisioned role/limits overwrite any default DB signup trigger row
      await adminSupabase.from("profiles").update({ role: requestedRole, full_name: fullName || email.split("@")[0] }).eq("id", createdAuthUser.id);
      await adminSupabase
        .from("revos_profiles")
        .update({
          role: requestedRole,
          is_active: isActive,
          account_status: isActive ? "active" : "suspended",
          api_usage_quota: quota,
          rpm_limit: rpmLimit,
          rpd_limit: rpdLimit,
          in_tpm_limit: inTpmLimit,
          out_tpm_limit: outTpmLimit,
          organization_type: orgType,
          expiration_date: expirationDate,
          updated_at: new Date().toISOString()
        })
        .eq("id", createdAuthUser.id);

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        targetUserId: createdAuthUser.id,
        action,
        details: { email, role: requestedRole, orgType, mode }
      });

      return jsonResponse({
        status: mode,
        user_id: createdAuthUser.id,
        email,
        role: requestedRole
      });
    }

    // -------------------------------------------------------------------------
    // 4c. UPDATE IDENTITY / ROLE / LIMITS / ORG MEMBERSHIP / STATUS
    // -------------------------------------------------------------------------
    if (action === "update-identity") {
      const targetId = String(body?.user_id || "").trim();
      if (!targetId) {
        return jsonResponse({ error: "user_id is required." }, 400);
      }

      const { data: targetProfile } = await adminSupabase
        .from("profiles")
        .select("role, email")
        .eq("id", targetId)
        .maybeSingle();

      const currentRole = String(targetProfile?.role || "").toLowerCase();
      const nextRole = sanitizeRole(body?.role, currentRole || "free_user");

      if ((currentRole === "super_admin" || nextRole === "super_admin") && actorRole !== "super_admin") {
        return jsonResponse(
          { error: "Forbidden: only a Super Admin can modify Super Admin authority." },
          403
        );
      }

      const fullName = String(body?.full_name || "").trim();
      const isActive = body?.is_active !== false;
      const requestedStatus = body?.account_status
        ? String(body.account_status)
        : isActive
          ? "active"
          : "suspended";
      const quota = Math.max(1, Math.round(Number(body?.api_usage_quota ?? 100) || 100));
      const rpmLimit = Math.max(0, Math.round(Number(body?.rpm_limit ?? DEFAULT_LIMITS.rpm_limit) || 0));
      const rpdLimit = Math.max(0, Math.round(Number(body?.rpd_limit ?? DEFAULT_LIMITS.rpd_limit) || 0));
      const inTpmLimit = Math.max(0, Math.round(Number(body?.in_tpm_limit ?? DEFAULT_LIMITS.in_tpm_limit) || 0));
      const outTpmLimit = Math.max(0, Math.round(Number(body?.out_tpm_limit ?? DEFAULT_LIMITS.out_tpm_limit) || 0));
      const orgType: "Personal" | "Enterprise" =
        body?.organization_type === "Enterprise" ? "Enterprise" : "Personal";
      const expirationDate = body?.expiration_date ? String(body.expiration_date).slice(0, 10) : null;

      await adminSupabase
        .from("profiles")
        .update({
          full_name: fullName,
          role: nextRole,
          updated_at: new Date().toISOString()
        })
        .eq("id", targetId);

      // Keep auth user metadata full_name aligned cleanly
      await adminSupabase.auth.admin.updateUserById(targetId, {
        user_metadata: { full_name: fullName },
        ban_duration: requestedStatus === "suspended" || requestedStatus === "terminated" ? "876000h" : "none"
      });

      const { data: revosExisting } = await adminSupabase
        .from("revos_profiles")
        .select("org_id")
        .eq("id", targetId)
        .maybeSingle();

      const targetOrgId = body?.org_id || revosExisting?.org_id || null;
      if (targetOrgId) {
        await adminSupabase
          .from("organizations")
          .update({
            org_type: orgType,
            updated_at: new Date().toISOString()
          })
          .eq("id", targetOrgId);
      }

      const { error: revosUpsertErr } = await adminSupabase.from("revos_profiles").upsert(
        {
          id: targetId,
          org_id: targetOrgId,
          role: nextRole,
          is_active: isActive,
          account_status: requestedStatus,
          suspended_at: requestedStatus === "suspended" ? new Date().toISOString() : null,
          api_usage_quota: quota,
          rpm_limit: rpmLimit,
          rpd_limit: rpdLimit,
          in_tpm_limit: inTpmLimit,
          out_tpm_limit: outTpmLimit,
          organization_type: orgType,
          expiration_date: expirationDate,
          updated_at: new Date().toISOString()
        },
        { onConflict: "id" }
      );

      if (revosUpsertErr) {
        return jsonResponse({ error: revosUpsertErr.message }, 400);
      }

      if (body?.entitlement_overrides && typeof body.entitlement_overrides === "object") {
        for (const [featKey, enabled] of Object.entries(body.entitlement_overrides)) {
          await adminSupabase.from("user_entitlements").upsert(
            {
              user_id: targetId,
              feature_key: String(featKey).trim(),
              is_enabled: Boolean(enabled),
              granted_by: actorUser.id,
              updated_at: new Date().toISOString()
            },
            { onConflict: "user_id,feature_key" }
          );
        }
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        targetUserId: targetId,
        action: "update-identity",
        details: {
          role: nextRole,
          is_active: isActive,
          account_status: requestedStatus,
          organization_type: orgType,
          expiration_date: expirationDate
        }
      });

      return jsonResponse({ status: "updated", user_id: targetId });
    }

    // -------------------------------------------------------------------------
    // 4d. USER ACTIVATION / SUSPENSION
    // -------------------------------------------------------------------------
    if (action === "set-account-status") {
      const targetId = String(body?.user_id || "").trim();
      const nextStatus = String(body?.account_status || "").trim();
      const reason = String(body?.reason || "").trim();

      if (!targetId || !["active", "suspended"].includes(nextStatus)) {
        return jsonResponse({ error: "user_id and valid account_status ('active' | 'suspended') are required." }, 400);
      }
      if (targetId === actorUser.id && nextStatus === "suspended") {
        return jsonResponse({ error: "You cannot suspend your own logged-in administrator account." }, 400);
      }

      const isActive = nextStatus === "active";
      await adminSupabase.auth.admin.updateUserById(targetId, {
        ban_duration: isActive ? "none" : "876000h"
      });

      const { error: updErr } = await adminSupabase
        .from("revos_profiles")
        .update({
          is_active: isActive,
          account_status: nextStatus,
          suspended_at: isActive ? null : new Date().toISOString(),
          suspended_reason: isActive ? null : reason || "Suspended by administrator",
          updated_at: new Date().toISOString()
        })
        .eq("id", targetId);

      if (updErr) {
        return jsonResponse({ error: updErr.message }, 400);
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        targetUserId: targetId,
        action: "set-account-status",
        details: { nextStatus, reason }
      });

      return jsonResponse({ status: "ok", user_id: targetId, account_status: nextStatus });
    }

    // -------------------------------------------------------------------------
    // 4e. PERMISSION / FEATURE ENTITLEMENT ASSIGNMENT
    // -------------------------------------------------------------------------
    if (action === "update-user-entitlements") {
      const targetId = String(body?.user_id || "").trim();
      const entitlementsObj = body?.entitlements;
      if (!targetId || !entitlementsObj || typeof entitlementsObj !== "object") {
        return jsonResponse({ error: "user_id and entitlements map are required." }, 400);
      }

      for (const [featureKey, enabled] of Object.entries(entitlementsObj)) {
        await adminSupabase.from("user_entitlements").upsert(
          {
            user_id: targetId,
            feature_key: String(featureKey).trim(),
            is_enabled: Boolean(enabled),
            granted_by: actorUser.id,
            updated_at: new Date().toISOString()
          },
          { onConflict: "user_id,feature_key" }
        );
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        targetUserId: targetId,
        action: "update-user-entitlements",
        details: { entitlements: entitlementsObj }
      });

      return jsonResponse({ status: "ok", user_id: targetId });
    }

    // -------------------------------------------------------------------------
    // 4f. ACCOUNT TERMINATION (Permanent or scheduled purge)
    // -------------------------------------------------------------------------
    if (action === "terminate-identity") {
      const targetId = String(body?.user_id || "").trim();
      const immediateErase = body?.immediate !== false;

      if (!targetId) {
        return jsonResponse({ error: "user_id is required." }, 400);
      }
      if (targetId === actorUser.id) {
        return jsonResponse(
          { error: "Protection Mechanism Bypass Denied: You cannot terminate your own logged-in identity." },
          403
        );
      }

      const { data: targetProfile } = await adminSupabase
        .from("profiles")
        .select("role, email")
        .eq("id", targetId)
        .maybeSingle();

      if (String(targetProfile?.role || "").toLowerCase() === "super_admin" && actorRole !== "super_admin") {
        return jsonResponse(
          { error: "Forbidden: only a Super Admin can terminate another Super Admin." },
          403
        );
      }

      await recordAuthAudit(adminSupabase, {
        actorUserId: actorUser.id,
        targetUserId: targetId,
        action: "terminate-identity",
        details: { email: targetProfile?.email || null, immediateErase }
      });

      if (immediateErase) {
        await adminSupabase.from("revos_profiles").delete().eq("id", targetId);
        await adminSupabase.from("profiles").delete().eq("id", targetId);
        await adminSupabase.auth.admin.deleteUser(targetId);
      } else {
        const scheduledPurgeAt = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
        await adminSupabase.auth.admin.updateUserById(targetId, { ban_duration: "876000h" });
        await adminSupabase
          .from("revos_profiles")
          .update({
            is_active: false,
            account_status: "terminated",
            terminated_at: new Date().toISOString(),
            deleted_scheduled_at: scheduledPurgeAt,
            updated_at: new Date().toISOString()
          })
          .eq("id", targetId);
      }

      return jsonResponse({ status: "terminated", user_id: targetId, immediate: immediateErase });
    }

    // -------------------------------------------------------------------------
    // 4g. SCHEDULED LIFECYCLE MAINTENANCE TRIGGER
    // -------------------------------------------------------------------------
    if (action === "run-lifecycle-maintenance") {
      const [{ data: expiredCount }, { data: purgedCount }] = await Promise.all([
        adminSupabase.rpc("process_expired_revos_accounts"),
        adminSupabase.rpc("purge_terminated_revos_accounts")
      ]);
      return jsonResponse({
        status: "ok",
        expired_accounts_updated: expiredCount ?? 0,
        purged_accounts_deleted: purgedCount ?? 0
      });
    }

    return jsonResponse({ error: `Unsupported action: ${action}` }, 400);
  } catch (err: any) {
    return jsonResponse(
      { error: err?.message || "Unexpected backend authentication service error." },
      500
    );
  }
});
