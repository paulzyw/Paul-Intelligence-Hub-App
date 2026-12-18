import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });

const getEnv = (key: string): string => {
  try {
    return Deno.env.get(key) || "";
  } catch {
    return "";
  }
};

const V1_ROLE_FALLBACK_PERMISSIONS: Record<string, string[]> = {
  org_owner: [
    "organization.view",
    "organization.update",
    "organization.suspend",
    "organization.close",
    "membership.view",
    "membership.invite",
    "membership.update",
    "membership.suspend",
    "membership.deactivate",
    "membership.assign_role",
    "membership.assign_unit",
    "organization_unit.view",
    "organization_unit.create",
    "organization_unit.update",
    "organization_unit.move",
    "organization_unit.archive",
    "organization_unit.assign_manager",
    "reporting.view",
    "reporting.assign_manager",
    "reporting.update",
    "subscription.view",
    "license.view",
    "license.allocate",
    "license.revoke",
    "audit.view",
    "revenue_record.view",
    "revenue_record.create",
    "revenue_record.update_owned",
    "revenue_record.update_all",
    "revenue_record.reassign",
    "revenue_record.delete_owned",
    "revenue_record.delete_all",
    "revenue_record.share",
    "engine.gtmos.access",
    "engine.lead_qualification.access",
    "engine.pipeline_assessment.access",
    "engine.revenue_intelligence.access"
  ],
  org_admin: [
    "organization.view",
    "organization.update",
    "organization.suspend",
    "membership.view",
    "membership.invite",
    "membership.update",
    "membership.suspend",
    "membership.deactivate",
    "membership.assign_role",
    "membership.assign_unit",
    "organization_unit.view",
    "organization_unit.create",
    "organization_unit.update",
    "organization_unit.move",
    "organization_unit.archive",
    "organization_unit.assign_manager",
    "reporting.view",
    "reporting.assign_manager",
    "reporting.update",
    "subscription.view",
    "license.view",
    "license.allocate",
    "license.revoke",
    "audit.view",
    "revenue_record.view",
    "revenue_record.create",
    "revenue_record.update_owned",
    "revenue_record.update_all",
    "revenue_record.reassign",
    "revenue_record.delete_owned",
    "revenue_record.delete_all",
    "revenue_record.share",
    "engine.gtmos.access",
    "engine.lead_qualification.access",
    "engine.pipeline_assessment.access",
    "engine.revenue_intelligence.access"
  ],
  dept_admin: [
    "organization.view",
    "membership.view",
    "membership.invite",
    "membership.update",
    "membership.assign_unit",
    "organization_unit.view",
    "organization_unit.create",
    "organization_unit.update",
    "organization_unit.move",
    "organization_unit.assign_manager",
    "reporting.view",
    "reporting.assign_manager",
    "reporting.update",
    "license.view",
    "revenue_record.view",
    "revenue_record.create",
    "revenue_record.update_owned",
    "revenue_record.reassign",
    "revenue_record.delete_owned",
    "revenue_record.share",
    "engine.gtmos.access",
    "engine.lead_qualification.access",
    "engine.pipeline_assessment.access",
    "engine.revenue_intelligence.access"
  ],
  manager: [
    "organization.view",
    "membership.view",
    "organization_unit.view",
    "reporting.view",
    "subscription.view",
    "revenue_record.view",
    "revenue_record.create",
    "revenue_record.update_owned",
    "revenue_record.reassign",
    "revenue_record.delete_owned",
    "revenue_record.share",
    "engine.gtmos.access",
    "engine.lead_qualification.access",
    "engine.pipeline_assessment.access",
    "engine.revenue_intelligence.access"
  ],
  member: [
    "organization.view",
    "organization_unit.view",
    "subscription.view",
    "revenue_record.view",
    "revenue_record.create",
    "revenue_record.update_owned",
    "revenue_record.delete_owned",
    "revenue_record.share",
    "engine.gtmos.access",
    "engine.lead_qualification.access",
    "engine.pipeline_assessment.access",
    "engine.revenue_intelligence.access"
  ]
};

const VALID_UNIT_TYPES = new Set(["business_unit", "department", "team", "division", "region"]);
const VALID_V1_ROLES = new Set(["org_owner", "org_admin", "dept_admin", "manager", "member"]);

const sha256Hex = async (input: string): Promise<string> => {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};

const extractBearerToken = (req: Request): string => {
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  return authHeader.replace(/^Bearer\s+/i, "").trim();
};

const authenticateCaller = async (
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

const recordOrgAudit = async (
  adminSupabase: any,
  entry: {
    organizationId: string;
    actorUserId: string;
    actorMembershipId?: string | null;
    eventType: string;
    resourceType: string;
    resourceId?: string | null;
    beforeData?: Record<string, unknown>;
    afterData?: Record<string, unknown>;
    metadata?: Record<string, unknown>;
  }
) => {
  try {
    await adminSupabase.from("organization_audit_events").insert({
      organization_id: entry.organizationId,
      actor_user_id: entry.actorUserId,
      actor_membership_id: entry.actorMembershipId || null,
      event_type: entry.eventType,
      resource_type: entry.resourceType,
      resource_id: entry.resourceId || null,
      before_data: entry.beforeData || {},
      after_data: entry.afterData || {},
      metadata: entry.metadata || {}
    });
  } catch {
    // Non-fatal in minimal mock harnesses
  }
};

const resolveRolePermissionsForMembership = async (
  adminSupabase: any,
  organizationId: string,
  membership: any
): Promise<{ roleKeys: string[]; permissions: string[]; effectiveScope: string }> => {
  let roleKeys: string[] = [];
  const permSet = new Set<string>();

  const { data: assignments } = await adminSupabase
    .from("membership_role_assignments")
    .select("role_id")
    .eq("organization_id", organizationId)
    .eq("membership_id", membership.id);

  const roleIds = (assignments || []).map((a: any) => a.role_id).filter(Boolean);
  if (roleIds.length > 0) {
    const [{ data: roleRows }, { data: rolePermRows }, { data: permCatalog }] = await Promise.all([
      adminSupabase.from("organization_roles").select("id, role_key").in("id", roleIds),
      adminSupabase.from("organization_role_permissions").select("role_id, permission_id").in("role_id", roleIds),
      adminSupabase.from("permissions").select("id, permission_key")
    ]);
    roleKeys = (roleRows || []).map((r: any) => String(r.role_key));
    const permById = new Map<string, string>((permCatalog || []).map((p: any) => [p.id, String(p.permission_key)]));
    for (const rp of rolePermRows || []) {
      const key = permById.get(rp.permission_id);
      if (key) permSet.add(key);
    }
  }

  if (roleKeys.length === 0) {
    if (membership.membership_role === "owner") roleKeys = ["org_owner"];
    else if (membership.membership_role === "admin") roleKeys = ["org_admin"];
    else roleKeys = ["member"];
  }

  // Merge catalog/fallback permissions for assigned role keys
  if (permSet.size === 0) {
    for (const rk of roleKeys) {
      for (const p of V1_ROLE_FALLBACK_PERMISSIONS[rk] || []) {
        permSet.add(p);
      }
    }
  }

  const effectiveScope = roleKeys.some((k) => k === "org_owner" || k === "org_admin")
    ? "organization"
    : roleKeys.includes("dept_admin")
      ? "department"
      : roleKeys.includes("manager")
        ? "hierarchical_descendants"
        : "personal";

  return {
    roleKeys,
    permissions: Array.from(permSet),
    effectiveScope
  };
};

interface OrgCallerContext {
  ok: boolean;
  status: number;
  error?: string;
  code?: string;
  org?: any;
  membership?: any;
  roleKeys: string[];
  permissions: Set<string>;
  effectiveScope: string;
}

const authorizeOrgCaller = async (
  adminSupabase: any,
  organizationId: string,
  userId: string,
  requiredPermission?: string | string[],
  options: { allowInactiveOrg?: boolean } = {}
): Promise<OrgCallerContext> => {
  if (!organizationId) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      error: "organization_id is required.",
      roleKeys: [],
      permissions: new Set(),
      effectiveScope: "personal"
    };
  }

  const [{ data: org }, { data: membership }] = await Promise.all([
    adminSupabase.from("organizations").select("*").eq("id", organizationId).maybeSingle(),
    adminSupabase
      .from("organization_memberships")
      .select("*")
      .eq("organization_id", organizationId)
      .eq("user_id", userId)
      .neq("status", "removed")
      .maybeSingle()
  ]);

  if (!org) {
    return {
      ok: false,
      status: 404,
      code: "RESOURCE_NOT_FOUND",
      error: "Organization not found.",
      roleKeys: [],
      permissions: new Set(),
      effectiveScope: "personal"
    };
  }

  // Strict per-organization boundary: non-members (including platform admins) cannot enter tenant workspace
  if (!membership || membership.status !== "active") {
    return {
      ok: false,
      status: 403,
      code: "ORGANIZATION_ACCESS_DENIED",
      error: "Forbidden: an active organization membership is required for this workspace.",
      roleKeys: [],
      permissions: new Set(),
      effectiveScope: "personal"
    };
  }

  if (!options.allowInactiveOrg && ["closed", "terminated"].includes(String(org.status || ""))) {
    return {
      ok: false,
      status: 403,
      code: "ORGANIZATION_CLOSED",
      error: "This organization workspace has been closed or terminated.",
      roleKeys: [],
      permissions: new Set(),
      effectiveScope: "personal"
    };
  }

  const resolved = await resolveRolePermissionsForMembership(adminSupabase, organizationId, membership);
  const permSet = new Set<string>(resolved.permissions);

  if (requiredPermission) {
    const reqList = Array.isArray(requiredPermission) ? requiredPermission : [requiredPermission];
    const hasAny = reqList.some((p) => permSet.has(p));
    if (!hasAny) {
      return {
        ok: false,
        status: 403,
        code: "PERMISSION_DENIED",
        error: `Forbidden: missing required permission (${reqList.join(" or ")}).`,
        org,
        membership,
        roleKeys: resolved.roleKeys,
        permissions: permSet,
        effectiveScope: resolved.effectiveScope
      };
    }
  }

  return {
    ok: true,
    status: 200,
    org,
    membership,
    roleKeys: resolved.roleKeys,
    permissions: permSet,
    effectiveScope: resolved.effectiveScope
  };
};

// Pure TS unit closure builder (matches SQL RPC for local/mock resilience)
const computeUnitSubtreeSet = (units: any[], rootUnitId: string): Set<string> => {
  const childrenByParent = new Map<string, string[]>();
  for (const u of units) {
    if (u.parent_unit_id) {
      const arr = childrenByParent.get(u.parent_unit_id) || [];
      arr.push(u.id);
      childrenByParent.set(u.parent_unit_id, arr);
    }
  }
  const visited = new Set<string>([rootUnitId]);
  const queue = [rootUnitId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const childId of childrenByParent.get(cur) || []) {
      if (!visited.has(childId)) {
        visited.add(childId);
        queue.push(childId);
      }
    }
  }
  return visited;
};

const rebuildOrgUnitClosureTs = async (adminSupabase: any, organizationId: string) => {
  const { data: units } = await adminSupabase
    .from("organization_units")
    .select("id, parent_unit_id")
    .eq("organization_id", organizationId);

  const unitList = units || [];
  const childrenByParent = new Map<string, string[]>();
  for (const u of unitList) {
    if (u.parent_unit_id) {
      const list = childrenByParent.get(u.parent_unit_id) || [];
      list.push(u.id);
      childrenByParent.set(u.parent_unit_id, list);
    }
  }

  await adminSupabase.from("organization_unit_closure").delete().eq("organization_id", organizationId);

  const rows: Array<{ organization_id: string; ancestor_unit_id: string; descendant_unit_id: string; depth: number }> = [];
  for (const anc of unitList) {
    const queue: Array<{ id: string; depth: number }> = [{ id: anc.id, depth: 0 }];
    const seen = new Set<string>([anc.id]);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      rows.push({
        organization_id: organizationId,
        ancestor_unit_id: anc.id,
        descendant_unit_id: cur.id,
        depth: cur.depth
      });
      for (const childId of childrenByParent.get(cur.id) || []) {
        if (!seen.has(childId)) {
          seen.add(childId);
          queue.push({ id: childId, depth: cur.depth + 1 });
        }
      }
    }
  }
  if (rows.length > 0) {
    await adminSupabase.from("organization_unit_closure").insert(rows);
  }
};

const rebuildReportingClosureTs = async (adminSupabase: any, organizationId: string) => {
  const [{ data: memberships }, { data: rels }] = await Promise.all([
    adminSupabase
      .from("organization_memberships")
      .select("id, status")
      .eq("organization_id", organizationId)
      .in("status", ["active", "invited"]),
    adminSupabase
      .from("membership_reporting_relationships")
      .select("membership_id, manager_membership_id")
      .eq("organization_id", organizationId)
  ]);

  const memIds = new Set<string>((memberships || []).map((m: any) => m.id));
  const reportsByMgr = new Map<string, string[]>();
  for (const rel of rels || []) {
    if (!memIds.has(rel.membership_id) || !memIds.has(rel.manager_membership_id)) continue;
    const list = reportsByMgr.get(rel.manager_membership_id) || [];
    list.push(rel.membership_id);
    reportsByMgr.set(rel.manager_membership_id, list);
  }

  await adminSupabase.from("membership_reporting_closure").delete().eq("organization_id", organizationId);

  const rows: Array<{
    organization_id: string;
    ancestor_membership_id: string;
    descendant_membership_id: string;
    depth: number;
  }> = [];

  for (const ancId of memIds) {
    const queue: Array<{ id: string; depth: number }> = [{ id: ancId, depth: 0 }];
    const seen = new Set<string>([ancId]);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      rows.push({
        organization_id: organizationId,
        ancestor_membership_id: ancId,
        descendant_membership_id: cur.id,
        depth: cur.depth
      });
      for (const subId of reportsByMgr.get(cur.id) || []) {
        if (!seen.has(subId)) {
          seen.add(subId);
          queue.push({ id: subId, depth: cur.depth + 1 });
        }
      }
    }
  }

  if (rows.length > 0) {
    await adminSupabase.from("membership_reporting_closure").insert(rows);
  }
};

const resolveDeptAdminAllowedUnits = (callerCtx: OrgCallerContext, allUnits: any[]): Set<string> | null => {
  const isOrgWide = callerCtx.roleKeys.some((k) => k === "org_owner" || k === "org_admin");
  if (isOrgWide) return null; // null = unrestricted across organization
  const allowed = new Set<string>();
  const myMemId = callerCtx.membership?.id;
  for (const u of allUnits) {
    if (u.manager_membership_id === myMemId || u.id === callerCtx.membership?.organizational_unit_id) {
      for (const subId of computeUnitSubtreeSet(allUnits, u.id)) {
        allowed.add(subId);
      }
    }
  }
  return allowed;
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
      return jsonResponse({ error: "Backend UOAM service misconfigured." }, 500);
    }

    const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const caller = await authenticateCaller(req, adminSupabase, anonKey);
    if (!caller.ok || !caller.user) {
      return jsonResponse({ error: caller.error || "Unauthorized", code: "UNAUTHORIZED" }, caller.status);
    }
    const actorUser = caller.user;

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "").trim();
    const organizationId = String(body?.organization_id || "").trim();

    // =========================================================================
    // 1. SELF-SERVICE INVITATION LISTING & ACCEPTANCE (User's verified email)
    // =========================================================================
    if (action === "list-my-pending-invitations") {
      const userEmail = String(actorUser.email || "").trim().toLowerCase();
      if (!userEmail) {
        return jsonResponse({ status: "ok", invitations: [] });
      }
      const { data: invites } = await adminSupabase
        .from("organization_invitations")
        .select("id, organization_id, email, role_key, organizational_unit_id, job_title, status, expires_at, created_at")
        .eq("status", "pending");

      const nowMs = Date.now();
      const matching = (invites || []).filter(
        (inv: any) =>
          String(inv.email || "").trim().toLowerCase() === userEmail &&
          (!inv.expires_at || new Date(inv.expires_at).getTime() > nowMs)
      );

      const orgIds = Array.from(new Set(matching.map((m: any) => m.organization_id).filter(Boolean)));
      const { data: orgs } =
        orgIds.length > 0
          ? await adminSupabase.from("organizations").select("id, name, org_type, status").in("id", orgIds)
          : { data: [] };
      const orgMap = new Map<string, any>((orgs || []).map((o: any) => [o.id, o]));

      return jsonResponse({
        status: "ok",
        invitations: matching.map((inv: any) => ({
          ...inv,
          organization: orgMap.get(inv.organization_id) || null
        }))
      });
    }

    if (action === "accept-organization-invitation") {
      const invitationId = String(body?.invitation_id || "").trim();
      const rawToken = String(body?.invite_token || "").trim();
      if (!invitationId && !rawToken) {
        return jsonResponse(
          { error: "invitation_id or invite_token is required.", code: "VALIDATION_ERROR" },
          400
        );
      }

      let invitation: any = null;
      if (rawToken) {
        const tokenHash = await sha256Hex(rawToken);
        const { data } = await adminSupabase
          .from("organization_invitations")
          .select("*")
          .eq("token_hash", tokenHash)
          .maybeSingle();
        invitation = data;
      } else {
        const { data } = await adminSupabase
          .from("organization_invitations")
          .select("*")
          .eq("id", invitationId)
          .maybeSingle();
        invitation = data;
      }

      if (!invitation) {
        return jsonResponse({ error: "Invitation not found.", code: "RESOURCE_NOT_FOUND" }, 404);
      }
      if (invitation.status !== "pending") {
        return jsonResponse(
          { error: `Invitation is no longer pending (status: ${invitation.status}).`, code: "INVITATION_INVALID" },
          409
        );
      }
      if (invitation.expires_at && new Date(invitation.expires_at).getTime() < Date.now()) {
        await adminSupabase
          .from("organization_invitations")
          .update({ status: "expired", updated_at: new Date().toISOString() })
          .eq("id", invitation.id);
        return jsonResponse({ error: "Invitation has expired.", code: "INVITATION_EXPIRED" }, 410);
      }

      const callerEmail = String(actorUser.email || "").trim().toLowerCase();
      if (!callerEmail || callerEmail !== String(invitation.email || "").trim().toLowerCase()) {
        return jsonResponse(
          { error: "Forbidden: this invitation belongs to a different email address.", code: "INVITATION_EMAIL_MISMATCH" },
          403
        );
      }

      // Ensure global profile & revos_profile exist without overwriting existing identity/orgs
      const { data: existingProfile } = await adminSupabase
        .from("profiles")
        .select("id")
        .eq("id", actorUser.id)
        .maybeSingle();
      if (!existingProfile) {
        await adminSupabase.from("profiles").insert({
          id: actorUser.id,
          email: callerEmail,
          full_name: String(actorUser.user_metadata?.full_name || callerEmail.split("@")[0]),
          role: "enterprise_user"
        });
      }

      const { data: existingRp } = await adminSupabase
        .from("revos_profiles")
        .select("id, org_id")
        .eq("id", actorUser.id)
        .maybeSingle();
      if (!existingRp) {
        await adminSupabase.from("revos_profiles").insert({
          id: actorUser.id,
          org_id: invitation.organization_id,
          role: "enterprise_user",
          is_active: true,
          account_status: "active",
          organization_type: "Enterprise"
        });
      } else if (!existingRp.org_id) {
        await adminSupabase
          .from("revos_profiles")
          .update({ org_id: invitation.organization_id, updated_at: new Date().toISOString() })
          .eq("id", actorUser.id);
      }

      const roleKey = VALID_V1_ROLES.has(String(invitation.role_key || ""))
        ? String(invitation.role_key)
        : "member";
      const legacyMemRole = roleKey === "org_owner" ? "owner" : roleKey === "org_admin" ? "admin" : "member";

      const { data: membership, error: memErr } = await adminSupabase
        .from("organization_memberships")
        .upsert(
          {
            organization_id: invitation.organization_id,
            user_id: actorUser.id,
            membership_role: legacyMemRole,
            status: "active",
            organizational_unit_id: invitation.organizational_unit_id || null,
            job_title: invitation.job_title || null,
            invited_by: invitation.invited_by || null,
            joined_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          },
          { onConflict: "organization_id,user_id" }
        )
        .select("*")
        .single();

      if (memErr || !membership?.id) {
        return jsonResponse({ error: memErr?.message || "Failed to activate organization membership." }, 400);
      }

      // Assign role template
      const { data: sysRole } = await adminSupabase
        .from("organization_roles")
        .select("id")
        .is("organization_id", null)
        .eq("role_key", roleKey)
        .maybeSingle();

      if (sysRole?.id) {
        await adminSupabase.from("membership_role_assignments").upsert(
          {
            organization_id: invitation.organization_id,
            membership_id: membership.id,
            role_id: sysRole.id,
            assigned_by_membership_id: invitation.invited_by_membership_id || null
          },
          { onConflict: "organization_id,membership_id,role_id" }
        );
      }

      // Optional reporting manager link + closure seed
      if (invitation.manager_membership_id && invitation.manager_membership_id !== membership.id) {
        const rpcRes = await adminSupabase.rpc("uoam_set_reporting_manager", {
          p_organization_id: invitation.organization_id,
          p_membership_id: membership.id,
          p_manager_membership_id: invitation.manager_membership_id
        });
        if (rpcRes?.error) {
          await adminSupabase.from("membership_reporting_relationships").upsert(
            {
              organization_id: invitation.organization_id,
              membership_id: membership.id,
              manager_membership_id: invitation.manager_membership_id,
              updated_at: new Date().toISOString()
            },
            { onConflict: "organization_id,membership_id" }
          );
          await rebuildReportingClosureTs(adminSupabase, invitation.organization_id);
        }
      } else {
        await adminSupabase.from("membership_reporting_closure").upsert(
          {
            organization_id: invitation.organization_id,
            ancestor_membership_id: membership.id,
            descendant_membership_id: membership.id,
            depth: 0
          },
          { onConflict: "organization_id,ancestor_membership_id,descendant_membership_id" }
        );
      }

      // Optional automatic seat license allocation if reserved on invite and seats remain
      let licenseAllocated = false;
      if (invitation.allocate_seat_license) {
        const [{ data: sub }, { data: existingAllocs }] = await Promise.all([
          adminSupabase
            .from("organization_subscriptions")
            .select("purchased_licenses")
            .eq("organization_id", invitation.organization_id)
            .maybeSingle(),
          adminSupabase
            .from("membership_license_allocations")
            .select("id, status")
            .eq("organization_id", invitation.organization_id)
            .eq("status", "active")
        ]);
        const purchased = Number(sub?.purchased_licenses ?? 0);
        if ((existingAllocs || []).length < purchased) {
          const { error: licErr } = await adminSupabase.from("membership_license_allocations").upsert(
            {
              organization_id: invitation.organization_id,
              membership_id: membership.id,
              license_type: "revos_seat",
              status: "active",
              allocated_by: invitation.invited_by || actorUser.id,
              allocated_at: new Date().toISOString(),
              revoked_at: null
            },
            { onConflict: "organization_id,membership_id,license_type" }
          );
          if (!licErr) licenseAllocated = true;
        }
      }

      await adminSupabase
        .from("organization_invitations")
        .update({
          status: "accepted",
          accepted_by_user_id: actorUser.id,
          accepted_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq("id", invitation.id);

      await recordOrgAudit(adminSupabase, {
        organizationId: invitation.organization_id,
        actorUserId: actorUser.id,
        actorMembershipId: membership.id,
        eventType: "membership.invitation_accepted",
        resourceType: "organization_membership",
        resourceId: membership.id,
        afterData: {
          email: callerEmail,
          role_key: roleKey,
          organizational_unit_id: invitation.organizational_unit_id || null,
          license_allocated: licenseAllocated
        }
      });

      return jsonResponse({
        status: "accepted",
        organization_id: invitation.organization_id,
        membership,
        role_key: roleKey,
        license_allocated: licenseAllocated
      });
    }

    // =========================================================================
    // 2. ORGANIZATION DETAILS & LIFECYCLE
    // =========================================================================
    if (action === "get-organization-details") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, "organization.view", {
        allowInactiveOrg: true
      });
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const [{ data: sub }, { data: engRows }, { data: mems }, { data: units }] = await Promise.all([
        adminSupabase
          .from("organization_subscriptions")
          .select("*")
          .eq("organization_id", organizationId)
          .maybeSingle(),
        adminSupabase
          .from("organization_engine_entitlements")
          .select("engine_key, is_enabled")
          .eq("organization_id", organizationId),
        adminSupabase
          .from("organization_memberships")
          .select("id, status")
          .eq("organization_id", organizationId)
          .neq("status", "removed"),
        adminSupabase
          .from("organization_units")
          .select("id, status")
          .eq("organization_id", organizationId)
      ]);

      return jsonResponse({
        status: "ok",
        organization: ctx.org,
        subscription: sub || null,
        engine_entitlements: engRows || [],
        active_member_count: (mems || []).filter((m: any) => m.status === "active").length,
        total_member_count: (mems || []).length,
        active_unit_count: (units || []).filter((u: any) => u.status === "active").length,
        my_membership: ctx.membership,
        my_role_keys: ctx.roleKeys,
        my_permissions: Array.from(ctx.permissions),
        effective_data_scope: ctx.effectiveScope
      });
    }

    if (action === "update-organization-details") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, "organization.update");
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const nextName = body?.name !== undefined ? String(body.name || "").trim() : ctx.org.name;
      if (!nextName) {
        return jsonResponse({ error: "Organization name cannot be empty.", code: "VALIDATION_ERROR" }, 400);
      }

      const patch: Record<string, unknown> = {
        name: nextName,
        updated_at: new Date().toISOString()
      };
      for (const field of ["industry", "country", "region", "description", "website", "logo_url"] as const) {
        if (body?.[field] !== undefined) {
          patch[field] = body[field] === null ? null : String(body[field]).trim() || null;
        }
      }

      const { data: updatedOrg, error: updErr } = await adminSupabase
        .from("organizations")
        .update(patch)
        .eq("id", organizationId)
        .select("*")
        .single();

      if (updErr) return jsonResponse({ error: updErr.message }, 400);

      await recordOrgAudit(adminSupabase, {
        organizationId,
        actorUserId: actorUser.id,
        actorMembershipId: ctx.membership.id,
        eventType: "organization.updated",
        resourceType: "organization",
        resourceId: organizationId,
        beforeData: { name: ctx.org.name, industry: ctx.org.industry, region: ctx.org.region },
        afterData: patch
      });

      return jsonResponse({ status: "updated", organization: updatedOrg });
    }

    if (action === "set-organization-lifecycle-status") {
      const targetStatus = String(body?.status || "").trim();
      if (!["active", "suspended", "closed"].includes(targetStatus)) {
        return jsonResponse(
          { error: "status must be active, suspended, or closed.", code: "VALIDATION_ERROR" },
          400
        );
      }
      const reqPerm = targetStatus === "closed" ? "organization.close" : "organization.suspend";
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, reqPerm, {
        allowInactiveOrg: true
      });
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const { data: updatedOrg, error: updErr } = await adminSupabase
        .from("organizations")
        .update({ status: targetStatus, updated_at: new Date().toISOString() })
        .eq("id", organizationId)
        .select("*")
        .single();

      if (updErr) return jsonResponse({ error: updErr.message }, 400);

      await recordOrgAudit(adminSupabase, {
        organizationId,
        actorUserId: actorUser.id,
        actorMembershipId: ctx.membership.id,
        eventType: `organization.${targetStatus}`,
        resourceType: "organization",
        resourceId: organizationId,
        beforeData: { status: ctx.org.status },
        afterData: { status: targetStatus }
      });

      return jsonResponse({ status: "updated", organization: updatedOrg });
    }

    // =========================================================================
    // 3. MEMBERSHIP MANAGEMENT & OWNERSHIP TRANSFER
    // =========================================================================
    if (action === "list-organization-members") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, "membership.view");
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const statusFilter = body?.status ? String(body.status).trim() : null;
      const unitFilter = body?.unit_id ? String(body.unit_id).trim() : null;
      const search = String(body?.search || "").trim().toLowerCase();
      const page = Math.max(1, Math.round(Number(body?.page ?? 1) || 1));
      const pageSize = Math.min(200, Math.max(1, Math.round(Number(body?.page_size ?? 50) || 50)));

      const [
        { data: memberships },
        { data: units },
        { data: roleAssignments },
        { data: orgRoles },
        { data: reportingRels },
        { data: licenses }
      ] = await Promise.all([
        adminSupabase
          .from("organization_memberships")
          .select("*")
          .eq("organization_id", organizationId)
          .neq("status", "removed"),
        adminSupabase
          .from("organization_units")
          .select("id, name, unit_type, parent_unit_id, manager_membership_id")
          .eq("organization_id", organizationId),
        adminSupabase
          .from("membership_role_assignments")
          .select("membership_id, role_id")
          .eq("organization_id", organizationId),
        adminSupabase.from("organization_roles").select("id, role_key, role_name"),
        adminSupabase
          .from("membership_reporting_relationships")
          .select("membership_id, manager_membership_id")
          .eq("organization_id", organizationId),
        adminSupabase
          .from("membership_license_allocations")
          .select("membership_id, status, license_type")
          .eq("organization_id", organizationId)
      ]);

      const userIds = Array.from(new Set((memberships || []).map((m: any) => m.user_id).filter(Boolean)));
      const { data: profs } =
        userIds.length > 0
          ? await adminSupabase.from("profiles").select("id, email, full_name").in("id", userIds)
          : { data: [] };

      const profById = new Map<string, any>((profs || []).map((p: any) => [p.id, p]));
      const unitById = new Map<string, any>((units || []).map((u: any) => [u.id, u]));
      const roleById = new Map<string, any>((orgRoles || []).map((r: any) => [r.id, r]));
      const rolesByMem = new Map<string, string[]>();
      for (const ra of roleAssignments || []) {
        const rk = roleById.get(ra.role_id)?.role_key;
        if (!rk) continue;
        const arr = rolesByMem.get(ra.membership_id) || [];
        arr.push(rk);
        rolesByMem.set(ra.membership_id, arr);
      }
      const mgrByMem = new Map<string, string>(
        (reportingRels || []).map((r: any) => [r.membership_id, r.manager_membership_id])
      );
      const licByMem = new Map<string, any>((licenses || []).map((l: any) => [l.membership_id, l]));

      // Dept Admins see only members inside their authorized unit subtree unless org_owner / org_admin
      const allowedUnits = resolveDeptAdminAllowedUnits(ctx, units || []);

      let enriched = (memberships || []).map((m: any) => {
        const prof = profById.get(m.user_id);
        const unit = m.organizational_unit_id ? unitById.get(m.organizational_unit_id) || null : null;
        const assignedRoles = rolesByMem.get(m.id);
        const roleKeys =
          assignedRoles && assignedRoles.length > 0
            ? assignedRoles
            : [m.membership_role === "owner" ? "org_owner" : m.membership_role === "admin" ? "org_admin" : "member"];
        return {
          ...m,
          email: prof?.email || null,
          full_name: prof?.full_name || null,
          organizational_unit_name: unit?.name || null,
          role_keys: roleKeys,
          manager_membership_id: mgrByMem.get(m.id) || null,
          license_allocation: licByMem.get(m.id) || null
        };
      });

      if (allowedUnits !== null) {
        enriched = enriched.filter(
          (m: any) => m.id === ctx.membership.id || (m.organizational_unit_id && allowedUnits.has(m.organizational_unit_id))
        );
      }
      if (statusFilter) {
        enriched = enriched.filter((m: any) => m.status === statusFilter);
      }
      if (unitFilter) {
        enriched = enriched.filter((m: any) => m.organizational_unit_id === unitFilter);
      }
      if (search) {
        enriched = enriched.filter(
          (m: any) =>
            String(m.email || "").toLowerCase().includes(search) ||
            String(m.full_name || "").toLowerCase().includes(search) ||
            String(m.job_title || "").toLowerCase().includes(search)
        );
      }

      const total = enriched.length;
      const offset = (page - 1) * pageSize;
      const paged = enriched.slice(offset, offset + pageSize);

      return jsonResponse({
        status: "ok",
        members: paged,
        pagination: { page, page_size: pageSize, total }
      });
    }

    if (action === "update-organization-member") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, [
        "membership.update",
        "membership.assign_unit"
      ]);
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const targetMembershipId = String(body?.membership_id || "").trim();
      if (!targetMembershipId) {
        return jsonResponse({ error: "membership_id is required.", code: "VALIDATION_ERROR" }, 400);
      }

      const { data: targetMem } = await adminSupabase
        .from("organization_memberships")
        .select("*")
        .eq("id", targetMembershipId)
        .eq("organization_id", organizationId)
        .maybeSingle();

      if (!targetMem) {
        return jsonResponse({ error: "Membership not found in this organization.", code: "RESOURCE_NOT_FOUND" }, 404);
      }

      const nextUnitId =
        body?.organizational_unit_id !== undefined
          ? body.organizational_unit_id
            ? String(body.organizational_unit_id).trim()
            : null
          : targetMem.organizational_unit_id;

      if (body?.organizational_unit_id !== undefined && nextUnitId !== targetMem.organizational_unit_id) {
        if (!ctx.permissions.has("membership.assign_unit")) {
          return jsonResponse(
            { error: "Forbidden: missing membership.assign_unit permission.", code: "PERMISSION_DENIED" },
            403
          );
        }
        if (nextUnitId) {
          const { data: unit } = await adminSupabase
            .from("organization_units")
            .select("id, organization_id, status")
            .eq("id", nextUnitId)
            .maybeSingle();
          if (!unit || unit.organization_id !== organizationId) {
            return jsonResponse(
              { error: "Organizational unit does not belong to this organization.", code: "CROSS_ORGANIZATION_OPERATION" },
              403
            );
          }
          if (unit.status === "archived") {
            return jsonResponse(
              { error: "Cannot assign member to an archived organizational unit.", code: "VALIDATION_ERROR" },
              400
            );
          }
        }
        const { data: allUnits } = await adminSupabase
          .from("organization_units")
          .select("id, manager_membership_id, parent_unit_id")
          .eq("organization_id", organizationId);
        const allowedUnits = resolveDeptAdminAllowedUnits(ctx, allUnits || []);
        if (allowedUnits !== null) {
          if ((nextUnitId && !allowedUnits.has(nextUnitId)) || (targetMem.organizational_unit_id && !allowedUnits.has(targetMem.organizational_unit_id))) {
            return jsonResponse(
              { error: "Forbidden: unit assignment is outside your managed department scope.", code: "SCOPE_DENIED" },
              403
            );
          }
        }
      }

      const patch: Record<string, unknown> = {
        organizational_unit_id: nextUnitId,
        updated_at: new Date().toISOString()
      };
      if (body?.job_title !== undefined) {
        patch.job_title = body.job_title === null ? null : String(body.job_title).trim() || null;
      }

      const { data: updatedMem, error: updErr } = await adminSupabase
        .from("organization_memberships")
        .update(patch)
        .eq("id", targetMembershipId)
        .eq("organization_id", organizationId)
        .select("*")
        .single();

      if (updErr) return jsonResponse({ error: updErr.message }, 400);

      await recordOrgAudit(adminSupabase, {
        organizationId,
        actorUserId: actorUser.id,
        actorMembershipId: ctx.membership.id,
        eventType: "membership.updated",
        resourceType: "organization_membership",
        resourceId: targetMembershipId,
        beforeData: {
          job_title: targetMem.job_title,
          organizational_unit_id: targetMem.organizational_unit_id
        },
        afterData: patch
      });

      return jsonResponse({ status: "updated", membership: updatedMem });
    }

    if (action === "set-organization-member-status") {
      const nextStatus = String(body?.status || "").trim();
      if (!["active", "suspended", "deactivated"].includes(nextStatus)) {
        return jsonResponse(
          { error: "status must be active, suspended, or deactivated.", code: "VALIDATION_ERROR" },
          400
        );
      }
      const reqPerm = nextStatus === "deactivated" ? "membership.deactivate" : "membership.suspend";
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, reqPerm);
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const targetMembershipId = String(body?.membership_id || "").trim();
      if (!targetMembershipId) {
        return jsonResponse({ error: "membership_id is required.", code: "VALIDATION_ERROR" }, 400);
      }

      const { data: targetMem } = await adminSupabase
        .from("organization_memberships")
        .select("*")
        .eq("id", targetMembershipId)
        .eq("organization_id", organizationId)
        .maybeSingle();

      if (!targetMem) {
        return jsonResponse({ error: "Membership not found in this organization.", code: "RESOURCE_NOT_FOUND" }, 404);
      }

      // Guard last active org_owner
      if (nextStatus !== "active" && targetMem.membership_role === "owner") {
        const { data: activeOwners } = await adminSupabase
          .from("organization_memberships")
          .select("id")
          .eq("organization_id", organizationId)
          .eq("membership_role", "owner")
          .eq("status", "active");
        const remainingOwners = (activeOwners || []).filter((o: any) => o.id !== targetMembershipId);
        if (remainingOwners.length === 0) {
          return jsonResponse(
            {
              error: "Cannot suspend or deactivate the last active Organization Owner. Transfer ownership first.",
              code: "LAST_OWNER_PROTECTION"
            },
            409
          );
        }
      }

      const nowIso = new Date().toISOString();
      const patch: Record<string, unknown> = {
        status: nextStatus,
        updated_at: nowIso,
        suspended_at: nextStatus === "suspended" ? nowIso : nextStatus === "active" ? null : targetMem.suspended_at,
        deactivated_at: nextStatus === "deactivated" ? nowIso : nextStatus === "active" ? null : targetMem.deactivated_at
      };

      // Strictly update membership only — NEVER suspend or delete global auth.users identity
      const { data: updatedMem, error: updErr } = await adminSupabase
        .from("organization_memberships")
        .update(patch)
        .eq("id", targetMembershipId)
        .eq("organization_id", organizationId)
        .select("*")
        .single();

      if (updErr) return jsonResponse({ error: updErr.message }, 400);

      await rebuildReportingClosureTs(adminSupabase, organizationId);

      await recordOrgAudit(adminSupabase, {
        organizationId,
        actorUserId: actorUser.id,
        actorMembershipId: ctx.membership.id,
        eventType:
          nextStatus === "active"
            ? "membership.reactivated"
            : nextStatus === "suspended"
              ? "membership.suspended"
              : "membership.deactivated",
        resourceType: "organization_membership",
        resourceId: targetMembershipId,
        beforeData: { status: targetMem.status },
        afterData: { status: nextStatus }
      });

      return jsonResponse({ status: "updated", membership: updatedMem });
    }

    if (action === "transfer-organization-ownership") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, "organization.close");
      if (!ctx.ok || !ctx.roleKeys.includes("org_owner")) {
        return jsonResponse(
          { error: "Forbidden: only the current Organization Owner can transfer ownership.", code: "OWNER_ONLY" },
          403
        );
      }
      if (ctx.org.org_type !== "Enterprise") {
        return jsonResponse(
          { error: "Personal workspace ownership cannot be transferred.", code: "PERSONAL_ORG_RESTRICTED" },
          403
        );
      }

      const targetMembershipId = String(body?.target_membership_id || "").trim();
      if (!targetMembershipId || targetMembershipId === ctx.membership.id) {
        return jsonResponse(
          { error: "A distinct active target_membership_id is required.", code: "VALIDATION_ERROR" },
          400
        );
      }

      const { data: targetMem } = await adminSupabase
        .from("organization_memberships")
        .select("*")
        .eq("id", targetMembershipId)
        .eq("organization_id", organizationId)
        .maybeSingle();

      if (!targetMem || targetMem.status !== "active") {
        return jsonResponse(
          { error: "Target member must have an active membership in this organization.", code: "VALIDATION_ERROR" },
          400
        );
      }

      const [{ data: ownerRole }, { data: adminRole }] = await Promise.all([
        adminSupabase.from("organization_roles").select("id").is("organization_id", null).eq("role_key", "org_owner").maybeSingle(),
        adminSupabase.from("organization_roles").select("id").is("organization_id", null).eq("role_key", "org_admin").maybeSingle()
      ]);

      await Promise.all([
        adminSupabase
          .from("organization_memberships")
          .update({ membership_role: "owner", updated_at: new Date().toISOString() })
          .eq("id", targetMembershipId),
        adminSupabase
          .from("organization_memberships")
          .update({ membership_role: "admin", updated_at: new Date().toISOString() })
          .eq("id", ctx.membership.id),
        adminSupabase
          .from("organizations")
          .update({ owner_user_id: targetMem.user_id, updated_at: new Date().toISOString() })
          .eq("id", organizationId)
      ]);

      if (ownerRole?.id && adminRole?.id) {
        await adminSupabase
          .from("membership_role_assignments")
          .delete()
          .eq("organization_id", organizationId)
          .eq("membership_id", ctx.membership.id);
        await adminSupabase.from("membership_role_assignments").upsert(
          {
            organization_id: organizationId,
            membership_id: ctx.membership.id,
            role_id: adminRole.id,
            assigned_by_membership_id: ctx.membership.id
          },
          { onConflict: "organization_id,membership_id,role_id" }
        );

        await adminSupabase
          .from("membership_role_assignments")
          .delete()
          .eq("organization_id", organizationId)
          .eq("membership_id", targetMembershipId);
        await adminSupabase.from("membership_role_assignments").upsert(
          {
            organization_id: organizationId,
            membership_id: targetMembershipId,
            role_id: ownerRole.id,
            assigned_by_membership_id: ctx.membership.id
          },
          { onConflict: "organization_id,membership_id,role_id" }
        );
      }

      await recordOrgAudit(adminSupabase, {
        organizationId,
        actorUserId: actorUser.id,
        actorMembershipId: ctx.membership.id,
        eventType: "organization.ownership_transferred",
        resourceType: "organization",
        resourceId: organizationId,
        beforeData: { owner_membership_id: ctx.membership.id, owner_user_id: actorUser.id },
        afterData: { owner_membership_id: targetMembershipId, owner_user_id: targetMem.user_id }
      });

      return jsonResponse({
        status: "transferred",
        new_owner_membership_id: targetMembershipId,
        new_owner_user_id: targetMem.user_id
      });
    }

    // =========================================================================
    // 4. ORGANIZATION INVITATIONS
    // =========================================================================
    if (action === "list-organization-invitations") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, [
        "membership.invite",
        "membership.view"
      ]);
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const { data: invites } = await adminSupabase
        .from("organization_invitations")
        .select(
          "id, organization_id, email, role_key, organizational_unit_id, manager_membership_id, job_title, allocate_seat_license, status, invited_by, expires_at, accepted_at, revoked_at, created_at"
        )
        .eq("organization_id", organizationId)
        .order("created_at", { ascending: false });

      return jsonResponse({ status: "ok", invitations: invites || [] });
    }

    if (action === "invite-organization-member") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, "membership.invite");
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      if (ctx.org.org_type !== "Enterprise") {
        return jsonResponse(
          { error: "Personal organizations support only a single owner membership.", code: "PERSONAL_ORG_SINGLE_MEMBER" },
          403
        );
      }

      const inviteEmail = String(body?.email || "").trim().toLowerCase();
      if (!inviteEmail || !inviteEmail.includes("@")) {
        return jsonResponse({ error: "A valid email address is required.", code: "VALIDATION_ERROR" }, 400);
      }

      const roleKey = String(body?.role_key || "member").trim() || "member";
      if (!VALID_V1_ROLES.has(roleKey)) {
        return jsonResponse({ error: `Invalid role_key: ${roleKey}`, code: "VALIDATION_ERROR" }, 400);
      }
      const isOrgAdmin = ctx.roleKeys.some((k) => k === "org_owner" || k === "org_admin");
      if (!isOrgAdmin && ["org_owner", "org_admin"].includes(roleKey)) {
        return jsonResponse(
          { error: "Forbidden: only Organization Owners or Administrators can invite org-level admins.", code: "PERMISSION_DENIED" },
          403
        );
      }
      if (roleKey === "org_owner" && !ctx.roleKeys.includes("org_owner")) {
        return jsonResponse(
          { error: "Forbidden: only an Organization Owner can invite another owner.", code: "OWNER_ONLY" },
          403
        );
      }

      const unitId = body?.organizational_unit_id ? String(body.organizational_unit_id).trim() : null;
      if (unitId) {
        const { data: unit } = await adminSupabase
          .from("organization_units")
          .select("id, organization_id, status")
          .eq("id", unitId)
          .maybeSingle();
        if (!unit || unit.organization_id !== organizationId || unit.status === "archived") {
          return jsonResponse(
            { error: "Target organizational_unit_id must be active within this organization.", code: "VALIDATION_ERROR" },
            400
          );
        }
        if (!isOrgAdmin) {
          const { data: allUnits } = await adminSupabase
            .from("organization_units")
            .select("id, manager_membership_id, parent_unit_id")
            .eq("organization_id", organizationId);
          const allowedUnits = resolveDeptAdminAllowedUnits(ctx, allUnits || []);
          if (allowedUnits && !allowedUnits.has(unitId)) {
            return jsonResponse(
              { error: "Forbidden: cannot invite members into units outside your department scope.", code: "SCOPE_DENIED" },
              403
            );
          }
        }
      }

      const managerMembershipId = body?.manager_membership_id ? String(body.manager_membership_id).trim() : null;
      if (managerMembershipId) {
        const { data: mgrMem } = await adminSupabase
          .from("organization_memberships")
          .select("id, organization_id, status")
          .eq("id", managerMembershipId)
          .maybeSingle();
        if (!mgrMem || mgrMem.organization_id !== organizationId || mgrMem.status !== "active") {
          return jsonResponse(
            { error: "Assigned manager must hold an active membership in this organization.", code: "VALIDATION_ERROR" },
            400
          );
        }
      }

      // Check existing pending invite
      const { data: existingInvites } = await adminSupabase
        .from("organization_invitations")
        .select("id, email, status")
        .eq("organization_id", organizationId)
        .eq("status", "pending");

      if ((existingInvites || []).some((i: any) => String(i.email || "").trim().toLowerCase() === inviteEmail)) {
        return jsonResponse(
          { error: "A pending invitation already exists for this email address.", code: "INVITATION_ALREADY_PENDING" },
          409
        );
      }

      // Check existing user identity & active membership
      const { data: existingProf } = await adminSupabase
        .from("profiles")
        .select("id")
        .eq("email", inviteEmail)
        .maybeSingle();
      if (existingProf?.id) {
        const { data: existingMem } = await adminSupabase
          .from("organization_memberships")
          .select("id, status")
          .eq("organization_id", organizationId)
          .eq("user_id", existingProf.id)
          .maybeSingle();
        if (existingMem && ["active", "suspended"].includes(existingMem.status)) {
          return jsonResponse(
            { error: "This user already holds a membership in this organization.", code: "ALREADY_ORGANIZATION_MEMBER" },
            409
          );
        }
      }

      const rawToken = `${crypto.randomUUID()}.${crypto.randomUUID()}`;
      const tokenHash = await sha256Hex(rawToken);
      const expiresDays = Math.min(30, Math.max(1, Math.round(Number(body?.expires_in_days ?? 7) || 7)));
      const expiresAt = new Date(Date.now() + expiresDays * 86400_000).toISOString();

      const { data: createdInvite, error: invErr } = await adminSupabase
        .from("organization_invitations")
        .insert({
          organization_id: organizationId,
          email: inviteEmail,
          role_key: roleKey,
          organizational_unit_id: unitId,
          manager_membership_id: managerMembershipId,
          job_title: body?.job_title ? String(body.job_title).trim() : null,
          allocate_seat_license: Boolean(body?.allocate_seat_license),
          token_hash: tokenHash,
          status: "pending",
          invited_by: actorUser.id,
          invited_by_membership_id: ctx.membership.id,
          expires_at: expiresAt
        })
        .select(
          "id, organization_id, email, role_key, organizational_unit_id, manager_membership_id, job_title, allocate_seat_license, status, expires_at, created_at"
        )
        .single();

      if (invErr) return jsonResponse({ error: invErr.message }, 400);

      // If no global Auth user exists yet and caller requested Auth invite dispatch, send invite reusing global Auth
      let dispatchedAuthEmail = false;
      if (!existingProf?.id && body?.send_auth_invite !== false && adminSupabase.auth?.admin?.inviteUserByEmail) {
        try {
          const redirectTo = String(body?.redirect_to || "").trim();
          await adminSupabase.auth.admin.inviteUserByEmail(inviteEmail, {
            data: { invited_organization_id: organizationId },
            ...(redirectTo ? { redirectTo } : {})
          });
          dispatchedAuthEmail = true;
        } catch {
          // Non-fatal in case email rate limit or local mock
        }
      }

      await recordOrgAudit(adminSupabase, {
        organizationId,
        actorUserId: actorUser.id,
        actorMembershipId: ctx.membership.id,
        eventType: "membership.invited",
        resourceType: "organization_invitation",
        resourceId: createdInvite.id,
        afterData: {
          email: inviteEmail,
          role_key: roleKey,
          organizational_unit_id: unitId,
          existing_identity_reused: Boolean(existingProf?.id)
        }
      });

      return jsonResponse({
        status: "invited",
        invitation: createdInvite,
        invite_token: rawToken,
        existing_identity_found: Boolean(existingProf?.id),
        dispatched_auth_email: dispatchedAuthEmail
      });
    }

    if (action === "revoke-organization-invitation") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, "membership.invite");
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const invitationId = String(body?.invitation_id || "").trim();
      if (!invitationId) {
        return jsonResponse({ error: "invitation_id is required.", code: "VALIDATION_ERROR" }, 400);
      }

      const { data: existingInv } = await adminSupabase
        .from("organization_invitations")
        .select("*")
        .eq("id", invitationId)
        .eq("organization_id", organizationId)
        .maybeSingle();

      if (!existingInv) {
        return jsonResponse({ error: "Invitation not found in this organization.", code: "RESOURCE_NOT_FOUND" }, 404);
      }

      const { data: updatedInv } = await adminSupabase
        .from("organization_invitations")
        .update({
          status: "revoked",
          revoked_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq("id", invitationId)
        .select("id, organization_id, email, status, revoked_at")
        .single();

      await recordOrgAudit(adminSupabase, {
        organizationId,
        actorUserId: actorUser.id,
        actorMembershipId: ctx.membership.id,
        eventType: "invitation.revoked",
        resourceType: "organization_invitation",
        resourceId: invitationId,
        afterData: { email: existingInv.email, status: "revoked" }
      });

      return jsonResponse({ status: "revoked", invitation: updatedInv });
    }

    // =========================================================================
    // 5. ORGANIZATIONAL UNIT HIERARCHY ENGINE
    // =========================================================================
    if (action === "get-organization-hierarchy") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, "organization_unit.view");
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const rootUnitId = body?.root_unit_id ? String(body.root_unit_id).trim() : null;
      const maxDepth = body?.max_depth !== undefined ? Math.max(0, Number(body.max_depth)) : null;
      const includeArchived = Boolean(body?.include_archived);

      const [{ data: units }, { data: closureRows }, { data: memberships }] = await Promise.all([
        adminSupabase.from("organization_units").select("*").eq("organization_id", organizationId),
        adminSupabase.from("organization_unit_closure").select("*").eq("organization_id", organizationId),
        adminSupabase
          .from("organization_memberships")
          .select("id, user_id, organizational_unit_id, status, job_title")
          .eq("organization_id", organizationId)
          .neq("status", "removed")
      ]);

      const userIds = Array.from(new Set((memberships || []).map((m: any) => m.user_id).filter(Boolean)));
      const { data: profs } =
        userIds.length > 0
          ? await adminSupabase.from("profiles").select("id, email, full_name").in("id", userIds)
          : { data: [] };
      const profById = new Map<string, any>((profs || []).map((p: any) => [p.id, p]));
      const memById = new Map<string, any>((memberships || []).map((m: any) => [m.id, m]));

      const directCountMap = new Map<string, number>();
      for (const m of memberships || []) {
        if (m.organizational_unit_id && m.status === "active") {
          directCountMap.set(m.organizational_unit_id, (directCountMap.get(m.organizational_unit_id) || 0) + 1);
        }
      }

      let filteredUnits = (units || []).filter((u: any) => includeArchived || u.status !== "archived");

      if (rootUnitId) {
        const subtree = computeUnitSubtreeSet(filteredUnits, rootUnitId);
        filteredUnits = filteredUnits.filter((u: any) => subtree.has(u.id));
      }

      // Compute node depths
      const parentMap = new Map<string, string | null>(filteredUnits.map((u: any) => [u.id, u.parent_unit_id || null]));
      const computeDepth = (uid: string): number => {
        let d = 0;
        let cur: string | null = uid;
        const seen = new Set<string>();
        while (cur) {
          if (rootUnitId && cur === rootUnitId) break;
          const p = parentMap.get(cur) || null;
          if (!p || !parentMap.has(p) || seen.has(p)) break;
          seen.add(p);
          d += 1;
          cur = p;
        }
        return d;
      };

      const enrichedUnits = filteredUnits
        .map((u: any) => {
          const depth = computeDepth(u.id);
          const mgrMem = u.manager_membership_id ? memById.get(u.manager_membership_id) : null;
          const mgrProf = mgrMem ? profById.get(mgrMem.user_id) : null;
          const subtreeIds = computeUnitSubtreeSet(filteredUnits, u.id);
          let totalMembers = 0;
          for (const sid of subtreeIds) {
            totalMembers += directCountMap.get(sid) || 0;
          }
          return {
            ...u,
            depth,
            direct_member_count: directCountMap.get(u.id) || 0,
            total_member_count: totalMembers,
            manager: mgrMem
              ? {
                  membership_id: mgrMem.id,
                  user_id: mgrMem.user_id,
                  full_name: mgrProf?.full_name || null,
                  email: mgrProf?.email || null
                }
              : null
          };
        })
        .filter((u: any) => maxDepth === null || u.depth <= maxDepth);

      return jsonResponse({
        status: "ok",
        units: enrichedUnits,
        closure_edges: closureRows || []
      });
    }

    if (action === "get-organization-unit-details") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, "organization_unit.view");
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const unitId = String(body?.unit_id || "").trim();
      if (!unitId) return jsonResponse({ error: "unit_id is required.", code: "VALIDATION_ERROR" }, 400);

      const [{ data: allUnits }, { data: memberships }] = await Promise.all([
        adminSupabase.from("organization_units").select("*").eq("organization_id", organizationId),
        adminSupabase
          .from("organization_memberships")
          .select("id, user_id, organizational_unit_id, status, job_title, membership_role")
          .eq("organization_id", organizationId)
          .neq("status", "removed")
      ]);

      const unit = (allUnits || []).find((u: any) => u.id === unitId);
      if (!unit) return jsonResponse({ error: "Organizational unit not found.", code: "RESOURCE_NOT_FOUND" }, 404);

      const directMembers = (memberships || []).filter((m: any) => m.organizational_unit_id === unitId);
      const userIds = Array.from(new Set(directMembers.map((m: any) => m.user_id).filter(Boolean)));
      const { data: profs } =
        userIds.length > 0
          ? await adminSupabase.from("profiles").select("id, email, full_name").in("id", userIds)
          : { data: [] };
      const profById = new Map<string, any>((profs || []).map((p: any) => [p.id, p]));

      const unitById = new Map<string, any>((allUnits || []).map((u: any) => [u.id, u]));
      const pathNodes: any[] = [];
      let cur: any = unit;
      const seen = new Set<string>();
      while (cur && !seen.has(cur.id)) {
        seen.add(cur.id);
        pathNodes.unshift({ id: cur.id, name: cur.name, unit_type: cur.unit_type });
        cur = cur.parent_unit_id ? unitById.get(cur.parent_unit_id) : null;
      }

      const subtreeIds = computeUnitSubtreeSet(allUnits || [], unitId);
      return jsonResponse({
        status: "ok",
        unit,
        path: pathNodes,
        children: (allUnits || []).filter((u: any) => u.parent_unit_id === unitId && u.status !== "archived"),
        descendant_unit_count: Math.max(0, subtreeIds.size - 1),
        direct_members: directMembers.map((m: any) => ({
          ...m,
          email: profById.get(m.user_id)?.email || null,
          full_name: profById.get(m.user_id)?.full_name || null
        }))
      });
    }

    if (action === "create-organization-unit") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, "organization_unit.create");
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const name = String(body?.name || "").trim();
      const unitType = String(body?.unit_type || "department").trim() || "department";
      const parentUnitId = body?.parent_unit_id ? String(body.parent_unit_id).trim() : null;
      const managerMembershipId = body?.manager_membership_id ? String(body.manager_membership_id).trim() : null;
      const description = body?.description ? String(body.description).trim() : null;

      if (!name) {
        return jsonResponse({ error: "Organizational unit name is required.", code: "VALIDATION_ERROR" }, 400);
      }
      if (!VALID_UNIT_TYPES.has(unitType)) {
        return jsonResponse({ error: `Invalid unit_type: ${unitType}`, code: "VALIDATION_ERROR" }, 400);
      }

      const { data: allUnits } = await adminSupabase
        .from("organization_units")
        .select("*")
        .eq("organization_id", organizationId);

      if (parentUnitId) {
        const parentUnit = (allUnits || []).find((u: any) => u.id === parentUnitId);
        if (!parentUnit) {
          return jsonResponse(
            { error: "Parent organizational unit not found in this organization.", code: "CROSS_ORGANIZATION_PARENT" },
            403
          );
        }
        if (parentUnit.status === "archived") {
          return jsonResponse(
            { error: "Cannot create a child unit under an archived unit.", code: "VALIDATION_ERROR" },
            400
          );
        }
      }

      const allowedUnits = resolveDeptAdminAllowedUnits(ctx, allUnits || []);
      if (allowedUnits !== null && (!parentUnitId || !allowedUnits.has(parentUnitId))) {
        return jsonResponse(
          { error: "Forbidden: Department Administrators may only create units inside their authorized subtree.", code: "SCOPE_DENIED" },
          403
        );
      }

      if (managerMembershipId) {
        const { data: mgrMem } = await adminSupabase
          .from("organization_memberships")
          .select("id, organization_id, status")
          .eq("id", managerMembershipId)
          .maybeSingle();
        if (!mgrMem || mgrMem.organization_id !== organizationId || !["active", "invited"].includes(mgrMem.status)) {
          return jsonResponse(
            { error: "Unit manager must be an active member of this organization.", code: "INVALID_MANAGER" },
            400
          );
        }
      }

      let createdUnit: any = null;
      const rpcRes = await adminSupabase.rpc("uoam_create_organization_unit", {
        p_organization_id: organizationId,
        p_name: name,
        p_unit_type: unitType,
        p_parent_unit_id: parentUnitId,
        p_description: description,
        p_manager_membership_id: managerMembershipId
      });

      if (!rpcRes?.error && rpcRes?.data?.ok) {
        createdUnit = rpcRes.data.unit;
      } else {
        const { data: inserted, error: insErr } = await adminSupabase
          .from("organization_units")
          .insert({
            organization_id: organizationId,
            parent_unit_id: parentUnitId,
            name,
            unit_type: unitType,
            description,
            manager_membership_id: managerMembershipId,
            status: "active"
          })
          .select("*")
          .single();
        if (insErr) return jsonResponse({ error: insErr.message }, 400);
        createdUnit = inserted;
        await rebuildOrgUnitClosureTs(adminSupabase, organizationId);
      }

      await recordOrgAudit(adminSupabase, {
        organizationId,
        actorUserId: actorUser.id,
        actorMembershipId: ctx.membership.id,
        eventType: "organization_unit.created",
        resourceType: "organization_unit",
        resourceId: createdUnit.id,
        afterData: {
          name: createdUnit.name,
          unit_type: createdUnit.unit_type,
          parent_unit_id: createdUnit.parent_unit_id,
          manager_membership_id: createdUnit.manager_membership_id
        }
      });

      return jsonResponse({ status: "created", unit: createdUnit });
    }

    if (action === "update-organization-unit") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, [
        "organization_unit.update",
        "organization_unit.assign_manager"
      ]);
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const unitId = String(body?.unit_id || "").trim();
      if (!unitId) return jsonResponse({ error: "unit_id is required.", code: "VALIDATION_ERROR" }, 400);

      const { data: allUnits } = await adminSupabase
        .from("organization_units")
        .select("*")
        .eq("organization_id", organizationId);
      const targetUnit = (allUnits || []).find((u: any) => u.id === unitId);
      if (!targetUnit) {
        return jsonResponse({ error: "Organizational unit not found in this organization.", code: "RESOURCE_NOT_FOUND" }, 404);
      }

      const allowedUnits = resolveDeptAdminAllowedUnits(ctx, allUnits || []);
      if (allowedUnits !== null && !allowedUnits.has(unitId)) {
        return jsonResponse(
          { error: "Forbidden: unit is outside your authorized department subtree.", code: "SCOPE_DENIED" },
          403
        );
      }

      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (body?.name !== undefined) {
        const cleanName = String(body.name || "").trim();
        if (!cleanName) return jsonResponse({ error: "Unit name cannot be empty.", code: "VALIDATION_ERROR" }, 400);
        patch.name = cleanName;
      }
      if (body?.unit_type !== undefined) {
        const ut = String(body.unit_type || "").trim();
        if (!VALID_UNIT_TYPES.has(ut)) return jsonResponse({ error: `Invalid unit_type: ${ut}`, code: "VALIDATION_ERROR" }, 400);
        patch.unit_type = ut;
      }
      if (body?.description !== undefined) {
        patch.description = body.description === null ? null : String(body.description).trim() || null;
      }
      if (body?.manager_membership_id !== undefined) {
        if (!ctx.permissions.has("organization_unit.assign_manager")) {
          return jsonResponse(
            { error: "Forbidden: missing organization_unit.assign_manager permission.", code: "PERMISSION_DENIED" },
            403
          );
        }
        const mgrId = body.manager_membership_id ? String(body.manager_membership_id).trim() : null;
        if (mgrId) {
          const { data: mgrMem } = await adminSupabase
            .from("organization_memberships")
            .select("id, organization_id, status")
            .eq("id", mgrId)
            .maybeSingle();
          if (!mgrMem || mgrMem.organization_id !== organizationId || !["active", "invited"].includes(mgrMem.status)) {
            return jsonResponse(
              { error: "Manager must be an active member of this organization.", code: "INVALID_MANAGER" },
              400
            );
          }
        }
        patch.manager_membership_id = mgrId;
      }

      const { data: updatedUnit, error: updErr } = await adminSupabase
        .from("organization_units")
        .update(patch)
        .eq("id", unitId)
        .eq("organization_id", organizationId)
        .select("*")
        .single();

      if (updErr) return jsonResponse({ error: updErr.message }, 400);

      await recordOrgAudit(adminSupabase, {
        organizationId,
        actorUserId: actorUser.id,
        actorMembershipId: ctx.membership.id,
        eventType: "organization_unit.updated",
        resourceType: "organization_unit",
        resourceId: unitId,
        beforeData: {
          name: targetUnit.name,
          unit_type: targetUnit.unit_type,
          manager_membership_id: targetUnit.manager_membership_id
        },
        afterData: patch
      });

      return jsonResponse({ status: "updated", unit: updatedUnit });
    }

    if (action === "preview-organization-unit-move" || action === "move-organization-unit") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, "organization_unit.move");
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const unitId = String(body?.unit_id || "").trim();
      const newParentUnitId = body?.new_parent_unit_id ? String(body.new_parent_unit_id).trim() : null;
      if (!unitId) return jsonResponse({ error: "unit_id is required.", code: "VALIDATION_ERROR" }, 400);

      const [{ data: allUnits }, { data: memberships }] = await Promise.all([
        adminSupabase.from("organization_units").select("*").eq("organization_id", organizationId),
        adminSupabase
          .from("organization_memberships")
          .select("id, organizational_unit_id, status")
          .eq("organization_id", organizationId)
          .neq("status", "removed")
      ]);

      const unitList = allUnits || [];
      const sourceUnit = unitList.find((u: any) => u.id === unitId);
      if (!sourceUnit) {
        return jsonResponse({ error: "Source organizational unit not found in this organization.", code: "RESOURCE_NOT_FOUND" }, 404);
      }

      const allowedUnits = resolveDeptAdminAllowedUnits(ctx, unitList);
      if (allowedUnits !== null && (!allowedUnits.has(unitId) || (newParentUnitId && !allowedUnits.has(newParentUnitId)))) {
        return jsonResponse(
          { error: "Forbidden: move source or destination is outside your authorized subtree.", code: "SCOPE_DENIED" },
          403
        );
      }

      const subtree = computeUnitSubtreeSet(unitList, unitId);

      // Authoritative validation (self-parent, cross-org parent, archived parent, cycle)
      if (newParentUnitId) {
        if (newParentUnitId === unitId) {
          return jsonResponse(
            { valid: false, error: "An organizational unit cannot be moved under itself.", code: "INVALID_HIERARCHY_MOVE" },
            400
          );
        }
        const destUnit = unitList.find((u: any) => u.id === newParentUnitId);
        if (!destUnit) {
          return jsonResponse(
            { valid: false, error: "Destination parent unit was not found in this organization.", code: "CROSS_ORGANIZATION_PARENT" },
            403
          );
        }
        if (destUnit.status === "archived") {
          return jsonResponse(
            { valid: false, error: "Cannot move a unit under an archived parent unit.", code: "INVALID_HIERARCHY_MOVE" },
            400
          );
        }
        if (subtree.has(newParentUnitId)) {
          return jsonResponse(
            { valid: false, error: "Circular hierarchy prohibited: destination cannot be a descendant of the moved unit.", code: "INVALID_HIERARCHY_MOVE" },
            409
          );
        }
      }

      const unitById = new Map<string, any>(unitList.map((u: any) => [u.id, u]));
      const buildPath = (startId: string | null): string => {
        const names: string[] = [];
        let curId = startId;
        const seen = new Set<string>();
        while (curId && !seen.has(curId)) {
          seen.add(curId);
          const u = unitById.get(curId);
          if (!u) break;
          names.unshift(u.name);
          curId = u.parent_unit_id || null;
        }
        return names.join(" > ");
      };

      const affectedMemberships = (memberships || []).filter(
        (m: any) => m.organizational_unit_id && subtree.has(m.organizational_unit_id)
      ).length;

      const previewPayload = {
        valid: true,
        unit_id: unitId,
        current_parent_unit_id: sourceUnit.parent_unit_id || null,
        proposed_parent_unit_id: newParentUnitId,
        affected_descendant_units: Math.max(0, subtree.size - 1),
        affected_memberships: affectedMemberships,
        current_path: buildPath(unitId),
        proposed_path: newParentUnitId ? `${buildPath(newParentUnitId)} > ${sourceUnit.name}` : sourceUnit.name
      };

      if (action === "preview-organization-unit-move") {
        return jsonResponse({ status: "ok", preview: previewPayload });
      }

      // Execute atomic move (via transactional RPC with TS graph fallback)
      let movedUnit: any = null;
      const rpcRes = await adminSupabase.rpc("uoam_move_organization_unit", {
        p_organization_id: organizationId,
        p_unit_id: unitId,
        p_new_parent_unit_id: newParentUnitId
      });

      if (!rpcRes?.error) {
        if (!rpcRes.data?.ok) {
          return jsonResponse(
            { error: rpcRes.data?.message || "Invalid hierarchy move.", code: rpcRes.data?.code || "INVALID_HIERARCHY_MOVE" },
            409
          );
        }
        movedUnit = rpcRes.data.unit;
      } else {
        const { data: updated, error: updErr } = await adminSupabase
          .from("organization_units")
          .update({ parent_unit_id: newParentUnitId, updated_at: new Date().toISOString() })
          .eq("id", unitId)
          .eq("organization_id", organizationId)
          .select("*")
          .single();
        if (updErr) return jsonResponse({ error: updErr.message }, 400);
        movedUnit = updated;
        await rebuildOrgUnitClosureTs(adminSupabase, organizationId);
      }

      await recordOrgAudit(adminSupabase, {
        organizationId,
        actorUserId: actorUser.id,
        actorMembershipId: ctx.membership.id,
        eventType: "organization_unit.moved",
        resourceType: "organization_unit",
        resourceId: unitId,
        beforeData: { parent_unit_id: sourceUnit.parent_unit_id || null },
        afterData: { parent_unit_id: newParentUnitId }
      });

      return jsonResponse({ status: "moved", unit: movedUnit, preview: previewPayload });
    }

    if (action === "archive-organization-unit") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, "organization_unit.archive");
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const unitId = String(body?.unit_id || "").trim();
      if (!unitId) return jsonResponse({ error: "unit_id is required.", code: "VALIDATION_ERROR" }, 400);

      const [{ data: unit }, { data: activeChildren }, { data: assignedMembers }] = await Promise.all([
        adminSupabase
          .from("organization_units")
          .select("*")
          .eq("id", unitId)
          .eq("organization_id", organizationId)
          .maybeSingle(),
        adminSupabase
          .from("organization_units")
          .select("id")
          .eq("organization_id", organizationId)
          .eq("parent_unit_id", unitId)
          .eq("status", "active"),
        adminSupabase
          .from("organization_memberships")
          .select("id")
          .eq("organization_id", organizationId)
          .eq("organizational_unit_id", unitId)
          .eq("status", "active")
      ]);

      if (!unit) return jsonResponse({ error: "Organizational unit not found.", code: "RESOURCE_NOT_FOUND" }, 404);
      if ((activeChildren || []).length > 0) {
        return jsonResponse(
          { error: "Cannot archive a unit with active child units. Move or archive child units first.", code: "UNIT_NOT_EMPTY" },
          409
        );
      }
      if ((assignedMembers || []).length > 0) {
        return jsonResponse(
          { error: "Cannot archive a unit with assigned active members. Reassign members first.", code: "UNIT_NOT_EMPTY" },
          409
        );
      }

      const { data: archived, error: arcErr } = await adminSupabase
        .from("organization_units")
        .update({ status: "archived", updated_at: new Date().toISOString() })
        .eq("id", unitId)
        .eq("organization_id", organizationId)
        .select("*")
        .single();

      if (arcErr) return jsonResponse({ error: arcErr.message }, 400);

      await recordOrgAudit(adminSupabase, {
        organizationId,
        actorUserId: actorUser.id,
        actorMembershipId: ctx.membership.id,
        eventType: "organization_unit.archived",
        resourceType: "organization_unit",
        resourceId: unitId,
        beforeData: { status: unit.status },
        afterData: { status: "archived" }
      });

      return jsonResponse({ status: "archived", unit: archived });
    }

    // =========================================================================
    // 6. REPORTING HIERARCHY ENGINE (INDEPENDENT OF ORG UNITS)
    // =========================================================================
    if (action === "get-reporting-hierarchy") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, [
        "reporting.view",
        "revenue_record.view"
      ]);
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const rootMembershipId = body?.root_membership_id ? String(body.root_membership_id).trim() : null;
      const isOrgWide = ctx.roleKeys.some((k) => k === "org_owner" || k === "org_admin" || k === "dept_admin");

      const [{ data: memberships }, { data: rels }, { data: closures }, { data: units }] = await Promise.all([
        adminSupabase
          .from("organization_memberships")
          .select("id, user_id, organizational_unit_id, membership_role, status, job_title")
          .eq("organization_id", organizationId)
          .neq("status", "removed"),
        adminSupabase
          .from("membership_reporting_relationships")
          .select("*")
          .eq("organization_id", organizationId),
        adminSupabase
          .from("membership_reporting_closure")
          .select("*")
          .eq("organization_id", organizationId),
        adminSupabase
          .from("organization_units")
          .select("id, name, unit_type")
          .eq("organization_id", organizationId)
      ]);

      const userIds = Array.from(new Set((memberships || []).map((m: any) => m.user_id).filter(Boolean)));
      const { data: profs } =
        userIds.length > 0
          ? await adminSupabase.from("profiles").select("id, email, full_name").in("id", userIds)
          : { data: [] };
      const profById = new Map<string, any>((profs || []).map((p: any) => [p.id, p]));
      const unitById = new Map<string, any>((units || []).map((u: any) => [u.id, u]));
      const mgrByMem = new Map<string, string>(
        (rels || []).map((r: any) => [r.membership_id, r.manager_membership_id])
      );

      // Managers who are not Org/Dept admins are scoped strictly to their own reporting subtree
      let visibleMemIds: Set<string> | null = null;
      const scopeRootId = !isOrgWide ? ctx.membership.id : rootMembershipId;
      if (scopeRootId) {
        visibleMemIds = new Set<string>([scopeRootId]);
        const subMap = new Map<string, string[]>();
        for (const r of rels || []) {
          const list = subMap.get(r.manager_membership_id) || [];
          list.push(r.membership_id);
          subMap.set(r.manager_membership_id, list);
        }
        const q = [scopeRootId];
        while (q.length > 0) {
          const cur = q.shift()!;
          for (const subId of subMap.get(cur) || []) {
            if (!visibleMemIds.has(subId)) {
              visibleMemIds.add(subId);
              q.push(subId);
            }
          }
        }
      }

      const nodes = (memberships || [])
        .filter((m: any) => visibleMemIds === null || visibleMemIds.has(m.id))
        .map((m: any) => {
          const prof = profById.get(m.user_id);
          const unit = m.organizational_unit_id ? unitById.get(m.organizational_unit_id) : null;
          const mgrId = mgrByMem.get(m.id) || null;
          return {
            membership_id: m.id,
            user_id: m.user_id,
            email: prof?.email || null,
            full_name: prof?.full_name || null,
            job_title: m.job_title || null,
            membership_role: m.membership_role,
            status: m.status,
            organizational_unit_id: m.organizational_unit_id || null,
            organizational_unit_name: unit?.name || null,
            manager_membership_id: visibleMemIds && mgrId && !visibleMemIds.has(mgrId) ? null : mgrId
          };
        });

      return jsonResponse({
        status: "ok",
        scope: isOrgWide ? "organization" : "hierarchical_descendants",
        nodes,
        relationships: (rels || []).filter(
          (r: any) => visibleMemIds === null || (visibleMemIds.has(r.membership_id) && visibleMemIds.has(r.manager_membership_id))
        ),
        closure_edges: (closures || []).filter(
          (c: any) => visibleMemIds === null || (visibleMemIds.has(c.ancestor_membership_id) && visibleMemIds.has(c.descendant_membership_id))
        )
      });
    }

    if (
      action === "preview-reporting-change" ||
      action === "assign-reporting-manager" ||
      action === "remove-reporting-manager"
    ) {
      const reqPerm =
        action === "remove-reporting-manager"
          ? ["reporting.update", "reporting.assign_manager"]
          : "reporting.assign_manager";
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, reqPerm);
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const targetMembershipId = String(body?.membership_id || "").trim();
      const managerMembershipId =
        action === "remove-reporting-manager"
          ? null
          : body?.manager_membership_id
            ? String(body.manager_membership_id).trim()
            : null;

      if (!targetMembershipId) {
        return jsonResponse({ error: "membership_id is required.", code: "VALIDATION_ERROR" }, 400);
      }
      if (action === "assign-reporting-manager" && !managerMembershipId) {
        return jsonResponse({ error: "manager_membership_id is required.", code: "VALIDATION_ERROR" }, 400);
      }

      const [{ data: memberships }, { data: rels }] = await Promise.all([
        adminSupabase
          .from("organization_memberships")
          .select("*")
          .eq("organization_id", organizationId),
        adminSupabase
          .from("membership_reporting_relationships")
          .select("*")
          .eq("organization_id", organizationId)
      ]);

      const targetMem = (memberships || []).find(
        (m: any) => m.id === targetMembershipId && ["active", "invited"].includes(m.status)
      );
      if (!targetMem) {
        return jsonResponse({ error: "Target membership was not found in this organization.", code: "RESOURCE_NOT_FOUND" }, 404);
      }

      if (managerMembershipId) {
        if (managerMembershipId === targetMembershipId) {
          return jsonResponse(
            { valid: false, error: "Self-reporting is prohibited.", code: "SELF_REPORTING_PROHIBITED" },
            400
          );
        }
        const mgrMem = (memberships || []).find(
          (m: any) => m.id === managerMembershipId && m.status === "active"
        );
        if (!mgrMem) {
          return jsonResponse(
            { valid: false, error: "Assigned manager must hold an active membership in this organization.", code: "INVALID_MANAGER" },
            400
          );
        }

        // Check circular reporting via BFS descendants of targetMembershipId
        const subByMgr = new Map<string, string[]>();
        for (const r of rels || []) {
          const list = subByMgr.get(r.manager_membership_id) || [];
          list.push(r.membership_id);
          subByMgr.set(r.manager_membership_id, list);
        }
        const descSet = new Set<string>([targetMembershipId]);
        const q = [targetMembershipId];
        while (q.length > 0) {
          const cur = q.shift()!;
          for (const subId of subByMgr.get(cur) || []) {
            if (!descSet.has(subId)) {
              descSet.add(subId);
              q.push(subId);
            }
          }
        }
        if (descSet.has(managerMembershipId)) {
          return jsonResponse(
            {
              valid: false,
              error: "Circular reporting is prohibited: the selected manager reports under this member.",
              code: "CIRCULAR_REPORTING_DETECTED"
            },
            409
          );
        }
      }

      const currentRel = (rels || []).find((r: any) => r.membership_id === targetMembershipId) || null;
      const descCount = (() => {
        const subByMgr = new Map<string, string[]>();
        for (const r of rels || []) {
          const list = subByMgr.get(r.manager_membership_id) || [];
          list.push(r.membership_id);
          subByMgr.set(r.manager_membership_id, list);
        }
        const seen = new Set<string>([targetMembershipId]);
        const q = [targetMembershipId];
        while (q.length > 0) {
          const cur = q.shift()!;
          for (const subId of subByMgr.get(cur) || []) {
            if (!seen.has(subId)) {
              seen.add(subId);
              q.push(subId);
            }
          }
        }
        return Math.max(0, seen.size - 1);
      })();

      const previewPayload = {
        valid: true,
        membership_id: targetMembershipId,
        current_manager_membership_id: currentRel?.manager_membership_id || null,
        proposed_manager_membership_id: managerMembershipId,
        affected_descendant_memberships: descCount
      };

      if (action === "preview-reporting-change") {
        return jsonResponse({ status: "ok", preview: previewPayload });
      }

      let savedRel: any = null;
      const rpcRes = await adminSupabase.rpc("uoam_set_reporting_manager", {
        p_organization_id: organizationId,
        p_membership_id: targetMembershipId,
        p_manager_membership_id: managerMembershipId
      });

      if (!rpcRes?.error) {
        if (!rpcRes.data?.ok) {
          return jsonResponse(
            { error: rpcRes.data?.message || "Invalid reporting change.", code: rpcRes.data?.code || "INVALID_REPORTING_CHANGE" },
            409
          );
        }
        savedRel = rpcRes.data.relationship || null;
      } else {
        if (managerMembershipId === null) {
          await adminSupabase
            .from("membership_reporting_relationships")
            .delete()
            .eq("organization_id", organizationId)
            .eq("membership_id", targetMembershipId);
        } else {
          const { data: upserted, error: upErr } = await adminSupabase
            .from("membership_reporting_relationships")
            .upsert(
              {
                organization_id: organizationId,
                membership_id: targetMembershipId,
                manager_membership_id: managerMembershipId,
                updated_at: new Date().toISOString()
              },
              { onConflict: "organization_id,membership_id" }
            )
            .select("*")
            .single();
          if (upErr) return jsonResponse({ error: upErr.message }, 400);
          savedRel = upserted;
        }
        await rebuildReportingClosureTs(adminSupabase, organizationId);
      }

      await recordOrgAudit(adminSupabase, {
        organizationId,
        actorUserId: actorUser.id,
        actorMembershipId: ctx.membership.id,
        eventType: managerMembershipId ? "reporting.manager_assigned" : "reporting.manager_removed",
        resourceType: "membership_reporting_relationship",
        resourceId: targetMembershipId,
        beforeData: { manager_membership_id: currentRel?.manager_membership_id || null },
        afterData: { manager_membership_id: managerMembershipId }
      });

      return jsonResponse({
        status: managerMembershipId ? "assigned" : "removed",
        relationship: savedRel,
        preview: previewPayload
      });
    }

    // =========================================================================
    // 7. ROLES, PERMISSIONS & AUDIT EVENTS
    // =========================================================================
    if (action === "get-organization-roles-and-permissions") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, "organization.view");
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const [{ data: roles }, { data: perms }, { data: rolePerms }] = await Promise.all([
        adminSupabase.from("organization_roles").select("*"),
        adminSupabase.from("permissions").select("*"),
        adminSupabase.from("organization_role_permissions").select("*")
      ]);

      const scopedRoles = (roles || []).filter(
        (r: any) => !r.organization_id || r.organization_id === organizationId
      );
      const permById = new Map<string, any>((perms || []).map((p: any) => [p.id, p]));
      const permsByRole = new Map<string, string[]>();
      for (const rp of rolePerms || []) {
        const pKey = permById.get(rp.permission_id)?.permission_key;
        if (!pKey) continue;
        const arr = permsByRole.get(rp.role_id) || [];
        arr.push(pKey);
        permsByRole.set(rp.role_id, arr);
      }

      return jsonResponse({
        status: "ok",
        roles: scopedRoles.map((r: any) => ({
          ...r,
          permissions:
            (permsByRole.get(r.id) && permsByRole.get(r.id)!.length > 0)
              ? permsByRole.get(r.id)
              : V1_ROLE_FALLBACK_PERMISSIONS[r.role_key] || []
        })),
        permissions_catalog: perms || [],
        my_role_keys: ctx.roleKeys,
        my_permissions: Array.from(ctx.permissions),
        effective_data_scope: ctx.effectiveScope
      });
    }

    if (action === "assign-membership-role") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, "membership.assign_role");
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const targetMembershipId = String(body?.membership_id || "").trim();
      const roleKey = String(body?.role_key || "").trim();
      if (!targetMembershipId || !roleKey) {
        return jsonResponse({ error: "membership_id and role_key are required.", code: "VALIDATION_ERROR" }, 400);
      }
      if (!VALID_V1_ROLES.has(roleKey)) {
        return jsonResponse({ error: `Unsupported V1 role_key: ${roleKey}`, code: "VALIDATION_ERROR" }, 400);
      }

      const { data: targetMem } = await adminSupabase
        .from("organization_memberships")
        .select("*")
        .eq("id", targetMembershipId)
        .eq("organization_id", organizationId)
        .maybeSingle();

      if (!targetMem) {
        return jsonResponse({ error: "Membership not found in this organization.", code: "RESOURCE_NOT_FOUND" }, 404);
      }

      const isCallerOwner = ctx.roleKeys.includes("org_owner");
      if ((roleKey === "org_owner" || targetMem.membership_role === "owner") && !isCallerOwner) {
        return jsonResponse(
          { error: "Forbidden: only the Organization Owner can modify org_owner role assignments.", code: "OWNER_ONLY" },
          403
        );
      }

      if (targetMem.membership_role === "owner" && roleKey !== "org_owner") {
        const { data: activeOwners } = await adminSupabase
          .from("organization_memberships")
          .select("id")
          .eq("organization_id", organizationId)
          .eq("membership_role", "owner")
          .eq("status", "active");
        const remainingOwners = (activeOwners || []).filter((o: any) => o.id !== targetMembershipId);
        if (remainingOwners.length === 0) {
          return jsonResponse(
            { error: "Cannot remove org_owner role from the sole Organization Owner.", code: "LAST_OWNER_PROTECTION" },
            409
          );
        }
      }

      const { data: roleRow } = await adminSupabase
        .from("organization_roles")
        .select("*")
        .is("organization_id", null)
        .eq("role_key", roleKey)
        .maybeSingle();

      if (!roleRow?.id) {
        return jsonResponse({ error: `Role template "${roleKey}" not found.`, code: "RESOURCE_NOT_FOUND" }, 404);
      }

      const legacyRole = roleKey === "org_owner" ? "owner" : roleKey === "org_admin" ? "admin" : "member";

      await adminSupabase
        .from("membership_role_assignments")
        .delete()
        .eq("organization_id", organizationId)
        .eq("membership_id", targetMembershipId);

      await adminSupabase.from("membership_role_assignments").upsert(
        {
          organization_id: organizationId,
          membership_id: targetMembershipId,
          role_id: roleRow.id,
          assigned_by_membership_id: ctx.membership.id
        },
        { onConflict: "organization_id,membership_id,role_id" }
      );

      await adminSupabase
        .from("organization_memberships")
        .update({ membership_role: legacyRole, updated_at: new Date().toISOString() })
        .eq("id", targetMembershipId)
        .eq("organization_id", organizationId);

      await recordOrgAudit(adminSupabase, {
        organizationId,
        actorUserId: actorUser.id,
        actorMembershipId: ctx.membership.id,
        eventType: "role.assigned",
        resourceType: "organization_membership",
        resourceId: targetMembershipId,
        beforeData: { legacy_role: targetMem.membership_role },
        afterData: { role_key: roleKey, legacy_role: legacyRole }
      });

      return jsonResponse({ status: "assigned", membership_id: targetMembershipId, role_key: roleKey });
    }

    if (action === "list-organization-audit-events") {
      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, "audit.view", {
        allowInactiveOrg: true
      });
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const eventTypeFilter = body?.event_type ? String(body.event_type).trim() : null;
      const limit = Math.min(200, Math.max(1, Math.round(Number(body?.limit ?? 50) || 50)));

      let query = adminSupabase
        .from("organization_audit_events")
        .select("*")
        .eq("organization_id", organizationId);
      if (eventTypeFilter) {
        query = query.eq("event_type", eventTypeFilter);
      }
      const { data: events, error: evErr } = await query
        .order("created_at", { ascending: false })
        .limit(limit);

      if (evErr) return jsonResponse({ error: evErr.message }, 400);
      return jsonResponse({ status: "ok", events: events || [] });
    }

    // =========================================================================
    // 8. PHASE 4: BUSINESS RECORD SHARING & OWNERSHIP REASSIGNMENT
    // =========================================================================
    if (
      action === "list-record-shares" ||
      action === "share-business-record" ||
      action === "revoke-record-share" ||
      action === "reassign-record-owner"
    ) {
      const RESOURCE_TABLE_MAP: Record<
        string,
        { table: string; creatorField: string; textIdField?: string }
      > = {
        gtmos_strategy: { table: "revos_gtmos_strategies", creatorField: "creator_id" },
        mql_campaign: { table: "mql_campaigns", creatorField: "created_by" },
        mql_lead: { table: "mql_leads", creatorField: "created_by" },
        opportunity: { table: "opportunities", creatorField: "created_by" },
        pipeline_opportunity: {
          table: "pipeline_opportunities",
          creatorField: "created_by",
          textIdField: "pipeline_id"
        },
        ri_analysis_run: {
          table: "ri_analysis_runs",
          creatorField: "created_by",
          textIdField: "analysis_id"
        },
        ve_project: {
          table: "ve_projects",
          creatorField: "created_by"
        }
      };

      const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const resourceType = String(body?.resource_type || "").trim();
      const rawResourceId = String(body?.resource_id || "").trim();

      if (!RESOURCE_TABLE_MAP[resourceType]) {
        return jsonResponse(
          { error: `Unsupported resource_type: ${resourceType}`, code: "VALIDATION_ERROR" },
          400
        );
      }
      if (!rawResourceId) {
        return jsonResponse({ error: "resource_id is required.", code: "VALIDATION_ERROR" }, 400);
      }

      const requiredPerm =
        action === "list-record-shares"
          ? "revenue_record.view"
          : action === "reassign-record-owner"
            ? "revenue_record.reassign"
            : action === "share-business-record"
              ? "revenue_record.share"
              : "revenue_record.view";

      const ctx = await authorizeOrgCaller(adminSupabase, organizationId, actorUser.id, requiredPerm);
      if (!ctx.ok) return jsonResponse({ error: ctx.error, code: ctx.code }, ctx.status);

      const spec = RESOURCE_TABLE_MAP[resourceType];
      let record: any = null;
      if (UUID_RE.test(rawResourceId)) {
        const { data } = await adminSupabase
          .from(spec.table)
          .select("*")
          .eq("id", rawResourceId)
          .maybeSingle();
        record = data;
      }
      if (!record && spec.textIdField) {
        const { data } = await adminSupabase
          .from(spec.table)
          .select("*")
          .eq(spec.textIdField, rawResourceId)
          .maybeSingle();
        record = data;
      }

      if (!record) {
        return jsonResponse(
          { error: `Record not found for ${resourceType} (${rawResourceId}).`, code: "RESOURCE_NOT_FOUND" },
          404
        );
      }
      if (record.org_id && record.org_id !== organizationId) {
        return jsonResponse(
          { error: "Forbidden: record belongs to a different organization.", code: "CROSS_ORG_ACCESS_DENIED" },
          403
        );
      }
      if (!record.org_id && record[spec.creatorField] !== actorUser.id) {
        return jsonResponse(
          { error: "Forbidden: record is outside your organization workspace.", code: "CROSS_ORG_ACCESS_DENIED" },
          403
        );
      }

      const canonicalResourceId = String(record.id);
      const callerMemId = String(ctx.membership.id);
      const isOwner = record.owner_membership_id
        ? String(record.owner_membership_id) === callerMemId
        : String(record[spec.creatorField] || "") === actorUser.id;
      const hasUpdateAll = ctx.permissions.has("revenue_record.update_all");

      // Compute reporting descendants & dept-admin unit subtree for caller
      const [{ data: reportingClosure }, { data: unitClosure }, { data: allUnits }, { data: reportingRels }] =
        await Promise.all([
          adminSupabase
            .from("membership_reporting_closure")
            .select("descendant_membership_id")
            .eq("organization_id", organizationId)
            .eq("ancestor_membership_id", callerMemId),
          adminSupabase
            .from("organization_unit_closure")
            .select("ancestor_unit_id, descendant_unit_id")
            .eq("organization_id", organizationId),
          adminSupabase
            .from("organization_units")
            .select("id, parent_unit_id, manager_membership_id")
            .eq("organization_id", organizationId),
          adminSupabase
            .from("membership_reporting_relationships")
            .select("membership_id, manager_membership_id")
            .eq("organization_id", organizationId)
        ]);

      const reportingDescendants = new Set<string>(
        (reportingClosure || []).map((r: any) => String(r.descendant_membership_id))
      );
      if (reportingDescendants.size === 0 && Array.isArray(reportingRels)) {
        const subMap = new Map<string, string[]>();
        for (const rel of reportingRels) {
          const arr = subMap.get(String(rel.manager_membership_id)) || [];
          arr.push(String(rel.membership_id));
          subMap.set(String(rel.manager_membership_id), arr);
        }
        const q = [callerMemId];
        reportingDescendants.add(callerMemId);
        while (q.length > 0) {
          const cur = q.shift()!;
          for (const subId of subMap.get(cur) || []) {
            if (!reportingDescendants.has(subId)) {
              reportingDescendants.add(subId);
              q.push(subId);
            }
          }
        }
      }

      let inReportingSubtree = false;
      if (
        (ctx.roleKeys.includes("manager") || ctx.roleKeys.includes("dept_admin")) &&
        record.owner_membership_id
      ) {
        inReportingSubtree = reportingDescendants.has(String(record.owner_membership_id));
      }

      let inUnitSubtree = false;
      if (ctx.roleKeys.includes("dept_admin")) {
        const managedRootIds = new Set<string>();
        if (ctx.membership.organizational_unit_id) {
          managedRootIds.add(String(ctx.membership.organizational_unit_id));
        }
        for (const u of allUnits || []) {
          if (String(u.manager_membership_id || "") === callerMemId) {
            managedRootIds.add(String(u.id));
          }
        }
        const allowedUnitIds = new Set<string>();
        for (const uc of unitClosure || []) {
          if (managedRootIds.has(String(uc.ancestor_unit_id))) {
            allowedUnitIds.add(String(uc.descendant_unit_id));
          }
        }
        if (allowedUnitIds.size === 0 && Array.isArray(allUnits)) {
          for (const rootId of managedRootIds) {
            for (const subId of computeUnitSubtreeSet(allUnits, rootId)) {
              allowedUnitIds.add(subId);
            }
          }
        }
        let targetUnitId = record.organizational_unit_id ? String(record.organizational_unit_id) : "";
        if (!targetUnitId && record.owner_membership_id) {
          const { data: ownerMem } = await adminSupabase
            .from("organization_memberships")
            .select("organizational_unit_id")
            .eq("id", record.owner_membership_id)
            .maybeSingle();
          targetUnitId = ownerMem?.organizational_unit_id ? String(ownerMem.organizational_unit_id) : "";
        }
        if (targetUnitId && allowedUnitIds.has(targetUnitId)) {
          inUnitSubtree = true;
        }
      }

      const { data: existingShares } = await adminSupabase
        .from("record_access_shares")
        .select("*")
        .eq("organization_id", organizationId)
        .eq("resource_type", resourceType)
        .eq("resource_id", canonicalResourceId);

      const nowMs = Date.now();
      const activeShares = (existingShares || []).filter(
        (s: any) => !s.expires_at || new Date(s.expires_at).getTime() > nowMs
      );
      const callerShare = activeShares.find((s: any) => String(s.target_membership_id) === callerMemId) || null;
      const canViewRecord =
        isOwner || hasUpdateAll || inReportingSubtree || inUnitSubtree || Boolean(callerShare);

      if (action === "list-record-shares") {
        if (!canViewRecord) {
          return jsonResponse(
            { error: "Forbidden: you do not have access to view shares for this record.", code: "PERMISSION_DENIED" },
            403
          );
        }

        const targetMemIds = Array.from(
          new Set(
            activeShares
              .flatMap((s: any) => [s.target_membership_id, s.granted_by_membership_id])
              .filter(Boolean)
              .map(String)
          )
        );
        const { data: memRows } =
          targetMemIds.length > 0
            ? await adminSupabase
                .from("organization_memberships")
                .select("id, user_id, organizational_unit_id, job_title, status")
                .in("id", targetMemIds)
            : { data: [] };
        const userIds = Array.from(new Set((memRows || []).map((m: any) => m.user_id).filter(Boolean)));
        const { data: profiles } =
          userIds.length > 0
            ? await adminSupabase.from("revos_profiles").select("id, email, full_name").in("id", userIds)
            : { data: [] };

        const memById = new Map<string, any>((memRows || []).map((m: any) => [String(m.id), m]));
        const profById = new Map<string, any>((profiles || []).map((p: any) => [String(p.id), p]));

        const enrichedShares = activeShares.map((s: any) => {
          const tm = memById.get(String(s.target_membership_id));
          const tp = tm ? profById.get(String(tm.user_id)) : null;
          return {
            ...s,
            target_member: tm
              ? {
                  membership_id: tm.id,
                  user_id: tm.user_id,
                  email: tp?.email || null,
                  full_name: tp?.full_name || null,
                  job_title: tm.job_title || null,
                  organizational_unit_id: tm.organizational_unit_id || null
                }
              : null
          };
        });

        return jsonResponse({
          status: "ok",
          resource_type: resourceType,
          resource_id: canonicalResourceId,
          owner_membership_id: record.owner_membership_id || null,
          shares: enrichedShares
        });
      }

      if (action === "share-business-record") {
        const targetMembershipId = String(body?.target_membership_id || "").trim();
        const accessLevel = String(body?.access_level || "view").trim().toLowerCase();
        if (!targetMembershipId || (accessLevel !== "view" && accessLevel !== "edit")) {
          return jsonResponse(
            {
              error: "target_membership_id and valid access_level ('view' or 'edit') are required.",
              code: "VALIDATION_ERROR"
            },
            400
          );
        }

        const { data: targetMem } = await adminSupabase
          .from("organization_memberships")
          .select("*")
          .eq("id", targetMembershipId)
          .maybeSingle();

        if (!targetMem || String(targetMem.organization_id) !== organizationId) {
          return jsonResponse(
            {
              error: "Forbidden: records can only be shared with members of the same organization.",
              code: "CROSS_ORG_SHARE_FORBIDDEN"
            },
            403
          );
        }
        if (targetMem.status !== "active") {
          return jsonResponse(
            {
              error: "Forbidden: target member must have an active membership to receive a share.",
              code: "TARGET_MEMBERSHIP_INACTIVE"
            },
            403
          );
        }

        if (!canViewRecord) {
          return jsonResponse(
            { error: "Forbidden: you do not have permission to share this record.", code: "PERMISSION_DENIED" },
            403
          );
        }

        // Only record owner or org_owner/org_admin can grant 'edit' access.
        // Read-only Managers/Dept Admins cannot self-escalate subordinate records to 'edit'.
        if (accessLevel === "edit" && !isOwner && !hasUpdateAll) {
          return jsonResponse(
            {
              error:
                "Forbidden: only the record owner or Organization Administrator can grant edit rights on this record.",
              code: "SHARE_ESCALATION_FORBIDDEN"
            },
            403
          );
        }

        let savedShare: any = null;
        if (typeof adminSupabase.rpc === "function") {
          const rpcRes = await adminSupabase.rpc("uoam_share_record", {
            p_organization_id: organizationId,
            p_resource_type: resourceType,
            p_resource_id: canonicalResourceId,
            p_target_membership_id: targetMembershipId,
            p_access_level: accessLevel,
            p_granted_by_membership_id: callerMemId
          });
          if (!rpcRes?.error && rpcRes?.data) {
            savedShare = rpcRes.data;
          }
        }

        if (!savedShare) {
          const { data: upserted, error: upErr } = await adminSupabase
            .from("record_access_shares")
            .upsert(
              {
                organization_id: organizationId,
                resource_type: resourceType,
                resource_id: canonicalResourceId,
                target_membership_id: targetMembershipId,
                access_level: accessLevel,
                granted_by_membership_id: callerMemId,
                updated_at: new Date().toISOString()
              },
              { onConflict: "organization_id,resource_type,resource_id,target_membership_id" }
            )
            .select("*")
            .single();
          if (upErr) return jsonResponse({ error: upErr.message }, 400);
          savedShare = upserted;
        }

        await recordOrgAudit(adminSupabase, {
          organizationId,
          actorUserId: actorUser.id,
          actorMembershipId: callerMemId,
          eventType: "revenue_record.shared",
          resourceType,
          resourceId: canonicalResourceId,
          afterData: {
            target_membership_id: targetMembershipId,
            access_level: accessLevel
          }
        });

        return jsonResponse({ status: "shared", share: savedShare });
      }

      if (action === "revoke-record-share") {
        const targetMembershipId = String(body?.target_membership_id || "").trim();
        if (!targetMembershipId) {
          return jsonResponse({ error: "target_membership_id is required.", code: "VALIDATION_ERROR" }, 400);
        }

        const existingTargetShare =
          (existingShares || []).find((s: any) => String(s.target_membership_id) === targetMembershipId) || null;
        const canRevoke =
          isOwner ||
          hasUpdateAll ||
          targetMembershipId === callerMemId ||
          (existingTargetShare && String(existingTargetShare.granted_by_membership_id || "") === callerMemId);

        if (!canRevoke) {
          return jsonResponse(
            { error: "Forbidden: insufficient permissions to revoke this share.", code: "PERMISSION_DENIED" },
            403
          );
        }

        let revoked = false;
        if (typeof adminSupabase.rpc === "function") {
          const rpcRes = await adminSupabase.rpc("uoam_revoke_record_share", {
            p_organization_id: organizationId,
            p_resource_type: resourceType,
            p_resource_id: canonicalResourceId,
            p_target_membership_id: targetMembershipId
          });
          if (!rpcRes?.error && typeof rpcRes?.data === "boolean") {
            revoked = rpcRes.data;
          }
        }

        if (!revoked && existingTargetShare) {
          await adminSupabase
            .from("record_access_shares")
            .delete()
            .eq("organization_id", organizationId)
            .eq("resource_type", resourceType)
            .eq("resource_id", canonicalResourceId)
            .eq("target_membership_id", targetMembershipId);
          revoked = true;
        }

        await recordOrgAudit(adminSupabase, {
          organizationId,
          actorUserId: actorUser.id,
          actorMembershipId: callerMemId,
          eventType: "revenue_record.share_revoked",
          resourceType,
          resourceId: canonicalResourceId,
          beforeData: existingTargetShare
            ? { target_membership_id: targetMembershipId, access_level: existingTargetShare.access_level }
            : { target_membership_id: targetMembershipId }
        });

        return jsonResponse({ status: "revoked", revoked });
      }

      if (action === "reassign-record-owner") {
        const newOwnerMembershipId = String(body?.new_owner_membership_id || "").trim();
        if (!newOwnerMembershipId) {
          return jsonResponse({ error: "new_owner_membership_id is required.", code: "VALIDATION_ERROR" }, 400);
        }

        const canReassignSource = hasUpdateAll || isOwner || inUnitSubtree || inReportingSubtree;
        if (!canReassignSource) {
          return jsonResponse(
            {
              error: "Forbidden: you can only reassign records within your organization or reporting scope.",
              code: "REASSIGN_OUT_OF_SCOPE"
            },
            403
          );
        }

        const { data: newOwnerMem } = await adminSupabase
          .from("organization_memberships")
          .select("*")
          .eq("id", newOwnerMembershipId)
          .maybeSingle();

        if (!newOwnerMem || String(newOwnerMem.organization_id) !== organizationId) {
          return jsonResponse(
            {
              error: "Forbidden: new owner must belong to the same organization.",
              code: "CROSS_ORG_REASSIGN_FORBIDDEN"
            },
            403
          );
        }
        if (newOwnerMem.status !== "active") {
          return jsonResponse(
            {
              error: "Forbidden: new owner must hold an active organization membership.",
              code: "TARGET_MEMBERSHIP_INACTIVE"
            },
            403
          );
        }

        const prevOwnerMembershipId = record.owner_membership_id || null;
        const nextUnitId = newOwnerMem.organizational_unit_id || null;
        let reassignmentResult: any = null;

        if (typeof adminSupabase.rpc === "function") {
          const rpcRes = await adminSupabase.rpc("uoam_reassign_record_owner", {
            p_organization_id: organizationId,
            p_resource_type: resourceType,
            p_resource_id: canonicalResourceId,
            p_new_owner_membership_id: newOwnerMembershipId,
            p_actor_membership_id: callerMemId
          });
          if (!rpcRes?.error && rpcRes?.data) {
            reassignmentResult = rpcRes.data;
          }
        }

        if (!reassignmentResult) {
          // IMPORTANT: Never overwrite historical created_by / creator_id audit fields
          const { error: upErr } = await adminSupabase
            .from(spec.table)
            .update({
              owner_membership_id: newOwnerMembershipId,
              organizational_unit_id: nextUnitId,
              updated_at: new Date().toISOString()
            })
            .eq("id", canonicalResourceId)
            .eq("org_id", organizationId);

          if (upErr) return jsonResponse({ error: upErr.message }, 400);

          if (resourceType === "pipeline_opportunity" && record.pipeline_id) {
            await Promise.all([
              adminSupabase
                .from("pipeline_form_records")
                .update({
                  owner_membership_id: newOwnerMembershipId,
                  organizational_unit_id: nextUnitId,
                  updated_at: new Date().toISOString()
                })
                .eq("pipeline_id", record.pipeline_id),
              adminSupabase
                .from("pipeline_opportunity_handover_details")
                .update({
                  owner_membership_id: newOwnerMembershipId,
                  organizational_unit_id: nextUnitId,
                  updated_at: new Date().toISOString()
                })
                .eq("pipeline_id", record.pipeline_id)
            ]);
          }

          reassignmentResult = {
            resource_type: resourceType,
            resource_id: canonicalResourceId,
            previous_owner_membership_id: prevOwnerMembershipId,
            new_owner_membership_id: newOwnerMembershipId,
            organizational_unit_id: nextUnitId,
            actor_membership_id: callerMemId
          };
        }

        await recordOrgAudit(adminSupabase, {
          organizationId,
          actorUserId: actorUser.id,
          actorMembershipId: callerMemId,
          eventType: "revenue_record.reassigned",
          resourceType,
          resourceId: canonicalResourceId,
          beforeData: {
            owner_membership_id: prevOwnerMembershipId,
            organizational_unit_id: record.organizational_unit_id || null
          },
          afterData: {
            owner_membership_id: newOwnerMembershipId,
            organizational_unit_id: nextUnitId
          }
        });

        return jsonResponse({
          status: "reassigned",
          reassignment: reassignmentResult
        });
      }
    }

    return jsonResponse({ error: `Unsupported action: ${action}`, code: "UNSUPPORTED_ACTION" }, 400);
  } catch (err: any) {
    return jsonResponse({ error: err?.message || "Unexpected UOAM service error." }, 500);
  }
});
