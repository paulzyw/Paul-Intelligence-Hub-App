import type { SupabaseAdminLike } from "./types.ts";

export const CUSTOMER_EFME_ROLES = [
  "free_user",
  "paid_user",
  "super_paid_user",
  "enterprise_user"
] as const;

export type CustomerEfmeRole = (typeof CUSTOMER_EFME_ROLES)[number];

export const INTERNAL_ADMIN_FEATURE_IDS = new Set(["PA-001", "PA-002"]);
export const INTERNAL_RATE_LIMIT_ENTITLEMENT_IDS = new Set(["ENT-008", "ENT-009"]);

export interface LiveFeatureCatalogEntry {
  id: string;
  feature_key: string;
  feature_name: string;
  category: string;
  description: string | null;
  display_order: number;
  is_internal_admin_only: boolean;
  role_eligibility: Record<CustomerEfmeRole, boolean>;
}

export interface LiveEntitlementRoleValue {
  value_numeric: number | null;
  value_text: string | null;
  is_unlimited: boolean;
  display_value: string;
}

export interface LiveEntitlementCatalogEntry {
  id: string;
  entitlement_key: string;
  entitlement_name: string;
  description: string | null;
  unit_label: string | null;
  value_type: string;
  reset_cadence: string | null;
  seat_scalable: boolean;
  display_order: number;
  is_internal_rate_limit: boolean;
  role_values: Record<CustomerEfmeRole, LiveEntitlementRoleValue>;
}

export interface LiveEfmeSnapshot {
  fetched_at: string;
  roles: readonly CustomerEfmeRole[];
  features: LiveFeatureCatalogEntry[];
  customer_features: LiveFeatureCatalogEntry[];
  entitlements: LiveEntitlementCatalogEntry[];
  customer_entitlements: LiveEntitlementCatalogEntry[];
  excluded_internal_feature_ids: string[];
  hidden_internal_entitlement_ids: string[];
}

export interface UoamsTableStatus {
  table: string;
  capability_codes: string[];
  reachable: boolean;
  row_count: number | null;
  error?: string;
}

export interface LiveUoamsInspection {
  inspected_at: string;
  source_available: boolean;
  tables: UoamsTableStatus[];
  implemented_by_capability_code: Record<string, boolean>;
  presentations: any[];
}

export const formatEntitlementCellDisplay = (
  valueNumeric: number | null | undefined,
  valueText: string | null | undefined,
  isUnlimited: boolean | undefined,
  seatScalable: boolean,
  role: CustomerEfmeRole,
  entitlementId: string
): string => {
  if (isUnlimited) return "Unlimited";
  const text = valueText ? String(valueText).trim() : "";
  if (text && (valueNumeric === null || valueNumeric === undefined)) {
    return text;
  }
  if (valueNumeric !== null && valueNumeric !== undefined) {
    const formatted = Number(valueNumeric).toLocaleString("en-US");
    if (role === "enterprise_user" && seatScalable) {
      return `${formatted} / seat`;
    }
    if (entitlementId === "ENT-007") {
      return `${formatted} days`;
    }
    if (entitlementId === "ENT-010" && role === "free_user") {
      return `${formatted} days`;
    }
    return text ? `${formatted} (${text})` : formatted;
  }
  if (entitlementId === "ENT-010") {
    return role === "free_user" ? "7 days" : "Purchased Period";
  }
  return text || "Configured";
};

export const readLiveEfmeAndCatalog = async (
  adminSupabase: SupabaseAdminLike,
  options: { hideInternalRateLimits?: boolean } = {}
): Promise<LiveEfmeSnapshot> => {
  const hideInternalRateLimits = options.hideInternalRateLimits !== false;

  const [
    { data: featureCatalog, error: fcErr },
    { data: roleFeatureMatrix, error: rfmErr },
    { data: entitlementCatalog, error: ecErr },
    { data: roleEntitlementMatrix, error: remErr }
  ] = await Promise.all([
    adminSupabase
      .from("feature_catalog")
      .select("id, feature_key, feature_name, category, description, display_order")
      .order("display_order", { ascending: true }),
    adminSupabase
      .from("role_feature_matrix")
      .select("role, feature_id, is_enabled")
      .in("role", [...CUSTOMER_EFME_ROLES]),
    adminSupabase
      .from("entitlement_catalog")
      .select("id, entitlement_key, entitlement_name, category, value_type, seat_scalable, unit_label, display_order, description")
      .order("display_order", { ascending: true }),
    adminSupabase
      .from("role_entitlement_matrix")
      .select("role, entitlement_id, numeric_value, period_mode, period_days, period_label")
      .in("role", [...CUSTOMER_EFME_ROLES])
  ]);

  if (fcErr) {
    throw new Error(`Failed reading live feature_catalog: ${fcErr.message}`);
  }
  if (rfmErr) {
    throw new Error(`Failed reading live role_feature_matrix: ${rfmErr.message}`);
  }
  if (ecErr) {
    throw new Error(`Failed reading live entitlement_catalog: ${ecErr.message}`);
  }
  if (remErr) {
    throw new Error(`Failed reading live role_entitlement_matrix: ${remErr.message}`);
  }

  const featureMatrixIndex = new Map<string, boolean>();
  for (const cell of roleFeatureMatrix || []) {
    const role = String(cell.role || "") as CustomerEfmeRole;
    const featId = String(cell.feature_id || "");
    if (featId && role) {
      featureMatrixIndex.set(`${role}::${featId}`, Boolean(cell.is_enabled));
    }
  }

  const entMatrixIndex = new Map<string, any>();
  for (const cell of roleEntitlementMatrix || []) {
    const role = String(cell.role || "") as CustomerEfmeRole;
    const entId = String(cell.entitlement_id || "");
    if (entId && role) {
      entMatrixIndex.set(`${role}::${entId}`, cell);
    }
  }

  const features: LiveFeatureCatalogEntry[] = (featureCatalog || []).map((row: any) => {
    const id = String(row.id);
    const isInternal = INTERNAL_ADMIN_FEATURE_IDS.has(id);
    const eligibility: Record<CustomerEfmeRole, boolean> = {
      free_user: isInternal ? false : Boolean(featureMatrixIndex.get(`free_user::${id}`)),
      paid_user: isInternal ? false : Boolean(featureMatrixIndex.get(`paid_user::${id}`)),
      super_paid_user: isInternal ? false : Boolean(featureMatrixIndex.get(`super_paid_user::${id}`)),
      enterprise_user: isInternal ? false : Boolean(featureMatrixIndex.get(`enterprise_user::${id}`))
    };

    return {
      id,
      feature_key: String(row.feature_key || ""),
      feature_name: String(row.feature_name || id),
      category: String(row.category || "Functional Engine"),
      description: row.description ?? null,
      display_order: Number(row.display_order ?? 999),
      is_internal_admin_only: isInternal,
      role_eligibility: eligibility
    };
  });

  const entitlements: LiveEntitlementCatalogEntry[] = (entitlementCatalog || []).map((row: any) => {
    const id = String(row.id);
    const seatScalable = Boolean(row.seat_scalable);
    const isInternal = INTERNAL_RATE_LIMIT_ENTITLEMENT_IDS.has(id);

    const roleValues = {} as Record<CustomerEfmeRole, LiveEntitlementRoleValue>;
    for (const role of CUSTOMER_EFME_ROLES) {
      const cell = entMatrixIndex.get(`${role}::${id}`);
      const valueNumeric =
        cell?.numeric_value !== null && cell?.numeric_value !== undefined
          ? Number(cell.numeric_value)
          : cell?.period_days !== null && cell?.period_days !== undefined
            ? Number(cell.period_days)
            : null;
      const valueText = cell?.period_label
        ? String(cell.period_label)
        : cell?.period_mode === "purchased_period"
          ? "Purchased Period"
          : cell?.period_mode === "configurable"
            ? "Configurable"
            : cell?.period_mode === "fixed_days" &&
                cell?.period_days !== null &&
                cell?.period_days !== undefined
              ? `${Number(cell.period_days)} days`
              : null;
      const isUnlimited = false;

      roleValues[role] = {
        value_numeric: valueNumeric,
        value_text: valueText,
        is_unlimited: isUnlimited,
        display_value: formatEntitlementCellDisplay(
          valueNumeric,
          valueText,
          isUnlimited,
          seatScalable,
          role,
          id
        )
      };
    }

    const derivedResetCadence =
      id === "ENT-001"
        ? "Monthly reset (PT)"
        : id === "ENT-008"
          ? "Per minute"
          : id === "ENT-009"
            ? "Per day (PT)"
            : row.category
              ? String(row.category)
              : null;

    return {
      id,
      entitlement_key: String(row.entitlement_key || ""),
      entitlement_name: String(row.entitlement_name || id),
      description: row.description ?? null,
      unit_label: row.unit_label ?? null,
      value_type: String(row.value_type || "numeric"),
      reset_cadence: derivedResetCadence,
      seat_scalable: seatScalable,
      display_order: Number(row.display_order ?? 999),
      is_internal_rate_limit: isInternal,
      role_values: roleValues
    };
  });

  const customerFeatures = features.filter((f) => !f.is_internal_admin_only);
  const customerEntitlements = entitlements.filter(
    (e) => !(hideInternalRateLimits && e.is_internal_rate_limit)
  );

  return {
    fetched_at: new Date().toISOString(),
    roles: CUSTOMER_EFME_ROLES,
    features,
    customer_features: customerFeatures,
    entitlements,
    customer_entitlements: customerEntitlements,
    excluded_internal_feature_ids: Array.from(INTERNAL_ADMIN_FEATURE_IDS),
    hidden_internal_entitlement_ids: hideInternalRateLimits
      ? Array.from(INTERNAL_RATE_LIMIT_ENTITLEMENT_IDS)
      : []
  };
};

const UOAMS_CAPABILITY_TABLE_CHECKS: Array<{ table: string; capabilityCodes: string[] }> = [
  { table: "organization_units", capabilityCodes: ["UOAMS_ORG_UNITS"] },
  { table: "membership_reporting_relationships", capabilityCodes: ["UOAMS_REPORTING_HIERARCHY"] },
  { table: "organization_roles", capabilityCodes: ["UOAMS_ORG_ROLES"] },
  { table: "membership_license_allocations", capabilityCodes: ["UOAMS_SEAT_POOLING"] },
  { table: "organization_subscriptions", capabilityCodes: ["UOAMS_SEAT_POOLING"] },
  { table: "record_access_shares", capabilityCodes: ["UOAMS_RECORD_SHARING"] }
];

export const inspectUoamsCapabilities = async (
  adminSupabase: SupabaseAdminLike,
  pricingVersionId?: string | null
): Promise<LiveUoamsInspection> => {
  const tableChecks = await Promise.all(
    UOAMS_CAPABILITY_TABLE_CHECKS.map(async ({ table, capabilityCodes }) => {
      try {
        const { count, error } = await adminSupabase
          .from(table)
          .select("*", { count: "exact", head: true });
        if (error) {
          return {
            table,
            capability_codes: capabilityCodes,
            reachable: false,
            row_count: null,
            error: error.message
          } satisfies UoamsTableStatus;
        }
        return {
          table,
          capability_codes: capabilityCodes,
          reachable: true,
          row_count: count ?? 0
        } satisfies UoamsTableStatus;
      } catch (err: any) {
        return {
          table,
          capability_codes: capabilityCodes,
          reachable: false,
          row_count: null,
          error: err?.message || "Table query failed"
        } satisfies UoamsTableStatus;
      }
    })
  );

  const implementedMap: Record<string, boolean> = {};
  for (const check of tableChecks) {
    for (const code of check.capability_codes) {
      if (!(code in implementedMap)) {
        implementedMap[code] = check.reachable;
      } else {
        implementedMap[code] = implementedMap[code] && check.reachable;
      }
    }
  }

  let presentations: any[] = [];
  if (pricingVersionId) {
    const { data, error } = await adminSupabase
      .from("pms_enterprise_capability_presentations")
      .select("*")
      .eq("pricing_version_id", pricingVersionId)
      .order("display_order", { ascending: true });
    if (!error && Array.isArray(data)) {
      presentations = data;
    }
  }

  return {
    inspected_at: new Date().toISOString(),
    source_available: tableChecks.every((t) => t.reachable),
    tables: tableChecks,
    implemented_by_capability_code: implementedMap,
    presentations
  };
};
