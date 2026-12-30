import { recordPmsAuditEvent } from "./audit.ts";
import {
  CUSTOMER_EFME_ROLES,
  INTERNAL_ADMIN_FEATURE_IDS,
  INTERNAL_RATE_LIMIT_ENTITLEMENT_IDS,
  inspectUoamsCapabilities,
  readLiveEfmeAndCatalog,
  type LiveEfmeSnapshot,
  type LiveUoamsInspection
} from "./efmeUoamsReader.ts";
import type { PmsAuthContext, SupabaseAdminLike } from "./types.ts";
import { loadFullVersionBundle, type ServiceResult } from "./versionService.ts";

export type ReconciliationSourceScope = "EFME" | "FEATURE_CATALOG" | "UOAMS" | "ALL";

export interface ReconciliationFinding {
  code: string;
  source_system: "EFME" | "FEATURE_CATALOG" | "UOAMS";
  severity: "ERROR" | "WARNING" | "INFO";
  status: "MATCH" | "DIFFERENCE" | "MISSING" | "UNVERIFIED" | "UNAVAILABLE";
  entity_type: string;
  entity_id: string;
  pms_value?: unknown;
  source_value?: unknown;
  message: string;
}

export interface ReconciliationReport {
  pricing_version_id: string;
  version_code: string;
  source_scope: ReconciliationSourceScope;
  reconciliation_status: "RECONCILED" | "DISCREPANCIES" | "FAILED";
  reconciled_at: string;
  checked_count: number;
  discrepancy_count: number;
  error_count: number;
  warning_count: number;
  sources: {
    EFME: { status: "PASSED" | "MISMATCH" | "FAILED" | "SKIPPED"; discrepancies: ReconciliationFinding[] };
    FEATURE_CATALOG: { status: "PASSED" | "MISMATCH" | "FAILED" | "SKIPPED"; discrepancies: ReconciliationFinding[] };
    UOAMS: { status: "PASSED" | "MISMATCH" | "WARNING" | "FAILED" | "SKIPPED"; discrepancies: ReconciliationFinding[] };
  };
  findings: ReconciliationFinding[];
  live_efme?: LiveEfmeSnapshot;
  live_uoams?: LiveUoamsInspection;
}

const MUTABLE_RECON_STATUSES = new Set(["DRAFT", "VALIDATED"]);

export const executeSourceReconciliation = async (
  adminSupabase: SupabaseAdminLike,
  bundle: NonNullable<Awaited<ReturnType<typeof loadFullVersionBundle>>>,
  options: {
    sourceScope?: ReconciliationSourceScope;
    hideInternalRateLimits?: boolean;
  } = {}
): Promise<ReconciliationReport> => {
  const scope = (options.sourceScope || "ALL").toUpperCase() as ReconciliationSourceScope;
  const hideInternalRateLimits = options.hideInternalRateLimits !== false;
  const version = bundle.version;
  const reconciledAt = new Date().toISOString();

  const findings: ReconciliationFinding[] = [];
  let checkedCount = 0;

  let liveEfme: LiveEfmeSnapshot | undefined;
  let efmeSourceError: string | null = null;
  if (scope === "ALL" || scope === "EFME" || scope === "FEATURE_CATALOG") {
    try {
      liveEfme = await readLiveEfmeAndCatalog(adminSupabase, { hideInternalRateLimits });
    } catch (err: any) {
      efmeSourceError = err?.message || "Unable to read authoritative EFME/Feature Catalog data.";
    }
  }

  let liveUoams: LiveUoamsInspection | undefined;
  let uoamsSourceError: string | null = null;
  if (scope === "ALL" || scope === "UOAMS") {
    try {
      liveUoams = await inspectUoamsCapabilities(adminSupabase, String(version.id));
    } catch (err: any) {
      uoamsSourceError = err?.message || "Unable to inspect authoritative UOAMS capability tables.";
    }
  }

  // 1. FEATURE CATALOG RECONCILIATION
  let fcStatus: "PASSED" | "MISMATCH" | "FAILED" | "SKIPPED" =
    scope === "ALL" || scope === "FEATURE_CATALOG" ? "PASSED" : "SKIPPED";

  if (scope === "ALL" || scope === "FEATURE_CATALOG") {
    if (!liveEfme || efmeSourceError) {
      fcStatus = "FAILED";
      findings.push({
        code: "PMS-REC-FC-UNAVAILABLE",
        source_system: "FEATURE_CATALOG",
        severity: "ERROR",
        status: "UNAVAILABLE",
        entity_type: "feature_catalog",
        entity_id: "ALL",
        message: efmeSourceError || "Feature Catalog is unavailable."
      });
    } else {
      const catalogById = new Map(liveEfme.features.map((f) => [f.id, f]));
      const presentationByFeatId = new Map(
        bundle.feature_presentations.map((fp: any) => [String(fp.feature_id), fp])
      );

      for (const fp of bundle.feature_presentations) {
        checkedCount++;
        const fid = String(fp.feature_id);
        const liveFeat = catalogById.get(fid);

        if (!liveFeat) {
          fcStatus = "MISMATCH";
          findings.push({
            code: "PMS-REC-FC-001",
            source_system: "FEATURE_CATALOG",
            severity: "ERROR",
            status: "MISSING",
            entity_type: "feature_presentation",
            entity_id: fid,
            pms_value: fp.display_name,
            source_value: null,
            message: `Feature "${fid}" in PMS presentation does not exist in authoritative feature_catalog.`
          });
          continue;
        }

        if (INTERNAL_ADMIN_FEATURE_IDS.has(fid) && (fp.is_customer_facing === true || fp.is_visible === true)) {
          fcStatus = "MISMATCH";
          findings.push({
            code: "PMS-REC-FC-002",
            source_system: "FEATURE_CATALOG",
            severity: "ERROR",
            status: "DIFFERENCE",
            entity_type: "feature_presentation",
            entity_id: fid,
            pms_value: { is_customer_facing: fp.is_customer_facing, is_visible: fp.is_visible },
            source_value: { is_internal_admin_only: true },
            message: `Internal administrative feature "${fid}" must never be marked customer-facing or visible.`
          });
        }

        if (
          !INTERNAL_ADMIN_FEATURE_IDS.has(fid) &&
          String(fp.display_name || "").trim() !== liveFeat.feature_name.trim()
        ) {
          findings.push({
            code: "PMS-REC-FC-003",
            source_system: "FEATURE_CATALOG",
            severity: "INFO",
            status: "DIFFERENCE",
            entity_type: "feature_presentation",
            entity_id: fid,
            pms_value: fp.display_name,
            source_value: liveFeat.feature_name,
            message: `PMS display_name ("${fp.display_name}") differs from catalog feature_name ("${liveFeat.feature_name}").`
          });
        }
      }

      // Check for newly added customer-facing features in feature_catalog not yet present in PMS presentations
      for (const liveFeat of liveEfme.customer_features) {
        checkedCount++;
        if (!presentationByFeatId.has(liveFeat.id)) {
          findings.push({
            code: "PMS-REC-FC-004",
            source_system: "FEATURE_CATALOG",
            severity: "WARNING",
            status: "MISSING",
            entity_type: "feature_catalog",
            entity_id: liveFeat.id,
            pms_value: null,
            source_value: liveFeat.feature_name,
            message: `Customer-facing feature "${liveFeat.id}" (${liveFeat.feature_name}) exists in live Feature Catalog but has no PMS presentation row (served via live EFME sync when enabled).`
          });
        }
      }
    }
  }

  // 2. EFME ENTITLEMENT & VALIDITY RECONCILIATION
  let efmeStatus: "PASSED" | "MISMATCH" | "FAILED" | "SKIPPED" =
    scope === "ALL" || scope === "EFME" ? "PASSED" : "SKIPPED";

  if (scope === "ALL" || scope === "EFME") {
    if (!liveEfme || efmeSourceError) {
      efmeStatus = "FAILED";
      findings.push({
        code: "PMS-REC-EFME-UNAVAILABLE",
        source_system: "EFME",
        severity: "ERROR",
        status: "UNAVAILABLE",
        entity_type: "role_entitlement_matrix",
        entity_id: "ALL",
        message: efmeSourceError || "EFME matrix source is unavailable."
      });
    } else {
      const entById = new Map(liveEfme.entitlements.map((e) => [e.id, e]));
      const presByEntId = new Map(
        bundle.entitlement_presentations.map((ep: any) => [String(ep.entitlement_id), ep])
      );

      for (const ep of bundle.entitlement_presentations) {
        checkedCount++;
        const eid = String(ep.entitlement_id);
        const liveEnt = entById.get(eid);

        if (!liveEnt) {
          efmeStatus = "MISMATCH";
          findings.push({
            code: "PMS-REC-EFME-001",
            source_system: "EFME",
            severity: "ERROR",
            status: "MISSING",
            entity_type: "entitlement_presentation",
            entity_id: eid,
            pms_value: ep.display_name,
            source_value: null,
            message: `Entitlement "${eid}" in PMS presentation does not exist in live entitlement_catalog.`
          });
          continue;
        }

        if (
          hideInternalRateLimits &&
          INTERNAL_RATE_LIMIT_ENTITLEMENT_IDS.has(eid) &&
          (ep.is_visible === true || ep.is_internal_only === false)
        ) {
          efmeStatus = "MISMATCH";
          findings.push({
            code: "PMS-REC-EFME-002",
            source_system: "EFME",
            severity: "ERROR",
            status: "DIFFERENCE",
            entity_type: "entitlement_presentation",
            entity_id: eid,
            pms_value: { is_visible: ep.is_visible, is_internal_only: ep.is_internal_only },
            source_value: { is_internal_rate_limit: true },
            message: `Internal operational rate limit "${eid}" must stay hidden when hide_internal_rate_limits policy is enabled.`
          });
        }

        if (ep.enterprise_scaling_note && !liveEnt.seat_scalable && ep.is_visible) {
          findings.push({
            code: "PMS-REC-EFME-003",
            source_system: "EFME",
            severity: "WARNING",
            status: "DIFFERENCE",
            entity_type: "entitlement_presentation",
            entity_id: eid,
            pms_value: ep.enterprise_scaling_note,
            source_value: { seat_scalable: liveEnt.seat_scalable },
            message: `Entitlement "${eid}" lists a per-seat scaling note, but EFME seat_scalable is false.`
          });
        }
      }

      // Check every live customer entitlement exists in PMS presentations
      for (const liveEnt of liveEfme.customer_entitlements) {
        checkedCount++;
        if (!presByEntId.has(liveEnt.id)) {
          findings.push({
            code: "PMS-REC-EFME-004",
            source_system: "EFME",
            severity: "WARNING",
            status: "MISSING",
            entity_type: "entitlement_catalog",
            entity_id: liveEnt.id,
            pms_value: null,
            source_value: liveEnt.entitlement_name,
            message: `Customer-facing entitlement "${liveEnt.id}" (${liveEnt.entitlement_name}) exists in EFME but has no PMS presentation row.`
          });
        }
      }

      // Reconcile Free plan validity dynamically against live EFME ENT-010 (free_user)
      const entValidity = entById.get("ENT-010");
      const freePlan = bundle.plan_configs.find(
        (pc: any) => pc.display_order === 1 || pc.cta_route === "/auth?mode=signup"
      );
      const liveFreeValidity = entValidity?.role_values?.free_user?.value_numeric;
      checkedCount++;
      if (liveFreeValidity !== null && liveFreeValidity !== undefined) {
        const parsedLiveDays = Number(liveFreeValidity);
        if (!Number.isFinite(parsedLiveDays) || parsedLiveDays < 1) {
          efmeStatus = "MISMATCH";
          findings.push({
            code: "PMS-REC-EFME-005",
            source_system: "EFME",
            severity: "ERROR",
            status: "DIFFERENCE",
            entity_type: "ENT-010",
            entity_id: "free_user",
            pms_value: freePlan?.validity_days ?? null,
            source_value: liveFreeValidity,
            message: `EFME valid_period for free_user (${liveFreeValidity}) must be a positive number of days.`
          });
        } else if (
          freePlan &&
          Number(freePlan.validity_days) !== Math.round(parsedLiveDays)
        ) {
          findings.push({
            code: "PMS-REC-EFME-005-SYNC",
            source_system: "EFME",
            severity: "INFO",
            status: "DIFFERENCE",
            entity_type: "ENT-010",
            entity_id: "free_user",
            pms_value: freePlan.validity_days ?? null,
            source_value: Math.round(parsedLiveDays),
            message: `Free plan validity_days (${freePlan.validity_days ?? "null"}) differs from live EFME ENT-010 (${Math.round(parsedLiveDays)} days). Editable drafts sync automatically on reconciliation.`
          });
        }
      }

      // Verify all 4 EFME roles have coherent matrix entries
      for (const role of CUSTOMER_EFME_ROLES) {
        checkedCount++;
        const hasAnyFeature = liveEfme.customer_features.some((f) => f.role_eligibility[role]);
        if (!hasAnyFeature) {
          efmeStatus = "MISMATCH";
          findings.push({
            code: "PMS-REC-EFME-006",
            source_system: "EFME",
            severity: "ERROR",
            status: "MISSING",
            entity_type: "role_feature_matrix",
            entity_id: role,
            message: `No customer-facing features are enabled for "${role}" in live role_feature_matrix.`
          });
        }
      }
    }
  }

  // 3. UOAMS ORGANIZATIONAL CAPABILITIES RECONCILIATION
  let uoamsStatus: "PASSED" | "MISMATCH" | "WARNING" | "FAILED" | "SKIPPED" =
    scope === "ALL" || scope === "UOAMS" ? "PASSED" : "SKIPPED";

  if (scope === "ALL" || scope === "UOAMS") {
    if (!liveUoams || uoamsSourceError) {
      uoamsStatus = "FAILED";
      findings.push({
        code: "PMS-REC-UOAMS-UNAVAILABLE",
        source_system: "UOAMS",
        severity: "ERROR",
        status: "UNAVAILABLE",
        entity_type: "uoams",
        entity_id: "ALL",
        message: uoamsSourceError || "UOAMS database tables are unavailable."
      });
    } else {
      for (const cap of bundle.enterprise_capabilities) {
        checkedCount++;
        const code = String(cap.capability_code || "");
        const implementedInDb = liveUoams.implemented_by_capability_code[code];
        const statusOk = cap.implementation_status === "VERIFIED" && cap.source_verified === true;

        if (cap.is_visible && (!statusOk || implementedInDb === false)) {
          uoamsStatus = "MISMATCH";
          findings.push({
            code: "PMS-REC-UOAMS-001",
            source_system: "UOAMS",
            severity: "ERROR",
            status: "UNVERIFIED",
            entity_type: "enterprise_capability",
            entity_id: code,
            pms_value: { is_visible: cap.is_visible, implementation_status: cap.implementation_status, source_verified: cap.source_verified },
            source_value: { implemented_in_db: implementedInDb ?? "unknown" },
            message: `Enterprise capability "${code}" is marked publicly visible but is not verified/implemented in live UOAMS.`
          });
        } else if (!cap.is_visible && !statusOk) {
          if (uoamsStatus === "PASSED") uoamsStatus = "WARNING";
          findings.push({
            code: "PMS-REC-UOAMS-002",
            source_system: "UOAMS",
            severity: "WARNING",
            status: "UNVERIFIED",
            entity_type: "enterprise_capability",
            entity_id: code,
            pms_value: cap.implementation_status,
            source_value: { implemented_in_db: implementedInDb ?? "unknown" },
            message: `Enterprise capability "${code}" is hidden and remains unverified.`
          });
        }
      }
    }
  }

  const errorCount = findings.filter((f) => f.severity === "ERROR").length;
  const warningCount = findings.filter((f) => f.severity === "WARNING").length;

  let overallStatus: "RECONCILED" | "DISCREPANCIES" | "FAILED" = "RECONCILED";
  if (fcStatus === "FAILED" || efmeStatus === "FAILED" || uoamsStatus === "FAILED") {
    overallStatus = "FAILED";
  } else if (errorCount > 0 || warningCount > 0) {
    overallStatus = "DISCREPANCIES";
  }

  return {
    pricing_version_id: String(version.id),
    version_code: String(version.version_code),
    source_scope: scope,
    reconciliation_status: overallStatus,
    reconciled_at: reconciledAt,
    checked_count: checkedCount,
    discrepancy_count: errorCount + warningCount,
    error_count: errorCount,
    warning_count: warningCount,
    sources: {
      EFME: {
        status: efmeStatus,
        discrepancies: findings.filter((f) => f.source_system === "EFME")
      },
      FEATURE_CATALOG: {
        status: fcStatus,
        discrepancies: findings.filter((f) => f.source_system === "FEATURE_CATALOG")
      },
      UOAMS: {
        status: uoamsStatus,
        discrepancies: findings.filter((f) => f.source_system === "UOAMS")
      }
    },
    findings,
    live_efme: liveEfme,
    live_uoams: liveUoams
  };
};

export const reconcilePmsSourceData = async (
  adminSupabase: SupabaseAdminLike,
  auth: PmsAuthContext,
  payload: { pricing_version_id?: string; source_scope?: ReconciliationSourceScope | string }
): Promise<ServiceResult<ReconciliationReport>> => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return { ok: false, status: 400, code: "PMS_INVALID_INPUT", message: "pricing_version_id is required." };
  }

  const rawScope = String(payload.source_scope || "ALL").trim().toUpperCase();
  if (!["ALL", "EFME", "FEATURE_CATALOG", "UOAMS"].includes(rawScope)) {
    return {
      ok: false,
      status: 400,
      code: "PMS_INVALID_INPUT",
      message: "source_scope must be ALL, EFME, FEATURE_CATALOG, or UOAMS."
    };
  }

  const bundle = await loadFullVersionBundle(adminSupabase, versionId);
  if (!bundle) {
    return { ok: false, status: 404, code: "PMS_VERSION_NOT_FOUND", message: "Pricing version not found." };
  }

  const report = await executeSourceReconciliation(adminSupabase, bundle, {
    sourceScope: rawScope as ReconciliationSourceScope,
    hideInternalRateLimits: auth.governanceSettings.hide_internal_rate_limits
  });

  // Auto-synchronize editable draft Free plan validity_days when live EFME ENT-010 updated
  if (MUTABLE_RECON_STATUSES.has(String(bundle.version.status)) && report.live_efme) {
    const liveFreeEnt = report.live_efme.entitlements.find((e) => e.id === "ENT-010");
    const rawLiveFreeDays = liveFreeEnt?.role_values?.free_user?.value_numeric;
    const syncedFreeDays =
      rawLiveFreeDays !== null && rawLiveFreeDays !== undefined && Number.isFinite(Number(rawLiveFreeDays))
        ? Math.round(Number(rawLiveFreeDays))
        : null;

    if (syncedFreeDays !== null && syncedFreeDays >= 1) {
      const { data: freePlanMeta } = await adminSupabase
        .from("pms_account_plans")
        .select("id")
        .eq("plan_code", "FREE")
        .maybeSingle();

      const freeCfg = freePlanMeta?.id
        ? bundle.plan_configs.find((pc: any) => String(pc.plan_id) === String(freePlanMeta.id))
        : bundle.plan_configs.find(
            (pc: any) => pc.display_order === 1 || pc.cta_route === "/auth?mode=signup"
          );

      if (freeCfg?.id && Number(freeCfg.validity_days) !== syncedFreeDays) {
        const { error: syncErr } = await adminSupabase
          .from("pms_plan_version_configs")
          .update({ validity_days: syncedFreeDays })
          .eq("id", freeCfg.id)
          .eq("pricing_version_id", versionId);

        if (!syncErr) {
          const syncFinding = report.findings.find((f) => f.code === "PMS-REC-EFME-005-SYNC");
          if (syncFinding) {
            syncFinding.status = "MATCH";
            syncFinding.pms_value = syncedFreeDays;
            syncFinding.message = `Free plan validity_days synchronized with live EFME ENT-010 (${syncedFreeDays} days).`;
          }
        }
      }
    }
  }

  // Persist log record cleanly without ever mutating published commercial values
  await adminSupabase.from("pms_pricing_reconciliation_logs").insert({
    pricing_version_id: versionId,
    triggered_by: auth.userId,
    source_system: rawScope,
    status: report.reconciliation_status,
    checked_count: report.checked_count,
    discrepancy_count: report.discrepancy_count,
    findings: report.findings
  });

  // Only update parent version's reconciliation flags when version is still editable (DOC-04 §12.8)
  if (MUTABLE_RECON_STATUSES.has(String(bundle.version.status))) {
    await adminSupabase
      .from("pms_pricing_versions")
      .update({
        reconciliation_status: report.reconciliation_status,
        last_reconciled_at: report.reconciled_at
      })
      .eq("id", versionId);
  }

  await recordPmsAuditEvent(adminSupabase, {
    pricingVersionId: versionId,
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: "RECONCILE_SOURCE_DATA",
    entityType: "pms_pricing_reconciliation_logs",
    entityId: versionId,
    result: report.reconciliation_status === "FAILED" ? "FAILED" : "SUCCESS",
    newValues: {
      source_scope: rawScope,
      reconciliation_status: report.reconciliation_status,
      checked_count: report.checked_count,
      discrepancy_count: report.discrepancy_count
    },
    strict: false
  });

  return {
    ok: true,
    status: 200,
    message:
      report.reconciliation_status === "RECONCILED"
        ? "Source reconciliation passed across EFME, Feature Catalog, and UOAMS."
        : report.reconciliation_status === "FAILED"
          ? "Source reconciliation could not reach one or more authoritative systems."
          : `Source reconciliation completed with ${report.discrepancy_count} finding(s).`,
    data: report
  };
};
