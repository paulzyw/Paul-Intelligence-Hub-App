import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { logFuimEvent } from "../supabase/functions/_shared/fuim-logger.ts";
import {
  FUIM_CLIENT_BATCH_SIZE,
  __resetFuimTelemetryQueueForTests,
  __setFuimTelemetryTransportForTests,
  flushFuimTelemetryQueue,
  trackFeatureEvent
} from "../src/apps/revos/services/fuimTelemetryService.ts";

const ROOT = process.cwd();

const readRepoFile = (relPath: string): string =>
  fs.readFileSync(path.join(ROOT, relPath), "utf8");

test("WP3 Edge Logger: logFuimEvent calls record_fuim_feature_event RPC with sanitized params", async () => {
  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const inserts: any[] = [];

  const mockAdmin = {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      return { data: { recorded: true }, error: null };
    },
    from: () => ({
      insert: async (row: any) => {
        inserts.push(row);
        return { error: null };
      }
    })
  };

  await logFuimEvent(mockAdmin, {
    userId: "user-123",
    featureIdentifier: "GTMOS-004",
    eventType: "EXECUTE",
    actionName: "generate_gtm_strategy",
    organizationId: "org-456",
    resourceId: "res-789",
    durationMs: 245.7,
    aiCreditsUsed: 2,
    metadata: { step: 4 }
  });

  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0].fn, "record_fuim_feature_event");
  assert.equal(rpcCalls[0].args.p_user_id, "user-123");
  assert.equal(rpcCalls[0].args.p_feature_identifier, "GTMOS-004");
  assert.equal(rpcCalls[0].args.p_event_type, "EXECUTE");
  assert.equal(rpcCalls[0].args.p_source_surface, "backend_edge");
  assert.equal(rpcCalls[0].args.p_execution_status, "success");
  assert.equal(rpcCalls[0].args.p_action_name, "generate_gtm_strategy");
  assert.equal(rpcCalls[0].args.p_organization_id, "org-456");
  assert.equal(rpcCalls[0].args.p_resource_id, "res-789");
  assert.equal(rpcCalls[0].args.p_duration_ms, 246);
  assert.equal(rpcCalls[0].args.p_ai_credits_used, 2);
  assert.equal(inserts.length, 0);
});

test("WP3 Edge Logger: falls back to direct insert on RPC failure and stays non-blocking on total failure", async () => {
  const inserts: any[] = [];

  const fallbackAdmin = {
    rpc: async () => ({ data: null, error: { message: "rpc unavailable" } }),
    from: (table: string) => {
      assert.equal(table, "feature_usage_events");
      return {
        insert: async (row: any) => {
          inserts.push(row);
          return { error: null };
        }
      };
    }
  };

  await logFuimEvent(fallbackAdmin, {
    userId: "user-123",
    featureIdentifier: "PIPE-006",
    eventType: "DENIED",
    denialReason: "Upgrade required",
    actionName: "generate_business_case"
  });

  assert.equal(inserts.length, 1);
  assert.equal(inserts[0].feature_id, "PIPE-006");
  assert.equal(inserts[0].event_type, "DENIED");
  assert.equal(inserts[0].execution_status, "denied");
  assert.equal(inserts[0].denial_reason, "Upgrade required");

  // Skip empty or workspace_default identity
  await logFuimEvent(fallbackAdmin, {
    userId: "workspace_default",
    featureIdentifier: "GTMOS-000",
    eventType: "EXECUTE"
  });
  await logFuimEvent(fallbackAdmin, {
    userId: "",
    featureIdentifier: "GTMOS-000",
    eventType: "EXECUTE"
  });
  assert.equal(inserts.length, 1);

  // Never throw even when both RPC and insert throw
  const brokenAdmin = {
    rpc: async () => {
      throw new Error("db down");
    },
    from: () => ({
      insert: async () => {
        throw new Error("insert down");
      }
    })
  };

  await assert.doesNotReject(() =>
    logFuimEvent(brokenAdmin, {
      userId: "user-123",
      featureIdentifier: "REV-000",
      eventType: "EXECUTE"
    })
  );
});

test("WP3 Backend Edge Functions: zero relative imports and complete FUIM instrumentation contracts", () => {
  const edgeEntrypoints = [
    "supabase/functions/gtmos-api/index.ts",
    "supabase/functions/lead-qualification/index.ts",
    "supabase/functions/pipeline-assessment/index.ts",
    "supabase/functions/revenue-intelligence/index.ts",
    "supabase/functions/value-engineering/index.ts"
  ];

  for (const file of edgeEntrypoints) {
    const src = readRepoFile(file);
    assert.equal(
      /from\s+["']\.\.?\//.test(src),
      false,
      `${file} must not contain relative imports so single-file Edge deployment stays valid`
    );
    assert.match(src, /logFuimEvent/, `${file} must contain logFuimEvent`);
    assert.match(src, /eventType:\s*["']DENIED["']/, `${file} must log DENIED telemetry`);
  }

  const gtmosSrc = readRepoFile("supabase/functions/gtmos-api/index.ts");
  for (const fid of [
    "GTMOS-001",
    "GTMOS-004",
    "GTMOS-008",
    "GTMOS-011",
    "GTMOS-012",
    "GTMOS-013",
    "GTMOS-000"
  ]) {
    assert.match(gtmosSrc, new RegExp(fid), `gtmos-api missing mapping for ${fid}`);
  }

  const leadSrc = readRepoFile("supabase/functions/lead-qualification/index.ts");
  for (const fid of ["LEAD-000", "LEAD-002", "LEAD-003", "LEAD-004"]) {
    assert.match(leadSrc, new RegExp(fid), `lead-qualification missing mapping for ${fid}`);
  }
  assert.match(leadSrc, /export-lead-archive/, "lead-qualification should instrument export-lead-archive");

  const pipeSrc = readRepoFile("supabase/functions/pipeline-assessment/index.ts");
  for (const fid of ["PIPE-000", "PIPE-005", "PIPE-006"]) {
    assert.match(pipeSrc, new RegExp(fid), `pipeline-assessment missing mapping for ${fid}`);
  }
  assert.match(pipeSrc, /export-pipeline-archive/, "pipeline-assessment should instrument export-pipeline-archive");

  const revSrc = readRepoFile("supabase/functions/revenue-intelligence/index.ts");
  assert.match(revSrc, /REV-000/);

  const veSrc = readRepoFile("supabase/functions/value-engineering/index.ts");
  assert.match(veSrc, /T-VE-000/);
});

test("WP3 Client Telemetry: batches ACCESS/VIEW safely, deduplicates, omits spoof fields, and flushes EXPORT/DENIED immediately", async () => {
  __resetFuimTelemetryQueueForTests();
  const invokedBatches: any[] = [];
  let sessionAuthed = true;

  __setFuimTelemetryTransportForTests({
    getSession: async () => ({
      data: {
        session: sessionAuthed
          ? { access_token: "tok-abc", user: { id: "user-abc" } }
          : null
      }
    }),
    invoke: async (fnName, opts) => {
      assert.equal(fnName, "feature-usage-monitoring");
      invokedBatches.push(opts.body);
      return { data: { ok: true }, error: null };
    }
  });

  // Track identical VIEW twice -> second should be deduplicated inside 20s window
  trackFeatureEvent({
    featureId: "PIPE-001",
    eventType: "VIEW",
    actionName: "swot_tab_open",
    resourceId: "opp-1"
  });
  trackFeatureEvent({
    featureId: "PIPE-001",
    eventType: "VIEW",
    actionName: "swot_tab_open",
    resourceId: "opp-1"
  });
  trackFeatureEvent({
    featureId: "GTMOS-000",
    eventType: "ACCESS",
    actionName: "engine_route_mount"
  });

  await flushFuimTelemetryQueue();
  assert.equal(invokedBatches.length, 1);
  assert.equal(invokedBatches[0].action, "track-client-event");
  assert.equal(invokedBatches[0].payload.events.length, 2);

  const forbiddenKeys = [
    "user_id",
    "actor_user_id",
    "created_by",
    "user_role",
    "role",
    "organization_id",
    "org_id"
  ];
  for (const evt of invokedBatches[0].payload.events) {
    for (const bad of forbiddenKeys) {
      assert.equal(bad in evt, false, `Client telemetry must never send spoofable key '${bad}'`);
    }
  }

  // Immediate flush for EXPORT and DENIED
  trackFeatureEvent({
    featureId: "T-VE-000",
    eventType: "EXPORT",
    actionName: "ve_business_case_pdf_export",
    resourceId: "bc-99"
  });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(invokedBatches.length, 2);
  assert.equal(invokedBatches[1].payload.events[0].event_type, "EXPORT");

  trackFeatureEvent({
    featureId: "PIPE-005",
    eventType: "DENIED",
    actionName: "feature_gate_blocked_click",
    denialReason: "Upgrade required"
  });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(invokedBatches.length, 3);
  assert.equal(invokedBatches[2].payload.events[0].event_type, "DENIED");

  // Unauthenticated sessions must not call backend
  sessionAuthed = false;
  trackFeatureEvent({
    featureId: "LEAD-001",
    eventType: "VIEW",
    actionName: "mql_audit_expand"
  });
  await flushFuimTelemetryQueue();
  assert.equal(invokedBatches.length, 3);

  // Batch chunking when queue exceeds FUIM_CLIENT_BATCH_SIZE
  sessionAuthed = true;
  __resetFuimTelemetryQueueForTests();
  for (let i = 0; i < FUIM_CLIENT_BATCH_SIZE + 2; i++) {
    trackFeatureEvent({
      featureId: "GTMOS-000",
      eventType: "VIEW",
      actionName: `step_${i}`,
      resourceId: `proj_${i}`
    });
  }
  await new Promise((r) => setTimeout(r, 30));
  await flushFuimTelemetryQueue();
  const totalSent = invokedBatches
    .slice(3)
    .reduce((acc, batch) => acc + batch.payload.events.length, 0);
  assert.equal(totalSent, FUIM_CLIENT_BATCH_SIZE + 2);

  // Transport failures must never throw
  __setFuimTelemetryTransportForTests({
    getSession: async () => ({
      data: { session: { access_token: "tok-abc", user: { id: "user-abc" } } }
    }),
    invoke: async () => {
      throw new Error("network timeout");
    }
  });
  trackFeatureEvent({
    featureId: "PIPE-006",
    eventType: "EXPORT",
    actionName: "json_export"
  });
  await assert.doesNotReject(() => flushFuimTelemetryQueue());

  __resetFuimTelemetryQueueForTests();
  __setFuimTelemetryTransportForTests();
});

test("WP3 Frontend Surface Coverage: route mounts, views, exports, and FeatureGate denials are wired", () => {
  const expectedWiring: Array<{ file: string; patterns: RegExp[] }> = [
    {
      file: "src/apps/revos/components/FeatureGate.tsx",
      patterns: [/trackFeatureEvent/, /eventType:\s*['"]DENIED['"]/]
    },
    {
      file: "src/apps/revos/RevOSApp.tsx",
      patterns: [/trackFeatureEvent/, /eventType:\s*['"]ACCESS['"]/, /GTMOS-000/, /LEAD-000/, /PIPE-000/, /REV-000/, /T-VE-000/, /PA-002/]
    },
    {
      file: "src/apps/revos/gtmos/GTMOSModule.tsx",
      patterns: [/GTMOS-011/, /GTMOS-013/, /GTMOS-014/, /eventType:\s*['"]VIEW['"]/]
    },
    {
      file: "src/apps/revos/gtmos/components/GTMReportReviewModal.tsx",
      patterns: [/GTMOS-014/, /eventType:\s*['"]EXPORT['"]/]
    },
    {
      file: "src/apps/revos/leads/MQLModule.tsx",
      patterns: [/LEAD-000/, /eventType:\s*['"]EXPORT['"]/]
    },
    {
      file: "src/apps/revos/leads/components/QualificationIntelligenceSection.tsx",
      patterns: [/LEAD-004/, /eventType:\s*['"]VIEW['"]/]
    },
    {
      file: "src/apps/revos/pipeline/components/PipelineIntelligenceWorkspace.tsx",
      patterns: [/PIPE-001/, /PIPE-002/, /PIPE-003/]
    },
    {
      file: "src/apps/revos/pipeline/components/BusinessCaseIntelligenceSection.tsx",
      patterns: [/PIPE-006/, /eventType:\s*['"]VIEW['"]/]
    },
    {
      file: "src/apps/revos/intelligence/RevenueIntelligenceModule.tsx",
      patterns: [/REV-000/, /eventType:\s*['"]VIEW['"]/]
    },
    {
      file: "src/apps/revos/value-engineering/components/VEBusinessCaseSynthesisView.tsx",
      patterns: [/T-VE-000/, /ve_business_case_pdf_export/, /ve_business_case_print_export/, /ve_business_case_json_export/]
    },
    {
      file: "src/apps/revos/value-engineering/components/VEValueRealizationView.tsx",
      patterns: [/T-VE-000/, /eventType:\s*['"]EXPORT['"]/]
    }
  ];

  for (const check of expectedWiring) {
    const content = readRepoFile(check.file);
    for (const pattern of check.patterns) {
      assert.match(content, pattern, `${check.file} missing expected FUIM wiring pattern ${pattern}`);
    }
  }
});
