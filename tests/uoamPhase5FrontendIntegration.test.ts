import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clearAllRevOSWorkspaceCaches,
  getActiveRevOSOrganizationId,
  getActiveRevOSUserId,
  getScopedOrgStorageItem,
  getScopedStorageItem,
  setActiveRevOSOrganizationId,
  setActiveRevOSUserId,
  setScopedOrgStorageItem,
  setScopedStorageItem,
  subscribeRevOSOrgChange
} from '../src/apps/revos/utils/userIsolation';

const readWorkspaceFile = (relPath: string): string =>
  fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');

function withMockWindow() {
  const store = new Map<string, string>();
  const listeners = new Map<string, Set<(ev: any) => void>>();

  const localStorage = {
    get length() {
      return store.size;
    },
    key(idx: number) {
      return Array.from(store.keys())[idx] ?? null;
    },
    getItem(k: string) {
      return store.has(k) ? store.get(k)! : null;
    },
    setItem(k: string, v: string) {
      store.set(k, String(v));
    },
    removeItem(k: string) {
      store.delete(k);
    }
  };

  class MockCustomEvent<T = any> {
    type: string;
    detail: T;
    constructor(type: string, init?: { detail?: T }) {
      this.type = type;
      this.detail = init?.detail as T;
    }
  }

  const prevWindow = (globalThis as any).window;
  const prevCustomEvent = (globalThis as any).CustomEvent;

  (globalThis as any).CustomEvent = MockCustomEvent;
  (globalThis as any).window = {
    localStorage,
    addEventListener(type: string, fn: (ev: any) => void) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: (ev: any) => void) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev: any) {
      for (const fn of listeners.get(ev.type) || []) {
        fn(ev);
      }
      return true;
    }
  };

  return {
    store,
    cleanup() {
      setActiveRevOSUserId(null);
      setActiveRevOSOrganizationId(null);
      (globalThis as any).window = prevWindow;
      (globalThis as any).CustomEvent = prevCustomEvent;
    }
  };
}

test('userIsolation: org switch scrubs workspace caches, preserves user-scoped org preference, and notifies listeners', () => {
  const env = withMockWindow();
  try {
    const orgA = '11111111-1111-4111-8111-111111111111';
    const orgB = '22222222-2222-4222-8222-222222222222';
    const user1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

    const orgChanges: Array<string | null> = [];
    const unsub = subscribeRevOSOrgChange((orgId) => orgChanges.push(orgId));

    setActiveRevOSUserId(user1);
    setActiveRevOSOrganizationId(orgA);

    setScopedStorageItem('active_org_id', orgA, user1);
    setScopedOrgStorageItem('draft_pipeline', '{"deal":"A"}', orgA, user1);
    env.store.set('revos_gtmos_projects_legacy', 'stale');

    assert.equal(getActiveRevOSUserId(), user1);
    assert.equal(getActiveRevOSOrganizationId(), orgA);
    assert.equal(getScopedOrgStorageItem('draft_pipeline', orgA, user1), '{"deal":"A"}');

    // Switch org -> workspace caches must scrub while activeOrg updates cleanly
    setActiveRevOSOrganizationId(orgB);
    assert.equal(getActiveRevOSOrganizationId(), orgB);
    assert.equal(env.store.has('revos_gtmos_projects_legacy'), false);
    assert.equal(getScopedOrgStorageItem('draft_pipeline', orgA, user1), null);
    assert.deepEqual(orgChanges, [orgA, orgB]);

    // Preference cleared on explicit user signout / switch
    clearAllRevOSWorkspaceCaches();
    assert.equal(getScopedStorageItem('active_org_id', user1), null);
    unsub();
  } finally {
    env.cleanup();
  }
});

test('Phase 5 Contexts: AuthContext & RevOSContext wire multi-org switching, permissions, and zero legacy org tables', () => {
  const authSrc = readWorkspaceFile('src/context/AuthContext.tsx');
  assert.match(authSrc, /resolveSessionContextBackend/);
  assert.match(authSrc, /active_org_id/);
  assert.match(authSrc, /switchOrganization/);
  assert.match(authSrc, /hasOrgPermission/);
  assert.match(authSrc, /setActiveRevOSOrganizationId/);

  const revosCtxSrc = readWorkspaceFile('src/apps/revos/context/RevOSContext.tsx');
  assert.doesNotMatch(revosCtxSrc, /from\(['"]gtmos_strategies['"]\)/);
  assert.doesNotMatch(revosCtxSrc, /from\(['"]revos_orgs['"]\)/);
  assert.match(revosCtxSrc, /availableOrganizations/);
  assert.match(revosCtxSrc, /engineEntitlements/);
  assert.match(revosCtxSrc, /switchOrganization/);
});

test('Phase 5 RevOSApp & Console: Workspace Settings, OrgSwitcherBar, Entitlement Gates, and Console Orgs/Licenses Tabs are wired', () => {
  const revosAppSrc = readWorkspaceFile('src/apps/revos/RevOSApp.tsx');
  assert.match(revosAppSrc, /OrgSwitcherBar/);
  assert.match(revosAppSrc, /OrganizationWorkspaceSettings/);
  assert.match(revosAppSrc, /EngineEntitlementGate/);
  assert.match(revosAppSrc, /engineEntitlements\.gtmos/);
  assert.match(revosAppSrc, /engineEntitlements\.lead_qualification/);
  assert.match(revosAppSrc, /engineEntitlements\.pipeline_assessment/);
  assert.match(revosAppSrc, /engineEntitlements\.revenue_intelligence/);
  assert.match(revosAppSrc, /engineEntitlements\.value_engineering/);
  assert.doesNotMatch(revosAppSrc, /RevOSModulePlaceholder/);

  const consoleSrc = readWorkspaceFile('src/pages/RevOSConsole.tsx');
  assert.match(consoleSrc, /ConsoleEnterpriseOrgsPanel/);
  assert.match(consoleSrc, /ConsoleOrgLicensesPanel/);
  assert.match(consoleSrc, /activeTab === 'orgs' &&[\s\S]*?<ConsoleEnterpriseOrgsPanel/);
  assert.match(consoleSrc, /activeTab === 'licenses' && <ConsoleOrgLicensesPanel \/>/);
  // Compliance tab remains on Hold; Users & Entitlements remain intact
  assert.match(consoleSrc, /title="GTM Compliance \(Hold\)"/);
  assert.match(consoleSrc, /AiCreditDefinitionSection/);
});

test('Value Engineering: sidebar ordering after Revenue Intelligence, entitlement controls, hierarchy visibility, and user/org cache isolation', () => {
  const revosAppSrc = readWorkspaceFile('src/apps/revos/RevOSApp.tsx');
  const riIdx = revosAppSrc.indexOf("{ name: 'Revenue Intelligence', path: 'revenue-intelligence'");
  const veIdx = revosAppSrc.indexOf("{ name: 'Value Engineering', path: 'value-engineering'");
  const settingsIdx = revosAppSrc.indexOf("{ name: 'Settings', path: 'settings'");
  assert.ok(riIdx >= 0 && veIdx > riIdx && settingsIdx > veIdx, 'Value Engineering tab must appear immediately after Revenue Intelligence and before Settings');

  const veSrc = readWorkspaceFile('src/apps/revos/value-engineering/ValueEngineeringModule.tsx');
  assert.match(veSrc, /resolveAuthenticatedRevOSUser/);
  assert.match(veSrc, /subscribeRevOSUserChange/);
  assert.match(veSrc, /subscribeRevOSOrgChange/);
  assert.match(veSrc, /loadRevOSVisibilityContext/);
  assert.match(veSrc, /VISIBILITY_SCOPE_OPTIONS/);

  const env = withMockWindow();
  try {
    const user1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const user2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    setActiveRevOSUserId(user1);
    setScopedStorageItem('revos_value_engineering_scope', 'my', user1);
    env.store.set('revos_value_engineering_legacy', 'stale');

    assert.equal(getScopedStorageItem('revos_value_engineering_scope', user1), 'my');
    setActiveRevOSUserId(user2);
    assert.equal(env.store.has('revos_value_engineering_legacy'), false);
    assert.equal(getScopedStorageItem('revos_value_engineering_scope', user1), null);
  } finally {
    env.cleanup();
  }
});

test('Phase 5 Components & Module Integrations: Share/Reassign gates are strictly Enterprise + permission scoped', () => {
  const switcherSrc = readWorkspaceFile('src/apps/revos/components/OrgSwitcherBar.tsx');
  assert.match(switcherSrc, /listMyPendingInvitationsBackend/);
  assert.match(switcherSrc, /acceptOrganizationInvitationBackend/);

  const modalSrc = readWorkspaceFile('src/apps/revos/components/RecordAccessModal.tsx');
  assert.match(modalSrc, /shareBusinessRecordBackend/);
  assert.match(modalSrc, /revokeRecordShareBackend/);
  assert.match(modalSrc, /reassignRecordOwnerBackend/);

  const settingsSrc = readWorkspaceFile('src/apps/revos/settings/OrganizationWorkspaceSettings.tsx');
  assert.match(settingsSrc, /updateOrganizationDetailsBackend/);
  assert.match(settingsSrc, /inviteOrganizationMemberBackend/);
  assert.match(settingsSrc, /transferOrganizationOwnershipBackend/);
  assert.match(settingsSrc, /previewOrganizationUnitMoveBackend/);
  assert.match(settingsSrc, /previewReportingChangeBackend/);
  assert.match(settingsSrc, /listOrganizationAuditEventsBackend/);

  for (const modPath of [
    'src/apps/revos/gtmos/GTMOSModule.tsx',
    'src/apps/revos/pipeline/components/PipelineOverviewCanvas.tsx',
    'src/apps/revos/leads/components/LeadCanvas.tsx',
    'src/apps/revos/intelligence/RevenueIntelligenceModule.tsx'
  ]) {
    const src = readWorkspaceFile(modPath);
    assert.match(src, /RecordAccessModal/, `${modPath} must render RecordAccessModal`);
    assert.match(src, /org\?\.org_type === 'Enterprise'/, `${modPath} must gate share UI to Enterprise orgs`);
    assert.match(src, /revenue_record\.share/, `${modPath} must check revenue_record.share`);
  }

  const usageSrc = readWorkspaceFile('src/apps/revos/dashboard/services/geminiUsageService.ts');
  assert.match(usageSrc, /organization_gemini_usage_buckets/);
  assert.match(usageSrc, /organization_subscriptions/);
});
