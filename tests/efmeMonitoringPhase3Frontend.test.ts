import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const readRepoFile = (relPath: string) =>
  fs.readFileSync(path.resolve(process.cwd(), relPath), "utf8");

test("RevOSConsole renames Usage Monitoring to Entitlement Monitoring in expanded/collapsed states and mounts workspace", () => {
  const consoleSrc = readRepoFile("src/pages/RevOSConsole.tsx");
  assert.doesNotMatch(consoleSrc, /Usage Monitoring/);
  assert.ok(consoleSrc.includes(">Entitlement Monitoring<"));
  assert.ok(consoleSrc.includes('title="Entitlement Monitoring"'));
  assert.ok(consoleSrc.includes('aria-label="Entitlement Monitoring"'));
  assert.ok(consoleSrc.includes("<EntitlementMonitoringWorkspace />"));
});

test("Conflict 4 isolation: OrganizationWorkspaceSettings remains untouched and does not mount EntitlementMonitoringWorkspace", () => {
  const orgSettingsSrc = readRepoFile("src/apps/revos/settings/OrganizationWorkspaceSettings.tsx");
  assert.doesNotMatch(orgSettingsSrc, /EntitlementMonitoringWorkspace/);
  assert.doesNotMatch(orgSettingsSrc, /entitlement-monitoring/);
});

test("EntitlementMonitoringWorkspace implements all 6 tabs in a horizontal tab bar", () => {
  const wsSrc = readRepoFile("src/apps/revos/monitoring/EntitlementMonitoringWorkspace.tsx");
  assert.ok(wsSrc.includes('role="tablist"'));
  assert.ok(wsSrc.includes('role="tab"'));
  for (const label of [
    "Overview",
    "AI Credits",
    "Resource Consumption",
    "Organization Usage",
    "Database Storage",
    "Transactions & Audit"
  ]) {
    assert.ok(wsSrc.includes(`label: '${label}'`), `Missing tab ${label}`);
  }
});

test("Monitoring formatters avoid decorative status dots and format zero-duplication EFME metrics accurately", async () => {
  const fmt = await import("../src/apps/revos/monitoring/MonitoringFormatters.ts");
  assert.equal(fmt.formatBytes(0), "0 B");
  assert.equal(fmt.formatBytes(1024 * 1024), "1.00 MB");
  assert.equal(fmt.formatCredits(1250), "1,250");
  assert.equal(fmt.formatUsd(0.055, 3), "$0.055");
  assert.equal(fmt.getRiskMeta("exhausted").label, "At Cap (100%+)");
  assert.equal(fmt.getRiskMeta("critical").label, "Critical (>=90%)");
  assert.equal(fmt.getRiskMeta("warning").label, "Warning (>=80%)");
});

test("MonitoringOrgDetailDrawer renders as a viewport-centered modal with index.css vertical and horizontal scrollbar classes", () => {
  const modalSrc = readRepoFile("src/apps/revos/monitoring/MonitoringOrgDetailDrawer.tsx");
  assert.ok(modalSrc.includes("createPortal(modalContent, document.body)"));
  assert.ok(modalSrc.includes("flex items-center justify-center"));
  assert.doesNotMatch(modalSrc, /flex justify-end/);
  assert.ok(modalSrc.includes("custom-scrollbar-vertical"));
  assert.ok(modalSrc.includes("custom-scrollbar-horizontal"));
});

test("MonitoringOverviewTab aligns all 5 KPI card scores in one row and configures Top 10 AI-Consuming Organizations 3-row Primary Scrolling Bar", () => {
  const ovSrc = readRepoFile("src/apps/revos/monitoring/MonitoringOverviewTab.tsx");
  const handlersSrc = readRepoFile("supabase/functions/_shared/entitlement-monitoring/handlersCore.ts");
  const bundleSrc = readRepoFile("supabase/functions/entitlement-monitoring/index.ts");
  const headerSlotMatches = ovSrc.match(/min-h-\[34px\] flex items-start justify-between/g) || [];
  assert.equal(headerSlotMatches.length, 5);
  assert.ok(ovSrc.includes("Top 10 AI-Consuming Organizations"));
  assert.ok(ovSrc.includes("max-h-[196px] overflow-x-auto overflow-y-auto custom-scrollbar-horizontal-neutral pr-1.5"));
  assert.ok(ovSrc.includes("h-[34px] text-text-secondary text-left"));
  assert.ok(ovSrc.includes("h-[54px] hover:bg-bg-primary/60 cursor-pointer transition-colors"));
  assert.match(handlersSrc, /top_ai_orgs:[\s\S]*?\.slice\(0, 10\)/);
  assert.match(bundleSrc, /top_ai_orgs:[\s\S]*?\.slice\(0, 10\)/);
});

test("MonitoringAiCreditsTab aligns all 6 KPI card scores and sets fixed 6-row viewport with custom-scrollbar-vertical for Monthly Archive Totals", () => {
  const aiSrc = readRepoFile("src/apps/revos/monitoring/MonitoringAiCreditsTab.tsx");
  const headerSlotMatches = aiSrc.match(/min-h-\[34px\] flex items-start justify-between/g) || [];
  assert.equal(headerSlotMatches.length, 6);
  assert.ok(aiSrc.includes("h-[192px] overflow-y-auto custom-scrollbar-vertical"));
  assert.ok(aiSrc.includes("h-7 shrink-0 px-2 rounded-md flex items-center justify-between"));
});

test("MonitoringResourcesTab aligns 5 KPI card scores with icons and paginates Recent Commercial Entity Lifecycle Events at 20 rows per page", () => {
  const resSrc = readRepoFile("src/apps/revos/monitoring/MonitoringResourcesTab.tsx");
  assert.ok(resSrc.includes("const EVENTS_PAGE_SIZE = 20;"));
  assert.ok(resSrc.includes("min-h-[34px] flex items-start justify-between"));
  assert.ok(resSrc.includes("max-h-[764px] overflow-x-auto overflow-y-auto custom-scrollbar-horizontal custom-scrollbar-vertical"));
  assert.ok(resSrc.includes("data.recent_events.slice(eventStartIndex, eventStartIndex + EVENTS_PAGE_SIZE)"));
  assert.ok(resSrc.includes("Previous"));
  assert.ok(resSrc.includes("Next"));
});

test("MonitoringStorageTab aligns 4 KPI cards and applies custom-scrollbar-horizontal to 5-row buckets, 7-row org footprints, and PostgreSQL tables", () => {
  const storageSrc = readRepoFile("src/apps/revos/monitoring/MonitoringStorageTab.tsx");
  const cssSrc = readRepoFile("src/index.css");
  const headerSlotMatches = storageSrc.match(/min-h-\[34px\] flex items-start justify-between/g) || [];
  assert.equal(headerSlotMatches.length, 4);
  assert.ok(storageSrc.includes("w-full overflow-x-auto custom-scrollbar-horizontal-neutral pb-1.5"));
  assert.ok(storageSrc.includes("max-h-[260px] overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral"));
  assert.ok(storageSrc.includes("max-h-[404px] overflow-y-auto overflow-x-auto custom-scrollbar-horizontal"));
  assert.ok(storageSrc.includes("overflow-x-auto max-h-96 overflow-y-auto custom-scrollbar-horizontal-neutral"));
  assert.match(cssSrc, /\.custom-scrollbar-horizontal::-webkit-scrollbar\s*\{[^}]*width:\s*6px;[^}]*height:\s*6px;/s);
});

test("MonitoringTransactionsTab paginates at 20 rows per page and applies custom-scrollbar-horizontal for vertical and horizontal scrolling", () => {
  const txSrc = readRepoFile("src/apps/revos/monitoring/MonitoringTransactionsTab.tsx");
  const wsSrc = readRepoFile("src/apps/revos/monitoring/EntitlementMonitoringWorkspace.tsx");
  assert.ok(txSrc.includes("const TRANSACTIONS_PAGE_SIZE = 20;"));
  assert.ok(txSrc.includes("max-h-[764px] overflow-x-auto overflow-y-auto custom-scrollbar-horizontal-neutral"));
  assert.ok(wsSrc.includes("page_size: 20"));
});

test("EntitlementMonitoringWorkspace wires custom calendar range picker beside presets and resolves custom start/end dates cleanly", async () => {
  const pickerSrc = readRepoFile("src/apps/revos/monitoring/MonitoringDateRangePicker.tsx");
  const wsSrc = readRepoFile("src/apps/revos/monitoring/EntitlementMonitoringWorkspace.tsx");
  const { resolveDateWindow } = await import("../supabase/functions/_shared/entitlement-monitoring/utils.ts");

  assert.ok(pickerSrc.includes('value="custom">Custom Range (PT)'));
  assert.ok(pickerSrc.includes("Custom PT Date Range Calendar"));
  assert.ok(pickerSrc.includes("Apply Range"));
  assert.ok(wsSrc.includes("<MonitoringDateRangePicker"));
  assert.ok(wsSrc.includes("start_date: customStartDate"));
  assert.ok(wsSrc.includes("end_date: customEndDate"));

  const win = resolveDateWindow({ date_range: "custom", start_date: "2026-12-15", end_date: "2026-12-05" });
  assert.equal(win.dateRange, "custom");
  assert.equal(win.startDatePt, "2026-12-05");
  assert.equal(win.endDatePt, "2026-12-15");
  assert.equal(win.daysInWindow, 11);
});

test("MonitoringStorageTab exposes editable DB & Storage quota benchmarks persisted via migration carry-forward", () => {
  const storageSrc = readRepoFile("src/apps/revos/monitoring/MonitoringStorageTab.tsx");
  const wsSrc = readRepoFile("src/apps/revos/monitoring/EntitlementMonitoringWorkspace.tsx");
  const migrationSql = readRepoFile("supabase/migrations/20270102_carry_forward_storage_quotas.sql");

  assert.ok(storageSrc.includes('aria-label="Edit Total Database Size quota"'));
  assert.ok(storageSrc.includes('aria-label="Edit Storage Bucket Objects quota"'));
  assert.ok(storageSrc.includes("Configure Storage Quota Benchmarks"));
  assert.ok(storageSrc.includes("createPortal("));
  assert.ok(wsSrc.includes("updateMonitoringStorageQuotasBackend"));
  assert.match(migrationSql, /SELECT s\.configured_db_quota_bytes, s\.configured_storage_quota_bytes/);
  assert.match(migrationSql, /REVOKE ALL ON FUNCTION public\.collect_revos_storage_snapshot\(TEXT, BIGINT, BIGINT\) FROM PUBLIC, anon, authenticated;/);
  assert.match(migrationSql, /GRANT EXECUTE ON FUNCTION public\.collect_revos_storage_snapshot\(TEXT, BIGINT, BIGINT\) TO service_role;/);
});

test("RevOSConsole renames GTM Compliance to Feature Monitoring placeholder and applies custom-scrollbar-horizontal to tablist", () => {
  const wsSrc = readRepoFile("src/apps/revos/monitoring/EntitlementMonitoringWorkspace.tsx");
  const consoleSrc = readRepoFile("src/pages/RevOSConsole.tsx");

  assert.match(
    wsSrc,
    /role="tablist"[\s\S]*?overflow-x-auto custom-scrollbar-horizontal/,
  );
  assert.doesNotMatch(consoleSrc, /GTM Compliance/);
  assert.ok(consoleSrc.includes(">Feature Monitoring<"));
  assert.ok(consoleSrc.includes('title="Feature Monitoring"'));
  assert.ok(consoleSrc.includes('aria-label="Feature Monitoring"'));
  assert.match(consoleSrc, /activeTab === 'compliance' &&[\s\S]*?Feature Monitoring/);
});

test("MonitoringOverviewTab adds top-right switch between Selected Window and All Recorded daily AI credit velocity", () => {
  const ovSrc = readRepoFile("src/apps/revos/monitoring/MonitoringOverviewTab.tsx");
  const wsSrc = readRepoFile("src/apps/revos/monitoring/EntitlementMonitoringWorkspace.tsx");

  assert.ok(ovSrc.includes('aria-label="Daily AI Credit Velocity range switch"'));
  assert.ok(ovSrc.includes(">Selected Window<") || ovSrc.includes("Selected Window"));
  assert.ok(ovSrc.includes("All Recorded"));
  assert.ok(ovSrc.includes("daily_ai_trend_all_time"));
  assert.ok(ovSrc.includes("buildContinuousRecordedSeries"));
  assert.ok(ovSrc.includes("overflow-x-auto custom-scrollbar-horizontal-neutral"));
  assert.ok(ovSrc.includes("allRecordedChartMinWidth"));
  assert.ok(wsSrc.includes("onFetchAllTimeTrend"));
  assert.ok(wsSrc.includes("date_range: 'all'"));
});

test("MonitoringOverviewTab adds top-right switch between 6 Months and All Recorded PT consumption history with Primary Scrolling Bar", () => {
  const ovSrc = readRepoFile("src/apps/revos/monitoring/MonitoringOverviewTab.tsx");

  assert.ok(ovSrc.includes('aria-label="PT Consumption History range switch"'));
  assert.ok(ovSrc.includes("6 Months"));
  assert.ok(ovSrc.includes("monthly_ai_trend_all_time"));
  assert.ok(ovSrc.includes("buildContinuousRecordedMonths"));
  assert.ok(ovSrc.includes("allRecordedMonthlyMinWidth"));
  const primaryBarMatches = ovSrc.match(/overflow-x-auto (?:overflow-y-auto )?custom-scrollbar-horizontal-neutral/g) || [];
  assert.equal(primaryBarMatches.length, 5);
  assert.ok(ovSrc.includes("watchlist.map((org) =>"));
  assert.ok(ovSrc.includes("recent_alerts.map((al) =>"));
});

test("MonitoringAiCreditsTab adds top-right switch between Selected Window and All Recorded with Primary Scrolling Bar", () => {
  const aiSrc = readRepoFile("src/apps/revos/monitoring/MonitoringAiCreditsTab.tsx");
  const wsSrc = readRepoFile("src/apps/revos/monitoring/EntitlementMonitoringWorkspace.tsx");

  assert.ok(aiSrc.includes('aria-label="Daily AI Credits chart range switch"'));
  assert.ok(aiSrc.includes("Selected Window"));
  assert.ok(aiSrc.includes("All Recorded"));
  assert.ok(aiSrc.includes("daily_series_all_time"));
  assert.ok(aiSrc.includes("buildContinuousDailySeries"));
  assert.ok(aiSrc.includes("overflow-x-auto custom-scrollbar-horizontal-neutral"));
  assert.ok(aiSrc.includes("allRecordedChartMinWidth"));
  assert.ok(wsSrc.includes("onFetchAllTimeDailySeries"));
});

test("MonitoringResourcesTab adds top-right switch between Selected Window and All Recorded with Primary Scrolling Bar", () => {
  const resSrc = readRepoFile("src/apps/revos/monitoring/MonitoringResourcesTab.tsx");
  const wsSrc = readRepoFile("src/apps/revos/monitoring/EntitlementMonitoringWorkspace.tsx");

  assert.ok(resSrc.includes('aria-label="Daily Commercial Record Creation Velocity range switch"'));
  assert.ok(resSrc.includes("Selected Window"));
  assert.ok(resSrc.includes("All Recorded"));
  assert.ok(resSrc.includes("timeline_daily_all_time"));
  assert.ok(resSrc.includes("buildContinuousResourceTimeline"));
  assert.ok(resSrc.includes("overflow-x-auto custom-scrollbar-horizontal-neutral"));
  assert.ok(resSrc.includes("allRecordedChartMinWidth"));
  assert.ok(wsSrc.includes("onFetchAllTimeTimeline"));
});

test("RevOS Console user table and dynamic EFME matrix tables apply Primary Scrolling Bar", () => {
  const consoleSrc = readRepoFile("src/pages/RevOSConsole.tsx");
  const entSrc = readRepoFile("src/apps/revos/components/EntitlementAccessMatrixManager.tsx");
  const featSrc = readRepoFile("src/apps/revos/components/FeatureAccessMatrixManager.tsx");

  assert.ok(consoleSrc.includes('overflow-x-auto custom-scrollbar-horizontal-neutral'));
  assert.ok(entSrc.includes('relative overflow-x-auto custom-scrollbar-horizontal-neutral'));
  assert.ok(featSrc.includes('relative overflow-x-auto custom-scrollbar-horizontal-neutral max-h-[640px] overflow-y-auto'));
});


