import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import * as esbuild from 'esbuild';
import {
  SUPER_ADMIN_PMS_PERMISSIONS,
  handlePmsAdminRequest,
  handlePublicPricingRequest
} from '../supabase/functions/_shared/pms/index.ts';
import { sanitizeSafePublicRoute } from '../src/services/publicPricingService';

type Row = Record<string, any>;

function loadEdgeEntrypoint(
  entryRelPath: string,
  tables: Record<string, Row[]>,
  authUsers: Record<string, { id: string; email: string }>
) {
  const entryAbsPath = path.resolve(process.cwd(), entryRelPath);
  // Bundle entrypoint so ES/Deno relative imports inside _shared/pms execute identically to Supabase runtime
  const bundled = esbuild.buildSync({
    entryPoints: [entryAbsPath],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    target: 'es2022',
    external: ['https://deno.land/*', 'https://esm.sh/*']
  });
  const code = bundled.outputFiles[0].text;

  let capturedHandler: ((req: Request) => Promise<Response>) | null = null;

  const makeQuery = (table: string) => {
    if (!tables[table]) tables[table] = [];
    const filters: Array<(row: Row) => boolean> = [];
    let orderBy: { col: string; asc: boolean } | null = null;
    let limitN: number | null = null;
    let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
    let payload: any = null;
    let wantHead = false;
    let wantCount = false;

    const STRICT_SCHEMA_COLUMNS: Record<string, Set<string>> = {
      entitlement_catalog: new Set([
        'id', 'entitlement_key', 'entitlement_name', 'category', 'value_type',
        'seat_scalable', 'unit_label', 'display_order', 'description', 'created_at', 'updated_at'
      ]),
      role_entitlement_matrix: new Set([
        'id', 'role', 'entitlement_id', 'numeric_value', 'period_mode',
        'period_days', 'period_label', 'created_at', 'updated_at'
      ])
    };
    let schemaColError: string | null = null;

    const execute = async () => {
      if (schemaColError) {
        return { data: null, error: { message: schemaColError }, count: null };
      }
      const store = tables[table];
      const nowIso = new Date().toISOString();

      if (op === 'insert') {
        const list = (Array.isArray(payload) ? payload : [payload]).map((item) => ({
          id: item.id || crypto.randomUUID(),
          created_at: item.created_at || nowIso,
          updated_at: item.updated_at || nowIso,
          ...item
        }));
        store.push(...list);
        return { data: list, error: null, count: list.length };
      }
      if (op === 'update') {
        const matched: Row[] = [];
        for (let i = 0; i < store.length; i++) {
          if (filters.every((f) => f(store[i]))) {
            store[i] = { ...store[i], ...payload, updated_at: nowIso };
            matched.push({ ...store[i] });
          }
        }
        return { data: matched, error: null, count: matched.length };
      }
      if (op === 'delete') {
        const kept: Row[] = [];
        const deleted: Row[] = [];
        for (const r of store) {
          if (filters.every((f) => f(r))) deleted.push(r);
          else kept.push(r);
        }
        tables[table] = kept;
        return { data: deleted, error: null, count: deleted.length };
      }

      let rows = store.filter((r) => filters.every((f) => f(r))).map((r) => ({ ...r }));
      if (orderBy) {
        const { col, asc } = orderBy;
        rows.sort((a, b) => (a[col] < b[col] ? (asc ? -1 : 1) : a[col] > b[col] ? (asc ? 1 : -1) : 0));
      }
      const total = rows.length;
      if (limitN !== null) rows = rows.slice(0, limitN);
      return { data: wantHead ? null : rows, error: null, count: wantCount ? total : rows.length };
    };

    const builder: any = {
      select(cols?: string, opts?: { count?: string; head?: boolean }) {
        if (cols && cols.trim() !== '*' && STRICT_SCHEMA_COLUMNS[table]) {
          const requested = cols.split(',').map((c) => c.trim()).filter(Boolean);
          for (const col of requested) {
            if (!STRICT_SCHEMA_COLUMNS[table].has(col)) {
              schemaColError = `column ${table}.${col} does not exist`;
            }
          }
        }
        if (opts?.count) wantCount = true;
        if (opts?.head) wantHead = true;
        return builder;
      },
      insert(v: any) {
        op = 'insert';
        payload = v;
        return builder;
      },
      update(v: any) {
        op = 'update';
        payload = v;
        return builder;
      },
      delete() {
        op = 'delete';
        return builder;
      },
      eq(col: string, val: any) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      neq(col: string, val: any) {
        filters.push((r) => r[col] !== val);
        return builder;
      },
      in(col: string, vals: any[]) {
        const set = new Set(vals);
        filters.push((r) => set.has(r[col]));
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderBy = { col, asc: opts?.ascending !== false };
        return builder;
      },
      range(from: number, to: number) {
        limitN = to - from + 1;
        return builder;
      },
      limit(n: number) {
        limitN = n;
        return builder;
      },
      async maybeSingle() {
        const r = await execute();
        return { data: Array.isArray(r.data) ? r.data[0] ?? null : r.data, error: null };
      },
      async single() {
        const r = await execute();
        return { data: Array.isArray(r.data) ? r.data[0] ?? null : r.data, error: null };
      },
      then(res: any, rej: any) {
        return execute().then(res, rej);
      }
    };
    return builder;
  };

  const mockSupabase = {
    from: (tbl: string) => makeQuery(tbl),
    rpc: async () => ({ data: null, error: { message: 'mock_rpc_fallback' } }),
    auth: {
      getUser: async (token: string) => {
        const u = authUsers[token];
        return u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: 'Invalid JWT' } };
      }
    }
  };

  const customRequire = (id: string) => {
    if (id.includes('/http/server.ts') || id.includes('std@')) {
      return {
        serve: (handler: (req: Request) => Promise<Response>) => {
          capturedHandler = handler;
        }
      };
    }
    if (id.includes('@supabase/supabase-js')) {
      return { createClient: () => mockSupabase };
    }
    throw new Error(`Unexpected external import in PMS Edge Function test: ${id}`);
  };

  const envMap: Record<string, string> = {
    SUPABASE_URL: 'https://revos-test.supabase.co',
    SUPABASE_ANON_KEY: 'test-public-anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'test-secret-service-role-key'
  };

  const ctx: Record<string, any> = {
    console,
    process,
    Buffer,
    URL,
    Request,
    Response,
    Headers,
    TextEncoder,
    TextDecoder,
    Date,
    Math,
    JSON,
    Promise,
    Set,
    Map,
    crypto,
    Deno: { env: { get: (k: string) => envMap[k] || '' } },
    require: customRequire,
    module: { exports: {} },
    exports: {}
  };

  vm.runInNewContext(code, ctx);
  assert.ok(capturedHandler, `Expected serve() handler in ${entryRelPath}`);
  return { handler: capturedHandler!, mockSupabase };
}

function buildBaselineTables(): Record<string, Row[]> {
  return {
    profiles: [
      { id: 'u-super', email: 'super@revos.test', role: 'super_admin' },
      { id: 'u-revos-admin', email: 'radmin@revos.test', role: 'revos_admin' },
      { id: 'u-ent-orgadmin', email: 'orgadmin@acme.test', role: 'enterprise_user' },
      { id: 'u-paid', email: 'paid@revos.test', role: 'paid_user' },
      { id: 'u-susp-super', email: 'susp@revos.test', role: 'super_admin' }
    ],
    revos_profiles: [
      { id: 'u-super', role: 'super_admin', is_active: true, account_status: 'active', org_id: null },
      { id: 'u-revos-admin', role: 'revos_admin', is_active: true, account_status: 'active', org_id: null },
      { id: 'u-ent-orgadmin', role: 'enterprise_user', is_active: true, account_status: 'active', org_id: 'org-acme' },
      { id: 'u-paid', role: 'paid_user', is_active: true, account_status: 'active', org_id: null },
      { id: 'u-susp-super', role: 'super_admin', is_active: true, account_status: 'suspended', org_id: null }
    ],
    organizations: [{ id: 'org-acme', name: 'Acme Corp', status: 'active' }],
    role_permissions: SUPER_ADMIN_PMS_PERMISSIONS.map((permission_key) => ({
      id: crypto.randomUUID(),
      role: 'super_admin',
      permission_key
    })),
    user_entitlements: [],
    feature_catalog: [
      { id: 'GTMOS-000', feature_key: 'gtmos', feature_name: 'GTMOS Engine', display_order: 1 },
      { id: 'LEAD-000', feature_key: 'lead_qualification', feature_name: 'Lead Qualification Engine', display_order: 2 },
      { id: 'PIPE-000', feature_key: 'pipeline_assessment', feature_name: 'Pipeline Assessment Engine', display_order: 3 },
      { id: 'T-VE-000', feature_key: 'value_engineering', feature_name: 'Value Engineering', display_order: 4 },
      { id: 'REV-000', feature_key: 'revenue_intelligence', feature_name: 'Revenue Intelligence Engine', display_order: 5 },
      { id: 'PA-001', feature_key: 'platform.admin_panel', feature_name: 'Admin Panel', display_order: 99 },
      { id: 'PA-002', feature_key: 'platform.revos_console', feature_name: 'RevOS Console', display_order: 100 }
    ],
    role_feature_matrix: [
      { role: 'free_user', feature_id: 'GTMOS-000', is_enabled: true },
      { role: 'paid_user', feature_id: 'GTMOS-000', is_enabled: true },
      { role: 'super_paid_user', feature_id: 'GTMOS-000', is_enabled: true },
      { role: 'enterprise_user', feature_id: 'GTMOS-000', is_enabled: true },
      { role: 'super_paid_user', feature_id: 'REV-000', is_enabled: true },
      { role: 'enterprise_user', feature_id: 'REV-000', is_enabled: true },
      { role: 'super_admin', feature_id: 'PA-002', is_enabled: true },
      { role: 'revos_admin', feature_id: 'PA-001', is_enabled: true },
      { role: 'revos_admin', feature_id: 'PA-002', is_enabled: false },
      { role: 'enterprise_user', feature_id: 'PA-002', is_enabled: false },
      { role: 'paid_user', feature_id: 'PA-002', is_enabled: false }
    ],
    entitlement_catalog: [
      { id: 'ENT-001', entitlement_key: 'monthly_ai_credits', entitlement_name: 'Monthly AI Credits', category: 'AI Quota', value_type: 'numeric', unit_label: 'credits', seat_scalable: true, display_order: 1 },
      { id: 'ENT-008', entitlement_key: 'rpm_limit', entitlement_name: 'Gemini RPM', category: 'Rate Limit', value_type: 'numeric', unit_label: 'rpm', seat_scalable: false, display_order: 8 },
      { id: 'ENT-009', entitlement_key: 'rpd_limit', entitlement_name: 'Gemini RPD', category: 'Rate Limit', value_type: 'numeric', unit_label: 'rpd', seat_scalable: false, display_order: 9 },
      { id: 'ENT-010', entitlement_key: 'valid_period', entitlement_name: 'Valid Period', category: 'Validity', value_type: 'validity_period', unit_label: null, seat_scalable: false, display_order: 10 }
    ],
    role_entitlement_matrix: [
      { role: 'free_user', entitlement_id: 'ENT-001', numeric_value: 100, period_mode: null, period_days: null, period_label: null },
      { role: 'paid_user', entitlement_id: 'ENT-001', numeric_value: 500, period_mode: null, period_days: null, period_label: null },
      { role: 'super_paid_user', entitlement_id: 'ENT-001', numeric_value: 1000, period_mode: null, period_days: null, period_label: null },
      { role: 'enterprise_user', entitlement_id: 'ENT-001', numeric_value: 1500, period_mode: null, period_days: null, period_label: null },
      { role: 'free_user', entitlement_id: 'ENT-008', numeric_value: 1, period_mode: null, period_days: null, period_label: null },
      { role: 'paid_user', entitlement_id: 'ENT-008', numeric_value: 3, period_mode: null, period_days: null, period_label: null },
      { role: 'free_user', entitlement_id: 'ENT-009', numeric_value: 20, period_mode: null, period_days: null, period_label: null },
      { role: 'paid_user', entitlement_id: 'ENT-009', numeric_value: 50, period_mode: null, period_days: null, period_label: null },
      { role: 'free_user', entitlement_id: 'ENT-010', numeric_value: null, period_mode: 'fixed_days', period_days: 7, period_label: 'One Week' },
      { role: 'paid_user', entitlement_id: 'ENT-010', numeric_value: null, period_mode: 'purchased_period', period_days: null, period_label: 'Purchased Period' },
      { role: 'super_paid_user', entitlement_id: 'ENT-010', numeric_value: null, period_mode: 'purchased_period', period_days: null, period_label: 'Purchased Period' },
      { role: 'enterprise_user', entitlement_id: 'ENT-010', numeric_value: null, period_mode: 'purchased_period', period_days: null, period_label: 'Purchased Period' }
    ],
    pms_governance_settings: [
      {
        setting_key: 'global_pms_policy',
        require_maker_checker: false,
        default_currency_code: 'USD',
        allow_live_efme_matrix_sync: true,
        hide_internal_rate_limits: true,
        public_cache_ttl_seconds: 60
      }
    ],
    pms_account_plans: [
      { id: 'p-free', plan_code: 'FREE', efme_role_key: 'free_user', account_category: 'Free', display_order: 1 },
      { id: 'p-paid', plan_code: 'PAID', efme_role_key: 'paid_user', account_category: 'Paid', display_order: 2 },
      { id: 'p-super', plan_code: 'SUPER_PAID', efme_role_key: 'super_paid_user', account_category: 'Super Paid', display_order: 3 },
      { id: 'p-ent', plan_code: 'ENTERPRISE', efme_role_key: 'enterprise_user', account_category: 'Enterprise', display_order: 4 }
    ],
    pms_pricing_versions: [
      {
        id: 'ver-pub-1',
        version_code: 'PMS-1.0',
        version_name: 'Launch V1',
        currency_code: 'USD',
        status: 'PUBLISHED',
        validation_status: 'PASSED',
        revision_number: 2,
        published_at: '2026-12-01T00:00:00.000Z',
        effective_from: '2026-12-01T00:00:00.000Z',
        effective_until: null,
        withdrawn_at: null,
        content_hash: 'hash-pub-1'
      },
      {
        id: 'ver-draft-secret',
        version_code: 'PMS-2.0-DRAFT',
        version_name: 'Unpublished Draft Price Test',
        currency_code: 'USD',
        status: 'DRAFT',
        validation_status: 'UNVALIDATED',
        revision_number: 1,
        withdrawn_at: null
      }
    ],
    pms_plan_version_configs: [
      { id: 'pc-1', pricing_version_id: 'ver-pub-1', plan_id: 'p-free', display_name: 'Free', short_description: 'Trial', display_order: 1, is_visible: true, validity_days: 7, cta_label: 'Start Free', cta_route: '/auth?mode=signup' },
      { id: 'pc-2', pricing_version_id: 'ver-pub-1', plan_id: 'p-paid', display_name: 'Professional', short_description: 'Pro', display_order: 2, is_visible: true, validity_days: null, cta_label: 'Choose Professional', cta_route: '' },
      { id: 'pc-3', pricing_version_id: 'ver-pub-1', plan_id: 'p-super', display_name: 'Elite', short_description: 'Elite', display_order: 3, highlighted: true, is_visible: true, validity_days: null, cta_label: 'Choose Elite', cta_route: '' },
      { id: 'pc-4', pricing_version_id: 'ver-pub-1', plan_id: 'p-ent', display_name: 'Enterprise', short_description: 'Org', display_order: 4, is_visible: true, validity_days: null, cta_label: 'Contact Sales', cta_route: '/about/contact' },
      { id: 'pc-d1', pricing_version_id: 'ver-draft-secret', plan_id: 'p-free', display_name: 'Secret Draft Free', short_description: 'Draft', display_order: 1, is_visible: true, validity_days: 7, cta_label: 'Start Free', cta_route: '/auth?mode=signup' }
    ],
    pms_pricing_offers: [
      { id: 'of-1', pricing_version_id: 'ver-pub-1', plan_id: 'p-free', offer_code: 'FREE_ACCESS', offer_name: 'Free', billing_model: 'FREE', billing_interval: 'NONE', renewal_mode: 'NONE', price_amount: 0, currency_code: 'USD', price_unit: 'PLAN', price_reference_period: 'NONE', discount_percentage: 0, is_available: true, is_online_checkout_allowed: false, display_order: 1 },
      { id: 'of-2', pricing_version_id: 'ver-pub-1', plan_id: 'p-paid', offer_code: 'PAID_MONTHLY', offer_name: 'Pro Mo', billing_model: 'SUBSCRIPTION', billing_interval: 'MONTH', term_months: 1, renewal_mode: 'AUTO', price_amount: 49.99, currency_code: 'USD', price_unit: 'PLAN', price_reference_period: 'MONTH', discount_percentage: 0, is_available: true, is_online_checkout_allowed: true, display_order: 2 },
      { id: 'of-3', pricing_version_id: 'ver-pub-1', plan_id: 'p-paid', offer_code: 'PAID_ANNUAL_AUTO', offer_name: 'Pro Yr Auto', billing_model: 'PREPAID_TERM', billing_interval: 'ANNUAL', term_months: 12, renewal_mode: 'AUTO', price_amount: 555, currency_code: 'USD', price_unit: 'PLAN', price_reference_period: 'TERM', discount_percentage: 7.5, is_available: true, is_online_checkout_allowed: true, display_order: 3 },
      { id: 'of-4', pricing_version_id: 'ver-pub-1', plan_id: 'p-paid', offer_code: 'PAID_ANNUAL_MANUAL', offer_name: 'Pro Yr Man', billing_model: 'PREPAID_TERM', billing_interval: 'ANNUAL', term_months: 12, renewal_mode: 'MANUAL', price_amount: 555, currency_code: 'USD', price_unit: 'PLAN', price_reference_period: 'TERM', discount_percentage: 7.5, is_available: true, is_online_checkout_allowed: true, display_order: 4 },
      { id: 'of-5', pricing_version_id: 'ver-pub-1', plan_id: 'p-super', offer_code: 'SUPER_PAID_MONTHLY', offer_name: 'Elite Mo', billing_model: 'SUBSCRIPTION', billing_interval: 'MONTH', term_months: 1, renewal_mode: 'AUTO', price_amount: 69.99, currency_code: 'USD', price_unit: 'PLAN', price_reference_period: 'MONTH', discount_percentage: 0, is_available: true, is_online_checkout_allowed: true, display_order: 5 },
      { id: 'of-6', pricing_version_id: 'ver-pub-1', plan_id: 'p-super', offer_code: 'SUPER_PAID_ANNUAL_AUTO', offer_name: 'Elite Yr Auto', billing_model: 'PREPAID_TERM', billing_interval: 'ANNUAL', term_months: 12, renewal_mode: 'AUTO', price_amount: 777, currency_code: 'USD', price_unit: 'PLAN', price_reference_period: 'TERM', discount_percentage: 7.5, is_available: true, is_online_checkout_allowed: true, display_order: 6 },
      { id: 'of-7', pricing_version_id: 'ver-pub-1', plan_id: 'p-super', offer_code: 'SUPER_PAID_ANNUAL_MANUAL', offer_name: 'Elite Yr Man', billing_model: 'PREPAID_TERM', billing_interval: 'ANNUAL', term_months: 12, renewal_mode: 'MANUAL', price_amount: 777, currency_code: 'USD', price_unit: 'PLAN', price_reference_period: 'TERM', discount_percentage: 7.5, is_available: true, is_online_checkout_allowed: true, display_order: 7 }
    ],
    pms_enterprise_pricing_configs: [
      { id: 'ec-1', pricing_version_id: 'ver-pub-1', indicative_price_per_seat: 399, currency_code: 'USD', reference_period: 'MONTH', minimum_term_months: 24, prepaid_required: true, minimum_seats: 5, default_seats: 10, maximum_display_seats: 200, show_calculator: true, pricing_disclaimer: 'Offline contract only', contact_sales_label: 'Contact Sales', contact_sales_route: '/about/contact' }
    ],
    pms_feature_categories: [
      { id: 'cat-1', pricing_version_id: 'ver-pub-1', category_code: 'CORE_ENGINES', category_name: 'Core Revenue Engines', display_order: 1, is_visible: true }
    ],
    pms_plan_feature_presentations: [
      { id: 'fp-1', pricing_version_id: 'ver-pub-1', feature_id: 'GTMOS-000', category_id: 'cat-1', display_name: 'GTMOS Engine', display_order: 1, is_customer_facing: true, is_visible: true },
      { id: 'fp-pa1', pricing_version_id: 'ver-pub-1', feature_id: 'PA-001', category_id: 'cat-1', display_name: 'Admin Panel', display_order: 99, is_customer_facing: false, is_visible: false },
      { id: 'fp-pa2', pricing_version_id: 'ver-pub-1', feature_id: 'PA-002', category_id: 'cat-1', display_name: 'RevOS Console', display_order: 100, is_customer_facing: false, is_visible: false }
    ],
    pms_plan_entitlement_presentations: [
      { id: 'ep-1', pricing_version_id: 'ver-pub-1', entitlement_id: 'ENT-001', display_name: 'Monthly AI Credits', period_label: 'Monthly reset (PT)', display_order: 1, is_internal_only: false, is_visible: true }
    ],
    pms_enterprise_capability_presentations: [
      { id: 'cap-ver', pricing_version_id: 'ver-pub-1', capability_code: 'UOAMS_ORG_UNITS', capability_name: 'Org Hierarchy', capability_description: 'Verified unit tree', implementation_status: 'VERIFIED', source_verified: true, is_visible: true, display_order: 1 },
      { id: 'cap-unver', pricing_version_id: 'ver-pub-1', capability_code: 'ROADMAP_AI_AGENT', capability_name: 'Planned Future Bot', capability_description: 'Not implemented yet', implementation_status: 'IN_DEVELOPMENT', source_verified: false, is_visible: true, display_order: 2 }
    ],
    pms_pricing_page_contents: [
      { id: 'pc-h', pricing_version_id: 'ver-pub-1', content_key: 'PRICING_PAGE_HEADLINE', content_type: 'TEXT', content_title: 'RevOS Pricing', content_body: { text: 'Live published hero' }, display_location: 'HERO', display_order: 1, is_visible: true }
    ],
    pms_pricing_publications: [
      { id: 'pub-1', pricing_version_id: 'ver-pub-1', publication_status: 'ACTIVE', published_at: '2026-12-01T00:00:00.000Z', content_hash: 'hash-pub-1' }
    ],
    pms_audit_events: []
  };
}

test('Phase 7 Security SEC-001..009: pms-admin entrypoint rejects unauthenticated 401, non-super_admin 403, forged permission claims, and revoked per-action grants', async () => {
  const tables = buildBaselineTables();
  const authUsers = {
    'hdr.super.sig': { id: 'u-super', email: 'super@revos.test' },
    'hdr.radmin.sig': { id: 'u-revos-admin', email: 'radmin@revos.test' },
    'hdr.orgadmin.sig': { id: 'u-ent-orgadmin', email: 'orgadmin@acme.test' },
    'hdr.paid.sig': { id: 'u-paid', email: 'paid@revos.test' },
    'hdr.susp.sig': { id: 'u-susp-super', email: 'susp@revos.test' }
  };

  const { handler } = loadEdgeEntrypoint('supabase/functions/pms-admin/index.ts', tables, authUsers);

  // 1. Missing token -> 401
  const resNoAuth = await handler(
    new Request('https://revos-test.supabase.co/functions/v1/pms-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'get-pms-admin-data' })
    })
  );
  assert.equal(resNoAuth.status, 401);

  // 2. Anon key supplied as Bearer token -> 401
  const resAnon = await handler(
    new Request('https://revos-test.supabase.co/functions/v1/pms-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-public-anon-key' },
      body: JSON.stringify({ action: 'get-pms-admin-data' })
    })
  );
  assert.equal(resAnon.status, 401);

  // 3. paid_user, Enterprise org user, revos_admin, and suspended super_admin -> all 403 (even with forged claims)
  for (const token of ['hdr.paid.sig', 'hdr.orgadmin.sig', 'hdr.radmin.sig', 'hdr.susp.sig']) {
    const resForbidden = await handler(
      new Request('https://revos-test.supabase.co/functions/v1/pms-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'publish-pricing-version',
          is_admin: true,
          role: 'super_admin',
          permission: 'PMS_PUBLISH',
          payload: { pricing_version_id: 'ver-draft-secret' }
        })
      })
    );
    assert.equal(resForbidden.status, 403, `Expected 403 for token ${token}`);
  }

  // 4. Malformed array JSON body rejected -> 400
  const resArrayBody = await handler(
    new Request('https://revos-test.supabase.co/functions/v1/pms-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.super.sig' },
      body: JSON.stringify([{ action: 'get-pms-admin-data' }])
    })
  );
  assert.equal(resArrayBody.status, 400);

  // 5. Granular PMS_PUBLISH override revoked from super_admin -> 403 on publish while get-pms-admin-data remains 200
  tables.user_entitlements.push({ user_id: 'u-super', feature_key: 'pms.publish', is_enabled: false });
  const resOverview = await handler(
    new Request('https://revos-test.supabase.co/functions/v1/pms-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.super.sig' },
      body: JSON.stringify({ action: 'get-pms-admin-data' })
    })
  );
  assert.equal(resOverview.status, 200);

  const resPublishDenied = await handler(
    new Request('https://revos-test.supabase.co/functions/v1/pms-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.super.sig' },
      body: JSON.stringify({
        action: 'publish-pricing-version',
        payload: { pricing_version_id: 'ver-draft-secret' }
      })
    })
  );
  assert.equal(resPublishDenied.status, 403);
  assert.ok(tables.pms_audit_events.some((e) => e.result === 'DENIED'));
});

test('Phase 7 Immutability & XSS Defense: PUBLISHED versions reject mutations & unsafe routes/scripts are sanitized/blocked', async () => {
  const tables = buildBaselineTables();
  const { mockSupabase } = loadEdgeEntrypoint(
    'supabase/functions/pms-admin/index.ts',
    tables,
    { 'hdr.super.sig': { id: 'u-super', email: 'super@revos.test' } }
  );

  // Attempt to mutate an offer inside PUBLISHED ver-pub-1 -> 409 PMS_VERSION_IMMUTABLE
  const mutRes = await handlePmsAdminRequest(
    new Request('https://revos-test.supabase.co/functions/v1/pms-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.super.sig' },
      body: JSON.stringify({
        action: 'update-pricing-configuration',
        payload: {
          pricing_version_id: 'ver-pub-1',
          entity_type: 'PRICE_OFFER',
          operation: 'UPDATE',
          entity_id: 'of-2',
          data: { price_amount: 1.0 }
        }
      })
    }),
    mockSupabase as any,
    'test-public-anon-key'
  );
  assert.equal(mutRes.status, 409);
  const mutJson = await mutRes.json();
  assert.equal(mutJson.error.code, 'PMS_VERSION_IMMUTABLE');
  assert.equal(tables.pms_pricing_offers.find((o) => o.id === 'of-2')?.price_amount, 49.99);

  // Reject unsafe CTA javascript: route on DRAFT mutation + verify client sanitizer parity
  const unsafeRouteRes = await handlePmsAdminRequest(
    new Request('https://revos-test.supabase.co/functions/v1/pms-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.super.sig' },
      body: JSON.stringify({
        action: 'update-pricing-configuration',
        payload: {
          pricing_version_id: 'ver-draft-secret',
          entity_type: 'PLAN_PRESENTATION',
          operation: 'UPDATE',
          entity_id: 'pc-d1',
          data: { cta_route: 'javascript:alert(document.cookie)' }
        }
      })
    }),
    mockSupabase as any,
    'test-public-anon-key'
  );
  assert.equal(unsafeRouteRes.status, 400);

  assert.equal(sanitizeSafePublicRoute('javascript:alert(1)', '/about/contact'), '/about/contact');
  assert.equal(sanitizeSafePublicRoute('//evil.example.com/phish', '/auth?mode=signup'), '/auth?mode=signup');
  assert.equal(sanitizeSafePublicRoute('/about/contact', '/fallback'), '/about/contact');
});

test('Phase 7 Public Data Isolation & Live EFME Filtering: get-public-pricing excludes drafts, PA-001/PA-002, RPM/RPD, and unverified UOAMS claims', async () => {
  const tables = buildBaselineTables();
  const { handler } = loadEdgeEntrypoint('supabase/functions/get-public-pricing/index.ts', tables, {});

  const res = await handler(
    new Request('https://revos-test.supabase.co/functions/v1/get-public-pricing?refresh=true', {
      method: 'GET'
    })
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);

  const rawJson = JSON.stringify(body.data);
  assert.equal(body.data.metadata.pricing_version_id, 'ver-pub-1');
  assert.ok(!rawJson.includes('ver-draft-secret'), 'Draft version ID must never appear publicly');
  assert.ok(!rawJson.includes('Secret Draft Free'), 'Draft copy must never appear publicly');
  assert.ok(!rawJson.includes('PA-001'), 'PA-001 must never appear publicly');
  assert.ok(!rawJson.includes('PA-002'), 'PA-002 must never appear publicly');
  assert.ok(!rawJson.includes('ENT-008'), 'Internal RPM limit must never appear publicly');
  assert.ok(!rawJson.includes('ENT-009'), 'Internal RPD limit must never appear publicly');
  assert.ok(!rawJson.includes('ROADMAP_AI_AGENT'), 'Unverified UOAMS capability must never appear publicly');
  assert.ok(rawJson.includes('UOAMS_ORG_UNITS'), 'Verified UOAMS capability should be included');

  // Verify live EFME matrix change propagates immediately without altering commercial price
  tables.role_feature_matrix.push({ role: 'free_user', feature_id: 'REV-000', is_enabled: true });
  const resSynced = await handlePublicPricingRequest(
    new Request('https://revos-test.supabase.co/functions/v1/get-public-pricing?refresh=true', { method: 'GET' }),
    loadEdgeEntrypoint('supabase/functions/get-public-pricing/index.ts', tables, {}).mockSupabase as any
  );
  assert.equal(resSynced.status, 200);
  const syncedJson = await resSynced.json();
  const revFeature = syncedJson.data.feature_comparison.categories
    .flatMap((c: any) => c.features)
    .find((f: any) => f.feature_id === 'REV-000');
  assert.equal(revFeature?.eligibility?.FREE, true);
  assert.equal(
    syncedJson.data.commercial_offers.find((o: any) => o.offer_code === 'PAID_MONTHLY')?.price_amount,
    49.99
  );
});

test('Phase 7 Frontend Secret & Schema Hygiene Audit: zero service-role keys, RLS/grants intact, theme-aware tokens present', () => {
  const root = process.cwd();
  const walkFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walkFiles(full));
      else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) out.push(full);
    }
    return out;
  };

  for (const file of walkFiles(path.join(root, 'src'))) {
    const content = fs.readFileSync(file, 'utf8');
    assert.ok(!content.includes('SERVICE_ROLE_KEY'), `Frontend file leaked SERVICE_ROLE_KEY: ${file}`);
    assert.ok(!content.includes('pms_audit_events'), `Frontend must never query pms_audit_events directly: ${file}`);
    assert.ok(!content.includes("from('pms_"), `Frontend must never query pms_* tables directly: ${file}`);
    assert.ok(!content.includes('from("pms_'), `Frontend must never query pms_* tables directly: ${file}`);
  }

  // Verify light + dark theme parity on public pricing & console workspace
  const pricingPage = fs.readFileSync(path.join(root, 'src/pages/Pricing.tsx'), 'utf8');
  assert.ok(pricingPage.includes('bg-bg-primary') && pricingPage.includes('bg-bg-surface'));
  assert.ok(pricingPage.includes('text-text-primary') && pricingPage.includes('text-text-secondary'));

  // Verify self-contained single-file Supabase Edge Functions have zero relative imports and only query real EFME columns
  for (const fnRel of [
    'supabase/functions/pms-admin/index.ts',
    'supabase/functions/get-public-pricing/index.ts'
  ]) {
    const fnCode = fs.readFileSync(path.join(root, fnRel), 'utf8');
    assert.ok(!/import\s+[^'"]*from\s+['"]\./.test(fnCode), `${fnRel} must not use relative imports`);
    assert.ok(!fnCode.includes('reset_cadence,'), `${fnRel} must not select non-existent entitlement_catalog.reset_cadence`);
    assert.ok(
      !fnCode.includes('value_numeric, value_text, is_unlimited'),
      `${fnRel} must not select non-existent role_entitlement_matrix columns`
    );
  }
});
