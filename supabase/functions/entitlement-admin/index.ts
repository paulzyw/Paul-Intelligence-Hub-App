import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

const VALID_CURRENCIES = new Set(["USD", "EUR", "GBP", "CNY", "JPY", "SGD", "AUD", "CAD"]);
const VALID_FOUR_DECIMAL_PRICE_REGEX = /^(?:\d+(?:\.\d{0,4})?|\.\d{0,4})$/;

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

const getPtMonthStr = (date: Date = new Date()): string => {
  return getPtTodayDateStr(date).slice(0, 7);
};

const extractBearerToken = (req: Request): string => {
  const header = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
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
  const token = extractBearerToken(req);
  if (!token || token === anonKey || token.split(".").length !== 3) {
    return { ok: false, status: 401, error: "Unauthorized: valid JWT session required." };
  }

  const { data, error } = await adminSupabase.auth.getUser(token);
  if (error || !data?.user?.id) {
    return { ok: false, status: 401, error: "Unauthorized: invalid or expired session token." };
  }

  const [{ data: profile }, { data: revosProfile }] = await Promise.all([
    adminSupabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle(),
    adminSupabase
      .from("revos_profiles")
      .select("role, is_active, account_status, expiration_date, terminated_at")
      .eq("id", data.user.id)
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

  return { ok: true, status: 200, user: data.user, callerRole: role };
};

const parsePricePerMillionInput = (raw: unknown): number | null => {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw < 0) return null;
    return Number(raw.toFixed(4));
  }
  const str = String(raw).trim();
  if (!str || str === "." || !VALID_FOUR_DECIMAL_PRICE_REGEX.test(str)) {
    return null;
  }
  const parsed = Number(str);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Number(parsed.toFixed(4));
};

const parseNonNegativeTokenCount = (raw: unknown): number | null => {
  if (raw === null || raw === undefined || raw === "") return null;
  const parsed = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed);
};

const normalizeCurrency = (raw: unknown, fallback = "USD"): string => {
  const code = String(raw || fallback).trim().toUpperCase();
  return VALID_CURRENCIES.has(code) ? code : fallback;
};

/**
 * Backend authoritative calculation for One Unit AI Credit Equivalent:
 * (inputTokenPricePerMillion * creditInputTokens / 1_000_000) +
 * (outputTokenPricePerMillion * creditOutputTokens / 1_000_000)
 *
 * Uses integer micro-unit scaling (price * 1e4) to eliminate floating-point drift.
 */
const calculateOneUnitAiCreditEquivalentBackend = (params: {
  inputTokenPricePerMillion: number;
  creditInputTokens: number;
  outputTokenPricePerMillion: number;
  creditOutputTokens: number;
}): number => {
  const inPriceScaled = Math.round(Math.max(0, params.inputTokenPricePerMillion) * 10_000);
  const outPriceScaled = Math.round(Math.max(0, params.outputTokenPricePerMillion) * 10_000);
  const inTokens = Math.max(0, Math.round(params.creditInputTokens));
  const outTokens = Math.max(0, Math.round(params.creditOutputTokens));

  const numerator = inPriceScaled * inTokens + outPriceScaled * outTokens;
  const rawResult = numerator / 10_000_000_000;
  return Number(rawResult.toFixed(10));
};

/**
 * Backend authoritative calculation for Monthly AI Credit Consumption per organization:
 * ((Input price/1M * input_token_per_month / 1,000,000) +
 *  (Output price/1M * output_token_per_month / 1,000,000)) / One Unit AI Credit Equivalent
 */
const calculateOrgMonthlyAiCreditConsumption = (
  sub: any,
  sortedCreditDefs: any[],
  currentPtMonth: string
): {
  input_token_per_month: number;
  output_token_per_month: number;
  ai_credits_consumed: number;
  is_stale_month: boolean;
} => {
  const isStaleMonth = Boolean(
    sub?.ai_credit_reset_month && sub.ai_credit_reset_month !== currentPtMonth
  );
  const inputTokens = isStaleMonth ? 0 : Math.max(0, Number(sub?.input_token_per_month || 0));
  const outputTokens = isStaleMonth ? 0 : Math.max(0, Number(sub?.output_token_per_month || 0));

  const activeDef = (sortedCreditDefs || []).find(
    (d: any) => Number(d?.one_unit_credit_equivalent || 0) > 0
  );

  if (activeDef && (inputTokens > 0 || outputTokens > 0)) {
    const inPrice = Math.max(0, Number(activeDef.input_token_price_per_million || 0));
    const outPrice = Math.max(0, Number(activeDef.output_token_price_per_million || 0));
    const oneUnitEq = Number(activeDef.one_unit_credit_equivalent);
    const totalCost = (inPrice * inputTokens) / 1_000_000 + (outPrice * outputTokens) / 1_000_000;
    const creditsConsumed = Number((totalCost / oneUnitEq).toFixed(4));
    return {
      input_token_per_month: inputTokens,
      output_token_per_month: outputTokens,
      ai_credits_consumed: creditsConsumed,
      is_stale_month: isStaleMonth
    };
  }

  return {
    input_token_per_month: inputTokens,
    output_token_per_month: outputTokens,
    ai_credits_consumed: isStaleMonth ? 0 : Number(Number(sub?.org_ai_credits_used || 0).toFixed(4)),
    is_stale_month: isStaleMonth
  };
};

const sortCreditDefinitionsAdminPriority = (creditDefs: any[], revosProfiles: any[]): any[] => {
  const roleByUserId = new Map<string, string>();
  for (const rp of revosProfiles || []) {
    if (rp?.id && rp?.role) {
      roleByUserId.set(String(rp.id), String(rp.role).toLowerCase());
    }
  }
  return [...(creditDefs || [])].sort((a, b) => {
    const aRole = roleByUserId.get(String(a?.created_by || "")) || "";
    const bRole = roleByUserId.get(String(b?.created_by || "")) || "";
    const aAdmin = aRole === "super_admin" || aRole === "revos_admin" ? 0 : 1;
    const bAdmin = bRole === "super_admin" || bRole === "revos_admin" ? 0 : 1;
    if (aAdmin !== bAdmin) return aAdmin - bAdmin;
    return new Date(b?.updated_at || 0).getTime() - new Date(a?.updated_at || 0).getTime();
  });
};

const recordAudit = async (
  adminSupabase: any,
  params: { actorUserId: string; action: string; targetUserId?: string | null; details?: Record<string, unknown> }
) => {
  try {
    await adminSupabase.from("revos_auth_audit_logs").insert({
      actor_user_id: params.actorUserId,
      target_user_id: params.targetUserId ?? null,
      action: params.action,
      details: params.details ?? {}
    });
  } catch {
    // Audit logging is non-blocking if table isn't provisioned yet
  }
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
        { error: "Backend entitlement service misconfigured: SUPABASE_SERVICE_ROLE_KEY is required." },
        500
      );
    }

    const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const caller = await authenticateAdminCaller(req, adminSupabase, anonKey);
    if (!caller.ok || !caller.user) {
      return jsonResponse({ error: caller.error || "Forbidden" }, caller.status);
    }
    const actorUser = caller.user;

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "").trim();

    // =========================================================================
    // 1. CALCULATE ONE UNIT AI CREDIT EQUIVALENT (Backend-Controlled)
    // =========================================================================
    if (action === "calculate-ai-credit-equivalent") {
      const inPrice = parsePricePerMillionInput(
        body?.input_token_price_per_million ?? body?.inputTokenPricePerMillion
      );
      if (inPrice === null) {
        return jsonResponse(
          {
            error: "Please enter a valid Input token price per million (up to 4 decimals).",
            code: "VALIDATION_ERROR"
          },
          400
        );
      }

      const outPrice = parsePricePerMillionInput(
        body?.output_token_price_per_million ?? body?.outputTokenPricePerMillion
      );
      if (outPrice === null) {
        return jsonResponse(
          {
            error: "Please enter a valid Output token price per million (up to 4 decimals).",
            code: "VALIDATION_ERROR"
          },
          400
        );
      }

      const inTokens = parseNonNegativeTokenCount(
        body?.credit_input_tokens ?? body?.creditInputTokens
      );
      if (inTokens === null) {
        return jsonResponse(
          {
            error: "Please enter a valid non-negative number of Input tokens.",
            code: "VALIDATION_ERROR"
          },
          400
        );
      }

      const outTokens = parseNonNegativeTokenCount(
        body?.credit_output_tokens ?? body?.creditOutputTokens
      );
      if (outTokens === null) {
        return jsonResponse(
          {
            error: "Please enter a valid non-negative number of Output tokens.",
            code: "VALIDATION_ERROR"
          },
          400
        );
      }

      const inputPriceCurrency = normalizeCurrency(
        body?.input_price_currency ?? body?.inputPriceCurrency,
        "USD"
      );
      const outputPriceCurrency = normalizeCurrency(
        body?.output_price_currency ?? body?.outputPriceCurrency,
        "USD"
      );
      const equivalentCurrency = normalizeCurrency(
        body?.equivalent_currency ?? body?.equivalentCurrency ?? inputPriceCurrency,
        inputPriceCurrency
      );

      const oneUnitEquivalent = calculateOneUnitAiCreditEquivalentBackend({
        inputTokenPricePerMillion: inPrice,
        creditInputTokens: inTokens,
        outputTokenPricePerMillion: outPrice,
        creditOutputTokens: outTokens
      });

      return jsonResponse({
        status: "ok",
        one_unit_credit_equivalent: oneUnitEquivalent,
        input_price_currency: inputPriceCurrency,
        input_token_price_per_million: inPrice,
        output_price_currency: outputPriceCurrency,
        output_token_price_per_million: outPrice,
        credit_input_tokens: inTokens,
        credit_output_tokens: outTokens,
        equivalent_currency: equivalentCurrency
      });
    }

    // =========================================================================
    // 2. LIST SAVED AI CREDIT DEFINITIONS (Backend-Controlled)
    // =========================================================================
    if (action === "list-ai-credit-definitions") {
      const { data: definitions, error: listErr } = await adminSupabase
        .from("ai_credit_definitions")
        .select("*")
        .order("updated_at", { ascending: false });

      if (listErr) {
        return jsonResponse({ error: listErr.message || "Failed to load AI credit definitions." }, 400);
      }

      return jsonResponse({
        status: "ok",
        definitions: definitions || []
      });
    }

    // =========================================================================
    // 3. SAVE AI CREDIT DEFINITION (Recomputes Equivalent Authoritatively)
    // =========================================================================
    if (action === "save-ai-credit-definition") {
      const aiModel = String(body?.ai_model ?? body?.aiModel ?? "").trim();
      if (!aiModel) {
        return jsonResponse({ error: "AI Model is required.", code: "VALIDATION_ERROR" }, 400);
      }

      const inPrice = parsePricePerMillionInput(
        body?.input_token_price_per_million ?? body?.inputTokenPricePerMillion
      );
      const outPrice = parsePricePerMillionInput(
        body?.output_token_price_per_million ?? body?.outputTokenPricePerMillion
      );
      const inTokens = parseNonNegativeTokenCount(
        body?.credit_input_tokens ?? body?.creditInputTokens
      );
      const outTokens = parseNonNegativeTokenCount(
        body?.credit_output_tokens ?? body?.creditOutputTokens
      );

      if (inPrice === null || outPrice === null || inTokens === null || outTokens === null) {
        return jsonResponse(
          {
            error: "Valid non-negative token prices and quantities are required.",
            code: "VALIDATION_ERROR"
          },
          400
        );
      }

      const inputPriceCurrency = normalizeCurrency(
        body?.input_price_currency ?? body?.inputPriceCurrency,
        "USD"
      );
      const outputPriceCurrency = normalizeCurrency(
        body?.output_price_currency ?? body?.outputPriceCurrency,
        "USD"
      );
      const equivalentCurrency = normalizeCurrency(
        body?.equivalent_currency ?? body?.equivalentCurrency ?? inputPriceCurrency,
        inputPriceCurrency
      );

      // Authoritative backend calculation — never blindly trust client-computed equivalent
      const oneUnitEquivalent = calculateOneUnitAiCreditEquivalentBackend({
        inputTokenPricePerMillion: inPrice,
        creditInputTokens: inTokens,
        outputTokenPricePerMillion: outPrice,
        creditOutputTokens: outTokens
      });

      const { data: savedDef, error: saveErr } = await adminSupabase
        .from("ai_credit_definitions")
        .upsert(
          {
            created_by: actorUser.id,
            updated_by: actorUser.id,
            ai_model: aiModel,
            input_price_currency: inputPriceCurrency,
            input_token_price_per_million: inPrice,
            output_price_currency: outputPriceCurrency,
            output_token_price_per_million: outPrice,
            credit_input_tokens: inTokens,
            credit_output_tokens: outTokens,
            equivalent_currency: equivalentCurrency,
            one_unit_credit_equivalent: oneUnitEquivalent,
            is_platform_global: true,
            updated_at: new Date().toISOString()
          },
          { onConflict: "created_by,ai_model" }
        )
        .select("*")
        .single();

      if (saveErr) {
        return jsonResponse({ error: saveErr.message || "Failed to save AI credit definition." }, 400);
      }

      await recordAudit(adminSupabase, {
        actorUserId: actorUser.id,
        action: "save-ai-credit-definition",
        details: {
          ai_model: aiModel,
          one_unit_credit_equivalent: oneUnitEquivalent,
          equivalent_currency: equivalentCurrency
        }
      });

      return jsonResponse({
        status: "saved",
        definition: savedDef
      });
    }

    // =========================================================================
    // 4. DELETE AI CREDIT DEFINITION (Backend-Controlled)
    // =========================================================================
    if (action === "delete-ai-credit-definition") {
      const defId = String(body?.id || "").trim();
      if (!defId) {
        return jsonResponse({ error: "id is required.", code: "VALIDATION_ERROR" }, 400);
      }

      const { error: delErr } = await adminSupabase
        .from("ai_credit_definitions")
        .delete()
        .eq("id", defId);

      if (delErr) {
        return jsonResponse({ error: delErr.message || "Failed to delete AI credit definition." }, 400);
      }

      await recordAudit(adminSupabase, {
        actorUserId: actorUser.id,
        action: "delete-ai-credit-definition",
        details: { id: defId }
      });

      return jsonResponse({
        status: "deleted",
        id: defId
      });
    }

    // =========================================================================
    // 5. CALCULATE USER ROLE TABLE AI CREDIT CONSUMPTION (Backend-Controlled)
    // =========================================================================
    if (action === "calculate-ai-credit-consumption") {
      const currentPtMonth = getPtMonthStr();
      const filterOrgIds = Array.isArray(body?.organization_ids)
        ? body.organization_ids.map((v: unknown) => String(v || "").trim()).filter(Boolean)
        : [];
      const syncSubscriptions = body?.sync_subscriptions !== false;

      const [
        { data: subscriptions, error: subErr },
        { data: creditDefs, error: defErr },
        { data: revosProfiles },
        { data: memberships }
      ] = await Promise.all([
        filterOrgIds.length > 0
          ? adminSupabase
              .from("organization_subscriptions")
              .select("*")
              .in("organization_id", filterOrgIds)
          : adminSupabase.from("organization_subscriptions").select("*"),
        adminSupabase
          .from("ai_credit_definitions")
          .select("*")
          .order("updated_at", { ascending: false }),
        adminSupabase.from("revos_profiles").select("id, org_id, role"),
        adminSupabase.from("organization_memberships").select("user_id, organization_id, status")
      ]);

      if (subErr) {
        return jsonResponse({ error: subErr.message || "Failed to read organization subscriptions." }, 400);
      }
      if (defErr) {
        return jsonResponse({ error: defErr.message || "Failed to read AI credit definitions." }, 400);
      }

      const sortedDefs = sortCreditDefinitionsAdminPriority(creditDefs || [], revosProfiles || []);
      const activeDef =
        sortedDefs.find((d: any) => Number(d?.one_unit_credit_equivalent || 0) > 0) || null;

      const byOrganizationId: Record<
        string,
        {
          organization_id: string;
          input_token_per_month: number;
          output_token_per_month: number;
          ai_credits_consumed: number;
          ai_credit_reset_month: string;
          is_stale_month: boolean;
        }
      > = {};

      const staleOrgIds: string[] = [];
      const driftedCreditUpdates: Array<{ organization_id: string; org_ai_credits_used: number }> = [];

      for (const sub of subscriptions || []) {
        const orgId = String(sub?.organization_id || "").trim();
        if (!orgId) continue;

        const computed = calculateOrgMonthlyAiCreditConsumption(sub, sortedDefs, currentPtMonth);
        byOrganizationId[orgId] = {
          organization_id: orgId,
          input_token_per_month: computed.input_token_per_month,
          output_token_per_month: computed.output_token_per_month,
          ai_credits_consumed: computed.ai_credits_consumed,
          ai_credit_reset_month: currentPtMonth,
          is_stale_month: computed.is_stale_month
        };

        if (computed.is_stale_month) {
          staleOrgIds.push(orgId);
        } else if (
          Math.abs(Number(sub?.org_ai_credits_used ?? 0) - computed.ai_credits_consumed) > 0.00005
        ) {
          driftedCreditUpdates.push({
            organization_id: orgId,
            org_ai_credits_used: computed.ai_credits_consumed
          });
        }
      }

      if (syncSubscriptions) {
        if (staleOrgIds.length > 0) {
          try {
            await adminSupabase
              .from("organization_subscriptions")
              .update({
                input_token_per_month: 0,
                output_token_per_month: 0,
                org_ai_credits_used: 0,
                ai_credit_reset_month: currentPtMonth,
                updated_at: new Date().toISOString()
              })
              .in("organization_id", staleOrgIds);
          } catch {
            // Non-blocking in case partial mock client is used
          }
        }

        if (driftedCreditUpdates.length > 0) {
          await Promise.all(
            driftedCreditUpdates.map((upd) =>
              Promise.resolve(
                adminSupabase
                  .from("organization_subscriptions")
                  .update({
                    org_ai_credits_used: upd.org_ai_credits_used,
                    updated_at: new Date().toISOString()
                  })
                  .eq("organization_id", upd.organization_id)
              ).catch(() => {})
            )
          );
        }
      }

      const memOrgByUser = new Map<string, string>();
      for (const m of memberships || []) {
        if (m?.status !== "removed" && m?.user_id && m?.organization_id && !memOrgByUser.has(m.user_id)) {
          memOrgByUser.set(String(m.user_id), String(m.organization_id));
        }
      }

      const byUserId: Record<
        string,
        {
          user_id: string;
          org_id: string | null;
          input_token_per_month: number;
          output_token_per_month: number;
          ai_credits_consumed: number;
          is_stale_month: boolean;
        }
      > = {};

      for (const rp of revosProfiles || []) {
        const uid = String(rp?.id || "").trim();
        if (!uid) continue;
        const resolvedOrgId = rp?.org_id ? String(rp.org_id) : memOrgByUser.get(uid) || null;
        const orgUsage = resolvedOrgId ? byOrganizationId[resolvedOrgId] : undefined;
        byUserId[uid] = {
          user_id: uid,
          org_id: resolvedOrgId,
          input_token_per_month: orgUsage?.input_token_per_month ?? 0,
          output_token_per_month: orgUsage?.output_token_per_month ?? 0,
          ai_credits_consumed: orgUsage?.ai_credits_consumed ?? 0,
          is_stale_month: orgUsage?.is_stale_month ?? false
        };
      }

      return jsonResponse({
        status: "ok",
        current_pt_month: currentPtMonth,
        active_definition: activeDef
          ? {
              id: activeDef.id,
              ai_model: activeDef.ai_model,
              input_token_price_per_million: Number(activeDef.input_token_price_per_million ?? 0),
              output_token_price_per_million: Number(activeDef.output_token_price_per_million ?? 0),
              one_unit_credit_equivalent: Number(activeDef.one_unit_credit_equivalent ?? 0),
              equivalent_currency: String(activeDef.equivalent_currency || "USD")
            }
          : null,
        by_organization_id: byOrganizationId,
        by_user_id: byUserId
      });
    }

    return jsonResponse({ error: `Unsupported action "${action}" in entitlement-admin.` }, 400);
  } catch (err: any) {
    return jsonResponse(
      { error: err?.message || "Unexpected error in entitlement-admin Edge Function." },
      500
    );
  }
});
