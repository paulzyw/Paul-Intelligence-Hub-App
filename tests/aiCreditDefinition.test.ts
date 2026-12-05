import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  calculateOneUnitAiCreditEquivalent,
  deleteAiCreditDefinition,
  formatCreditEquivalentNumber,
  formatFourDecimalPrice,
  isValidFourDecimalPriceInput,
  listAiCreditDefinitions,
  parseDecimalInput,
  saveAiCreditDefinition
} from '../src/apps/revos/services/aiCreditDefinitionService';
import { setActiveRevOSUserId } from '../src/apps/revos/utils/userIsolation';
import { supabase } from '../src/lib/supabase';

test('AI Credit Definition calculates exact One Unit AI Credit Equivalent and validates 4-decimal inputs', () => {
  // Exact formula: (inputPricePerMillion * inputTokens / 1_000_000) + (outputPricePerMillion * outputTokens / 1_000_000)
  const eq1 = calculateOneUnitAiCreditEquivalent({
    inputTokenPricePerMillion: 0.075,
    creditInputTokens: 1000,
    outputTokenPricePerMillion: 0.3,
    creditOutputTokens: 500
  });
  assert.equal(eq1, 0.000225);
  assert.equal(formatCreditEquivalentNumber(eq1), '0.000225');

  const eq2 = calculateOneUnitAiCreditEquivalent({
    inputTokenPricePerMillion: 0.1234,
    creditInputTokens: 250000,
    outputTokenPricePerMillion: 0.5678,
    creditOutputTokens: 100000
  });
  // (0.1234 * 0.25) + (0.5678 * 0.1) = 0.03085 + 0.05678 = 0.08763
  assert.equal(eq2, 0.08763);
  assert.equal(formatCreditEquivalentNumber(eq2), '0.08763');

  assert.equal(isValidFourDecimalPriceInput('0.0000'), true);
  assert.equal(isValidFourDecimalPriceInput('.0750'), true);
  assert.equal(isValidFourDecimalPriceInput('12.3456'), true);
  assert.equal(isValidFourDecimalPriceInput('12.34567'), false);
  assert.equal(isValidFourDecimalPriceInput('-1.0000'), false);

  assert.equal(parseDecimalInput('.0750'), 0.075);
  assert.equal(formatFourDecimalPrice('.075'), '0.0750');
  assert.equal(formatFourDecimalPrice(0), '0.0000');
});

test('20261208_ai_credit_definitions.sql enforces strict grants and per-user RLS policies', () => {
  const migrationSql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261208_ai_credit_definitions.sql'),
    'utf8'
  );
  assert.match(migrationSql, /REVOKE ALL ON TABLE public\.ai_credit_definitions FROM anon;/i);
  assert.match(
    migrationSql,
    /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.ai_credit_definitions TO authenticated;/i
  );
  assert.match(migrationSql, /ENABLE ROW LEVEL SECURITY;/i);
  assert.match(migrationSql, /USING \(created_by = auth\.uid\(\)\)/i);
  assert.match(migrationSql, /WITH CHECK \(created_by = auth\.uid\(\)\)/i);
});

test('aiCreditDefinitionService enforces authenticated user isolation on list, save, and delete', async () => {
  const originalGetSession = supabase.auth.getSession;
  const originalGetUser = supabase.auth.getUser;

  (supabase.auth as any).getSession = async () => ({ data: { session: null }, error: null });
  (supabase.auth as any).getUser = async () => ({ data: { user: null }, error: null });
  setActiveRevOSUserId(null);

  const upserts: any[] = [];
  const deletes: any[] = [];
  const selectEqFilters: Array<[string, any]> = [];

  const makeMockClient = () => ({
    from: (table: string) => {
      assert.equal(table, 'ai_credit_definitions');
      return {
        select: () => ({
          eq: (col: string, val: any) => {
            selectEqFilters.push([col, val]);
            return {
              order: async () => ({
                data: [
                  {
                    id: 'def-1',
                    created_by: val,
                    ai_model: 'gemini-3.1-flash-lite',
                    input_price_currency: 'USD',
                    input_token_price_per_million: 0.075,
                    output_price_currency: 'USD',
                    output_token_price_per_million: 0.3,
                    credit_input_tokens: 1000,
                    credit_output_tokens: 500,
                    equivalent_currency: 'USD',
                    one_unit_credit_equivalent: 0.000225,
                    created_at: '2026-12-05T00:00:00Z',
                    updated_at: '2026-12-05T00:00:00Z'
                  }
                ],
                error: null
              })
            };
          }
        }),
        upsert: (payload: any, opts: any) => {
          upserts.push({ payload, opts });
          return {
            select: () => ({
              single: async () => ({
                data: {
                  id: 'def-1',
                  ...payload,
                  created_at: '2026-12-05T00:00:00Z'
                },
                error: null
              })
            })
          };
        },
        delete: () => ({
          eq: (col1: string, val1: any) => ({
            eq: async (col2: string, val2: any) => {
              deletes.push({ [col1]: val1, [col2]: val2 });
              return { error: null };
            }
          })
        })
      };
    }
  });

  try {
    // Unauthenticated requests fail closed without touching DB
    const unauthList = await listAiCreditDefinitions(undefined, makeMockClient());
    assert.deepEqual(unauthList, { records: [], error: null });

    const unauthSave = await saveAiCreditDefinition(
      {
        aiModel: 'gemini-3.1-flash-lite',
        inputPriceCurrency: 'USD',
        inputTokenPricePerMillion: 0.075,
        outputPriceCurrency: 'USD',
        outputTokenPricePerMillion: 0.3,
        creditInputTokens: 1000,
        creditOutputTokens: 500,
        equivalentCurrency: 'USD',
        oneUnitCreditEquivalent: 0.000225
      },
      undefined,
      makeMockClient()
    );
    assert.equal(unauthSave.record, null);
    assert.ok(unauthSave.error);
    assert.equal(upserts.length, 0);

    // Authenticated requests filter & stamp created_by
    const saveRes = await saveAiCreditDefinition(
      {
        aiModel: 'gemini-3.1-flash-lite',
        inputPriceCurrency: 'USD',
        inputTokenPricePerMillion: 0.075,
        outputPriceCurrency: 'USD',
        outputTokenPricePerMillion: 0.3,
        creditInputTokens: 1000,
        creditOutputTokens: 500,
        equivalentCurrency: 'USD',
        oneUnitCreditEquivalent: 0.000225
      },
      'user-uuid-123',
      makeMockClient()
    );
    assert.equal(saveRes.error, null);
    assert.equal(saveRes.record?.aiModel, 'gemini-3.1-flash-lite');
    assert.equal(upserts[0]?.payload.created_by, 'user-uuid-123');
    assert.equal(upserts[0]?.opts.onConflict, 'created_by,ai_model');

    const listRes = await listAiCreditDefinitions('user-uuid-123', makeMockClient());
    assert.equal(listRes.records.length, 1);
    assert.deepEqual(selectEqFilters[0], ['created_by', 'user-uuid-123']);

    const delRes = await deleteAiCreditDefinition('def-1', 'user-uuid-123', makeMockClient());
    assert.deepEqual(delRes, { deleted: true, error: null });
    assert.deepEqual(deletes[0], { id: 'def-1', created_by: 'user-uuid-123' });
  } finally {
    setActiveRevOSUserId(null);
    (supabase.auth as any).getSession = originalGetSession;
    (supabase.auth as any).getUser = originalGetUser;
  }
});
