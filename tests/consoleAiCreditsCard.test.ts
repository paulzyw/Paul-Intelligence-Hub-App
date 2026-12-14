import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computePlatformAiCreditSummary,
  formatAiCreditSummaryNumber
} from '../src/apps/revos/utils/aiCreditSummary';

test('Enterprise pool credits are counted once across multiple org members', () => {
  const result = computePlatformAiCreditSummary({
    organizations: [
      {
        id: 'org-ent-1',
        name: 'Acme Corp',
        org_type: 'Enterprise',
        status: 'active',
        subscription: {
          org_ai_credit_pool: 2500,
          org_ai_credits_used: 12.5
        }
      },
      {
        id: 'org-pers-1',
        name: 'Solo Workspace',
        org_type: 'Personal',
        status: 'active',
        subscription: {
          org_ai_credit_pool: 100,
          org_ai_credits_used: 2.771
        }
      }
    ],
    users: [
      {
        id: 'u-ent-admin',
        role: 'enterprise_user',
        org_id: 'org-ent-1',
        organization_type: 'Enterprise',
        organization_name: 'Acme Corp',
        account_status: 'active',
        ai_credit_monthly_limit: 2500,
        ai_credits_consumed: 12.5
      },
      {
        id: 'u-ent-member-2',
        role: 'enterprise_user',
        org_id: 'org-ent-1',
        organization_type: 'Enterprise',
        organization_name: 'Acme Corp',
        account_status: 'active',
        ai_credit_monthly_limit: 2500,
        ai_credits_consumed: 12.5
      },
      {
        id: 'u-ent-member-3',
        role: 'enterprise_user',
        org_id: 'org-ent-1',
        organization_type: 'Enterprise',
        organization_name: 'Acme Corp',
        account_status: 'active',
        ai_credit_monthly_limit: 2500,
        ai_credits_consumed: 12.5
      },
      {
        id: 'u-pers-1',
        role: 'free_user',
        org_id: 'org-pers-1',
        organization_type: 'Personal',
        organization_name: 'Solo Workspace',
        account_status: 'active',
        ai_credit_monthly_limit: 100,
        ai_credits_consumed: 2.771
      }
    ],
    aiCreditByOrgId: {
      'org-ent-1': { ai_credits_consumed: 18.25 },
      'org-pers-1': { ai_credits_consumed: 2.771 }
    }
  });

  assert.equal(result.entitledAiCredits, 2600);
  assert.equal(Number(result.consumedAiCredits.toFixed(4)), 21.021);
});

test('Closed/terminated orgs and terminated personal accounts are excluded', () => {
  const result = computePlatformAiCreditSummary({
    organizations: [
      {
        id: 'org-ent-closed',
        name: 'Old Enterprise',
        org_type: 'Enterprise',
        status: 'closed',
        subscription: { org_ai_credit_pool: 5000, org_ai_credits_used: 300 }
      },
      {
        id: 'org-pers-active',
        name: 'Active Personal',
        org_type: 'Personal',
        status: 'active',
        subscription: { org_ai_credit_pool: 500, org_ai_credits_used: 4 }
      },
      {
        id: 'org-pers-term',
        name: 'Terminated Personal',
        org_type: 'Personal',
        status: 'terminated',
        subscription: { org_ai_credit_pool: 900, org_ai_credits_used: 10 }
      }
    ],
    users: [
      {
        id: 'u-active',
        role: 'paid_user',
        org_id: 'org-pers-active',
        organization_type: 'Personal',
        account_status: 'active',
        ai_credit_monthly_limit: 500
      },
      {
        id: 'u-term',
        role: 'free_user',
        org_id: 'org-pers-term',
        organization_type: 'Personal',
        account_status: 'terminated',
        ai_credit_monthly_limit: 900
      },
      {
        id: 'u-no-org-fallback',
        role: 'free_user',
        org_id: null,
        organization_type: 'Personal',
        account_status: 'active',
        ai_credit_monthly_limit: null,
        ai_credits_consumed: null
      }
    ],
    aiCreditByUserId: {
      'u-no-org-fallback': { ai_credits_consumed: 1.5 }
    }
  });

  // 500 (u-active) + 100 (default fallback for u-no-org-fallback) = 600
  assert.equal(result.entitledAiCredits, 600);
  // 4 (from org-pers-active subscription) + 1.5 (from aiCreditByUserId) = 5.5
  assert.equal(result.consumedAiCredits, 5.5);
});

test('formatAiCreditSummaryNumber formats integers and fractional credits cleanly', () => {
  assert.equal(formatAiCreditSummaryNumber(0), '0');
  assert.equal(formatAiCreditSummaryNumber(2600), '2,600');
  assert.equal(formatAiCreditSummaryNumber(21.02124), '21.0212');
});

test('RevOSConsole replaces Total Identities card with Total AI Credits while preserving sibling cards', () => {
  const consolePath = path.resolve(process.cwd(), 'src/pages/RevOSConsole.tsx');
  const source = fs.readFileSync(consolePath, 'utf8');

  assert.doesNotMatch(source, /label:\s*'Total Identities'/);
  assert.match(source, /label:\s*'Workspaces & Orgs'/);
  assert.match(source, /label:\s*'Total AI Credits'/);
  assert.match(source, /Consumed \/ Entitled/);
  assert.match(source, /label:\s*'Allocated Seats'/);
  assert.match(source, /label:\s*'Compliance Active'/);
});
