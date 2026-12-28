import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildContributionCalendarGrid,
  computeHeatCellIntensityPct,
  computeHeatLevel,
  detectFuimPeakWindows,
  formatPtHourLabel
} from "../src/apps/revos/monitoring/fuim/FuimHeatmapTab.tsx";
import {
  classifyRoleMatrixCellState,
  pivotRoleMatrixGap
} from "../src/apps/revos/monitoring/fuim/FuimAccountTierTab.tsx";
import {
  buildOrgUnitHierarchyTree,
  computeOrgTypeSplit
} from "../src/apps/revos/monitoring/fuim/FuimOrganizationAnalyticsTab.tsx";
import { splitUserLeaderboardAndLowAdoption } from "../src/apps/revos/monitoring/fuim/FuimUserAnalyticsTab.tsx";
import { FUIM_HORIZONTAL_TABS } from "../src/apps/revos/monitoring/fuim/FeatureUsageMonitoringWorkspace.tsx";
import { FUIM_PURGE_DATASET_OPTIONS } from "../src/apps/revos/monitoring/fuim/FuimPurgeModal.tsx";

const ROOT = process.cwd();

test("WP5 Heatmap: detects peak PT hour, weekday, hottest cell, and scales intensity within var(--accent) bounds", () => {
  const sampleData = {
    start_date_pt: "2026-12-01",
    end_date_pt: "2026-12-03",
    date_range: "7d",
    timezone: "America/Los_Angeles",
    include_internal: false,
    dates: ["2026-12-01", "2026-12-02", "2026-12-03"],
    features: [
      {
        feature_id: "GTMOS-000",
        feature_key: "gtmos",
        feature_name: "GTMOS Workspace",
        category: "GTMOS Engine",
        display_order: 1
      },
      {
        feature_id: "PIPE-006",
        feature_key: "pipeline.business_case_intelligence",
        feature_name: "Business Case Intelligence",
        category: "Pipeline Engine",
        display_order: 31
      }
    ],
    cells: [
      { feature_id: "GTMOS-000", pt_date: "2026-12-01", events_count: 14, unique_users: 4 },
      { feature_id: "PIPE-006", pt_date: "2026-12-01", events_count: 6, unique_users: 2 },
      { feature_id: "PIPE-006", pt_date: "2026-12-02", events_count: 42, unique_users: 11 }
    ],
    hourly_pt: [
      { pt_hour: 9, events_count: 12, unique_users: 3 },
      { pt_hour: 14, events_count: 44, unique_users: 12 }
    ],
    day_of_week_pt: [
      { pt_dow: 1, events_count: 20, unique_users: 5 },
      { pt_dow: 3, events_count: 36, unique_users: 10 }
    ]
  };

  const summary = detectFuimPeakWindows(sampleData, "events_count");

  assert.equal(summary.peakHour?.pt_hour, 14);
  assert.equal(summary.peakHour?.label, "14:00 PT");
  assert.equal(summary.peakDow?.pt_dow, 3);
  assert.equal(summary.peakDow?.label, "Wed");
  assert.equal(summary.hottestCell?.feature_id, "PIPE-006");
  assert.equal(summary.hottestCell?.pt_date, "2026-12-02");
  assert.equal(summary.maxCellMetric, 42);

  assert.equal(formatPtHourLabel(5), "05:00 PT");
  assert.equal(computeHeatCellIntensityPct(0, 42), 0);
  assert.ok(computeHeatCellIntensityPct(42, 42) >= 80);
  assert.ok(computeHeatCellIntensityPct(1, 100) >= 14);

  // Verify GitHub-style calendar grid aggregation across all features vs. single feature filter
  assert.equal(computeHeatLevel(0, 40), 0);
  assert.equal(computeHeatLevel(5, 40), 1);
  assert.equal(computeHeatLevel(18, 40), 2);
  assert.equal(computeHeatLevel(28, 40), 3);
  assert.equal(computeHeatLevel(40, 40), 4);

  const allGrid = buildContributionCalendarGrid(sampleData, { metric: "events_count" });
  assert.ok(allGrid.weeks.length >= 53, "Grid must render full GitHub-style 53-week calendar");
  assert.equal(allGrid.weeks[0].days.length, 7);
  assert.equal(allGrid.totalEvents, 62);
  assert.equal(allGrid.activeDaysCount, 2);
  assert.equal(allGrid.maxDayMetric, 42);

  const allDays = allGrid.weeks.flatMap((w) => w.days);
  const dec1 = allDays.find((d) => d.pt_date === "2026-12-01");
  assert.equal(dec1?.inWindow, true);
  assert.equal(dec1?.events_count, 20);
  assert.equal(dec1?.active_features_count, 2);
  assert.equal(dec1?.top_features[0].feature_id, "GTMOS-000");

  const dec4 = allDays.find((d) => d.pt_date === "2026-12-04");
  assert.equal(dec4?.inWindow, false);
  assert.equal(dec4?.level, 0);

  const pipeOnlyGrid = buildContributionCalendarGrid(sampleData, {
    metric: "events_count",
    featureId: "PIPE-006"
  });
  assert.equal(pipeOnlyGrid.totalEvents, 48);
  const pipeDec1 = pipeOnlyGrid.weeks.flatMap((w) => w.days).find((d) => d.pt_date === "2026-12-01");
  assert.equal(pipeDec1?.events_count, 6);
  assert.equal(pipeDec1?.active_features_count, 1);
});

test("WP5 Account Tiers: classifies entitled_active, entitled_unused gap, unentitled_blocked, and pivots rows", () => {
  assert.equal(classifyRoleMatrixCellState(true, 10), "entitled_active");
  assert.equal(classifyRoleMatrixCellState(true, 0), "entitled_unused");
  assert.equal(classifyRoleMatrixCellState(false, 2), "unentitled_blocked");
  assert.equal(classifyRoleMatrixCellState(false, 0), "not_entitled");

  const pivoted = pivotRoleMatrixGap(
    [
      {
        feature_id: "PIPE-006",
        feature_key: "pipeline.business_case_intelligence",
        feature_name: "Business Case Intelligence",
        category: "Pipeline Engine",
        display_order: 31,
        role: "free_user",
        matrix_enabled: false,
        events_count: 3,
        unique_users: 1
      },
      {
        feature_id: "PIPE-006",
        feature_key: "pipeline.business_case_intelligence",
        feature_name: "Business Case Intelligence",
        category: "Pipeline Engine",
        display_order: 31,
        role: "enterprise_user",
        matrix_enabled: true,
        events_count: 0,
        unique_users: 0
      },
      {
        feature_id: "GTMOS-000",
        feature_key: "gtmos",
        feature_name: "GTMOS Workspace",
        category: "GTMOS Engine",
        display_order: 1,
        role: "free_user",
        matrix_enabled: true,
        events_count: 25,
        unique_users: 8
      }
    ],
    [
      {
        role: "free_user",
        display_order: 1,
        is_internal: false,
        total_accounts: 10,
        matrix_enabled_features: 4,
        features_actually_used: 1,
        active_using_users: 8,
        total_events: 28,
        execute_events: 10,
        denied_events: 3,
        total_ai_credits: 12,
        account_activation_pct: 80,
        feature_breadth_pct: 25
      },
      {
        role: "enterprise_user",
        display_order: 4,
        is_internal: false,
        total_accounts: 5,
        matrix_enabled_features: 29,
        features_actually_used: 0,
        active_using_users: 0,
        total_events: 0,
        execute_events: 0,
        denied_events: 0,
        total_ai_credits: 0,
        account_activation_pct: 0,
        feature_breadth_pct: 0
      }
    ]
  );

  assert.equal(pivoted.length, 2);
  assert.equal(pivoted[0].feature_id, "GTMOS-000");
  assert.equal(pivoted[0].hasGap, false);
  assert.equal(pivoted[0].cellsByRole.free_user.state, "entitled_active");
  assert.equal(pivoted[1].feature_id, "PIPE-006");
  assert.equal(pivoted[1].hasGap, true);
  assert.equal(pivoted[1].cellsByRole.free_user.state, "unentitled_blocked");
  assert.equal(pivoted[1].cellsByRole.enterprise_user.state, "entitled_unused");
});

test("WP5 Organizations: computes Enterprise vs Personal split and reconstructs nested UOAMS tree", () => {
  const split = computeOrgTypeSplit([
    {
      organization_id: "org-e1",
      name: "Acme Corp",
      org_type: "Enterprise",
      status: "active",
      plan_code: "enterprise_annual",
      purchased_licenses: 25,
      active_members: 20,
      total_events: 500,
      execute_events: 200,
      denied_events: 4,
      active_using_users: 18,
      features_used_count: 22,
      total_ai_credits: 410
    },
    {
      organization_id: "org-p1",
      name: "Solo User",
      org_type: "Personal",
      status: "active",
      plan_code: "paid_monthly",
      purchased_licenses: 1,
      active_members: 1,
      total_events: 60,
      execute_events: 15,
      denied_events: 0,
      active_using_users: 1,
      features_used_count: 6,
      total_ai_credits: 20
    }
  ]);

  assert.equal(split.enterpriseOrgs, 1);
  assert.equal(split.enterpriseEvents, 500);
  assert.equal(split.enterpriseSeats, 25);
  assert.equal(split.personalOrgs, 1);
  assert.equal(split.personalEvents, 60);

  const tree = buildOrgUnitHierarchyTree([
    {
      unit_id: "u-child-1",
      parent_unit_id: "u-root",
      name: "West Sales",
      unit_type: "team",
      status: "active",
      depth_from_root: 1,
      direct_events: 120,
      subtree_events: 150,
      subtree_active_users: 6
    },
    {
      unit_id: "u-root",
      parent_unit_id: null,
      name: "Global Revenue",
      unit_type: "division",
      status: "active",
      depth_from_root: 0,
      direct_events: 50,
      subtree_events: 200,
      subtree_active_users: 10
    },
    {
      unit_id: "u-grandchild",
      parent_unit_id: "u-child-1",
      name: "Enterprise West Pod",
      unit_type: "pod",
      status: "active",
      depth_from_root: 2,
      direct_events: 30,
      subtree_events: 30,
      subtree_active_users: 2
    }
  ]);

  assert.equal(tree.length, 1);
  assert.equal(tree[0].unit_id, "u-root");
  assert.equal(tree[0].children.length, 1);
  assert.equal(tree[0].children[0].unit_id, "u-child-1");
  assert.equal(tree[0].children[0].children[0].unit_id, "u-grandchild");
});

test("WP5 Users: separates top active leaderboard and inactive/low-adoption cohorts cleanly", () => {
  const res = splitUserLeaderboardAndLowAdoption([
    {
      user_id: "u1",
      email: "power@acme.com",
      full_name: "Power User",
      user_role: "enterprise_user",
      organization_id: "o1",
      organization_name: "Acme",
      org_type: "Enterprise",
      total_events: 180,
      execute_events: 60,
      denied_events: 0,
      features_used_count: 14,
      ai_credits_used: 95,
      last_active_at: "2026-12-27T18:00:00Z"
    },
    {
      user_id: "u2",
      email: "single@acme.com",
      full_name: "Single Feature",
      user_role: "paid_user",
      organization_id: "o2",
      organization_name: "Single Org",
      org_type: "Personal",
      total_events: 4,
      execute_events: 1,
      denied_events: 0,
      features_used_count: 1,
      ai_credits_used: 2,
      last_active_at: "2026-12-20T10:00:00Z"
    },
    {
      user_id: "u3",
      email: "dormant@acme.com",
      full_name: "Dormant User",
      user_role: "free_user",
      organization_id: "o3",
      organization_name: "Dormant Org",
      org_type: "Personal",
      total_events: 0,
      execute_events: 0,
      denied_events: 0,
      features_used_count: 0,
      ai_credits_used: 0,
      last_active_at: null
    }
  ]);

  assert.equal(res.summary.totalRegistered, 3);
  assert.equal(res.summary.activeUsersCount, 2);
  assert.equal(res.summary.inactiveUsersCount, 1);
  assert.equal(res.activeLeaderboard[0].user_id, "u1");
  assert.deepEqual(
    res.lowAdoptionUsers.map((u) => u.user_id),
    ["u3", "u2"]
  );
});

test("WP5 Console Integration & Design Compliance: 7 pages, 4 purge tables, primary scrollbars, RevOSConsole wiring", () => {
  assert.deepEqual(
    FUIM_HORIZONTAL_TABS.map((t) => `${t.pageCode}:${t.id}`),
    [
      "FUIM-P01:overview",
      "FUIM-P02:features",
      "FUIM-P03:heatmap",
      "FUIM-P04:tiers",
      "FUIM-P05:organizations",
      "FUIM-P06:users",
      "FUIM-P07:events"
    ]
  );

  assert.deepEqual(
    FUIM_PURGE_DATASET_OPTIONS.map((d) => d.key),
    [
      "feature_usage_events",
      "fuim_daily_feature_rollups",
      "fuim_entitlement_daily_snapshots",
      "fuim_entitlement_change_history"
    ]
  );

  const consoleSrc = fs.readFileSync(path.join(ROOT, "src/pages/RevOSConsole.tsx"), "utf8");
  assert.ok(consoleSrc.includes("<FeatureUsageMonitoringWorkspace />"));
  assert.ok(consoleSrc.includes("<EntitlementMonitoringWorkspace />"));
  assert.ok(!consoleSrc.includes("FEATURE MONITORING WORKSPACE (PLACEHOLDER)"));

  const wp5Files = [
    "src/apps/revos/monitoring/fuim/FeatureUsageMonitoringWorkspace.tsx",
    "src/apps/revos/monitoring/fuim/FuimFilterBar.tsx",
    "src/apps/revos/monitoring/fuim/FuimOverviewTab.tsx",
    "src/apps/revos/monitoring/fuim/FuimFeatureAnalyticsTab.tsx",
    "src/apps/revos/monitoring/fuim/FuimHeatmapTab.tsx",
    "src/apps/revos/monitoring/fuim/FuimAccountTierTab.tsx",
    "src/apps/revos/monitoring/fuim/FuimOrganizationAnalyticsTab.tsx",
    "src/apps/revos/monitoring/fuim/FuimUserAnalyticsTab.tsx",
    "src/apps/revos/monitoring/fuim/FuimUserDetailDrawer.tsx",
    "src/apps/revos/monitoring/fuim/FuimEventLedgerTab.tsx",
    "src/apps/revos/monitoring/fuim/FuimPurgeModal.tsx"
  ];

  for (const rel of wp5Files) {
    const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(
      content.includes("custom-scrollbar-vertical") ||
        content.includes("custom-scrollbar-horizontal-neutral"),
      `${rel} must use Primary Scrolling Bar styling from src/index.css`
    );
    assert.ok(
      !content.includes("animate-pulse"),
      `${rel} must not contain fake pulsing status indicators`
    );
  }
});
