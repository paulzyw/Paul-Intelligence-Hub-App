# RevOS FUIM — WP7 Deployment & Rollback Runbook

This runbook covers idempotent database deployment, Edge Function rollout, post-deployment verification, and safe rollback for the **RevOS Feature Usage Intelligence & Monitoring (FUIM)** system in **RevOS Console → Feature Monitoring (`activeTab === 'compliance'`)**.

---

## 1. Locked Architectural Decisions (WP1–WP7)

| # | Decision Area | Locked Choice |
| :- | :--- | :--- |
| 1 | Reporting Timezone | `America/Los_Angeles` (PT) |
| 2 | Access Role Scope | `super_admin` only (`PA-002`) for all read/export/reconcile/purge actions |
| 3 | Feature Catalog Scope | All **31 features**, dynamically synced (including `PIPE-006` / `pipe.business_case_intelligence`) |
| 4 | Heatmap & Chart Palette | `var(--accent)` from `src/index.css` (`#00a3e0` light / `#ED8936` dark) |
| 5 | Account Scope | Exclude internal/admin accounts (`super_admin`, `revos_admin`, `strategic_partner`, `PA-001`, `PA-002`) by default with `include_internal` toggle |
| 6 | Telemetry Capture Model | Hybrid Server-Verified (`ACCESS`, `VIEW`, `EXPORT`, `DENIED` client-verified; `EXECUTE` & `DENIED` server-side only) |
| 7 | Retention & Deletion | Super Admin password-reauthenticated PT Date-Range Purge across 4 historical FUIM tables (`revos_auth_audit_logs` protected) |
| 8 | Historical Entitled Denominator | Historical backfill + daily forward snapshots (`fuim_entitlement_daily_snapshots`) |

---

## 2. Deployment Environment Readiness

- **Remote Supabase deployment cannot run from this build container** (`supabase` CLI is not installed, and `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, and `SUPABASE_DB_URL` are not set in this environment).
- All 6 Edge Function entry points are **self-contained single-file bundles with zero relative imports**, ready to deploy directly via Supabase CLI, Management API, or the Supabase Dashboard Edge Function editor.
- Both SQL migrations are **fully idempotent** and safe to re-run against an already-migrated database:
  - `supabase/migrations/20270104_fuim_foundation.sql` — uses `CREATE TABLE IF NOT EXISTS`, `CREATE [UNIQUE] INDEX IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`, `DROP TRIGGER IF EXISTS` before `CREATE TRIGGER`, and `DROP POLICY IF EXISTS` before `CREATE POLICY`.
  - `supabase/migrations/20270105_fuim_historical_backfill.sql` — uses `to_regclass` guards, `ON CONFLICT (source_ref) WHERE source_ref IS NOT NULL DO NOTHING`, `ON CONFLICT (snapshot_key) DO NOTHING`, and idempotent rollup/snapshot calls.
- **No Express/server.ts routes**: `server.ts` has zero FUIM references; all telemetry and monitoring execute through Supabase Edge Functions only.

---

## 3. Step 1 — Apply SQL Migrations (Idempotent)

Apply in exact order using the Supabase SQL Editor or CLI:

1. `supabase/migrations/20270104_fuim_foundation.sql`
2. `supabase/migrations/20270105_fuim_historical_backfill.sql`

Using Supabase CLI:

```bash
supabase link --project-ref <YOUR_PROJECT_REF>
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20270104_fuim_foundation.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20270105_fuim_historical_backfill.sql
```

*(If you have already applied both migrations in Supabase SQL Editor, re-running them is safe and performs no destructive changes.)*

### Database Verification SQL

```sql
-- 1. Verify all 4 FUIM tables exist
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN (
    'feature_usage_events',
    'fuim_daily_feature_rollups',
    'fuim_entitlement_daily_snapshots',
    'fuim_entitlement_change_history'
  )
ORDER BY table_name;

-- 2. Verify zero anon privileges on all FUIM tables
SELECT table_name, grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee = 'anon'
  AND table_name IN (
    'feature_usage_events',
    'fuim_daily_feature_rollups',
    'fuim_entitlement_daily_snapshots',
    'fuim_entitlement_change_history'
  );
-- Expected: 0 rows

-- 3. Verify 31-feature catalog includes PIPE-006
SELECT feature_id, feature_key, is_active
FROM public.feature_catalog
WHERE feature_id = 'PIPE-006'
   OR feature_key = 'pipe.business_case_intelligence';

SELECT COUNT(*) AS total_catalog_features FROM public.feature_catalog;

-- 4. Verify backfill & PT rollups/snapshots populated
SELECT
  (SELECT COUNT(*) FROM public.feature_usage_events) AS events_count,
  (SELECT COUNT(*) FROM public.fuim_daily_feature_rollups) AS rollups_count,
  (SELECT COUNT(*) FROM public.fuim_entitlement_daily_snapshots) AS snapshots_count,
  (SELECT COUNT(*) FROM public.fuim_entitlement_change_history) AS history_count;
```

### Optional Daily Rollup & Entitlement Snapshot Schedule (`pg_cron`)

If `pg_cron` is enabled on your Supabase project, schedule daily PT maintenance (example runs at 08:15 UTC ≈ 00:15/01:15 PT):

```sql
SELECT cron.schedule(
  'fuim-daily-snapshot-and-rollup',
  '15 8 * * *',
  $$
    SELECT public.capture_fuim_entitlement_daily_snapshot(NULL);
    SELECT public.refresh_fuim_daily_rollups(
      ((NOW() AT TIME ZONE 'America/Los_Angeles')::date - 2),
      (NOW() AT TIME ZONE 'America/Los_Angeles')::date
    );
  $$
);
```

---

## 4. Step 2 — Deploy 6 Supabase Edge Functions

Deploy the dedicated FUIM function and all 5 instrumented engine functions. Required runtime secrets (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) are managed by Supabase automatically on deployed Edge Functions.

### Option A: Supabase CLI (Recommended)

```bash
supabase functions deploy feature-usage-monitoring
supabase functions deploy gtmos-api
supabase functions deploy lead-qualification
supabase functions deploy pipeline-assessment
supabase functions deploy revenue-intelligence
supabase functions deploy value-engineering
```

*(Deploy `feature-usage-monitoring` first so client-verified events land cleanly as soon as updated engine functions and frontend are live.)*

### Option B: Supabase Management API / Dashboard

Because every `index.ts` under those 6 directories is bundled with **zero relative imports**, you can paste or upload each `supabase/functions/<name>/index.ts` directly via the Supabase Dashboard (**Edge Functions → Deploy**) or the Management API:

- `supabase/functions/feature-usage-monitoring/index.ts`
- `supabase/functions/gtmos-api/index.ts`
- `supabase/functions/lead-qualification/index.ts`
- `supabase/functions/pipeline-assessment/index.ts`
- `supabase/functions/revenue-intelligence/index.ts`
- `supabase/functions/value-engineering/index.ts`

### Supported `feature-usage-monitoring` Actions (14 total)

- **Authenticated active users (1):** `track-client-event` (accepts `ACCESS`, `VIEW`, `EXPORT`, `DENIED`; rejects client `EXECUTE`; derives `user_id`, `organization_id`, `organizational_unit_id`, `user_role`, and `is_internal_actor` server-side)
- **`super_admin` / `PA-002` only (13):** `get-filter-metadata`, `get-overview`, `get-feature-analytics`, `get-heatmap-matrix`, `get-account-tier-analytics`, `get-organization-analytics`, `get-user-analytics`, `get-user-detail`, `list-audit-events`, `export-fuim-report`, `reconcile-rollups`, `preview-purge-fuim-data`, `purge-fuim-data`

---

## 5. Step 3 — Post-Deployment Smoke Checks

Replace `<PROJECT_URL>`, `<ANON_KEY>`, `<USER_JWT>` (non-super_admin), and `<SUPER_ADMIN_JWT>`.

```bash
# 1. Unauthenticated / anon key must return 401
curl -s -o /dev/null -w "unauth=%{http_code}\n" \
  -X POST "<PROJECT_URL>/functions/v1/feature-usage-monitoring" \
  -H "Content-Type: application/json" \
  -H "apikey: <ANON_KEY>" \
  -H "Authorization: Bearer <ANON_KEY>" \
  -d '{"action":"get-overview","payload":{"start_date":"2026-12-01","end_date":"2026-12-28"}}'

# 2. Authenticated non-super_admin must return 403 on PA-002 read endpoints
curl -s -o /dev/null -w "non_admin=%{http_code}\n" \
  -X POST "<PROJECT_URL>/functions/v1/feature-usage-monitoring" \
  -H "Content-Type: application/json" \
  -H "apikey: <ANON_KEY>" \
  -H "Authorization: Bearer <USER_JWT>" \
  -d '{"action":"get-overview","payload":{"start_date":"2026-12-01","end_date":"2026-12-28"}}'

# 3. Authenticated super_admin must return 200 on get-overview
curl -s -o /dev/null -w "super_admin=%{http_code}\n" \
  -X POST "<PROJECT_URL>/functions/v1/feature-usage-monitoring" \
  -H "Content-Type: application/json" \
  -H "apikey: <ANON_KEY>" \
  -H "Authorization: Bearer <SUPER_ADMIN_JWT>" \
  -d '{"action":"get-overview","payload":{"start_date":"2026-12-01","end_date":"2026-12-28"}}'
```

Expected: `unauth=401`, `non_admin=403`, `super_admin=200`.

### UI Smoke Checks (RevOS Console → Feature Monitoring)

1. Sign in as `super_admin`, open `/product/revos/console`, select **Feature Monitoring**.
2. Verify all 7 tabs load in both Light and Dark modes (`Overview`, `Feature Analytics`, `Time-Series Heatmap`, `Account Type`, `Organizations`, `Users`, `Event Ledger`).
3. Confirm `PIPE-006` appears in `Feature Analytics` and `Time-Series Heatmap`.
4. Confirm **Include Internal/Admin Accounts** defaults to OFF and updates metrics when toggled ON.
5. Run **Reconcile Rollups** and verify updated rollup timestamp without errors.
6. Open **Purge Data** modal and verify preview counts load (do not execute purge unless intending to delete historical data).

---

## 6. Rollback Plan (Zero Impact on Core RevOS Engines)

FUIM is intentionally isolated from all core RevOS execution paths so rollback is progressive and safe:

### Tier 1 — UI Isolation (Instant, Zero DB/Backend Impact)
- In `src/pages/RevOSConsole.tsx` (lines 49 and 2162–2163), replace `<FeatureUsageMonitoringWorkspace />` inside `{activeTab === 'compliance' && (...)}` with a static placeholder or hide the `compliance` tab button, then redeploy the frontend.
- All other RevOS Console tabs (`users`, `entitlements`, `orgs`, `licenses`) remain completely unaffected.

### Tier 2 — Client Telemetry Disable (Instant)
- In `src/apps/revos/services/fuimTelemetryService.ts`, early-return inside `trackFeatureEvent()` and `invokeFuimTracker()` (or undeploy/pause `feature-usage-monitoring`).
- All 23 instrumented modules remain functional because `trackFeatureEvent()` is fire-and-forget and wrapped in non-blocking `try { ... } catch {}`.

### Tier 3 — Backend Edge Function Isolation (Already Non-Blocking by Design)
- Every `logFuimEvent()` helper in `gtmos-api`, `lead-qualification`, `pipeline-assessment`, `revenue-intelligence`, and `value-engineering` is wrapped in a non-blocking `try { ... } catch {}` block. If `feature_usage_events` or `record_fuim_feature_event` is unavailable, rate-limited, or removed, core RevOS business logic and Gemini execution continue uninterrupted.
- If you ever need to roll back the Edge Functions completely, redeploy the prior git revision of those 5 engine functions and delete `feature-usage-monitoring`:

```bash
supabase functions delete feature-usage-monitoring
```

### Tier 4 — Database Removal (Destructive — Only if Permanently Retiring FUIM)
- Never drop `revos_auth_audit_logs`, `feature_catalog`, `role_feature_matrix`, `user_entitlements`, or `organization_engine_entitlements`.
- First drop only the 3 FUIM audit triggers on shared tables, then drop FUIM-owned tables/functions:

```sql
DROP TRIGGER IF EXISTS trg_fuim_audit_role_feature_matrix ON public.role_feature_matrix;
DROP TRIGGER IF EXISTS trg_fuim_audit_user_entitlements ON public.user_entitlements;
DROP TRIGGER IF EXISTS trg_fuim_audit_org_engine_entitlements ON public.organization_engine_entitlements;

DROP TABLE IF EXISTS public.fuim_entitlement_change_history;
DROP TABLE IF EXISTS public.fuim_entitlement_daily_snapshots;
DROP TABLE IF EXISTS public.fuim_daily_feature_rollups;
DROP TABLE IF EXISTS public.feature_usage_events;
```
