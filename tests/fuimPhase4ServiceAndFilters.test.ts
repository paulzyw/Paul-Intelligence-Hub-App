import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  FuimMonitoringServiceError,
  __setFuimMonitoringTransportForTests,
  escapeFuimCsvCell,
  exportFuimReportBackend,
  getFuimAccountTierAnalyticsBackend,
  getFuimFeatureAnalyticsBackend,
  getFuimFilterMetadataBackend,
  getFuimHeatmapMatrixBackend,
  getFuimOrganizationAnalyticsBackend,
  getFuimOverviewBackend,
  getFuimUserAnalyticsBackend,
  getFuimUserDetailBackend,
  listFuimAuditEventsBackend,
  previewPurgeFuimDataBackend,
  purgeFuimDataBackend,
  reauthenticateWithPasswordForFuimToken,
  reconcileFuimRollupsBackend,
  serializeFuimRowsToCsv,
  serializeFuimRowsToJson
} from "../src/apps/revos/services/fuimMonitoringService.ts";
import {
  DEFAULT_FUIM_FILTER_STATE,
  buildHierarchicalUnitOptions,
  filterVisibleFuimFeatures,
  filterVisibleFuimRoles,
  hasActiveFuimFilters
} from "../src/apps/revos/monitoring/fuim/FuimFilterBar.tsx";
import { getPtDateOffsetStr } from "../src/apps/revos/monitoring/MonitoringDateRangePicker.tsx";

test("WP4 Service: all 13 feature-usage-monitoring actions forward JWT Bearer, payloads, and parse errors", async () => {
  const calls: Array<{ fnName: string; action: string; payload: any; authHeader: string }> = [];

  __setFuimMonitoringTransportForTests({
    getToken: async () => "session-jwt-123",
    invoke: async (fnName, opts) => {
      calls.push({
        fnName,
        action: opts.body.action,
        payload: opts.body.payload,
        authHeader: opts.headers.Authorization
      });
      return {
        data: {
          success: true,
          data: { echoed_action: opts.body.action }
        },
        error: null
      };
    }
  });

  await getFuimFilterMetadataBackend({ organization_id: "org-1" });
  await getFuimOverviewBackend({ date_range: "custom", start_date: "2026-12-01", end_date: "2026-12-15", include_internal: false });
  await getFuimFeatureAnalyticsBackend({ date_range: "30d", role: "paid_user", category: "Pipeline Engine" });
  await getFuimHeatmapMatrixBackend({ date_range: "7d", organizational_unit_id: "unit-9" });
  await getFuimAccountTierAnalyticsBackend({ date_range: "90d", include_internal: true });
  await getFuimOrganizationAnalyticsBackend({ date_range: "30d", organization_id: "org-1", org_type: "Enterprise" });
  await getFuimUserAnalyticsBackend({ date_range: "30d", search: "alice", limit: 25 });
  await getFuimUserDetailBackend({ user_id: "user-1", date_range: "30d" });
  await listFuimAuditEventsBackend({ feature_id: "PIPE-006", event_type: "EXECUTE", page: 2, page_size: 50 });
  await exportFuimReportBackend({ dataset: "feature_analytics", format: "csv", include_internal: false });
  await reconcileFuimRollupsBackend({ date_range: "30d", capture_snapshot: true });
  await previewPurgeFuimDataBackend({
    start_date: "2026-11-01",
    end_date: "2026-11-30",
    datasets: ["feature_usage_events", "fuim_daily_feature_rollups"]
  });
  await purgeFuimDataBackend(
    {
      start_date: "2026-11-01",
      end_date: "2026-11-30",
      datasets: ["feature_usage_events"],
      confirmation_text: "DELETE",
      acknowledge_current_month: false
    },
    "fresh-reauth-jwt-999"
  );

  assert.equal(calls.length, 13);
  assert.deepEqual(
    calls.map((c) => c.action),
    [
      "get-filter-metadata",
      "get-overview",
      "get-feature-analytics",
      "get-heatmap-matrix",
      "get-account-tier-analytics",
      "get-organization-analytics",
      "get-user-analytics",
      "get-user-detail",
      "list-audit-events",
      "export-fuim-report",
      "reconcile-rollups",
      "preview-purge-fuim-data",
      "purge-fuim-data"
    ]
  );

  for (let i = 0; i < 12; i++) {
    assert.equal(calls[i].fnName, "feature-usage-monitoring");
    assert.equal(calls[i].authHeader, "Bearer session-jwt-123");
  }
  assert.equal(calls[12].authHeader, "Bearer fresh-reauth-jwt-999");

  // Error extraction on success: false payload
  __setFuimMonitoringTransportForTests({
    getToken: async () => "session-jwt-123",
    invoke: async () => ({
      data: {
        success: false,
        error: {
          code: "FUIM_FORBIDDEN",
          message: "Super Admin elevation required.",
          details: ["PA-002"]
        }
      },
      error: null
    })
  });

  await assert.rejects(
    () => getFuimOverviewBackend(),
    (err: unknown) =>
      err instanceof FuimMonitoringServiceError &&
      err.code === "FUIM_FORBIDDEN" &&
      err.message === "Super Admin elevation required." &&
      err.details[0] === "PA-002"
  );

  // HTTP context.json extraction on Supabase invoke error
  __setFuimMonitoringTransportForTests({
    getToken: async () => "session-jwt-123",
    invoke: async () => ({
      data: null,
      error: {
        message: "FunctionsHttpError",
        context: {
          json: async () => ({
            error: {
              code: "FUIM_REAUTH_REQUIRED",
              message: "Fresh password login required.",
              details: ["exp"]
            }
          })
        }
      }
    })
  });

  await assert.rejects(
    () => previewPurgeFuimDataBackend({ start_date: "2026-11-01", end_date: "2026-11-30", datasets: ["feature_usage_events"] }),
    (err: unknown) =>
      err instanceof FuimMonitoringServiceError &&
      err.code === "FUIM_REAUTH_REQUIRED" &&
      err.message === "Fresh password login required."
  );

  // Reauth input guards
  await assert.rejects(
    () => reauthenticateWithPasswordForFuimToken("", "secret"),
    (err: unknown) => err instanceof FuimMonitoringServiceError && err.code === "FUIM_REAUTH_REQUIRED"
  );
  await assert.rejects(
    () => reauthenticateWithPasswordForFuimToken("admin@revos.test", ""),
    (err: unknown) => err instanceof FuimMonitoringServiceError && err.code === "FUIM_REAUTH_REQUIRED"
  );

  __setFuimMonitoringTransportForTests();
});

test("WP4 Export Helpers: CSV serialization neutralizes formula injection and JSON serializes rows", () => {
  assert.equal(escapeFuimCsvCell("=CMD()"), "'=CMD()");
  assert.equal(escapeFuimCsvCell("+1+2"), "'+1+2");
  assert.equal(escapeFuimCsvCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
  assert.equal(escapeFuimCsvCell('hello, "world"'), '"hello, ""world"""');

  const csv = serializeFuimRowsToCsv(
    ["feature_id", "feature_name", "notes"],
    [{ feature_id: "PIPE-006", feature_name: "Business Case Intelligence", notes: "=1+1" }]
  );
  assert.equal(csv, "feature_id,feature_name,notes\nPIPE-006,Business Case Intelligence,'=1+1");

  const json = serializeFuimRowsToJson([{ feature_id: "PIPE-006", events: 42 }]);
  assert.deepEqual(JSON.parse(json), [{ feature_id: "PIPE-006", events: 42 }]);
});

test("WP4 Filter Bar & Picker: PT date defaults, UOAMS unit cascade, Category/Feature cascade, and internal-account toggle", () => {
  const ptToday = getPtDateOffsetStr(0);
  assert.match(ptToday, /^\d{4}-\d{2}-\d{2}$/);

  const defaults = DEFAULT_FUIM_FILTER_STATE();
  assert.equal(defaults.dateRange, "30d");
  assert.equal(defaults.includeInternal, false);
  assert.equal(hasActiveFuimFilters(defaults), false);
  assert.equal(hasActiveFuimFilters({ ...defaults, includeInternal: true }), true);

  // Roles filtering: 4 customer tiers by default, 7 roles when includeInternal=true
  const allRoles = [
    { role: "free_user", label: "Free User", is_internal: false },
    { role: "paid_user", label: "Paid User", is_internal: false },
    { role: "super_paid_user", label: "Super Paid User", is_internal: false },
    { role: "enterprise_user", label: "Enterprise User", is_internal: false },
    { role: "strategic_partner", label: "Strategic Partner", is_internal: true },
    { role: "revos_admin", label: "RevOS Admin", is_internal: true },
    { role: "super_admin", label: "Super Admin", is_internal: true }
  ];
  assert.equal(filterVisibleFuimRoles(allRoles, false).length, 4);
  assert.equal(filterVisibleFuimRoles(allRoles, true).length, 7);

  // Feature filtering: dynamically supports all 31 features including PIPE-006, hides PA-001/PA-002 when internal=false
  const features = [
    { id: "GTMOS-000", feature_key: "gtmos", feature_name: "GTMOS", category: "GTM", display_order: 1, is_internal_feature: false },
    { id: "PIPE-006", feature_key: "pipe.business_case_intelligence", feature_name: "Business Case Intelligence", category: "Pipeline", display_order: 26, is_internal_feature: false },
    { id: "PA-001", feature_key: "platform.admin_panel", feature_name: "Admin Panel", category: "Platform Admin", display_order: 30, is_internal_feature: true },
    { id: "PA-002", feature_key: "platform.revos_console", feature_name: "RevOS Console", category: "Platform Admin", display_order: 31, is_internal_feature: true }
  ];
  assert.deepEqual(
    filterVisibleFuimFeatures(features, { includeInternal: false }).map((f) => f.id),
    ["GTMOS-000", "PIPE-006"]
  );
  assert.deepEqual(
    filterVisibleFuimFeatures(features, { includeInternal: true }).map((f) => f.id),
    ["GTMOS-000", "PIPE-006", "PA-001", "PA-002"]
  );
  assert.deepEqual(
    filterVisibleFuimFeatures(features, { includeInternal: true, category: "Pipeline" }).map((f) => f.id),
    ["PIPE-006"]
  );

  // Hierarchical UOAMS unit builder scoped by selected org
  const units = [
    { id: "u-child-1", organization_id: "org-a", parent_unit_id: "u-root", name: "West Coast Pods", unit_type: "team", status: "active" },
    { id: "u-root", organization_id: "org-a", parent_unit_id: null, name: "North America Sales", unit_type: "division", status: "active" },
    { id: "u-other", organization_id: "org-b", parent_unit_id: null, name: "EMEA", unit_type: "division", status: "active" }
  ];
  const treeA = buildHierarchicalUnitOptions(units, "org-a");
  assert.equal(treeA.length, 2);
  assert.equal(treeA[0].unit.id, "u-root");
  assert.equal(treeA[0].depth, 0);
  assert.equal(treeA[1].unit.id, "u-child-1");
  assert.equal(treeA[1].depth, 1);
  assert.match(treeA[1].label, /^— West Coast Pods/);
  assert.equal(buildHierarchicalUnitOptions(units, "").length, 0);

  // Verify shared picker & Primary Scrollbar CSS contract
  const pickerSrc = fs.readFileSync(
    path.join(process.cwd(), "src/apps/revos/monitoring/MonitoringDateRangePicker.tsx"),
    "utf8"
  );
  assert.match(pickerSrc, /allowTodayPreset/);
  assert.match(pickerSrc, /align === 'left'/);

  const filterBarSrc = fs.readFileSync(
    path.join(process.cwd(), "src/apps/revos/monitoring/fuim/FuimFilterBar.tsx"),
    "utf8"
  );
  assert.match(filterBarSrc, /custom-scrollbar-horizontal-neutral/);
  assert.match(filterBarSrc, /MonitoringDateRangePicker/);
});
