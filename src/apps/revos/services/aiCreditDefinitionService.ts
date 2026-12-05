import { supabase } from '../../../lib/supabase';
import { resolveAuthenticatedRevOSUserId } from '../utils/userIsolation';

export const AI_CREDIT_CURRENCIES = [
  { code: 'USD', symbol: '$', label: 'USD ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)' },
  { code: 'CNY', symbol: '¥', label: 'CNY (¥)' },
  { code: 'JPY', symbol: '¥', label: 'JPY (¥)' },
  { code: 'SGD', symbol: 'S$', label: 'SGD (S$)' },
  { code: 'AUD', symbol: 'A$', label: 'AUD (A$)' },
  { code: 'CAD', symbol: 'C$', label: 'CAD (C$)' }
] as const;

export type AiCreditCurrencyCode = (typeof AI_CREDIT_CURRENCIES)[number]['code'];

export interface AiCreditDefinitionInput {
  aiModel: string;
  inputPriceCurrency: string;
  inputTokenPricePerMillion: number;
  outputPriceCurrency: string;
  outputTokenPricePerMillion: number;
  creditInputTokens: number;
  creditOutputTokens: number;
  equivalentCurrency: string;
  oneUnitCreditEquivalent: number;
}

export interface AiCreditDefinitionRecord extends AiCreditDefinitionInput {
  id: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

const VALID_FOUR_DECIMAL_INPUT_REGEX = /^(?:\d+(?:\.\d{0,4})?|\.\d{0,4})?$/;

export function isValidFourDecimalPriceInput(raw: string): boolean {
  return VALID_FOUR_DECIMAL_INPUT_REGEX.test(raw);
}

export function parseDecimalInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '.') return null;
  if (!VALID_FOUR_DECIMAL_INPUT_REGEX.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

export function formatFourDecimalPrice(value: number | string): string {
  const numeric = typeof value === 'number' ? value : parseDecimalInput(value);
  if (numeric === null || !Number.isFinite(numeric) || numeric < 0) {
    return '0.0000';
  }
  return numeric.toFixed(4);
}

export function getCurrencySymbol(code: string): string {
  const match = AI_CREDIT_CURRENCIES.find((c) => c.code === code);
  return match?.symbol || code;
}

/**
 * Computes One Unit AI Credit Equivalent:
 * (inputTokenPricePerMillion * creditInputTokens / 1_000_000) +
 * (outputTokenPricePerMillion * creditOutputTokens / 1_000_000)
 *
 * Uses integer micro-unit arithmetic (price scaled by 1e4) to eliminate IEEE-754 drift.
 */
export function calculateOneUnitAiCreditEquivalent(params: {
  inputTokenPricePerMillion: number;
  creditInputTokens: number;
  outputTokenPricePerMillion: number;
  creditOutputTokens: number;
}): number {
  const inPrice = Number.isFinite(params.inputTokenPricePerMillion)
    ? Math.max(0, params.inputTokenPricePerMillion)
    : 0;
  const outPrice = Number.isFinite(params.outputTokenPricePerMillion)
    ? Math.max(0, params.outputTokenPricePerMillion)
    : 0;
  const inTokens = Number.isFinite(params.creditInputTokens)
    ? Math.max(0, Math.round(params.creditInputTokens))
    : 0;
  const outTokens = Number.isFinite(params.creditOutputTokens)
    ? Math.max(0, Math.round(params.creditOutputTokens))
    : 0;

  const inPriceScaled = Math.round(inPrice * 10_000);
  const outPriceScaled = Math.round(outPrice * 10_000);

  const numerator = inPriceScaled * inTokens + outPriceScaled * outTokens;
  const rawResult = numerator / 10_000_000_000;
  return Number(rawResult.toFixed(10));
}

export function formatCreditEquivalentNumber(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0.0000';
  const fixed = value.toFixed(10);
  const [intPart, decPart = ''] = fixed.split('.');
  const trimmedDec = decPart.replace(/0+$/, '');
  const paddedDec = trimmedDec.length < 4 ? trimmedDec.padEnd(4, '0') : trimmedDec;
  return `${intPart}.${paddedDec}`;
}

function mapDbRowToRecord(row: any): AiCreditDefinitionRecord {
  return {
    id: String(row.id),
    createdBy: String(row.created_by),
    aiModel: String(row.ai_model || ''),
    inputPriceCurrency: String(row.input_price_currency || 'USD'),
    inputTokenPricePerMillion: Number(row.input_token_price_per_million ?? 0),
    outputPriceCurrency: String(row.output_price_currency || 'USD'),
    outputTokenPricePerMillion: Number(row.output_token_price_per_million ?? 0),
    creditInputTokens: Number(row.credit_input_tokens ?? 0),
    creditOutputTokens: Number(row.credit_output_tokens ?? 0),
    equivalentCurrency: String(row.equivalent_currency || row.input_price_currency || 'USD'),
    oneUnitCreditEquivalent: Number(row.one_unit_credit_equivalent ?? 0),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString())
  };
}

export async function listAiCreditDefinitions(
  explicitUserId?: string | null,
  client: any = supabase
): Promise<{ records: AiCreditDefinitionRecord[]; error: string | null }> {
  const userId = await resolveAuthenticatedRevOSUserId(explicitUserId);
  if (!userId) {
    return { records: [], error: null };
  }

  const { data, error } = await client
    .from('ai_credit_definitions')
    .select('*')
    .eq('created_by', userId)
    .order('updated_at', { ascending: false });

  if (error) {
    return { records: [], error: error.message || 'Failed to load AI credit definitions.' };
  }

  return {
    records: Array.isArray(data) ? data.map(mapDbRowToRecord) : [],
    error: null
  };
}

export async function saveAiCreditDefinition(
  input: AiCreditDefinitionInput,
  explicitUserId?: string | null,
  client: any = supabase
): Promise<{ record: AiCreditDefinitionRecord | null; error: string | null }> {
  const userId = await resolveAuthenticatedRevOSUserId(explicitUserId);
  if (!userId) {
    return { record: null, error: 'Authentication required to save AI credit definitions.' };
  }

  const trimmedModel = input.aiModel.trim();
  if (!trimmedModel) {
    return { record: null, error: 'AI Model is required.' };
  }

  const normalizedInputPrice = Number(
    Math.max(0, input.inputTokenPricePerMillion).toFixed(4)
  );
  const normalizedOutputPrice = Number(
    Math.max(0, input.outputTokenPricePerMillion).toFixed(4)
  );
  const normalizedInputTokens = Math.max(0, Math.round(input.creditInputTokens));
  const normalizedOutputTokens = Math.max(0, Math.round(input.creditOutputTokens));
  const normalizedEquivalent = Number(
    Math.max(0, input.oneUnitCreditEquivalent).toFixed(10)
  );

  const payload = {
    created_by: userId,
    updated_by: userId,
    ai_model: trimmedModel,
    input_price_currency: input.inputPriceCurrency || 'USD',
    input_token_price_per_million: normalizedInputPrice,
    output_price_currency: input.outputPriceCurrency || 'USD',
    output_token_price_per_million: normalizedOutputPrice,
    credit_input_tokens: normalizedInputTokens,
    credit_output_tokens: normalizedOutputTokens,
    equivalent_currency: input.equivalentCurrency || input.inputPriceCurrency || 'USD',
    one_unit_credit_equivalent: normalizedEquivalent,
    updated_at: new Date().toISOString()
  };

  const { data, error } = await client
    .from('ai_credit_definitions')
    .upsert(payload, { onConflict: 'created_by,ai_model' })
    .select('*')
    .single();

  if (error) {
    return { record: null, error: error.message || 'Failed to save AI credit definition.' };
  }

  return { record: data ? mapDbRowToRecord(data) : null, error: null };
}

export async function deleteAiCreditDefinition(
  id: string,
  explicitUserId?: string | null,
  client: any = supabase
): Promise<{ deleted: boolean; error: string | null }> {
  const userId = await resolveAuthenticatedRevOSUserId(explicitUserId);
  if (!userId) {
    return { deleted: false, error: 'Authentication required to delete AI credit definitions.' };
  }

  const { error } = await client
    .from('ai_credit_definitions')
    .delete()
    .eq('id', id)
    .eq('created_by', userId);

  if (error) {
    return { deleted: false, error: error.message || 'Failed to delete AI credit definition.' };
  }

  return { deleted: true, error: null };
}
