# Project Rules and Guidelines

## Supabase Data API Access (Post-May 2026)

To ensure compatibility with Supabase's updated Data API access policies, any SQL script that creates a new table or function in the `public` schema MUST include explicit `GRANT` statements. This ensures that the `anon`, `authenticated`, and `service_role` roles have the necessary permissions to access these objects via `supabase-js`, PostgREST, or GraphQL.

### ⚠️ IMPORTANT NOTE ON DATABASE COMPATIBILITY
* **Existing Schema & Tables**: There is **absolutely zero impact** on the existing database. No changes, updates, or modifications are required for any already deployed tables or schemas; they retain their current implicit grants and will continue working perfectly.
* **New Deployments Only**: The requirement for explicit `GRANT` SQL queries applies **exclusively to newly deployed database schemas or new tables** created in the public schema on or after October 30.

### Rule for Table Creation
When creating a new table (e.g., `public.my_table`), always append the following grants:

```sql
-- Grant access for Data API
GRANT SELECT ON public.my_table TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.my_table TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.my_table TO service_role;

-- Enable RLS (as per project standard)
ALTER TABLE public.my_table ENABLE ROW LEVEL SECURITY;
```

### Rule for Function Creation
When creating a new function accessible via RPC, append:

```sql
-- Grant execution permission
GRANT EXECUTE ON FUNCTION public.my_function(arg_type) TO anon, authenticated, service_role;
```

---

## Model Selection

- Prefer GA models over preview models.
- As of May 2026, use `gemini-3.1-flash-lite` for high-throughput, low-latency tasks.

---

## Gemini & Backend Architecture

- **Supabase Edge Functions Only**: All Gemini AI reasoning, intelligence generation, and strategic logic MUST be executed via Supabase Edge Functions (e.g., `gtmos-api`).
- **No Express AI Endpoints**: Do not create or use AI reasoning routes in `server.ts`. This bypasses hosting environment restrictions and ensures that the `GEMINI_API_KEY` remains strictly backend-side and invisible to the client.
- **Implementation Pattern**: Always use `supabase.functions.invoke('gtmos-api', { body: { action: '...', payload: { ... } } })` for AI features.

---

## RevOS User Role Hierarchy & Authorization

This role hierarchy establishes the foundation for all role-based access control (RBAC) across the RevOS platform. Maintain consistency with this definition in database schema designs, row-level security (RLS) rules, client navigation structures, and API authorizations.

| Role | Purpose |
| :--- | :--- |
| **Free User** | Limited self-service usage |
| **Paid User** | Full professional access |
| **Super Paid User** | Expanded high-volume professional access |
| **Enterprise User** | Collaborative enterprise access |
| **Strategic Partner** | Partner co-selling & strategic collaboration access |
| **RevOS Admin** | Platform operations management |
| **Super Admin** | Full system-level authority |

---

## RevOS Strict Per-User Data Isolation Protocol (Mandatory)

All new features, engines, database tables, Edge Functions, client services, and UI components across **RevOS** (GTMOS, Lead Qualification, Pipeline Assessment, and any future modules) MUST strictly enforce per-user multi-tenant data isolation across all four application layers:

1. **Zero Cross-User Access & Zero Role Bypass**:
   - Every user-created workspace record (projects, campaigns, leads, opportunities, assessments, evidence, strategies, snapshots, reports, drafts, and executive insights) belongs strictly to the authenticated creator (`auth.uid()`).
   - **No Admin/Executive Bypass**: Roles in the RBAC hierarchy above (including `Super Admin`, `RevOS Admin`, and `Strategic Partner`) govern platform/feature access only—they MUST NEVER bypass per-user record isolation or read/modify/run AI reasoning on another account's RevOS records.

2. **Database Schema & Row Level Security (RLS)**:
   - **Root Tables**: Every new root RevOS table MUST include an indexed ownership column (`created_by UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid()`, or `creator_id` / `user_id` when matching an existing engine schema).
   - **Child Tables**: Child tables MUST enforce ownership through foreign-key `EXISTS (...)` policies joining back to the root table's `auth.uid()` owner.
   - **No Anonymous or Shared Policies**: For all private RevOS tables (overriding the generic `anon` `SELECT` snippet above), explicitly `REVOKE ALL ON TABLE public.<table_name> FROM anon;`, grant `SELECT, INSERT, UPDATE, DELETE` only to `authenticated` and `service_role`, drop any permissive `USING (true)` policies, and define strict `TO authenticated` policies checking `created_by = auth.uid()` in both `USING` and `WITH CHECK`. Never allow `'workspace_default'` or `NULL` ownership fallbacks.

3. **Supabase Edge Functions**:
   - **Mandatory JWT Verification**: Every Edge Function endpoint MUST validate the caller's `Authorization: Bearer <token>` via `supabase.auth.getUser(token)` (returning `401` on missing, anon-key, malformed, or expired tokens; allowing only exact `SUPABASE_SERVICE_ROLE_KEY` for internal server-to-server calls).
   - **Record Ownership Checks**: Before reading, mutating, or calling Gemini on any entity (`pipeline_id`, `opportunity_id`, `assessment_id`, `session_id`, `leadId`, etc.), verify that the record (or its parent) is owned by `user.id` and return `403 Forbidden` on mismatch.
   - **Server-Derived Identity**: Never trust client-supplied `user_id`, `created_by`, or `'workspace_default'` strings—derive effective identity from the verified JWT user and reject conflicting client IDs with `403`.

4. **Frontend Services, Contexts & Browser Storage**:
   - **Query & Write Scoping**: Always resolve the active user via `resolveAuthenticatedRevOSUserId()` (`src/apps/revos/utils/userIsolation.ts`). Return empty results immediately if unauthenticated; filter all `SELECT`/`UPDATE`/`DELETE` queries by the owner column, and stamp ownership (`created_by` / `creator_id` / `user_id`) on every `INSERT`/`UPSERT`.
   - **User-Scoped Storage**: Never read or write RevOS domain caches, draft IDs, deleted-ID lists, or form snapshots under bare `localStorage` keys. Always use `getScopedStorageItem`, `setScopedStorageItem`, and `removeScopedStorageItem` (`revos_u_<userId>__...`).
   - **Account Switch / Sign-Out Cleanup**: Subscribe to `subscribeRevOSUserChange` in stateful modules/hooks to clear in-memory state and reload data whenever the authenticated user changes. Any new RevOS `localStorage` key prefix MUST also be registered in `WORKSPACE_CACHE_PREFIXES` inside `src/apps/revos/utils/userIsolation.ts` so `clearAllRevOSWorkspaceCaches()` scrubs it on sign-out or account switch.

5. **Verification Requirement**:
   - Every new RevOS component, database migration, or Edge Function route MUST include automated test coverage (following `tests/strictUserIsolation.test.ts`) verifying unauthenticated rejection (`401`), cross-user and `super_admin` rejection (`403`), and clean browser cache isolation across account switches.

---

## RevOS Backend-Controlled Auth & Authorization Architecture (Mandatory)

All authentication provisioning, identity administration, organization membership, role/permission assignment, feature entitlement verification, and account lifecycle enforcement across **RevOS** and this website MUST strictly follow the three-layer **Hybrid Supabase Auth + Backend-Controlled Authority** model:

1. **Layer 1 — Supabase Auth SDK (Frontend Session & Credentials Layer)**:
   - Use `@supabase/supabase-js` (`src/lib/supabase.ts`) strictly for credential login (`signInWithPassword`), Google OAuth (`signInWithOAuth`), email verification (`resend` / `verifyOtp` / `exchangeCodeForSession`), password resets (`resetPasswordForEmail` / `updateUser`), sign-out, and JWT session refresh. Never route login passwords unnecessarily through custom backend endpoints.
   - Frontend session state (`src/context/AuthContext.tsx`) MUST resolve `profile`, `accountStatus`, `organization`, `entitlements`, and `authorized` status from `revos-auth-admin` (`resolve-session-context` via `src/apps/revos/services/authAdminService.ts`).
   - **Prohibited on Frontend**: Never hardcode privileged admin email lists in client bundles, never insert/upsert `profiles`, `revos_profiles`, `organizations`, `organization_memberships`, or `user_entitlements` from browser code, and never rely on client-side state alone to gate protected operations.

2. **Layer 2 — Backend Auth & Governance Service (`supabase/functions/revos-auth-admin/index.ts`)**:
   - Self-service registration (`src/pages/Auth.tsx`) MUST invoke `registerAccountBackend()` (`action: 'register-account'`), which provisions new accounts server-side strictly as `free_user` inside a `Personal` workspace.
   - All administrative identity operations (`src/pages/RevOSConsole.tsx` via `src/apps/revos/services/authAdminService.ts`)—listing identities, provisioning accounts, inviting enterprise users (`inviteUserByEmail`), editing roles/limits/organization types, suspending/reactivating accounts (including Supabase Auth `ban_duration`), toggling per-user `user_entitlements`, terminating accounts, and triggering lifecycle maintenance—MUST execute exclusively through `revos-auth-admin` using `SUPABASE_SERVICE_ROLE_KEY`.
   - Administrative endpoints MUST verify a valid caller JWT belonging to an active `revos_admin` or `super_admin`, forbid `revos_admin` from creating/modifying/terminating `super_admin` identities, block self-suspension/self-termination, and log mutations to `public.revos_auth_audit_logs`.

3. **Layer 3 — Database Enforcement & Authorization Chain (PostgreSQL + RLS + Protected Engine Edge Functions)**:
   - **Mandatory 5-Step Engine Chain**: Every protected RevOS Edge Function (`revenue-intelligence`, `gtmos-api`, `lead-qualification`, `pipeline-assessment`, and any future module) MUST validate the caller JWT via `supabase.auth.getUser(token)` and execute `verify_revos_authorization(p_user_id, p_feature_key)` before running business logic or Gemini reasoning:
     `Validate JWT` → `Verify Account Status` (`active`, non-suspended, non-terminated, non-expired) → `Verify Organization Membership` (`organizations` & `organization_memberships` active) → `Verify Assigned Role` → `Verify Feature Entitlement` (`user_entitlements` override + `role_permissions`).
   - **Database Anti-Escalation**: `public.handle_new_user()` MUST ignore client-supplied signup metadata roles and default to `'free_user'`. `public.prevent_client_privilege_escalation()` triggers MUST block non-`service_role` mutations to `role`, `is_active`, `account_status`, `org_id`, `organization_type`, `expiration_date`, and quotas.
   - **Least-Privilege Grants & Lifecycle Jobs**: Revoke `anon` on governance/profile tables and keep `revos_auth_audit_logs`, `verify_revos_authorization`, `process_expired_revos_accounts`, and `purge_terminated_revos_accounts` strictly `service_role`-only (`supabase/migrations/20261209_backend_controlled_auth_rbac.sql`). Never expose `SUPABASE_SERVICE_ROLE_KEY` to the frontend.
   - **Regression Verification**: Any new auth route, entitlement key, or protected Edge Function MUST maintain passing coverage in `tests/backendAuthRbac.test.ts`.

---

## RevOS Entitlement & Feature Matrix Engine (EFME) Protocol (Mandatory)

All new or updated RevOS engines, sub-features, AI capabilities, and commercial resource limits MUST integrate with the backend-controlled **Entitlement & Feature Matrix Engine (EFME)**. EFME governs **which features** each of the 7 RevOS account types can access and **how much capacity, AI credits, rate limit, seats, and validity/retention** they are entitled to use.

1. **Authoritative Database & Code Sources**:
   - **Feature Matrix (`public.feature_catalog`, `public.role_feature_matrix`)**: Currently defines 30 canonical features × 7 roles (`210` matrix cells), supporting dual-key lookup by Matrix ID (e.g., `GTMOS-000`, `T-VE-000`, `PA-002`) or semantic `feature_key` (e.g., `gtmos`, `value_engineering`, `platform.revos_console`). Implemented in `supabase/migrations/20261219_dynamic_feature_matrix.sql`.
   - **Entitlement Matrix (`public.entitlement_catalog`, `public.role_entitlement_matrix`)**: Currently defines 10 quantitative entitlements (`ENT-001`–`ENT-010`) × 7 roles (`70` matrix cells), plus `public.get_role_entitlement_defaults()` and token-to-credit metering via `public.ai_credit_definitions`. Implemented in `supabase/migrations/20261215_monthly_ai_credits_and_entitlement_quantities.sql`, `20261220_dynamic_entitlement_matrix.sql`, and `20261221_lead_canvas_column_quotas.sql`.
   - **Enterprise & Per-User Overrides**: Top-level engines are additionally governed by `public.organization_subscriptions`, `public.organization_engine_entitlements`, `public.membership_license_allocations` (Enterprise seat license allocation), and per-user overrides in `public.user_entitlements`.
   - **Client Canonical Mirror & Governance UI**: Canonical fallbacks live in `src/apps/revos/services/authAdminService.ts` (`CANONICAL_FEATURE_CATALOG`, `CANONICAL_ROLE_FEATURE_MATRIX`, `CANONICAL_ENTITLEMENT_CATALOG`, `CANONICAL_ROLE_ENTITLEMENT_MATRIX`). Matrix edits are permitted exclusively for `super_admin` (`PA-002`) via `revos-auth-admin` using `SUPABASE_SERVICE_ROLE_KEY`.

2. **Baseline Feature Access Matrix Summary (`feature_catalog` × 7 Roles)**:
   - **Core Functional & VE Engines (`GTMOS-000`, `LEAD-000`, `PIPE-000`, `T-VE-000`)**: Enabled across all 7 roles (subject to organization subscription, `organization_engine_entitlements`, and Enterprise seat license allocation).
   - **Paid+ Operational AI (`GTMOS-001`–`GTMOS-010`, `PIPE-001` SWOT, `PIPE-002` TOWS & Actions)**: Disabled for `free_user`; enabled for `paid_user` and above.
   - **Super Paid+ Advanced Engine & Strategic AI (`REV-000`, `GTMOS-011`–`GTMOS-014`, `LEAD-001`–`LEAD-004`, `PIPE-003`–`PIPE-005`)**: Disabled for `free_user` and `paid_user`; enabled for `super_paid_user`, `enterprise_user`, `strategic_partner`, `revos_admin`, and `super_admin`.
   - **Platform Admin (`PA-001` Admin Panel `/admin`, `PA-002` RevOS Console `/product/revos/console`)**: `PA-001` enabled for `revos_admin` and `super_admin`; `PA-002` enabled for `super_admin` only.

3. **Baseline Entitlement & Quota Matrix Summary (`ENT-001`–`ENT-010` × 7 Roles)**:
   | ID | Entitlement (`entitlement_key`) | Free | Paid | Super Paid | Enterprise (Base × Seats) | Strategic Partner | RevOS Admin | Super Admin |
   | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
   | `ENT-001` | Monthly AI Credits (`monthly_ai_credits`, PT monthly reset) | 100 | 500 | 1,000 | 1,500 × seats | 1,000 | 1,000 | 1,000 |
   | `ENT-002` | GTMOS Campaigns (`gtmos_campaigns_quantity`) | 1 | 10 | 20 | 30 × seats | 20 | 20 | 20 |
   | `ENT-003` | Leads MQL/SQL/OQ (`leads_quantity`, `MAX(Lead,MQL,SQL,Opp)`) | 5 | 50 | 100 | 200 × seats | 100 | 100 | 100 |
   | `ENT-004` | Pipeline Opportunities (`pipeline_opportunities_quantity`, active) | 2 | 20 | 50 | 100 × seats | 50 | 50 | 50 |
   | `ENT-005` | VE Business Cases (`ve_business_case_quantity`, active + archived) | 1 | 5 | 20 | 30 × seats | 20 | 20 | 20 |
   | `ENT-006` | User Seats (`user_seats`) | 1 | 1 | 1 | 1 (scales via `purchased_licenses`) | 1 | 1 | 1 |
   | `ENT-007` | Post-Expiration Retention (`data_retention_days`, flat) | 7 | 7 | 7 | 21 | 7 | 7 | 7 |
   | `ENT-008` | Gemini RPM (`rpm_limit`, flat) | 1 | 3 | 6 | 6 | 6 | 15 | 15 |
   | `ENT-009` | Gemini RPD (`rpd_limit`, flat) | 20 | 50 | 50 | 50 | 50 | 500 | 500 |
   | `ENT-010` | Valid Period (`valid_period`, `America/Los_Angeles` PT) | 7 days (`fixed_days`) | `purchased_period` | `purchased_period` | `purchased_period` | `configurable` | `configurable` | `configurable` |

4. **Mandatory Integration Checklist for Every New or Updated RevOS Engine**:
   - **Step 1 — Catalog & Matrix Registration**: Register the engine and any gated sub-features in `public.feature_catalog` and `public.role_feature_matrix` (plus `public.organization_engine_entitlements` for top-level engines), and mirror them in `CANONICAL_FEATURE_CATALOG` / `CANONICAL_ROLE_FEATURE_MATRIX` inside `src/apps/revos/services/authAdminService.ts`.
   - **Step 2 — Quantity & Credit Entitlement Definition**: If the engine creates capped commercial artifacts, register a new `ENT-*` row (or bind to an existing one) in `public.entitlement_catalog`, `public.role_entitlement_matrix`, and `CANONICAL_ENTITLEMENT_CATALOG`, explicitly defining Enterprise `seat_scalable` behavior and whether archived/closed rows count toward usage.
   - **Step 3 — Database Trigger & Usage Metering Enforcement**: Wire entity tables into `public.check_revos_quantity_quota()`, `public.enforce_revos_entity_quantity_quota()`, and `public.refresh_revos_engine_quantities_used()`. Attach `BEFORE INSERT` (or `BEFORE INSERT OR UPDATE`) triggers prefixed `trg_zz_enforce_quantity_quota_*` so defaults triggers execute before quota checks.
   - **Step 4 — Edge Function Authorization & AI Quota Gating**: Every Edge Function action MUST authenticate the JWT, execute `public.verify_revos_authorization(p_user_id, p_feature_key, p_organization_id)` using the exact feature/engine key, and wrap every Gemini AI call with `public.check_gemini_quota_access()` (enforcing `ENT-001`, `ENT-008`, `ENT-009` across Personal or Enterprise org pools) and `public.record_gemini_usage()`.
   - **Step 5 — Frontend Gating & Matrix Regression Coverage**: Wrap gated views/actions in `FeatureGate` (`src/apps/revos/components/FeatureGate.tsx`) or `AuthContext` entitlements from `resolve-session-context` (never client-only enforcement), handle `403`/`429` quota denials gracefully, and update `tests/dynamicFeatureMatrix.test.ts`, `tests/dynamicEntitlementMatrix.test.ts`, `tests/uoamPhase2Entitlements.test.ts`, and `tests/backendAuthRbac.test.ts`.
